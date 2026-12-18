// Sand sea, mid-afternoon. Reference: linear and crescentic dune fields of the great sand seas (long sharp-crested
// dunes with gentle sunlit windward slopes and steep shadowed slip faces, flat gravel corridors between them, white
// clay-and-salt pans with dead trees, wind ripples everywhere, grainflow streaks down the slip faces, sand blowing off
// the crests, heat shimmer on the far flats, a rock massif fading in the haze).
// Original props: a wrecked 1940s-style single-engine survey plane half buried in the corridor, its fabric torn off
// the rear fuselage and the broken wing; fuel cans and a drum spilled beside it; a camel caravan climbing the dune.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, smooth, mixc, hex, rand, makeWarpedTerrain, addDetail, skyDome, glowSprite, motes, mergeGroup, GLSL_NOISE } from './lib.js';
import { canvasTex, instances } from './veg.js';

export const meta = { name: 'Sand Sea', id: 'dunes', chapter: 'Deserts' };

// frame: the player looks along a dune corridor. F = forward along the corridor, RT = to the right.
const F = new THREE.Vector2(-0.34, -0.94).normalize(), RT = new THREE.Vector2(-F.y, F.x);                      // RT = (0.94, -0.34)
const WD = new THREE.Vector2(-RT.x, -RT.y);                                  // wind blows right to left (downwind = -RT)
const SUN = new THREE.Vector3(0.665, 0.342, -0.663).normalize();             // 65 deg right of forward, 20 deg up
const FOG = new THREE.Color().setRGB(0.86, 0.72, 0.56);
const L = 330, A = 34, C = 0.75;                                             // big dunes: spacing, height, stoss fraction
const at = (s, r) => [F.x * s + RT.x * r, F.y * s + RT.y * r];               // corridor coords -> world xz
const loc = (x, z) => [x * F.x + z * F.y, x * RT.x + z * RT.y];              // world xz -> [s, r]

const warp = (x, z) => { const v = x * RT.y * -1 + z * RT.x; return 0.32 * (fbm(v / 520 + 3, (x * WD.x + z * WD.y) / 1100, 1, 3) - 0.5) * 2; };
const OFF = 0.955 - warp(0, 0);                                              // the player stands 15 m left of the right dune's foot

function prof(f) {                                                           // dune cross-section, 0..1
  if (f < C) { const t = f / C; return 0.35 * t + 0.65 * (1 - (1 - t) * (1 - t)); }
  const t = (f - C) / (1 - C); return Math.pow(1 - t, 1.1);
}
const softPos = (q, k) => (Math.sqrt(q * q + k * k) + q) / 2;

// props that shape the ground, laid out in corridor coordinates
const PLANE = { s: 19, r: -5.5 }, PANS = [[56, -1, 19], [97, 4, 14], [36, 13, 7]];
const HUMMOCKS = (() => { const R = rand(404), out = [];
  for (let i = 0; i < 140; i++) { const s = 4 + Math.pow(R(), 0.9) * 90, r = -22 + R() * 34; if (Math.hypot(s - PLANE.s, r - PLANE.r) < 9) continue;
    if (PANS.some(p => Math.hypot(s - p[0], r - p[1]) < p[2] + 2)) continue; if (Math.abs(r - trailR(s)) < 2.2) continue;
    out.push({ s, r, rad: 0.7 + R() * 1.6, h: 0.25 + R() * 0.55 }); }
  return out; })();
function trailR(s) { return -1.5 - 0.42 * s + 2.5 * Math.sin(s / 11); }    // camel trail across the corridor toward the left dune

function dune(x, z) {
  const u = x * WD.x + z * WD.y, v = x * -WD.y + z * WD.x;
  const p = u / L + warp(x, z) + OFF, f = p - Math.floor(p), ridge = Math.floor(p);
  const amp = 0.62 + 0.5 * fbm(v / 700 + ridge * 3.7, ridge * 1.3, 2, 3);
  const q = prof(f);
  let h = A * amp * softPos(q - 0.3, 0.05) / 0.7;
  // smaller crescent dunes riding on the windward slopes
  const u2 = x * (WD.x * 0.97 - WD.y * 0.26) + z * (WD.y * 0.97 + WD.x * 0.26), p2 = u2 / 52 + 0.35 * fbm(v / 90, u / 90, 6, 2), f2 = p2 - Math.floor(p2);
  const ride = f < C ? smooth(0.38, 0.6, q) * (1 - smooth(0.85, 0.97, q)) : 0;
  h += 3.4 * ride * prof(f2) * (0.6 + 0.6 * fbm(x / 40, z / 40, 7, 2));
  // star-dune arms crossing at an angle, far from the player only
  const d = Math.hypot(x, z), u3 = x * 0.5 + z * 0.866, f3 = u3 / 210 + 0.4 * fbm(x / 300, z / 300, 8, 2);
  h += 14 * smooth(0.55, 0.68, fbm(x / 500 + 9, z / 500, 9, 3)) * smooth(260, 420, d) * prof(f3 - Math.floor(f3));
  return { h, f, q };
}
function floorH(x, z) {
  const [s, r] = loc(x, z);
  let h = (fbm(x / 70, z / 70, 3, 4) - 0.5) * 0.9 + (fbm(x / 9, z / 9, 4, 3) - 0.5) * 0.12;
  for (const p of PANS) h -= 0.25 * smooth(p[2] + 3, p[2] - 2, Math.hypot(s - p[0], r - p[1]));
  for (const k of HUMMOCKS) { const dd = Math.hypot(s - k.s, r - k.r) / k.rad; if (dd < 2.2) h += k.h * Math.exp(-dd * dd * 1.2); }
  // sand banked against the wreck's windward side, scoured hollow on its lee
  const ds = s - PLANE.s, dr = r - PLANE.r;
  h += 0.6 * Math.exp(-(ds * ds / 30 + (dr - 2.5) * (dr - 2.5) / 9)) - 0.35 * Math.exp(-(ds * ds / 20 + (dr + 4) * (dr + 4) / 6));
  return h;
}
function mesa(x, z) {                                                         // rock massif in the haze at the end of the corridor
  const [s, r] = loc(x, z), ds = s - 1650, dr = r + 260, d = Math.hypot(ds, dr * 0.6), a = Math.atan2(dr, ds);
  const r0 = 330 * (0.8 + 0.4 * fbm(Math.cos(a) * 2, Math.sin(a) * 2, 5, 3));
  const body = smooth(r0 + 90, r0 - 40, d);
  return body * (150 + 90 * ridged(x / 160, z / 160, 3, 4)) * (1 - 0.35 * smooth(0.3, 0.7, d / r0) * ridged(x / 60, z / 60, 4, 3));
}
function height(x, z) { return Math.max(floorH(x, z), dune(x, z).h - 0.2) + mesa(x, z); }

