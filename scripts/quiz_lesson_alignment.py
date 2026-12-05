"""Auditable lesson-to-quiz evidence anchors, no external model or API.

This file provides *source traceability*, not automatic factual entailment.
`--write` suggests page-local quotations for editorial review. The CI gate
checks that the accepted anchors and exact bank IDs remain current; a lexical
match alone cannot establish sound science, age suitability, or question quality.
"""
from __future__ import annotations

from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import json
import math
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
ALIGNMENT=ROOT/'data/quiz-lesson-alignment.json'
CATALOG=ROOT/'services/quiz-insights/question-catalog.json'
STOP={
 'about','above','after','again','almost','also','always','among','another','answer','around',
 'because','before','between','both','could','different','does','each','every','from',
 'have','into','itself','many','might','more','most','must','never','only','other','our',
 'really','same','should','some','than','that','their','them','there','these','this','those',
 'through','under','using','what','when','where','which','while','with','would','your',
 'were','they','true','false','one','two','three','four','five','is','are','has','the',
 'who','was','and','for','not','can','why','how','did','but','its','you','all','less',
 'made','make','does','look','like','show','shows','shown','likely','be','do','to',
 'at','in','of','on','by','as','or','if','we','a','an','it',
}

def tokens(text:str)->set[str]:
    return {w for w in re.findall(r'[a-z]{3,}|\d+(?:\.\d+)?',text.lower()) if w not in STOP}

class LessonParagraphs(HTMLParser):
    def __init__(self):
        super().__init__();self.parts=[];self.lines=[];self.skipping=[]
    def finish(self):
        value=re.sub(r'\s+',' ',''.join(self.parts)).strip()
        if value:self.lines.append(value)
        self.parts=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','svg'):self.skipping.append(tag)
        if not self.skipping and tag in ('h1','h2','h3','h4','p','li','summary','td','th','figcaption'):self.finish()
    def handle_endtag(self,tag):
        if self.skipping and self.skipping[-1]==tag:self.skipping.pop()
        if not self.skipping and tag in ('h1','h2','h3','h4','p','li','summary','td','th','figcaption'):self.finish()
    def handle_data(self,data):
        if not self.skipping:self.parts.append(data+' ')

def page_paragraphs(route:str)->list[str]:
    """Read *only taught material before quiz*, never footer/references afterward."""
    path=ROOT/'pages'/('index' if route=='/' else route.strip('/'))/'content.html'
    content=path.read_text()
    marker='id="quizQuestion"'
    assert content.count(marker)==1,(route,'missing or duplicate quiz marker')
    content=content[:content.index(marker)]
    parser=LessonParagraphs();parser.feed(content);parser.finish()
    return [p for p in parser.lines if len(p)>=45 and 'Try another question' not in p and '{{AD_' not in p]

def banks()->dict:
    result=subprocess.run(['node','services/quiz-insights/generate-catalog.mjs','--items-json'],
                          cwd=ROOT,capture_output=True,text=True,check=True)
    return json.loads(result.stdout)

def weighted_score(item:dict,paragraph:str)->float:
    selected=next(o['label'] for o in item['options'] if o['correct'])
    question=tokens(item['q']+' '+selected)
    rationale=tokens(item['right'])
    text=tokens(paragraph)
    # Prioritize the question's target concept and the correct explanation.
    return (sum((4 if any(c.isdigit() for c in w) else 1.7) for w in question&text)
            +0.36*len(rationale&text)) / (1+math.log(1+len(text)))

def excerpt(paragraph:str,item:dict)->str:
    """Choose a ~220-character direct excerpt around the strongest shared term."""
    if len(paragraph)<=240:return paragraph
    chosen=tokens(item['q']+' '+next(o['label'] for o in item['options'] if o['correct']))
    found=[m.start() for m in re.finditer(r'[A-Za-z0-9][A-Za-z0-9.-]*',paragraph)
           if m.group(0).lower() in chosen]
    pos=found[0] if found else 0
    start=max(0,pos-50)
    end=min(len(paragraph),start+240)
    if end-start<200:start=max(0,end-240)
    return paragraph[start:end].strip()

def candidate_alignment()->dict:
    authored=banks();catalog=json.loads(CATALOG.read_text())
    assert set(authored)==set(catalog['questions'])
    output={'schemaVersion':1,'source':'pre_quiz_page_content_html','pages':{}}
    for route,questions in sorted(authored.items()):
        paragraphs=page_paragraphs(route)
        assert paragraphs,route
        ids=list(catalog['questions'][route]);assert len(ids)==len(questions)==16
        results=[]
        for i,item in enumerate(questions):
            best=max(paragraphs,key=lambda paragraph:weighted_score(item,paragraph))
            quote=excerpt(best,item)
            assert len(quote)>=40,(route,i)
            results.append({'questionId':ids[i],'evidenceQuote':quote})
        output['pages'][route]=results
    return output

def verify(data:dict)->int:
    authored=banks();catalog=json.loads(CATALOG.read_text())
    assert data['schemaVersion']==1 and data['source']=='pre_quiz_page_content_html'
    assert set(data['pages'])==set(authored)==set(catalog['questions'])
    n=0
    for route,questions in sorted(authored.items()):
        ids=list(catalog['questions'][route]);annotations=data['pages'][route]
        assert len(ids)==len(questions)==len(annotations)==16,route
        text=' '.join(page_paragraphs(route))
        for i,(id,entry) in enumerate(zip(ids,annotations)):
            assert set(entry)=={'questionId','evidenceQuote'},(route,i)
            assert entry['questionId']==id,(route,i,'question changed, review lesson grounding')
            quote=entry['evidenceQuote']
            assert isinstance(quote,str) and 40<=len(quote)<=260,(route,i,'invalid quote')
            assert quote in text,(route,i,'quoted lesson passage changed or missing')
            assert not any(part in quote for part in ('quizQuestion','quizOptions','quizFeedback'))
            n+=1
    assert n==448,n
    return n

if __name__=='__main__':
    if sys.argv[1:]==['--write']:
        proposal=candidate_alignment()
        ALIGNMENT.write_text(json.dumps(proposal,ensure_ascii=False,indent=2)+'\n')
        print('QUIZ_LESSON_ALIGNMENT_CANDIDATES_WRITTEN',verify(proposal))
    elif not sys.argv[1:] or sys.argv[1:]==['--check']:
        print('QUIZ_LESSON_ALIGNMENT_SOURCE_QUOTE_PASS',verify(json.loads(ALIGNMENT.read_text())))
    else:raise SystemExit('Usage: python3 scripts/quiz_lesson_alignment.py [--write|--check]')
