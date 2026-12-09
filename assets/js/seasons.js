import {noonShadowMeters} from './season-shadow-math.js';
// Seasons page (/earth/seasons/). Earth orbits the Sun with a rotation
// axis whose direction is FIXED in space (not relative to the Sun) — the
// core fact that explains seasons without invoking distance.
import * as THREE from 'three';
import { createSceneBase, orbitRing } from './three-base.js';
import {seasonSunlight} from './season-sunlight.js';
import {normalizedNoonBeam} from './season-beam.js';
import { getPlanetTexture } from './textures.js';
import { initTeacherDistribution } from './teacher-distribution.js';
import { initQuiz } from './quiz-widget.js';

const ORBIT_RADIUS = 10;
// Real tilt is 23.5°; kept close to real here (unlike the eclipse page's
// exaggerated tilt) since the effect is visible at this scale already.
let currentTiltDeg = 23.5;

const { scene, camera, controls, renderer, canvas } = createSceneBase({
  canvasSelector: '#seasonCanvas',
  shellSelector: '#seasonShell',
  // Pulled back from the original (4,9,18): that framing clipped Earth out
  // of the vertical frustum at some orbital angles regardless of container
  // width (see moon-phases.js for the same fix/explanation).
  cameraPos: new THREE.Vector3(6, 14, 29),
  minDistance: 14,
  maxDistance: 30,
  background: 0x0b1016,
  enableKeyboard: false,
});
canvas.setAttribute('aria-hidden', 'true');
controls.enableRotate = false;
controls.enableZoom = false;
controls.enablePan = false;

scene.add(new THREE.AmbientLight(0xaab4c2, 0.6));
const sunLight = new THREE.PointLight(0xfff3d6, 6, 0, 0);
scene.add(sunLight);

const sun = new THREE.Mesh(new THREE.SphereGeometry(1.8, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf5c15c }));
scene.add(sun);

scene.add(orbitRing(ORBIT_RADIUS, 0x44515f, 0.45));

const earth = new THREE.Mesh(
  new THREE.SphereGeometry(1.5, 40, 28),
  new THREE.MeshStandardMaterial({ map: getPlanetTexture('Earth'), roughness: 0.85, metalness: 0 })
);
scene.add(earth);

// Axis direction is fixed in world space: tilted toward +X, constant for
// every orbital position — this is the whole point being demonstrated.
function axisDirectionForTilt(tiltDeg) {
  const tiltRad = (tiltDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(tiltRad), Math.cos(tiltRad), 0).normalize();
}

const axisDir = axisDirectionForTilt(currentTiltDeg);
const axisGeo = new THREE.BufferGeometry().setFromPoints([
  axisDir.clone().multiplyScalar(-2.6), axisDir.clone().multiplyScalar(2.6),
]);
const axisLine = new THREE.Line(axisGeo, new THREE.LineBasicMaterial({ color: 0xe9a33c }));
earth.add(axisLine);

