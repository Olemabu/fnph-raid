// Heavy assault mecha ("Bulwark-class" R-07) and a tilt-fan gunship, built from hard-surface parts:
// chamfered, layered armour plates over a bare-metal frame, joint hubs ringed with bolts, working pistons,
// cable runs, vents, stencil decals and emissive sensors. Original design.
// Every part is tagged with a material slot and a colour; bake() merges the whole rig into one mesh per slot,
// so the mech and the gunship together cost five draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addDetail, rand } from './lib.js';
import { canvasTex } from './veg.js';

// ---------- colours (linear) ----------
const C = {
  ivory: new THREE.Color(0.66, 0.6, 0.5), ivory2: new THREE.Color(0.56, 0.5, 0.41), red: new THREE.Color(0.42, 0.045, 0.03),
  gun: new THREE.Color(0.07, 0.072, 0.078), gun2: new THREE.Color(0.11, 0.105, 0.1), olive: new THREE.Color(0.1, 0.11, 0.085),
  steel: new THREE.Color(0.3, 0.3, 0.31), dark: new THREE.Color(0.05, 0.05, 0.055), chrome: new THREE.Color(0.85, 0.85, 0.88),
  brass: new THREE.Color(0.55, 0.36, 0.12), rubber: new THREE.Color(0.02, 0.02, 0.02), glass: new THREE.Color(0.015, 0.02, 0.025),
  cyan: new THREE.Color(0.35, 2.6, 3.6), orange: new THREE.Color(3.2, 1.0, 0.22), red2: new THREE.Color(3.0, 0.15, 0.08), white: new THREE.Color(4, 3.8, 3.4),
};

// ---------- geometry ----------
function paint(g, col) {
  if (g.index) g = g.toNonIndexed();
  g.clearGroups();
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
// a chamfered slab with a small bevel, centred; taper scales the top (+y) end, lean pushes the top along z
function slabGeo(w, h, d, { ch = 0.18, taper = 1, taperZ = taper, lean = 0, bevel = 0.018 } = {}) {
  const b = Math.min(bevel, w / 6, h / 6, d / 6), W = w / 2 - b, H = h / 2 - b, c = Math.min(ch * Math.min(w, h), W * 0.9, H * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-W + c, -H); s.lineTo(W - c, -H); s.lineTo(W, -H + c); s.lineTo(W, H - c); s.lineTo(W - c, H); s.lineTo(-W + c, H); s.lineTo(-W, H - c); s.lineTo(-W, -H + c); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  if (taper !== 1 || taperZ !== 1 || lean) { const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h + 0.5; p.setX(i, p.getX(i) * (1 + (taper - 1) * t)); p.setZ(i, p.getZ(i) * (1 + (taperZ - 1) * t) + lean * t); }
    g.computeVertexNormals(); }
  return g;
}
const cylGeo = (r0, r1, h, seg = 16, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);

