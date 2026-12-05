import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const file=pathToFileURL(resolve('assets/js/quiz-insights.js')).href;
const originalDoc=globalThis.document;
const originalWindow=globalThis.window;
const originalFetch=globalThis.fetch;
const sample={q:'Why do phases happen?',options:[{label:'Shadow'},{label:'Sunlit part',correct:true},{label:'Changing color'},{label:'Distance'}]};
const calls=[];
function setup(api,summaryResponse={available:false}){
  calls.length=0;
  globalThis.document={querySelector:()=>api?{content:api}:null,createElement:(tag)=>({tag,textContent:'',className:'',children:[],append(...x){this.children.push(...x)},set hidden(value){this._hidden=value}})};
  globalThis.window={location:{pathname:'/moon/phases/'}};
  globalThis.fetch=async (url, init)=>{calls.push({url,init});return {ok:true,json:async()=>summaryResponse}};
}
try {
  test('disabled-by-default sends nothing',async()=>{
    setup('');const {quizInsights}=await import(file+'?disabled');const q=quizInsights(sample,0,null);
    q.first(1);q.outcome(2,true);q.summary();await Promise.resolve();
    assert.equal(calls.length,0);
  });
  test('configured client sends only anonymized counts',async()=>{
    setup('https://insights.spaceatlasedu.org');
    const {quizInsights}=await import(file+'?enabled');const q=quizInsights(sample,0,null);
    q.first(2);q.outcome(3,true);await Promise.resolve();
    assert.equal(calls.length,2);
    const events=calls.map(c=>JSON.parse(c.init.body));
    assert.deepEqual(events.map(e=>e.event),['first','outcome']);
    assert.deepEqual(Object.keys(events[0]).sort(),['choice','event','path','question']);
    assert.deepEqual(Object.keys(events[1]).sort(),['attempts','event','path','question','solved']);
    assert.equal(events[0].choice,2);assert.equal(events[1].attempts,3);
    assert.match(events[0].question,/^0-[0-9a-f]{16}$/);
    assert.ok(calls.every(c=>c.init.credentials==='omit'&&c.init.referrerPolicy==='no-referrer'));
    assert.ok(calls.every(c=>c.url.startsWith('https://insights.spaceatlasedu.org/v1/quiz/event')));
  });
  test('page completion is a versioned, anonymous single aggregate event',async()=>{
    setup('https://insights.spaceatlasedu.org',{
      available:true,sampleBand:'10–29',roundedMeanFirstAccuracy:50,experimental:true,
    });
    const {pageQuizInsights,quizPageVersion}=await import(file+'?enabled');
    const bank=[sample,{q:'Which phase follows?',options:[
      {label:'Option 1'},{label:'Option 2',correct:true},{label:'Option 3'},{label:'Option 4'}]}];
    const comparison={textContent:''};
    const quiz=pageQuizInsights(bank);
    quiz.complete(1);
    quiz.summary(comparison,1);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(calls.length,2);
    const event=JSON.parse(calls[0].init.body);
    assert.deepEqual(Object.keys(event).sort(),['event','firstCorrect','path','questionCount','version']);
    assert.deepEqual(event,{event:'page_complete',path:'/moon/phases/',version:quizPageVersion(bank),firstCorrect:1,questionCount:2});
    assert.match(event.version,/^p-[0-9a-f]{16}$/);
    assert.ok(calls[0].init.credentials==='omit'&&calls[0].init.referrerPolicy==='no-referrer');
    assert.ok(calls[1].url.includes('/v1/quiz/page-summary?'));
    assert.match(comparison.textContent,/10–29 events/);
    assert.match(comparison.textContent,/not unique people/);
    assert.match(comparison.textContent,/provisional sample/);
    assert.match(comparison.textContent,/not a learning-gain or percentile ranking/);
  });
  test('no page aggregates are sent without the explicit browser collection gate',async()=>{
    setup('');
    const {pageQuizInsights}=await import(file+'?disabled');
    const node={textContent:'No comparison yet'};
    const q=pageQuizInsights([sample]);
    q.complete(0);q.summary(node,0);
    await Promise.resolve();
    assert.equal(calls.length,0);
    assert.equal(node.textContent,'No comparison yet');
  });
} finally {
  globalThis.document=originalDoc;globalThis.window=originalWindow;globalThis.fetch=originalFetch;
}
