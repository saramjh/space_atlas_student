import { PLANETS } from './planet-data.js';
import { initQuiz } from './quiz-widget.js';

const input = document.querySelector('#weightInput');
const unitSel = document.querySelector('#weightUnit');
const grid = document.querySelector('#weightGrid');

function render() {
  const w = Number(input.value) || 0;
  const unit = unitSel.value;
  grid.innerHTML = PLANETS.map((p) => {
    const val = (w * p.gravity).toFixed(1);
    const isEarth = p.name === 'Earth';
    return `<div class="weight-cell${isEarth ? ' you' : ''}"><div class="planet">${p.name}</div><div class="val">${val} ${unit}</div><div class="sub">${p.gravity.toFixed(2)}× Earth gravity</div></div>`;
  }).join('');
}

input.addEventListener('input', render);
unitSel.addEventListener('change', render);
render();

// Concept model: a *nonrotating spherical* g = GM/R² comparison, not the
// effective equatorial gravities used by the reference-body weight calculator.
const mechanism = document.querySelector('#gravityMechanism');
if (mechanism) {
  const massInput = mechanism.querySelector('#gravityMass');
  const radiusInput = mechanism.querySelector('#gravityRadius');
  const scenarios = {
    earth: [1, 1],
    mass: [4, 1],
    radius: [1, 2],
    jupiter: [317.8, 11.21], // NASA fact sheet Earth-relative mass & equatorial radius
  };
  const choices = [...mechanism.querySelectorAll('[data-gravity-scenario]')];
  const get = (selector) => mechanism.querySelector(selector);
  const immersiveActivate=get('#gravity3DActivate');
  const immersiveStage=get('#gravity3DStage');
  const immersiveCanvas=get('#gravity3DCanvas');
  const immersiveControls=get('#gravity3DControls');
  const immersiveStatus=get('#gravity3DStatus');
  const probePlay=get('#gravityProbePlay');
  let immersiveEngine=null,immersiveLoading=false;
  function onProbeStatus(message,state){
    immersiveStatus.textContent=message;
    probePlay.textContent=state.playing?'Pause probe':state.complete?'Release probe again':state.started?'Continue probe':'Release both probes';
    probePlay.setAttribute('aria-pressed',String(state.playing));
    immersiveStatus.setAttribute('aria-live',state.playing?'off':'polite');
  }
  if(immersiveActivate){
    immersiveActivate.disabled=false;
    immersiveActivate.addEventListener('click',async()=>{
      if(immersiveLoading)return;
      if(immersiveEngine){
        const activate=immersiveStage.hidden;
        immersiveStage.hidden=!activate;immersiveControls.hidden=!activate;
        immersiveActivate.textContent=activate?'Return to the 2D reference':'Enter the 3D test bench';
        immersiveActivate.setAttribute('aria-pressed',String(activate));
        if(activate){immersiveEngine.resize();immersiveEngine.setParameters(Number(massInput.value),Number(radiusInput.value));}
        else {immersiveEngine.stop();probePlay.setAttribute('aria-pressed','false');}
        return;
      }
      immersiveLoading=true;immersiveActivate.disabled=true;immersiveActivate.textContent='Loading 3D physics…';
      try{
        const {createGravityImmersive}=await import('./gravity-immersive.js');
        immersiveStage.hidden=false;
        immersiveEngine=await createGravityImmersive(immersiveCanvas,immersiveStage,onProbeStatus);
        immersiveEngine.setParameters(Number(massInput.value),Number(radiusInput.value));
        immersiveControls.hidden=false;immersiveActivate.setAttribute('aria-pressed','true');
        immersiveActivate.textContent='Return to the 2D reference';
        probePlay.disabled=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }catch(error){
        immersiveStage.hidden=true;immersiveControls.hidden=true;
        immersiveActivate.setAttribute('aria-pressed','false');
        immersiveActivate.textContent='Retry the 3D test bench';
        immersiveStatus.textContent='3D is unavailable. The 2D force/radius model still works.';
        console.warn('Gravity WebGL unavailable; preserving accessible mathematical diagram',error);
      }finally{immersiveLoading=false;immersiveActivate.disabled=false;}
    });
    probePlay.addEventListener('click',()=>{
      if(!immersiveEngine)return;
      if(immersiveEngine.isPlaying()){
        immersiveEngine.stop();probePlay.textContent='Continue probe';
        probePlay.setAttribute('aria-pressed','false');immersiveStatus.setAttribute('aria-live','polite');
      }else if(immersiveEngine.start()){
        probePlay.textContent='Pause probe';probePlay.setAttribute('aria-pressed','true');
        immersiveStatus.setAttribute('aria-live','off');
      }
    });
    get('#gravityProbeReset').addEventListener('click',()=>{
      immersiveEngine?.resetProbe();probePlay.textContent='Release both probes';
      probePlay.setAttribute('aria-pressed','false');immersiveStatus.setAttribute('aria-live','polite');
    });
    get('#gravity3DZoomIn').addEventListener('click',()=>immersiveEngine?.zoomBy(.77));
    get('#gravity3DZoomOut').addEventListener('click',()=>immersiveEngine?.zoomBy(1.3));
    get('#gravity3DRotate').addEventListener('click',()=>immersiveEngine?.rotateBy(.32));
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){immersiveEngine?.stop();probePlay.setAttribute('aria-pressed','false');immersiveStatus.setAttribute('aria-live','polite');}
    });
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',event=>{
      probePlay.disabled=event.matches;
      if(event.matches){immersiveEngine?.stop();probePlay.setAttribute('aria-pressed','false');}
    });
  }

  function modelGravity(mass, radius) {
    return mass / (radius * radius);
  }
  function renderMechanism(active = '') {
    const mass = Number(massInput.value);
    const radius = Number(radiusInput.value);
    const quotient = modelGravity(mass, radius);
    const radiusSquared = radius * radius;
    get('#gravityMassValue').textContent = `${mass.toFixed(1)}× Earth`;
    get('#gravityRadiusValue').textContent = `${radius.toFixed(2)}× Earth`;
    get('#gravityNumerator').textContent = mass.toFixed(1);
    get('#gravityDenominator').textContent = radiusSquared.toFixed(2);
    const formatted = quotient < 0.1 ? quotient.toFixed(3) : quotient.toFixed(2);
    get('#gravityModelResult').textContent = `${formatted}× Earth`;
    if(immersiveEngine){immersiveEngine.setParameters(mass,radius);probePlay.textContent='Release both probes';probePlay.setAttribute('aria-pressed','false');immersiveStatus.setAttribute('aria-live','polite');}
    const radiusPx = 7.5 * radius; // exact center-to-surface line, Earth-relative SVG units
    const x = 92 + radiusPx;
    get('#gravityBody').setAttribute('r', radiusPx.toFixed(2));
    get('#gravityRadiusLine').setAttribute('x2', x.toFixed(2));
    get('#gravityRadiusDiagramLabel').setAttribute('x', (x + 10).toFixed(2));
    get('#gravityTestPoint').setAttribute('cx', x.toFixed(2));
    get('#gravityArrowLine').setAttribute('x1', (x + 50).toFixed(2));
    get('#gravityArrowLine').setAttribute('x2', (x + 25).toFixed(2));
    get('#gravityRadiusDiagramLabel').textContent = `Radius: ${radius.toFixed(2)}× Earth`;
    get('#gravityCauseDiagram').setAttribute('aria-label',
      `Schematic: gold radius line connects center and surface at ${radius.toFixed(2)} Earth radii; model gravity ${formatted} times Earth's; inward-pointing arrow indicates direction, not force magnitude`);

    const explanations = {
      earth: "Earth baseline: mass and radius are both 1, so 1 ÷ 1² = 1× Earth's gravity.",
      mass: "With radius fixed, four times the mass creates four times the modeled surface gravity.",
      radius: "With mass fixed, twice the radius makes the distance squared four times larger, so gravity becomes one-quarter.",
      jupiter: "Jupiter-like mass and radius give ~2.53× in this non-rotating spherical model; NASA's effective equatorial reference value is ~2.36×, in part because of rotation.",
    };
    get('#gravityModelExplanation').textContent = explanations[active] ||
      `At ${mass.toFixed(1)}× Earth's mass and ${radius.toFixed(2)}× its radius, gravity is ${mass.toFixed(1)} ÷ ${radiusSquared.toFixed(2)} = ${formatted}× Earth in this model. Hold either slider fixed to isolate its effect.`;
    choices.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.gravityScenario === active));
    });
  }
  for (const choice of choices) {
    choice.addEventListener('click', () => {
      const [mass, radius] = scenarios[choice.dataset.gravityScenario];
      massInput.value = String(mass);
      radiusInput.value = String(radius);
      renderMechanism(choice.dataset.gravityScenario);
    });
  }
  massInput.addEventListener('input', () => renderMechanism());
  radiusInput.addEventListener('input', () => renderMechanism());
  renderMechanism('earth');
  for (const control of [...choices, massInput, radiusInput]) control.disabled = false;
  get('#gravityModelInitNote').hidden = true;
}

