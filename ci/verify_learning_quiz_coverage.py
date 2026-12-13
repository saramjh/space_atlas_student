"""Require every actual learning page (27), plus the home model, to have a quiz.

Four reference/administrative pages are intentionally exempt. Verify markup,
module connection, answer-key catalog, and ad/analytics-free default build.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
PAGES=ROOT/'pages'
ADMIN={"/privacy/","/updates/","/sources/space-resources-for-students/","/for-educators/astronomy-worksheets/"}
meta={json.loads(p.read_text())['path']:(p,json.loads(p.read_text())) for p in PAGES.rglob('meta.json')}
assert len(meta)==32, f'Unexpected route inventory: {len(meta)}'
assert len(ADMIN.intersection(meta))==4
learning=set(meta)-ADMIN
assert len(learning)==28 and '/' in learning
assert len(learning-{'/'})==27
catalog=json.loads((ROOT/'services/quiz-insights/question-catalog.json').read_text())['questions']
allowed=set(json.loads((ROOT/'services/quiz-insights/allowed-paths.json').read_text()))
assert set(catalog)==allowed==learning,(allowed-learning,learning-allowed)
assert len([i for items in catalog.values() for i in items])==448

new={
 '/learn/not-to-scale/':'not-to-scale.js',
 '/solar-system/astronomical-unit/':'astronomical-unit.js',
 '/solar-system/2026-ed138-dwarf-planet-candidate/':'ed138-dwarf-planet.js',
 '/solar-system/gravity-lab/':'gravity-lab.js',
}
for path in sorted(learning):
    src,details=meta[path]
    content=(src.parent/'content.html').read_text()
    assert content.count('id="quizQuestion"')==1,path
    assert content.count('id="quizOptions"')==1,path
    assert content.count('id="quizFeedback"')==1,path
    assert content.count('id="quizRetry"')==1,path
    assert len(catalog[path])==16,path
    if path in new:
        assert content.count('id="knowledge-check"')==1,path
        assert details['script']=='/assets/js/'+new[path]
        javascript=(ROOT/'assets/js'/new[path]).read_text()
        assert javascript.count("from './quiz-widget.js'")==1,path
        assert javascript.count('initQuiz([')==1,path
        assert len(catalog[path])==16,path

for path in ADMIN:
    src,_=meta[path]
    assert 'id="quizOptions"' not in (src.parent/'content.html').read_text()

# Runtime generated pages must expose all four quiz elements. A query selector
# alone would wrongly count HTML even when JS was not connected: modules above
# are separately checked, and browser QA verifies dynamic mounting.
public=ROOT/'public'
for path in learning:
    html=(public/path.strip('/')/'index.html' if path!='/' else public/'index.html').read_text()
    assert html.count('id="quizOptions"')==1,path
    assert html.count('id="quizQuestion"')==1,path
    assert 'name="quiz-insights-api"' not in html, 'Tracking unexpectedly enabled'
print('COMPLETE_LEARNING_QUIZ_COVERAGE',27,'learning pages + home,',len(catalog),'quiz routes,',sum(map(len,catalog.values())),'questions')
