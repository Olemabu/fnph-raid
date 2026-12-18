// Gas giant and ring shaders shared by the Jupiter and Saturn panoramas.
// Jupiter reference: Juno JunoCam and Cassini flyby colour mosaics (cream zones, rust-brown belts,
// blue-grey festoons along the North Equatorial Belt, Great Red Spot in a pale "hollow" at 22S, white ovals,
// mottled blue-grey cyclone fields at the poles).
// Saturn reference: Cassini natural-colour mosaics (pale butterscotch bands of low contrast, darker blue-grey
// north pole with the hexagon, rings C/B/A with the Cassini division and Encke gap, the rings' shadow on the globe).
import * as THREE from 'three';
import { GLSL_NOISE, TONE_OUT } from './lib.js';

const VERT = /* glsl */`
varying vec3 vO; varying vec3 vN; varying vec3 vW;
void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w; }`;

const JUPITER = /* glsl */`
vec3 bandCol(float L, float w){         // L = latitude in degrees, w = turbulence 0..1
  vec3 zone = vec3(0.88, 0.80, 0.66), belt = vec3(0.56, 0.31, 0.16), beltD = vec3(0.30, 0.15, 0.08);
  vec3 ez = vec3(0.82, 0.70, 0.52);
  vec3 c = zone;
  c = mix(c, ez, 1.0 - smoothstep(5.0, 8.0, abs(L)));
  float neb = smoothstep(6.0, 8.0, L) * (1.0 - smoothstep(17.0, 20.0, L));
  float seb = smoothstep(6.0, 8.5, -L) * (1.0 - smoothstep(18.0, 21.0, -L));
  float ntb = smoothstep(23.0, 25.0, L) * (1.0 - smoothstep(30.0, 32.0, L));
  float stb = smoothstep(27.0, 29.0, -L) * (1.0 - smoothstep(33.0, 35.0, -L));
  float nntb = smoothstep(35.0, 37.0, L) * (1.0 - smoothstep(40.0, 42.0, L));
  float sstb = smoothstep(38.0, 40.0, -L) * (1.0 - smoothstep(43.0, 45.0, -L));
  c = mix(c, mix(belt, beltD, w), neb);
  c = mix(c, mix(belt*1.08, beltD, w*0.8), seb * (0.65 + 0.35*w));
  c = mix(c, mix(belt*1.15, beltD, w), (ntb + stb) * 0.85);
  c = mix(c, belt*1.25, (nntb + sstb) * 0.6);
  float polar = smoothstep(45.0, 62.0, abs(L));
  c = mix(c, mix(vec3(0.52, 0.52, 0.55), vec3(0.34, 0.33, 0.36), w), polar);
  return c;
}
vec3 surf(vec3 o, out float spec){
  float lat = asin(clamp(o.y, -1.0, 1.0)), lon = atan(o.z, o.x);
  float L = degrees(lat);
  // zonal shear: stretch noise along longitude, with turbulent domain warp
  vec3 q = vec3(o.x*3.0, o.y*26.0, o.z*3.0);
  float w1 = fbm(q + vec3(0.0, 0.0, 1.3));
  vec3 q2 = q + vec3(w1*2.2, w1*0.9, w1*2.2);
  float w2 = fbm(q2*1.6 + 4.0);
  float eddy = vnoise(vec3(o.x*14.0, o.y*60.0, o.z*14.0) + w1*4.0);
  float Lw = L + (w2 - 0.5) * 5.0 + sin(lon*11.0 + L*0.5) * 0.7 + (eddy - 0.5) * 2.0;
  vec3 c = bandCol(Lw, w2);
  // fine filamentary turbulence inside belts
  float fil = fbm(vec3(o.x*9.0, o.y*70.0, o.z*9.0) + w2*3.0);
  c *= 0.8 + 0.4 * fil;
  c = mix(c, c*vec3(1.08, 0.92, 0.8), smoothstep(0.55, 0.75, eddy) * 0.5);
  // blue-grey festoons hanging from the NEB southern edge into the equatorial zone
  float fest = smoothstep(0.62, 0.8, fbm(vec3(o.x*5.0, o.y*18.0, o.z*5.0) + 9.0)) * smoothstep(1.5, 4.0, L) * (1.0 - smoothstep(6.5, 8.5, L));
  c = mix(c, vec3(0.33, 0.36, 0.42), fest*0.9);
  // Great Red Spot at 22S inside its pale hollow
  float L0 = uGRS;
  float dl = atan(sin(lon - L0), cos(lon - L0));
  vec2 e = vec2(dl * cos(lat) / 0.17, (lat - radians(-22.0)) / 0.085);
  float r = length(e);
  float ang = atan(e.y, e.x) + (1.0 - clamp(r, 0.0, 1.0)) * 5.0;
  float swirl = fbm(vec3(cos(ang)*r*2.5, sin(ang)*r*2.5, 3.0));
  vec3 grs = mix(vec3(0.70, 0.30, 0.15), vec3(0.85, 0.48, 0.28), swirl);
  grs = mix(grs, vec3(0.62, 0.26, 0.14), 1.0 - smoothstep(0.0, 0.45, r));
  c = mix(c, vec3(0.92, 0.86, 0.76), (smoothstep(0.9, 1.15, r) - smoothstep(1.4, 1.9, r)) * 0.8);   // pale collar / hollow
  c = mix(c, grs, 1.0 - smoothstep(0.85, 1.05, r));
  // white ovals in the south temperate belt
  for (int i = 0; i < 3; i++) {
    float lo = -0.6 + float(i) * 1.1;
    float d2 = atan(sin(lon - lo), cos(lon - lo));
    vec2 eo = vec2(d2 * cos(lat) / 0.045, (lat - radians(-33.5)) / 0.028);
    c = mix(c, vec3(0.93, 0.92, 0.88), 1.0 - smoothstep(0.7, 1.0, length(eo)));
  }
  // polar cyclone mottling
  float pc = smoothstep(0.55, 0.75, vnoise(o*vec3(22.0, 22.0, 22.0)));
  c = mix(c, vec3(0.62, 0.64, 0.68), pc * smoothstep(55.0, 70.0, abs(L)) * 0.5);
  spec = 0.0;
  return c;
}`;

