// Cloudflare Worker/D1 anonymous aggregate-only endpoint. Not enabled without
// privacy review, D1 provisioning and an explicit opt-in deploy gate.
import allowedPaths from './allowed-paths.json' with { type: 'json' };
import questionCatalog from './question-catalog.json' with { type: 'json' };
import {networkToken, MIN_NETWORK_DAYS_FOR_PREVIEW} from './network-guard.mjs';
import {QUESTIONS_PER_RUN, QUESTIONS_PER_POOL} from '../../assets/js/quiz-selection.js';
const ALLOWED = new Set(allowedPaths);
if (questionCatalog.schemaVersion !== 2 || !questionCatalog.pageVersions) throw new Error('Missing audited question catalog and bank versions');
const ORIGIN = 'https://spaceatlasedu.org';
const allowedQuestion = /^\d{1,2}-[0-9a-f]{16}$/;
const DAY = 24 * 60 * 60 * 1000;
const MAX_EVENT_BYTES = 1800;
const MIN_PUBLIC_FIRST = 100;
const MIN_PAGE_RUN_EVENTS = 10; // provisional mean only; not unique visitors
const MAX_AGE_DAYS = 90;

function reply(obj, status = 200, origin = null) {
  const headers = {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'};
  if (origin === ORIGIN) {headers['Access-Control-Allow-Origin']=ORIGIN;headers['Vary']='Origin';}
  return new Response(JSON.stringify(obj), {status, headers});
}

function validPath(path) { return typeof path === 'string' && ALLOWED.has(path); }
function validQuestion(path, question) {
  return typeof question === 'string' && allowedQuestion.test(question) &&
         Object.hasOwn(questionCatalog.questions[path] || {}, question);
}
function itemSpec(path, question) { return questionCatalog.questions[path]?.[question]; }
function smallCell(counts, minimum = 5) { return counts.some(n => n > 0 && n < minimum); }
function pruneCutoff(now) {
  const day = new Date(now);
  if (Number.isNaN(day.valueOf())) throw new Error('Invalid retention clock');
  // Keep UTC today and 89 prior UTC days: 90 days of counters total.
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()) - 89*DAY).toISOString().slice(0,10);
}
function validBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (!validPath(body.path)) return false;
  if (body.event === 'quiz_run') {
    if (Object.keys(body).sort().join(',') !== 'answers,event,path,version' ||
        body.version !== questionCatalog.pageVersions[body.path] ||
        !Array.isArray(body.answers)) return false;
    const questions = Object.keys(questionCatalog.questions[body.path]);
    if (questions.length !== QUESTIONS_PER_POOL ||
        body.answers.length !== QUESTIONS_PER_RUN ||
        new Set(body.answers.map(a=>a?.question)).size !== QUESTIONS_PER_RUN) return false;
    return body.answers.every(answer => {
      if (!answer || typeof answer !== 'object' || Array.isArray(answer) ||
          Object.keys(answer).sort().join(',') !== 'attempts,choice,question,solved' ||
          !validQuestion(body.path, answer.question)) return false;
      const spec = itemSpec(body.path, answer.question);
      if (!Number.isInteger(answer.choice) || answer.choice < 0 || answer.choice >= spec.optionCount ||
          !Number.isInteger(answer.attempts) || answer.attempts < 1 || answer.attempts > spec.optionCount ||
          typeof answer.solved !== 'boolean') return false;
      // Reject logically impossible attempt/result combinations. This is a
      // consistency guard, not proof the responder was human or answered honestly.
      const firstCorrect = answer.choice === spec.correctIndex;
      if (firstCorrect) return answer.solved && answer.attempts === 1;
      return answer.solved ? answer.attempts >= 2 : answer.attempts < spec.optionCount;
    });
  }
  // Legacy individual events are only recognized in explicitly isolated test
  // environments; deployed Cloudflare config contains no such opt-in.
  if (body.event === 'page_complete') {
    return Object.keys(body).sort().join(',') === 'event,firstCorrect,path,questionCount,version'
      && typeof body.version === 'string' && body.version === questionCatalog.pageVersions[body.path]
      && Number.isSafeInteger(body.firstCorrect) && body.firstCorrect >= 0
      && Number.isSafeInteger(body.questionCount)
      && body.questionCount === QUESTIONS_PER_RUN
      && body.firstCorrect <= body.questionCount;
  }
  if (!validQuestion(body.path,body.question)) return false;
  const spec=itemSpec(body.path,body.question);
  if (body.event === 'first') {
    return Object.keys(body).sort().join(',') === 'choice,event,path,question'
      && Number.isInteger(body.choice) && body.choice >= 0 && body.choice < spec.optionCount;
  }
  if (body.event === 'outcome') {
    return Object.keys(body).sort().join(',') === 'attempts,event,path,question,solved'
      && Number.isInteger(body.attempts) && body.attempts >= 1 && body.attempts <= spec.optionCount
      && typeof body.solved === 'boolean';
  }
  return false;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (request.method === 'OPTIONS') {
      if (origin !== ORIGIN) return reply({error:'origin'},403);
      return new Response(null, {status:204, headers:{
        'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Max-Age':'600', 'Vary':'Origin',
      }});
    }
    if (origin !== ORIGIN) return reply({error:'origin'}, 403);
    if (!env.QUIZ_DB) return reply({error:'not_configured'},503,origin);

    if (url.pathname === '/v1/quiz/event' && request.method === 'POST') {
      if (env.COLLECTION_ENABLED !== 'true') return reply({error:'disabled'},503,origin);
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply({error:'content_type'},415,origin);
      if (Number(request.headers.get('Content-Length')) > MAX_EVENT_BYTES) return reply({error:'oversize'},413,origin);
      const text = await request.text();
      if (new TextEncoder().encode(text).length > MAX_EVENT_BYTES) return reply({error:'oversize'},413,origin);
      let event;
      try { event = JSON.parse(text); } catch { return reply({error:'malformed'},400,origin); }
      if (!validBody(event)) return reply({error:'schema'},400,origin);
      if (event.event !== 'quiz_run' && env.LEGACY_EVENTS_ENABLED !== 'true')
        return reply({error:'deprecated_event'},410,origin);
      // An ephemeral per-IP rate limit is maintained by Cloudflare, not in D1.
      // Origin headers are spoofable, so enforce a platform-side throttle.
      const ip=request.headers.get('CF-Connecting-IP');
      if (!ip || ip.length > 48 || !env.EVENT_RATE_LIMIT?.limit)
        return reply({error:'rate_limit_unavailable'},503,origin);
      let permitted;
      try { ({success:permitted}=await env.EVENT_RATE_LIMIT.limit({key:ip})); }
      catch { return reply({error:'rate_limit_unavailable'},503,origin); }
      if (!permitted) return reply({error:'rate_limited'},429,origin);
      const now = new Date();
      const day = now.toISOString().slice(0,10);
      let ipDayToken = null;
      if (event.event === 'quiz_run') {
        try { ipDayToken = await networkToken(env.IP_HMAC_SECRET, ip, day, event.path, event.version); }
        catch { return reply({error:'network_guard_unavailable'},503,origin); }
      }
      const eventChoice = event.event === 'first' ? event.choice : -1;
      const attempts = event.event === 'outcome' ? event.attempts : 0;
      const solved = event.event === 'outcome' ? (event.solved ? 1 : 0) : -1;
      try {
        if (event.event === 'quiz_run') {
          if (!env.QUIZ_DB.batch) throw new Error('D1 atomic batch unavailable');
          // One ten-question run is a single D1 atomic batch: a network quota
          // check + ten first-choice counters + ten outcome counters + one
          // page-level count. Partial storage failure must roll everything back.
          // First write in the atomic transaction: a shared network can
          // contribute up to eight completed runs per page/bank per UTC day.
          // A ninth update violates the CHECK and rolls back all 21 counters.
          // One or more classmates on the same public IP can still contribute.
          const statements=[env.QUIZ_DB.prepare(`INSERT INTO quiz_network_daily
            (day_utc,page_path,bank_version,network_token,run_count)
            VALUES (?,?,?,?,1)
            ON CONFLICT(day_utc,page_path,bank_version,network_token)
            DO UPDATE SET run_count=run_count+1`)
            .bind(day,event.path,event.version,ipDayToken)];
          let firstCorrect=0;
          for (const answer of event.answers) {
            const spec=itemSpec(event.path,answer.question);
            if (answer.choice===spec.correctIndex) firstCorrect++;
            statements.push(env.QUIZ_DB.prepare(`INSERT INTO quiz_counts
              (day_utc, page_path, question_id, event_kind, choice_index, attempts, solved, event_count)
              VALUES (?, ?, ?, 'first', ?, 0, -1, 1)
              ON CONFLICT(day_utc,page_path,question_id,event_kind,choice_index,attempts,solved)
              DO UPDATE SET event_count=event_count+1`)
              .bind(day,event.path,answer.question,answer.choice));
            statements.push(env.QUIZ_DB.prepare(`INSERT INTO quiz_counts
              (day_utc, page_path, question_id, event_kind, choice_index, attempts, solved, event_count)
              VALUES (?, ?, ?, 'outcome', -1, ?, ?, 1)
              ON CONFLICT(day_utc,page_path,question_id,event_kind,choice_index,attempts,solved)
              DO UPDATE SET event_count=event_count+1`)
              .bind(day,event.path,answer.question,answer.attempts,answer.solved?1:0));
          }
          statements.push(env.QUIZ_DB.prepare(`INSERT INTO quiz_page_counts
            (day_utc,page_path,bank_version,first_correct,question_count,event_count)
            VALUES (?,?,?,?,?,1)
            ON CONFLICT(day_utc,page_path,bank_version,first_correct,question_count)
            DO UPDATE SET event_count=event_count+1`)
            .bind(day,event.path,event.version,firstCorrect,event.answers.length));
          const receipts=await env.QUIZ_DB.batch(statements);
          if (!Array.isArray(receipts) || receipts.length !== statements.length ||
              receipts.some(item=>item?.success!==true)) throw new Error('Incomplete D1 batch');
        } else if (event.event === 'page_complete') {
          await env.QUIZ_DB.prepare(`INSERT INTO quiz_page_counts
            (day_utc, page_path, bank_version, first_correct, question_count, event_count)
            VALUES (?, ?, ?, ?, ?, 1)
            ON CONFLICT(day_utc,page_path,bank_version,first_correct,question_count)
            DO UPDATE SET event_count=event_count+1`)
            .bind(day,event.path,event.version,event.firstCorrect,event.questionCount).run();
        } else {
        await env.QUIZ_DB.prepare(`INSERT INTO quiz_counts
          (day_utc, page_path, question_id, event_kind, choice_index, attempts, solved, event_count)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1)
          ON CONFLICT(day_utc,page_path,question_id,event_kind,choice_index,attempts,solved)
          DO UPDATE SET event_count=event_count+1`)
          .bind(day,event.path,event.question,event.event,eventChoice,attempts,solved).run();
        }
      } catch (error) {
        if (event.event==='quiz_run' && String(error?.message || '').includes('network_daily_cap'))
          return reply({error:'network_daily_limit'},429,origin);
        return reply({error:'storage_unavailable'},503,origin);
      }
      // Never return a participant token and never retain IP, UA, referrer, cookies or timing below UTC day.
      return reply({ok:true},202,origin);
    }
    if (url.pathname === '/v1/quiz/page-summary' && request.method === 'GET') {
      if (env.COLLECTION_ENABLED !== 'true') return reply({available:false,minimum:MIN_PAGE_RUN_EVENTS},200,origin);
      const path=url.searchParams.get('path');
      const version=url.searchParams.get('version');
      if (!validPath(path) || typeof version !== 'string' || version !== questionCatalog.pageVersions[path])
        return reply({error:'invalid_query'},400,origin);
      const since=pruneCutoff(Date.now());
      try {
        const data=await env.QUIZ_DB.prepare(`SELECT
          SUM(event_count) AS runs,
          SUM(first_correct * event_count) AS total_correct
          FROM quiz_page_counts
          WHERE page_path=? AND bank_version=? AND day_utc>=?`).bind(path,version,since).first();
        const runs=data?.runs || 0;
        if (!Number.isSafeInteger(runs) || runs < MIN_PAGE_RUN_EVENTS)
          return reply({available:false,minimum:MIN_PAGE_RUN_EVENTS},200,origin);
        // IP is NOT a student identifier: use only coarse network-day diversity.
        // No daily HMAC tokens are returned or used beyond a short retention.
        const diversity=await env.QUIZ_DB.prepare(`SELECT COALESCE(SUM(network_days),0) AS networkDays
          FROM quiz_network_day_totals
          WHERE page_path=? AND bank_version=? AND day_utc>=?`)
          .bind(path,version,since).first();
        if (!Number.isSafeInteger(diversity?.networkDays) ||
            diversity.networkDays < MIN_NETWORK_DAYS_FOR_PREVIEW)
          return reply({available:false,minimum:MIN_PAGE_RUN_EVENTS},200,origin);
        const questions=QUESTIONS_PER_RUN;
        const totalCorrect=data.total_correct;
        if (!Number.isSafeInteger(totalCorrect) || totalCorrect<0 || totalCorrect > runs*questions)
          return reply({error:'invalid_counts'},503,origin);
        // No identifiable rows and no small per-score histogram. The mean is
        // rounded to ten-point steps and sample size is reported as a band.
        const roundedMeanFirstAccuracy=Math.max(0,Math.min(100,Math.round(10*totalCorrect/(runs*questions))*10));
        const sampleBand=runs<30?'10–29':runs<100?'30–99':'100+';
        return reply({available:true,sampleBand,roundedMeanFirstAccuracy,
          unit:'completed_quiz_run_events_not_unique_people',windowDays:MAX_AGE_DAYS,
          experimental:true,networkEvidence:'at_least_10_network_days_not_unique_people'},200,origin);
      } catch { return reply({error:'storage_unavailable'},503,origin); }
    }
    if (url.pathname === '/v1/quiz/summary' && request.method === 'GET') {
      if (env.COLLECTION_ENABLED !== 'true') return reply({available:false,minimum:MIN_PUBLIC_FIRST},200,origin);
      const path = url.searchParams.get('path');
      const question = url.searchParams.get('question');
      if (!validPath(path) || !validQuestion(path,question)) return reply({error:'invalid_query'},400,origin);
      const since = pruneCutoff(Date.now());
      const optionCount=itemSpec(path,question).optionCount;
      try {
        const response = await env.QUIZ_DB.prepare(`SELECT event_kind, choice_index, attempts, solved, SUM(event_count) AS total
          FROM quiz_counts WHERE page_path=? AND question_id=? AND day_utc>=?
          GROUP BY event_kind, choice_index, attempts, solved`)
          .bind(path,question,since).all();
        const rows = response.results || [];
        const firstChoice = Array(optionCount).fill(0);
        const solved = Array(optionCount).fill(0);
        let skipped = 0;
        for (const row of rows) {
          const n = row.total;
          if (!Number.isSafeInteger(n) || n < 0) continue;
          if (row.event_kind === 'first' && row.choice_index >=0 && row.choice_index <=3) firstChoice[row.choice_index]+=n;
          if (row.event_kind === 'outcome' && row.solved === 1 && row.attempts >=1 && row.attempts<=optionCount) solved[row.attempts-1]+=n;
          if (row.event_kind === 'outcome' && row.solved === 0) skipped+=n;
        }
        const firstAnswers = firstChoice.reduce((a,b)=>a+b,0);
        if (firstAnswers < MIN_PUBLIC_FIRST || smallCell(firstChoice)) return reply({available:false,minimum:MIN_PUBLIC_FIRST},200,origin);
        const outcomeCount = skipped+solved.reduce((a,b)=>a+b,0);
        return reply({available:true,firstAnswers,firstChoice,
          outcomes:outcomeCount >= MIN_PUBLIC_FIRST && !smallCell([...solved,skipped]) ? {solved,skipped,completedEvents:outcomeCount} : null,
          windowDays:MAX_AGE_DAYS,unit:'events_not_unique_users'},200,origin);
      } catch { return reply({error:'storage_unavailable'},503,origin); }
    }
    return reply({error:'not_found'},404,origin);
  },
  // Retention is actual deletion, not merely a 90-day read filter. The cron
  // is inactive until a separately approved Worker deployment is configured.
  async scheduled(controller, env) {
    if (!env.QUIZ_DB) throw new Error('D1 unavailable for retention');
    const cutoff=pruneCutoff(controller.scheduledTime || Date.now());
    // Indexed day_utc permits bounded daily deletion without scanning all rows.
    await env.QUIZ_DB.prepare('DELETE FROM quiz_counts WHERE day_utc < ?').bind(cutoff).run();
    await env.QUIZ_DB.prepare('DELETE FROM quiz_page_counts WHERE day_utc < ?').bind(cutoff).run();
    // Daily HMAC tokens persist less than two UTC dates when cron runs; only
    // aggregate network-day counts share the 90-day retention of quiz counts.
    const currentDay=new Date(controller.scheduledTime || Date.now()).toISOString().slice(0,10);
    await env.QUIZ_DB.prepare('DELETE FROM quiz_network_daily WHERE day_utc < ?').bind(currentDay).run();
    await env.QUIZ_DB.prepare('DELETE FROM quiz_network_day_totals WHERE day_utc < ?').bind(cutoff).run();
  },
};
