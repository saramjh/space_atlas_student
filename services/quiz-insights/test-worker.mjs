import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import catalog from './question-catalog.json' with { type:'json' };

const ORIGIN='https://spaceatlasedu.org';
const URL='https://insights.spaceatlasedu.org';
const path='/moon/phases/';
const question=Object.keys(catalog.questions[path])[0];
class MemoryD1 {
  rows=new Map();
  pageRows=new Map();
  async batch(statements) {
    const items=new Map(this.rows), pages=new Map(this.pageRows);
    try {const results=[];for(const statement of statements)results.push(await statement.run());return results;}
    catch(e){this.rows=items;this.pageRows=pages;throw e;}
  }
  prepare(sql) {
    return {bind: (...args) => ({
      run: async () => {
        if(sql.includes('DELETE FROM quiz_counts') || sql.includes('DELETE FROM quiz_page_counts')){
          const cutoff=args[0];let deleted=0;
          const map=sql.includes('quiz_page_counts')?this.pageRows:this.rows;
          for(const key of map.keys()){
            if(JSON.parse(key)[0]<cutoff){map.delete(key);deleted++;}
          }
          return {success:true,meta:{rows_written:deleted}};
        }
        assert.match(sql,/INSERT INTO quiz_(page_)?counts/);
        const map=sql.includes('quiz_page_counts')?this.pageRows:this.rows;
        const canonical=sql.includes("'first'")
          ? [args[0],args[1],args[2],'first',args[3],0,-1]
          : sql.includes("'outcome'")
          ? [args[0],args[1],args[2],'outcome',-1,args[3],args[4]]
          : args;
        const key=JSON.stringify(canonical);
        map.set(key,(map.get(key)||0)+1);
        return {success:true};
      },
      first: async () => {
        assert.match(sql,/FROM quiz_page_counts/);
        const [path,version,since]=args;
        let runs=0,total_correct=0;
        for(const [key,n] of this.pageRows){
          const [day,page,bank,correct,total]=JSON.parse(key);
          if (day>=since && page===path && bank===version){runs+=n;total_correct+=correct*n;}
        }
        return {runs:runs||null,total_correct:total_correct||null};
      },
      all: async () => {
        assert.match(sql,/SELECT event_kind/);
        const [p,q,since]=args;
        const results=[];
        for(const [key,total] of this.rows.entries()){
          const [day,page,id,kind,choice,attempts,solved]=JSON.parse(key);
          if (page===p && id===q && day>=since)
            results.push({event_kind:kind,choice_index:choice,attempts,solved,total});
        }
        return {results};
      },
    })};
  }
}
const env={QUIZ_DB:new MemoryD1(),COLLECTION_ENABLED:'true',LEGACY_EVENTS_ENABLED:'true',EVENT_RATE_LIMIT:{limit:async()=>({success:true})}};
function req(endpoint, {method='GET',json,origin=ORIGIN,headers={}}={}) {
  const h=new Headers(headers);if(origin)h.set('Origin',origin);if(!h.has('CF-Connecting-IP'))h.set('CF-Connecting-IP','203.0.113.9');
  let body;
  if(json!==undefined){h.set('Content-Type','application/json');body=JSON.stringify(json);}
  return new Request(URL+endpoint,{method,headers:h,body});
}
async function post(json,changes={}) {
  return worker.fetch(req('/v1/quiz/event',{method:'POST',json,...changes}),env);
}
async function get(q=question){return worker.fetch(req(`/v1/quiz/summary?path=${encodeURIComponent(path)}&question=${q}`),env);}
const first=(choice=1)=>({event:'first',path,question,choice});
const outcome=(attempts=2,solved=true)=>({event:'outcome',path,question,attempts,solved});

test('deny collection unless enabled and exact site Origin',async()=>{
  let r=await worker.fetch(req('/v1/quiz/event',{method:'POST',json:first()}),{...env,COLLECTION_ENABLED:'false'});
  assert.equal(r.status,503);assert.equal(env.QUIZ_DB.rows.size,0);
  r=await post(first(),{origin:'https://evil.example'});
  assert.equal(r.status,403);assert.equal(env.QUIZ_DB.rows.size,0);
  r=await worker.fetch(req('/v1/quiz/event',{method:'OPTIONS'}),env);
  assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),ORIGIN);
});

