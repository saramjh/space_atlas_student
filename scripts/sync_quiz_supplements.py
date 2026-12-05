#!/usr/bin/env python3
"""Sync an auditable authored question bank into one dependency-free ES module.

Data is the editable source. The JS module is static and imports no network
service, and the build can verify reproducibility with --check.
"""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'data/quiz-supplements.json'
OUT = ROOT / 'assets/js/quiz-supplements.js'
items = json.loads(SRC.read_text(encoding='utf-8'))
assert len(items) == 28
text = ('// Generated from data/quiz-supplements.json. Edit the JSON source and run\n'
        '// python3 scripts/sync_quiz_supplements.py. Descriptive, not validated assessments.\n'
        'export const QUIZ_SUPPLEMENTS = Object.freeze(' +
        json.dumps(items, ensure_ascii=False, separators=(',', ':')) + ');\n')
if '--check' in sys.argv:
    assert OUT.read_text(encoding='utf-8') == text, 'quiz supplements module out of sync'
    print('QUIZ_SUPPLEMENTS_SYNC_PASS', len(items))
else:
    OUT.write_text(text, encoding='utf-8')
    print('QUIZ_SUPPLEMENTS_CREATED', len(items))
