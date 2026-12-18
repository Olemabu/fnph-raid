// Corals, sponges and sea creatures for the underwater panoramas. All geometry is built here from scratch, with colours
// baked per vertex so each kind costs one instanced draw. Reference: photographs of Indo-Pacific and Caribbean reefs
// (branching and table Acropora, brain corals, gorgonian sea fans, tube and barrel sponges, giant clams, anemones),
// and of the reef fish and green turtles that live on them. Shapes are generic natural forms, not copied from any game.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, noise3, fbm, smooth, mixc, addDetail, mergeGroup } from './lib.js';
import { canvasTex } from './veg.js';

const paint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i), i); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const clean = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };

// ---------- branching coral (staghorn / bushy Acropora): forked tapering branches, pale growing tips ----------
export function branchCoral({ seed = 1, levels = 4, spread = 0.55, len = 0.45, thick = 0.05, base = 0xa08a60, tip = 0xd8d0f0, bushy = 0.5, radial = 6 }) {
  const r = rand(seed), parts = [], B = lin(base), T = lin(tip);
  const grow = (p, dir, l, t, lev) => {
    const end = p.clone().addScaledVector(dir, l);
    const g = new THREE.CylinderGeometry(t * 0.72, t, l, radial, 2, true); g.translate(0, l / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.applyQuaternion(q); g.translate(p.x, p.y, p.z);
    const h0 = 1 - lev / levels;
    paint(g, (x, y, z) => { const k = smooth(0.5, 1.0, 1 - (lev - (y - p.y) / Math.max(l, 1e-3) * 0) / levels); return mixc(B, T, Math.pow(1 - h0, 1.5) * 0.9); });
    parts.push(clean(g));
    if (lev >= levels) { const cap = new THREE.SphereGeometry(t * 0.72, radial, 3); cap.translate(end.x, end.y, end.z); paint(cap, () => mixc(T, [1, 1, 1], 0.25)); parts.push(clean(cap)); return; }
    const n = 2 + (r() < bushy ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * 2 * spread, (r() - 0.2) * spread * 0.6, (r() - 0.5) * 2 * spread)).normalize();
      if (d.y < 0.15) d.y = 0.15, d.normalize();
      grow(end, d, l * (0.72 + r() * 0.2), t * 0.72, lev + 1);
    }
  };
  for (let k = 0; k < 3; k++) grow(new THREE.Vector3((r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1), new THREE.Vector3((r() - 0.5) * 0.6, 1, (r() - 0.5) * 0.6).normalize(), len, thick, 1);
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
// corallites: tiny cups all over the branches, and a paler band on the youngest growth
export function coralMaterial({ rough = 0.75 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
  addDetail(m, /* glsl */`
    float detailH(vec3 wp){ float v = vnoise(wp * 90.0); return -smoothstep(0.62, 0.8, v) * 0.004 + (vnoise(wp * 30.0) - 0.5) * 0.003; }
    vec3 detailC(vec3 wp, vec3 base){ float v = vnoise(wp * 90.0); vec3 c = base * (0.85 + 0.25 * vnoise(wp * 14.0)); c = mix(c, c * 0.55, smoothstep(0.62, 0.8, v)); return c; }`, { bump: 1.0, fade: [1, 10], eps: 0.003, full3d: true });
  return m;
}

// ---------- brain coral: a squat dome; the maze of ridges and valleys is drawn per pixel ----------
export function brainGeometry(seed = 3) {
  let g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.12 * (fbm(x * 1.6 + seed, y * 1.6, z * 1.6, 3) - 0.5) * 2; p.setXYZ(i, x * k, Math.max(y * 0.75 * k - 0.05, -0.1), z * k); }
  g.computeVertexNormals(); return g;
}
export function brainMaterial(color = 0x9c9450) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  addDetail(m, /* glsl */`
    float maze(vec3 wp){ vec3 q = wp * 3.2; float f = vnoise(q) * 0.6 + vnoise(q * 2.1 + 3.0) * 0.4; return abs(fract(f * 7.0) - 0.5) * 2.0; }   // isolines of noise make meandering ridges
    float detailH(vec3 wp){ return smoothstep(0.15, 0.6, maze(wp)) * 0.035; }
    vec3 detailC(vec3 wp, vec3 base){ float m = maze(wp); vec3 ridge = base * 1.15, valley = base * vec3(0.45, 0.5, 0.42);
      vec3 c = mix(valley, ridge, smoothstep(0.1, 0.65, m)); c = mix(c, c * vec3(1.0, 0.95, 0.7), smoothstep(0.5, 0.8, vnoise(wp * 1.3)) * 0.5); return c; }`, { bump: 1.6, fade: [2, 18], eps: 0.008, full3d: true });
  return m;
}