const SAND = hex(0xd9975a), CREST = hex(0xeab983), LEE = hex(0xcf8549), GRAVEL = hex(0x8a5a3c), ROCK = hex(0x7a5238), ROCK2 = hex(0xa87650);
function color(x, z, h, slope) {
  const { h: dh, f, q } = dune(x, z), fl = floorH(x, z), m = mesa(x, z);
  let c = mixc(SAND, LEE, f > C ? 0.6 : 0.0);
  c = mixc(c, CREST, smooth(0.82, 0.98, q) * 0.7);
  c = mixc(c, mixc(SAND, GRAVEL, 0.55 + 0.3 * fbm(x / 14, z / 14, 2, 3)), smooth(0.8, -0.2, dh - fl));       // corridor floor
  c = mixc(c, hex(0xc4884e), smooth(0.5, 0.7, fbm(x / 90, z / 90, 4, 3)) * 0.35);                              // reddish patches
  if (m > 3) c = mixc(c, mixc(ROCK, ROCK2, fbm(x / 30, z / 30 + m * 0.05, 5, 3)), smooth(6, 25, m) * smooth(0.15, 0.45, slope + 0.25 * ridged(x / 40, z / 40, 1, 3)));
  return c;
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.00068);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0);
  const [lx, lz] = at(70, -3); camera.lookAt(lx, eye - 3.2, lz);
  const dbg = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('cam') : null;
  if (dbg) { const [a, b, c, d] = dbg.split(':').map(Number); const [x, z] = at(a, b), [x2, z2] = at(c, d); const y = height(x, z) + 1.7; camera.position.set(x, y, z); camera.lookAt(x2, height(x2, z2) + 0.5, z2); }

  // ---------- ground ----------
  const ter = makeWarpedTerrain({ size: 4600, seg: phone ? 300 : 460, a: 0.035, height, color, rough: 0.92 });
  ter.castShadow = false;
  const pans = PANS.map(p => { const [x, z] = at(p[0], p[1]); return `vec3(${x.toFixed(2)}, ${z.toFixed(2)}, ${p[2].toFixed(1)})`; }).join(', ');
  const SANDDETAIL = /* glsl */`
  const vec2 WD = vec2(${WD.x.toFixed(4)}, ${WD.y.toFixed(4)});
  const vec2 FW = vec2(${F.x.toFixed(4)}, ${F.y.toFixed(4)});
  const vec2 RW = vec2(${RT.x.toFixed(4)}, ${RT.y.toFixed(4)});
  const vec3 SUND = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
  const vec3 PANS[3] = vec3[3](${pans});
  float panMask(vec3 wp){ float m = 0.0; for (int i = 0; i < 3; i++){ float d = length(wp.xz - PANS[i].xy) + (vnoise(wp*0.35)-0.5)*5.0; m = max(m, istp(PANS[i].z - 3.0, PANS[i].z + 1.0, d)); } return m; }
  float trailR(float s){ return -1.5 - 0.42*s + 2.5*sin(s/11.0); }
  vec2 cellPt(vec2 c){ return c + vec2(hash13(vec3(c, 11.0)), hash13(vec3(c, 12.0))); }
  float cracks(vec2 p){                                                     // polygonal desiccation cracks: distance to the nearest Voronoi edge
    vec2 c = floor(p); float d1 = 9.0, d2 = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 q = cellPt(c + vec2(float(i), float(j))); float d = length(p - q); if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1; }
  float prints(vec3 wp){                                                    // camel footprints along the trail: two-toed oval pads, alternating left and right
    vec2 rel = wp.xz; float s = dot(rel, FW), r = dot(rel, RW);
    float cell = floor(s / 0.9); float cs = (cell + 0.5) * 0.9; float side = mod(cell, 2.0) < 1.0 ? -0.26 : 0.26;
    float best = 0.0;
    for (int k = 0; k < 2; k++){ float cr = trailR(cs) + side + float(k) * 1.1; float js = (hash13(vec3(cell, float(k), 2.0)) - 0.5) * 0.25 + float(k) * 0.4;
      vec2 d = vec2(s - cs - js, r - cr);
      float e = length(d / vec2(0.19, 0.15)); float toe = istp(0.0, 0.03, abs(d.y)) * stp(0.0, 0.1, -d.x) * 0.5;
      best = max(best, istp(0.25, 1.0, e) * (1.0 - toe)); }
    return best * stp(1.5, 3.0, s) * istp(120.0, 140.0, s); }
  float ripples(vec3 wp){
    vec2 q = wp.xz + vec2(vnoise(vec3(wp.xz * 0.9, 8.0)), vnoise(vec3(wp.xz * 0.9, 9.0))) * 0.35;
    float ph = dot(q, WD) * 41.0 + 14.0 * vnoise(vec3(wp.xz * 0.21, 1.0)) + 4.0 * vnoise(vec3(wp.xz * 0.8, 2.0));
    float s = fract(ph / 6.2832); float saw = s < 0.72 ? s / 0.72 : (1.0 - s) / 0.28; saw = saw * saw * (3.0 - 2.0 * saw);
    float join = stp(0.25, 0.65, vnoise(vec3(dot(wp.xz, vec2(-WD.y, WD.x)) * 2.5, ph * 0.08, 3.0)));   // crests end, fork and rejoin
    return saw * (0.35 + 0.65 * join); }
  float steep(){ return istp(0.8, 0.93, gN.y); }
  float detailH(vec3 wp){
    float flt = 1.0 - steep(), pan = panMask(wp) * stp(0.975, 0.992, gN.y);
    float h = ripples(wp) * 0.0045 * flt * (1.0 - pan) * istp(6.0, 30.0, length(wp - cameraPosition));
    h += (vnoise(vec3(dot(wp.xz, WD) * 0.6, dot(wp.xz, vec2(-WD.y, WD.x)) * 0.12, 5.0)) - 0.5) * 0.06 * flt;   // larger megaripples
    float lane = vnoise(vec3(dot(wp.xz, vec2(-WD.y, WD.x)) * 1.3, wp.y * 0.12, 7.0));                                   // grainflow lanes down the slip faces
    h += (lane - 0.5) * 0.03 * steep();
    h -= istp(0.0, 0.05, cracks(wp.xz * 0.55)) * 0.02 * pan;
    h -= prints(wp) * 0.03 * (1.0 - pan);
    return h; }
  vec3 detailC(vec3 wp, vec3 base){
    float dist = length(wp - cameraPosition), pan = panMask(wp) * stp(0.975, 0.992, gN.y);
    vec3 c = base * (0.86 + 0.28 * fbm4(wp * 0.25)) * (0.94 + 0.12 * vnoise(wp * 3.0));
    float r = ripples(wp); c *= mix(1.0, 0.94 + 0.08 * r, (1.0 - steep()) * istp(8.0, 40.0, dist));          // ripple troughs hold darker heavy grains
    float lane = vnoise(vec3(dot(wp.xz, vec2(-WD.y, WD.x)) * 1.3, wp.y * 0.12, 7.0)); c *= mix(1.0, 0.92 + 0.16 * lane, steep());
    // gravel lag on the corridor floor: dark varnished pebbles
    vec2 pc = floor(wp.xz * 7.0); float gp = hash13(vec3(pc, 7.0)); vec2 po = vec2(hash13(vec3(pc, 8.0)), hash13(vec3(pc, 9.0))) * 0.6 + 0.2;
    float pr0 = 0.12 + 0.18 * hash13(vec3(pc, 10.0)); float peb = istp(pr0 * 0.6, pr0, length((fract(wp.xz * 7.0) - po) * vec2(1.0, 1.3))) * step(0.8, gp) * stp(0.4, 0.6, fbm4(vec3(wp.xz * 0.15, 3.0)));
    c = mix(c, vec3(0.2, 0.11, 0.06) * (0.7 + 0.6 * gp), peb * 0.85 * istp(8.0, 40.0, dist) * (1.0 - pan) * (1.0 - steep()));
    // clay-and-salt pan: white crust, dark crack lines, pinkish where wet underneath
    float ck = cracks(wp.xz * 0.55); vec3 crust = mix(vec3(0.83, 0.79, 0.72), vec3(0.95, 0.93, 0.88), vnoise(wp * 1.2)) * (0.9 + 0.1 * vnoise(wp * 9.0));
    crust = mix(crust, vec3(0.62, 0.48, 0.4), istp(0.0, 0.035, ck)); crust = mix(crust, vec3(0.78, 0.66, 0.6), stp(0.6, 0.8, fbm4(wp * 0.08)) * 0.4);
    c = mix(c, crust, pan);
    // the camel trail: kicked-out sand lighter, pad hollows darker
    float pr = prints(wp); c = mix(c, c * 0.8, pr * (1.0 - pan));
    // heat shimmer: far flats mirror the pale sky in broken bands
    float mir = stp(220.0, 520.0, dist) * istp(0.6, 0.95, (wp.y - cameraPosition.y + 1.7) / 6.0 + 0.4) * stp(0.45, 0.7, vnoise(vec3(wp.xz * vec2(0.02, 0.2), 4.0)));
    c = mix(c, vec3(0.8, 0.82, 0.84), mir * 0.55);
    return c; }
  vec3 detailE(vec3 wp){                                                     // quartz grains catching the sun
    float dist = length(wp - cameraPosition); if (dist > 18.0) return vec3(0.0);
    float g = hash13(floor(vec3(wp * 70.0))); vec3 v = normalize(cameraPosition - wp);
    float spec = pow(max(dot(normalize(v + SUND), gN), 0.0), 40.0);
    return vec3(1.0, 0.9, 0.7) * step(0.996, g) * spec * 6.0 * istp(4.0, 18.0, dist); }`;
  addDetail(ter.material, SANDDETAIL, { bump: 1.2, fade: [12, 70], eps: 0.012 });
  scene.add(ter);

  scene.add(new THREE.HemisphereLight(phone ? 0xb2c6e2 : 0x9fb6d8, 0xd29a62, phone ? 1.5 : 1.15));
  const sun = new THREE.DirectionalLight(0xfff0d8, phone ? 3.2 : 4.3);
  const [tx, tz] = at(30, -4); sun.position.set(tx + SUN.x * 200, SUN.y * 200, tz + SUN.z * 200); sun.target.position.set(tx, 0, tz); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.far = 500; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; }

  const G = (s, r, lift = 0) => { const [x, z] = at(s, r); return new THREE.Vector3(x, height(x, z) + lift, z); };

  scene.add(wreck(G));
  scene.add(deadTrees(G, phone));
  scene.add(grass(phone));
  scene.add(caravan(G, phone));
  scene.add(spillage(G));
  scene.add(stones(phone));
  scene.add(spindrift(phone));
  scene.add(motes({ count: phone ? 120 : 260, box: [30, 3, 30], center: [...(() => { const [x, z] = at(16, 0); return [x, eye - 1.2, z]; })()], color: 0xffe2b0, size: phone ? 1.4 : 1.6, opacity: 0.35, seed: 6, additive: false }));

  // ---------- sky ----------
  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  const MOON = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();
  bgScene.add(skyDome(/* glsl */`uniform vec3 uSun; uniform vec3 uMoon; vec3 skyColor(vec3 d){
    float e = clamp(d.y, -0.2, 1.0), s = max(dot(d, uSun), 0.0);
    vec3 c = mix(vec3(0.86, 0.74, 0.58), vec3(0.6, 0.68, 0.78), stp(0.0, 0.12, e));
    c = mix(c, vec3(0.16, 0.34, 0.66), stp(0.08, 0.75, e));
    c += vec3(1.0, 0.78, 0.5) * pow(s, 6.0) * 0.5 + vec3(1.0, 0.92, 0.75) * pow(s, 60.0) * 1.5;
    c = mix(c, vec3(0.9, 0.78, 0.62), istp(0.0, 0.05, e) * 0.5);                                         // dust band on the horizon
    // high cirrus combed out by the wind
    vec2 uv = d.xz / max(d.y, 0.08); float ci = stp(0.55, 0.8, fbm4(vec3(uv.x * 0.25 + uv.y * 0.05, uv.y * 1.6, 2.0))) * stp(0.12, 0.35, e) * stp(0.4, 0.7, vnoise(vec3(uv * 0.15, 6.0)));
    c = mix(c, vec3(0.92, 0.9, 0.88) + vec3(0.2, 0.1, 0.0) * pow(s, 3.0), ci * 0.55);
    // the daytime moon, waxing gibbous, faint against the blue
    vec3 m = uMoon; float md = acos(clamp(dot(d, m), -1.0, 1.0));
    if (md < 0.02){ vec3 up = normalize(cross(m, vec3(0.0, 1.0, 0.0))); vec3 v2 = cross(up, m); vec2 q = vec2(dot(d - m, up), dot(d - m, v2)) / 0.0165;
      float rr = length(q); float lit = stp(-0.35, -0.2, q.x + 0.25 * sqrt(max(0.0, 1.0 - q.y * q.y))); float mar = 0.75 + 0.25 * vnoise(vec3(q * 3.0, 1.0));
      c = mix(c, c + vec3(0.55, 0.57, 0.6) * mar * lit, istp(0.95, 1.0, rr)); }
    return c; }`, { uSun: { value: SUN }, uMoon: { value: MOON } }));
  const sg = glowSprite(0xfff1d6, 70, 0.3); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.3, radius: 0.5, threshold: 1.25 }, exposure: 0.95 };
}

