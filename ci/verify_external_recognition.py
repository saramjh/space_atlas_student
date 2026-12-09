#!/usr/bin/env python3
"""Verify factual, passive third-party publication and listing links only.

Original private correspondence is never input to this CI and cannot be
approved for quotation by this check. Passing never authorizes publication.
"""
from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
URLS = (
    "https://eusci.org.uk/2026/11/10/three-space-diagrams-three-missing-clues/",
    "https://worldlytribe.com/the-complete-guide-to-online-programs-for-homeschoolers-worldschoolers/",
    "https://www.learnamic.com/learning-resources/space-atlas",
    "https://ncase.org/programs/",
    "https://www.thehomeeddaily.co.uk/resources/science",
    "https://homeschool4free.com/science/",
)

class SectionParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.count = 0
        self.heading = 0
        self.anchors = []
        self.active = []
        self.ids = []
        self.labels = []
        self.text = []

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if d.get("id") == "published-and-listed":
            self.count += 1
            self.depth = 1
        elif self.depth:
            self.depth += 1
        if self.depth:
            if tag in ("img", "script", "iframe", "object", "embed", "form",
                       "link", "audio", "video"):
                self.active.append(tag)
            if any(k.startswith("on") for k in d):
                self.active.append("event-handler")
            if tag == "h2" and d.get("id") == "sa-recognition-title":
                self.heading += 1
            if tag == "a":
                self.anchors.append((d.get("href"), set((d.get("rel") or "").split())))
            if "id" in d:
                self.ids.append(d["id"])
            if "aria-labelledby" in d:
                self.labels.append(d["aria-labelledby"])

    def handle_endtag(self, tag):
        if self.depth:
            self.depth -= 1

    def handle_data(self, text):
        if self.depth:
            self.text.append(text)

source = (ROOT/"pages/index/content.html").read_text(encoding="utf-8")
styles = (ROOT/"assets/css/style.css").read_text(encoding="utf-8")
s = SectionParser()
s.feed(source)
assert s.count == 1 and s.heading == 1, "Recognition section/heading absent"
assert s.ids.count("sa-recognition-title") == 1
assert s.labels.count("sa-recognition-title") == 1
assert not s.active, f"Remote/active elements disallowed: {s.active}"
assert len(s.anchors) == 6 and len({url for url,_ in s.anchors}) == 6
assert {url for url,_ in s.anchors} == set(URLS), "Publisher evidence changed"
assert all({"noopener", "noreferrer"}.issubset(rel) for _,rel in s.anchors)
assert ".sa-recognition__groups" in styles
copy = " ".join(s.text).lower()
assert "published article" in copy and "free resources listed" in copy
assert not any(x in copy for x in (
    "endorsement", "certified", "paid kit review", "customer testimonials",
    "recommended by nasa", "teacher approved"
)), "Unapproved claims added"
built = ROOT/"public/index.html"
if built.exists():
    output = built.read_text(encoding="utf-8")
    assert output.count('id="published-and-listed"') == 1
    assert all(url in output for url in URLS)
    assert "sa-recognition__groups" in (ROOT/"public/assets/css/style.css").read_text(encoding="utf-8")
print("PUBLIC_RECOGNITION_SOURCE_GUARD_PASS links=6 active_embeds=0 private_quotes=0 published=NOT_AUTHORIZED")