test('strict event schema refuses identifying fields, injected routes and invalid counts',async()=>{
  const bad=[{...first(),ip:'1.1.1.1'},{...first(),country:'US'},
    {...first(),session_id:'123'}, {...first(),choice:4}, {...first(),choice:-1},
    {...first(),choice:'0'}, {...first(),path:'/privacy/'},
    {...first(),question:'weird'}, {...outcome(),attempts:0},
    {...outcome(),attempts:5}, {...outcome(),solved:'true'},
    {...outcome(),uid:'123'}, {...first(),timestamp:'2026-12-05'}];
  for(const body of bad){const r=await post(body);assert.equal(r.status,400,JSON.stringify(body));}
  assert.equal(env.QUIZ_DB.rows.size,0);
});

test('malformed version and rate limiter failure are fail-closed',async()=>{
  assert.equal((await post({...first(),question:'0-0123456789abcdef'})).status,400);
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:first()}),{...env,EVENT_RATE_LIMIT:undefined})).status,503);
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:first()}),{...env,EVENT_RATE_LIMIT:{limit:async()=>({success:false})}})).status,429);
  assert.equal(env.QUIZ_DB.rows.size,0);
});

test('aggregate first responses independently from completion attempts and suppress small samples',async()=>{
  await post(first(2));await post(outcome(3,true));
  let response=await get();let data=await response.json();
  assert.equal(data.available,false);assert.equal(data.minimum,100);
  for(let i=1;i<100;i++)await post(first(i%4));
  response=await get();data=await response.json();
  assert.equal(data.available,true);assert.equal(data.firstAnswers,100);
  assert.equal(data.firstChoice.reduce((a,b)=>a+b,0),100);
  assert.equal(data.outcomes,null,'one outcome is a small cell');
  for(let i=1;i<100;i++)await post(outcome(i%4+1,true));
  response=await get();data=await response.json();
  assert.equal(data.outcomes.completedEvents,100);
  assert.equal(data.outcomes.solved.reduce((a,b)=>a+b,0),100);
  assert.equal(data.unit,'events_not_unique_users');
});

test('missing credentials, content type and malformed body denied',async()=>{
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:first()}),{})).status,503);
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',headers:{'Content-Type':'text/plain'},origin:ORIGIN}),env)).status,415);
  const r=await worker.fetch(new Request(URL+'/v1/quiz/event',{method:'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json'},body:'{' }),env);
  assert.equal(r.status,400);
  assert.equal((await worker.fetch(req('/v1/quiz/summary?path=evil&question=wrong'),env)).status,400);
});

test('two-choice item enforces legitimate option bounds and returns 2-cell summaries',async()=>{
  const two='/black-holes/';
  const binaryId=Object.keys(catalog.questions[two]).find(k=>catalog.questions[two][k].optionCount===2);
  assert.ok(binaryId);
  assert.equal((await post({event:'first',path:two,question:binaryId,choice:2})).status,400);
  for(let i=0;i<100;i++){
    assert.equal((await post({event:'first',path:two,question:binaryId,choice:i%2})).status,202);
  }
  const r=await worker.fetch(req(`/v1/quiz/summary?path=${encodeURIComponent(two)}&question=${binaryId}`),env);
  const d=await r.json();
  assert.equal(d.available,true);assert.deepEqual(d.firstChoice,[50,50]);
  assert.equal(d.outcomes,null);
});

test('actual UTC daily retention removes only expired counter rows',async()=>{
  const old=['2026-01-01',path,question,'first',0,0,-1];
  const recent=['2026-12-04',path,question,'first',2,0,-1];
  env.QUIZ_DB.rows.set(JSON.stringify(old),3);
  env.QUIZ_DB.rows.set(JSON.stringify(recent),5);
  await worker.scheduled({scheduledTime:Date.parse('2026-12-05T03:17:00Z')},env);
  assert.equal(env.QUIZ_DB.rows.has(JSON.stringify(old)),false);
  assert.equal(env.QUIZ_DB.rows.has(JSON.stringify(recent)),true);
});

test('very small nonzero first-option cell suppresses whole public summary',async()=>{
  const three='/solar-system/temperature-comparison/';
  const id=Object.keys(catalog.questions[three])[0];
  for(let i=0;i<100;i++){
    await post({event:'first',path:three,question:id,choice:i===0?1:0});
  }
  const r=await worker.fetch(req(`/v1/quiz/summary?path=${encodeURIComponent(three)}&question=${id}`),env);
  assert.equal((await r.json()).available,false);
});

const version=catalog.pageVersions[path];
const pageComplete=(firstCorrect=1)=>({event:'page_complete',path,version,firstCorrect,
  questionCount:Object.keys(catalog.questions[path]).length});
