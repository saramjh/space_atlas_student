#!/usr/bin/env python3
"""Contract: Classroom sharing points only to static offline teaching materials.

All three teacher pages share only first-party printable materials without page
analytics or ads. Verify exact canonical targets, source files, copied public
handouts, and source plus built share links. Unapproved model links remain held.
No network requests or provider-account changes are required.
"""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import sys

ROOT = Path(__file__).resolve().parents[1]
LESSONS = ("earth/seasons", "moon/phases", "universe/scale")
SHARE_TARGETS = {
    "earth/seasons": "/assets/handouts/earth-seasons-two-models.pdf",
    "moon/phases": "/assets/handouts/moon-phases-cer.html",
    "universe/scale": "/assets/handouts/universe-scale-compare.html",
}
OLD = "https://saramjh.github.io/space_atlas_student/"
NEW = "https://spaceatlasedu.org/"


class ClassroomLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        properties = dict(attrs)
        if "teacher-classroom-share" in properties.get("class", "").split():
            self.hrefs.append(properties.get("href"))


def check_lesson(lesson, filename):
    html = filename.read_text(encoding="utf-8")
    parser = ClassroomLinks()
    parser.feed(html)
    expected_path = SHARE_TARGETS[lesson]

    if expected_path is None:
        assert len(parser.hrefs) == 0, (filename, "unready model has direct Classroom share", parser.hrefs)
        assert "classroom.google.com/share?" not in html, (filename, "unapproved alternate Classroom share")
        print("CLASSROOM_STATIC_SHARE_HELD", filename.relative_to(ROOT))
        return

    assert len(parser.hrefs) == 1, (filename, "expected one static-material Classroom link", parser.hrefs)
    href = parser.hrefs[0]
    assert href and OLD not in href, (filename, "legacy share href")
    outer = urlsplit(href)
    assert (outer.scheme, outer.netloc, outer.path) == (
        "https", "classroom.google.com", "/share"
    ), (filename, "Classroom share endpoint mismatch", href)
    outer_params = parse_qs(outer.query, strict_parsing=True)
    assert list(outer_params) == ["url"], (filename, "unexpected outer arguments", outer_params)
    assert len(outer_params["url"]) == 1
    once_decoded = outer_params["url"][0]
    assert not once_decoded.startswith("https%3A"), (filename, "double encoded url")
    target = urlsplit(once_decoded)
    assert (target.scheme, target.netloc, target.path) == (
        "https", "spaceatlasedu.org", expected_path
    ), (filename, "Classroom must share the static teaching material", once_decoded)
    assert not target.query and not target.fragment, (filename, "tracking parameters or fragments on student material", once_decoded)

    source = ROOT / expected_path.lstrip("/")
    published = ROOT / "public" / expected_path.lstrip("/")
    assert source.is_file(), (filename, "static teaching material is missing", expected_path)
    assert published.is_file(), (filename, "generated static teaching material is missing", expected_path)
    for asset in (source, published):
        if asset.suffix == ".pdf":
            assert asset.read_bytes().startswith(b"%PDF-"), (filename, "teaching PDF is invalid", asset)
        else:
            asset_html = asset.read_text(encoding="utf-8").lower()
            for forbidden in ("<script", "adsbygoogle", "googletagmanager", "gtag(", "<form", "<iframe"):
                assert forbidden not in asset_html, (filename, "static handout contains active code, ads, tracking or forms", asset, forbidden)
    print("CLASSROOM_STATIC_SHARE_PASS", filename.relative_to(ROOT), once_decoded)


def main():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    assert OLD not in readme, "README retains legacy GitHub Pages links"
    # Verify the original navigation/teacher anchors by link identity rather
    # than counting every spaceatlasedu.org URL. README visuals legitimately
    # add linked screenshots and captions to the same canonical domain.
    required_readme_anchors = (
        f"[Explore Space Atlas]({NEW})",
        f"[What's New]({NEW}updates/)",
        f"[Classroom learning]({NEW}moon/phases/)",
        f"[Update notes for educators]({NEW}updates/#for-educators)",
        f"[Technical history]({NEW}updates/#for-builders)",
        f"[What's New page]({NEW}updates/)",
    )
    for link in required_readme_anchors:
        assert readme.count(link) == 1, ("README required canonical link missing/duplicated", link)
    for anchor in ("#for-educators", "#for-builders"):
        assert (NEW + "updates/" + anchor) in readme, "README lost anchor " + anchor
    for lesson in LESSONS:
        check_lesson(lesson, ROOT / "pages" / lesson / "content.html")
        generated = ROOT / "public" / lesson / "index.html"
        assert generated.is_file(), f"Build output missing: {generated}"
        check_lesson(lesson, generated)
    print("CANONICAL_STATIC_SHARE_RELEASE_READY", "3 static printable Classroom shares with source/public asset checks; README canonical links intact; child-direct site privacy remains separately gated")


if __name__ == "__main__":
    try:
        main()
    except (AssertionError, ValueError, OSError) as exc:
        print("CANONICAL_SHARE_RELEASE_HOLD", exc, file=sys.stderr)
        raise SystemExit(1)
