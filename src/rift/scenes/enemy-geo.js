// FNPH Raid journey: enemy geometry, taken unchanged from the five enemy studies (Dec 15)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { markDelusion } from './delusion.js';
import { markStalker } from './paranoia.js';
import { markPart, armorPlate } from './mania.js';
import { markWarden } from './warden.js';
export function droneGeometry(quality) {
const parts = [];
const P = (g, mark, tf) => { if (tf) tf(g); parts.push(markDelusion(g.toNonIndexed(), mark)); };
const tub = quality === 'high' ? [6, 24] : [3, 9];
const lo = quality !== 'high';
for (let i = 0; i < 6; i++) {
  const k = i / 5, z = 0.28 - i * 0.12, r = 0.2 * (1 - 0.45 * k) + 0.02;
  for (const side of [-1, 1]) P(new THREE.TorusGeometry(r, 0.016 * (1 - 0.3 * k), ...tub, Math.PI * 0.6), { rib: 0.1 + 0.8 * k, side }, g => {
    if (side > 0) g.rotateZ(-0.1 * Math.PI); else { g.rotateZ(Math.PI * 0.5); }
    g.translate(0, 0.12 - r, z);
  });
}
for (let i = 0; i < 14; i++) {   // spine and tail
  const z = 0.36 - i * 0.085, tail = Math.max(0, i - 7), y = 0.12 - 0.005 * tail * tail;
  const s = 1 - Math.max(0, i - 6) * 0.1;
  P(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.085, lo ? 5 : 7), {}, g => { g.rotateX(Math.PI / 2); g.translate(0, y, z); });
  P(new THREE.BoxGeometry(0.012, 0.06 * s, 0.025), {}, g => g.translate(0, y + 0.04 * s, z));   // dorsal process
}
// skull: long and narrow, heavy brow, two deep glowing sockets, toothed snout
P(new THREE.SphereGeometry(1, lo ? 10 : 16, lo ? 7 : 12), {}, g => { g.scale(0.085, 0.075, 0.15); g.translate(0, 0.1, 0.46); });
P(new THREE.ConeGeometry(0.05, 0.2, 8), {}, g => { g.scale(1, 0.7, 1); g.rotateX(Math.PI / 2); g.translate(0, 0.07, 0.64); });   // snout
P(new THREE.BoxGeometry(0.15, 0.025, 0.05), {}, g => { g.rotateX(0.25); g.translate(0, 0.155, 0.53); });                    // brow ridge
P(new THREE.BoxGeometry(0.07, 0.02, 0.17), {}, g => { g.rotateX(-0.12); g.translate(0, 0.025, 0.58); });                    // jaw
for (let k = 0; k < (lo ? 2 : 4); k++) for (const s of [-1, 1])
  P(new THREE.ConeGeometry(0.006, 0.035, 4), {}, g => { g.rotateX(Math.PI); g.translate(s * (0.025 - k * 0.003), 0.04, 0.62 + k * 0.025); }); // teeth
