// Anonymous question-level tallies. Disabled unless the static build explicitly
// supplies an approved endpoint. No cookies, localStorage, IP, session IDs,
// student profiles, geolocation or automatic tracking on page load.
const setting = typeof document !== 'undefined' ? (document.querySelector('meta[name="quiz-insights-api"]')?.content?.trim() || '') : '';
const endpoint = /^https:\/\/[a-z0-9.-]+(?::443)?(?:\/[^?#]*)?$/i.test(setting)
  ? setting.replace(/\/+$/, '') : '';

function fingerprint(question, labels, index) {
  const bytes = new TextEncoder().encode(JSON.stringify([question, labels]));
  let n = 0xcbf29ce484222325n;
  for (const byte of bytes) n = BigInt.asUintN(64, (n ^ BigInt(byte)) * 0x100000001b3n);
  return `${index}-${n.toString(16).padStart(16, '0')}`;
}

function send(event) {
  if (!endpoint) return;
  // Aggregation endpoint does not receive identifying cookies or referrer.
  fetch(`${endpoint}/v1/quiz/event`, {
    method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify(event),
  }).catch(() => {}); // Quiz must remain usable offline/on telemetry failure.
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
  const question = fingerprint(item.q, item.options.map(o => o.label), index);
  const base = {path, question};
  return {
    first(choice) { send({...base, event: 'first', choice}); },
    outcome(attempts, solved) { send({...base, event: 'outcome', attempts, solved}); },
    summary() {
      if (!endpoint || !statsEl) return;
      fetch(`${endpoint}/v1/quiz/summary?path=${encodeURIComponent(path)}&question=${encodeURIComponent(question)}`, {
        mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      }).then(r => r.ok ? r.json() : null)
        .then(value => createSummary(statsEl, item, value)).catch(() => {});
    },
  };
}
