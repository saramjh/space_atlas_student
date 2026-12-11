#!/usr/bin/env python3
"""Regression gate for the three NASA citations repaired under issue #8.

Checks the exact published lesson sources and built HTML without network calls,
relying on a separately verified NASA destination review for link relevance.
"""
from __future__ import annotations

import argparse
import re
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Original issue #8: exact decommissioned URLs and source-owner accepted targets.
CITATIONS = (
    (
        "galaxies/types",
        "Types of Galaxies",
        "https://spaceplace.nasa.gov/galaxies/en/",
        "https://spaceplace.nasa.gov/galactic-explorer/en/",
    ),
    (
        "galaxies/milky-way",
        "Where Is Earth in the Milky Way?",
        "https://science.nasa.gov/resource/where-is-earth-in-the-milky-way/",
        "https://science.nasa.gov/asset/webb/milky-way-and-our-location/",
    ),
    (
        "learn/read-space-images",
        "Why do some NASA images look fake?",
        "https://science.nasa.gov/mission/hubble/science/behind-the-pictures/",
        "https://science.nasa.gov/mission/hubble/overview/faqs/",
    ),
)


def verify(root: Path) -> list[str]:
    failures = []
    for route, title, retired, approved in CITATIONS:
        for file in (
            root / "pages" / route / "content.html",
            root / "public" / route / "index.html",
        ):
            if not file.is_file():
                failures.append(f"Missing original source or built page: {file}")
                continue
            html = file.read_text(encoding="utf-8")
            if html.count(approved) != 1:
                failures.append(f"Expected one source-owned NASA href, got {html.count(approved)}: {file}")
            # Verify the target belongs to the intended lesson's reference item,
            # not an unrelated header, sidebar or hidden source.
            item = re.search(
                r"<li>\s*<div class=\"num\">[0-9]+</div>\s*"
                r"<div>\s*<b>" + re.escape(title) + r"</b>.*?</li>",
                html,
                re.DOTALL,
            )
            if item is None:
                failures.append(f"NASA reference item missing or retitled: {file}")
            elif 'href="' + approved + '"' not in item.group(0):
                failures.append(f"NASA target not attached to intended reference: {file}")
    # Reject a retired URL introduced on any other page, in source or rendered HTML.
    retired_urls = tuple(record[2] for record in CITATIONS)
    for directory, filename in (("pages", "content.html"), ("public", "index.html")):
        for page in (root / directory).rglob(filename):
            html = page.read_text(encoding="utf-8")
            for url in retired_urls:
                if url in html:
                    failures.append(f"Retired NASA citation in {page.relative_to(root)}: {url}")
    return failures


def self_test(root: Path) -> int:
    baseline = verify(root)
    if baseline:
        raise AssertionError("Baseline invalid: " + "; ".join(baseline))
    scenarios = (
        ("galaxy source old URL", "galaxies/types", True, 0),
        ("milky way source old URL", "galaxies/milky-way", True, 1),
        ("Hubble FAQ source old URL", "learn/read-space-images", True, 2),
        ("galaxy rendered old URL", "galaxies/types", False, 0),
        ("Hubble FAQ rendered old URL", "learn/read-space-images", False, 2),
        ("source link duplicate", "galaxies/types", True, 0),
        ("source link detached from item", "learn/read-space-images", True, 2),
        ("retired URL in unrelated lesson source", "universe/scale", True, 0),
        ("retired URL in unrelated built lesson", "universe/scale", False, 2),
    )
    rejected = 0
    with tempfile.TemporaryDirectory(prefix="orion-nasa-links-") as temp:
        fixture = Path(temp)
        for route, _, _, _ in CITATIONS:
            for prefix, filename in (("pages", "content.html"), ("public", "index.html")):
                source = root / prefix / route / filename
                dest = fixture / prefix / route / filename
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, dest)
        for prefix, filename in (("pages", "content.html"), ("public", "index.html")):
            extra = root / prefix / "universe" / "scale" / filename
            dest = fixture / prefix / "universe" / "scale" / filename
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(extra, dest)
        for name, route, original_source, index in scenarios:
            prefix, filename = ("pages", "content.html") if original_source else ("public", "index.html")
            target = fixture / prefix / route / filename
            original = target.read_text(encoding="utf-8")
            _, title, retired, approved = CITATIONS[index]
            if name.startswith("retired URL in unrelated"):
                mutated = original + '\n<a href="' + retired + '">Retired NASA source</a>\n'
            elif name == "source link duplicate":
                mutated = original.replace(approved, approved + ' ' + approved, 1)
            elif name == "source link detached from item":
                mutated = original.replace("<b>" + title + "</b>", "<b>Unrelated source item</b>", 1)
            else:
                mutated = original.replace(approved, retired, 1)
            if mutated == original:
                raise AssertionError("Test fixture did not mutate: " + name)
            target.write_text(mutated, encoding="utf-8")
            if not verify(fixture):
                raise AssertionError("Source regression was not rejected: " + name)
            target.write_text(original, encoding="utf-8")
            rejected += 1
    print(f"NASA_SOURCE_LINKS_SELF_TEST_PASS: {rejected}/{len(scenarios)} regressions rejected")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Check issue #8 NASA link regression.")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    errors = verify(ROOT)
    if errors:
        for failure in errors:
            print("FAIL:", failure, file=sys.stderr)
        raise SystemExit(1)
    print("NASA_SOURCE_CITATIONS_PASS: three original NASA hrefs in source and built HTML")
    if args.self_test:
        raise SystemExit(self_test(ROOT))
