#!/usr/bin/env python3
"""Fail-closed source/build no-JavaScript guard for every Quick Check.

All original quiz question/answer containers remain unchanged. JavaScript
controls the interactive lesson normally; the first-party explanation appears
only in a <noscript> paragraph when JavaScript is disabled.
"""
from __future__ import annotations
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "pages"
PUBLIC = ROOT / "public"
EXPECTED_MINIMUM = 28
PREFIX = "Interactive questions need JavaScript."
NOTE = re.compile(r'<noscript><p class="viz-noscript-note">Interactive questions need JavaScript\.[^<]*</p></noscript>')
QUIZ = '<p id="quizQuestion"></p>'
OPTIONS = '<div class="quiz-options" id="quizOptions"></div>'
ORIGINAL_TWO = {"black-holes", "galaxies/milky-way"}

class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.notes = 0
        self.quiz = 0
        self.options = 0
        self.noscript = 0
        self.content = ""
        self.in_original_note = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "noscript":
            self.noscript += 1
        if tag == "p" and "viz-noscript-note" in a.get("class", "").split():
            self.notes += 1
            self.in_original_note = True
        if a.get("id") == "quizQuestion":
            self.quiz += 1
        if a.get("id") == "quizOptions":
            self.options += 1
    def handle_data(self, data):
        if self.in_original_note:
            self.content += data
    def handle_endtag(self, tag):
        if tag == "p" and self.in_original_note:
            self.in_original_note = False

def issues(html: str) -> list[str]:
    errors = []
    matches = list(NOTE.finditer(html))
    if len(matches) != 1:
        errors.append("exactly_one_approved_quiz_noscript_notice")
    quiz_pos = html.find(QUIZ)
    if quiz_pos < 0 or html.count(QUIZ) != 1:
        errors.append("original_unmodified_empty_quiz_question")
    if html.count(OPTIONS) != 1:
        errors.append("original_unmodified_quiz_options")
    if len(matches)==1 and (quiz_pos < 0 or not 0 < quiz_pos - matches[0].end() <= 1300):
        errors.append("approved_notice_before_nearby_quiz")
    p = Parser()
    p.feed(html)
    if p.quiz != 1 or p.options != 1 or p.notes < 1 or PREFIX not in p.content:
        errors.append("parser_quiz_and_readable_notice")
    if 'id="quizFeedback"' not in html or 'id="quizRetry"' not in html:
        errors.append("original_feedback_and_retry_preserved")
    return errors

def main() -> int:
    pages = []
    for src in sorted(SOURCE.rglob("content.html")):
        text = src.read_text(encoding="utf-8")
        if 'id="quizQuestion"' in text:
            pages.append(src)
    if len(pages) != EXPECTED_MINIMUM:
        raise SystemExit(f"Expected exactly {EXPECTED_MINIMUM} original Quick Check lessons, got {len(pages)}.")
    checked = 0
    for src in pages:
        rel = src.relative_to(SOURCE)
        slug = rel.parent.as_posix()
        public = (PUBLIC / ("index.html" if slug == "index" else slug+"/index.html"))
        for label,path in (("source",src),("built",public)):
            if not path.is_file():
                raise SystemExit(f"Built target missing: {path}")
            bad = issues(path.read_text(encoding="utf-8"))
            if bad:
                raise SystemExit(f"{slug} {label}: {bad}")
            checked += 1
    if len(pages)!=28 or checked != 56:
        raise SystemExit("Unexpected source or build coverage.")
    first = pages[0].read_text(encoding="utf-8")
    note = NOTE.search(first)
    assert note is not None
    original = note.group(0)
    quiz = first.find(QUIZ)
    variants = {
        "missing_notice":first.replace(original,"",1),
        "duplicated_notice":first.replace(original,original+original,1),
        "mutated_notice":first.replace(PREFIX,"Enable scripting now.",1),
        "wrong_location":first.replace(original,"",1).replace(QUIZ,QUIZ+original,1),
        "quiz_question_modified":first.replace(QUIZ,'<p id="quizQuestion">No quiz</p>',1),
        "options_removed":first.replace(OPTIONS,"",1),
        "feedback_removed":first.replace('id="quizFeedback"','id="otherFeedback"',1),
    }
    failures = [label for label,broken in variants.items() if not issues(broken)]
    if failures:
        raise SystemExit(f"Mutation detection failed: {failures}")
    css=(ROOT/"assets/css/style.css").read_text(encoding="utf-8")
    if ".viz-noscript-note" not in css:
        raise SystemExit("Existing no-JS notice style missing.")
    print(f"All Quick Checks: {len(pages)}/28 original lessons, "
          f"{checked}/56 source+built HTML documents, "
          f"{len(variants)}/{len(variants)} invalid mutations detected, CSS PASS")
    return 0

if __name__ == "__main__":
    sys.exit(main())