for (const s of [-1, 1]) {
  P(new THREE.ConeGeometry(0.014, 0.16, 6), {}, g => { g.rotateX(-1.0); g.rotateZ(s * 0.5); g.translate(s * 0.06, 0.18, 0.4); });   // back horns
  P(new THREE.SphereGeometry(0.02, 10, 8), { part: 2 }, g => { g.scale(1, 0.75, 0.6); g.translate(s * 0.042, 0.125, 0.555); });   // socket glow
}
P(new THREE.IcosahedronGeometry(0.075, lo ? 0 : 1), { part: 1 }, g => g.translate(0, 0.0, 0.08));                               // core
// wings: three jointed finger bones per side fanning back, with a rotten torn membrane between them
for (const side of [-1, 1]) {
  const tips = [];
  for (let f = 0; f < 3; f++) {
    const a = 0.1 + f * 0.38, l1 = 0.28, l2 = 0.42 - f * 0.07;
    const root = new THREE.Vector3(side * 0.1, 0.14, 0.14);
    const knuckle = root.clone().add(new THREE.Vector3(side * Math.cos(a) * l1, 0.05, -Math.sin(a) * l1));
    const a2 = a + 0.35;
    const tip = knuckle.clone().add(new THREE.Vector3(side * Math.cos(a2) * l2, -0.04 - f * 0.02, -Math.sin(a2) * l2));
    for (const [p0, p1, r0, r1] of [[root, knuckle, 0.016, 0.011], [knuckle, tip, 0.01, 0.004]]) {
      const d = p1.clone().sub(p0); const L = d.length();
      P(new THREE.CylinderGeometry(r1, r0, L, 6), { part: 3, side }, g => {
        g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(p0.x, p0.y, p0.z);
      });
    }
    if (!lo) P(new THREE.SphereGeometry(0.016, 6, 4), { part: 3, side }, g => g.translate(knuckle.x, knuckle.y, knuckle.z));
    tips.push([root, knuckle, tip]);
  }
  // membrane: triangles root -> finger -> next finger, plus a trailing flap to the ribs
  const v = [];
  for (let f = 0; f < 2; f++) {
    const [r, k1, t1] = tips[f], [, k2, t2] = tips[f + 1];
    v.push(r, k1, k2, k1, t1, k2, k2, t1, t2);
  }
  const [r3, k3, t3] = tips[2]; const flap = new THREE.Vector3(side * 0.16, 0.05, -0.38);
  v.push(r3, k3, flap, k3, t3, flap);
  const mg = new THREE.BufferGeometry().setFromPoints(v); mg.computeVertexNormals();
  mg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v.length * 2), 2));
  parts.push(markDelusion(mg, { part: 4, side }));
}
const geo = mergeGeometries(parts);
  return geo;
}
export function stalkerGeometry(quality, rng) {
const parts = [];
const add = (g, mark, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0) => {
  g.scale(sx, sy, sz); if (rx) g.rotateX(rx); g.translate(x, y, z); parts.push(markStalker(g, mark));
};
const seg = quality === 'high' ? [28, 18] : [18, 12];
add(new THREE.SphereGeometry(1, ...seg), {}, 0, 0.02, 0.22, 0.3, 0.17, 0.38);          // cephalothorax
add(new THREE.SphereGeometry(1, ...seg), {}, 0, 0.0, 0.0, 0.12, 0.1, 0.12);            // pedicel
add(new THREE.SphereGeometry(1, ...seg), { spot: 1 }, 0, 0.2, -0.55, 0.46, 0.38, 0.62, 0.25);  // abdomen, tilted up
add(new THREE.SphereGeometry(1, 12, 8), {}, 0, 0.0, 0.58, 0.16, 0.12, 0.12);           // head lobe
for (const s of [-1, 1]) {
  add(new THREE.ConeGeometry(0.05, 0.26, 8), { fang: 1 }, s * 0.06, -0.12, 0.64, 1, 1, 1, Math.PI * 0.9);   // fangs
  add(new THREE.SphereGeometry(1, 10, 8), { fang: 0.55 }, s * 0.055, -0.07, 0.64, 0.05, 0.09, 0.055); // chelicera base
}
// front eyes: two large, six small, in an arc
const eyes = [[0, 0.07, 0.68, 0.045], [-0.08, 0.1, 0.62, 0.03], [0.08, 0.1, 0.62, 0.03], [-0.15, 0.08, 0.55, 0.022], [0.15, 0.08, 0.55, 0.022], [-0.05, 0.14, 0.58, 0.018], [0.05, 0.14, 0.58, 0.018]];
for (const [x, y, z, r] of eyes) {
  if (x === 0) { for (const s of [-1, 1]) add(new THREE.SphereGeometry(1, 12, 8), { eye: 1, id: rng() }, s * 0.035, y, z, r, r, r); }
  else add(new THREE.SphereGeometry(1, 10, 6), { eye: 1, id: rng() }, x, y, z, r, r, r);
}
// the paranoia: eyes all over the back of the abdomen that open and stare
for (let i = 0; i < 14; i++) {
  const a = (rng() - 0.5) * 1.7, b = 0.25 + rng() * 0.95;
  const d = new THREE.Vector3(Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b) * 0.2 - 0.4 * rng());
  d.normalize();
  const p = new THREE.Vector3(d.x * 0.46, d.y * 0.38, d.z * 0.62).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.25).add(new THREE.Vector3(0, 0.2, -0.55));
  const r = 0.025 + 0.02 * rng();
  add(new THREE.SphereGeometry(1, 10, 6), { eye: 2, id: rng() }, p.x, p.y, p.z, r, r * 0.8, r);
}
// a few dorsal spines on the carapace edge
for (const s of [-1, 1]) for (let k = 0; k < 3; k++)
  add(new THREE.ConeGeometry(0.018, 0.12, 6), {}, s * (0.22 - k * 0.02), 0.1, 0.32 - k * 0.12, 1, 1, 1, -0.5);