const SATURN = /* glsl */`
vec3 surf(vec3 o, out float spec){
  float lat = asin(clamp(o.y, -1.0, 1.0)), lon = atan(o.z, o.x);
  float L = degrees(lat);
  vec3 q = vec3(o.x*3.0, o.y*40.0, o.z*3.0);
  float w = fbm(q);
  float Lw = L + (w - 0.5) * 1.6;
  float b = sin(Lw * 0.55) * 0.5 + 0.5, b2 = sin(Lw * 1.7 + 1.0) * 0.5 + 0.5, b3 = sin(Lw * 4.3 + 2.0) * 0.5 + 0.5;
  vec3 c = mix(vec3(0.86, 0.75, 0.55), vec3(0.64, 0.48, 0.30), b * 0.6 + b2 * 0.28 + b3 * 0.12);
  c = mix(c, vec3(0.90, 0.82, 0.62), 1.0 - smoothstep(4.0, 14.0, abs(Lw)));          // bright equatorial zone
  c = mix(c, vec3(0.42, 0.47, 0.55), smoothstep(55.0, 75.0, L));                  // blue-grey north polar cap
  c = mix(c, vec3(0.70, 0.62, 0.50), smoothstep(55.0, 75.0, -L) * 0.5);
  // the hexagon jet stream at 78N
  float hexA = lon; float hx = cos(3.14159/6.0) / cos(mod(hexA, 3.14159/3.0) - 3.14159/6.0);
  float hexLat = 90.0 - 12.0 * hx;
  c = mix(c, vec3(0.32, 0.36, 0.44), (1.0 - smoothstep(0.3, 1.1, abs(L - hexLat))) * smoothstep(70.0, 74.0, L));
  c *= 0.93 + 0.12 * fbm(vec3(o.x*8.0, o.y*90.0, o.z*8.0));
  spec = 0.0;
  return c;
}`;

const FRAG = (body, ringShadow) => /* glsl */`
uniform vec3 uSun; uniform float uRin, uRout, uGain, uGRS;
varying vec3 vO; varying vec3 vN; varying vec3 vW;
${GLSL_NOISE}
${body}
float ringDensity(float r){
  float d = 0.0;
  d += 0.18 * (smoothstep(1.24, 1.26, r) - smoothstep(1.51, 1.53, r));                          // C ring
  d += 0.95 * (smoothstep(1.52, 1.56, r) - smoothstep(1.93, 1.95, r)) * (0.75 + 0.25*sin(r*180.0)); // B ring
  d += 0.06 * (smoothstep(1.95, 1.96, r) - smoothstep(2.02, 2.03, r));                          // Cassini division
  d += 0.62 * (smoothstep(2.02, 2.03, r) - smoothstep(2.26, 2.27, r));                          // A ring
  d -= 0.6 * (smoothstep(2.208, 2.212, r) - smoothstep(2.218, 2.222, r));                       // Encke gap
  return clamp(d, 0.0, 1.0);
}
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun);
  float spec; vec3 c = surf(normalize(vO), spec);
  float nl = dot(N, L);
  float lit = smoothstep(-0.08, 0.35, nl) * (0.35 + 0.65 * max(nl, 0.0));
  float mu = max(dot(N, V), 0.0);
  c *= lit * (0.55 + 0.45 * pow(mu, 0.45));            // limb darkening
  ${ringShadow ? `
  vec3 o = normalize(vO);
  { float t = -o.y / L.y;
    if (t > 0.0) { vec3 h = o + L * t; float r = length(h.xz); c *= 1.0 - 0.85 * ringDensity(r); } }` : ''}
  // thin bright haze on the lit limb
  c += vec3(0.25, 0.22, 0.2) * pow(1.0 - mu, 6.0) * max(nl + 0.2, 0.0) * 0.6;
  gl_FragColor = vec4(c * uGain, 1.0);
  ${TONE_OUT}
}`;

