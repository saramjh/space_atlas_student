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
function setup(api){
  globalThis.document={querySelector:()=>api?{content:api}:null,createElement:(tag)=>({tag,textContent:'',className:'',children:[],append(...x){this.children.push(...x)},set hidden(value){this._hidden=value}})};
  globalThis.window={location:{pathname:'/moon/phases/'}};
  globalThis.fetch=async (url, init)=>{calls.push({url,init});return {ok:true,json:async()=>({available:false})}};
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
} finally {
  globalThis.document=originalDoc;globalThis.window=originalWindow;globalThis.fetch=originalFetch;
}
