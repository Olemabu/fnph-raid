// Hydrothermal vent field on the floor of a mid-ocean rift, 2,450 m down, in total darkness. Reference: survey
// photographs and submersible footage of black-smoker fields on spreading ridges. Lumpy sulphide chimneys with
// flanges and candelabra spires, stained rust, sulphur yellow and white anhydrite, pouring black smoke that only shows
// where the floodlights catch it. Thickets of giant tube worms with white tubes and blood-red plumes, beds of yellow-
// brown mussels, white squat lobsters, pale eelpouts lying among the worms, a pale vent octopus. A fissure in the
// floor lined with white bacterial mats, black glassy pillow lava with a cracked rind, pale sediment in the hollows.
// Out in the dark beyond the lamps: the blue ring of an alarmed crown jellyfish, a drifting siphonophore chain, an
// anglerfish with its lure lit, sparks of bioluminescence, and a numbered survey marker left by an earlier dive.
// All models original.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, smooth, mixc, hex, rand, makeWarpedTerrain, addDetail, GLSL_NOISE } from './lib.js';
import { instances, canvasTex } from './veg.js';
import { cockpit, waterDome, beamCone, fishGeometry, fishMaterial, GLSL_CAUSTIC } from './sub.js';

export const meta = { name: 'Hydrothermal vents, 2,450 m', id: 'trench', chapter: 'Underwater' };
const FOG = new THREE.Color().setRGB(0.0015, 0.004, 0.007);
const FOG_D = 0.06;
const BOT = -10;

// the fissure: a crack running diagonally across the floor; the chimneys stand along it
const fiss = z => 2 + 0.35 * z + 1.2 * Math.sin(z * 0.21) + 0.5 * Math.sin(z * 0.53 + 1);
// vents: x, z, height, base radius, number of side spires
const VENTS = [[-2.6, -8.5, 8.4, 0.95, 2], [2.4, -12.5, 4.6, 0.7, 1], [-6.5, -17, 11, 1.1, 3], [-1.6, -24, 7.5, 0.8, 1], [-10, -27, 9, 0.9, 2], [-5, -34, 10, 1.0, 2]];

function height(x, z) {
  // rift floor, rising into stepped fault scarps on both sides
  const side = Math.abs(x + z * 0.15);
  let h = BOT + 0.9 * (fbm(x / 9, z / 9, 1, 4) - 0.5) * 2;
  h += 0.7 * ridged(x / 2.2, z / 3.2, 4, 3);                                                                // pillow mounds
  h += 14 * smooth(22, 30, side) + 10 * smooth(36, 44, side) + 3 * ridged(x / 8, z / 8, 7, 4) * smooth(20, 30, side);
  // sulphide mounds under the chimneys
  for (const [vx, vz, , r] of VENTS) h += 1.2 * r * Math.exp(-((x - vx) ** 2 + (z - vz) ** 2) / (r * r * 5));
  // the fissure itself
  const d = Math.abs(x - fiss(z)) * 0.94;
  h -= 1.6 * (1 - smooth(0.25, 1.1, d));
  h += 0.25 * smooth(0.9, 1.4, d) * (1 - smooth(1.4, 2.6, d));                                              // raised lips
  return h;
}
function color(x, z, h) {
  const v = fbm(x / 3, z / 3, 4, 3);
  return mixc(hex(0x48484e), hex(0x625e58), v);
}

const VENT_GLSL = 'const vec3 VENT[6] = vec3[6](' + VENTS.map(v => `vec3(${v[0].toFixed(2)}, ${(v[3] * 4).toFixed(2)}, ${v[1].toFixed(2)})`).join(', ') + ');';
const FISS_GLSL = `float fiss(float z){ return 2.0 + 0.35 * z + 1.2 * sin(z * 0.21) + 0.5 * sin(z * 0.53 + 1.0); }
  ${VENT_GLSL}
  float ventD(vec3 wp){ float d = 99.0; for (int i = 0; i < 6; i++) d = min(d, length(wp.xz - VENT[i].xz) / VENT[i].y); return d; }`;

