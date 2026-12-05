"""Execute EXACT SQL statements from Worker against standard SQLite for schema integrity."""
import pathlib
import re
import sqlite3
import unittest

DIR=pathlib.Path(__file__).resolve().parent
SOURCE=(DIR/'worker.mjs').read_text()
INSERT=re.search(r'`(INSERT INTO quiz_counts\s+.*?DO UPDATE SET event_count=event_count\+1)`',SOURCE,re.S)
SELECT=re.search(r'`(SELECT event_kind,.*?GROUP BY event_kind, choice_index, attempts, solved)`',SOURCE,re.S)
assert INSERT and SELECT
class QuizSQLTest(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        self.db.executescript((DIR/'schema.sql').read_text())
    def tearDown(self):self.db.close()
    def test_exact_upsert_and_aggregation(self):
        initial=('2026-12-05','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        self.db.execute(INSERT.group(1),initial)
        self.db.execute(INSERT.group(1),initial)
        self.db.execute(INSERT.group(1),('2026-12-05','/moon/phases/','0-0123456789abcdef','outcome',-1,2,1))
        out=self.db.execute(SELECT.group(1),('/moon/phases/','0-0123456789abcdef','2026-11-01')).fetchall()
        self.assertIn(('first',1,0,-1,2),out)
        self.assertIn(('outcome',-1,2,1,1),out)
        old=self.db.execute(SELECT.group(1),('/moon/phases/','0-0123456789abcdef','2026-12-06')).fetchall()
        self.assertEqual(old,[])
    def test_retention_sql_removes_only_expired_days(self):
        day=('2000-01-01','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        current=('2026-12-05','/moon/phases/','0-0123456789abcdef','first',1,0,-1)
        self.db.execute(INSERT.group(1),day)
        self.db.execute(INSERT.group(1),current)
        self.db.execute('DELETE FROM quiz_counts WHERE day_utc < ?',('2026-09-07',))
        rows=self.db.execute('SELECT day_utc FROM quiz_counts ORDER BY day_utc').fetchall()
        self.assertEqual(rows,[('2026-12-05',)])

    def test_page_completion_counter_upsert_and_90_day_deletion(self):
        import re
        insert=re.search(r'`(INSERT INTO quiz_page_counts\s+.*?DO UPDATE SET event_count=event_count\+1)`', SOURCE,re.S)
        summary=re.search(r'`(SELECT\s+SUM\(event_count\) AS runs,.*?FROM quiz_page_counts\s+WHERE page_path=\? AND bank_version=\? AND day_utc>=\?)`',SOURCE,re.S)
        assert insert and summary
        row=('2026-12-05','/moon/phases/','p-0000000000000001',2,3)
        self.db.execute(insert.group(1),row)
        self.db.execute(insert.group(1),row)
        counts=self.db.execute(summary.group(1),('/moon/phases/','p-0000000000000001','2026-11-01')).fetchone()
        self.assertEqual(counts,(2,4))
        self.db.execute('DELETE FROM quiz_page_counts WHERE day_utc < ?',('2026-12-06',))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM quiz_page_counts').fetchone(),(0,))

    def test_disallowed_negative_count(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO quiz_counts VALUES('2026-12-05','/moon/phases/','q','first',1,0,-1,-1)")
if __name__=='__main__':unittest.main()