initQuiz([
  {
    q: 'You weigh the same everywhere in the universe. True or false?',
    options: [
      { label: 'True — weight never changes' },
      { label: 'False — weight depends on local gravity, mass stays the same', correct: true },
    ],
    right: "Mass (how much matter you're made of) doesn't change. Weight is a force that depends on local gravity — so the same person weighs different amounts on different planets.",
    wrong: "Gravitational force depends on local gravity while mass stays constant. Astronauts appear weightless because they and their spacecraft are in free fall, not because gravity disappears.",
  },
  {
    q: 'Jupiter has about 318× Earth\'s mass. Is its surface gravity 318× Earth\'s?',
    options: [
      { label: 'Yes, mass and gravity scale together exactly' },
      { label: 'No — it\'s about 2.5×, because Jupiter is also much bigger, spreading that mass out', correct: true },
    ],
    right: "Surface gravity depends on mass AND how spread out (how large) the planet is. Jupiter has much more mass but also a larger radius, whose square enters the denominator, so its idealized non-rotating gravity is about 2.53× Earth's, while NASA's effective equatorial acceleration is about 2.36×.",
    wrong: "Gravity depends on both mass and size. Jupiter's radius is so much bigger than Earth's that its non-rotating g = GM/R² model works out to about 2.53× Earth's; effective equatorial gravity including rotation is closer to 2.36×, not hundreds of times more.",
  },
], {});

// Aggregate-only click attribution for the original adult educator resource links.
const gravityTeacherSection = document.querySelector('.adult-educator-sample-section');
if (gravityTeacherSection) {
  const allowedEducatorDestinations = new Map([
    ['/assets/teaching-resources/gravity-orbits-launch-sample.pdf', 'educator_sample_open'],
    ['/teaching-resources/gravity-orbits/', 'educator_kit_cta_click'],
  ]);
  gravityTeacherSection.querySelectorAll('a[href]').forEach((link) => {
    let target;
    try {
      target = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (target.origin !== 'https://shop.spaceatlasedu.org') return;
    const eventName = allowedEducatorDestinations.get(target.pathname);
    if (!eventName) return;
    link.addEventListener('click', () => {
      if (typeof window.gtag !== 'function') return;
      window.gtag('event', eventName, {
        event_category: 'growth_experiment',
        experiment: 'space_atlas_teacher_test',
        page_key: 'solar_system_gravity_comparison',
        placement: 'gravity_teacher_section',
        resource_key: 'gravity-orbits',
      });
    });
  });
}
