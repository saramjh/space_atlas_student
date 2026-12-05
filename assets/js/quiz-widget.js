// Reusable misconceptions quiz. Answers now remain open for a genuine retry of
// the SAME question. Aggregate telemetry is dormant until a verified endpoint
// is explicitly configured in the build. Never treat retries as learning gain.
import { quizInsights } from './quiz-insights.js';

/** @param {Array<{q:string,options:Array<{label:string,correct?:boolean}>,right:string,wrong:string}>} bank */
export function initQuiz(bank, ids = {}) {
  // Module-level scientific tests import some lesson scripts without a browser DOM.
  if (typeof document === 'undefined') return;
  const questionEl = document.querySelector(ids.question || '#quizQuestion');
  const optionsEl = document.querySelector(ids.options || '#quizOptions');
  const feedbackEl = document.querySelector(ids.feedback || '#quizFeedback');
  const retryEl = document.querySelector(ids.retry || '#quizRetry');
  if (!questionEl || !optionsEl || !feedbackEl || !retryEl || !Array.isArray(bank) || !bank.length) return;

  feedbackEl.setAttribute('role', 'status');
  feedbackEl.setAttribute('aria-live', 'polite');
  feedbackEl.setAttribute('aria-atomic', 'true');
  let statsEl = optionsEl.parentElement.querySelector('.quiz-community-insights');
  if (!statsEl) {
    statsEl = document.createElement('section');
    statsEl.className = 'quiz-community-insights';
    statsEl.setAttribute('aria-label', 'Aggregate quiz statistics');
    statsEl.hidden = true;
    retryEl.after(statsEl);
  }

  let index = 0;
  function render() {
    const item = bank[index];
    const telemetry = quizInsights(item, index, statsEl);
    let attempts = 0;
    let finished = false;
    let first = true;
    questionEl.innerHTML = item.q;
    optionsEl.replaceChildren();
    feedbackEl.style.display = 'none';
    feedbackEl.replaceChildren();
    retryEl.hidden = true;
    statsEl.hidden = true;
    statsEl.replaceChildren();
    const buttons = [];
    const reveal = (solved) => {
      finished = true;
      buttons.forEach(bt => { bt.disabled = true; if (bt.dataset.correct === '1') bt.classList.add('correct'); });
      feedbackEl.style.display = 'block';
      feedbackEl.innerHTML = solved
        ? `<span class="quiz-feedback-label correct">✓ Correct!</span> ${item.right}`
        : `<span class="quiz-feedback-label wrong">Answer explained:</span> ${item.wrong}`;
      retryEl.textContent = 'Try another question ↻';
      retryEl.hidden = false;
      telemetry.outcome(attempts, solved);
      telemetry.summary();
    };
    item.options.forEach((opt, choice) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = opt.label;
      button.dataset.correct = opt.correct ? '1' : '0';
      button.onclick = () => {
        if (finished || button.disabled) return;
        attempts++;
        if (first) { telemetry.first(choice); first = false; }
        if (opt.correct) { reveal(true); return; }
        button.disabled = true;
        button.classList.add('wrong');
        // Do not reveal the correct key yet: another selection must be a real try.
        feedbackEl.style.display = 'block';
        feedbackEl.textContent = 'Not quite. Try another option, or reveal the explanation.';
        retryEl.textContent = 'Reveal explanation and move on';
        retryEl.hidden = false;
      };
      optionsEl.appendChild(button);
      buttons.push(button);
    });
    retryEl.onclick = () => {
      if (finished) { index = (index + 1) % bank.length; render(); }
      else if (attempts) reveal(false);
    };
  }
  render();
}
