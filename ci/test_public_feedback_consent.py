#!/usr/bin/env python3
"""Build-time gate for explicitly consented, free-resource testimonials."""
import copy
import hashlib
import json
import unittest
from unittest.mock import patch
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import build

BASE = {
    "id":"synthetic-reviewer",
    "quote":"A deliberately synthetic sample <script>alert(1)</script> & test.",
    "attribution":"Synthetic reviewer, Sample publisher",
    "reviewerUrl":"https://example.org/sample?x=1&y=2",
    "materialPath":"/earth/seasons/",
    "consent": {
        "approved":True,
        "quoteSha256":"",
        "approvedAttribution":"Synthetic reviewer, Sample publisher",
        "allowedPlacement":"https://spaceatlasedu.org/#external-feedback",
        "allowedMaterialPath":"/earth/seasons/",
        "approvedReviewerUrl":"https://example.org/sample?x=1&y=2",
        "privateEvidenceSha256":"a"*64,
    },
}
BASE["consent"]["quoteSha256"]=hashlib.sha256(BASE["quote"].encode("utf8")).hexdigest()

def render(entries):
    manifest={"schemaVersion":1,"entries":entries}
    orig=build.read
    def fake_read(path):
        if Path(path)==build.ROOT/"data"/"public-feedback.json":
            return json.dumps(manifest)
        return orig(path)
    with patch.object(build,"read",side_effect=fake_read):
        return build.render_public_feedback()

class ConsentGate(unittest.TestCase):
    def test_release_manifest_validates_with_zero_or_approved_entries(self):
        manifest=json.loads((ROOT/"data/public-feedback.json").read_text("utf8"))
        self.assertEqual(manifest["schemaVersion"],1)
        self.assertIsInstance(manifest["entries"],list)
        html=build.render_public_feedback()
        if manifest["entries"]:
            self.assertIn('id="external-feedback"',html)
        else:
            self.assertEqual(html,"")
    def test_approved_synthetic_case_escapes_html(self):
        html=render([copy.deepcopy(BASE)])
        self.assertIn('id="external-feedback"',html)
        self.assertIn('&lt;script&gt;',html)
        self.assertNotIn("<script>",html)
        self.assertIn("x=1&amp;y=2",html)
    def test_unapproved_refused(self):
        row=copy.deepcopy(BASE);row["consent"]["approved"]=False
        with self.assertRaises(ValueError):render([row])
    def test_quote_change_without_new_receipt_refused(self):
        row=copy.deepcopy(BASE);row["quote"]="Altered sample."
        with self.assertRaises(ValueError):render([row])
    def test_attribution_change_refused(self):
        row=copy.deepcopy(BASE);row["attribution"]="Another person"
        with self.assertRaises(ValueError):render([row])
    def test_wrong_placement_refused(self):
        row=copy.deepcopy(BASE);row["consent"]["allowedPlacement"]="https://shop.spaceatlasedu.org/"
        with self.assertRaises(ValueError):render([row])
    def test_paid_shop_path_refused(self):
        row=copy.deepcopy(BASE);row["materialPath"]="/teaching-resources/"
        row["consent"]["allowedMaterialPath"]="/teaching-resources/"
        with self.assertRaises(ValueError):render([row])
    def test_sitewide_free_site_feedback_with_exact_home_approval(self):
        row=copy.deepcopy(BASE)
        row["materialPath"]="/"
        row["consent"]["allowedMaterialPath"]="/"
        html=render([row])
        self.assertIn('href="/"',html)
        self.assertIn('id="external-feedback"',html)
    def test_homepage_scope_cannot_expand_from_lesson_consent(self):
        row=copy.deepcopy(BASE)
        row["materialPath"]="/"
        with self.assertRaises(ValueError):render([row])
    def test_missing_private_evidence_refused(self):
        row=copy.deepcopy(BASE);row["consent"]["privateEvidenceSha256"]=""
        with self.assertRaises(ValueError):render([row])
    def test_duplicate_refused(self):
        with self.assertRaises(ValueError):render([copy.deepcopy(BASE),copy.deepcopy(BASE)])
    def test_non_https_reviewer_link_refused(self):
        row=copy.deepcopy(BASE);row["reviewerUrl"]="javascript:alert(1)"
        row["consent"]["approvedReviewerUrl"]="javascript:alert(1)"
        with self.assertRaises(ValueError):render([row])
    def test_private_reply_without_public_url_is_publishable_only_with_consent(self):
        row=copy.deepcopy(BASE)
        row["reviewerUrl"]=None
        row["consent"]["approvedReviewerUrl"]=None
        html=render([row])
        self.assertIn('id="external-feedback"',html)
        self.assertNotIn("Reviewer website",html)
        self.assertNotIn("Public context",html)
        self.assertIn("Resource discussed",html)
    def test_reviewer_link_change_without_permission_refused(self):
        row=copy.deepcopy(BASE)
        row["reviewerUrl"]="https://different.example.org/"
        with self.assertRaises(ValueError):render([row])
    def test_blank_reviewer_link_refused(self):
        row=copy.deepcopy(BASE)
        row["reviewerUrl"]=""
        row["consent"]["approvedReviewerUrl"]=""
        with self.assertRaises(ValueError):render([row])
    def test_extra_fields_refused(self):
        row=copy.deepcopy(BASE);row["privateEmail"]="not public"
        with self.assertRaises(ValueError):render([row])
    def test_public_manifest_has_no_private_email_addresses_or_thread_fields(self):
        raw=(ROOT/"data/public-feedback.json").read_text("utf8")
        import re
        address_pattern=r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
        self.assertIsNotNone(re.search(address_pattern,"synthetic.person@example.org"))
        self.assertIsNone(re.search(address_pattern,raw))
        parsed=json.loads(raw)
        for item in parsed.get("entries",[]):
            self.assertNotIn("privateEmail",item)
            self.assertNotIn("messageId",item)
            self.assertNotIn("threadId",item)

    def test_consented_attribution_does_not_fail_a_name_blacklist(self):
        row=copy.deepcopy(BASE)
        row["attribution"]="Example Reviewer, Independent Science Publisher"
        row["consent"]["approvedAttribution"]=row["attribution"]
        self.assertIn("Example Reviewer",render([row]))

    def test_two_distinct_consented_synthetic_reviews_render(self):
        first=copy.deepcopy(BASE)
        second=copy.deepcopy(BASE)
        second["id"]="synthetic-reviewer-two"
        second["quote"]="A second artificial review for regression testing."
        second["consent"]["quoteSha256"]=hashlib.sha256(second["quote"].encode("utf8")).hexdigest()
        second["reviewerUrl"]=None
        second["consent"]["approvedReviewerUrl"]=None
        html=render([first,second])
        self.assertEqual(html.count('class="external-feedback-item"'),2)

if __name__=="__main__":
    unittest.main()