const TER = /* glsl */`
  ${GLSL_CAUSTIC}
  ${FISS_GLSL}
  float rind(vec3 wp){ return (1.0 - smoothstep(0.0, 0.035, vorEdge(wp.xz * 3.2 + wp.y * 1.1))) * 0.8 + (1.0 - smoothstep(0.0, 0.02, vorEdge(wp.zx * 8.0 + wp.y * 2.0 + 3.0))) * 0.35; }
  float detailH(vec3 wp){
    float h = (vnoise(wp * 3.0) - 0.5) * 0.1 + (vnoise(wp * 13.0) - 0.5) * 0.025;
    h -= rind(wp) * 0.035;                                                                           // cracks in the glassy rind
    h += smoothstep(0.55, 0.75, fbm4(wp * 0.9 + 3.0)) * (1.0 - smoothstep(0.4, 1.0, ventD(wp))) * 0.03; // fluffy mats
    return h; }
  vec3 detailC(vec3 wp, vec3 base){
    float vd = ventD(wp), fz = abs(wp.x - fiss(wp.z)) * 0.94;
    vec3 c = base * (0.7 + 0.6 * vnoise(wp * 4.0));
    c = mix(c, c * 0.35, rind(wp));
    c += vec3(0.04, 0.05, 0.07) * smoothstep(0.7, 0.95, vnoise(wp * 7.0)) * smoothstep(0.3, 0.8, gN.y);   // glassy sheen spots
    float sed = smoothstep(0.52, 0.7, fbm4(wp * 0.35)) * smoothstep(0.55, 0.95, gN.y) * (1.0 - smoothstep(0.3, 0.8, 1.0 - vd));
    c = mix(c, vec3(0.26, 0.24, 0.2) * (0.8 + 0.3 * vnoise(wp * 9.0)), sed * 0.85);                     // pale sediment in hollows
    float nearV = 1.0 - smoothstep(0.45, 1.1, vd);
    c = mix(c, vec3(0.3, 0.11, 0.035) * (0.6 + 0.7 * vnoise(wp * 3.0)), nearV * smoothstep(0.38, 0.6, fbm4(wp * 1.2)) * 0.9);  // iron-oxide stain
    c = mix(c, vec3(0.5, 0.4, 0.1), nearV * smoothstep(0.76, 0.84, vnoise(wp * 2.5 + 4.0)) * 0.6);                           // sulphur crust
    float mats = max(nearV * smoothstep(0.45, 0.6, fbm4(wp * 0.9 + 3.0)), (1.0 - smoothstep(0.9, 2.4, fz)) * smoothstep(0.35, 0.55, fbm4(wp * 1.1 + 7.0)));
    c = mix(c, vec3(0.74, 0.73, 0.64) * (0.75 + 0.35 * vnoise(wp * 14.0)), mats * smoothstep(0.45, 0.85, gN.y) * 0.9);        // white bacterial mats
    c *= 0.3 + 0.7 * smoothstep(0.15, 0.9, fz);                                                                                    // the crack is black inside
    return c; }`;