const slider = document.querySelector('#seasonAngle');
const readout = document.querySelector('#seasonVal');
const tiltReal = document.querySelector('#tiltReal');
const tiltZero = document.querySelector('#tiltZero');
const experimentReadout = document.querySelector('#seasonExperiment');
let groundHemisphere='north';
let currentSunlight=null;
const groundButtons=[...document.querySelectorAll('[data-season-hemisphere]')];
const mobileGroundView=matchMedia('(max-width:620px)');
mobileGroundView.addEventListener?.('change',renderGroundShadow);
function renderGroundShadow(){
 if(!currentSunlight)return;
 const elevation=groundHemisphere==='north'?currentSunlight.northNoonElevation:currentSunlight.southNoonElevation;
 const length=noonShadowMeters(elevation);
 const px=78;
 const shadowPx=Math.min(225,length*px);
 const groundX=380,groundY=178,tipY=100;
 const el=id=>document.querySelector('#'+id);
 // Visual rays and their projected end use the same right-triangle geometry.
 el('seasonGroundSun').setAttribute('cx',(groundX-85*Math.cos(elevation*Math.PI/180)).toFixed(2));
 el('seasonGroundSun').setAttribute('cy',(tipY-85*Math.sin(elevation*Math.PI/180)).toFixed(2));
 el('seasonGroundRay').setAttribute('x1',groundX);
 el('seasonGroundRay').setAttribute('y1',tipY);
 el('seasonGroundRay').setAttribute('x2',(groundX+shadowPx).toFixed(2));
 el('seasonGroundRay').setAttribute('y2',groundY);
 el('seasonGroundShadow').setAttribute('x2',(groundX+shadowPx).toFixed(2));
 el('seasonGroundNoonLabel').textContent=`Sun at noon: ${elevation.toFixed(1)}°`;
 el('seasonGroundShadowLabel').textContent=`${length.toFixed(2)} m`;
 el('seasonGroundShadowLabel').setAttribute('x',(Math.min(mobileGroundView.matches?505:570,groundX+shadowPx+5)).toFixed(1));
 el('seasonGroundReadout').textContent=`40° ${groundHemisphere==='north'?'N':'S'}: noon Sun ${elevation.toFixed(1)}°, 1-m pole casts an ideal ${length.toFixed(2)}-m shadow. ${currentSunlight.northHours.toFixed(1)} h N / ${currentSunlight.southHours.toFixed(1)} h S daylight in the model.`;
 el('seasonGroundLab').dataset.hemisphere=groundHemisphere;
}
groundButtons.forEach(button=>button.addEventListener('click',()=>{groundHemisphere=button.dataset.seasonHemisphere;groundButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));renderGroundShadow();}));


function updateAxisTilt(tiltDeg) {
  currentTiltDeg = tiltDeg;
  const dir = axisDirectionForTilt(tiltDeg);
  const points = [
    dir.clone().multiplyScalar(-2.6),
    dir.clone().multiplyScalar(2.6),
  ];
  axisLine.geometry.dispose();
  axisLine.geometry = new THREE.BufferGeometry().setFromPoints(points);
  tiltReal?.classList.toggle('active', tiltDeg === 23.5);
  tiltZero?.classList.toggle('active', tiltDeg === 0);
  tiltReal?.setAttribute('aria-pressed', String(tiltDeg === 23.5));
  tiltZero?.setAttribute('aria-pressed', String(tiltDeg === 0));
  if (experimentReadout) {
    experimentReadout.textContent = tiltDeg === 0
      ? '0° tilt: this model has no strong seasonal contrast as Earth moves around the Sun.'
      : '23.5° tilt: seasonal contrast changes as Earth orbits the Sun.';
  }
  applyAngle(Number(slider.value));
}

function seasonForAngle(deg) {
  const a = ((deg % 360) + 360) % 360;
  if (a >= 135 && a < 225) return 'Summer';
  if (a >= 225 && a < 315) return 'Fall';
  if (a >= 315 || a < 45) return 'Winter';
  return 'Spring';
}