const bodyGeo = mergeGeometries(parts);
  return bodyGeo;
}
export function bruteGeometry() {

// --- brute stand-in: plated beast. Angular armour plates over dark hide, vents glowing
// in the seams under the raised front lips of the back plates and in slatted grilles on
// each flank. Everything merged into ONE mesh (one draw), eyes included (they are vents).
// Mythos's model replaces this; the shader only needs ventMask (+ aLocal/aHalf for wear).
function T(g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
}
const parts = [];
const plate = (w, h, d, o, at, mark = {}) => parts.push(T(markPart(armorPlate(w, h, d, o), mark), ...at));
const skin = (g, at) => { g.deleteAttribute('uv'); g.computeVertexNormals(); parts.push(T(markPart(g.index ? g.toNonIndexed() : g, { hide: 1 }), ...at)); };
const vent = (g, at) => { g.deleteAttribute('uv'); parts.push(T(markPart(g.index ? g.toNonIndexed() : g, { vent: 1 }), ...at)); };
const horn = (g, at) => { g.deleteAttribute('uv'); parts.push(T(markPart(g.index ? g.toNonIndexed() : g), ...at)); };

// hide core: shoulder hump (bison-like), barrel torso, neck. Plates are fitted to it.
const hideBlobs = [[0, 1.0, -0.25, 0.68, 0.56, 1.0], [0, 1.12, 0.48, 0.74, 0.62, 0.62], [0, 0.94, 1.02, 0.42, 0.4, 0.45]];
hideBlobs.forEach(([x, y, z, sx, sy, sz]) => skin(new THREE.SphereGeometry(1, 18, 12), [x, y, z, 0, 0, 0, sx, sy, sz]));
const hideHalfW = (z) => Math.max(...hideBlobs.map(([, , cz, sx, , sz]) => { const k = 1 - ((z - cz) / sz) ** 2; return k > 0 ? sx * Math.sqrt(k) : 0; }));
const hideTop = (z) => Math.max(...hideBlobs.map(([, y, cz, , sy, sz]) => { const k = 1 - ((z - cz) / sz) ** 2; return k > 0 ? y + sy * Math.sqrt(k) : -9; }));
// spine: arched plates fitted to the hide, front lip lifted a little so the vent seam
// under it faces forward, toward the player
const spineZ = [0.62, 0.3, -0.02, -0.34, -0.66, -0.98];
spineZ.forEach((z, i) => {
  // elliptical wrap: horizontal radius = hide half-width, vertical squashed to the hide's height
  const top = hideTop(z), R = Math.max(hideHalfW(z), 0.3), arc = 2.2;
  const blob = hideBlobs.reduce((b, h) => (Math.abs(z - h[2]) / h[5] < Math.abs(z - b[2]) / b[5] ? h : b));
  const arcY = Math.min(1, (blob[4] / blob[3]) * 1.05);
  plate(R * arc, 0.15, 0.42, { arc, arcY, segX: 8 }, [0, top + 0.03, z, -0.12, 0, 0], { seam: i > 0 ? 1 : 0 });
  if (i > 0) vent(armorPlate(R * arc * 0.85, 0.05, 0.06, { arc, arcY, segX: 8 }), [0, top - 0.02, z + 0.2, -0.12, 0, 0]);
});
// hump shield: closes the front of the shoulder hump above the neck, faces the player
plate(0.66 * 2.4, 0.16, 0.5, { arc: 2.4, arcY: 0.85, segX: 9 }, [0, 1.62, 0.86, -0.95, 0, 0], { seam: 1 });
plate(0.5 * 2.4, 0.14, 0.42, { arc: 2.4, arcY: 0.85, segX: 8 }, [0, 1.42, 1.02, -1.2, 0, 0]);
// neck collar: two plates wrapped round the neck, angled forward, overlapping the head
[[0.92, -0.25], [1.12, -0.4]].forEach(([z, rx]) => {
  const n = hideBlobs[2], k = Math.max(1 - ((z - n[2]) / n[5]) ** 2, 0.2);
  const R = n[3] * Math.sqrt(k) + 0.03;
  plate(R * 2.6, 0.09, 0.28, { arc: 2.6, arcY: n[4] / n[3], segX: 8 }, [0, n[1] + n[4] * Math.sqrt(k) + 0.04, z, rx, 0, 0]);
});
// tail plates
[[-1.32, 0.55], [-1.52, 0.4], [-1.68, 0.28]].forEach(([z, w], i) =>
  plate(w, 0.08, 0.3, { arc: 1.8, segX: 5 }, [0, 1.12 - i * 0.16, z, 0.3, 0, 0]));
for (const s of [-1, 1]) {
  // pauldron: big angled shoulder plate, slatted vent grille behind it on the flank
  plate(0.8, 0.12, 0.9, { arc: 1.3, segX: 6 }, [s * 0.6, 1.28, 0.55, -0.12, 0, s * -0.85], { seam: 1 });
  plate(0.55, 0.09, 0.5, { arc: 1.0, segX: 4 }, [s * 0.72, 0.98, 0.62, -0.05, 0, s * -1.25]);
  plate(0.08, 0.4, 0.5, { segX: 1 }, [s * 0.66, 1.02, 0.02, 0, 0, s * 0.15]);          // grille frame
  for (let k = 0; k < 4; k++) vent(new THREE.BoxGeometry(0.05, 0.3, 0.05), [s * 0.69, 1.02, -0.15 + k * 0.11, 0, 0, s * 0.15]);
  // haunch plate
  plate(0.7, 0.1, 0.7, { arc: 1.3, segX: 5 }, [s * 0.52, 1.18, -0.82, 0.05, 0, s * -0.7], { seam: 1 });
  // front leg: armoured upper, knee guard, column, broad foot with claws
  plate(0.42, 0.66, 0.46, { taper: -0.25, arc: 0.9, segX: 4 }, [s * 0.6, 0.74, 0.58, 0.05, Math.PI / 2 * s, s * 0.06]);
  plate(0.4, 0.08, 0.32, { arc: 1.2, segX: 4 }, [s * 0.62, 0.42, 0.8, -1.25, 0, 0]);
  plate(0.34, 0.42, 0.36, { segX: 2 }, [s * 0.62, 0.24, 0.62]);
  plate(0.48, 0.12, 0.5, { arc: 0.8, segX: 4 }, [s * 0.62, 0.07, 0.68]);
  for (let c = -1; c <= 1; c++) horn(new THREE.ConeGeometry(0.06, 0.18, 5), [s * 0.62 + c * 0.14, 0.05, 0.95, Math.PI / 2 + 0.5, 0, 0]);
  // rear leg: thick thigh angled back, shin angled forward
  plate(0.44, 0.62, 0.56, { taper: -0.2, segX: 2 }, [s * 0.54, 0.82, -0.86, 0.35, 0, s * 0.05]);
  plate(0.3, 0.5, 0.32, { segX: 2 }, [s * 0.56, 0.3, -0.98, -0.3, 0, 0]);
  plate(0.42, 0.12, 0.44, { arc: 0.8, segX: 4 }, [s * 0.56, 0.07, -0.88]);
  // tusks: forward and out, low on the jaw
  horn(new THREE.ConeGeometry(0.09, 0.62, 6), [s * 0.3, 0.72, 1.62, -1.1, 0, s * -0.5]);
  // eyes: small, deep under the brow, glow with the vents
  vent(new THREE.IcosahedronGeometry(0.05, 1), [s * 0.2, 0.98, 1.62]);
}
// head: low wedge, brow plate, ram plate across the front like a plough
plate(0.7, 0.44, 0.72, { taper: 0.3, segX: 2 }, [0, 0.86, 1.36, 0.3, 0, 0]);          // skull
plate(0.66, 0.24, 0.5, { taper: -0.2, segX: 2 }, [0, 0.62, 1.42, 0.15, 0, 0]);         // heavy jaw
plate(0.74, 0.09, 0.32, { arc: 1.0, segX: 4 }, [0, 1.08, 1.56, 0.25, 0, 0]);           // brow over the eyes
plate(0.82, 0.12, 0.5, { arc: 1.2, segX: 6 }, [0, 0.9, 1.78, -0.75, 0, 0]);            // ram plate
horn(new THREE.ConeGeometry(0.1, 0.46, 6), [0, 1.2, 1.82, -0.6, 0, 0]);
const bruteGeo = mergeGeometries(parts);
  return bruteGeo;
}
export function wraithBodyGeometry() {
const bodyGeo = new THREE.SphereGeometry(0.48, 36, 24);
{
  const p = bodyGeo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 9.0) * Math.sin(v.y * 7.0 + 1.3) * Math.sin(v.z * 8.0 + 0.4);
    v.multiplyScalar(1 + n * 0.07);
    v.y *= v.y > 0 ? 1.25 : 0.7; // hooded top, flatter underside
    p.setXYZ(i, v.x, v.y, v.z);
  }
  bodyGeo.computeVertexNormals();
}
  return bodyGeo;
}
export function wardenGeometry() {
// ---- stand-in hull (Mythos's silhouette replaces this). Ship nose is +z.
function T(g, x, y, z, rx = 0, ry = 0, rz = 0) {
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
}
const parts = [];
const P = (w, h, d, o, at, mark = {}) => parts.push(T(markWarden(armorPlate(w, h, d, o), mark), ...at));
const G = (g, at, mark = {}) => { g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); parts.push(T(markWarden(g, mark), ...at)); };