export class Rig {
  constructor({ lod = 1, seed = 7 } = {}) { this.root = new THREE.Group(); this.lod = lod; this.R = rand(seed); }
  joint(parent, x, y, z, rx = 0, ry = 0, rz = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); parent.add(g); return g; }
  put(parent, geo, slot, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(paint(geo, col)); m.userData.slot = slot; m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; }
  slab(parent, w, h, d, slot, col, pos = [0, 0, 0], rot = [0, 0, 0], o = {}) { return this.put(parent, slabGeo(w, h, d, o), slot, col, ...pos, ...rot); }
  // an armour plate with a raised inset panel and, optionally, a strip of contrasting paint; the layering is what reads as "machined"
  plate(parent, w, h, d, col, pos, rot = [0, 0, 0], o = {}) {
    const g = this.joint(parent, ...pos, ...rot);
    this.slab(g, w, h, d, 'paint', col, [0, 0, 0], [0, 0, 0], o);
    if (o.inset !== false && w > 0.25 && h > 0.25) this.slab(g, w * (o.iw ?? 0.62), h * (o.ih ?? 0.55), 0.06, 'paint', o.insetCol || col.clone().multiplyScalar(0.72), [w * (o.ix ?? 0), h * (o.iy ?? 0.05), -d / 2 - 0.02], [0, 0, 0], { ch: 0.22, taper: o.taper ?? 1 });
    if (o.stripe) this.slab(g, w * 0.92, Math.min(0.09, h * 0.12), 0.03, 'paint', o.stripe, [0, h * 0.36, -d / 2 - 0.012], [0, 0, 0], { ch: 0, bevel: 0.005 });
    if (o.bolts) this.boltRow(g, [-w * 0.4, -h * 0.42, -d / 2 - 0.01], [w * 0.4, -h * 0.42, -d / 2 - 0.01], o.bolts, 'z');
    return g;
  }
  hub(parent, r, w, pos, axis = 'x') {           // a joint: drum, bolt ring, cap, bare axle
    const g = this.joint(parent, ...pos); const rot = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    const h = this.joint(g, 0, 0, 0, ...rot);
    this.put(h, cylGeo(r, r, w, 20), 'metal', C.gun);
    for (const s of [-1, 1]) { this.put(h, cylGeo(r * 0.78, r * 0.86, 0.06, 20), 'metal', C.steel, 0, s * (w / 2 + 0.03), 0);
      this.put(h, cylGeo(r * 0.32, r * 0.32, 0.08, 12), 'metal', C.chrome, 0, s * (w / 2 + 0.07), 0);
      const n = this.lod > 0.6 ? 8 : 0; for (let k = 0; k < n; k++) { const a = k / n * 6.283; this.put(h, cylGeo(0.022, 0.022, 0.04, 6), 'metal', C.chrome, Math.cos(a) * r * 0.62, s * (w / 2 + 0.07), Math.sin(a) * r * 0.62); } }
    return g;
  }
  boltRow(parent, a, b, n, face = 'z') {
    if (this.lod < 0.6) return; const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    for (let i = 0; i < n; i++) { const p = A.clone().lerp(B, n > 1 ? i / (n - 1) : 0.5); const rot = face === 'z' ? [Math.PI / 2, 0, 0] : face === 'x' ? [0, 0, Math.PI / 2] : [0, 0, 0];
      this.put(parent, cylGeo(0.028, 0.028, 0.035, 6), 'metal', C.steel, p.x, p.y, p.z, ...rot); }
  }
  // a hydraulic ram between two points in parent space: sleeve, chrome rod, end eyes, a hose
  piston(parent, a, b, r = 0.07) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const g = new THREE.Group(); g.position.copy(A); g.quaternion.copy(q); parent.add(g);
    this.put(g, cylGeo(r, r, L * 0.55, 12), 'metal', C.gun, 0, L * 0.275, 0);
    this.put(g, cylGeo(r * 1.18, r * 1.18, 0.07, 12), 'metal', C.steel, 0, L * 0.55, 0);
    this.put(g, cylGeo(r * 0.52, r * 0.52, L * 0.5, 10), 'metal', C.chrome, 0, L * 0.72, 0);
    for (const y of [0, L]) this.put(g, cylGeo(r * 0.9, r * 0.9, r * 1.6, 10), 'metal', C.steel, 0, y, 0, 0, 0, Math.PI / 2);
    if (this.lod > 0.6) this.put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(r * 1.1, L * 0.1, 0), new THREE.Vector3(r * 2.2, L * 0.3, r), new THREE.Vector3(r * 1.1, L * 0.5, 0)]), 8, r * 0.28, 5), 'metal', C.rubber);
    return g;
  }
  cable(parent, pts, r = 0.035, col = C.rubber) {
    return this.put(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), Math.round(10 + 14 * this.lod), r, this.lod > 0.6 ? 6 : 4), 'metal', col);
  }
  vents(parent, w, h, n, pos, rot = [0, 0, 0], glow = null) {   // a louvred vent: frame, slats, optional heat glow behind
    const g = this.joint(parent, ...pos, ...rot);
    this.slab(g, w, h, 0.08, 'metal', C.dark, [0, 0, 0.02], [0, 0, 0], { ch: 0.1 });
    if (glow) this.put(g, new THREE.PlaneGeometry(w * 0.86, h * 0.8), glow, glow === 'hot' ? C.orange : C.cyan, 0, 0, -0.025);
    for (let i = 0; i < n; i++) this.slab(g, w * 0.92, h / n * 0.45, 0.06, 'metal', C.steel, [0, -h / 2 + (i + 0.5) * h / n, -0.04], [-0.5, 0, 0], { ch: 0, bevel: 0.006 });
    return g;
  }
  decal(parent, region, w, h, pos, rot = [0, 0, 0]) {            // a stencil from the decal sheet (u0, v0, u1, v1)
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, [u0, v0, u1, v1] = region;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const m = this.put(parent, g, 'decal', new THREE.Color(1, 1, 1), ...pos, ...rot); m.rotation.y += Math.PI; return m;   // faces -z (the part's front)
  }
  // merge everything under the root into one mesh per slot, in the root's frame
  bake(materials, { shadow = true } = {}) {
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), by = {};
    this.root.traverse(o => { if (!o.isMesh || !o.userData.slot) return; const g = o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); (by[o.userData.slot] ||= []).push(g); });
    const out = new THREE.Group(); out.position.copy(this.root.position); out.quaternion.copy(this.root.quaternion); out.scale.copy(this.root.scale);
    for (const [slot, gs] of Object.entries(by)) { const m = new THREE.Mesh(mergeGeometries(gs), materials[slot]); m.castShadow = shadow && (slot === 'paint' || slot === 'metal'); m.receiveShadow = slot === 'paint' || slot === 'metal'; out.add(m); }
    return out;
  }
}

// ---------- materials ----------
// painted armour: vertex colour paint, chipped to primer and bare metal in a few places, scratched, sooted from below, scorched
const PAINT = /* glsl */`
  uniform float uBase;
  float detailH(vec3 wp){ float chip = smoothstep(0.71, 0.74, fbm4(wp * 9.0 + 11.0)) * smoothstep(0.5, 0.62, fbm4(wp * 1.7 + 4.0));
    return -chip * 0.004 + fbm4(wp * 30.0) * 0.0006 - smoothstep(0.74, 0.77, vnoise(wp * vec3(55.0, 7.0, 55.0))) * 0.0008; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = base * (0.86 + 0.24 * fbm4(wp * 2.5));
    float chipZone = smoothstep(0.5, 0.62, fbm4(wp * 1.7 + 4.0));
    float chip = smoothstep(0.71, 0.74, fbm4(wp * 9.0 + 11.0)) * chipZone;
    float primer = smoothstep(0.66, 0.71, fbm4(wp * 9.0 + 11.0)) * chipZone;
    c = mix(c, vec3(0.16, 0.09, 0.06), primer * 0.7);                                  // red-brown primer ring around each chip
    c = mix(c, vec3(0.32, 0.32, 0.33), chip);                                          // bare metal
    float scratch = smoothstep(0.74, 0.77, vnoise(wp * vec3(55.0, 7.0, 55.0))) * smoothstep(0.58, 0.72, fbm4(wp * 3.0));
    c = mix(c, vec3(0.38, 0.37, 0.36), scratch * 0.35);
    float streak = smoothstep(0.6, 0.85, fbm4(wp * vec3(4.0, 0.9, 4.0) + 3.0)) * 0.3;   // grime run down the plates
    c *= 1.0 - streak * 0.5;
    float h = wp.y - uBase; c = mix(c * vec3(0.42, 0.33, 0.26), c, smoothstep(0.3, 2.2, h + fbm4(wp * 2.0) * 0.8));   // laterite dust and mud up the legs
    float scorch = smoothstep(0.62, 0.78, fbm4(wp * 0.9 + 21.0)); c = mix(c, c * 0.18, scorch * 0.8);                // burn marks
    return c; }`;
