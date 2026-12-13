#!/usr/bin/env python3
"""Fail-closed regression checks for the actual public Space Atlas privacy disclosure.

Runs against disposable snapshots of built pages; never changes original assets,
Google settings, learner records or the deployed website.
"""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PrivacyDisclosureRegression(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="space-atlas-privacy-ci-")
        self.addCleanup(self.tmp.cleanup)
        self.fixture = Path(self.tmp.name)
        paths = (
            "ci/verify_privacy.py",
            "pages/privacy/meta.json",
            "public/index.html",
            "public/privacy/index.html",
            "public/sitemap.xml",
        )
        for name in paths:
            original = ROOT / name
            self.assertTrue(original.is_file(), f"Build fixture missing: {name}")
            target = self.fixture / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(original, target)

    def run_check(self):
        return subprocess.run(
            [sys.executable, str(self.fixture / "ci/verify_privacy.py")],
            cwd=self.fixture,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )

    def replace_once(self, path, original, replacement, all_occurrences=False):
        target = self.fixture / path
        body = target.read_text(encoding="utf-8")
        self.assertIn(original, body, f"Expected notice not found in {path}")
        updated = body.replace(original, replacement) if all_occurrences else body.replace(original, replacement, 1)
        target.write_text(updated, encoding="utf-8")

    def assert_fails_closed(self, expected):
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertIn(expected, result.stderr + result.stdout)

    def test_current_public_disclosure_passes(self):
        result = self.run_check()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PASS: privacy notice", result.stdout)

    def test_under_13_guidance_cannot_disappear(self):
        self.replace_once(
            "public/privacy/index.html",
            "children under 13",
            "young visitors",
            all_occurrences=True,
        )
        self.assert_fails_closed("explicit under-13 guidance")

    def test_homepage_child_use_referral_cannot_disappear(self):
        self.replace_once(
            "public/index.html",
            "child-use guidance",
            "further information",
        )
        self.assert_fails_closed("child-use privacy link missing")

    def test_consent_qualification_cannot_disappear(self):
        self.replace_once(
            "public/privacy/index.html",
            "Account-level consent behavior cannot be established from this static page alone",
            "Consent is established",
        )
        self.assert_fails_closed("missing verified setting or qualification")

    def test_privacy_page_cannot_load_adsense(self):
        self.replace_once(
            "public/privacy/index.html",
            "</head>",
            '<script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script></head>',
        )
        self.assert_fails_closed("privacy notice must not serve AdSense placements")

    def test_privacy_link_cannot_disappear(self):
        self.replace_once(
            "public/index.html",
            'href="/privacy/"',
            'href="/elsewhere/"',
        )
        self.assert_fails_closed("privacy footer must appear once")


if __name__ == "__main__":
    unittest.main()