// a tube that narrows toward its end (TubeGeometry places its rings with getPointAt, so each ring is scaled about it)
function taperTube(curve, seg, r0, r1, radial = 6) {
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const t = i / seg, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  g.computeVertexNormals(); return g;
}
// give a geometry a vertex colour, flat or from a function of its position
function paint(g, f) {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const col = typeof f === 'function' ? f(v) : f; c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const merge = parts => { const g = mergeGeometries(parts.map(p => paint(p, p.userData.col || [1, 1, 1]))); return g; };

// ---------- a black-smoker chimney: a flared sulphide mound, a knobbly column with flanges, side spires, open throats ----------
function chimney(seed, x0, z0, y0, H, R, nSide) {
  const r = rand(seed), parts = [], throats = [];
  const spire = (cx, cz, by, h, rb, rt, lean, sd, flare) => {
    const NA = 30, NY = Math.max(24, Math.round(h * 9));
    const flanges = []; for (let i = 0; i < Math.floor(h / 2.0); i++) flanges.push([0.2 + r() * 0.65, r() * 6.28, 0.3 + r() * 0.5, 0.7 + r() * 0.6]);   // height, facing, reach, spread
    const rows = [];
    for (let j = 0; j <= NY; j++) { const t = j / NY; let rad = rb + (rt - rb) * Math.pow(t, 0.6);
      rad += flare * rb * Math.exp(-t * h / 0.7);
      rows.push([t, by + t * h, rad, 0]); }
    // the throat: the lip turns in and the hole drops away into the dark
    const top = by + h; rows.push([1, top + 0.05, rt * 0.85, 1], [1, top + 0.03, rt * 0.55, 2], [1, top - 0.5, rt * 0.4, 2]);
    const pos = [], col = [], idx = [];
    rows.forEach(([t, y, rad, kind], j) => {
      const ox = cx + lean[0] * t * t * h, oz = cz + lean[1] * t * t * h;
      for (let i = 0; i <= NA; i++) { const a = i / NA * Math.PI * 2;
        const n = fbm(Math.cos(a) * 1.4 + sd, y * 1.1, Math.sin(a) * 1.4 + sd * 0.7, 4);
        let fl = 0; if (!kind) for (const [f, fa, reach, spr] of flanges) { const da = Math.atan2(Math.sin(a - fa), Math.cos(a - fa));
          fl += reach * rb * Math.exp(-Math.pow((t - f) * h / 0.14, 2)) * (t > f ? 0.55 : 1) * Math.exp(-da * da / (spr * spr)); }   // a ledge on one side only
        const rr = rad * (0.72 + 0.6 * n) * (kind ? 1 : 1 + 0.12 * Math.sin(a * 3 + y * 2 + sd)) + fl;
        pos.push(ox + Math.cos(a) * rr, y, oz + Math.sin(a) * rr);
        let c = mixc(hex(0x6a625a), hex(0x3a3430), smooth(0.1, 0.6, t));                     // weathered grey low, fresh black high
        c = mixc(c, hex(0xb0aa9c), smooth(0.62, 0.75, fbm(Math.cos(a) * 2 + 9, y * 2.3, Math.sin(a) * 2, 3)) * (t > 0.5 ? 0.7 : 0.25));   // white anhydrite
        if (kind) c = kind === 1 ? hex(0x0c0a08) : hex(0x020202);
        col.push(...c); } });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals(); parts.push(g.toNonIndexed());
    const ox = cx + lean[0] * h, oz = cz + lean[1] * h; throats.push({ x: ox, y: top, z: oz, r: rt, h: h });
  };
  spire(x0, z0, y0 - 0.4, H, R, R * 0.32, [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06], r() * 9, 1.3);
  for (let k = 0; k < nSide; k++) { const a = r() * 6.28, f = 0.3 + r() * 0.45, hh = H * (0.25 + r() * 0.3);
    const rb = R * (0.4 + r() * 0.15), out = R * (0.55 + 0.2 * r());
    spire(x0 + Math.cos(a) * out, z0 + Math.sin(a) * out, y0 + H * f - 0.6, hh, rb, rb * 0.45, [Math.cos(a) * 0.12, Math.sin(a) * 0.12], r() * 9, 0.2); }
  return { geo: mergeGeometries(parts), throats };
}
const CHIMNEY = /* glsl */`
  float detailH(vec3 wp){ return (fbm4(wp * 3.0) - 0.5) * 0.14 + (vnoise(wp * 11.0) - 0.5) * 0.04 + smoothstep(0.6, 0.75, vnoise(wp * 6.0)) * 0.03; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = base * (0.55 + 0.8 * vnoise(wp * 5.0));
    c = mix(c, vec3(0.34, 0.13, 0.04) * (0.7 + 0.6 * vnoise(wp * 9.0)), smoothstep(0.5, 0.68, fbm4(wp * 1.4)) * 0.75);   // rust
    c = mix(c, vec3(0.45, 0.36, 0.08), smoothstep(0.8, 0.86, vnoise(wp * 5.0 + 9.0)) * 0.5);                            // sulphur
    c = mix(c, vec3(0.42, 0.44, 0.4), smoothstep(0.7, 0.8, vnoise(wp * 4.0 + 2.0)) * 0.35);                            // grey-green copper sheen
    // swarms of pale vent shrimp crowding the warm upper walls
    float sw = smoothstep(0.5, 0.68, fbm4(wp * 0.9 + 2.0)) * smoothstep(-9.0, -5.0, wp.y);
    float sh = step(0.66, hash13(floor(wp * vec3(26.0, 18.0, 26.0))));
    c = mix(c, vec3(0.86, 0.66, 0.56), sw * sh * 0.85);
    return c; }
  vec3 detailE(vec3 wp){ return vec3(0.0); }`;

// ---------- the black smoke: one surface per throat, widening as it rises and bending in the bottom current ----------
function plumes(throats) {
  const parts = [];
  throats.forEach((t, k) => {
    const len = 7 + t.h * 0.8, NY = 44, NA = 22;
    const g = new THREE.CylinderGeometry(1, 1, 1, NA, NY, true); g.translate(0, 0.5, 0);
    const p = g.attributes.position, aT = new Float32Array(p.count), aS = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const tt = p.getY(i), y = tt * len;
      const rad = t.r * 0.75 + 0.13 * y + 0.04 * y * Math.sin(tt * 9 + k);
      const dx = 0.05 * Math.pow(y, 1.5), dz = -0.02 * y;
      p.setXYZ(i, t.x + p.getX(i) * rad + dx, t.y + y, t.z + p.getZ(i) * rad + dz); aT[i] = tt; aS[i] = k; }
    g.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    g.deleteAttribute('uv'); g.computeVertexNormals(); parts.push(g.toNonIndexed());
  });
  const m = new THREE.ShaderMaterial({ uniforms: { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uFog: { value: FOG_D }, uFogC: { value: FOG } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute float aT, aS; varying vec3 vW, vN; varying float vT, vS;
      void main(){ vT = aT; vS = aS; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uFwd, uFogC; uniform float uFog; varying vec3 vW, vN; varying float vT, vS; ${GLSL_NOISE}
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float edge = pow(abs(dot(normalize(vN), V)), 1.4);
        vec3 q = vW * vec3(1.5, 0.8, 1.5) + vec3(vS * 7.3, -vT * 2.0, vS * 3.1);
        float n = fbm4(q), n2 = vnoise(vW * 4.5 + vS);
        float billow = smoothstep(0.3, 0.72, n * 0.85 + n2 * 0.3);
        float a = edge * (0.25 + 0.95 * billow) * smoothstep(0.0, 0.015, vT) * pow(1.0 - vT, 1.3);
        float d = length(vW - cameraPosition);
        float spot = smoothstep(0.8, 0.96, dot(-V, uFwd));
        float lit = spot * 24.0 / (1.0 + d * d * 0.06) + 0.04;
        vec3 col = mix(vec3(0.025, 0.021, 0.018), vec3(0.3, 0.26, 0.22), clamp(n2 * 1.2 - 0.1, 0.0, 1.0)) * lit;
        col += vec3(1.0, 0.32, 0.06) * 0.35 * exp(-vT * 70.0);                       // the hottest water just above the throat
        float f = exp(-pow(d * uFog, 2.0));
        col = mix(uFogC, col, f); a *= 0.35 + 0.65 * f;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(mergeGeometries(parts), m); mesh.renderOrder = 5; mesh.frustumCulled = false; return mesh;
}

// ---------- points of light: bioluminescence, the anglerfish's lure, the glow in the throats ----------
function glowPoints(list) {
  const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  list.forEach((o, i) => { pos.set([o.x, o.y, o.z], i * 3); const c = new THREE.Color(o.c).multiplyScalar(o.i ?? 1); col.set([c.r, c.g, c.b], i * 3); sz[i] = o.s; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 3)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 col; attribute float sz; varying vec3 vC; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = clamp(sz * 2000.0 / max(d, 0.3), 1.5, 90.0); vC = col; vA = exp(-d * 0.025); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
      float a = exp(-r * r * 14.0) * 1.6 + exp(-r * 4.5) * 0.35; a *= 1.0 - smoothstep(0.8, 1.0, r);
      gl_FragColor = vec4(vC * a * vA, 1.0); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 9; return p;
}

// ---------- marine snow that shows only where the floodlights catch it, as in every deep-dive film ----------
function litSnow({ count, center, box, fwd, seed = 23 }) {
  const r = rand(seed), pos = new Float32Array(count * 3), sz = new Float32Array(count);
  for (let i = 0; i < count; i++) { const t = Math.pow(r(), 1.6);
    pos.set([center[0] + (r() - 0.5) * box[0] * (0.3 + t), center[1] + (r() - 0.5) * box[1] * (0.3 + t), center[2] + (r() - 0.5) * box[2] * (0.3 + t)], i * 3); sz[i] = 0.4 + Math.pow(r(), 3) * 1.8; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uFwd: { value: fwd } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float sz; uniform vec3 uFwd; varying float vL;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; float d = -mv.z;
        vec3 L = normalize(w.xyz - cameraPosition); float spot = smoothstep(0.84, 0.97, dot(L, uFwd));
        vL = spot * 2.0 / (1.0 + d * d * 0.05) * smoothstep(0.6, 1.6, d); gl_PointSize = clamp(sz * 7.0 / max(d, 0.6), 1.0, 6.0); }`,
    fragmentShader: `varying float vL; void main(){ float a = 1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a * vL, 1.0); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; return p;
}

// ---------- life ----------
// giant tube worms: a thicket of white chitin tubes, each with its blood-red plume out at the top
function wormCluster(seed) {
  const r = rand(seed), parts = [];
  for (let i = 0; i < 34; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 0.42;
    const h = (0.5 + r() * 1.3) * (1.15 - rr * 1.1), rad = 0.017 + r() * 0.016, lean = rr * 0.6 + r() * 0.15;
    const b = new THREE.Vector3(Math.cos(a) * rr, -0.05, Math.sin(a) * rr);
    const pts = [b, b.clone().add(new THREE.Vector3(Math.cos(a) * lean * 0.2, h * 0.4, Math.sin(a) * lean * 0.2)),
      b.clone().add(new THREE.Vector3(Math.cos(a) * lean * 0.55 + (r() - 0.5) * 0.1, h * 0.8, Math.sin(a) * lean * 0.55)),
      b.clone().add(new THREE.Vector3(Math.cos(a) * lean * 0.75, h, Math.sin(a) * lean * 0.75))];
    const cv = new THREE.CatmullRomCurve3(pts);
    const tube = taperTube(cv, 12, rad * 1.25, rad, 7); const y0 = -0.05, y1 = h;
    parts.push(paint(tube, v => mixc(hex(0x4a3c28), mixc(hex(0xd8d2bc), hex(0xf2eee0), r()), smooth(y0, y0 + h * 0.4, v.y))));
    // lip collar, then the plume: a red feathery cone of gill filaments
    const top = cv.getPointAt(1), tan = cv.getTangentAt(1), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    const lip = new THREE.TorusGeometry(rad * 1.05, rad * 0.25, 5, 10); lip.rotateX(Math.PI / 2); lip.applyQuaternion(q); lip.translate(top.x, top.y, top.z); parts.push(paint(lip, hex(0xf4f0e4)));
    if (r() < 0.88) { const ph = rad * (4 + r() * 3), pr = rad * 2.3;
      const pl = new THREE.CylinderGeometry(pr, rad * 0.8, ph, 10, 4, true); const pp = pl.attributes.position;
      for (let k = 0; k < pp.count; k++) { const ang = Math.atan2(pp.getZ(k), pp.getX(k)), w = 1 + 0.18 * Math.sin(ang * 9); pp.setX(k, pp.getX(k) * w); pp.setZ(k, pp.getZ(k) * w); }
      pl.translate(0, ph / 2, 0); const cap = new THREE.SphereGeometry(pr * 0.95, 10, 5, 0, 6.29, 0, 1.0); cap.scale(1, 0.55, 1); cap.translate(0, ph, 0);
      const plume = mergeGeometries([pl.toNonIndexed(), cap.toNonIndexed()].map(g => { g.deleteAttribute('uv'); return g; }));
      plume.applyQuaternion(q); plume.translate(top.x, top.y, top.z);
      parts.push(paint(plume, v => mixc(hex(0x8a0810), hex(0xe01020), smooth(top.y, top.y + ph, v.y) * 0.7 + 0.3 * r()))); }
  }
  return mergeGeometries(parts);
}
// a squat lobster: white, with a flat carapace, a tucked tail and long pincer arms held out forward
function crabGeometry() {
  const parts = [], white = hex(0xe8e2d4);
  const body = new THREE.SphereGeometry(0.04, 10, 6); body.scale(1, 0.55, 1.3); body.translate(0, 0.03, 0); parts.push(paint(body, white));
  const tail = new THREE.SphereGeometry(0.03, 8, 5); tail.scale(1, 0.5, 1.1); tail.translate(0, 0.02, 0.055); parts.push(paint(tail, hex(0xd8d0c0)));
  for (const s of [-1, 1]) {
    const arm = taperTube(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.03, 0.03, -0.04), new THREE.Vector3(s * 0.09, 0.05, -0.1), new THREE.Vector3(s * 0.11, 0.035, -0.2)]), 8, 0.009, 0.007, 5);
    parts.push(paint(arm, white));
    const claw = new THREE.SphereGeometry(0.016, 8, 5); claw.scale(0.8, 0.6, 2.4); claw.translate(s * 0.115, 0.035, -0.24); parts.push(paint(claw, hex(0xf2ece0)));
    for (let k = 0; k < 3; k++) { const z = -0.02 + k * 0.025;
      parts.push(paint(taperTube(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.03, 0.03, z), new THREE.Vector3(s * 0.07, 0.045, z + 0.005), new THREE.Vector3(s * 0.1, 0.0, z + 0.01)]), 5, 0.005, 0.003, 4), white)); }
  }
  return mergeGeometries(parts);
}
// a vent octopus: pale, almost translucent white, sprawled over a pillow with its arms curling
function octopus() {
  const parts = [], skin = v => mixc(hex(0xd8c8c0), hex(0xc89c98), smooth(0.05, 0.2, v.y) * 0.5);
  const mantle = new THREE.SphereGeometry(0.11, 18, 12); mantle.scale(1, 1.15, 1.25); mantle.rotateX(0.5); mantle.translate(0, 0.14, 0.08); parts.push(paint(mantle, skin));
  const head = new THREE.SphereGeometry(0.075, 14, 10); head.scale(1.2, 0.8, 1); head.translate(0, 0.07, -0.04); parts.push(paint(head, skin));
  for (const s of [-1, 1]) { const eye = new THREE.SphereGeometry(0.018, 8, 6); eye.translate(s * 0.07, 0.1, -0.05); parts.push(paint(eye, hex(0x101010))); }
  const r = rand(77);
  for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k - 3.5) * 0.42 + (k > 3 ? 0.6 : -0.6) * 0, base = new THREE.Vector3(Math.cos(a) * 0.05, 0.04, Math.sin(a) * 0.05 - 0.04);
    const L = 0.35 + r() * 0.2, curl = (r() - 0.5) * 2.5, pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, ang = a + curl * t * t;
      pts.push(new THREE.Vector3(base.x + Math.cos(ang) * L * t, 0.03 + 0.04 * Math.sin(t * 3) * (k % 2) + (t > 0.85 && k === 2 ? (t - 0.85) * 1.2 : 0), base.z + Math.sin(ang) * L * t)); }
    parts.push(paint(taperTube(new THREE.CatmullRomCurve3(pts), 24, 0.022, 0.003, 7), skin)); }
  // the web between the arm bases
  const web = new THREE.CircleGeometry(0.13, 16); web.rotateX(-Math.PI / 2); web.translate(0, 0.035, -0.06); parts.push(paint(web, hex(0xc8b0a8)));
  return mergeGeometries(parts);
}
// a deep-sea anglerfish: a dark, round body, a huge jaw of needle teeth, and the lure on its rod
function angler() {
  const parts = [];
  const pat = (u, v) => mixc(hex(0x1a120c), hex(0x0a0806), (v + 1) / 2);
  const body = fishGeometry({ len: 0.42, depth: 0.3, width: 0.24, tail: 0.1, dorsal: 0.02, fork: 0.1, snout: 1.4, pattern: pat });
  for (const k of Object.keys(body.attributes)) if (!['position', 'normal', 'color'].includes(k)) body.deleteAttribute(k);
  parts.push(body);
  // jaw: a wide gaping underbite with two rows of fangs
  const jaw = new THREE.TorusGeometry(0.085, 0.012, 6, 20, Math.PI); jaw.rotateX(Math.PI / 2 - 0.5); jaw.translate(0, -0.03, -0.2); parts.push(paint(jaw, hex(0x1a1410)));
  const mouth = new THREE.CircleGeometry(0.08, 16); mouth.translate(0, -0.02, -0.205); mouth.rotateX(0.0); parts.push(paint(mouth, hex(0x050302)));
  for (let i = 0; i < 18; i++) { const a = Math.PI * (i + 0.5) / 18, low = i % 2;
    const t = new THREE.ConeGeometry(0.005, low ? 0.045 : 0.03, 4); if (!low) t.rotateX(Math.PI);
    t.translate(Math.cos(a) * 0.08, low ? -0.035 : 0.0, -0.205 - Math.sin(a) * 0.02); parts.push(paint(t, hex(0xe8e4d8))); }
  for (const s of [-1, 1]) { const eye = new THREE.SphereGeometry(0.01, 6, 4); eye.translate(s * 0.07, 0.04, -0.13); parts.push(paint(eye, hex(0x8a9aa0))); }
  const rod = taperTube(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.12, -0.1), new THREE.Vector3(0, 0.24, -0.16), new THREE.Vector3(0, 0.25, -0.27), new THREE.Vector3(0, 0.2, -0.32)]), 12, 0.006, 0.003, 4);
  parts.push(paint(rod, hex(0x2a2018)));
  const bulb = new THREE.SphereGeometry(0.018, 8, 6); bulb.translate(0, 0.19, -0.33); parts.push(paint(bulb, hex(0xd8f0ff)));
  return { geo: mergeGeometries(parts), lure: new THREE.Vector3(0, 0.19, -0.33) };
}
// a crown jellyfish: a deep red bell with a dark groove ring and trailing tentacles
function jelly() {
  const parts = [];
  const bell = new THREE.SphereGeometry(0.13, 20, 10, 0, 6.29, 0, 1.6); bell.scale(1, 0.55, 1); parts.push(paint(bell, v => mixc(hex(0x5a0408), hex(0xa0101a), smooth(0, 0.07, v.y))));
  const groove = new THREE.TorusGeometry(0.115, 0.012, 6, 24); groove.rotateX(Math.PI / 2); groove.translate(0, 0.025, 0); parts.push(paint(groove, hex(0x2a0204)));
  const r = rand(31);
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.28, pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(new THREE.Vector3(Math.cos(a) * (0.12 + t * 0.06), -t * (0.25 + r() * 0.2), Math.sin(a) * (0.12 + t * 0.06))); }
    parts.push(paint(taperTube(new THREE.CatmullRomCurve3(pts), 8, 0.004, 0.0015, 3), hex(0x8a2028))); }
  return mergeGeometries(parts);
}
// a survey marker left by an earlier dive: a weighted stake, a numbered plate, and an orange float on a line above it
function marker() {
  const parts = [];
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.1, 16); base.translate(0, 0.05, 0); parts.push(paint(base, hex(0x3a3a38)));
  const pole = new THREE.CylinderGeometry(0.012, 0.012, 0.75, 8); pole.translate(0, 0.45, 0); parts.push(paint(pole, hex(0x9a9a98)));
  const line = taperTube(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(0.05, 1.3, 0.02), new THREE.Vector3(0.02, 1.8, 0)]), 8, 0.004, 0.004, 3); parts.push(paint(line, hex(0xc8c0a0)));
  const float = new THREE.SphereGeometry(0.12, 16, 12); float.translate(0.02, 1.9, 0); parts.push(paint(float, hex(0xff5a10)));
  const band = new THREE.TorusGeometry(0.121, 0.008, 5, 20); band.rotateX(Math.PI / 2); band.translate(0.02, 1.9, 0); parts.push(paint(band, hex(0x202020)));
  return mergeGeometries(parts);
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, FOG_D);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1500);
  const eye = new THREE.Vector3(0.6, -7.6, 5); const look = new THREE.Vector3(-2.2, -6.6, -14);
  camera.position.copy(eye); camera.lookAt(look); scene.add(camera);
  const sz = renderer.getSize(new THREE.Vector2());
  const fwd = new THREE.Vector3().subVectors(look, eye).normalize();
  const R = rand(19);
  const near = (x, z) => Math.hypot(x - eye.x, z - eye.z);

  const ter = makeWarpedTerrain({ size: 500, seg: phone ? 260 : 400, a: 0.05, height, color, rough: 0.55, center: [-2, -12] });
  addDetail(ter.material, TER, { bump: 1.4, fade: [3, 30], eps: 0.02 });
  scene.add(ter);
  // no daylight at all: only a trace of ambient so the far scarps keep a silhouette
  scene.add(new THREE.HemisphereLight(0x10243a, 0x000000, 0.35));

  // pillows of lava: rounded lobes with the same cracked glassy rind
  const pillow = new THREE.SphereGeometry(1, 20, 14); { const p = pillow.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.3 + 3, v.y * 1.3, v.z * 1.3, 3); v.multiplyScalar(0.85 + 0.35 * n); if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3; p.setXYZ(i, v.x, v.y, v.z); }
    pillow.computeVertexNormals(); }
  const pilMat = new THREE.MeshStandardMaterial({ color: 0x4a484e, roughness: 0.35, metalness: 0.05 });
  addDetail(pilMat, TER, { bump: 1.4, fade: [3, 30], eps: 0.02, full3d: true });
  const pil = []; for (let i = 0; i < (phone ? 160 : 340); i++) { const x = (R() - 0.5) * 50, z = 8 - Math.pow(R(), 0.8) * 55;
    if (near(x, z) < 2.6 || Math.abs(x - fiss(z)) < 1.6 || Math.hypot(x - 0.9, z + 2.8) < 1.3) continue; let skip = false; for (const v of VENTS) if (Math.hypot(x - v[0], z - v[1]) < v[3] * 2.4) skip = true; if (skip) continue;
    const s = 0.35 + Math.pow(R(), 2) * 0.9; pil.push({ x, y: height(x, z) + s * 0.05, z, sx: s * (1 + R() * 0.6), sy: s * (0.5 + R() * 0.25), sz: s * (1.2 + R() * 0.8), ry: R() * 6.3 }); }
  pil.push({ x: 0.9, y: height(0.9, -2.8), z: -2.8, sx: 0.75, sy: 0.38, sz: 0.95, ry: 0.4 });   // the octopus's pillow
  scene.add(instances(pillow, pilMat, pil, { shadow: !phone }));

  // chimneys, merged into one mesh
  const chim = [], throats = [];
  VENTS.forEach(([x, z, H, rr, ns], i) => { const c = chimney(30 + i, x, z, height(x, z), H, rr, ns); chim.push(c.geo); throats.push(...c.throats); });
  const chMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 });
  addDetail(chMat, CHIMNEY, { bump: 1.2, fade: [3, 28], eps: 0.02, full3d: true });
  const chMesh = new THREE.Mesh(mergeGeometries(chim), chMat); chMesh.castShadow = !phone; chMesh.receiveShadow = true; scene.add(chMesh);
  // sulphide talus: broken chimney pieces around the bases
  const talus = new THREE.DodecahedronGeometry(1, 1); { const p = talus.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.8 + 0.4 * fbm(v.x * 2, v.y * 2, v.z * 2 + 5, 2)); p.setXYZ(i, v.x, v.y, v.z); } talus.computeVertexNormals(); }
  const talusG = paint(talus, hex(0x5a5048));
  const tal = []; VENTS.forEach(([vx, vz, H, rr]) => { for (let k = 0; k < (phone ? 10 : 22); k++) { const a = R() * 6.28, d = rr * (1.4 + R() * 2.2), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d; if (near(x, z) < 2) continue; const s = 0.08 + Math.pow(R(), 2) * 0.35;
    tal.push({ x, y: height(x, z) + s * 0.2, z, s, sy: s * 0.7, rx: R() * 3, ry: R() * 3 }); } });
  scene.add(instances(talusG, chMat, tal, { shadow: false }));

  // the smoke, and a faint glow down in each throat
  const plumeMesh = plumes(throats); scene.add(plumeMesh);
  plumeMesh.material.uniforms.uFwd.value.copy(fwd);

  // tube-worm thickets: around every chimney base and along the fissure's lips
  const lifeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.0 });
  const worms = [wormCluster(1), wormCluster(2)], wl = [[], []];
  VENTS.forEach(([vx, vz, H, rr], i) => { for (let k = 0; k < (phone ? 3 : 5); k++) { const a = R() * 6.28, d = rr * (1.05 + R() * 0.6), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d;
    if (near(x, z) < 2.5) continue; const s = 0.9 + R() * 0.7; wl[k % 2].push({ x, y: height(x, z) - 0.08, z, s, sy: s * (0.8 + R() * 0.5), ry: R() * 6.3 }); } });
  for (let k = 0; k < (phone ? 8 : 16); k++) { const z = 2 - R() * 34, x = fiss(z) + (R() < 0.5 ? -1 : 1) * (0.9 + R() * 0.6); if (near(x, z) < 2.5) continue; const s = 0.6 + R() * 0.6; wl[k % 2].push({ x, y: height(x, z) - 0.06, z, s, ry: R() * 6.3 }); }
  wl[0].push({ x: -2.1, y: height(-2.1, -1.0) - 0.06, z: -1.0, s: 1.25, ry: 0.4 }, { x: -3.4, y: height(-3.4, -2.6) - 0.06, z: -2.6, s: 1.0, ry: 2.1 });   // the nearest thickets, a few metres from the dome
  worms.forEach((g, k) => { const im = instances(g, lifeMat, wl[k], { shadow: !phone }); scene.add(im); });

  // mussel beds and white squat lobsters
  const mussel = new THREE.SphereGeometry(0.045, 8, 5); mussel.scale(0.9, 0.5, 2.2);
  const ml = []; VENTS.forEach(([vx, vz, H, rr]) => { for (let k = 0; k < (phone ? 80 : 180); k++) { const a = R() * 6.28, d = rr * (1.3 + Math.pow(R(), 0.7) * 1.8), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d;
    if (fbm(x * 0.8, z * 0.8, 3, 2) < 0.45) continue; ml.push({ x, y: height(x, z) + 0.01, z, s: 0.8 + R() * 0.6, rx: (R() - 0.5) * 0.8, ry: R() * 6.3, rz: (R() - 0.5) * 0.6 }); } });
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 });
  scene.add(instances(mussel, shellMat, ml, { shadow: false, color: () => new THREE.Color().setRGB(0.32 + R() * 0.12, 0.26 + R() * 0.08, 0.08 + R() * 0.04) }));
  const cl = []; for (let k = 0; k < (phone ? 60 : 120); k++) { const v = VENTS[k % VENTS.length], a = R() * 6.28, d = v[3] * (1.2 + R() * 3), x = v[0] + Math.cos(a) * d, z = v[1] + Math.sin(a) * d;
    if (near(x, z) < 2.2) continue; cl.push({ x, y: height(x, z) + 0.01, z, s: 0.8 + R() * 0.8, ry: R() * 6.3 }); }
  cl.push({ x: 0.2, y: height(0.2, -3.7) + 0.02, z: -3.7, s: 1.8, ry: 0.3 }, { x: 1.9, y: height(1.9, -4.0) + 0.02, z: -4.0, s: 1.5, ry: -0.6 }, { x: -0.6, y: height(-0.6, -4.5) + 0.02, z: -4.5, s: 1.6, ry: 2.6 });
  scene.add(instances(crabGeometry(), lifeMat, cl, { shadow: false }));

  // pale eelpouts resting among the worms
  const eel = fishGeometry({ len: 0.5, depth: 0.07, width: 0.05, tail: 0.04, dorsal: 0.03, fork: 0.0, snout: 0.35, nu: 24, nv: 8,
    pattern: (u, v) => mixc(hex(0xe8d8d0), hex(0xb89890), (v + 1) / 2 * 0.6 + (u > 0.8 ? 0.3 : 0)) });
  const el = [[-1.0, -3.3, 1.2], [-2.4, -4.7, -0.9], [-3.6, -7.4, 0.4], [3.1, -10.8, 2.2], [-0.4, -9.2, -1.6]].map(([x, z, ry]) => ({ x, y: height(x, z) + 0.05, z, s: 1, ry, rz: 0.08 }));
  scene.add(instances(eel, fishMaterial({ rough: 0.4, metal: 0 }), el, { shadow: false }));

  // the octopus on a pillow left of the main chimney, and the anglerfish hanging at the edge of the lamps
  const oc = new THREE.Mesh(octopus(), lifeMat); { const x = 0.9, z = -2.8; oc.position.set(x, height(x, z) + 0.36, z); oc.rotation.y = 0.5; oc.scale.setScalar(1.9); } scene.add(oc);
  const an = angler(); const anMesh = new THREE.Mesh(an.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 }));
  anMesh.position.set(1.7, -6.9, 0.6); anMesh.rotation.set(0.08, 1.95, 0.05); anMesh.scale.setScalar(1.6); scene.add(anMesh);
  anMesh.updateMatrixWorld(); const lure = an.lure.clone().applyMatrix4(anMesh.matrixWorld);
  const jel = new THREE.Mesh(jelly(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, transparent: true, opacity: 0.85 }));
  jel.position.set(-2.6, -5.5, -1.2); jel.rotation.set(0.35, 0, -0.25); jel.scale.setScalar(1.6); scene.add(jel);

  // the survey marker
  const mk = new THREE.Mesh(marker(), lifeMat); { const x = 2.3, z = -2.2; mk.position.set(x, height(x, z), z); mk.rotation.y = 0.35; mk.scale.setScalar(1.3); } scene.add(mk);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = '#e8c020'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 10; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#111'; c.font = 'bold 120px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('V7', w / 2, h / 2 + 8);
    c.globalAlpha = 0.35; c.fillStyle = '#5a3010'; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * h, 6, 6); }) }));
  plate.position.set(0, 0.62, 0.013); mk.add(plate);

  // light: bioluminescence out in the dark, the jellyfish's blue alarm ring, the lure, glow in the throats
  const gl = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; gl.push({ x: jel.position.x + Math.cos(a) * 0.2, y: jel.position.y + 0.02, z: jel.position.z + Math.sin(a) * 0.2, c: 0x3a8cff, s: 0.022, i: 3.0 }); }
  gl.push({ x: lure.x, y: lure.y, z: lure.z, c: 0x9adcff, s: 0.05, i: 2.2 });
  for (let i = 0; i < 26; i++) { const t = i / 25; gl.push({ x: 6 - t * 1.5, y: -1.5 - t * 4.5 + Math.sin(t * 9) * 0.3, z: -11 + t * 2, c: 0x40e0c0, s: 0.016 + 0.01 * (i % 3 === 0), i: 1.2 }); }   // siphonophore chain
  for (let i = 0; i < (phone ? 18 : 34); i++) { const x = (R() - 0.5) * 30, y = -9 + R() * 14, z = 2 - R() * 32; if (near(x, z) < 3) continue; gl.push({ x, y, z, c: R() < 0.7 ? 0x30c8ff : 0x60ffa0, s: 0.006 + R() * 0.01, i: 0.6 + R() * 1.2 }); }
  throats.forEach(t => gl.push({ x: t.x, y: t.y + 0.05, z: t.z, c: 0xff6a20, s: t.r * 0.35, i: 0.5 }));
  scene.add(glowPoints(gl));
  scene.add(litSnow({ count: phone ? 1400 : 3200, center: [eye.x, eye.y + 1, eye.z - 8], box: [16, 10, 22], fwd }));

  const ck = cockpit(camera, { phone, aspect: sz.x / sz.y, depth: 2450, heading: 12, o2: 84, batt: 52, temp: 4, torps: 2, mode: 'deep',
    sonar: [[-0.15, -0.5, 9], [0.2, -0.3, 5], [-0.4, -0.15, 7]], warn: 'VENT 362°C  KEEP 5 m' });
  // the floodlight beams through the water, and shadows from the lamps on PC
  // the lamps' flares on the dome are kept small; a dim red night-light inside the cabin
  ck.group.traverse(o => { if (o.isMesh && o.material.uniforms && o.material.uniforms.uSpikes) { o.scale.setScalar(0.32); o.material.uniforms.uSpikes.value = 0.12; } });
  const night = new THREE.PointLight(0xff3018, 0.5, 1.6, 2); night.position.set(0, -0.3, -0.3); ck.group.add(night);
  const spill = new THREE.PointLight(0xc8d8ff, 1.2, 1.7, 2); spill.position.set(0, 0.0, -1.75); ck.group.add(spill);   // lamp light scattered back onto the arm and pods
  for (const { pod, light } of ck.lamps) {
    const b = beamCone({ length: 24, angle: 0.5, color: 0xd8e8ff, strength: 0.2, density: 0.08 });
    b.position.copy(light.position); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), light.target.position.clone().sub(light.position).normalize());
    ck.group.add(b);
    light.intensity = 16; light.decay = 1.0; light.distance = 60; light.angle = 0.78; light.penumbra = 0.45;
    light.target.position.set(Math.sign(light.position.x) * 3.2, light.position.y - 3.0, light.target.position.z);
    if (!phone) { light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03; light.shadow.camera.near = 0.5; light.shadow.camera.far = 45; }
  }

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(waterDome({ top: new THREE.Color().setRGB(0.004, 0.012, 0.022), mid: FOG, bottom: new THREE.Color(0, 0, 0), window: 0 }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.6, radius: 0.5, threshold: 0.9 }, exposure: 1.1 };
}
export { height as ground };