const METAL = /* glsl */`
  float detailH(vec3 wp){ return fbm4(wp * 25.0) * 0.0015; }
  vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.75 + 0.4 * fbm4(wp * 5.0));
    c = mix(c, vec3(0.03, 0.025, 0.02), smoothstep(0.55, 0.75, fbm4(wp * 3.0 + 7.0)) * 0.6);        // oil and soot
    c = mix(c, vec3(0.2, 0.08, 0.03), smoothstep(0.66, 0.8, fbm4(wp * 6.0 + 2.0)) * 0.4);             // rust in the joints
    return c; }`;

export function decalSheet() {
  return canvasTex(1024, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    // [0] unit number, white stencil (0..512 x 0..256)
    c.fillStyle = '#eee6d4'; c.font = 'bold 190px "DejaVu Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('R-07', 256, 132); c.fillStyle = 'rgba(0,0,0,1)'; c.globalCompositeOperation = 'destination-out';
    for (const x of [92, 188, 300, 412]) c.fillRect(x, 30, 9, 200);                         // stencil bridges
    c.globalCompositeOperation = 'source-over';
    // [1] hazard chevrons (512..1024 x 0..128)
    c.save(); c.beginPath(); c.rect(512, 0, 512, 128); c.clip(); c.fillStyle = '#d8a414'; c.fillRect(512, 0, 512, 128); c.fillStyle = '#141210';
    for (let x = 480; x < 1100; x += 64) { c.beginPath(); c.moveTo(x, 128); c.lineTo(x + 32, 128); c.lineTo(x + 96, 0); c.lineTo(x + 64, 0); c.fill(); } c.restore();
    // [2] warning label (512..1024 x 128..256)
    c.fillStyle = '#d8d0b8'; c.fillRect(520, 136, 496, 112); c.fillStyle = '#1a1714'; c.font = 'bold 38px "DejaVu Sans", sans-serif';
    c.fillText('CAUTION', 768, 172); c.font = 'bold 26px "DejaVu Sans", sans-serif'; c.fillText('HIGH PRESSURE HYDRAULICS', 768, 218);
    // [3] FNPH stencil, red (0..512 x 256..384)
    c.fillStyle = '#b0281a'; c.font = 'bold 110px "DejaVu Sans", sans-serif'; c.fillText('FNPH', 256, 324);
    // [4] small serial / NO STEP (512..1024 x 256..384)
    c.fillStyle = '#e8e0cc'; c.font = 'bold 44px "DejaVu Sans Mono", monospace'; c.fillText('NO STEP', 768, 300); c.font = '28px "DejaVu Sans Mono", monospace'; c.fillText('SN 4471-K  BULWARK CLASS', 768, 350);
    // [5] kill tally marks (0..512 x 384..512)
    c.fillStyle = '#eee6d4'; for (let i = 0; i < 14; i++) { const x = 30 + i * 32 + Math.floor(i / 5) * 18; if (i % 5 === 4) { c.save(); c.translate(x - 64, 448); c.rotate(-0.9); c.fillRect(-4, -60, 8, 140); c.restore(); } else c.fillRect(x, 400, 9, 96); }
    // [6] chevron arrow (512..1024 x 384..512)
    c.fillStyle = '#b0281a'; c.beginPath(); c.moveTo(560, 400); c.lineTo(980, 448); c.lineTo(560, 496); c.lineTo(620, 448); c.fill();
  }, { srgb: true });
}
export const DECAL = { unit: [0, 0.5, 0.5, 1], hazard: [0.5, 0.75, 1, 1], caution: [0.5, 0.5, 1, 0.75], fnph: [0, 0.25, 0.5, 0.5], nostep: [0.5, 0.25, 1, 0.5], tally: [0, 0, 0.5, 0.25], arrow: [0.5, 0, 1, 0.25] };