// ---------------------------------------------------------------------------------------------------------------
// the wreck: a high-wing single-engine survey plane of the 1940s (original design), nose-down in the sand, left wing
// buried, right wing snapped at the strut with its ribs and spar showing, rear fuselage fabric torn to the steel frame
function wreck(G) {
  const g = new THREE.Group();
  const Lf = 8.2, nu = 40, nv = 20, pos = [], uv = [], idx = [];
  const rad = u => (u < 0.12 ? 0.48 + 0.22 * Math.sin(u / 0.12 * Math.PI / 2) : 0.7 * Math.pow(1 - (u - 0.12) / 0.88, 0.9) + 0.1 * (u - 0.12));
  for (let i = 0; i <= nu; i++) { const u = i / nu, r = rad(u), lift = u > 0.55 ? (u - 0.55) * 0.55 : 0;
    for (let j = 0; j <= nv; j++) { const a = j / nv * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(Math.sign(ca) * Math.pow(Math.abs(ca), 0.65) * r * 0.85, Math.sign(sa) * Math.pow(Math.abs(sa), 0.7) * r * 1.05 + lift, (u - 0.5) * Lf); uv.push(u, j / nv); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const fus = new THREE.BufferGeometry(); fus.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fus.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fus.setIndex(idx); fus.computeVertexNormals();
  // skin texture: faded sand paint with olive blotches, a stencilled serial, panel lines; alpha holes where the fabric is torn away
  const skin = canvasTex(1024, 512, (c, w, h) => {
    const R = rand(77); c.fillStyle = '#c8b086'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(92,96,58,0.85)'; c.beginPath(); const x = R() * w, y = R() * h; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr = 30 + R() * 50; c.lineTo(x + Math.cos(a) * rr * 1.6, y + Math.sin(a) * rr); } c.fill(); }
    c.strokeStyle = 'rgba(40,32,20,0.45)'; c.lineWidth = 2; for (let x = 60; x < w; x += 70 + R() * 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.save(); c.translate(w * 0.42, h * 0.28); c.rotate(Math.PI / 2); c.fillStyle = 'rgba(30,28,24,0.8)'; c.font = 'bold 64px monospace'; c.fillText('RK-47', -90, 20); c.restore();
    c.save(); c.translate(w * 0.42, h * 0.78); c.rotate(-Math.PI / 2); c.fillStyle = 'rgba(30,28,24,0.8)'; c.font = 'bold 64px monospace'; c.fillText('RK-47', -90, 20); c.restore();
    for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '255,240,210' : '60,45,30'},${R() * 0.12})`; c.fillRect(R() * w, R() * h, 2 + R() * 6, 1 + R() * 3); }
    // torn fabric: alpha cut-outs on the rear fuselage
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) { const x = w * (0.62 + R() * 0.3), y = R() * h; c.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, rr = (28 + R() * 60) * (0.6 + R() * 0.7); c.lineTo(x + Math.cos(a) * rr * 1.4, y + Math.sin(a) * rr); } c.fill(); }
    c.globalCompositeOperation = 'source-over';
  });
  const paint = new THREE.MeshStandardMaterial({ map: skin, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, metalness: 0.15 });
  const SCOUR = /* glsl */`
    float detailH(vec3 wp){ return (vnoise(wp*vec3(14.0, 40.0, 14.0))-0.5)*0.004; }
    vec3 detailC(vec3 wp, vec3 base){
      float low = istp(0.3, 1.6, wp.y - WGY);                                          // sand-blasted bare near the ground
      vec3 bare = vec3(0.55, 0.53, 0.5) * (0.7 + 0.5 * vnoise(wp * 18.0));
      vec3 c = mix(base, bare, stp(0.35, 0.65, fbm4(wp * 2.2) + low * 0.45) * 0.9);
      c = mix(c, vec3(0.35, 0.16, 0.07) * (0.6 + 0.6 * vnoise(wp * 30.0)), stp(0.62, 0.75, fbm4(wp * 3.1 + 7.0)) * 0.7);   // rust
      c = mix(c, vec3(0.78, 0.56, 0.34), stp(0.55, 0.9, gN.y) * stp(0.3, 0.6, vnoise(wp * 2.5)) * 0.85);                  // sand settled on top faces
      return c; }`;
  const base = G(PLANE.s, PLANE.r);
  const wsd = SCOUR.replace(/WGY/g, base.y.toFixed(2));
  addDetail(paint, wsd, { bump: 0.6, fade: [4, 40], eps: 0.01, full3d: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0x6a645a, roughness: 0.6, metalness: 0.6 }); addDetail(metal, wsd, { bump: 0.4, fade: [4, 40], eps: 0.01, full3d: true });
  const tube = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.55, metalness: 0.7 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.95 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.15, metalness: 0.4 });

  g.add(new THREE.Mesh(fus, paint));
  // steel tube frame showing through the torn rear skin: longerons and zig-zag diagonals
  const frame = [];
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const pts = []; for (let i = 0; i <= 12; i++) { const u = 0.45 + i / 12 * 0.53, r = rad(u) * 0.8, lift = u > 0.55 ? (u - 0.55) * 0.55 : 0; pts.push(new THREE.Vector3(sx * r * 0.8, sy * r + lift, (u - 0.5) * Lf)); }
    frame.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 5)); }
  for (let i = 0; i < 9; i++) { const u0 = 0.47 + i * 0.056, u1 = u0 + 0.056; const p = u => { const r = rad(u) * 0.8, lift = u > 0.55 ? (u - 0.55) * 0.55 : 0; return [r, lift, (u - 0.5) * Lf]; };
    const [r0, l0, z0] = p(u0), [r1, l1, z1] = p(u1);
    for (const sx of [-1, 1]) frame.push(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(sx * r0 * 0.8, (i % 2 ? r0 : -r0) + l0, z0), new THREE.Vector3(sx * r1 * 0.8, (i % 2 ? -r1 : r1) + l1, z1)), 1, 0.016, 4));
    for (const sy of [-1, 1]) frame.push(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-r0 * 0.8, sy * r0 + l0, z0), new THREE.Vector3(r0 * 0.8, sy * r0 + l0, z0)), 1, 0.016, 4)); }
  g.add(new THREE.Mesh(mergeGeometries(frame), tube));

  // engine: a nine-cylinder radial with its cowling ring torn half away, the propeller bent back by the impact
  const eng = new THREE.Group(); eng.position.set(0, 0.02, -Lf / 2 - 0.15);
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.35, 16), metal); crank.rotation.x = Math.PI / 2; eng.add(crank);
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.34, 10), metal); cyl.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0); cyl.rotation.z = a - Math.PI / 2; eng.add(cyl);
    for (let f = 0; f < 5; f++) { const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 10), metal); fin.position.set(Math.cos(a) * (0.32 + f * 0.05), Math.sin(a) * (0.32 + f * 0.05), 0); fin.rotation.z = a - Math.PI / 2; eng.add(fin); } }
  const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.05, 6, 24, 3.6), paint); cowl.rotation.z = 2.2; eng.add(cowl);
  const cowlSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.6, 0.5, 24, 1, true, 0.3, 3.2), paint); cowlSkin.rotation.x = Math.PI / 2; cowlSkin.position.z = 0.22; eng.add(cowlSkin);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.35, 12), metal); hub.rotation.x = -Math.PI / 2; hub.position.z = -0.3; eng.add(hub);
  for (const [a, bend] of [[0.4, 0.9], [0.4 + Math.PI, 0.5]]) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.cos(a) * t * 1.15, Math.sin(a) * t * 1.15, -0.28 + Math.pow(t, 2) * bend)); }
    const bl = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.06, 6); bl.scale(1, 1, 1); const m = new THREE.Mesh(bl, metal); m.scale.set(1, 1, 1); eng.add(m);
    const b2 = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.clone().add(new THREE.Vector3(-Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0)))), 10, 0.035, 5), metal); eng.add(b2); }
  g.add(eng);
  // cabin: windscreen frame and side windows, one shattered
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), glass); w.position.set(sx * 0.6, 0.38, -Lf * 0.29); w.rotation.y = sx * Math.PI / 2; w.rotation.x = 0.04; g.add(w); }
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.03), glass); ws.position.set(0, 0.62, -Lf * 0.39); ws.rotation.x = -0.6; g.add(ws);
  for (const sx of [-0.5, 0, 0.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), tube); p.position.set(sx, 0.6, -Lf * 0.39); p.rotation.x = -0.6; g.add(p); }

  // wings: a thick high wing (airfoil loft) with fabric over ribs; left wing buried, right wing snapped and folded down
  const wingGeo = (span, chord, ribsOnly = false) => {
    const sh = new THREE.Shape(); const N = 16;
    for (let i = 0; i <= N; i++) { const t = i / N, x = -t * chord, y = 0.6 * 0.12 * chord * (2.97 * Math.sqrt(t) - 1.26 * t - 3.52 * t * t + 2.84 * t * t * t - 1.02 * Math.pow(t, 4)); i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    for (let i = N; i >= 0; i--) { const t = i / N; sh.lineTo(-t * chord, -0.015 * chord); }
    if (ribsOnly) return sh;
    const e = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, steps: 10 }); e.translate(chord * 0.3, 0, 0); return e;
  };
  const wingR = new THREE.Group(); wingR.position.set(0.55, 0.75, -Lf * 0.3);
  const inner = new THREE.Mesh(wingGeo(3.1, 1.8), paint); inner.rotation.y = Math.PI / 2; inner.rotation.x = 0; wingR.add(inner);
  // exposed ribs and spars at the break
  const ribSh = wingGeo(0, 1.8, true), ribGeo = new THREE.ExtrudeGeometry(ribSh, { depth: 0.02, bevelEnabled: false }); ribGeo.translate(1.8 * 0.3, 0, 0);
  for (let k = 0; k < 4; k++) { const rib = new THREE.Mesh(ribGeo, tube); rib.rotation.y = Math.PI / 2; rib.position.x = 3.1 + k * 0.32; rib.position.y = -k * 0.04; rib.rotation.x = -k * 0.05; wingR.add(rib); }
  for (const zc of [-0.25, 0.45]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), tube); sp.rotation.z = Math.PI / 2 - 0.05; sp.position.set(3.75, 0.03, zc); wingR.add(sp); }
  const outer = new THREE.Group(); outer.position.set(4.25, 0, 0); outer.rotation.set(0.25, 0, -1.05);
  const om = new THREE.Mesh(wingGeo(2.4, 1.7), paint); om.rotation.y = Math.PI / 2; outer.add(om); wingR.add(outer);
  wingR.rotation.set(0, 0, 0.05); g.add(wingR);
  const wingL = new THREE.Group(); wingL.scale.x = -1; wingL.position.set(-0.55, 0.75, -Lf * 0.3); const wl = new THREE.Mesh(wingGeo(5.3, 1.8), paint); wl.rotation.y = Math.PI / 2; wingL.add(wl); g.add(wingL);
  // V-struts: the right pair snapped at its middle
  for (const sx of [-1, 1]) for (const dz of [-0.3, 0.5]) { const a = new THREE.Vector3(sx * 0.55, -0.55, -Lf * 0.3 + dz * 0.8), b = new THREE.Vector3(sx * 2.8, 0.72, -Lf * 0.3 + dz);
    if (sx > 0) b.lerp(a, 0.45).add(new THREE.Vector3(0.1, -0.2, 0.05));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.035, 6), tube)); }
  // tail: stabiliser and fin with rudder knocked aside
  const stab = new THREE.Shape(); stab.moveTo(0, 0); stab.quadraticCurveTo(1.4, 0.1, 1.6, 0.55); stab.lineTo(1.5, 0.95); stab.lineTo(0, 1.0); stab.lineTo(0, 0);
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(stab, { depth: 0.05, bevelEnabled: false }), paint); m.rotation.x = Math.PI / 2; m.scale.x = sx; m.position.set(0, 0.45 + 0.05, Lf * 0.38); g.add(m); }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.95, 0); fin.lineTo(1.0, 0.2); fin.quadraticCurveTo(1.0, 0.95, 0.55, 1.1); fin.lineTo(0.05, 0.35); fin.lineTo(0, 0);
  const fm = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.05, bevelEnabled: false }), paint); fm.rotation.y = -Math.PI / 2; fm.position.set(0.025, 0.5, Lf * 0.36); g.add(fm);
  const rud = new THREE.Shape(); rud.moveTo(0, 0); rud.lineTo(0.38, 0); rud.quadraticCurveTo(0.42, 0.7, 0.2, 1.0); rud.lineTo(0, 1.05); rud.lineTo(0, 0);
  const rm = new THREE.Mesh(new THREE.ExtrudeGeometry(rud, { depth: 0.04, bevelEnabled: false }), paint); rm.rotation.y = -Math.PI / 2 + 0.5; rm.position.set(0.02, 0.55, Lf * 0.36 + 0.97); g.add(rm);
  // undercarriage: the right leg still up in the air with its tyre, split and sagging
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), tube); leg.position.set(0.7, -0.95, -Lf * 0.27); leg.rotation.z = 0.5; g.add(leg);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.11, 10, 24), rubber); tyre.position.set(1.05, -1.5, -Lf * 0.27); tyre.rotation.y = Math.PI / 2; tyre.scale.set(1, 0.92, 1); g.add(tyre);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 14), metal); rim.position.copy(tyre.position); rim.rotation.z = Math.PI / 2; g.add(rim);

  const m = mergeGroup(g);
  m.position.copy(base); m.position.y += 0.95;
  const yaw = Math.atan2(-F.x, -F.y);                                           // nose points along the corridor, then swung left
  m.rotation.set(0, 0, 0); m.rotateY(yaw + 1.25); m.rotateX(-0.17); m.rotateZ(0.27);
  return m;
}

// dead acacias on the pans: black, twisted, flat-topped, centuries dead, bleached grey where the sun hits
function acaciaGeometry(seed, phone) {
  const R = rand(seed), parts = [], segs = phone ? 5 : 8, rad = phone ? 4 : 6;
  const branch = (p, dir, len, r, depth) => {
    const pts = [p.clone()]; let q = p.clone(), d = dir.clone();
    for (let i = 1; i <= 3; i++) { d.add(new THREE.Vector3((R() - 0.5) * 0.5, (R() - 0.4) * 0.3, (R() - 0.5) * 0.5)).normalize(); q = q.clone().addScaledVector(d, len / 3); pts.push(q); }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, rad, false));
    if (depth > 0) { const n = depth > 2 ? 3 : 2; for (let k = 0; k < n; k++) { const a = R() * 6.283; const nd = d.clone().add(new THREE.Vector3(Math.cos(a) * 0.9, depth > 2 ? 0.2 : -0.05, Math.sin(a) * 0.9)).normalize(); branch(q, nd, len * (0.6 + R() * 0.2), r * 0.62, depth - 1); } }
  };
  branch(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.15, 1, 0.05).normalize(), 2.6, 0.22, phone ? 3 : 4);
  return mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; }));
}
function deadTrees(G, phone) {
  const bark = new THREE.MeshStandardMaterial({ color: 0x2a201a, roughness: 0.9 });
  addDetail(bark, /* glsl */`
    float detailH(vec3 wp){ return (vnoise(wp*vec3(6.0, 30.0, 6.0))-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.6 + 0.6 * vnoise(wp*vec3(4.0, 20.0, 4.0)));
      c = mix(c, vec3(0.42, 0.38, 0.34), stp(0.3, 0.9, gN.y) * 0.65);                   // sun-bleached tops
      return c; }`, { bump: 1.0, fade: [4, 40], eps: 0.01, full3d: true });
  const geos = [acaciaGeometry(5, phone), acaciaGeometry(9, phone)];
  const spots = [[14, 11, 1.0], [52, -6, 1.25], [60, 6, 0.95], [94, -1, 1.1], [99, 10, 0.8], [40, 16, 0.7], [140, 2, 1.3]];
  const lists = [[], []];
  spots.forEach(([s, r, k], i) => { const p = G(s, r); lists[i % 2].push({ x: p.x, y: p.y - 0.1, z: p.z, s: k, ry: i * 2.1 }); });
  const grp = new THREE.Group(); lists.forEach((l, i) => grp.add(instances(geos[i], bark, l)));
  return grp;
}

// dry tussock grass on the sand hummocks
function grass(phone) {
  const R = rand(33), blades = [];
  for (let i = 0; i < (phone ? 26 : 44); i++) { const a = R() * 6.283, lean = 0.25 + R() * 0.7, h = 0.35 + R() * 0.45, w = 0.012;
    const bx = Math.cos(a), bz = Math.sin(a), g = new THREE.BufferGeometry(), p = [];
    for (let k = 0; k <= 3; k++) { const t = k / 3, ww = w * (1 - t), x = bx * lean * t * t * h, y = h * t, z = bz * lean * t * t * h; p.push(x - bz * ww, y, z + bx * ww, x + bz * ww, y, z - bx * ww); }
    const idx = []; for (let k = 0; k < 3; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); blades.push(g); }
  const tuft = mergeGeometries(blades);
  const straw = new THREE.MeshStandardMaterial({ color: 0xd8c08a, roughness: 0.85, side: THREE.DoubleSide });
  addDetail(straw, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ return base * (0.7 + 0.5 * vnoise(wp * 30.0)); }`, { bump: 0, fade: [1, 2] });
  const list = [];
  for (const k of HUMMOCKS) { const n = 1 + Math.floor(R() * 3); for (let j = 0; j < n; j++) { const [x, z] = at(k.s + (R() - 0.5) * k.rad, k.r + (R() - 0.5) * k.rad); list.push({ x, y: height(x, z) - 0.03, z, s: 1.4 + R() * 1.4, ry: R() * 6.3 }); } }
  return instances(tuft, straw, list, { shadow: true });
}

// a camel caravan climbing the left dune: riders in indigo, loads lashed under striped rugs
function camelGeometry(load) {
  const parts = [];
  const ell = (sx, sy, sz, x, y, z, rx = 0) => { const g = new THREE.SphereGeometry(1, 10, 7); g.scale(sx, sy, sz); g.rotateX(rx); g.translate(x, y, z); return g; };
  parts.push(ell(0.38, 0.42, 0.85, 0, 1.55, 0));                                    // barrel
  parts.push(ell(0.3, 0.38, 0.4, 0, 1.92, 0.05));                                   // hump
  const neck = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.6, -0.7), new THREE.Vector3(0, 1.35, -1.05), new THREE.Vector3(0, 1.7, -1.35), new THREE.Vector3(0, 2.05, -1.42)]), 8, 0.13, 6); parts.push(neck);
  parts.push(ell(0.13, 0.13, 0.32, 0, 2.08, -1.6, 0.25));                           // head and muzzle
  for (const [x, z, ph] of [[-0.2, -0.55, 0.25], [0.2, -0.55, -0.2], [-0.2, 0.6, -0.15], [0.2, 0.6, 0.3]]) {
    const leg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 1.4, z), new THREE.Vector3(x, 0.75, z + ph * 0.4 + (z > 0 ? 0.1 : 0)), new THREE.Vector3(x, 0.05, z + ph)]), 6, 0.065, 5); parts.push(leg);
    parts.push(ell(0.1, 0.04, 0.14, x, 0.04, z + ph)); }
  parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.75, 0.8), new THREE.Vector3(0, 1.45, 0.95), new THREE.Vector3(0, 1.15, 0.92)]), 4, 0.03, 4));
  const camel = mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  const top = [];
  if (load === 'rider') { top.push(ell(0.17, 0.32, 0.17, 0, 2.55, 0.05), ell(0.13, 0.15, 0.13, 0, 2.95, 0.05)); const cl = new THREE.ConeGeometry(0.3, 0.9, 8); cl.translate(0, 2.35, 0.1); top.push(cl); }
  else { top.push(ell(0.55, 0.28, 0.45, 0, 2.05, 0.1)); top.push(ell(0.3, 0.32, 0.3, 0.55, 1.75, 0.1), ell(0.3, 0.32, 0.3, -0.55, 1.75, 0.1)); }
  const cargo = mergeGeometries(top.map(g => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  return [camel, cargo];
}
function caravan(G, phone) {
  const hide = new THREE.MeshStandardMaterial({ color: 0xa47e52, roughness: 0.9 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const [cr, cargoR] = camelGeometry('rider'), [, cargoL] = camelGeometry('load');
  const A0 = G(36, -15), B0 = G(52, -36), dir = new THREE.Vector3().subVectors(B0, A0).setY(0).normalize(), yaw = Math.atan2(-dir.x, -dir.z);
  const camels = [], riders = [], loads = [], R = rand(8);
  for (let i = 0; i < 9; i++) { const t = 0.12 + i * 0.095; const x = A0.x + (B0.x - A0.x) * t + (R() - 0.5) * 0.4, z = A0.z + (B0.z - A0.z) * t;
    const o = { x, y: height(x, z) - 0.05, z, s: 0.95 + R() * 0.12, ry: yaw + (R() - 0.5) * 0.15 }; camels.push(o); (i % 3 === 0 ? riders : loads).push(o); }
  const g = new THREE.Group();
  g.add(instances(cr, hide, camels));
  g.add(instances(cargoR, cloth, riders, { color: () => new THREE.Color(0x24305c) }));
  g.add(instances(cargoL, cloth, loads, { color: (o, i) => new THREE.Color([0x8a2e1c, 0xb07a3a, 0x5a3a28][i % 3]) }));
  return g;
}

// jerrycans and an oil drum thrown clear of the wreck, a broken crate, half sunk in the sand
function spillage(G) {
  const g = new THREE.Group();
  const can = new THREE.MeshStandardMaterial({ color: 0x5a5e3a, roughness: 0.7, metalness: 0.3 });
  addDetail(can, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*25.0)-0.5)*0.004; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = mix(base, vec3(0.38, 0.18, 0.08), stp(0.55, 0.72, fbm4(wp*4.0))*0.8); return mix(c, vec3(0.78, 0.56, 0.34), stp(0.6, 0.9, gN.y)*0.6); }`, { bump: 0.5, fade: [3, 30], eps: 0.01, full3d: true });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 0.95 });
  const jc = new THREE.BoxGeometry(0.17, 0.47, 0.34);
  const add = (geo, mat, s, r, sink, rot) => { const p = G(s, r); const m = new THREE.Mesh(geo, mat); m.position.set(p.x, p.y - sink, p.z); m.rotation.set(...rot); m.castShadow = m.receiveShadow = true; g.add(m); };
  add(jc, can, 14.5, -2.0, 0.12, [0.3, 0.6, 1.45]); add(jc, can, 15.2, -1.4, 0.2, [-0.1, 1.9, 0.2]); add(jc, can, 23, -1.0, 0.15, [1.5, 0.3, 0.0]);
  for (const [s, r] of [[14.5, -2.0], [15.2, -1.4]]) { const p = G(s, r); const h = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 8, Math.PI), can); h.position.set(p.x, p.y + 0.1, p.z); g.add(h); }
  add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 18), can, 13, -9.5, 0.12, [Math.PI / 2, 0.4, 0.15]);
  
  const crate = new THREE.Group(); for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.16), wood); b.position.set(0, k * 0.11, (k % 2) * 0.04); b.rotation.y = (k - 2) * 0.03; crate.add(b); }
  for (const x of [-0.42, 0.42]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.05), wood); b.position.set(x, 0.25, 0); crate.add(b); }
  const cp = G(24.5, -10); crate.position.set(cp.x, cp.y - 0.15, cp.z); crate.rotation.set(-0.2, 0.9, 0.35); crate.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  g.add(crate);
  return mergeGroup(g);
}

// wind-faceted dark stones on the corridor floor near the player
function stones(phone) {
  const geo = new THREE.IcosahedronGeometry(1, 2); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.5 * fbm(p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2, 2); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } geo.computeVertexNormals(); }
  const mat = new THREE.MeshStandardMaterial({ color: 0x3e2c20, roughness: 0.45 });
  addDetail(mat, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*40.0)-0.5)*0.004; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.7 + 0.6 * vnoise(wp * 25.0)); return mix(c, vec3(0.6, 0.42, 0.28), istp(-0.4, 0.2, gN.y) * 0.6); }`, { bump: 1.0, fade: [2, 15], eps: 0.004, full3d: true });
  const R = rand(51), list = [];
  for (let i = 0; i < (phone ? 120 : 260); i++) { const s = 3.5 + Math.pow(R(), 1.2) * 40, r = -14 + R() * 26; const [x, z] = at(s, r); const d = dune(x, z).h - floorH(x, z); if (d > 0.3) continue;
    const k = 0.03 + Math.pow(R(), 3) * 0.17; list.push({ x, y: height(x, z) - k * 0.3, z, s: k, sy: k, ry: R() * 6.3 }); }
  return instances(geo, mat, list, { shadow: !phone });
}

