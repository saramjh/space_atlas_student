
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