async function pageSummary(p=path,v=version){
  return worker.fetch(req(`/v1/quiz/page-summary?path=${encodeURIComponent(p)}&version=${encodeURIComponent(v)}`),env);
}

test('page-run counts are aggregate-only, version checked and private below ten',async()=>{
  for(const bad of [
    {...pageComplete(),uid:'user'},
    {...pageComplete(),country:'KR'},
    {...pageComplete(),version:'p-0000000000000000'},
    {...pageComplete(),questionCount:99},
    {...pageComplete(),firstCorrect:-1},
    {...pageComplete(),firstCorrect:100},
    {...pageComplete(),firstCorrect:1.3},
  ])assert.equal((await post(bad)).status,400,JSON.stringify(bad));
  assert.equal((await pageSummary()).status,200);
  for(let i=0;i<9;i++)assert.equal((await post(pageComplete(i%2))).status,202);
  assert.deepEqual(await (await pageSummary()).json(),{available:false,minimum:10});
  assert.equal((await pageSummary(path,'p-fake')).status,400);
  assert.equal((await worker.fetch(req(`/v1/quiz/page-summary?path=${encodeURIComponent(path)}&version=${encodeURIComponent(version)}`),{
    ...env,COLLECTION_ENABLED:'false'})).status,200);
  assert.equal(env.QUIZ_DB.pageRows.size,2);
});

test('ten run events unlock only rounded provisional overall mean without cell disclosure',async()=>{
  assert.equal((await post(pageComplete(1))).status,202);
  let d=await (await pageSummary()).json();
  assert.equal(d.available,true);
  assert.equal(d.sampleBand,'10–29');
  assert.equal(d.roundedMeanFirstAccuracy,10);
  assert.equal(d.unit,'completed_quiz_run_events_not_unique_people');
  assert.equal(d.experimental,true);
  assert.deepEqual(Object.keys(d).sort(),['available','experimental','roundedMeanFirstAccuracy','sampleBand','unit','windowDays']);
  // Distinguish 30–99 and 100+ sample-size bands without exposing exact counts.
  for(let i=10;i<30;i++)await post(pageComplete(1));
  d=await (await pageSummary()).json();assert.equal(d.sampleBand,'30–99');
  for(let i=30;i<100;i++)await post(pageComplete(1));
  d=await (await pageSummary()).json();assert.equal(d.sampleBand,'100+');
});

test('scheduled cleanup deletes old page-run counters independently of question counts',async()=>{
  const obsolete=['2000-01-01',path,version,0,3];
  env.QUIZ_DB.pageRows.set(JSON.stringify(obsolete),10);
  await worker.scheduled({scheduledTime:Date.now()},env);
  assert.equal(env.QUIZ_DB.pageRows.has(JSON.stringify(obsolete)),false);
});

function runBody(route=path,mode='correct') {
  const ids=Object.keys(catalog.questions[route]);
  const answers=ids.map(id=>{
    const spec=catalog.questions[route][id];
    if (mode==='wrong')return {question:id,choice:(spec.correctIndex+1)%spec.optionCount,attempts:2,solved:true};
    if (mode==='reveal')return {question:id,choice:(spec.correctIndex+1)%spec.optionCount,attempts:1,solved:false};
    return {question:id,choice:spec.correctIndex,attempts:1,solved:true};
  });
  return {event:'quiz_run',path:route,version:catalog.pageVersions[route],answers};
}
async function safeRun(event=runBody(),changes={}) {
  return worker.fetch(req('/v1/quiz/event',{method:'POST',json:event,...changes}),{
    ...env,LEGACY_EVENTS_ENABLED:'false',
  });
}
test('disabled deployed mode accepts only valid 6-item full runs with derived answer score',async()=>{
  let r=await safeRun(runBody(),{origin:'https://evil.example'});
  assert.equal(r.status,403);
  const beforeRows=new Map(env.QUIZ_DB.rows);
  const beforePages=new Map(env.QUIZ_DB.pageRows);
  r=await safeRun(runBody(),{origin:ORIGIN});assert.equal(r.status,202);
  const version=catalog.pageVersions[path];
  const key=JSON.stringify([new Date().toISOString().slice(0,10),path,version,6,6]);
  assert.equal(env.QUIZ_DB.pageRows.get(key),(beforePages.get(key)||0)+1);
  const ids=Object.keys(catalog.questions[path]);
  for(const id of ids){
    const spec=catalog.questions[path][id];const date=new Date().toISOString().slice(0,10);
    const firstKey=JSON.stringify([date,path,id,'first',spec.correctIndex,0,-1]);
    assert.equal(env.QUIZ_DB.rows.get(firstKey),(beforeRows.get(firstKey)||0)+1);
    const outcomeKey=JSON.stringify([date,path,id,'outcome',-1,1,1]);
    assert.equal(env.QUIZ_DB.rows.get(outcomeKey),(beforeRows.get(outcomeKey)||0)+1);
  }
  assert.equal((await safeRun(first())).status,410,'single-event injection blocked by default');
  assert.equal((await safeRun(outcome())).status,410);
  assert.equal((await safeRun(pageComplete())).status,410);
});