// ---------- table coral: a wide flat plate of fine radiating branches on a short stout stalk ----------
export function tableGeometry(seed = 5) {
  const r = rand(seed), parts = [];
  const plate = new THREE.CircleGeometry(1, 48, 0, Math.PI * 2); plate.rotateX(-Math.PI / 2);
  const tiers = [[0.55, 1, 0], [0.42, 0.7, 0.9]];
  for (const [y, s, rot] of tiers) {
    const g = new THREE.CylinderGeometry(s, s * 0.92, 0.06, 64, 6, false);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / s, a = Math.atan2(z, x);
      const lobe = 1 + 0.08 * Math.sin(a * 5 + rot + seed) + 0.05 * Math.sin(a * 13 + seed);
      p.setXYZ(i, x * lobe, p.getY(i) + y + d * d * 0.08 * s + 0.015 * Math.sin(a * 60) * d, z * lobe); }
    paint(g, (x, yy, z) => { const d = Math.hypot(x, z) / s; return mixc(lin(0x8a8a58), lin(0xc8d4b0), smooth(0.7, 1.0, d)); });
    parts.push(clean(g));
    const stalk = new THREE.CylinderGeometry(0.08 * s, 0.15 * s, y, 10); stalk.translate((r() - 0.5) * 0.1, y / 2, (r() - 0.5) * 0.1); paint(stalk, () => lin(0x6a6040)); parts.push(clean(stalk));
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

// ---------- sea fan: a flat lacy net of branches drawn on a card, gently cupped into the current ----------
export function fanTexture(seed = 7, color = '#a8305a') {
  const r = rand(seed);
  return canvasTex(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineCap = 'round'; c.strokeStyle = color;
    const branch = (x, y, a, l, t, lev) => { if (lev > 7 || l < 4) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
      c.lineWidth = t; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + x2) / 2 + (r() - 0.5) * l * 0.3, (y + y2) / 2, x2, y2); c.stroke();
      branch(x2, y2, a - 0.25 - r() * 0.3, l * 0.82, t * 0.75, lev + 1); branch(x2, y2, a + 0.25 + r() * 0.3, l * 0.82, t * 0.75, lev + 1); if (r() < 0.3) branch(x2, y2, a + (r() - 0.5) * 0.2, l * 0.8, t * 0.7, lev + 1); };
    branch(w / 2, h - 4, -Math.PI / 2, 80, 14, 0);
    // the fine mesh between the branches
    c.globalAlpha = 0.75; c.lineWidth = 1.4;
    for (let i = 0; i < 1800; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.5, d = 40 + r() * 220, x = w / 2 + Math.cos(a) * d * 1.05, y = h - 4 + Math.sin(a) * d * 0.95;
      const b = a + Math.PI / 2 + (r() - 0.5) * 0.6, l = 6 + r() * 12; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#f0e0f0'; for (let i = 0; i < 900; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.5, d = 40 + r() * 230; c.fillRect(w / 2 + Math.cos(a) * d - 1, h - 4 + Math.sin(a) * d - 1, 2, 2); }   // white polyps
  });
}
export function fanGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 8, 8); g.translate(0, 0.5, 0);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.15 * Math.pow(p.getX(i) * 2, 2) + 0.06 * p.getY(i));
  g.computeVertexNormals(); return g;
}

