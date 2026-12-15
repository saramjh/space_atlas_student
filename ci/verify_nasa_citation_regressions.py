#!/usr/bin/env python3
"""Keep repaired NASA citations from regressing. Offline, dependency-free check."""
from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "galaxies/types": (
        "https://spaceplace.nasa.gov/galaxies/en/",
        "https://spaceplace.nasa.gov/galactic-explorer/en/",
    ),
    "galaxies/milky-way": (
        "https://science.nasa.gov/resource/where-is-earth-in-the-milky-way/",
        "https://science.nasa.gov/asset/webb/milky-way-and-our-location/",
    ),
    "learn/read-space-images": (
        "https://science.nasa.gov/mission/hubble/science/behind-the-pictures/",
        "https://science.nasa.gov/mission/webb/science-overview/science-explainers/how-are-webbs-full-color-images-made/",
    ),
}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.hrefs.append(href)


def problems(html, old, replacement):
    parsed = Links()
    parsed.feed(html)
    found = []
    if old in parsed.hrefs:
        found.append("deprecated NASA citation is still linked")
    if replacement not in parsed.hrefs:
        found.append("current official NASA citation is missing")
    return found


def main():
    failures = []
    for lesson, (old, replacement) in CASES.items():
        source = ROOT / "pages" / lesson / "content.html"
        generated = ROOT / "public" / lesson / "index.html"
        for file in (source, generated):
            if not file.is_file():
                failures.append(f"{file.relative_to(ROOT)}: missing source or build output")
                continue
            for reason in problems(file.read_text(encoding="utf-8"), old, replacement):
                failures.append(f"{file.relative_to(ROOT)}: {reason}")
        # Ensure this guard detects both common classes of citation regression.
        good = f'<a href="{replacement}">NASA</a>'
        if problems(good, old, replacement):
            failures.append(f"{lesson}: valid fixture failed")
        broken = f'<a href="{old}">NASA</a>'
        if len(problems(broken, old, replacement)) != 2:
            failures.append(f"{lesson}: regression fixture was not rejected")
    for failure in failures:
        print("NASA_CITATION_REGRESSION " + failure, file=sys.stderr)
    if failures:
        return 1
    print(f"NASA citation regression: {len(CASES)} lessons, source and generated HTML PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
