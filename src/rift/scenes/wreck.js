// A Second World War cargo ship on the sand at 34 m, seen from the submersible. Reference: survey photographs and
// dive footage of war-era freighter and escort wrecks: a riveted hull of lapped plating, rows of portholes, a raked
// bow with the anchor still run out on its chain, a deck gun in its round gun tub on the foc'sle, a windlass, cowl
// ventilators, bollards and a broken rail, a foremast with its cargo derricks and a ghost fishing net caught on them,
// an open hatch, and the hull torn open where the ship broke in two, cargo of drums, crates and shell cases spilled on
// the sand. Everything furred with seventy years of growth: sea fans and soft corals on the hull, sponges, rust
// streaks, oysters. Snappers round the bow, a big grouper by the anchor, a barracuda school overhead, a moray eel
// looking out of a porthole. An original ship; the name on her bow is invented.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, smooth, mixc, hex, rand, makeWarpedTerrain, addDetail, mergeGroup } from './lib.js';
import { instances, lightShafts, canvasTex } from './veg.js';
import { cockpit, waterDome, marineSnow, fishGeometry, fishMaterial, schoolList, GLSL_CAUSTIC } from './sub.js';
import { branchCoral, coralMaterial, fanTexture, fanGeometry, tubeSpongeGeometry, barrelSpongeGeometry, anemoneGeometry, SPECIES } from './marine.js';

export const meta = { name: 'Shipwreck, 34 m', id: 'wreck', chapter: 'Underwater' };
const FOG = new THREE.Color().setRGB(0.012, 0.075, 0.1);
const SAND = -38;
// the ship: centreline x, stem (top) at z, runs aft along -z; keel buried in the sand
const XC = -4, Z0 = -9, L = 34, B = 11, D = 8, KEEL = SAND - 1.6;
const sheer = u => D + 2.2 * Math.pow(1 - Math.min(1, u / 30), 2);
const bulw = u => 1.0 * (1 - smooth(11, 13, u));                              // bulwark round the foc'sle
function half(u, h) {
  const rake = 2.6 * (1 - Math.min(1, h / D));                                 // the stem rakes forward toward the deck
  const e = (u - rake) / (10 + 5 * Math.min(1, h / D)); if (e <= 0) return 0;
  const ent = e >= 1 ? 1 : Math.pow(Math.sin(e * Math.PI / 2), 0.8);
  const bilge = Math.pow(Math.min(1, (h + 0.12) / 2.4), 0.38);
  const flare = 1 + 0.12 * Math.pow(Math.min(1, h / D), 2) * (1 - Math.min(1, u / 14));
  return B / 2 * ent * bilge * flare;
}
const hullP = (u, h, side) => new THREE.Vector3(XC + side * half(u, h), KEEL + h, Z0 - u);

function height(x, z) {
  let h = SAND + 0.6 * (fbm(x / 14, z / 14, 1, 4) - 0.5) * 2 + 0.12 * Math.sin(x * 0.9 + z * 0.35 + 2 * fbm(x / 6, z / 6, 2, 2));
  // scour along the hull, sand banked against it further off
  const uu = Z0 - z, dx = Math.abs(x - XC) - (uu > 0 ? half(Math.min(uu, L), 2.0) : 0) + (uu < 0 ? -uu : 0), inLen = z < Z0 + 3 && z > Z0 - L - 6;
  if (inLen) h += -0.9 * Math.exp(-Math.max(0, dx) / 1.6) * smooth(-1.6, -0.4, dx) + 0.5 * Math.exp(-Math.pow((dx - 4) / 2.5, 2));
  return h;
}
function color(x, z) { return mixc(hex(0x9a9480), hex(0x868070), fbm(x / 5, z / 5, 3, 3)); }

const SAND_GLSL = /* glsl */`
  ${GLSL_CAUSTIC}
  float detailH(vec3 wp){ float rip = sin(wp.x * 2.3 + wp.z * 0.8 + vnoise(wp * 0.5) * 3.0); return rip * 0.03 + (vnoise(wp * 9.0) - 0.5) * 0.01; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = base * (0.85 + 0.25 * vnoise(wp * 6.0));
    c = mix(c, vec3(0.32, 0.3, 0.24), smoothstep(0.65, 0.8, fbm4(wp * 0.5)) * 0.35);                         // darker silt
    c = mix(c, vec3(0.5, 0.25, 0.12), smoothstep(0.7, 0.85, vnoise(wp * 1.8 + 3.0)) * 0.35 * smoothstep(9.0, 4.0, abs(wp.x + 4.0)));   // rust bleeding into the sand
    c = mix(c, vec3(0.9, 0.88, 0.8), smoothstep(0.82, 0.88, vnoise(wp * 14.0)) * 0.4);                         // shell grit
    float k = caustic(wp, 1.6) * smoothstep(0.5, 0.9, gN.y) * 0.25;
    return c * (1.0 + k); }`;

