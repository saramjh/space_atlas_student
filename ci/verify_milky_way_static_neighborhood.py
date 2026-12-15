#!/usr/bin/env python3
"""Verify the first-party Milky Way neighborhood SVG fallback."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "pages/galaxies/milky-way/content.html"
SVG = ROOT / "assets/images/milky-way-local-neighborhood.svg"
CSS = ROOT / "assets/css/style.css"


def verify(page, svg, css):
    errors = []
    if not all(p.is_file() for p in (page, svg, css)):
        return ["A required source file is missing"]
    html = page.read_text(encoding="utf8")
    graphic = svg.read_text(encoding="utf8")
    styles = css.read_text(encoding="utf8")
    figure = re.search(r'<figure class="mw-neighborhood"[^>]*>(.*?)</figure>', html, re.S)
    if figure is None:
        return ["Original figure absent"]
    found = figure.group(1)
    imgs = re.findall(r'<img\b([^>]+)>', found)
    if len(imgs) != 1 or "<svg" in found:
        errors.append("Expected one external img and no inline duplicate")
    else:
        attrs = imgs[0]
        for required in ('src="{{BASE}}/assets/images/milky-way-local-neighborhood.svg"', 'width="320"', 'height="152"'):
            if required not in attrs:
                errors.append("Missing image property: " + required)
        alt = re.search(r'alt="([^"]+)"', attrs)
        for word in ("Sagittarius", "Orion Spur", "Perseus", "Sun", "not to scale"):
            if alt is None or word.lower() not in alt.group(1).lower():
                errors.append("Missing alt concept: " + word)
    for marker in ('id="mwSpatialCanvas"', 'id="mwDistanceSlider"', 'id="mwSunMark"'):
        if marker not in html:
            errors.append("Interactive science marker lost: " + marker)
    if ".mw-neighborhood svg,.mw-neighborhood>img{display:block;width:100%;height:auto}" not in styles:
        errors.append("External SVG responsive CSS missing")
    try:
        root = ET.fromstring(graphic)
        ns = "{http://www.w3.org/2000/svg}"
        if root.tag != ns + "svg" or root.attrib.get("viewBox") != "0 0 320 152":
            errors.append("Incorrect SVG namespace or coordinates")
        if root.find(ns + "title") is None or root.find(ns + "desc") is None:
            errors.append("SVG title and description required")
        labels = " ".join("".join(t.itertext()) for t in root.findall(".//" + ns + "text"))
        for label in ("Sagittarius", "Orion Spur", "Perseus", "Sun", "Toward center", "Outward"):
            if label not in labels:
                errors.append("Missing original diagram label: " + label)
        for element in root.iter():
            tag = element.tag.rsplit("}", 1)[-1].lower()
            if tag in ("script", "foreignobject", "image", "use", "a"):
                errors.append("Unexpected external/active element " + tag)
            for key, value in element.attrib.items():
                if key.endswith("href") and not value.startswith("#"):
                    errors.append("External resource reference")
    except ET.ParseError:
        errors.append("Invalid SVG XML")
    return errors


if __name__ == "__main__":
    issues = verify(HTML, SVG, CSS)
    if "--self-test" in sys.argv and not issues:
        src = HTML.read_text(encoding="utf8")
        altered = src.replace("milky-way-local-neighborhood.svg", "missing.svg", 1)
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            fixture = Path(folder) / "content.html"
            fixture.write_text(altered, encoding="utf8")
            if not verify(fixture, SVG, CSS):
                issues.append("Broken source mutation escaped detection")
    if issues:
        for issue in issues:
            print("FAIL", issue, file=sys.stderr)
        sys.exit(1)
    print("PASS: native Milky Way source fallback, safety and interactive invariants")
