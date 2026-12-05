"""Deterministic editorial QA on the expanded first-party Space Atlas banks.

Structural validation is NOT psychometric validation. Only actual response
samples could later inform distractor revisions; no learner outcomes exist yet.
"""
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
import json
import re
import subprocess

ROOT=Path(__file__).resolve().parents[1]
subprocess.run(['python3','scripts/sync_quiz_supplements.py','--check'],cwd=ROOT,check=True)
bank=json.loads((ROOT/'data/quiz-supplements.json').read_text())
catalog=json.loads((ROOT/'services/quiz-insights/question-catalog.json').read_text())
assert len(bank)==28
assert catalog['schemaVersion']==2 and set(catalog['pageVersions'])==set(bank)
assert sum(map(len,bank.values()))==390
assert sum(map(len,catalog['questions'].values()))==448
positions=Counter()
skills=Counter()
allowed_skills={'concept','misconception','evidence','application','model'}
for route,items in bank.items():
    assert len(items)==(13 if route in {'/','/moon/phases/'} else 14),route
    assert len(catalog['questions'][route])==16,route
    assert len({item['skill'] for item in items})>=3,route
    for idx,item in enumerate(items):
        assert set(item)=={'q','options','right','wrong','skill'},(route,idx)
        assert item['skill'] in allowed_skills
        assert 20<=len(item['q'])<=160,route
        assert 20<=len(item['right'])<=400 and 20<=len(item['wrong'])<=400,route
        assert len(item['options'])==4
        assert all(set(o) in ({'label'},{'label','correct'}) for o in item['options'])
        labels=[o['label'].strip().casefold() for o in item['options']]
        assert len(set(labels))==4 and all(2<=len(l)<=145 for l in labels),(route,idx)
        correct=[i for i,o in enumerate(item['options']) if o.get('correct') is True]
        assert len(correct)==1,(route,idx)
        positions[correct[0]]+=1
        skills[item['skill']]+=1
        for other in items[:idx]:
            a=re.sub(r'\W+',' ',item['q']).lower()
            b=re.sub(r'\W+',' ',other['q']).lower()
            assert SequenceMatcher(None,a,b).ratio()<0.86,(route,item['q'],other['q'])
        assert not any(k in item['q'].lower() for k in ('all of the above','none of the above'))
assert len(positions)==4 and min(positions.values())>=15,positions
assert skills.keys()==allowed_skills and min(skills.values())>=10,skills
print('QUIZ_ITEM_QUALITY_STRUCTURE_PASS',len(bank),'routes',sum(map(len,bank.values())),
      'additional authored items',sum(map(len,catalog['questions'].values())),'total',
      'correct-option-positions',dict(positions),'skill-categories',dict(skills))
