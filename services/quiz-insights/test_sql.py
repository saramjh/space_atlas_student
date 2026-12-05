"""Execute EXACT SQL statements from Worker against standard SQLite for schema integrity."""
import pathlib
import re
import sqlite3
import unittest

DIR=pathlib.Path(__file__).resolve().parent
SOURCE=(DIR/'worker.mjs').read_text()
ALL_INSERTS=re.findall(r'`(INSERT INTO quiz_counts\s+.*?DO UPDATE SET event_count=event_count\+1)`',SOURCE,re.S)
INSERT=next((x for x in ALL_INSERTS if 'VALUES (?, ?, ?, ?, ?, ?, ?, 1)' in x),None)
FIRST_RUN=next((x for x in ALL_INSERTS if "'first', ?, 0, -1, 1" in x),None)
OUTCOME_RUN=next((x for x in ALL_INSERTS if "'outcome', -1, ?, ?, 1" in x),None)
PAGE_RUN=re.search(r'`(INSERT INTO quiz_page_counts\s+\(day_utc,page_path,bank_version,first_correct,question_count,event_count\).*?DO UPDATE SET event_count=event_count\+1)`',SOURCE,re.S)
assert INSERT and FIRST_RUN and OUTCOME_RUN and PAGE_RUN
SELECT=re.search(r'`(SELECT event_kind,.*?GROUP BY event_kind, choice_index, attempts, solved)`',SOURCE,re.S)
assert INSERT and SELECT
class QuizSQLTest(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        self.db.executescript((DIR/'schema.sql').read_text())
    def tearDown(self):self.db.close()
    def test_exact_upsert_and_aggregation(self):
        initial=('2026-12-05','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        self.db.execute(INSERT,initial)
        self.db.execute(INSERT,initial)
        self.db.execute(INSERT,('2026-12-05','/moon/phases/','0-0123456789abcdef','outcome',-1,2,1))
        out=self.db.execute(SELECT.group(1),('/moon/phases/','0-0123456789abcdef','2026-11-01')).fetchall()
        self.assertIn(('first',1,0,-1,2),out)
        self.assertIn(('outcome',-1,2,1,1),out)
        old=self.db.execute(SELECT.group(1),('/moon/phases/','0-0123456789abcdef','2026-12-06')).fetchall()
        self.assertEqual(old,[])
    def test_retention_sql_removes_only_expired_days(self):
        day=('2000-01-01','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        current=('2026-12-05','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        self.db.execute(INSERT,day)
        self.db.execute(INSERT,current)
        self.db.execute('DELETE FROM quiz_counts WHERE day_utc < ?',('2026-09-07',))
        rows=self.db.execute('SELECT day_utc FROM quiz_counts ORDER BY day_utc').fetchall()
        self.assertEqual(rows,[('2026-12-05',)])

    def test_page_completion_counter_upsert_and_90_day_deletion(self):
        import re
        insert=re.search(r'`(INSERT INTO quiz_page_counts\s+.*?DO UPDATE SET event_count=event_count\+1)`', SOURCE,re.S)
        summary=re.search(r'`(SELECT\s+SUM\(event_count\) AS runs,.*?FROM quiz_page_counts\s+WHERE page_path=\? AND bank_version=\? AND day_utc>=\?)`',SOURCE,re.S)
        assert insert and summary
        row=('2026-12-05','/moon/phases/','p-0000000000000001',2,10)
        self.db.execute(insert.group(1),row)
        self.db.execute(insert.group(1),row)
        counts=self.db.execute(summary.group(1),('/moon/phases/','p-0000000000000001','2026-11-01')).fetchone()
        self.assertEqual(counts,(2,4))
        self.db.execute('DELETE FROM quiz_page_counts WHERE day_utc < ?',('2026-12-06',))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_page_counts').fetchone(),(0,))

    def test_atomic_complete_run_preserves_first_option_outcome_and_score_agreement(self):
        date='2026-12-05';path='/moon/phases/';version='p-verified'
        ids=[f'{i}-0123456789abcdef' for i in range(10)]
        with self.db:
            for i,question in enumerate(ids):
                self.db.execute(FIRST_RUN,(date,path,question,i%4))
                self.db.execute(OUTCOME_RUN,(date,path,question,2 if i%2 else 1,1))
            self.db.execute(PAGE_RUN.group(1),(date,path,version,5,10))
        nfirst=self.db.execute("SELECT SUM(event_count) FROM quiz_counts WHERE event_kind='first'").fetchone()[0]
        nout=self.db.execute("SELECT SUM(event_count) FROM quiz_counts WHERE event_kind='outcome'").fetchone()[0]
        pages=self.db.execute("SELECT SUM(event_count),SUM(first_correct*event_count) FROM quiz_page_counts").fetchone()
        self.assertEqual((nfirst,nout,pages),(10,10,(1,5)))
        with self.db:
            for i,question in enumerate(ids):
                self.db.execute(FIRST_RUN,(date,path,question,i%4))
                self.db.execute(OUTCOME_RUN,(date,path,question,2 if i%2 else 1,1))
            self.db.execute(PAGE_RUN.group(1),(date,path,version,5,10))
        nfirst=self.db.execute("SELECT SUM(event_count) FROM quiz_counts WHERE event_kind='first'").fetchone()[0]
        nout=self.db.execute("SELECT SUM(event_count) FROM quiz_counts WHERE event_kind='outcome'").fetchone()[0]
        self.assertEqual((nfirst,nout),(20,20))
        self.assertEqual(self.db.execute('SELECT SUM(event_count) FROM quiz_page_counts').fetchone(),(2,))

    def test_atomic_batch_rollback_on_simulated_constraint_error(self):
        date='2026-12-05';path='/moon/phases/';id1='0-0123456789abcdef'
        try:
            with self.db:
                self.db.execute(FIRST_RUN,(date,path,id1,1))
                # Counter cannot be negative: SQLite rollback should discard the earlier first event too.
                self.db.execute("INSERT INTO quiz_counts VALUES(?,?,?,?,?,?,?,?)",
                    (date,path,id1,'outcome',-1,2,1,-1))
                self.db.execute(PAGE_RUN.group(1),(date,path,'p-verified',1,10))
        except sqlite3.IntegrityError:
            pass
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_counts').fetchone(),(0,))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_page_counts').fetchone(),(0,))

    def test_network_daily_cap_and_aggregate_trigger(self):
        insert="INSERT INTO quiz_network_daily (day_utc,page_path,bank_version,network_token,run_count) VALUES (?,?,?,?,1) ON CONFLICT(day_utc,page_path,bank_version,network_token) DO UPDATE SET run_count=run_count+1"
        day='2026-12-05'; path='/moon/phases/'; version='p-0000000000000001'
        for _ in range(8):self.db.execute(insert,(day,path,version,'a'*32))
        self.assertEqual(self.db.execute('SELECT run_count FROM quiz_network_daily').fetchone(),(8,))
        self.assertEqual(self.db.execute('SELECT network_days FROM quiz_network_day_totals').fetchone(),(1,))
        with self.assertRaisesRegex(sqlite3.IntegrityError,'network_daily_cap'):
            self.db.execute(insert,(day,path,version,'a'*32))
        self.assertEqual(self.db.execute('SELECT run_count FROM quiz_network_daily').fetchone(),(8,))
        self.assertEqual(self.db.execute('SELECT network_days FROM quiz_network_day_totals').fetchone(),(1,))
        for i in range(9):self.db.execute(insert,(day,path,version,f'{i:032x}'))
        self.assertEqual(self.db.execute('SELECT SUM(network_days) FROM quiz_network_day_totals').fetchone(),(10,))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_network_daily').fetchone(),(10,))

    def test_network_guard_failure_rolls_back_all_quiz_results(self):
        date='2026-12-05'; path='/moon/phases/'; version='p-verified'
        guard="INSERT INTO quiz_network_daily (day_utc,page_path,bank_version,network_token,run_count) VALUES (?,?,?,?,1) ON CONFLICT(day_utc,page_path,bank_version,network_token) DO UPDATE SET run_count=run_count+1"
        token='f'*32
        for _ in range(8):self.db.execute(guard,(date,path,version,token))
        self.db.commit()
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db:
                self.db.execute(guard,(date,path,version,token))
                self.db.execute(FIRST_RUN,(date,path,'0-0123456789abcdef',0))
                self.db.execute(OUTCOME_RUN,(date,path,'0-0123456789abcdef',1,1))
                self.db.execute(PAGE_RUN.group(1),(date,path,version,1,10))
        self.assertEqual(self.db.execute('SELECT run_count FROM quiz_network_daily').fetchone(),(8,))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_counts').fetchone(),(0,))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_page_counts').fetchone(),(0,))
        self.assertEqual(self.db.execute('SELECT network_days FROM quiz_network_day_totals').fetchone(),(1,))

    def test_network_guard_short_retention_and_longer_counter_rollup(self):
        old='2000-01-01'; yesterday='2026-12-04'; today='2026-12-05'
        for day in (old,yesterday,today):
            token=day.replace('-','a').ljust(32,'b')[:32]
            self.db.execute('INSERT INTO quiz_network_daily VALUES (?,?,?,?,1)',
                            (day,'/moon/phases/','p-verified',token))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_network_day_totals').fetchone(),(3,))
        self.db.execute('DELETE FROM quiz_network_daily WHERE day_utc < ?',(today,))
        self.db.execute('DELETE FROM quiz_network_day_totals WHERE day_utc < ?',('2026-09-07',))
        self.assertEqual(self.db.execute('SELECT day_utc FROM quiz_network_daily').fetchall(),[(today,)])
        self.assertEqual(self.db.execute('SELECT day_utc FROM quiz_network_day_totals ORDER BY day_utc').fetchall(),[(yesterday,),(today,)])

    def test_disallowed_negative_count(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO quiz_counts VALUES('2026-12-05','/moon/phases/','q','first',1,0,-1,-1)")
if __name__=='__main__':unittest.main()
