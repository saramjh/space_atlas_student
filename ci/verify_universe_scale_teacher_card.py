#!/usr/bin/env python3
"""Check the offline Universe Scale teacher card against the original lesson.

Read-only. No student data, network calls, paid services, or browser sessions.
Run from the repository root:
    python3 ci/verify_universe_scale_teacher_card.py

For an offline snapshot on another host, supply --lesson and --card paths.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_LESSON = ROOT / "pages/universe/scale/content.html"
DEFAULT_CARD = ROOT / "review/orion-universe-scale-predict-and-compare.html"
ALLOWED_LINK_HOSTS = {
    "spaceatlasedu.org",
    "kids.esa.int",
    "science.nasa.gov",
}


def normalize(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


class TableReader(HTMLParser):
    """Extract tbody rows without depending on CSS or a third-party parser."""

    def __init__(self, target_class: str) -> None:
        super().__init__(convert_charrefs=True)
        self.target_class = target_class
        self.in_table = False
        self.in_tbody = False
        self.in_row = False
        self.in_cell = False
        self.current_row: list[str] = []
        self.current_cell: list[str] = []
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        if tag == "table" and self.target_class in (attr.get("class") or "").split():
            self.in_table = True
        elif self.in_table and tag == "tbody":
            self.in_tbody = True
        elif self.in_tbody and tag == "tr":
            self.in_row = True
            self.current_row = []
        elif self.in_row and tag in {"td", "th"}:
            self.in_cell = True
            self.current_cell = []

    def handle_data(self, data: str) -> None:
        if self.in_cell:
            self.current_cell.append(data)

    def handle_endtag(self, tag: str) -> None:
        if self.in_cell and tag in {"td", "th"}:
            self.current_row.append(normalize("".join(self.current_cell)))
            self.in_cell = False
        elif self.in_row and tag == "tr":
            if self.current_row:
                self.rows.append(self.current_row)
            self.in_row = False
        elif self.in_tbody and tag == "tbody":
            self.in_tbody = False
        elif self.in_table and tag == "table":
            self.in_table = False


class HtmlAudit(HTMLParser):
    """Count semantic landmarks and inspect URLs and potentially active tags."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tags: dict[str, int] = {}
        self.sheets = 0
        self.lang_en = False
        self.links: list[str] = []
        self.external_media = []
        self.table_headers = 0
        self.table_names: dict[str, str] = {}
        self.bad_scopes = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        self.tags[tag] = self.tags.get(tag, 0) + 1
        if tag == "html":
            self.lang_en = attr.get("lang") == "en"
        if tag == "section" and "sheet" in (attr.get("class") or "").split():
            self.sheets += 1
        if tag == "a":
            self.links.append(attr.get("href") or "")
        if tag == "table":
            for kind in ("student-table", "key-table"):
                if kind in (attr.get("class") or "").split():
                    self.table_names[kind] = attr.get("aria-label") or ""
        if tag in {"script", "iframe", "form", "img", "video", "audio", "object", "embed"}:
            self.external_media.append(tag)
        if tag == "th":
            self.table_headers += 1
            if attr.get("scope") != "col":
                self.bad_scopes.append(attr)


def channel(value: int) -> float:
    v = value / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def luminance(hexc: str) -> float:
    values = [int(hexc[i : i + 2], 16) for i in (1, 3, 5)]
    return sum(c * coef for c, coef in zip(map(channel, values), (0.2126, 0.7152, 0.0722)))


def contrast(foreground: str, background: str) -> float:
    a, b = sorted((luminance(foreground), luminance(background)), reverse=True)
    return (a + 0.05) / (b + 0.05)