// growth, rust and paint for every steel part; the hull adds plating, rivets and portholes
const ENC = /* glsl */`
  float encH(vec3 wp){ return (fbm4(wp * 3.0) - 0.5) * 0.06 + (vnoise(wp * 16.0) - 0.5) * 0.02 + smoothstep(0.6, 0.8, vnoise(wp * 5.0)) * 0.03; }
  vec3 enc(vec3 wp, vec3 base){
    vec3 c = base * (0.7 + 0.5 * vnoise(wp * 4.0));
    float streak = smoothstep(0.55, 0.75, vnoise(vec3(wp.x * 3.0, wp.y * 0.35, wp.z * 3.0)));                       // rust running down
    c = mix(c, vec3(0.36, 0.14, 0.05), streak * 0.6 * (1.0 - abs(gN.y)));
    c = mix(c, vec3(0.42, 0.2, 0.08) * (0.7 + 0.6 * vnoise(wp * 8.0)), smoothstep(0.55, 0.72, fbm4(wp * 1.6)) * 0.6);   // rust bloom
    float up = smoothstep(0.3, 0.8, gN.y);
    c = mix(c, vec3(0.3, 0.32, 0.18) * (0.7 + 0.5 * vnoise(wp * 20.0)), up * smoothstep(0.35, 0.6, fbm4(wp * 0.9 + 4.0)) * 0.8);   // algal turf on top
    c = mix(c, vec3(0.62, 0.6, 0.55), smoothstep(0.7, 0.8, fbm4(wp * 2.4 + 8.0)) * 0.55);                                        // oysters and pale crust
    c = mix(c, vec3(0.85, 0.32, 0.08), smoothstep(0.84, 0.88, vnoise(wp * 30.0 + 5.0)) * 0.6 * (1.0 - up));                     // orange cup corals
    c = mix(c, vec3(0.45, 0.2, 0.45), smoothstep(0.78, 0.84, vnoise(wp * 3.0 + 11.0)) * 0.3);                                  // purple encrusting sponge
    return c; }`;
const HULL = /* glsl */`
  ${ENC}
  float shipU(vec3 wp){ return ${Z0.toFixed(1)} - wp.z; }
  float shipH(vec3 wp){ return wp.y - (${KEEL.toFixed(2)}); }
  float sheerH(float u){ float t = 1.0 - min(1.0, u / 30.0); return ${D.toFixed(1)} + 2.2 * t * t; }
  // portholes: a row under the foc'sle deck and one below the main deck
  float port(vec3 wp, out float rim){ float u = shipU(wp), h = shipH(wp); rim = 0.0; float best = 9.0;
    for (int k = 0; k < 2; k++) { float hc = k == 0 ? sheerH(u) - 1.3 : sheerH(u) - 3.6; float u0 = k == 0 ? 10.5 : 14.0, u1 = k == 0 ? 16.0 : 31.0;
      if (u < u0 - 0.5 || u > u1 + 0.5) continue; float uc = clamp(floor(u / 1.5) * 1.5 + 0.75, u0, u1);
      best = min(best, length(vec2(u - uc, h - hc))); }
    rim = smoothstep(0.235, 0.255, best) * (1.0 - smoothstep(0.31, 0.33, best)); return 1.0 - smoothstep(0.22, 0.235, best); }
  float detailH(vec3 wp){
    float u = shipU(wp), h = shipH(wp), side = 1.0 - abs(gN.y);
    float lap = fract(h / 1.7) * 0.012 * side;                                                    // lapped strakes
    float seam = 1.0 - smoothstep(0.0, 0.05, abs(fract(h / 1.7 + 0.5) - 0.5) * 1.7);
    float butt = 1.0 - smoothstep(0.0, 0.05, abs(fract(u / 6.5) - 0.5) * 6.5 - 3.2 + 0.05);
    float rv = (1.0 - smoothstep(0.012, 0.022, length(vec2((fract(u / 0.11) - 0.5) * 0.11, 0.0)))) * max(seam, 0.0) * side;
    float rim; float hole = port(wp, rim);
    return encH(wp) + lap + rv * 0.012 + rim * 0.03 - hole * 0.05; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = enc(wp, base);
    float rim; float hole = port(wp, rim);
    c = mix(c, vec3(0.25, 0.3, 0.16), rim * 0.8);                                                  // brass rims gone green
    c = mix(c, vec3(0.01, 0.015, 0.02) + vec3(0.05, 0.08, 0.08) * smoothstep(0.6, 0.9, vnoise(wp * 30.0)), hole);
    if (!gl_FrontFacing) c = vec3(0.07, 0.04, 0.025) * (0.6 + 0.6 * vnoise(wp * 3.0));               // inside the hull
    return c; }`;
const PARTS = `${ENC}\n float detailH(vec3 wp){ return encH(wp); }\n vec3 detailC(vec3 wp, vec3 base){ return enc(wp, base); }`;

