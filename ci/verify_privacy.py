#!/usr/bin/env python3
"""Public, truthful Space Atlas data-use disclosure build contract (not a legal-compliance certificate)."""
import json
from pathlib import Path
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
PUB=ROOT/'public'
notice=PUB/'privacy/index.html'
assert notice.is_file(), 'missing published /privacy/ route'
html=notice.read_text(encoding='utf8')
for phrase in ('Google Analytics 4','Google AdSense','cookies','privacy','contact','children','Google'):
 assert phrase.lower() in html.lower(),f'notice must honestly describe {phrase}'
assert 'children under 13' in html.lower(), 'privacy notice must contain explicit under-13 guidance'
assert 'https://policies.google.com/technologies/partner-sites' in html,'Google partner-data disclosure link missing'
assert 'adsbygoogle.js' not in html, 'privacy notice must not serve AdSense placements'
assert 'data-ad-slot=' not in html,'notice must not have ads'
meta=json.loads((ROOT/'pages/privacy/meta.json').read_text())
assert meta['adFree'] is True and meta['excludeFromTopicSearch'] is True
assert meta['pageType']=='WebPage'
for path in PUB.rglob('index.html'):
 page=path.read_text(encoding='utf8')
 assert page.count('href="/privacy/"')==1,f'privacy footer must appear once: {path}'
 assert page.count('This public site uses Google Analytics 4')==1,f'public data-use disclosure missing: {path}'
 assert 'Google AdSense' in page and 'child-use guidance' in page,f'child-use privacy link missing: {path}'
sitemap=(PUB/'sitemap.xml').read_text(encoding='utf8')
assert 'https://spaceatlasedu.org/privacy/' in sitemap
assert 'certified COPPA compliant' not in html.lower()
for phrase in ('Google Signals disabled','two-month event-data retention','14-month user-data retention','resets on new activity','not all aggregated reports','Account-level consent behavior cannot be established from this static page alone','teacher preview setup and safeguards'):
 assert phrase in html, f'missing verified setting or qualification: {phrase}'
assert 'https://support.google.com/analytics/answer/7667196' in html
assert 'docs/CLASSROOM_FACILITATOR_WORKSHEET_20261029.md' in html
print('PASS: privacy notice, verified retention disclosure, teacher alternative and ad-free notice')
