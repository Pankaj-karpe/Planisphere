export const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aBright;
varying vec3 vColor;
varying float vBright;
uniform float uScale;
void main() {
  vColor = aColor;
  vBright = aBright;
  gl_PointSize = aSize * uScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vBright;
uniform float uOpacity;
uniform float uNight;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float a = pow(core, 1.6) * vBright * uOpacity;
  float lum = dot(vColor, vec3(0.3, 0.59, 0.11));
  vec3 c = mix(vColor, vec3(lum, lum * 0.16, lum * 0.1) * 1.15, uNight);
  gl_FragColor = vec4(c * (0.6 + 0.8 * core), a);
}`;