// ---------- the hull: lofted sections from keel to sheer (plus the foc'sle bulwark), and the deck ----------
function hullGeometry() {
  const NU = 150, NH = 36, pos = [], idx = [];
  const us = []; for (let i = 0; i <= NU; i++) us.push(L * Math.pow(i / NU, 1.25));
  const r = rand(4);
  us.forEach((u, i) => {
    const top = sheer(u) + bulw(u);
    for (let k = -NH; k <= NH; k++) { const side = Math.sign(k) || 1, hf = Math.abs(k) / NH, h = hf * top;
      let uu = u;
      if (i >= NU - 1) uu = u + (fbm(h * 0.6, side, 3, 3) - 0.5) * 5 + (i === NU ? 1.2 : 0);            // the torn end where she broke
      const w = k === 0 ? 0 : half(Math.min(uu, L), Math.min(h, sheer(u))) * (h > sheer(u) ? 0.985 : 1);
      let x = XC + side * w; if (i >= NU - 2) x += side * (fbm(h, uu, 5, 2) - 0.4) * 1.4;              // plates peeled outward
      pos.push(x, KEEL + h, Z0 - uu); } });
  const W = 2 * NH + 1;
  for (let i = 0; i < NU; i++) for (let k = 0; k < W - 1; k++) { const a = i * W + k, b = a + W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // the deck, with the hatch left open
  const dp = [], di = [], NX = 16, HU = [16.5, 21.5], HW = 2.2;
  us.forEach((u, i) => { const w = half(u, sheer(u)) * 0.99; for (let j = 0; j <= NX; j++) { const t = j / NX * 2 - 1; dp.push(XC + t * w, KEEL + sheer(u) + 0.12 * (1 - t * t), Z0 - u); } });
  for (let i = 0; i < NU - 2; i++) for (let j = 0; j < NX; j++) { const um = (us[i] + us[i + 1]) / 2, w = half(um, sheer(um)), xm = ((j + 0.5) / NX * 2 - 1) * w;
    if (um > HU[0] && um < HU[1] && Math.abs(xm) < HW) continue;
    const a = i * (NX + 1) + j, b = a + NX + 1; di.push(a, a + 1, b, a + 1, b + 1, b); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals();
  return mergeGeometries([g.toNonIndexed(), dg.toNonIndexed()]);
}

// ---------- fittings: gun and gun tub, windlass, hawse, bollards, ventilators, rail, mast and derricks, hatch ----------
function fittings(steel, dark) {
  const g = new THREE.Group();
  const deckY = u => KEEL + sheer(u) + 0.1;
  const cyl = (r0, r1, h, seg = 16, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // gun tub on the foc'sle: a round steel bandstand, and the gun on its pedestal behind a curved shield, trained to starboard
  { const u = 4.6, y = deckY(u), z = Z0 - u;
    add(cyl(1.9, 1.9, 1.0, 40, true), steel, XC, y + 0.5, z); add(new THREE.TorusGeometry(1.9, 0.05, 6, 40), steel, XC, y + 1.0, z, Math.PI / 2);
    add(cyl(0.38, 0.5, 0.9, 20), steel, XC, y + 0.45, z);
    const gun = new THREE.Group(); gun.position.set(XC, y + 1.0, z); gun.rotation.y = -0.75; g.add(gun);
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.1), steel); cr.position.set(0, 0.15, 0.1); gun.add(cr);
    const elev = new THREE.Group(); elev.position.set(0, 0.25, -0.1); elev.rotation.x = 0.14; gun.add(elev);
    const bar = new THREE.Mesh(cyl(0.07, 0.1, 3.8, 16), steel); bar.rotation.x = Math.PI / 2; bar.position.z = -2.0; elev.add(bar);
    const muz = new THREE.Mesh(cyl(0.085, 0.085, 0.18, 16), steel); muz.rotation.x = Math.PI / 2; muz.position.z = -3.85; elev.add(muz);
    for (const s of [-1, 1]) { const rec = new THREE.Mesh(cyl(0.06, 0.06, 1.2, 10), steel); rec.rotation.x = Math.PI / 2; rec.position.set(s * 0.14, 0.12, -0.7); elev.add(rec); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.6), steel); br.position.set(0, 0, 0.55); elev.add(br);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.1, 20, 1, true, -0.8, 1.6), steel); sh.rotation.y = Math.PI; sh.position.set(0, 0.35, 0.35); gun.add(sh);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.3), steel); sight.position.set(0.32, 0.45, -0.1); gun.add(sight);
    // a ready-use ammunition locker by the tub
    add(new THREE.BoxGeometry(0.9, 0.7, 0.6), steel, XC - 2.6, y + 0.35, z + 1.0, 0, 0.3);
  }
  // windlass: two warping drums and the chain wheels, the chain running forward to the hawse pipe
  { const u = 8.2, y = deckY(u), z = Z0 - u;
    add(new THREE.BoxGeometry(2.6, 0.6, 1.0), steel, XC, y + 0.3, z);
    for (const s of [-1, 1]) { add(cyl(0.32, 0.32, 0.4, 20), steel, XC + s * 1.5, y + 0.6, z, 0, 0, Math.PI / 2); add(cyl(0.45, 0.45, 0.12, 14), steel, XC + s * 0.7, y + 0.6, z, 0, 0, Math.PI / 2); }
    add(cyl(0.12, 0.12, 2.0, 10), steel, XC, y + 0.6, z, 0, 0, Math.PI / 2);
  }
  // bollards along both sides, cleats, two cowl ventilators
  for (const u of [6.5, 11, 15, 25, 31]) for (const s of [-1, 1]) { const y = deckY(u), x = XC + s * (half(u, sheer(u)) - 0.7);
    add(cyl(0.18, 0.2, 0.55, 14), steel, x, y + 0.27, Z0 - u - 0.3); add(cyl(0.18, 0.2, 0.55, 14), steel, x, y + 0.27, Z0 - u + 0.3);
    add(new THREE.BoxGeometry(0.5, 0.12, 1.0), steel, x, y + 0.06, Z0 - u); }
  for (const [u, s, turn] of [[12.2, 1, 0.6], [12.4, -1, 2.6]]) { const y = deckY(u), x = XC + s * 2.4;
    const v = new THREE.Group(); v.position.set(x, y, Z0 - u); v.rotation.y = turn; g.add(v);
    const stem = new THREE.Mesh(cyl(0.28, 0.3, 1.6, 18, true), steel); stem.position.y = 0.8; v.add(stem);
    const bend = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.29, 10, 16, Math.PI / 2), steel); bend.position.set(0, 1.6, -0.45); bend.rotation.y = Math.PI / 2; bend.rotation.z = 0; v.add(bend);
    const bell = new THREE.Mesh(cyl(0.55, 0.3, 0.5, 20, true), steel); bell.rotation.x = Math.PI / 2; bell.position.set(0, 2.05, -0.72); v.add(bell);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), dark); mouth.position.set(0, 2.05, -0.95); mouth.rotation.y = Math.PI; v.add(mouth); }
  // the rail round the foredeck and down the sides: stanchions and two rails, broken and missing in places
  const r = rand(12);
  for (const s of [-1, 1]) { let prev = null;
    for (let u = 12.5; u < L - 1; u += 1.4) { const y = deckY(u), x = XC + s * (half(u, sheer(u)) - 0.12), z = Z0 - u;
      const gone = r() < 0.22, bent = r() < 0.25 ? (r() - 0.5) * 0.9 : 0;
      if (!gone) add(cyl(0.025, 0.025, 1.0, 6), steel, x, y + 0.5, z, 0, 0, bent * s);
      if (prev && !gone && r() > 0.18) for (const hh of [0.55, 1.0]) { const a = new THREE.Vector3(prev.x, prev.y + hh, prev.z), b = new THREE.Vector3(x + Math.sin(bent * s) * -hh, y + hh, z);
        const len = a.distanceTo(b), m = add(cyl(0.02, 0.02, len, 5), steel, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); }
      prev = gone ? null : { x, y, z }; } }
  // the hatch coaming round the open hold
  { const u0 = 16.5, u1 = 21.5, y = deckY(19), w = 2.2;
    add(new THREE.BoxGeometry(2 * w + 0.3, 0.9, 0.15), steel, XC, y + 0.45, Z0 - u0); add(new THREE.BoxGeometry(2 * w + 0.3, 0.9, 0.15), steel, XC, y + 0.45, Z0 - u1);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.15, 0.9, u1 - u0), steel, XC + s * w, y + 0.45, Z0 - (u0 + u1) / 2);
    // a hatch beam still across the opening, the rest fallen in
    add(new THREE.BoxGeometry(2 * w, 0.25, 0.25), steel, XC, y + 0.85, Z0 - 18.8, 0, 0, 0.06);
    add(new THREE.BoxGeometry(2 * w, 0.25, 0.25), steel, XC + 0.3, y - 1.8, Z0 - 20.2, 0.5, 0.2, 0.5);
    // the hold floor below, with cargo
    add(new THREE.BoxGeometry(2 * w, 0.1, u1 - u0), dark, XC, KEEL + 1.2, Z0 - 19); }
  // foremast: a heavy pole with a crosstree and two cargo derricks, leaning a little to port where a stay has gone
  { const u = 15.0, y = deckY(u), z = Z0 - u;
    const m = new THREE.Group(); m.position.set(XC, y, z); m.rotation.set(0.08, 0, 0.12); g.add(m);
    const pole = new THREE.Mesh(cyl(0.16, 0.28, 15, 16), steel); pole.position.y = 7.5; m.add(pole);
    const xt = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 0.25), steel); xt.position.y = 10.5; m.add(xt);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.35), steel); lamp.position.set(0, 12.5, -0.25); m.add(lamp);
    const table = new THREE.Mesh(cyl(0.9, 0.9, 0.3, 16), steel); table.position.y = 1.2; m.add(table);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(cyl(0.11, 0.16, 9, 12), steel); d.geometry.translate(0, 4.5, 0); d.position.set(s * 0.6, 1.4, 0); d.rotation.set(-1.05, 0, s * 0.4 + (s > 0 ? 0.25 : 0)); m.add(d); }
    // stays and runners hanging slack
    for (const [a, b] of [[[0, 10.4, 0], [3.5, 0.2, -2.0]], [[0, 10.4, 0], [-4.5, -0.6, 1.0]], [[1.5, 10.5, 0], [2.8, 3.0, -4.5]]]) {
      const p0 = new THREE.Vector3(...a), p1 = new THREE.Vector3(...b), mid = p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(0, -1.4, 0));
      m.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, p1), 20, 0.03, 4), steel)); } }
  // the hawse pipe on the starboard bow, where the chain leaves the ship
  { const u = 2.9, h = sheer(u) - 1.3, p = hullP(u, h, 1); add(new THREE.TorusGeometry(0.32, 0.1, 8, 20), steel, p.x + 0.05, p.y, p.z, 0, Math.PI / 2 - 0.55, 0);
    add(new THREE.CircleGeometry(0.3, 16), dark, p.x + 0.03, p.y, p.z, 0, Math.PI / 2 - 0.55, 0); }
  // stockless anchor lying on the sand
  { const a = new THREE.Group(); a.position.set(-2.5, SAND + 0.25, -6.77); a.rotation.set(0, -2.374, 1.5); g.add(a);
    { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 0.22), steel); sk.position.y = 1.3; a.add(sk); }
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), steel); a.add(crown);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 4), steel); f.scale.set(1, 1, 0.35); f.position.set(s * 0.45, 0.6, 0); f.rotation.z = -s * 0.5; a.add(f); }
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), steel); shackle.position.y = 2.75; a.add(shackle); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// the anchor chain: from the hawse pipe, hanging in a curve to the sand, then lying across it to the anchor
function chainList() {
  const u = 2.9, start = hullP(u, sheer(u) - 1.3, 1).add(new THREE.Vector3(0.2, -0.15, 0));
  const touch = new THREE.Vector3(-1.9, SAND + 0.12, -10.4), end = new THREE.Vector3(-0.53, SAND + 0.4, -8.67);
  const curve = new THREE.CurvePath(); const mid = start.clone().lerp(touch, 0.5); mid.y = start.y - 4.5; mid.x += 0.4;
  curve.add(new THREE.QuadraticBezierCurve3(start, mid, touch)); curve.add(new THREE.LineCurve3(touch, end));
  const len = curve.getLength(), n = Math.floor(len / 0.3), list = [], up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) { const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t);
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); const roll = new THREE.Quaternion().setFromAxisAngle(d, i % 2 ? Math.PI / 2 : 0); q.premultiply(roll);
    e.setFromQuaternion(q); list.push({ x: p.x, y: p.y, z: p.z, s: 1, rx: e.x, ry: e.y, rz: e.z }); }
  return list;
}

