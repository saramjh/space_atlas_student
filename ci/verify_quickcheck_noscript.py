#!/usr/bin/env python3
"""Regression test: both first-party Quick Checks explain their JS dependency.

Run after `python build.py`: python ci/verify_quickcheck_noscript.py.
The activity content remains from original source; this is not a privacy or
production-release gate and grants no publication rights.
"""
from __future__ import annotations
from html.parser import HTMLParser
from pathlib import Path
import sys

BASE = Path(__file__).resolve().parents[1]
LESSONS = {
    "black-holes": (
        BASE / "pages/black-holes/content.html",
        BASE / "public/black-holes/index.html",
    ),
    "milky-way": (
        BASE / "pages/galaxies/milky-way/content.html",
        BASE / "public/galaxies/milky-way/index.html",
    ),
}
NOTE = ("Interactive questions need JavaScript. The labeled diagrams and "
        "science references on this page remain available.")
MARKER = '<noscript><p class="viz-noscript-note">' + NOTE + '</p></noscript>'
TITLE = '<h2>Quick check.</h2>'
GRID = '<div class="scale-grid">'

class NoteElements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.notes = 0
        self.in_note = False
        self.text = []
        self.quiz_question = 0
        self.quiz_options = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "p" and "viz-noscript-note" in a.get("class", "").split():
            self.notes += 1
            self.in_note = True
        if a.get("id") == "quizQuestion":
            self.quiz_question += 1
        if a.get("id") == "quizOptions":
            self.quiz_options += 1

    def handle_data(self, data):
        if self.in_note:
            self.text.append(data)

    def handle_endtag(self, tag):
        if tag == "p" and self.in_note:
            self.in_note = False

def errors(html: str) -> list[str]:
    results = []
    if html.count(MARKER) != 1:
        results.append("exactly_one_note")
    title_index = html.find(TITLE)
    marker_index = html.find(MARKER)
    grid_index = html.find(GRID, title_index)
    if not (title_index >= 0 and title_index < marker_index < grid_index):
        results.append("notice_between_quickcheck_heading_and_grid")
    if '<p id="quizQuestion"></p>' not in html:
        results.append("preserve_original_quiz_question")
    if '<div class="quiz-options" id="quizOptions"></div>' not in html:
        results.append("preserve_original_quiz_options")
    if 'id="quizRetry" hidden' not in html:
        results.append("preserve_hidden_retry")
    parser = NoteElements()
    parser.feed(html)
    if parser.notes < 1 or NOTE not in "".join(parser.text):
        results.append("noscript_readable_text")
    if parser.quiz_question != 1 or parser.quiz_options != 1:
        results.append("one_quiz_container")
    return results

def main():
    actual = 0
    for name, (source, built) in LESSONS.items():
        for label, file in (("source", source), ("built", built)):
            if not file.exists():
                raise SystemExit(f"Missing {label}: {file}")
            html = file.read_text(encoding="utf-8")
            issues = errors(html)
            if issues:
                raise SystemExit(f"{name}/{label}: {issues}")
            actual += 1
    original = next(iter(LESSONS.values()))[0].read_text(encoding="utf-8")
    mutants = {
        "remove_note": original.replace(MARKER, ""),
        "duplicate_note": original.replace(MARKER, MARKER + MARKER),
        "move_note_after_quiz": original.replace(MARKER, "").replace(
            '<div class="quiz-options" id="quizOptions"></div>',
            '<div class="quiz-options" id="quizOptions"></div>' + MARKER),
        "invent_empty_answer": original.replace(
            '<p id="quizQuestion"></p>', '<p id="quizQuestion">No question</p>'),
    }
    missed = [name for name, html in mutants.items() if not errors(html)]
    if missed:
        raise SystemExit(f"Failed to catch mutants: {missed}")
    css = (BASE / "assets/css/style.css").read_text(encoding="utf-8")
    if ".viz-noscript-note" not in css:
        raise SystemExit("Existing accessible note style missing")
    print(f"Quick Check no-JS guard: {actual}/4 source/build documents, "
          f"{len(mutants)}/4 negative mutations, existing CSS PASS")

if __name__ == "__main__":
    sys.exit(main() or 0)