export function giant(type, radius, sun, segs = 128) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone() }, uRin: { value: 1.24 }, uRout: { value: 2.27 }, uGain: { value: 1.5 }, uGRS: { value: 0.55 } },
    vertexShader: VERT, fragmentShader: FRAG(type === 'jupiter' ? JUPITER : SATURN, type === 'saturn'), toneMapped: true,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(radius, segs, segs / 2), m);
  return s;
}

// Saturn's rings in planet radii (planet radius = 1 before scaling). Shadow of the globe, forward-scatter brightening.
export function rings(radius, sun, segs = 512) {
  const g = new THREE.RingGeometry(1.22 * radius, 2.3 * radius, segs, 8); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone() }, uR: { value: radius } },
    vertexShader: `varying vec3 vL; varying vec3 vW; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform float uR; varying vec3 vL; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        float r = length(vL.xz) / uR;
        float d = 0.0;
        d += 0.16 * (smoothstep(1.24, 1.26, r) - smoothstep(1.51, 1.53, r)) * (0.7 + 0.3*sin(r*400.0));
        d += 0.985 * (smoothstep(1.52, 1.56, r) - smoothstep(1.93, 1.95, r));
        d += 0.05 * (smoothstep(1.95, 1.96, r) - smoothstep(2.02, 2.03, r));
        d += 0.66 * (smoothstep(2.02, 2.03, r) - smoothstep(2.265, 2.27, r));
        d -= 0.62 * (smoothstep(2.207, 2.211, r) - smoothstep(2.219, 2.223, r));
        d -= 0.3 * (smoothstep(2.255, 2.257, r) - smoothstep(2.259, 2.261, r));   // Keeler gap
        // ringlets: many frequencies of fine radial structure
        float fine = 0.55*sin(r*610.0 + sin(r*77.0)*2.0) + 0.3*sin(r*1430.0) + 0.25*(vnoise(vec3(r*900.0, 0.0, 0.0))*2.0-1.0);
        d *= clamp(0.82 + 0.2*fine, 0.0, 1.3);
        d = max(d, 0.985 * (smoothstep(1.6, 1.62, r) - smoothstep(1.88, 1.9, r)));   // B ring core is near opaque
        d = clamp(d, 0.0, 1.0);
        vec3 col = mix(vec3(0.58, 0.50, 0.42), vec3(0.80, 0.70, 0.56), smoothstep(1.55, 1.9, r));
        col = mix(col, vec3(0.55, 0.52, 0.50), 1.0 - smoothstep(1.4, 1.55, r));   // greyer C ring
        col = mix(col, vec3(0.74, 0.70, 0.64), smoothstep(2.02, 2.1, r));
        col *= 0.9 + 0.2 * vnoise(vec3(r*300.0, 1.0, 2.0));
        // globe shadow on the rings
        vec3 P = vL / uR, Ls = normalize(uSun);
        float b = dot(P, Ls), cc = dot(P,P) - 1.0, disc = b*b - cc;
        float shadow = (disc > 0.0 && -b - sqrt(disc) > 0.0) ? 0.04 : 1.0;
        vec3 V = normalize(cameraPosition - vW);
        float sunSide = sign(Ls.y) * sign(V.y);                           // lit face vs unlit face
        float lit = sunSide > 0.0 ? (0.55 + 0.6 * abs(Ls.y)) : (0.12 + 0.6 * (1.0 - d)) ;
        vec3 c = col * lit * shadow * 1.7;
        gl_FragColor = vec4(c, d);
        ${TONE_OUT}
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: true,
  });
  return new THREE.Mesh(g, m);
}