// a ghost net: monofilament mesh caught on the derrick and draped over the hatch coaming
function netGeometry() {
  const g = new THREE.PlaneGeometry(6, 5, 30, 25), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = (2.5 - y) / 5;
    p.setXYZ(i, x * (1 - 0.25 * t) + Math.sin(y * 2 + x) * 0.15, y - Math.pow(Math.abs(x) / 3, 2) * 0.8 + 0.3 * Math.sin(x * 3.1) * t, Math.sin(x * 1.7 + y * 1.3) * 0.5 + t * t * 1.6); }
  g.computeVertexNormals(); return g;
}
function netTexture() {
  return canvasTex(512, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,210,190,0.95)'; c.lineWidth = 2.2;
    for (let i = -16; i < 32; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 512, 512); c.stroke(); c.beginPath(); c.moveTo(i * 32, 512); c.lineTo(i * 32 + 512, 0); c.stroke(); }
    c.fillStyle = 'rgba(60,80,40,0.7)'; for (let i = 0; i < 120; i++) c.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 10, 3);          // weed caught in the mesh
    c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 50, 0, 7); c.fill(); } }, { repeat: true });
}

// the name on the bow and the draft marks on the stem, painted letters under the growth
function bowDecal() {
  const tex = canvasTex(1024, 256, (c, w, h) => { c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(225,220,200,0.92)'; c.font = 'bold 124px serif'; c.textBaseline = 'middle'; c.fillText('O R I E L', 300, 120);
    c.font = 'bold 44px sans-serif'; for (let k = 0; k < 4; k++) c.fillText(['XVI', 'XIV', 'XII', 'X'][k], 22, 36 + k * 62);
    c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { c.globalAlpha = 0.3 + Math.random() * 0.7; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 26, 0, 7); c.fill(); } });
  // a strip laid on the starboard bow plating
  const pos = [], uv = [], idx = [], NU = 40, NV = 8, u0 = 0.9, u1 = 9.5;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = u0 + (u1 - u0) * i / NU, h = sheer(u) - 2.6 + 2.0 * j / NV, p = hullP(u, h, 1);
    const nx = hullP(u, h, 1).sub(hullP(u + 0.05, h, 1)); const n = new THREE.Vector3(-nx.z, 0, nx.x).normalize(); if (n.x < 0) n.negate();
    p.addScaledVector(n, 0.03); pos.push(p.x, p.y, p.z); uv.push(i / NU, j / NV); }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; return mesh;
}

