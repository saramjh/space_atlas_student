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
assert len(paths)==24 and paths==allow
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

def check_env(endpoint,approved,success):
    env=os.environ.copy();env['QUIZ_INSIGHTS_ENDPOINT']=endpoint;env['QUIZ_INSIGHTS_COLLECTION_APPROVED']=approved
    proc=subprocess.run([sys.executable,'-c','import build; print(len(build.QUIZ_PATHS))'],cwd=ROOT,env=env,capture_output=True,text=True)
    assert (proc.returncode==0)==success,(endpoint,approved,proc.stderr[:300])
    if success:assert '24' in proc.stdout

check_env('', '', True)
check_env('', '1', False)
check_env('https://insights.spaceatlasedu.org','',False)
check_env('https://insights.spaceatlasedu.org','1',True)
check_env('https://not-owned.example','1',False)
print('QUIZ_INSIGHTS_GATE_PASS',len(allow),'pages; default disabled and invalid configurations rejected')
