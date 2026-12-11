#!/usr/bin/env python3
"""Offline review-only source contract for first-party black-hole SVG fallback.

Run from repository root after the review branch is checked out:
    python ci/verify_black_hole_static_fallback.py

The optional path arguments allow testing a detached source snapshot; no
network, account, telemetry or paid tool access is required.
"""
from __future__ import annotations
import argparse
import re
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from html.parser import HTMLParser

ROOT=Path(__file__).resolve().parent.parent
SOURCE = ROOT/"pages/black-holes/content.html"
SVG = ROOT/"assets/images/black-hole-labeled-schematic.svg"
CSS = ROOT/"assets/css/style.css"
JS = ROOT/"assets/js/black-holes.js"

class ImgReader(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.fallback=[]
        self.inline_fallback=[]
    def handle_starttag(self, tag, attributes):
        a=dict(attributes)
        if tag=="img" and a.get("id")=="bhFallback":
            self.fallback.append(a)
        if tag=="svg" and a.get("id")=="bhFallback":
            self.inline_fallback.append(a)

def verify(page:Path, svg:Path, css:Path, js:Path)->list[str]:
    errors=[]
    for item in (page,svg,css,js):
        if not item.is_file():return [f"Missing source file: {item}"]
    html=page.read_text(encoding="utf8")
    image=svg.read_text(encoding="utf8")
    styles=css.read_text(encoding="utf8")
    logic=js.read_text(encoding="utf8")
    parser=ImgReader()
    parser.feed(html)
    if len(parser.fallback)!=1 or parser.inline_fallback:
        errors.append("Expected one img#bhFallback and no duplicate inline svg#bhFallback")
    else:
        attrs=parser.fallback[0]
        if attrs.get("src")!="{{BASE}}/assets/images/black-hole-labeled-schematic.svg":
            errors.append("Static first-party fallback image URL incorrect")
        if attrs.get("width")!="400" or attrs.get("height")!="240":
            errors.append("Static intrinsic dimensions must be 400 x 240")
        alt=attrs.get("alt","")
        for term in ("shadow","event-horizon","photon-ring","accretion disk","not to scale"):
            if term not in alt.lower(): errors.append(f"Image alt lacks {term!r}")
    try:
        element=ET.fromstring(image)
        if element.tag!="{http://www.w3.org/2000/svg}svg":
            errors.append("Standalone SVG needs SVG namespace")
        if element.attrib.get("width")!="400" or element.attrib.get("height")!="240":
            errors.append("Standalone SVG dimensions mismatched")
        if element.attrib.get("viewBox")!="0 0 400 240":
            errors.append("Standalone SVG viewBox mismatched")
        text_nodes=["".join(t.itertext()).strip() for t in element.findall(".//{http://www.w3.org/2000/svg}text")]
        for label in ("01 Shadow","02 Event horizon","03 Photon ring","04 Accretion disk"):
            if label not in text_nodes: errors.append(f"Missing original diagram label {label}")
        unsafe=[e.tag for e in element.iter() if e.tag.rsplit("}",1)[-1].lower() in ("script","foreignobject","image","use")]
        if unsafe: errors.append(f"Unexpected active or external SVG content {unsafe}")
        for el in element.iter():
            for key,value in el.attrib.items():
                if key.endswith("href") and not value.startswith("#"):
                    errors.append("External SVG reference")
    except ET.ParseError as e: errors.append(f"Invalid XML in SVG: {e}")
    need=[
        ".bh-diagram svg,.bh-diagram>img{width:100%;height:auto;display:block}",
        ".bh-diagram>svg,.bh-diagram>img{display:block;width:100%;height:100%;object-fit:contain}",
        ".bh-diagram>img[hidden]{display:none}",
    ]
    for rule in need:
        if rule not in styles: errors.append(f"Missing style for image fallback: {rule}")
    if not re.search(r"querySelector\(['\"]#bhFallback['\"]\)",logic):
        errors.append("3D opt-in code no longer accesses #bhFallback")
    if not ("fallback.hidden=true" in logic and "fallback.hidden=false" in logic):
        errors.append("3D opt-in/recovery must continue hiding and restoring fallback")
    if re.search(r"<(?:script|iframe)\b",image,re.I):
        errors.append("SVG contains executable markup")
    return errors

def self_test(page:Path,svg:Path,css:Path,js:Path)->list[str]:
    cases=[
        ("missing alt",page,lambda s:s.replace('alt="Conceptual','title="Conceptual',1)),
        ("wrong image source",page,lambda s:s.replace("black-hole-labeled-schematic.svg","broken.svg",1)),
        ("missing image dimensions",page,lambda s:s.replace('width="400" height="240"','',1)),
        ("missing SVG namespace",svg,lambda s:s.replace('xmlns="http://www.w3.org/2000/svg"','',1)),
        ("missing original diagram label",svg,lambda s:s.replace("03 Photon ring","03 Placeholder",1)),
        ("SVG injected image",svg,lambda s:s.replace('</svg>','<image href="https://example.com/tracker.svg"/></svg>',1)),
        ("hide CSS missing",css,lambda s:s.replace(".bh-diagram>img[hidden]{display:none}","",1)),
        ("3D recovery missing",js,lambda s:s.replace("fallback.hidden=false","fallback.hidden=unknown",1)),
    ]
    errors=[]
    if verify(page,svg,css,js):return ["Clean review fixture already failed"]
    with tempfile.TemporaryDirectory(prefix="space-atlas-review-check-") as tmp:
        tmp=Path(tmp)
        files=[page,svg,css,js]
        for index,(name,file,mutate) in enumerate(cases):
            probe=[]
            for j,orig in enumerate(files):
                out=tmp/f"{index}-{j}{orig.suffix}"
                text=orig.read_text(encoding="utf8")
                if orig==file:text=mutate(text)
                out.write_text(text,encoding="utf8")
                probe.append(out)
            if not verify(*probe):errors.append(f"Corruption escaped: {name}")
    if not errors: print(f"PASS: {len(cases)} unsafe/missing-asset mutations rejected")
    return errors

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--page",type=Path,default=SOURCE)
    p.add_argument("--svg",type=Path,default=SVG)
    p.add_argument("--css",type=Path,default=CSS)
    p.add_argument("--js",type=Path,default=JS)
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    errors=self_test(args.page,args.svg,args.css,args.js) if args.self_test else verify(args.page,args.svg,args.css,args.js)
    if errors:
        for x in errors: print("FAIL:",x,file=sys.stderr)
        return 1
    print("PASS: first-party SVG asset, readable labels, crawlable image and 3D fallback contracts")
    return 0
if __name__=="__main__":
    raise SystemExit(main())