test('atomic-batch rejects malformed/inconsistent first choices, forged page score and identifiers',async()=>{
  const good=runBody('/black-holes/');
  const invalid=[
    {...good,student:'anonymous'},
    {...good,age:13},
    {...good,country:'KR'},
    {...good,ip:'1.1.1.1'},
    {...good,session:'abc'},
    {...good,version:'p-0000000000000000'},
    {...good,path:'/privacy/'},
    {...good,answers:good.answers.slice(1)},
    {...good,answers:[...good.answers.slice(1),good.answers[0]]},
    {...good,answers:good.answers.map(x=>({...x,uid:12}))},
    {...good,answers:good.answers.map(x=>({...x,choice:99}))},
    {...good,answers:good.answers.map(x=>({...x,attempts:0}))},
    {...good,answers:good.answers.map(x=>({...x,solved:false}))},
    {...good,answers:good.answers.map(x=>({...x,attempts:2}))},
    {...good,answers:good.answers.map(x=>({...x,choice:'0'}))},
    {...good,answers:good.answers.map(x=>({...x,question:'0-f00d'}))},
  ];
  const before=env.QUIZ_DB.pageRows.size, beforeItem=env.QUIZ_DB.rows.size;
  for(const invalidEvent of invalid)assert.equal((await safeRun(invalidEvent)).status,400,JSON.stringify(invalidEvent).slice(0,120));
  assert.equal(env.QUIZ_DB.pageRows.size,before);
  assert.equal(env.QUIZ_DB.rows.size,beforeItem);
  for(const mode of ['wrong','reveal']){
    const r=await safeRun(runBody('/black-holes/',mode));assert.equal(r.status,202,mode);
  }
});

test('D1 batch failure never reports success and does not persist half-run counters',async()=>{
  const beforeRows=new Map(env.QUIZ_DB.rows);
  const beforePages=new Map(env.QUIZ_DB.pageRows);
  const originalBatch=env.QUIZ_DB.batch.bind(env.QUIZ_DB);
  const failDb={...env.QUIZ_DB, batch:async statements=>{
    const poisoned=[...statements];
    poisoned[4]={run:async()=>{throw new Error('simulated write failure');}};
    return originalBatch(poisoned);
  }};
  const r=await worker.fetch(req('/v1/quiz/event',{method:'POST',json:runBody('/moon/phases/','wrong')}),{
    ...env,QUIZ_DB:failDb,LEGACY_EVENTS_ENABLED:'false',
  });
  assert.equal(r.status,503);
  assert.deepEqual(env.QUIZ_DB.rows,beforeRows);
  assert.deepEqual(env.QUIZ_DB.pageRows,beforePages);
});

test('collection off suppresses BOTH question and page summaries, plus rate limit fail closed',async()=>{
  const e={...env,COLLECTION_ENABLED:'false',LEGACY_EVENTS_ENABLED:'false'};
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:runBody()}),e)).status,503);
  assert.deepEqual(await (await worker.fetch(req(`/v1/quiz/summary?path=${encodeURIComponent(path)}&question=${question}`),e)).json(),{available:false,minimum:100});
  assert.deepEqual(await (await worker.fetch(req(`/v1/quiz/page-summary?path=${encodeURIComponent(path)}&version=${version}`),e)).json(),{available:false,minimum:10});
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:runBody()}),{
    ...env,LEGACY_EVENTS_ENABLED:'false',EVENT_RATE_LIMIT:{limit:async()=>({success:false})}})).status,429);
  assert.equal((await worker.fetch(req('/v1/quiz/event',{method:'POST',json:runBody()}),{
    ...env,LEGACY_EVENTS_ENABLED:'false',QUIZ_DB:{prepare:env.QUIZ_DB.prepare.bind(env.QUIZ_DB)}})).status,503);
});
