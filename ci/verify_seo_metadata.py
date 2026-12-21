#!/usr/bin/env python3
"""Validate built metadata against authored content, not only tag presence."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
import struct
import xml.etree.ElementTree as ET

PREFIX = "https://spaceatlasedu.org/"
PUBLIC = Path("public")


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.metas = {}
        self.canonical = []
        self.title = ""
        self._in_head = False
        self._title = False
        self._jsonld = False
        self.jsonld = ""
        self.h1 = 0

    def handle_starttag(self, tag, attrs):
        props = dict(attrs)
        if tag == "head":
            self._in_head = True
        if tag == "meta":
            key = props.get("name") or props.get("property")
            if key:
                if key in self.metas:
                    raise AssertionError(f"Duplicate meta {key}")
                self.metas[key] = (props.get("content"), props)
        elif tag == "link" and props.get("rel") == "canonical":
            self.canonical.append(props.get("href"))
        elif tag == "title" and self._in_head:
            self._title = True
        elif tag == "script" and props.get("type") == "application/ld+json":
            self._jsonld = True
        elif tag == "h1":
            self.h1 += 1

    def handle_data(self, data):
        if self._title:
            self.title += data
        if self._jsonld:
            self.jsonld += data

    def handle_endtag(self, tag):
        if tag == "title":
            self._title = False
        if tag == "head":
            self._in_head = False
        if tag == "script":
            self._jsonld = False


source_pages = sorted(Path("pages").rglob("meta.json"))
canonical_urls = set()
for path in source_pages:
    meta = json.loads(path.read_text(encoding="utf-8"))
    rel = meta["path"].lstrip("/")
    file = PUBLIC / rel / "index.html"
    assert file.is_file(), f"Missing output {file}"
    parsed = Head()
    parsed.feed(file.read_text(encoding="utf-8"))
    canonical = meta["canonical"]
    expected_title = meta.get("documentTitle", meta["title"])
    assert isinstance(expected_title, str) and expected_title.strip(), f"{rel}: invalid document title"
    assert parsed.title == expected_title, f"{rel}: title altered"
    assert parsed.h1 == 1, f"{rel}: H1 count {parsed.h1}"
    assert parsed.canonical == [canonical], f"{rel}: canonical mismatch"
    assert parsed.metas["description"][0] == meta["description"], f"{rel}: truncated/malformed description {parsed.metas['description']}"
    assert set(parsed.metas["description"][1]) == {"name", "content"}, f"{rel}: broken meta attribute quoting"
    for og_name, source_key in (
        ("og:url", "canonical"),
        ("og:title", "ogTitle"),
        ("og:description", "ogDescription"),
        ("og:image", "ogImage"),
    ):
        assert parsed.metas[og_name][0] == meta[source_key], f"{rel}: {og_name} mismatch"
    assert parsed.metas["twitter:image"][0] == meta["ogImage"], f"{rel}: Twitter image mismatch"
    image = urlsplit(meta["ogImage"])
    assert (image.scheme, image.netloc) == ("https", "spaceatlasedu.org"), f"{rel}: unreviewed external share image"
    image_file = PUBLIC / image.path.lstrip("/")
    assert image_file.is_file(), f"{rel}: missing built share image {image_file}"
    if image_file.name == "space-atlas-share-v1.png":
        png = image_file.read_bytes()
        assert png[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", png[16:24]) == (1200, 630), "Invalid share image geometry"
        assert len(png) < 200_000, "Share image exceeds budget"
    assert "noindex" not in (parsed.metas.get("robots", ("",))[0] or ""), f"{rel}: noindex"
    data = json.loads(parsed.jsonld)
    assert data["@context"] == "https://schema.org"
    graph = data["@graph"]
    # FAQ markup was previously generated from answers absent from visible page text.
    # Do not reinstate hidden FAQ rich-result claims without explicit visible Q&A.
    assert all(node.get("@type") != "FAQPage" for node in graph), f"{rel}: unsupported FAQPage markup"
    typ = meta.get("pageType", "LearningResource")
    resources = [node for node in graph if node.get("@type") == typ]
    assert len(resources) == 1, f"{rel}: expected one {typ}"
    resource = resources[0]
    assert resource["url"] == canonical and resource["name"] == meta["jsonldName"], f"{rel}: JSON-LD identity mismatch"
    assert resource["description"] == meta["jsonldDescription"], f"{rel}: JSON-LD explanation mismatch"
    if typ == "LearningResource" or "image" in resource:
        assert resource["image"] == meta["ogImage"], f"{rel}: JSON-LD image mismatch"
    assert canonical.startswith(PREFIX), f"{rel}: wrong canonical host/prefix"
    assert canonical not in canonical_urls, f"Duplicate canonical {canonical}"
    canonical_urls.add(canonical)

sitemap = ET.parse(PUBLIC / "sitemap.xml")
ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
locations = [element.text for element in sitemap.findall(".//s:loc", ns)]
# This published, separately printable adult-teacher handout is intentionally
# not a rendered pages/** page. Verify its on-disk content and its exact URL.
teacher_handout_url = PREFIX + "assets/handouts/star-life-cycle-two-paths.html"
teacher_handout_file = PUBLIC / "assets/handouts/star-life-cycle-two-paths.html"
assert teacher_handout_file.is_file(), "Sitemap teacher handout must be deployed"
teacher_handout_html = teacher_handout_file.read_text(encoding="utf-8")
teacher_handout_head = Head()
teacher_handout_head.feed(teacher_handout_html)
assert teacher_handout_head.canonical == [teacher_handout_url], "Standalone teacher handout canonical mismatch"
assert teacher_handout_head.h1 == 2, "Standalone student sheet and teacher key headings missing"
assert teacher_handout_head.metas.get("description", ("",))[0], "Standalone handout description missing"
assert "noindex" not in (teacher_handout_head.metas.get("robots", ("",))[0] or ""), "Standalone handout noindex"
assert "googletagmanager" not in teacher_handout_html and "adsbygoogle" not in teacher_handout_html, "Standalone printable must remain free of tracker/ads"
expected_sitemap_urls = canonical_urls | {teacher_handout_url}
assert len(locations) == len(set(locations)) == len(expected_sitemap_urls), "Sitemap duplicates or missing pages"
assert set(locations) == expected_sitemap_urls, "Sitemap URLs disagree with canonical pages and the verified teacher handout"
robots = (PUBLIC / "robots.txt").read_text(encoding="utf-8")
assert f"Sitemap: {PREFIX}sitemap.xml" in robots, "Project robots copy must reference correct sitemap"
assert "Disallow: /" not in robots, "Project robots disallows all"
print(f"SEO/GEO authored-to-built metadata PASS: {len(canonical_urls)} titles, descriptions, OG tags, JSON-LD and canonical/sitemap URLs.")
