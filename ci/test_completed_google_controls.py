"""Negative tests ensure a future edit cannot silently reclassify done work."""
import copy
import json
import sys
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from ci.verify_completed_google_controls import COMPLETED,validate_status,validate_repo

class CompletedControlGuard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.data=json.loads(COMPLETED.read_text())
    def modified(self):return copy.deepcopy(self.data)
    def test_current_source_record_is_valid(self):validate_repo()
    def test_gsc_status_cannot_be_reopened(self):
        x=self.modified();x['controls']['gsc_child_directed_site_designation']['status']='pending'
        with self.assertRaises(AssertionError):validate_status(x)
    def test_signals_cannot_be_misclassified_as_pending(self):
        x=self.modified();x['controls']['ga4_google_signals']['status']='needs_review'
        with self.assertRaises(AssertionError):validate_status(x)
    def test_completed_owner_setup_cannot_be_re_requested(self):
        x=self.modified();x['controls']['gsc_child_directed_site_designation']['requiresOwnerReconfiguration']=True
        with self.assertRaises(AssertionError):validate_status(x)
    def test_missing_tfat_does_not_imply_missing_gsc(self):
        x=self.modified();x['caveats']['missingPerRequestTFATProvesGscIncomplete']=True
        with self.assertRaises(AssertionError):validate_status(x)
    def test_not_blanket_new_processor_consent(self):
        x=self.modified();x['caveats']['siteTagIsIndividualParentalConsent']=True
        with self.assertRaises(AssertionError):validate_status(x)
    def test_future_independently_approved_quiz_collection_does_not_reopen_gsc(self):
        x=self.modified()
        x['separateQuizService']['collectionStatus']='enabled'
        with self.assertRaises(AssertionError):validate_status(x)
        x['separateQuizService']['approvedLaunchReceipt']='separate-owner-approved-quiz-launch'
        validate_status(x)
        self.assertEqual(x['controls']['gsc_child_directed_site_designation']['status'],'completed')
    def test_cloudflare_collection_must_be_separate(self):
        x=self.modified();x['separateQuizService']['requiresSeparatePublicCollectionDecision']=False
        with self.assertRaises(AssertionError):validate_status(x)

if __name__=='__main__':unittest.main()
