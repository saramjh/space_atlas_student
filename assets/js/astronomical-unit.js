import {createAUExpedition} from './au-expedition.js';
import { PLANETS } from './planet-data.js';

const AU_VALUES = PLANETS.map((p) => parseFloat(p.au)); // [0.39, 0.72, 1.00, 1.52, 5.20, 9.58, 19.2, 30.05]

const picker = document.querySelector('#auPicker');
const customInput = document.querySelector('#auCustomInput');

function formatDistance(cm) {
  if (cm < 10) return `${cm.toFixed(1)} cm`;
  if (cm < 100) return `${cm.toFixed(0)} cm`;
  if (cm < 100000) return `${(cm / 100).toFixed(1)} m`;
  return `${(cm / 100000).toFixed(2)} km`;
}

function render(stepCm) {
  AU_VALUES.forEach((au, i) => {
    const el = document.querySelector(`#d${i}`);
    if (el) el.textContent = formatDistance(au * stepCm);
  });
}

const status = document.querySelector('#auScaleStatus');
let acceptedCm = Number(customInput.value);
function updateScale() {
  const cm = customInput.valueAsNumber;
  if (!customInput.validity.valid || !Number.isInteger(cm) || cm < 1 || cm > 100000) {
    customInput.setAttribute('aria-invalid', 'true');
    status.textContent = `Enter a whole number from 1 to 100,000 cm. Distances still use ${acceptedCm} cm.`;
    return;
  }
  acceptedCm = cm;
  customInput.removeAttribute('aria-invalid');
  status.textContent = '';
  picker.querySelectorAll('button').forEach((btn) => {
    const selected = Number(btn.dataset.cm) === cm;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
  render(acceptedCm);
}
picker.querySelectorAll('button').forEach((btn) => {
  btn.onclick = () => {
    customInput.value = btn.dataset.cm;
    customInput.dispatchEvent(new Event('input', {bubbles:true}));
  };
});
customInput.addEventListener('input', updateScale);
updateScale();

createAUExpedition({canvas:document.querySelector('#auExpeditionCanvas'),slider:document.querySelector('#auExpeditionProgress'),play:document.querySelector('#auExpeditionPlay'),reset:document.querySelector('#auExpeditionReset'),select:document.querySelector('#auExpeditionStop'),label:document.querySelector('#auExpeditionPosition'),amount:document.querySelector('#auExpeditionDistance'),note:document.querySelector('#auExpeditionNote'),scaleInput:customInput,getScaleCm:()=>acceptedCm});