// ---------- tube sponges: a cluster of hollow tubes with thick rims, dark inside ----------
export function tubeSpongeGeometry(seed = 9, color = 0xc86a20) {
  const r = rand(seed), parts = [], C = lin(color);
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const h = 0.5 + r() * 0.9, rad = 0.06 + r() * 0.05, a = r() * 6.28, lean = 0.15 + r() * 0.2;
    const out = new THREE.CylinderGeometry(rad * 1.1, rad * 0.8, h, 14, 6, true); out.translate(0, h / 2, 0);
    const inn = new THREE.CylinderGeometry(rad * 0.8, rad * 0.6, h * 0.98, 14, 1, true); inn.translate(0, h / 2, 0); inn.scale(-1, 1, 1);
    const rim = new THREE.TorusGeometry(rad * 0.95, rad * 0.16, 6, 16); rim.rotateX(Math.PI / 2); rim.translate(0, h, 0);
    for (const [g, f] of [[out, (x, y) => mixc(C.map(v => v * 0.75), C, smooth(0, h, y))], [inn, (x, y) => C.map(v => v * (0.08 + 0.25 * smooth(h * 0.7, h, y)))], [rim, () => mixc(C, [1, 0.9, 0.7], 0.2)]]) {
      g.rotateZ(Math.cos(a) * lean); g.rotateX(Math.sin(a) * lean); g.translate(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08); paint(g, f); parts.push(clean(g)); }
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
// barrel sponge: a big vase with deep vertical ridges and a wide dark mouth
export function barrelSpongeGeometry() {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.45 + 0.3 * Math.sin(t * 2.6) * (1 - t * 0.2), t * 1.2)); }
  const g = new THREE.LatheGeometry(pts, 48); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.09 * Math.pow(Math.abs(Math.sin(a * 9)), 0.5) - 0.05; p.setX(i, x * k); p.setZ(i, z * k); }
  const inn = new THREE.LatheGeometry(pts.map(v => new THREE.Vector2(v.x * 0.8, v.y)), 32); inn.scale(-1, 1, 1);
  paint(g, (x, y) => mixc(lin(0x5a2418), lin(0x8a4028), smooth(0, 1.2, y)));
  paint(inn, (x, y) => lin(0x1a0806).map(v => v * (0.6 + 2.5 * smooth(0.9, 1.2, y))));
  const m = mergeGeometries([clean(g), clean(inn)]); m.computeVertexNormals(); return m;
}

// ---------- anemone: a fleshy column, a ring of long tentacles with pale bulbous tips ----------
export function anemoneGeometry(seed = 11, col = 0xc8b070, tip = 0xf0e8c8) {
  const r = rand(seed), parts = [], C = lin(col), T = lin(tip);
  const col0 = new THREE.CylinderGeometry(0.22, 0.26, 0.14, 20); col0.translate(0, 0.07, 0); paint(col0, () => lin(0x8a3028)); parts.push(clean(col0));
  const n = 130;
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.22, l = 0.18 + r() * 0.12;
    const t = new THREE.CapsuleGeometry(0.014, l, 2, 5); t.translate(0, l / 2, 0);
    const bend = (r() - 0.5) * 0.9 + d * 2.5; t.rotateX(bend); t.rotateY(a); t.translate(Math.cos(a) * d, 0.14, Math.sin(a) * d);
    paint(t, (x, y) => mixc(C, T, smooth(0.14 + l * 0.6, 0.14 + l, y))); parts.push(clean(t)); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

// ---------- giant clam: two heavy fluted shells gaping open, the mantle between them in electric blue and green ----------
export function clamGeometry() {
  const parts = [];
  for (const s of [1, -1]) {
    const g = new THREE.SphereGeometry(0.5, 40, 16, 0, Math.PI, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x);
      const flute = 1 + 0.12 * Math.pow(Math.abs(Math.sin(a * 3)), 0.7); const lip = y < 0.08 ? 1 + 0.12 * Math.sin(a * 6) : 1;
      p.setXYZ(i, x * flute * 1.4, y * 0.9, z * flute * lip * s); }
    g.rotateX(s * 0.25);
    paint(g, (x, y) => mixc(lin(0x8a8070), lin(0xd8d0c0), smooth(0.0, 0.4, y)));
    parts.push(clean(g));
  }
  const mantle = new THREE.PlaneGeometry(1.3, 0.22, 24, 4); mantle.rotateX(-Math.PI / 2); mantle.translate(0, 0.42, 0);
  { const p = mantle.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.42 + 0.04 * Math.sin(x * 14) + 0.02 * Math.sin(z * 40)); p.setZ(i, z * (1 + 0.3 * Math.sin(x * 9))); } }
  paint(mantle, (x, y, z) => { const sp = Math.sin(x * 70) * Math.sin(z * 90) > 0.6 ? 1 : 0; return mixc(mixc(lin(0x1060c0), lin(0x10a080), smooth(-0.5, 0.5, Math.sin(x * 6))), lin(0x60e0f0), sp * 0.8); });
  parts.push(clean(mantle));
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

