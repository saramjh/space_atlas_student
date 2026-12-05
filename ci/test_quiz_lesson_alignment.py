"""Negative contract tests: source anchors and identifiers fail closed on drift."""
import copy
import json
import sys
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.quiz_lesson_alignment import ALIGNMENT,verify

class AlignmentGuardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(ALIGNMENT.read_text())
    def test_current_448_source_anchors(self):
        self.assertEqual(verify(self.data),448)
    def test_stale_question_id_is_rejected(self):
        altered=copy.deepcopy(self.data)
        altered['pages']['/moon/phases/'][0]['questionId']='0-fabricated0000000'
        with self.assertRaises(AssertionError): verify(altered)
    def test_quote_from_wrong_page_is_rejected(self):
        altered=copy.deepcopy(self.data)
        altered['pages']['/moon/phases/'][0]['evidenceQuote']='The Milky Way disk contains a Sun that we cannot photograph from outside.'
        with self.assertRaises(AssertionError): verify(altered)
    def test_missing_question_anchor_is_rejected(self):
        altered=copy.deepcopy(self.data)
        del altered['pages']['/moon/phases/'][-1]
        with self.assertRaises(AssertionError): verify(altered)

if __name__=='__main__':unittest.main()