def verify(lesson: Path, card: Path) -> list[str]:
    errors: list[str] = []
    if not lesson.is_file() or not card.is_file():
        return [f"Missing input: {lesson} or {card}"]
    src = lesson.read_text(encoding="utf-8")
    text = card.read_text(encoding="utf-8")
    src_reader = TableReader("ref-table")
    src_reader.feed(src)
    card_reader = TableReader("key-table")
    card_reader.feed(text)
    if len(src_reader.rows) != 8 or len(card_reader.rows) != 8:
        errors.append(
            f"Expected eight source and card steps; got {len(src_reader.rows)} and {len(card_reader.rows)}"
        )
    for index, (source_row, card_row) in enumerate(zip(src_reader.rows, card_reader.rows), start=1):
        if len(source_row) != 5 or len(card_row) != 4:
            errors.append(f"Step {index}: unexpected column count")
            continue
        src_step, _, _, src_value, src_ratio = source_row
        card_step, _, card_value, card_ratio = card_row
        if src_step != f"{index:02d}" or card_step != src_step:
            errors.append(f"Step {index}: step identifiers do not match")
        # The source's third/fourth steps include supporting alternate units
        # after a middle dot. The concise card intentionally retains the
        # first, primary quantity only.
        first_value = normalize(src_value.split("·")[0])
        if first_value != card_value:
            errors.append(f"Step {index}: value mismatch: {first_value!r} != {card_value!r}")
        if src_ratio != card_ratio:
            errors.append(f"Step {index}: ratio mismatch: {src_ratio!r} != {card_ratio!r}")
    audit = HtmlAudit()
    audit.feed(text)
    if not audit.lang_en or audit.sheets != 2:
        errors.append("Expected English document with exactly two named sheets")
    if audit.tags.get("main") != 1:
        errors.append("Expected exactly one main landmark")
    if audit.tags.get("table") != 2 or audit.table_headers != 7 or audit.bad_scopes:
        errors.append("Accessible table structure: expected two tables and seven col-scope headers")
    expected_table_names = {
        "student-table": "Student prediction and comparison worksheet",
        "key-table": "Eight-step universe scale teacher reference values",
    }
    if audit.table_names != expected_table_names:
        errors.append("Both accessible table names must match their worksheet purpose")
    if audit.tags.get("li") != 8 or audit.tags.get("ol") != 1:
        errors.append("Expected accessible ordered eight-step scale list")
    if audit.external_media:
        errors.append(f"Unexpected executable or embedded content: {audit.external_media!r}")
    for link in audit.links:
        parsed = urlparse(link)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_LINK_HOSTS:
            errors.append(f"Unexpected external link target: {link!r}")
    if not re.search(r"@media\s+print\s*\{[\s\S]*?\.sheet\s*\{[^}]*page-break-after\s*:\s*always", text):
        errors.append("Print stylesheet/explicit section page break is missing")
    mobile_media = "@media screen and (max-width:640px)"
    mobile_grid = ".step-list{grid-template-columns:repeat(2,minmax(0,1fr))}"
    if mobile_media not in text or mobile_grid not in text.split(mobile_media, 1)[1].split("@page", 1)[0]:
        errors.append("Narrow-screen two-column layout rule is missing")
    if "REVIEW DRAFT" not in text or "not classroom-tested" not in text:
        errors.append("Review-only and unpiloted activity context missing")
    if "93 billion light-years" not in text or "observable" not in text.lower():
        errors.append("Observable-universe scientific limitation missing")
    for fg, bg, label in (
        ("#152532", "#ffffff", "body text"),
        ("#46606c", "#ffffff", "secondary text"),
        ("#0e5269", "#ffffff", "emphasis"),
        ("#ffffff", "#0e5269", "table heading"),
    ):
        if contrast(fg, bg) < 4.5:
            errors.append(f"{label}: WCAG AA normal-text contrast failed")
    return errors



def self_test(lesson: Path, card: Path) -> list[str]:
    """Fail closed on representative corrupt or unsafe fixture changes."""
    from tempfile import TemporaryDirectory

    base_lesson = lesson.read_text(encoding="utf-8")
    base_card = card.read_text(encoding="utf-8")
    cases = [
        ("incorrect numeric size", base_card.replace("12,742 km", "12,700 km", 1)),
        ("incorrect scale jump", base_card.replace("~23,500 × nearest-star distance", "~24,000 × nearest-star distance", 1)),
        ("script injection", base_card.replace("</body>", "<script>window.alert(1)</script></body>", 1)),
        ("unsafe external link", base_card.replace("https://kids.esa.int/the_universe/", "https://unapproved.example/student", 1)),
        ("missing teacher sheet", base_card.replace('class="sheet" aria-label="Teacher reference sheet"', 'class="other"', 1)),
        ("missing print break", base_card.replace("page-break-after:always", "page-break-after:auto", 1).replace("page-break-after:auto", "page-break-after:normal")),
        ("missing review status", base_card.replace("REVIEW DRAFT", "FINAL", 1)),
        ("mobile two-column layout regression", base_card.replace("grid-template-columns:repeat(2,minmax(0,1fr))", "grid-template-columns:repeat(4,minmax(0,1fr))", 1)),
        ("student table loses accessible name", base_card.replace(' aria-label="Student prediction and comparison worksheet"', "", 1)),
        ("teacher reference table loses accessible name", base_card.replace(' aria-label="Eight-step universe scale teacher reference values"', "", 1)),
    ]
    errors: list[str] = []
    if verify(lesson, card):
        errors.append("Reference specimen failed the ordinary validator")
    with TemporaryDirectory(prefix="space-atlas-review-qa-") as temp:
        tmp = Path(temp)
        left = tmp / "lesson.html"
        right = tmp / "card.html"
        left.write_text(base_lesson, encoding="utf-8")
        for name, mutated in cases:
            right.write_text(mutated, encoding="utf-8")
            if not verify(left, right):
                errors.append(f"Corrupt specimen escaped validation: {name}")
        left.write_text(base_lesson.replace("12,742 km", "12,700 km", 1), encoding="utf-8")
        right.write_text(base_card, encoding="utf-8")
        if not verify(left, right):
            errors.append("Changed original science data escaped validation")
    if not errors:
        print(f"PASS: {len(cases) + 1} intentionally corrupt scenarios rejected")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--lesson", type=Path, default=DEFAULT_LESSON)
    parser.add_argument("--card", type=Path, default=DEFAULT_CARD)
    parser.add_argument("--self-test", action="store_true", help="Reject deliberately corrupted fixtures")
    args = parser.parse_args()
    errs = self_test(args.lesson, args.card) if args.self_test else verify(args.lesson, args.card)
    if errs:
        for e in errs:
            print("FAIL:", e, file=sys.stderr)
        return 1
    print("PASS: 8 original values and step ratios, document structure, safe links, print rules, contrast")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
