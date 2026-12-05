import { QUESTIONS_PER_RUN } from './quiz-selection.js';
// Anonymous question-level tallies. Disabled unless the static build explicitly
// supplies an approved endpoint. No cookies, localStorage, IP, session IDs,
// student profiles, geolocation or automatic tracking on page load.
const setting = typeof document !== 'undefined' ? (document.querySelector('meta[name="quiz-insights-api"]')?.content?.trim() || '') : '';
const endpoint = /^https:\/\/[a-z0-9.-]+(?::443)?(?:\/[^?#]*)?$/i.test(setting)
  ? setting.replace(/\/+$/, '') : '';

function hash64(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let n = 0xcbf29ce484222325n;
  for (const byte of bytes) n = BigInt.asUintN(64, (n ^ BigInt(byte)) * 0x100000001b3n);
  return n.toString(16).padStart(16, '0');
}
function fingerprint(item, index) {
  // Include the answer key: corrections must start a new statistical version.
  return `${index}-${hash64([item.q, item.options.map(o => [o.label, o.correct === true])])}`;
}

export function quizPageVersion(bank) {
  return `p-${hash64(bank.map((item, index) => fingerprint(item, index)))}`;
}

function send(event) {
  if (!endpoint) return Promise.resolve(null);
  // Aggregation endpoint does not receive identifying cookies or referrer.
  return fetch(`${endpoint}/v1/quiz/event`, {
    method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify(event),
  }).catch(() => null); // Quiz must remain usable offline/on telemetry failure.
}

function createSummary(box, item, stats) {
  if (!stats || stats.available !== true || !Number.isSafeInteger(stats.firstAnswers)
      || !Array.isArray(stats.firstChoice) || stats.firstChoice.length !== item.options.length) return;
  const optionsTotal = stats.firstChoice.reduce((n, value) => n + value, 0);
  if (optionsTotal !== stats.firstAnswers || !stats.firstChoice.every(Number.isSafeInteger)) return;
  box.replaceChildren();
  const heading = document.createElement('h4');
  heading.textContent = 'How visitors answered this question';
  box.append(heading);
  const note = document.createElement('p');
  note.className = 'quiz-insights-note';
  note.textContent = `${stats.firstAnswers} first-answer events (not verified unique learners).`;
  box.append(note);
  item.options.forEach((option, i) => {
    const row = document.createElement('div');
    row.className = 'quiz-insights-row';
    const text = document.createElement('span');
    text.textContent = option.label;
    const percent = document.createElement('strong');
    percent.textContent = `${Math.round(100 * stats.firstChoice[i] / stats.firstAnswers)}%`;
    row.append(text, percent);
    box.append(row);
  });
  if (stats.outcomes && Array.isArray(stats.outcomes.solved) && stats.outcomes.solved.length === item.options.length) {
    const solved = stats.outcomes.solved.reduce((a, b) => a + b, 0);
    if (solved && stats.outcomes.solved.every(Number.isSafeInteger)) {
      const note2 = document.createElement('p');
      note2.className = 'quiz-insights-note';
      note2.textContent = `Recorded correct answers: ${stats.outcomes.solved.map((n, i) => `${i + 1} choice${i ? 's' : ''}: ${n}`).join(' · ')}. Self-selected attempts are not a learning measure.`;
      box.append(note2);
    }
  }
  box.hidden = false;
}

export function quizInsights(item, index, statsEl) {
  const path = window.location.pathname;
  // No public route makes requests unless an explicitly reviewed deployment sets the meta tag.
  const question = fingerprint(item, index);
  const base = {path, question};
  return {
    // Event capture happens only on an entire six-question quiz completion.
    // A first choice or a reveal stays in memory until that point; no partial
    // network rows and no D1 first-vs-outcome discrepancy after a failed POST.
    first() {},
    outcome() {},
    summary() {
      if (!endpoint || !statsEl) return;
      fetch(`${endpoint}/v1/quiz/summary?path=${encodeURIComponent(path)}&question=${encodeURIComponent(question)}`, {
        mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      }).then(r => r.ok ? r.json() : null)
        .then(value => createSummary(statsEl, item, value)).catch(() => {});
    },
  };
}

// Page-level runs are aggregate events, NOT distinct visitors or test scores.
// A repeated quiz run can contribute another event. Without a regulated research
// design, 10 runs is only a provisional display gate, not statistically valid
// evidence of learner mastery or learning gain.
export function pageQuizInsights(pool, selectedIndices = pool.map((_,i)=>i)) {
  const path = typeof window === 'undefined' ? '/' : window.location.pathname;
  const version = quizPageVersion(pool);
  const questionCount = selectedIndices.length;
  let submitted = Promise.resolve(null);
  return {
    complete(records) {
      if (!Array.isArray(records) || records.length !== questionCount ||
          questionCount !== QUESTIONS_PER_RUN ||
          new Set(selectedIndices).size !== questionCount ||
          !selectedIndices.every(i=>Number.isInteger(i) && i>=0 && i<pool.length) ||
          !records.every((record, position) => record.index === position &&
            Number.isInteger(record.firstChoice) && record.firstChoice >= 0 &&
            record.firstChoice < pool[selectedIndices[position]].options.length &&
            Number.isInteger(record.attempts) && record.attempts >= 1 &&
            record.attempts <= pool[selectedIndices[position]].options.length &&
            typeof record.solved === 'boolean')) return;
      // No name, address, session ID, timestamp or per-visitor row is created.
      const answers = records.map((record, position) => ({
        question:fingerprint(pool[selectedIndices[position]], selectedIndices[position]),choice:record.firstChoice,
        attempts:record.attempts,solved:record.solved,
      }));
      submitted = send({event:'quiz_run',path,version,answers});
    },
    summary(node, personalFirstCorrect) {
      if (!endpoint || !node) return;
      submitted.then(() => fetch(`${endpoint}/v1/quiz/page-summary?path=${encodeURIComponent(path)}&version=${encodeURIComponent(version)}`, {
        mode:'cors', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store',
      })).then(r => r?.ok ? r.json() : null).then(stats => {
        if (!stats) return;
        if (stats.available !== true) {
          node.textContent = 'Community comparison requires at least 10 completed runs from at least 10 network-day observations. Networks are not unique learners.';
          return;
        }
        if (!['10–29','30–99','100+'].includes(stats.sampleBand) ||
            !Number.isInteger(stats.roundedMeanFirstAccuracy) ||
            stats.roundedMeanFirstAccuracy < 0 || stats.roundedMeanFirstAccuracy > 100 ||
            stats.roundedMeanFirstAccuracy % 10 !== 0 || !stats.experimental ||
            stats.networkEvidence !== 'at_least_10_network_days_not_unique_people') return;
        const yourPct = Math.round(100 * personalFirstCorrect / questionCount);
        node.textContent = `Your first-choice accuracy: ${yourPct}%. Recorded completed quiz runs (${stats.sampleBand} events, not unique people, possibly including this attempt): around ${stats.roundedMeanFirstAccuracy}% on average. ${stats.sampleBand === '10–29' ? 'Very small, provisional sample; comparisons can change substantially. ' : ''}At least 10 network-day observations were recorded; these do not represent verified distinct students. This is not a learning-gain or percentile ranking.`;
      }).catch(() => {});
    },
  };
}
