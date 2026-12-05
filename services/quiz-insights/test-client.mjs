import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const file=pathToFileURL(resolve('assets/js/quiz-insights.js')).href;
const originalDoc=globalThis.document;
const originalWindow=globalThis.window;
const originalFetch=globalThis.fetch;
const calls=[];
const sample={q:'Why do phases happen?',options:[{label:'Shadow'},{label:'Sunlit part',correct:true},{label:'Changing color'},{label:'Distance'}]};
const bank=Array.from({length:16},(_,i)=>({...sample,q:`${sample.q} ${i}`}));
const chosen=[0,1,2,3,4,5,6,7,8,9];
function setup(api,summaryResponse={available:false}){
  calls.length=0;
  globalThis.document={querySelector:()=>api?{content:api}:null};
  globalThis.window={location:{pathname:'/moon/phases/'}};
  globalThis.fetch=async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>summaryResponse}};
}
const results=chosen.map((_,i)=>({index:i,firstChoice:i%2?0:1,attempts:i%2?2:1,solved:true}));
try {
  test('disabled-by-default sends nothing for any quiz activity or completion',async()=>{
    setup('');const {quizInsights,pageQuizInsights}=await import(file+'?off');
    const q=quizInsights(bank[0],0,null);
    q.first(0);q.outcome(2,true);q.summary();
    const page=pageQuizInsights(bank,chosen);
    page.complete(results);
    page.summary({textContent:'Keep private'},3);
    await Promise.resolve();
    assert.equal(calls.length,0);
  });
  test('partial question activity does not send first/outcome network events',async()=>{
    setup('https://insights.spaceatlasedu.org');
    const {quizInsights}=await import(file+'?on');
    for(let i=0;i<6;i++){
      const q=quizInsights(bank[i],i,null);
      q.first(i%2);q.outcome(i%2?2:1,true);
    }
    await Promise.resolve();
    assert.equal(calls.length,0,'partial quiz must never be transmitted');
  });
  test('complete ten selected questions from sixteen-item pool sends ONE versioned POST plus summary GET',async()=>{
    setup('https://insights.spaceatlasedu.org',{
      available:true,sampleBand:'10–29',roundedMeanFirstAccuracy:50,experimental:true,networkEvidence:'at_least_10_network_days_not_unique_people',
    });
    const {pageQuizInsights,quizPageVersion}=await import(file+'?on');
    const node={textContent:''};
    const quiz=pageQuizInsights(bank,chosen);
    quiz.complete(results);
    quiz.summary(node,5);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(calls.length,2);
    const [post,get]=calls;
    const data=JSON.parse(post.init.body);
    assert.deepEqual(Object.keys(data).sort(),['answers','event','path','version']);
    assert.equal(data.event,'quiz_run');
    assert.equal(data.version,quizPageVersion(bank));
    assert.equal(bank.length,16);
    assert.match(data.version,/^p-[0-9a-f]{16}$/);
    assert.equal(data.path,'/moon/phases/');
    assert.equal(data.answers.length,10);
    data.answers.forEach((answer,i)=>{
      assert.deepEqual(Object.keys(answer).sort(),['attempts','choice','question','solved']);
      assert.match(answer.question,new RegExp(`^${i}-[0-9a-f]{16}$`));
      assert.equal(answer.choice,results[i].firstChoice);
      assert.equal(answer.attempts,results[i].attempts);
      assert.equal(answer.solved,true);
    });
    assert.equal(post.init.method,'POST');
    assert.equal(post.init.credentials,'omit');
    assert.equal(post.init.referrerPolicy,'no-referrer');
    assert.ok(post.url.endsWith('/v1/quiz/event'));
    assert.equal(get.init.credentials,'omit');
    assert.ok(get.url.includes('/v1/quiz/page-summary?'));
    assert.match(node.textContent,/10–29 events/);
    assert.match(node.textContent,/not unique people/);
    assert.match(node.textContent,/network-day observations/);
    assert.match(node.textContent,/not a learning-gain or percentile ranking/);
  });
  test('an old backend response without network diversity proof cannot show comparison',async()=>{
    setup('https://insights.spaceatlasedu.org',{
      available:true,sampleBand:'10–29',roundedMeanFirstAccuracy:70,experimental:true,
    });
    const {pageQuizInsights}=await import(file+'?on');
    const node={textContent:'Comparison unavailable'};
    const quiz=pageQuizInsights(bank,chosen);
    quiz.complete(results);
    quiz.summary(node,5);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(node.textContent,'Comparison unavailable');
  });
  test('answer key corrections change item and page versions',async()=>{
    setup('');
    const {quizPageVersion}=await import(file+'?on');
    const old=quizPageVersion(bank);
    const changed=bank.map((x,i)=>i?x:{...x,options:x.options.map((option,j)=>({...option,correct:j===0}))});
    assert.notEqual(quizPageVersion(changed),old);
  });
  test('a different ten-question form retains pool version and stable canonical IDs',async()=>{
    setup('https://insights.spaceatlasedu.org');
    const {pageQuizInsights,quizPageVersion}=await import(file+'?on');
    const second=[6,7,8,9,10,11,12,13,14,15].reverse();
    const secondAnswers=second.map((_,i)=>({index:i,firstChoice:1,attempts:1,solved:true}));
    const quiz=pageQuizInsights(bank,second);
    quiz.complete(secondAnswers);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(calls.length,1);
    const payload=JSON.parse(calls[0].init.body);
    assert.equal(payload.version,quizPageVersion(bank));
    assert.deepEqual(payload.answers.map(a=>Number(a.question.split('-')[0])),second);
    assert.equal(new Set(payload.answers.map(a=>a.question)).size,10);
  });
  test('malformed or incomplete run emits no network call',async()=>{
    setup('https://insights.spaceatlasedu.org');
    const {pageQuizInsights}=await import(file+'?on');
    const quiz=pageQuizInsights(bank,chosen);
    quiz.complete(results.slice(1));
    quiz.complete(results.map((x,i)=>({...x,index:i,firstChoice:99})));
    await Promise.resolve();
    assert.equal(calls.length,0);
  });
} finally {
  globalThis.document=originalDoc;globalThis.window=originalWindow;globalThis.fetch=originalFetch;
}
