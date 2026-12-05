#!/usr/bin/env node
// Extract known quiz question banks from existing authored source, never from
// browser responses. CI fails closed on unparseable or changed question banks.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {resolve, relative} from 'node:path';
import {runInNewContext} from 'node:vm';
import {TextEncoder} from 'node:util';
const root=resolve(import.meta.dirname,'../..');
const pages=resolve(root,'pages');
const encoder=new TextEncoder();
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(resolve(dir,x.name)):x.name==='meta.json'?[resolve(dir,x.name)]:[])}
function scanArray(source, start){
  if(source[start]!== '[')throw Error('expected quiz array');
  let quote=null,slash=false,depth=0,comment=null;
  for(let i=start;i<source.length;i++){
    const c=source[i], n=source[i+1];
    if(comment==='line'){if(c==='\n')comment=null;continue;}
    if(comment==='block'){if(c==='*'&&n==='/'){i++;comment=null;}continue;}
    if(quote){if(slash){slash=false;continue;}if(c==='\\'){slash=true;continue;}if(c===quote){quote=null;continue;}continue;}
    if(c==='/'&&n==='/'){comment='line';i++;continue;}
    if(c==='/'&&n==='*'){comment='block';i++;continue;}
    if(c==='\''||c==='"'||c==='`'){quote=c;continue;}
    if(c==='[')depth++;
    if(c===']'&&--depth===0)return source.slice(start,i+1);
  }
  throw Error('unclosed quiz bank');
}
function extract(source, marker){
  const pos=source.indexOf(marker);
  if(pos<0)throw Error('no quiz bank marker '+marker);
  return runInNewContext(scanArray(source,source.indexOf('[',pos+marker.length)),Object.create(null),{timeout:1000});
}
function id(item,index){
  const data=encoder.encode(JSON.stringify([item.q,item.options.map(o=>o.label)]));
  let h=0xcbf29ce484222325n;
  for(const c of data)h=BigInt.asUintN(64,(h^BigInt(c))*0x100000001b3n);
  return `${index}-${h.toString(16).padStart(16,'0')}`;
}
const catalog={schemaVersion:1,questions:{}};
const all=walk(pages).map(f=>JSON.parse(readFileSync(f,'utf8')))
  .filter(meta=>readFileSync(resolve(pages,meta.path==='/'?'index/content.html':meta.path.slice(1)+'content.html'),'utf8').includes('id="quizOptions"'));
for(const meta of all){
 const sourcePath=meta.path==='/'?'assets/js/planet-data.js':meta.script.slice(1).split('?')[0];
 const source=readFileSync(resolve(root,sourcePath),'utf8');
 const marker=meta.path==='/'?'export const QUIZ_BANK = ':source.includes('initQuiz([')?'initQuiz(':'const QUIZ_BANK = ';
 const bank=extract(source,marker);
 if(!Array.isArray(bank)||bank.length===0||bank.length>16)throw Error(`${sourcePath}: bad bank`);
 const items={};
 bank.forEach((item,i)=>{
   if(typeof item.q!=='string'||!Array.isArray(item.options)||item.options.length<2||item.options.length>4||
       item.options.filter(o=>o.correct===true).length!==1||
       item.options.some(o=>typeof o.label!=='string'))throw Error(`${sourcePath}: invalid item ${i}`);
   const key=id(item,i);
   items[key]={correctIndex:item.options.findIndex(o=>o.correct===true),optionCount:item.options.length};
 });
 catalog.questions[meta.path]=items;
}
const text=JSON.stringify(catalog,null,2)+'\n';
const path=resolve(import.meta.dirname,'question-catalog.json');
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==text)throw Error('question catalog outdated: node services/quiz-insights/generate-catalog.mjs');
 console.log('QUESTION_CATALOG_VERIFIED',all.length,'pages',Object.values(catalog.questions).reduce((a,x)=>a+Object.keys(x).length,0),'questions');
}else{
 writeFileSync(path,text);
 console.log('QUESTION_CATALOG_CREATED',all.length,'pages',Object.values(catalog.questions).reduce((a,x)=>a+Object.keys(x).length,0),'questions');
}