// ---------- urchin: a black test bristling with long spines ----------
export function urchinGeometry(seed = 13) {
  const r = rand(seed), parts = [];
  const b = new THREE.SphereGeometry(0.1, 12, 8); b.scale(1, 0.7, 1); paint(b, () => lin(0x101014)); parts.push(clean(b));
  for (let i = 0; i < 70; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u); const d = new THREE.Vector3(s * Math.cos(a), Math.abs(u) * 0.9 + 0.1, s * Math.sin(a)).normalize();
    const l = 0.18 + r() * 0.2; const c = new THREE.ConeGeometry(0.008, l, 4); c.translate(0, l / 2 + 0.06, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); paint(c, () => lin(0x16141a)); parts.push(clean(c)); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
// sea star: five tapering arms, knobbly
export function starGeometry(col = 0x2050c0) {
  const shape = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.05 : 0.22; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? shape.lineTo(x, y) : shape.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 2, curveSegments: 3 });
  g.rotateX(-Math.PI / 2); paint(g, () => lin(col)); return clean(g);
}

// ---------- a sea turtle: domed carapace of plates, four flippers, a beaked head ----------
export function turtle() {
  const grp = new THREE.Group();
  const shellG = new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); shellG.scale(0.85, 0.45, 1.1);
  const shell = new THREE.MeshStandardMaterial({ color: 0x5a4a28, roughness: 0.55 });
  addDetail(shell, /* glsl */`
    float scute(vec3 wp, out float id){ vec2 p = wp.xz * 7.0; vec2 c = floor(p); float f1 = 9.0; id = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = c + vec2(float(i), float(j)); vec2 o = g + 0.5 + 0.3 * vec2(hash13(vec3(g, 1.0)) - 0.5, hash13(vec3(g, 2.0)) - 0.5); float d = length(p - o); if (d < f1) { f1 = d; id = hash13(vec3(g, 3.0)); } }
      return f1; }
    float detailH(vec3 wp){ float id; float d = scute(wp, id); return -smoothstep(0.38, 0.5, d) * 0.01; }
    vec3 detailC(vec3 wp, vec3 base){ float id; float d = scute(wp, id);
      vec3 c = mix(base, vec3(0.55, 0.38, 0.16), smoothstep(0.2, 0.0, d) * 0.6) * (0.8 + 0.4 * id);         // radiating amber on each plate
      c = mix(c, vec3(0.1, 0.08, 0.04), smoothstep(0.38, 0.5, d));
      c = mix(c, vec3(0.3, 0.38, 0.22), smoothstep(0.6, 0.8, vnoise(wp * 12.0)) * 0.3);                    // a little algae on the shell
      return c; }`, { bump: 1.5, fade: [1, 20], eps: 0.004, full3d: true });
  grp.add(new THREE.Mesh(shellG, shell));
  const skin = new THREE.MeshStandardMaterial({ color: 0x6a6a4a, roughness: 0.7 });
  addDetail(skin, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ vec2 p = wp.xz * 22.0 + wp.y * 10.0; vec2 f = abs(fract(p) - 0.5); float edge = smoothstep(0.38, 0.5, max(f.x, f.y));
      return mix(base * (0.9 + 0.3 * hash13(floor(vec3(p, 1.0)))), vec3(0.85, 0.82, 0.7), edge * 0.8); }`, { bump: 0, fade: [1, 2] });
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skin); belly.scale.set(0.85, 0.15, 1.1); grp.add(belly);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), skin); head.scale.set(0.9, 0.8, 1.3); head.position.set(0, 0.02, -0.62); grp.add(head);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.15, 12), skin); neck.rotation.x = Math.PI / 2; neck.position.set(0, 0.0, -0.5); grp.add(neck);
  const flip = (len, w) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(w, len * 0.4, w * 0.3, len); sh.quadraticCurveTo(-w * 0.2, len * 0.5, 0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }); g.rotateX(Math.PI / 2); return g; };
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(flip(0.75, 0.22), skin); f.position.set(s * 0.32, -0.02, -0.25); f.rotation.set(0.15, s * (Math.PI / 2 + 0.35), s * 0.3); f.scale.x = s; grp.add(f);
    const b = new THREE.Mesh(flip(0.3, 0.14), skin); b.position.set(s * 0.25, -0.03, 0.45); b.rotation.set(-0.1, s * (Math.PI / 2 - 0.9), 0); b.scale.x = s; grp.add(b);
  }
  return mergeGroup(grp);
}

// ---------- fish species patterns: pattern(u, v, side) for fishGeometry; u nose..tail, v belly..back ----------
const mixF = (a, b, t) => mixc(lin(a), lin(b), Math.max(0, Math.min(1, t)));
export const SPECIES = {
  // small blue-green damselfish that hover in clouds over branching coral
  chromis: (u, v) => { let c = mixF(0x58c8c0, 0x80e0c8, (1 - v) / 2); if (u > 0.92) c = lin(0x50b0b8); if (u < 0.1 && Math.abs(v) < 0.4) c = lin(0x101010); return c; },
  // orange-pink fairy basslets in a swarm along the reef face
  anthias: (u, v) => { let c = mixF(0xff7040, 0xffb070, (1 - v) / 2); if (Math.abs(v - 0.15) < 0.08 && u < 0.4) c = lin(0xd040a0); if (u > 0.95) c = lin(0xffa040); return c; },
  // bright yellow surgeonfish, a white spine near the tail
  tang: (u, v) => { let c = lin(0xf0d010); if (u > 0.78 && u < 0.84 && Math.abs(v) < 0.2) c = lin(0xf8f8f0); if (u < 0.08 && v > 0.1 && v < 0.5) c = lin(0x101010); return c; },
  // butterflyfish: white with a dark bar through the eye, two diagonal bands, a yellow rear
  butterfly: (u, v) => { let c = lin(0xf2f0e6); const d = u + v * 0.15; if ((d > 0.38 && d < 0.44) || (d > 0.58 && d < 0.64)) c = lin(0x202020); if (u > 0.7) c = mixF(0xf2f0e6, 0xf0c020, (u - 0.7) * 6); if (u > 0.08 && u < 0.14) c = lin(0x181818); return c; },
  // parrotfish: blue-green with salmon edging on each scale row, a beak, pink fins
  parrot: (u, v) => { let c = mixF(0x30a890, 0x40c0d0, (v + 1) / 2); if (Math.sin(u * 60) > 0.75) c = mixc(c, lin(0xe09080), 0.5); if (u < 0.06) c = lin(0xd8e0d8); if (u > 0.93 || Math.abs(v) > 0.95) c = lin(0xd06090); return c; },
  // anemonefish: orange with three white bars edged black
  clown: (u, v) => { let c = lin(0xff6a10); for (const b of [0.18, 0.5, 0.82]) { const d = Math.abs(u - b); if (d < 0.05) c = lin(0xfafafa); else if (d < 0.065) c = lin(0x101010); } return c; },
  // grey reef shark: grey back, white belly, dark trailing edge on the tail
  shark: (u, v) => { let c = mixF(0xe8e8e4, 0x6a7478, (v + 0.2) * 1.4); if (u > 0.96) c = lin(0x202428); return c; },
  // kelp-forest fish: a big orange damselfish, and silver-grey surfperch, and rockfish
  garibaldi: (u, v) => { let c = mixF(0xff6a00, 0xff8a20, (1 - v) / 2); if (u < 0.08 && v > 0 && v < 0.5) c = lin(0x101010); return c; },
  perch: (u, v) => { let c = mixF(0xd8dcd8, 0x707a80, (v + 0.4) * 1.2); if (Math.sin(v * 30) > 0.9) c = mixc(c, lin(0xc0b090), 0.5); return c; },
  rockfish: (u, v) => { let c = mixF(0xd06040, 0x803020, (v + 0.4)); if (Math.sin(u * 22 + v * 5) > 0.7) c = mixc(c, lin(0xe0d0b0), 0.4); return c; },
  // wreck fish: grey snappers and a big dusky grouper
  snapper: (u, v) => { let c = mixF(0xd0d4cc, 0x686e60, (v + 0.3) * 1.3); if (Math.abs(v - 0.05) < 0.05 && u > 0.2) c = lin(0xd8c060); return c; },
  grouper: (u, v) => { let c = mixF(0x8a8070, 0x4a4234, (v + 0.6)); if (Math.sin(u * 30 + Math.sin(v * 8) * 2) * Math.sin(v * 12) > 0.45) c = mixc(c, lin(0x2a2418), 0.7); return c; },
  barracuda: (u, v) => { let c = mixF(0xe8ecec, 0x7a8890, (v + 0.2) * 1.4); if (v > -0.1 && Math.sin(u * 40) > 0.6 && u > 0.2 && u < 0.85) c = mixc(c, lin(0x30383c), 0.6); return c; },
};
