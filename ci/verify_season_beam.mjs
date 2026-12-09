
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {normalizedNoonBeam} from '../assets/js/season-beam.js';
import {seasonSunlight} from '../assets/js/season-sunlight.js';
const approx=(v,x,tol=0.0006)=>assert.ok(Math.abs(v-x)<=tol,'Expected '+x+' but got '+v);
test('Beam projection physical bounds and invalid angles',()=>{
 assert.equal(normalizedNoonBeam(-15),0);
 assert.equal(normalizedNoonBeam(0),0);
 assert.equal(normalizedNoonBeam(90),1);
 assert.throws(()=>normalizedNoonBeam(Number.NaN),RangeError);
 assert.throws(()=>normalizedNoonBeam(100),RangeError);
});
test('June ±40 degree actual-tilt noon projection',()=>{
 const s=seasonSunlight(180,23.5);
 approx(s.northNoonElevation,73.5,.04);approx(s.southNoonElevation,26.5,.04);
 approx(normalizedNoonBeam(s.northNoonElevation),0.958819);
 approx(normalizedNoonBeam(s.southNoonElevation),0.446198);
});
test('December reverses hemispheric projection',()=>{
 const j=seasonSunlight(180,23.5),d=seasonSunlight(0,23.5);
 approx(normalizedNoonBeam(j.northNoonElevation),normalizedNoonBeam(d.southNoonElevation),1e-10);
 approx(normalizedNoonBeam(j.southNoonElevation),normalizedNoonBeam(d.northNoonElevation),1e-10);
});
test('Zero tilt gives symmetric factor all orbital positions',()=>{
 for(const angle of [0,90,180,270,360]){
  const s=seasonSunlight(angle,0);
  approx(s.northNoonElevation,50,1e-8);
  approx(s.southNoonElevation,50,1e-8);
  approx(normalizedNoonBeam(s.northNoonElevation),0.766044,0.00001);
  approx(normalizedNoonBeam(s.northNoonElevation),normalizedNoonBeam(s.southNoonElevation),1e-10);
 }
});
test('UI uses same per-area numeric factor in outputs and native meters',()=>{
 const js=readFileSync(new URL('../assets/js/seasons.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../pages/earth/seasons/content.html',import.meta.url),'utf8');
 for(const id of ['seasonNorthBeamMeter','seasonSouthBeamMeter','seasonNorthBeamValue','seasonSouthBeamValue']){
  assert.ok(html.includes('id="'+id+'"'));
  assert.ok(js.includes("'#"+id+"'"));
 }
 assert.ok(js.includes('normalizedNoonBeam(model.northNoonElevation)'));
 assert.ok(js.includes('normalizedNoonBeam(model.southNoonElevation)'));
 assert.match(html,/geometric ratios, not measured irradiance/i);
 assert.match(html,/Record the grid squares/i);
 assert.doesNotMatch(html,/googletagmanager|adsbygoogle|googlesyndication/);
});

test('Axial-tilt selection stays accessible through 0° and 23.5° toggles',()=>{
 const html=readFileSync(new URL('../pages/earth/seasons/content.html',import.meta.url),'utf8');
 const built=readFileSync(new URL('../public/earth/seasons/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../assets/js/seasons.js',import.meta.url),'utf8');
 for(const page of [html,built]){
  assert.match(page,/<div class="query-preset-row" role="group" aria-label="Compare Earth(?:'|&#39;)s axial tilt"/);
  assert.match(page,/<button type="button" id="tiltReal" class="active" aria-pressed="true">/);
  assert.match(page,/<button type="button" id="tiltZero" aria-pressed="false">/);
 }
 const marker='function updateAxisTilt(tiltDeg) {';
 const start=js.indexOf(marker),end=js.indexOf('\nfunction seasonForAngle(',start);
 assert.ok(start>=0&&end>start,'The original tilt handler must remain testable');
 const fakeButton=(selected)=>({
  attributes:{'aria-pressed':String(selected)},
  classList:{active:selected,toggle(name,value){assert.equal(name,'active');this.active=value}},
  setAttribute(name,value){this.attributes[name]=value},
 });
 const real=fakeButton(true),zero=fakeButton(false);
 let renderCalls=0;
 const context={
  currentTiltDeg:23.5,
  axisDirectionForTilt(){return{clone(){return{multiplyScalar(){return {}}}}}},
  axisLine:{geometry:{dispose(){} }},
  THREE:{BufferGeometry:class{setFromPoints(points){assert.equal(points.length,2);return this}dispose(){}}},
  tiltReal:real,tiltZero:zero,experimentReadout:{textContent:''},
  slider:{value:'180'},applyAngle(deg){assert.equal(deg,180);renderCalls++},
 };
 runInNewContext(js.slice(start,end),context);
 context.updateAxisTilt(0);
 assert.equal(real.attributes['aria-pressed'],'false');
 assert.equal(zero.attributes['aria-pressed'],'true');
 assert.equal(real.classList.active,false);
 assert.equal(zero.classList.active,true);
 assert.equal(context.experimentReadout.textContent.includes('0°'),true);
 context.updateAxisTilt(23.5);
 assert.equal(real.attributes['aria-pressed'],'true');
 assert.equal(zero.attributes['aria-pressed'],'false');
 assert.equal(real.classList.active,true);
 assert.equal(zero.classList.active,false);
 assert.equal(renderCalls,2);
});
