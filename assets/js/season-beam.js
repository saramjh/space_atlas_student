// Idealized top-of-atmosphere direct-beam factor for an equal horizontal area.
// Relative to a surface facing the same incoming parallel beam.
// No atmosphere, clouds, diffuse light, absorption or temperature predictions.
export function normalizedNoonBeam(noonElevationDegrees){
 if(!Number.isFinite(noonElevationDegrees)||noonElevationDegrees<-90||noonElevationDegrees>90){
  throw new RangeError('Solar noon elevation must be finite in [-90, 90]');
 }
 return Math.max(0,Math.min(1,Math.sin(noonElevationDegrees*Math.PI/180)));
}
