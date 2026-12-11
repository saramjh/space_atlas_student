// Shared concept-check UI. Each visitor can review one complete, ephemeral quiz
// run without an account or persistent ID. It is descriptive quiz performance,
// not proof of durable learning, improvement, or comparative ability.
import { quizInsights, pageQuizInsights } from './quiz-insights.js';
import { QUIZ_SUPPLEMENTS } from './quiz-supplements.js';
import { selectQuizIndices, QUESTIONS_PER_RUN } from './quiz-selection.js';

function shuffled(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function resultLine(item, result) {
  const correct = item.options.find(o => o.correct)?.label || 'Correct answer';
  const first = item.options[result.firstChoice]?.label || 'No choice';
  const li = document.createElement('li');
  const heading = document.createElement('strong');
  heading.textContent = `Question ${result.index + 1} · ${result.firstCorrect ? 'Correct first try' : result.solved ? `Solved on choice ${result.attempts}` : 'Viewed the explanation'}`;
  const content = document.createElement('span');
  content.textContent = `${item.q.replace(/<[^>]*>/g, '')} · Your first answer: ${first}. Correct answer: ${correct}.`;
  li.append(heading, content);
  return li;
}

/** @param {Array<{q:string,options:Array<{label:string,correct?:boolean}>,right:string,wrong:string}>} bank */
export function initQuiz(bank, ids = {}) {
  // Some scientific tests import astronomy modules in Node without a browser.
  if (typeof document === 'undefined') return;
  const questionEl = document.querySelector(ids.question || '#quizQuestion');
  const optionsEl = document.querySelector(ids.options || '#quizOptions');
  const feedbackEl = document.querySelector(ids.feedback || '#quizFeedback');
  const retryEl = document.querySelector(ids.retry || '#quizRetry');
  if (!questionEl || !optionsEl || !feedbackEl || !retryEl || !Array.isArray(bank) || !bank.length) return;
  // Lesson route matching supports production and local classroom preview paths.
  // Matching is longest-first so the homepage '/' never shadows other lessons.
  const rawPath=window.location.pathname;
  const matched=Object.keys(QUIZ_SUPPLEMENTS).filter(p=>p!=='/' && rawPath.endsWith(p))
    .sort((a,b)=>b.length-a.length)[0] || '/';
  const fullBank=[...bank,...(QUIZ_SUPPLEMENTS[matched] || [])];
  if (fullBank.length < QUESTIONS_PER_RUN) return;
  let previousIndices=[];
  let selectedIndices=selectQuizIndices(fullBank.length);
  bank=selectedIndices.map(i=>fullBank[i]);

  feedbackEl.setAttribute('role', 'status');
  feedbackEl.setAttribute('aria-live', 'polite');
  feedbackEl.setAttribute('aria-atomic', 'true');
  let statsEl = optionsEl.parentElement.querySelector('.quiz-community-insights');
  if (!statsEl) {
    statsEl = document.createElement('section');
    statsEl.className = 'quiz-community-insights';
    statsEl.setAttribute('aria-label', 'Aggregate question statistics');
    statsEl.hidden = true;
    retryEl.after(statsEl);
  }
  let scoreEl = optionsEl.parentElement.querySelector('.quiz-score-summary');
  if (!scoreEl) {
    scoreEl = document.createElement('section');
    scoreEl.className = 'quiz-score-summary';
    scoreEl.setAttribute('aria-label', 'Your quiz summary');
    scoreEl.hidden = true;
    statsEl.after(scoreEl);
  }

  let index = 0;
  let records = [];
  let previousFirstCorrect = null;
  const progressEl=document.createElement('p');
  progressEl.className='quiz-progress';
  questionEl.before(progressEl);
  let pageTelemetry = pageQuizInsights(fullBank, selectedIndices);
  const showResult = () => {
    const correctFirst = records.filter(r => r.firstCorrect).length;
    const solved = records.filter(r => r.solved).length;
    const skipped = bank.length - solved;
    const retries = records.filter(r => !r.firstCorrect && r.solved).length;
    scoreEl.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = 'Your quiz snapshot';
    const primary = document.createElement('p');
    primary.className = 'quiz-score-primary';
    primary.textContent = `${correctFirst} of ${bank.length} correct on your first choice · ${Math.round(100 * correctFirst / bank.length)}%`;
    const secondary = document.createElement('p');
    secondary.textContent = `${retries} solved after retry · ${skipped} explanation${skipped===1?'':'s'} viewed without solving`;
    let change = null;
    if (previousFirstCorrect !== null) {
      change = document.createElement('p');
      const delta = correctFirst - previousFirstCorrect;
      change.textContent = `${delta === 0 ? 'Same first-choice count as the last round' : delta > 0 ? `${delta} more first-choice answers correct than the last round` : `${-delta} fewer first-choice answers correct than the last round`}. Each round draws different questions, so these counts are not directly comparable as learning gains.`;

    }
    previousFirstCorrect = correctFirst;
    const caution = document.createElement('p');
    caution.className = 'quiz-insights-note';
    caution.textContent = `This round drew ${bank.length} questions from a ${fullBank.length}-question pool. Retakes prioritize questions not shown in your previous round. Scores are descriptive practice feedback, not proof of improved learning. Nothing is saved to a learner profile.`;
    const detail = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Review each question and your first answer';
    const list = document.createElement('ol');
    records.forEach(result => list.append(resultLine(bank[result.index],result)));
    detail.append(summary,list);
    const comparison = document.createElement('p');
    comparison.className = 'quiz-score-comparison';
    comparison.textContent = 'Community comparison is not available yet. It requires an approved statistics service and at least 10 completed quiz runs plus network-day diversity.';
    scoreEl.append(heading,primary,secondary);
    if (change) scoreEl.append(change);
    scoreEl.append(caution,detail,comparison);
    scoreEl.hidden = false;
    scoreEl.setAttribute('tabindex','-1');
    scoreEl.focus?.({preventScroll:true});
    scoreEl.scrollIntoView?.({block:'nearest',behavior:'instant'});
    pageTelemetry.complete(records);
    pageTelemetry.summary(comparison,correctFirst);
  };

  function render() {
    const item = bank[index];
    const telemetry = quizInsights(item, selectedIndices[index], statsEl);
    progressEl.textContent = `Question ${index + 1} of ${bank.length} · ${fullBank.length}-question pool`;
    let attempts = 0;
    let firstChoice = -1;
    let finished = false;
    questionEl.innerHTML = item.q;
    optionsEl.replaceChildren();
    feedbackEl.style.display = 'none';
    feedbackEl.replaceChildren();
    retryEl.hidden = true;
    statsEl.hidden = true;
    statsEl.replaceChildren();
    const buttons = [];
    const reveal = solved => {
      finished = true;
      buttons.forEach(bt => { bt.disabled = true; if (bt.dataset.correct === '1') bt.classList.add('correct'); });
      feedbackEl.style.display = 'block';
      feedbackEl.innerHTML = solved
        ? `<span class="quiz-feedback-label correct">✓ Correct!</span> ${item.right}`
        : `<span class="quiz-feedback-label wrong">Answer explained:</span> ${item.wrong}`;
      const firstCorrect = firstChoice === item.options.findIndex(opt => opt.correct);
      records.push({index,firstChoice,firstCorrect,solved,attempts});
      telemetry.outcome(attempts, solved);
      telemetry.summary();
      if (index === bank.length - 1) {
        showResult();
        retryEl.textContent = 'Try another 10-question mix ↻';
      } else {
        retryEl.textContent = 'Next question →';
      }
      retryEl.hidden = false;
    };
    // Randomize presentation without changing the canonical option ID used for
    // analytics, answer key, or the stable bank question-version fingerprint.
    const choices = shuffled(item.options.map((option, canonicalIndex) => ({option,canonicalIndex})));
    choices.forEach(({option,canonicalIndex}) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option.label;
      button.dataset.correct = option.correct ? '1' : '0';
      button.onclick = () => {
        if (finished || button.disabled) return;
        attempts++;
        if (firstChoice === -1) { firstChoice = canonicalIndex; telemetry.first(canonicalIndex); }
        if (option.correct) { reveal(true); return; }
        button.disabled = true;
        button.classList.add('wrong');
        feedbackEl.style.display = 'block';
        feedbackEl.textContent = 'Not quite. Try another option, or reveal the explanation.';
        retryEl.textContent = 'Reveal explanation and move on';
        retryEl.hidden = false;
      };
      optionsEl.append(button);
      buttons.push(button);
    });
    retryEl.onclick = () => {
      if (finished) {
        if (index === bank.length - 1) {
          previousIndices=selectedIndices;
          selectedIndices=selectQuizIndices(fullBank.length, previousIndices);
          bank=selectedIndices.map(i=>fullBank[i]);
          pageTelemetry=pageQuizInsights(fullBank, selectedIndices);
          index = 0; records = []; scoreEl.hidden = true; scoreEl.replaceChildren();
        } else index++;
        render();
        // The Next button becomes hidden during render; return keyboard focus to the new question.
        questionEl.tabIndex = -1;
        questionEl.focus({preventScroll: true});
      } else if (attempts) reveal(false);
    };
  }
  render();
}
