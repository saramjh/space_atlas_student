"""Static and fail-closed production gate for optional anonymous quiz event counters."""
import json
import os
import pathlib
import subprocess
import sys

ROOT=pathlib.Path(__file__).resolve().parents[1]
paths=sorted(json.loads(p.read_text())['path'] for p in (ROOT/'pages').rglob('meta.json')
             if 'id="quizOptions"' in (p.parent/'content.html').read_text())
allow=json.loads((ROOT/'services/quiz-insights/allowed-paths.json').read_text())
assert len(paths)==28 and paths==allow
assert 'initQuiz(' in (ROOT/'assets/js/quiz-widget.js').read_text()
assert "from './quiz-insights.js'" in (ROOT/'assets/js/quiz-widget.js').read_text()
enabled=(os.environ.get('QUIZ_INSIGHTS_ENDPOINT','').rstrip('/')=='https://insights.spaceatlasedu.org'
         and os.environ.get('QUIZ_INSIGHTS_COLLECTION_APPROVED','').lower() in ('1','true','yes'))
actual=[]
for page in (ROOT/'public').rglob('index.html'):
    if 'quiz-insights-api' in page.read_text():
        path='/' if page.parent==ROOT/'public' else '/'+str(page.parent.relative_to(ROOT/'public'))+'/'
        actual.append(path)
assert sorted(actual)==(paths if enabled else []),(enabled,actual)
assert 'COLLECTION_ENABLED' in (ROOT/'services/quiz-insights/worker.mjs').read_text()
subprocess.run(['node','services/quiz-insights/generate-catalog.mjs','--check'],cwd=ROOT,check=True)
manifest=json.loads((ROOT/'services/quiz-insights/question-catalog.json').read_text())
assert sorted(manifest['questions'])==paths
assert manifest['schemaVersion']==2 and set(manifest['pageVersions'])==set(paths)
assert all(len(items)==16 for items in manifest['questions'].values())
assert len([q for row in manifest['questions'].values() for q in row])==448
assert sorted({info['optionCount'] for row in manifest['questions'].values() for info in row.values()})==[2,4]
from pathlib import Path
conf=(ROOT/'services/quiz-insights/wrangler.jsonc').read_text()
assert '"COLLECTION_ENABLED": "false"' in conf
assert '"workers_dev": false' in conf
assert '"observability": {"enabled": false}' in conf
assert '"triggers": {"crons": ["17 3 * * *"]}' in conf
assert '"name": "EVENT_RATE_LIMIT"' in conf
assert '"binding":"QUIZ_DB"' in conf and 'REPLACE_WITH_OWN_DATABASE_ID' not in conf
assert 'routes' not in conf and 'route"' not in conf
assert 'question-catalog.json' in (ROOT/'services/quiz-insights/worker.mjs').read_text()
# The IP abuse guard is server-owned, secret-gated and not a browser identifier.
worker=(ROOT/'services/quiz-insights/worker.mjs').read_text()
schema=(ROOT/'services/quiz-insights/schema.sql').read_text()
client=(ROOT/'assets/js/quiz-insights.js').read_text()
assert 'IP_HMAC_SECRET' in worker and 'networkToken(' in worker
assert 'MIN_NETWORK_DAYS_FOR_PREVIEW' in worker
assert 'quiz_network_daily' in worker and 'quiz_network_day_totals' in worker
assert 'DELETE FROM quiz_network_daily WHERE day_utc < ?' in worker
assert 'CONSTRAINT network_daily_cap' in schema and 'quiz_network_daily_insert' in schema
assert 'IP_HMAC_SECRET' not in conf, 'HMAC secret belongs only in Cloudflare encrypted secret binding'
assert 'CF-Connecting-IP' not in client and 'network_token' not in client
assert 'COLLECTION_ENABLED' in worker and 'LEGACY_EVENTS_ENABLED' in worker


def check_env(endpoint,approved,success):
    env=os.environ.copy();env['QUIZ_INSIGHTS_ENDPOINT']=endpoint;env['QUIZ_INSIGHTS_COLLECTION_APPROVED']=approved
    proc=subprocess.run([sys.executable,'-c','import build; print(len(build.QUIZ_PATHS))'],cwd=ROOT,env=env,capture_output=True,text=True)
    assert (proc.returncode==0)==success,(endpoint,approved,proc.stderr[:300])
    if success:assert '28' in proc.stdout

check_env('', '', True)
check_env('', '1', False)
check_env('https://insights.spaceatlasedu.org','',False)
check_env('https://insights.spaceatlasedu.org','1',True)
check_env('https://not-owned.example','1',False)
print('QUIZ_INSIGHTS_GATE_PASS',len(allow),'pages; default disabled and invalid configurations rejected')