// main body: a long hull, sloped sides (narrower on top), wedge nose
P(3.4, 1.1, 8.4, { taper: 0.42, segX: 4, segZ: 6 }, [0, 0, -0.6]);
{ // wedge nose: a four-sided pyramid turned flat side down, pointing forward
  const nose = new THREE.ConeGeometry(1, 2.4, 4, 1);
  nose.rotateY(Math.PI / 4); nose.rotateX(Math.PI / 2); nose.scale(2.4, 0.78, 1);
  G(nose, [0, 0.05, 4.8]);
}
// armoured deck: arched plates down the spine
[3.0, 1.6, 0.2, -1.2, -2.6, -4.0].forEach((z, i) => P(2.1 - (i === 0 ? 0.3 : 0), 0.22, 1.32, { arc: 0.9, segX: 7 }, [0, 0.64, z, -0.06, 0, 0]));
// side armour belts on the sloped flanks
for (const s of [-1, 1]) {
  P(0.18, 0.75, 6.0, { segX: 1, segZ: 4 }, [s * 1.47, -0.05, -0.4, 0, 0, s * -0.33]);
  P(1.2, 0.75, 2.0, { segX: 2 }, [s * 1.35, 0.05, -4.3]);                              // engine pods
  G(new THREE.CylinderGeometry(0.5, 0.6, 1.0, 18, 1, true), [s * 1.35, 0.05, -5.75, Math.PI / 2, 0, 0]);
  G(new THREE.TorusGeometry(0.45, 0.09, 8, 28), [s * 1.35, 0.05, -6.25], { kind: 3 });
  G(new THREE.CircleGeometry(0.38, 24), [s * 1.35, 0.05, -6.2, 0, Math.PI, 0], { kind: 3 });
  P(0.12, 0.9, 1.4, { taper: 0.6, segX: 1 }, [s * 0.9, 1.05, -3.6, 0, 0, s * 0.25]);     // tail fins
}
// bridge tower with barred windows (asylum)
P(1.3, 0.9, 1.7, { taper: 0.3, segX: 2 }, [0, 1.15, -2.9]);
P(0.9, 0.13, 0.05, { segX: 1 }, [0, 1.32, -2.03, -0.15, 0, 0], { kind: 2 });
P(0.6, 0.1, 0.05, { segX: 1 }, [0, 1.12, -2.03, -0.15, 0, 0], { kind: 2 });
P(1.5, 0.16, 1.9, { arc: 0.6, segX: 6 }, [0, 1.66, -2.9]);
// ventral keel ribs either side of the belly hatch
for (const s of [-1, 1]) P(0.22, 0.35, 3.6, { segX: 1, taper: 0.4 }, [s * 1.15, -0.72, 0.4, Math.PI, 0, 0]);

