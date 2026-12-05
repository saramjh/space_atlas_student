import { initQuiz } from './quiz-widget.js';
const btnSize = document.querySelector('#btnModeSize');
const btnDistance = document.querySelector('#btnModeDistance');
const sizePanel = document.querySelector('#sizePanel');
const distPanel = document.querySelector('#distPanel');

function setMode(mode) {
  const isSize = mode === 'size';
  btnSize.classList.toggle('active', isSize);
  btnSize.setAttribute('aria-pressed', String(isSize));
  btnDistance.classList.toggle('active', !isSize);
  btnDistance.setAttribute('aria-pressed', String(!isSize));
  sizePanel.classList.toggle('active', isSize);
  distPanel.classList.toggle('active', !isSize);
}

btnSize.onclick = () => setMode('size');
btnDistance.onclick = () => setMode('distance');


// Static size-accurate and log-distance diagrams are intentionally independent.
// The cinematic AU zoom is progressive and never required to read the lesson.
const trueScaleExperience=document.querySelector('#trueScaleFlight');
if(trueScaleExperience?.dataset?.trueScaleFlight==='enabled'){
  import('./not-to-scale-flight.js').catch(error=>{
    console.warn('True-scale zoom lens unavailable; original comparison remains readable',error);
    const status=trueScaleExperience.querySelector('#trueScaleReadout');
    if(status)status.textContent='Interactive zoom unavailable; the two evidence diagrams below remain usable.';
  });
}


// Reuse the shared quiz and optional counters; analytics is off by default.
initQuiz([
  {
    q: "Why do many Solar System diagrams enlarge planets compared with their orbital distances?",
    options: [
      { label: "Planets change size when they move away from the Sun" },
      { label: "Planets would be too tiny to see at the same scale as orbital distances", correct: true },
      { label: "Every planet has the same diameter" },
      { label: "The distances between planets are unknown" }
    ],
    right: "The gaps between planets are vast relative to their sizes. Drawing both at one compact scale makes most planet disks nearly invisible.",
    wrong: "Compare a size-faithful view with a distance-faithful view. The planets are enlarged for readability, not because their real sizes change.",
  },
  {
    q: "What changes when a diagram uses a logarithmic distance ruler?",
    options: [
      { label: "The actual distances between the planets" },
      { label: "The planets' orbital speeds" },
      { label: "How large distance values are spaced on the diagram", correct: true },
      { label: "The physical diameter of Earth" }
    ],
    right: "A logarithmic axis compresses large distances to make positions visible. It changes how the data are drawn, not the actual orbits.",
    wrong: "A logarithmic ruler is a display choice. The real Solar System is unchanged, even though the spacing on the diagram looks different.",
  }
]);