// a moray eel looking out of a porthole: a thick mottled neck, a blunt head, the mouth half open
function moray() {
  const pat = (u, v) => mixc(hex(0x4a5a20), hex(0x6a7a30), (v + 1) / 2);
  const g = fishGeometry({ len: 0.7, depth: 0.16, width: 0.11, tail: 0.01, dorsal: 0.0, fork: 0, snout: 0.25, nu: 20, nv: 12, pattern: pat });
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  const eye = new THREE.SphereGeometry(0.014, 6, 4); const eyes = [-1, 1].map(s => { const e = eye.clone(); e.translate(s * 0.042, 0.035, -0.27); return e; });
  const col = h => g2 => { const c = new Float32Array(g2.attributes.position.count * 3); const cc = hex(h); for (let i = 0; i < c.length; i += 3) c.set(cc, i); g2.setAttribute('color', new THREE.BufferAttribute(c, 3)); for (const k of Object.keys(g2.attributes)) if (!['position', 'normal', 'color'].includes(k)) g2.deleteAttribute(k); return g2.index ? g2.toNonIndexed() : g2; };
  return mergeGeometries([g, ...eyes.map(col(0xd8c860))]);
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.032);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1500);
  const eye = new THREE.Vector3(5.5, -36.2, 1.5), look = new THREE.Vector3(-3.4, -33.0, -18);
  camera.position.copy(eye); camera.lookAt(look); scene.add(camera);
  const sz = renderer.getSize(new THREE.Vector2());
  const R = rand(29);

  const ter = makeWarpedTerrain({ size: 600, seg: phone ? 240 : 380, a: 0.06, height, color, rough: 0.95, center: [0, -12] });
  addDetail(ter.material, SAND_GLSL, { bump: 1.2, fade: [3, 35], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x7ac0d8, 0x2a3830, 0.9));
  const sun = new THREE.DirectionalLight(0xc8f0f0, 1.6); sun.position.set(30, 120, 40); sun.target.position.set(-3, SAND, -14); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.far = 300; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; }

  // the hull and its fittings
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x5a4a42, roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide });
  addDetail(hullMat, HULL, { bump: 1.4, fade: [3, 40], eps: 0.015, full3d: true });
  const hull = new THREE.Mesh(hullGeometry(), hullMat); hull.castShadow = true; hull.receiveShadow = true; scene.add(hull);
  const steel = new THREE.MeshStandardMaterial({ color: 0x5a4a40, roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide });
  addDetail(steel, PARTS, { bump: 1.3, fade: [3, 35], eps: 0.015, full3d: true });
  const dark = new THREE.MeshBasicMaterial({ color: 0x020404 });
  const fit = mergeGroup(fittings(steel, dark)); fit.traverse(o => { if (o.isMesh) o.castShadow = o.material === steel && !phone; }); scene.add(fit);
  const link = new THREE.TorusGeometry(0.11, 0.035, 6, 12); link.scale(1, 1.55, 1); link.rotateX(Math.PI / 2);
  scene.add(instances(link, steel, chainList(), { shadow: !phone }));
  scene.add(bowDecal());
  const net = new THREE.Mesh(netGeometry(), new THREE.MeshStandardMaterial({ map: netTexture(), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, color: 0xb8c0a8 }));
  net.position.set(XC + 1.0, KEEL + sheer(18) + 2.8, Z0 - 18.5); net.rotation.set(0.1, 1.3, 0); scene.add(net);

  // spilled cargo at the break: drums, crates, shell cases, torn plates
  const drum = new THREE.CylinderGeometry(0.3, 0.3, 0.88, 18); { const p = drum.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(Math.abs(y) - 0.15) < 0.03) { p.setX(i, p.getX(i) * 1.04); p.setZ(i, p.getZ(i) * 1.04); } } drum.computeVertexNormals(); }
  const dl = [], cr = [], sh = [], pl = [];
  for (let i = 0; i < (phone ? 22 : 40); i++) { const z = Z0 - L - 1 - R() * 8, x = XC + (R() - 0.5) * 14; const y = height(x, z); const lie = R() < 0.6;
    dl.push({ x, y: y + (lie ? 0.25 : 0.4), z, s: 1, rx: lie ? Math.PI / 2 : 0.1, ry: R() * 6.3, rz: lie ? 0 : 0.2 * R() }); }
  for (let i = 0; i < (phone ? 14 : 26); i++) { const z = Z0 - L - R() * 9, x = XC + (R() - 0.5) * 13; const s = 0.5 + R() * 0.6; cr.push({ x, y: height(x, z) + s * 0.3, z, s, sy: s * 0.7, rx: (R() - 0.5) * 0.4, ry: R() * 6.3, rz: (R() - 0.5) * 0.4 }); }
  for (let i = 0; i < (phone ? 30 : 70); i++) { const z = Z0 - L + 2 - R() * 10, x = XC + 5 + (R() - 0.5) * 8; sh.push({ x, y: height(x, z) + 0.06, z, s: 0.8 + R() * 0.3, rx: Math.PI / 2, ry: R() * 6.3, rz: (R() - 0.5) * 0.3 }); }
  for (let i = 0; i < 10; i++) { const z = Z0 - L - R() * 6, x = XC + (R() - 0.5) * 12; pl.push({ x, y: height(x, z) + 0.3, z, s: 1, sx: 1.5 + R() * 2, sy: 0.05, sz: 1 + R() * 1.5, rx: (R() - 0.5) * 0.8, ry: R() * 6.3, rz: (R() - 0.5) * 1.2 }); }
  scene.add(instances(drum, steel, dl, { shadow: false }));
  scene.add(instances(new THREE.BoxGeometry(1, 1, 1), steel, [...cr, ...pl], { shadow: false }));
  const shell = new THREE.LatheGeometry([[0, 0], [0.06, 0], [0.065, 0.02], [0.06, 0.03], [0.06, 0.42], [0.045, 0.5], [0.0, 0.62]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  scene.add(instances(shell, new THREE.MeshStandardMaterial({ color: 0x5a5428, roughness: 0.5, metalness: 0.5 }), sh, { shadow: false }));

  // growth on the wreck: sea fans on the bow plating and the gun tub, soft corals, sponges, anemones
  const onHull = (n, f) => { const out = []; for (let i = 0; i < n; i++) { const u = 1.5 + R() * (L - 3), h = 1.2 + R() * (sheer(u) - 1.6), side = R() < 0.8 ? 1 : -1;
    if (side > 0 && u < 12.2 && h > sheer(u) - 3.0) { i--; continue; }                            // keep the name clear
    const p = hullP(u, h, side), q = hullP(u + 0.1, h, side); const n2 = new THREE.Vector3(-(q.z - p.z), 0, q.x - p.x).normalize(); if (n2.x * side < 0) n2.negate(); out.push(f(p, n2, side, u, h)); } return out; };
  const fanMat = new THREE.MeshStandardMaterial({ map: fanTexture(9, '#c84a30'), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7 });
  const fans = onHull(phone ? 18 : 34, (p, n, side) => { const s = 0.7 + R() * 1.2; return { x: p.x, y: p.y, z: p.z, s, rx: 0, ry: 0, rz: -side * (Math.PI / 2 - 0.3 - R() * 0.4) }; });   // growing straight out from the plating
  for (let i = 0; i < 8; i++) { const a = R() * 6.28, u = 4.6; fans.push({ x: XC + Math.cos(a) * 1.9, y: KEEL + sheer(u) + 1.0, z: Z0 - u + Math.sin(a) * 1.9, s: 0.6 + R() * 0.6, ry: R() * 6.3 }); }
  scene.add(instances(fanGeometry(), fanMat, fans, { shadow: false, color: (o, i) => new THREE.Color(i % 3 ? 0xffffff : 0xffe0a0) }));
  const cm = coralMaterial();
  const soft = branchCoral({ seed: 14, levels: 4, spread: 0.6, len: 0.16, thick: 0.03, base: 0xd86a40, tip: 0xffb0a0, bushy: 0.9, radial: 5 });
  const softL = [...onHull(phone ? 30 : 60, (p, n, side) => ({ x: p.x, y: p.y, z: p.z, s: 0.8 + R() * 1.0, rz: -side * (Math.PI / 2 - 0.6), ry: R() * 0.5 })),
    ...Array.from({ length: phone ? 25 : 60 }, () => { const u = 1 + R() * (L - 3), t = R() * 2 - 1, w = half(u, sheer(u)); return { x: XC + t * w * 0.95, y: KEEL + sheer(u) + 0.12, z: Z0 - u, s: 0.8 + R() * 1.2, ry: R() * 6.3 }; })];
  scene.add(instances(soft, cm, softL, { shadow: false, color: (o, i) => new THREE.Color([0xffffff, 0xffd0f0, 0xffffc0][i % 3]) }));
  const sponge = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  scene.add(instances(tubeSpongeGeometry(19, 0xffffff), sponge, Array.from({ length: phone ? 14 : 30 }, () => { const u = 2 + R() * (L - 4), t = R() * 2 - 1, w = half(u, sheer(u)); return { x: XC + t * w * 0.9, y: KEEL + sheer(u) + 0.1, z: Z0 - u, s: 0.6 + R() * 0.6, ry: R() * 6.3 }; }),
    { shadow: false, color: (o, i) => new THREE.Color([0xd08a30, 0xa050c0, 0xe0c040][i % 3]) }));
  scene.add(instances(barrelSpongeGeometry(), sponge, [{ x: XC + 2.6, y: KEEL + sheer(9) + 0.1, z: Z0 - 9.6, s: 0.7, ry: 1 }, { x: 2.9, y: height(2.9, -16) - 0.15, z: -16, s: 1.1, ry: 2 }, { x: 8.5, y: height(8.5, -12) - 0.15, z: -12, s: 0.9, ry: 0.5 }], { shadow: false }));
  scene.add(instances(anemoneGeometry(23, 0xc8c0a0, 0xf8f0e0), sponge, Array.from({ length: phone ? 10 : 22 }, () => { const u = 1 + R() * 14, t = R() * 2 - 1, w = half(u, sheer(u)); return { x: XC + t * w * 0.9, y: KEEL + sheer(u) + 0.12, z: Z0 - u, s: 0.5 + R() * 0.4, ry: R() * 6.3 }; }), { shadow: false }));

  // fish: snappers round the bow, a big grouper by the anchor, a barracuda school above the deck, the moray
  const fm = fishMaterial({ rough: 0.45, metal: 0.15 });
  const snap = fishGeometry({ pattern: (u, v) => SPECIES.snapper(u, v).map(c => c * 0.6), len: 0.45, depth: 0.17, width: 0.07, tail: 0.12, dorsal: 0.06, fork: 0.35 });
  scene.add(instances(snap, fm, [...schoolList({ center: [-7.0, -33.0, -4.0], n: phone ? 22 : 45, radius: [3.0, 1.4, 2.5], heading: 2.6, spread: 0.4, seed: 3 }),
    ...schoolList({ center: [-1, -30, -15], n: phone ? 12 : 25, radius: [3, 1.2, 3], heading: 2.6, spread: 0.4, seed: 4 })], { shadow: false }));
  const grp = fishGeometry({ pattern: SPECIES.grouper, len: 1.3, depth: 0.42, width: 0.26, tail: 0.24, dorsal: 0.1, fork: 0.0, snout: 0.45 });
  scene.add(instances(grp, fishMaterial({ rough: 0.6, metal: 0 }), [{ x: 6.0, y: SAND + 1.7, z: -11.5, s: 1, ry: 2.4, rz: 0.05 }, { x: -0.5, y: -34.5, z: -20, s: 0.8, ry: 1.2 }], { shadow: !phone }));
  const bar = fishGeometry({ pattern: SPECIES.barracuda, len: 1.0, depth: 0.12, width: 0.08, tail: 0.15, dorsal: 0.05, fork: 0.6, snout: 0.35 });
  scene.add(instances(bar, fishMaterial({ rough: 0.3, metal: 0.55 }), schoolList({ center: [-1, -25.5, -13], n: phone ? 30 : 60, radius: [5, 1.4, 4], heading: 1.25, spread: 0.12, seed: 9 }), { shadow: false }));
  { const u = 11.25, h = sheer(u) - 1.3, p = hullP(u, h, 1); const mo = new THREE.Mesh(moray(), fishMaterial({ rough: 0.35, metal: 0 }));
    mo.position.set(p.x + 0.16, p.y - 0.03, p.z); mo.rotation.set(0.2, -Math.PI / 2 - 0.4, 0.1); scene.add(mo); }

  // light from above: faint shafts, marine snow, bubbles from the cockpit's vent
  const shafts = []; for (let i = 0; i < (phone ? 8 : 14); i++) { const x = (R() - 0.5) * 30, z = 2 - R() * 34; shafts.push([x, -22, z, 1 + R() * 2.5, 18, new THREE.Vector3(-0.2, -1, -0.25)]); }
  scene.add(lightShafts(shafts, 0x9ad8e8, 0.05));
  scene.add(marineSnow({ count: phone ? 800 : 1800, center: [eye.x, eye.y, eye.z - 9], box: [22, 12, 26], color: 0xd8ecec, size: 1.5, opacity: 0.45, seed: 31 }));

  cockpit(camera, { phone, aspect: sz.x / sz.y, depth: -eye.y, heading: 296, o2: 93, batt: 74, temp: 22, torps: 4, mode: 'shallow',
    sonar: [[-0.2, -0.45, 14], [-0.05, -0.3, 10], [0.3, -0.5, 4]] });

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(waterDome({ top: new THREE.Color().setRGB(0.12, 0.3, 0.38), mid: FOG, bottom: new THREE.Color().setRGB(0.003, 0.02, 0.03), window: 0.3, sun: new THREE.Vector3(0.25, 1, 0.3), sunTint: new THREE.Color(0.9, 1, 1) }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.3, radius: 0.5, threshold: 1.0 }, exposure: 1.2 };
}
export { height as ground };