function applyAngle(deg) {
  const theta = (deg * Math.PI) / 180;
  earth.position.set(Math.cos(theta) * ORBIT_RADIUS, 0, Math.sin(theta) * ORBIT_RADIUS);
  readout.textContent = currentTiltDeg === 0 ? 'No strong seasons' : seasonForAngle(deg);
  const model=seasonSunlight(deg,currentTiltDeg);
  currentSunlight=model;renderGroundShadow();
  // Calculated direct-beam projection per equal area, not observed irradiance.
  const northBeam = normalizedNoonBeam(model.northNoonElevation);
  const southBeam = normalizedNoonBeam(model.southNoonElevation);
  for (const [meterId, outputId, value] of [
    ['#seasonNorthBeamMeter', '#seasonNorthBeamValue', northBeam],
    ['#seasonSouthBeamMeter', '#seasonSouthBeamValue', southBeam],
  ]) {
    const meter = document.querySelector(meterId);
    const output = document.querySelector(outputId);
    if (meter) meter.value = value;
    if (output) output.textContent = value.toFixed(3) + ' of beam-normal reference';
  }
  const northBar=document.querySelector('#seasonNorthDay');
  const southBar=document.querySelector('#seasonSouthDay');
  if(northBar&&southBar){
    northBar.style.width=(model.northHours/24*100).toFixed(1)+'%';
    southBar.style.width=(model.southHours/24*100).toFixed(1)+'%';
    document.querySelector('#seasonNorthNoon').textContent=
      'Noon Sun '+model.northNoonElevation.toFixed(1)+'° · daylight '+model.northHours.toFixed(1)+' h';
    document.querySelector('#seasonSouthNoon').textContent=
      'Noon Sun '+model.southNoonElevation.toFixed(1)+'° · daylight '+model.southHours.toFixed(1)+' h';
    document.querySelector('#seasonSunlightReadout').textContent=
      'Sun declination '+(model.declination>=0?'+':'')+model.declination.toFixed(1)+'° · '+
      (currentTiltDeg===0?'With zero tilt, both midlatitudes have approximately 12-hour days year-round.':
        'At this position, opposite hemispheres have different daylight lengths.')+
      ' The circular orbit and sky model do not predict temperature.';
  }
  renderer.render(scene,camera);
}

slider.addEventListener('input', () => {
  document.querySelectorAll('[data-season-angle]').forEach((button) => button.classList.remove('active'));
  applyAngle(Number(slider.value));
});
document.querySelectorAll('[data-season-angle]').forEach((button) => {
  button.addEventListener('click', () => {
    const angle = Number(button.dataset.seasonAngle);
    slider.value = String(angle);
    document.querySelectorAll('[data-season-angle]').forEach((b) => b.classList.remove('active'));
    button.classList.add('active');
    applyAngle(angle);
  });
});
tiltReal?.addEventListener('click', () => updateAxisTilt(23.5));
tiltZero?.addEventListener('click', () => updateAxisTilt(0));
applyAngle(Number(slider.value));

// A learner changes discrete states using range/presets: no idle WebGL loop.
new ResizeObserver(()=>requestAnimationFrame(()=>renderer.render(scene,camera)))
  .observe(document.querySelector('#seasonShell'));
initQuiz([
  {
    q: 'What primarily causes opposite seasons in Earth\'s northern and southern hemispheres?',
    options: [
      { label: 'Earth is closer to the Sun during northern summer' },
      { label: 'Earth\'s tilted axis changes sunlight angle and daylight length', correct: true },
      { label: 'Earth spins faster in the summer' },
      { label: 'The Sun itself gets hotter in summer' },
    ],
    right: 'Earth\'s axial tilt of about 23.5° changes the angle of sunlight and hours of daylight. The hemispheres experience opposite seasons at the same time.',
    wrong: 'The main cause is Earth\'s axial tilt, not changing Sun–Earth distance or a seasonal change in the Sun. Compare the 23.5° and 0° controls in the model.',
  },
  {
    q: 'In this circular-orbit model, what happens to seasonal daylight at midlatitudes if Earth has zero axial tilt?',
    options: [
      { label: 'Summer days would become even longer' },
      { label: 'Every latitude would have six months of darkness' },
      { label: 'Daylight length would stay close to 12 hours across the year', correct: true },
      { label: 'Only the Southern Hemisphere would lose seasons' },
    ],
    right: 'Without tilt, the Sun\'s declination stays near 0°. In the idealized model both midlatitude hemispheres have close to 12 hours of daylight year-round. This model does not predict actual weather.',
    wrong: 'Zero tilt removes the main seasonal change in the Sun\'s noon elevation and daylight length. Use the 0° axis control to check both hemispheres.',
  },
]);
initTeacherDistribution('seasons');