// sand streaming off the right-hand crest over its shadowed slip face
function spindrift(phone) {
  const tex = canvasTex(256, 128, (c, w, h) => { c.clearRect(0, 0, w, h); const R = rand(3);
    for (let i = 0; i < 160; i++) { const y = h * (0.15 + R() * 0.7), x0 = R() * w * 0.2, len = w * (0.4 + R() * 0.6); const gr = c.createLinearGradient(x0, 0, x0 + len, 0);
      gr.addColorStop(0, 'rgba(255,230,190,0)'); gr.addColorStop(0.15, `rgba(255,230,190,${0.05 + R() * 0.1})`); gr.addColorStop(1, 'rgba(255,230,190,0)');
      c.strokeStyle = gr; c.lineWidth = 1 + R() * 3; c.beginPath(); c.moveTo(x0, y); c.bezierCurveTo(x0 + len * 0.3, y - 6, x0 + len * 0.6, y + 10 * R(), x0 + len, y + 4 + R() * 14); c.stroke(); }
    const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.3, 'rgba(0,0,0,0)'); v.addColorStop(0.7, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = v; c.fillRect(0, 0, w, h); });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, opacity: 1.0, color: 0xfff0dc });
  const R = rand(19), list = [];
  for (let s = 30; s < 420; s += 14 + R() * 18) {
    let best = -1e9, br = 0; for (let r = 5; r < 160; r += 2) { const [x, z] = at(s, r), h = dune(x, z).h; if (h > best) { best = h; br = r; } }
    if (best < 12) continue;
    const [x, z] = at(s, br + 1), L = 14 + R() * 16;
    list.push({ x: x + WD.x * L * 0.45, y: best + 1.2 + R() * 1.5, z: z + WD.y * L * 0.45, sx: L, sy: 3 + R() * 3, sz: 1, ry: Math.atan2(-WD.y, WD.x), rz: -0.08 - R() * 0.1 });
  }
  const m = instances(new THREE.PlaneGeometry(1, 1), mat, list, { shadow: false }); m.castShadow = false; m.receiveShadow = false; m.renderOrder = 5;
  return m;
}
export { height as ground };
