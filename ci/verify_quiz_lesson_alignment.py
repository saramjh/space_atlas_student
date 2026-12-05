"""Fail closed when any authored quiz ID lacks an on-page source passage.

Page quotes must be editorially inspected for semantic relevance. Matching
text is necessary for traceability, not evidence of validated learning gains.
"""
from pathlib import Path
import json
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.quiz_lesson_alignment import verify, ALIGNMENT, banks
count=verify(json.loads(ALIGNMENT.read_text()))
assert count==448
revisions=json.loads((ROOT/'docs/evidence/quiz-lesson-realignment-20261205.json').read_text())
assert revisions['revised_count']==len(revisions['changes'])==79
assert revisions['routes_changed']==len({change['path'] for change in revisions['changes']})==24
authored=banks()
seen=set()
for change in revisions['changes']:
    route,index=change['path'],change['index']
    assert (route,index) not in seen,(route,index)
    seen.add((route,index))
    assert authored[route][index]['q']==change['new_question'],(route,index,'reviewed item changed')
    assert change['old_question']!=change['new_question']
assert len(authored)==28 and all(len(q)==16 for q in authored.values())
print('QUIZ_LESSON_GROUNDING_GATE_PASS',count,'page-anchored items,',len(seen),
      'explicit editorial corrections on',revisions['routes_changed'],'routes')
