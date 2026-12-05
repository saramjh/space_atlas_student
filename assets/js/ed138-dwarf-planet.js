import { initQuiz } from './quiz-widget.js';
// Brightness-to-diameter inference from Holman et al. 2026 (arXiv:2610.38693).
// This interaction holds the measured absolute magnitude fixed. It DOES NOT
// measure ED138's albedo, size, shape, orbit or surface appearance.
export const ED138_HV = 3.19;
export const PLUTO_DIAMETER_KM = 2377;
export function inferredDiameterKm(albedo, absoluteMagnitude = ED138_HV) {
  if (!Number.isFinite(albedo) || albedo <= 0 || albedo > 1 || !Number.isFinite(absoluteMagnitude)) {
    throw new RangeError('finite absolute magnitude and geometric albedo in (0,1] required');
  }
  return 1329 * Math.pow(10, -absoluteMagnitude / 5) / Math.sqrt(albedo);
}
export const ed138SizeForPercent = percent => inferredDiameterKm(percent / 100);
// Central V-band absolute magnitudes from three cited studies. See Mróz et al.
// (arXiv:2611.15959), section 4, for direct comparison and uncertainties.
export const ED138_STUDY_MAGNITUDES = Object.freeze({holman: ED138_HV, murtagh: 3.11, mroz: 3.154});
export function studyDiameterKm(study, percent) {
  if (!Object.hasOwn(ED138_STUDY_MAGNITUDES, study)) throw new RangeError('unknown study');
  return inferredDiameterKm(percent / 100, ED138_STUDY_MAGNITUDES[study]);
}


function initialize() {
 const lab = document.querySelector('#ed138AlbedoLab');
 if (!lab) return;
 const slider = lab.querySelector('#ed138Albedo');
 const out = lab.querySelector('#ed138AlbedoValue');
 const diameter = lab.querySelector('#ed138Diameter');
 const bar = lab.querySelector('#ed138SelectedBar');
 const chartText = lab.querySelector('#ed138ChartEstimate');
 const explanation = lab.querySelector('#ed138AlbedoHelp');
 const mobileValue=lab.querySelector('#ed138MobileDiameter');
 const mobileBar=lab.querySelector('#ed138MobileBar');
 const presets = [...lab.querySelectorAll('[data-ed138-albedo]')];
 const studyAlbedo=lab.querySelector('#ed138StudyAlbedo');
 const studyCells=[...lab.querySelectorAll('[data-ed138-study]')];
 function render() {
   const pct = Number(slider.value);
   const km = Math.round(ed138SizeForPercent(pct));
   const px = 582 * (km / PLUTO_DIAMETER_KM);
   out.textContent = `${pct}%`;
   if(studyAlbedo)studyAlbedo.textContent=`${pct}%`;
   studyCells.forEach(cell=>{cell.textContent=Math.round(studyDiameterKm(cell.dataset.ed138Study,pct)).toLocaleString('en-US');});
   diameter.textContent = `≈ ${km.toLocaleString('en-US')} km`;
   if(mobileValue)mobileValue.textContent=diameter.textContent;
   if(mobileBar)mobileBar.style.width=(km/PLUTO_DIAMETER_KM*100).toFixed(2)+'%';
   diameter.nextElementSibling.textContent = `estimated diameter · ${pct}% reflectivity`;
   bar.setAttribute('width', px.toFixed(2));
   chartText.setAttribute('x', Math.min(750, 185 + px + 11).toFixed(2));
   chartText.textContent = `${km.toLocaleString('en-US')} km`;
   explanation.textContent = `At ${pct}% assumed reflectivity, Hᵥ = 3.19 implies about ${km.toLocaleString('en-US')} km in diameter. Lower reflectivity requires a larger object to produce the same brightness. The actual albedo and diameter remain unconfirmed.`;
   presets.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.ed138Albedo) === pct)));
 }
 const returnLink=lab.querySelector('.ed138-study-comparison a[href="#ed138Albedo"]');
 if(returnLink)returnLink.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   slider.focus({preventScroll:true});
   slider.scrollIntoView({block:'center',behavior:'instant'});
 });
 slider.addEventListener('input', render);
 presets.forEach(b => b.addEventListener('click', () => { slider.value = b.dataset.ed138Albedo; render(); }));
 render();
}
if (typeof document !== 'undefined') initialize();


// Reuse the shared quiz and optional counters; analytics is off by default.
initQuiz([
  {
    q: "What does the word “candidate” mean for the object 2026 ED138?",
    options: [
      { label: "It is already the IAU's officially confirmed sixth dwarf planet" },
      { label: "It is a possible dwarf planet requiring more evidence about its physical properties", correct: true },
      { label: "It has been confirmed to be a planet like Neptune" },
      { label: "It was found orbiting Earth" }
    ],
    right: "As described in the current evidence, 2026 ED138 is a dwarf-planet candidate, not a newly confirmed sixth dwarf planet.",
    wrong: "A candidate has evidence suggesting the classification may fit, but it does not mean the designation has been officially confirmed.",
  },
  {
    q: "If ED138 reflects less sunlight than assumed but has the same observed brightness, what happens to its inferred diameter?",
    options: [
      { label: "It must be smaller" },
      { label: "Its diameter would be unchanged" },
      { label: "Its estimated diameter must be larger", correct: true },
      { label: "Its distance from the Sun becomes exactly one au" }
    ],
    right: "For the same observed brightness and other fixed inputs, a darker surface requires a larger estimated reflective area. This is an inference, not a direct size measurement.",
    wrong: "Reflectivity (albedo) and estimated diameter are linked in the model: a darker surface must generally be larger to produce the same brightness.",
  }
]);