// hatches: frame ring (warning band), core, two sliding doors
function hatch(id, centre, normal, w, d) {
  // build in a local frame where the hatch faces -Y, then rotate to the wanted normal
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), normal);
  const M = new THREE.Matrix4().compose(centre, q, new THREE.Vector3(1, 1, 1));
  const add = (g, mark) => parts.push(markWarden(g, mark).applyMatrix4(M));
  const t = 0.16;
  add(T(armorPlate(w + 2 * t, 0.07, t, { segX: 3 }), 0, 0, d / 2 + t / 2), { kind: 5, hatch: id });
  add(T(armorPlate(w + 2 * t, 0.07, t, { segX: 3 }), 0, 0, -d / 2 - t / 2), { kind: 5, hatch: id });
  add(T(armorPlate(t, 0.07, d, { segX: 1 }), w / 2 + t / 2, 0, 0), { kind: 5, hatch: id });
  add(T(armorPlate(t, 0.07, d, { segX: 1 }), -w / 2 - t / 2, 0, 0), { kind: 5, hatch: id });
  add(T(armorPlate(w * 0.98, 0.02, d * 0.98, { segX: 2 }), 0, 0.0, 0), { kind: 1, hatch: id });
  const slideDir = new THREE.Vector3(w / 2, 0, 0).applyQuaternion(q);
  for (const s of [-1, 1])
    add(T(armorPlate(w / 2, 0.05, d, { segX: 1 }), s * w / 4, -0.045, 0),
      { kind: 4, hatch: id, slide: slideDir.clone().multiplyScalar(s).toArray(), out: normal.toArray(), hinge: s > 0 ? 1 : 0 });
}
hatch(0, new THREE.Vector3(0, -0.565, 1.9), new THREE.Vector3(0, -1, 0), 1.5, 1.4);               // belly: the main weak point
hatch(1, new THREE.Vector3(-1.58, -0.05, -1.6), new THREE.Vector3(-0.95, -0.32, 0).normalize(), 0.8, 0.45);
hatch(2, new THREE.Vector3(1.58, -0.05, -1.6), new THREE.Vector3(0.95, -0.32, 0).normalize(), 0.8, 0.45);

const geo = mergeGeometries(parts);
  return geo;
}