export function mechMaterials(baseY = 0) {
  const paintM = addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.2 }), PAINT, { bump: 1.2, fade: [3, 40], eps: 0.004, full3d: true });
  const prev = paintM.onBeforeCompile; paintM.onBeforeCompile = sh => { prev(sh); sh.uniforms.uBase = { value: baseY }; };
  const metalM = addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.85 }), METAL, { bump: 1, fade: [3, 30], eps: 0.004, full3d: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const hot = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const decal = new THREE.MeshStandardMaterial({ map: decalSheet(), transparent: true, alphaTest: 0.3, roughness: 0.6, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  return { paint: paintM, metal: metalM, glow, hot, decal };
}

// ---------- the mech ----------
// Bulwark R-07: ~9.6 m, front is -z, soles at y = 0. Heroic proportions: a wide wedge chest and stacked pauldrons over a narrow,
// exposed mechanical waist; long legs with reverse-tapered shins and heavy calves; a small recessed head. The gun arm carries a
// six-barrel rotary cannon with an ammo drum; the other arm ends in an armoured three-finger hand; a missile pod rides the back.
export function buildMech(rig, pose = {}) {
  const lod = rig.lod, hi = lod > 0.6, root = rig.root;
  const P = Object.assign({ gunSide: -1, lean: 0.08, twist: 0.12, head: [0.05, -0.22],
    gunArm: [0.42, 0.12, 1.12], offArm: [0.18, 0.22, 0.75], legGun: [0.52, -0.78, 0.26], legOff: [-0.12, -0.42, 0.54] }, pose);
  const body = rig.joint(root, 0, 0, 0), feet = [];

  // ---- legs ----
  const leg = (s, [h, k, a]) => {
    const H = rig.joint(body, s * 1.05, 5.75, 0.1, h, s * 0.05, s * 0.06);
    rig.hub(H, 0.44, 0.72, [0, 0, 0]);
    rig.slab(H, 0.72, 1.95, 0.78, 'metal', C.gun, [0, -1.05, 0.02], [0, 0, 0], { ch: 0.35 });                       // thigh column
    rig.plate(H, 0.98, 1.2, 0.32, C.ivory, [0, -0.72, -0.52], [0.06, 0, 0], { taper: 1.15, iw: 0.55, ih: 0.48, stripe: C.red, bolts: 3 });
    rig.plate(H, 0.86, 0.62, 0.26, C.ivory2, [0, -1.56, -0.48], [-0.14, 0, 0], { taper: 0.82, inset: false });
    rig.plate(H, 0.3, 1.75, 1.08, C.gun2, [s * 0.5, -0.95, 0.02], [0, 0, s * 0.05], { taper: 0.82, iw: 0.5, ih: 0.6, insetCol: C.ivory2 });
    for (const k of [-1, 1]) rig.piston(H, [k * 0.2, -0.3, 0.44], [k * 0.18, -1.9, 0.4], 0.085);
    if (hi) rig.cable(H, [[-s * 0.3, -0.1, 0.3], [-s * 0.44, -1.0, 0.25], [-s * 0.3, -1.9, 0.3]], 0.045);
    const K = rig.joint(H, 0, -2.12, 0, k, 0, 0);
    rig.hub(K, 0.42, 0.84, [0, 0, 0]);
    const kc = rig.plate(K, 1.0, 0.92, 0.42, C.ivory, [0, 0.12, -0.56], [-0.28, 0, 0], { taper: 0.78, iw: 0.5, ih: 0.4, iy: 0.12, insetCol: C.red });
    rig.decal(kc, DECAL.hazard, 0.56, 0.13, [0, -0.3, -0.22]);
    rig.slab(K, 0.66, 2.5, 0.72, 'metal', C.gun, [0, -1.35, 0.05], [0, 0, 0], { ch: 0.3 });                           // shin column
    const sh = rig.plate(K, 1.22, 2.25, 0.42, C.ivory, [0, -1.5, -0.52], [0.05, 0, 0], { taper: 0.7, iw: 0.48, ih: 0.4, iy: 0.22, bolts: 4 });
    if (s === P.gunSide) rig.decal(sh, DECAL.unit, 0.62, 0.31, [0, -0.45, -0.22]);
    rig.plate(K, 1.08, 0.62, 0.2, C.red, [0, -2.35, -0.76], [0.1, 0, 0], { taper: 0.92, inset: false });
    rig.plate(K, 1.22, 1.7, 0.72, C.gun2, [0, -1.75, 0.5], [-0.06, Math.PI, 0], { taper: 0.68, iw: 0.55, ih: 0.5, insetCol: C.ivory2 });   // calf
    if (hi) rig.vents(K, 0.62, 0.55, 5, [0, -1.55, 0.88], [0, Math.PI, 0], 'hot');
    for (const k of [-1, 1]) rig.plate(K, 0.24, 1.95, 1.12, k === s ? C.ivory2 : C.gun2, [k * 0.62, -1.5, 0.02], [0, 0, k * 0.04], { taper: 0.78, inset: false });
    for (const k of [-1, 1]) rig.piston(K, [k * 0.26, -0.3, 0.42], [k * 0.3, -2.5, 0.36], 0.09);
    const A = rig.joint(K, 0, -2.78, 0, a, 0, 0);
    rig.hub(A, 0.36, 0.92, [0, 0, 0]);
    rig.slab(A, 1.3, 0.32, 2.0, 'metal', C.gun, [0, -0.56, -0.3], [0, 0, 0], { ch: 0.25 });                           // sole
    rig.slab(A, 1.12, 0.4, 1.25, 'paint', C.ivory2, [0, -0.28, -0.35], [0.12, 0, 0], { ch: 0.3, taper: 0.7 });         // instep
    for (const t of [-1, 1]) { const T = rig.joint(A, t * 0.34, -0.5, -1.2);
      rig.slab(T, 0.5, 0.36, 0.95, 'paint', C.ivory, [0, 0, -0.42], [0, 0, 0], { ch: 0.32, taper: 0.8 });
      rig.slab(T, 0.44, 0.14, 0.26, 'metal', C.steel, [0, -0.13, -0.92], [0.2, 0, 0], { ch: 0.3 }); }
    rig.slab(A, 0.6, 0.38, 0.85, 'metal', C.gun2, [0, -0.5, 0.85], [-0.22, 0, 0], { ch: 0.3, taper: 0.8 });            // heel spur
    for (const k of [-1, 1]) rig.plate(A, 0.18, 0.7, 0.9, C.gun2, [k * 0.58, -0.08, 0], [0, 0, k * 0.15], { inset: false, taper: 0.6 });
    feet.push(A);
  };
  leg(P.gunSide, P.legGun); leg(-P.gunSide, P.legOff);

  // ---- pelvis and skirts ----
  const Pv = rig.joint(body, 0, 5.9, 0.1);
  rig.slab(Pv, 1.95, 0.8, 1.35, 'metal', C.gun, [0, 0, 0], [0, 0, 0], { ch: 0.3, taper: 1.2 });
  rig.plate(Pv, 0.92, 0.95, 0.36, C.ivory, [0, -0.22, -0.66], [0.12, 0, 0], { taper: 1.35, insetCol: C.red, iw: 0.42, ih: 0.34 });
  for (const s of [-1, 1]) {
    rig.plate(Pv, 0.95, 1.15, 0.22, C.ivory2, [s * 1.08, -0.3, -0.25], [0.05, s * 0.5, s * 0.22], { taper: 1.22, stripe: C.red, iw: 0.5, ih: 0.45 });
    rig.plate(Pv, 0.8, 0.95, 0.2, C.gun2, [s * 0.55, -0.25, 0.72], [-0.08, Math.PI, 0], { taper: 1.2, inset: false });
  }

  // ---- waist: bare machinery ----
  const W = rig.joint(Pv, 0, 0.42, 0, P.lean, P.twist, 0);
  for (let i = 0; i < 4; i++) rig.slab(W, 1.05 + i * 0.1, 0.16, 0.95, 'metal', i % 2 ? C.steel : C.gun2, [0, 0.12 + i * 0.22, 0.08], [0, 0, 0], { ch: 0.3 });
  rig.put(W, cylGeo(0.2, 0.2, 1.05, 12), 'metal', C.chrome, 0, 0.5, 0.45);
  for (const s of [-1, 1]) { rig.piston(W, [s * 0.58, 0.0, -0.25], [s * 0.78, 0.98, -0.32], 0.075); rig.piston(W, [s * 0.5, 0.0, 0.35], [s * 0.7, 0.98, 0.42], 0.07);
    if (hi) rig.cable(W, [[s * 0.25, -0.05, -0.48], [s * 0.42, 0.5, -0.62], [s * 0.3, 1.0, -0.55]], 0.05, s < 0 ? C.rubber : C.red); }
  rig.plate(W, 0.72, 0.55, 0.24, C.gun2, [0, 0.48, -0.55], [0.08, 0, 0], { inset: false, taper: 1.2 });

  // ---- chest ----
  const Ch = rig.joint(W, 0, 1.0, 0);
  rig.slab(Ch, 2.2, 1.85, 1.6, 'metal', C.gun, [0, 0.92, 0.1], [0, 0, 0], { ch: 0.2, taper: 1.35 });
  for (const s of [-1, 1]) {
    const pp = rig.plate(Ch, 1.38, 1.28, 0.4, C.ivory, [s * 0.74, 1.18, -0.8], [0.14, s * -0.3, s * 0.07], { taper: 1.2, iw: 0.56, ih: 0.44, iy: 0.12, stripe: C.red, bolts: 3 });
    if (s === -P.gunSide) rig.decal(pp, DECAL.fnph, 0.74, 0.19, [0, -0.36, -0.215]);
    for (let i = 0; i < 3; i++) rig.slab(Ch, 0.82 - i * 0.12, 0.15, 0.42, 'paint', i === 1 ? C.gun2 : C.ivory2, [s * 0.62, 0.38 - i * 0.17, -0.62 + i * 0.04], [0.1, s * -0.25, 0], { ch: 0.4 });
    rig.plate(Ch, 0.82, 0.55, 0.3, C.gun2, [s * 0.62, 1.98, -0.42], [0.55, s * -0.35, s * 0.32], { inset: false, taper: 0.8 });   // collar
    if (hi) rig.vents(Ch, 0.5, 0.65, 4, [s * 1.38, 0.9, -0.2], [0, s * -1.2, 0], 'hot');
  }
  rig.slab(Ch, 0.56, 1.5, 0.5, 'paint', C.gun2, [0, 1.0, -0.88], [0.12, 0, 0], { taper: 1.35, ch: 0.3 });                // keel
  rig.put(Ch, cylGeo(0.25, 0.25, 0.08, 24), 'glow', C.cyan, 0, 0.82, -1.15, Math.PI / 2 + 0.12, 0, 0);                 // reactor
  rig.put(Ch, new THREE.TorusGeometry(0.29, 0.05, 8, 24), 'metal', C.steel, 0, 0.82, -1.17, 0.12, 0, 0);
  for (const x of [-0.12, 0, 0.12]) rig.slab(Ch, 0.035, 0.52, 0.04, 'metal', C.gun, [x, 0.82, -1.2], [0.12, 0, 0], { ch: 0, bevel: 0.006 });
  // back pack: exhaust stacks, vents, antenna
  rig.slab(Ch, 1.85, 1.75, 0.95, 'paint', C.gun2, [0, 1.1, 1.12], [-0.05, 0, 0], { taper: 0.88, ch: 0.25 });
  for (const s of [-1, 1]) { rig.put(Ch, cylGeo(0.2, 0.25, 1.7, 14), 'metal', C.gun, s * 0.55, 2.05, 1.45, -0.18, 0, s * 0.06);
    rig.put(Ch, cylGeo(0.17, 0.17, 0.06, 14, true), 'hot', C.orange, s * 0.55 + s * 0.05, 2.9, 1.3, -0.18, 0, s * 0.06); }
  if (hi) rig.vents(Ch, 1.0, 0.5, 5, [0, 0.65, 1.6], [0, Math.PI, 0], 'hot');
  rig.decal(Ch, DECAL.caution, 0.9, 0.22, [0, 1.35, 1.6], [0, Math.PI, 0]);
  rig.put(Ch, cylGeo(0.012, 0.02, 1.6, 4), 'metal', C.steel, 0.45 * P.gunSide, 2.9, 1.2, -0.2, 0, 0);

  // ---- head: small, recessed into the collar ----
  const Hd = rig.joint(Ch, 0, 2.02, -0.32, ...P.head, 0); Hd.scale.setScalar(1.3);
  rig.put(Hd, cylGeo(0.22, 0.26, 0.45, 12), 'metal', C.gun2, 0, 0.0, 0.05);
  rig.slab(Hd, 0.74, 0.6, 0.82, 'paint', C.ivory, [0, 0.38, 0], [0, 0, 0], { ch: 0.32, taper: 0.8 });
  rig.slab(Hd, 0.52, 0.34, 0.18, 'metal', C.gun, [0, 0.2, -0.43], [0.18, 0, 0], { taper: 1.45, ch: 0.25 });          // faceplate
  rig.slab(Hd, 0.58, 0.075, 0.06, 'glow', C.cyan, [0, 0.44, -0.43], [0, 0, 0], { ch: 0, bevel: 0.004 });             // visor slit
  rig.slab(Hd, 0.84, 0.15, 0.36, 'paint', C.ivory, [0, 0.56, -0.3], [-0.28, 0, 0], { ch: 0.4 });                    // brow
  if (hi) for (let i = 0; i < 4; i++) rig.slab(Hd, 0.3, 0.025, 0.04, 'metal', C.dark, [0, 0.14 + i * 0.05, -0.52], [0.18, 0, 0], { ch: 0, bevel: 0.004 });
  for (const s of [-1, 1]) { rig.put(Hd, cylGeo(0.12, 0.15, 0.2, 12), 'metal', C.gun2, s * 0.43, 0.36, 0.02, 0, 0, Math.PI / 2);
    rig.slab(Hd, 0.06, 0.5, 0.36, 'paint', C.red, [s * 0.38, 0.7, 0.18], [-0.65, 0, s * 0.25], { taper: 0.4, ch: 0.2 }); }
  rig.slab(Hd, 0.07, 0.32, 0.6, 'paint', C.red, [0, 0.74, 0.05], [-0.2, 0, 0], { taper: 0.5, ch: 0.3 });

  // ---- shoulders and arms ----
  const arm = (s, gun) => {
    const S = rig.joint(Ch, s * 1.55, 1.52, 0.15);
    rig.hub(S, 0.46, 0.52, [0, 0, 0]);
    const pd = rig.joint(S, s * 0.22, 0.38, 0, 0, 0, s * -0.32);
    rig.slab(pd, 1.38, 0.5, 1.55, 'paint', C.ivory, [0, 0.16, 0], [0, 0, 0], { ch: 0.3, taper: 0.75, taperZ: 0.85 });
    rig.slab(pd, 1.28, 0.32, 1.48, 'paint', C.gun2, [s * 0.12, -0.18, 0], [0, 0, s * -0.12], { ch: 0.25 });
    rig.slab(pd, 1.18, 0.3, 1.38, 'paint', C.ivory2, [s * 0.24, -0.46, 0], [0, 0, s * -0.22], { ch: 0.25 });
    rig.slab(pd, 0.16, 0.06, 1.3, 'paint', C.red, [s * 0.32, 0.43, 0], [0, 0, 0], { ch: 0 });
    rig.boltRow(pd, [-0.45, 0.25, -0.79], [0.45, 0.25, -0.79], 5);
    const [ax, az, ex] = gun ? P.gunArm : P.offArm;
    const U = rig.joint(S, s * 0.32, -0.12, 0, ax, 0, s * az);
    rig.slab(U, 0.58, 1.55, 0.62, 'metal', C.gun, [0, -0.85, 0], [0, 0, 0], { ch: 0.32 });
    rig.plate(U, 0.3, 1.25, 0.82, C.ivory, [s * 0.38, -0.8, 0], [0, 0, s * 0.04], { taper: 0.85, iw: 0.5, ih: 0.55, bolts: 2 });
    rig.piston(U, [0, -0.25, -0.38], [0, -1.6, -0.36], 0.075);
    const E = rig.joint(U, 0, -1.75, 0, ex, 0, 0);
    rig.hub(E, 0.36, 0.7, [0, 0, 0]);
    if (gun) {
      rig.slab(E, 0.82, 1.2, 0.86, 'paint', C.ivory, [0, -0.6, 0], [0, 0, 0], { ch: 0.25, taper: 1.2 });
      rig.slab(E, 0.98, 1.05, 1.02, 'metal', C.gun, [0, -1.35, 0], [0, 0, 0], { ch: 0.2 });                               // receiver
      rig.plate(E, 0.3, 1.1, 0.95, C.red, [-s * 0.55, -1.3, 0], [0, 0, 0], { inset: false, taper: 0.9 });
      rig.decal(E, DECAL.arrow, 0.5, 0.25, [-s * 0.71, -1.3, 0], [0, -s * Math.PI / 2 + Math.PI, Math.PI / 2]);
      const dr = rig.joint(E, s * 0.78, -1.0, 0.15); dr.scale.setScalar(1.15);
      rig.put(dr, cylGeo(0.58, 0.58, 0.52, 28), 'paint', C.gun2, 0, 0, 0, 0, 0, Math.PI / 2);
      for (const x of [-0.2, 0, 0.2]) rig.put(dr, new THREE.TorusGeometry(0.585, 0.03, 6, 28), 'metal', C.steel, x, 0, 0, 0, Math.PI / 2, 0);
      rig.put(dr, cylGeo(0.2, 0.2, 0.56, 12), 'metal', C.chrome, 0, 0, 0, 0, 0, Math.PI / 2);
      rig.cable(E, [[s * 0.65, -1.45, 0.4], [s * 0.4, -1.75, 0.55], [s * 0.1, -1.85, 0.45]], 0.09, C.brass);
      if (hi) rig.vents(E, 0.6, 0.4, 4, [0, -1.35, 0.52], [0, Math.PI, 0], 'hot');
      const B = rig.joint(E, 0, -1.9, 0); B.scale.setScalar(P.gunScale ?? 1.3);
      rig.put(B, cylGeo(0.36, 0.4, 0.3, 20), 'metal', C.gun2, 0, 0, 0);
      rig.put(B, cylGeo(0.09, 0.09, 2.1, 10), 'metal', C.chrome, 0, -1.05, 0);
      for (let k = 0; k < 6; k++) { const q = k / 6 * 6.283 + 0.3;
        rig.put(B, cylGeo(0.075, 0.075, 2.1, 10), 'metal', C.steel, Math.cos(q) * 0.21, -1.05, Math.sin(q) * 0.21);
        rig.put(B, cylGeo(0.05, 0.05, 0.04, 8, true), 'hot', C.orange, Math.cos(q) * 0.21, -2.11, Math.sin(q) * 0.21); }
      for (const y of [-0.55, -1.45]) rig.put(B, cylGeo(0.34, 0.34, 0.12, 20), 'metal', C.gun, 0, y, 0);
      rig.put(B, cylGeo(0.33, 0.36, 0.3, 20, true), 'metal', C.gun, 0, -1.95, 0);
    } else {
      rig.slab(E, 0.68, 1.4, 0.7, 'metal', C.gun, [0, -0.72, 0], [0, 0, 0], { ch: 0.3 });
      rig.plate(E, 0.95, 1.45, 0.3, C.ivory, [0, -0.75, -0.42], [0.04, 0, 0], { taper: 1.25, stripe: C.red, iw: 0.5, ih: 0.5, bolts: 3 });
      rig.plate(E, 0.28, 1.3, 0.8, C.gun2, [s * 0.42, -0.8, 0], [0, 0, 0], { inset: false, taper: 1.15 });
      rig.decal(E, DECAL.tally, 0.5, 0.25, [0, -1.15, -0.58], [0.04, 0, 0]);
      const Wr = rig.joint(E, 0, -1.55, 0, -0.2, 0, 0);
      rig.slab(Wr, 0.6, 0.45, 0.62, 'metal', C.gun2, [0, -0.2, 0], [0, 0, 0], { ch: 0.3 });
      for (let f = 0; f < 4; f++) { const thumb = f === 3, F = rig.joint(Wr, thumb ? -s * 0.32 : (f - 1) * 0.2, -0.42, thumb ? -0.2 : 0, thumb ? -0.4 : 0.35, 0, thumb ? s * 0.5 : 0);
        let J = F; for (let i = 0; i < 3; i++) { rig.slab(J, 0.15, 0.3, 0.17, i ? 'metal' : 'paint', i ? C.gun : C.ivory2, [0, -0.15, 0], [0, 0, 0], { ch: 0.3 }); J = rig.joint(J, 0, -0.32, 0, 0.45, 0, 0); } }
    }
  };
  arm(P.gunSide, true); arm(-P.gunSide, false);

  // missile pod on the off-side back
  const M = rig.joint(Ch, -P.gunSide * 1.0, 2.35, 0.85, -0.35, 0, -P.gunSide * 0.1);
  rig.slab(M, 1.05, 0.8, 1.3, 'paint', C.gun2, [0, 0, 0], [0, 0, 0], { ch: 0.2 });
  rig.slab(M, 1.1, 0.12, 1.2, 'paint', C.red, [0, 0.42, 0], [0, 0, 0], { ch: 0 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = (i - 1) * 0.3, y = (j - 0.5) * 0.32;
    rig.put(M, cylGeo(0.11, 0.11, 0.06, 12), 'metal', C.dark, x, y, -0.66, Math.PI / 2, 0, 0);
    rig.put(M, new THREE.ConeGeometry(0.09, 0.18, 10), 'paint', C.red, x, y, -0.62, -Math.PI / 2, 0, 0); }
  rig.decal(M, DECAL.nostep, 0.6, 0.15, [0, 0.47, 0], [-Math.PI / 2, 0, 0]);

  // plant the lower sole on y = 0
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); let low = Infinity; rig.feet = [];
  for (const A of feet) for (const z of [-1.25, 0.6]) { const p = new THREE.Vector3(0, -0.72, z).applyMatrix4(A.matrixWorld).applyMatrix4(inv); low = Math.min(low, p.y); }
  body.position.y = -low; root.updateMatrixWorld(true);
  for (const A of feet) rig.feet.push(new THREE.Vector3(0, -0.72, -0.3).applyMatrix4(A.matrixWorld).applyMatrix4(inv));
  return rig;
}

// ---------- the gunship ----------
// a tilt-fan gunship ~15 m long, front is -z: armoured fuselage, glass canopy, stub wings with two ducted fans,
// rocket pods, a chin cannon, a searchlight under the nose, twin tail fins, nav lights. Returns the searchlight's local pose.
export function buildGunship(rig, parent) {
  const g = rig.joint(parent, 0, 0, 0);
  const hull = C.olive, hull2 = new THREE.Color(0.075, 0.08, 0.065);
  rig.slab(g, 2.0, 6.6, 1.7, 'paint', hull, [0, 0, 0], [Math.PI / 2, 0, 0], { ch: 0.28, taper: 0.85, taperZ: 0.8 });
  rig.slab(g, 1.95, 2.4, 1.6, 'paint', hull, [0, -0.1, -4.4], [-Math.PI / 2, 0, 0], { ch: 0.3, taper: 0.5, taperZ: 0.45, lean: 0.25 });  // nose
  rig.slab(g, 1.3, 1.9, 0.7, 'metal', C.glass, [0, 0.62, -3.35], [Math.PI / 2 - 0.42, 0, 0], { ch: 0.35, taper: 0.7 });                // canopy
  rig.slab(g, 0.06, 1.0, 0.04, 'metal', C.gun, [0, 0.83, -3.3], [Math.PI / 2 - 0.42, 0, 0], { ch: 0 });                               // canopy frame
  rig.slab(g, 2.06, 0.1, 5.0, 'paint', C.ivory2, [0, 0.35, 0.4], [0, 0, 0], { ch: 0 });                                             // identification stripe
  rig.slab(g, 1.0, 0.8, 6.0, 'paint', hull2, [0, 0.15, 5.6], [0, 0, 0], { ch: 0.3, taper: 0.7 });                                     // tail boom
  for (const s of [-1, 1]) {
    rig.slab(g, 0.14, 1.9, 1.6, 'paint', hull, [s * 0.75, 1.0, 8.2], [0.3, 0, s * -0.32], { ch: 0.25, taper: 0.6, lean: 0.6 });
    rig.slab(g, 0.12, 0.08, 0.3, 'hot', s < 0 ? C.red2 : C.cyan, [s * 1.12, 1.92, 8.6]);
  }
  rig.slab(g, 3.6, 0.1, 1.0, 'paint', hull2, [0, 0.2, 8.0], [0, 0, 0], { ch: 0.3 });
  // stub wings, pods, fans
  rig.slab(g, 7.6, 0.2, 1.8, 'paint', hull, [0, 0.15, 0.4], [0, 0, 0], { ch: 0.3, taper: 1 });
  for (const s of [-1, 1]) {
    const fan = rig.joint(g, s * 4.2, 0.25, 0.4, -0.35, 0, 0);
    rig.put(fan, new THREE.TorusGeometry(1.25, 0.22, 10, 32), 'paint', hull2, 0, 0, 0, Math.PI / 2, 0, 0);
    rig.put(fan, cylGeo(1.12, 1.12, 0.03, 32), 'metal', C.dark, 0, -0.05, 0);
    rig.put(fan, new THREE.TorusGeometry(1.05, 0.04, 6, 32), 'glow', C.cyan, 0, -0.12, 0, Math.PI / 2, 0, 0);
    rig.put(fan, cylGeo(0.25, 0.32, 0.4, 16), 'metal', C.steel, 0, 0, 0);
    for (let k = 0; k < 4; k++) rig.slab(fan, 2.2, 0.03, 0.06, 'metal', C.steel, [0, 0.02, 0], [0, k * Math.PI / 4, 0], { ch: 0, bevel: 0.004 });
    rig.slab(g, 0.08, 0.06, 0.12, 'hot', s < 0 ? C.red2 : C.cyan, [s * 5.5, 0.25, 0.4]);
    const pod = rig.joint(g, s * 2.3, -0.35, 0.3);
    rig.put(pod, cylGeo(0.36, 0.36, 2.0, 14), 'paint', hull2, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let k = 0; k < 7; k++) { const a = k / 6 * 6.283, r = k ? 0.2 : 0; rig.put(pod, cylGeo(0.07, 0.07, 0.03, 8), 'metal', C.dark, Math.cos(a) * r, Math.sin(a) * r, -1.01, Math.PI / 2, 0, 0); }
    rig.slab(g, 0.16, 0.5, 0.4, 'metal', C.gun, [s * 2.3, -0.05, 0.3]);
  }
  // chin cannon and searchlight
  rig.put(g, new THREE.SphereGeometry(0.42, 16, 12), 'metal', C.gun, 0, -0.95, -3.9);
  for (let k = 0; k < 3; k++) rig.put(g, cylGeo(0.05, 0.05, 1.5, 8), 'metal', C.steel, -0.08 + k * 0.08, -1.0, -4.6, Math.PI / 2 - 0.15, 0, 0);
  const sl = rig.joint(g, 0.55, -0.95, -2.8);
  rig.put(sl, cylGeo(0.3, 0.36, 0.5, 16), 'metal', C.gun, 0, 0, 0);
  rig.put(sl, cylGeo(0.27, 0.27, 0.02, 16), 'glow', C.white, 0, -0.26, 0);
  rig.decal(g, DECAL.fnph, 1.2, 0.3, [1.02, 0.0, -0.8], [0, -Math.PI / 2, 0]);
  rig.decal(g, DECAL.unit, 0.9, 0.45, [-1.02, 0.0, 1.5], [0, Math.PI / 2, 0]);
  return { group: g, light: sl };
}
