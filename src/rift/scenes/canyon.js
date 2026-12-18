// Canyon country, late afternoon. Reference: the great layered canyons of the Colorado Plateau: a deep main canyon
// built of alternating cliff bands and talus slopes (dark schist inner gorge, brown sandstone, the long red limestone
// cliff, red shale slopes, a pale cross-bedded sandstone rim), desert varnish streaking every cliff, a muddy river with
// rapids far below, juniper and sage on the slickrock rim; a narrow side canyon at the player's feet.
// Original props: a cliff village of stone rooms tucked into an alcove in the side canyon's far wall, and a sagging
// plank-and-rope bridge across the side canyon. Ravens ride the updraft.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, makeWarpedTerrain, addDetail, skyDome, glowSprite, mergeGroup, GLSL_NOISE } from './lib.js';
import { leafClusterTex, clumpGeometry, leafMaterial, instances, canvasTex } from './veg.js';

export const meta = { name: 'Canyon Country', id: 'canyon', chapter: 'Deserts' };
const SUN = new THREE.Vector3(0.5, 0.26, 0.83).normalize();                 // low, behind the player's right shoulder
const FOG = new THREE.Color().setRGB(0.72, 0.66, 0.62);
const CAM = new THREE.Vector3(113, 0, -59.6);

const rx = z => -205 + 50 * Math.sin(z / 180) + 20 * Math.sin(z / 61);       // river line of the main canyon
const zs = x => -42 + 5 * Math.sin(x / 23);                                   // axis of the side canyon
const ALC = { x: 70, hw: 20 };                                                // alcove in the side canyon's far wall
const BRIDGE_X = 26;
let VIEW_YAW = 0;                                                             // set in build from the camera's heading
function inView(x, z, range, half) { const dx = x - CAM.x, dz = z - CAM.z; if (Math.hypot(dx, dz) > range) return false;
  let a = Math.atan2(dx, -dz) - VIEW_YAW; a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a) < half; }
const step = (e0, e1, x) => smooth(e0, e1, x);

function alcove(x) { return Math.max(0, 1 - Math.pow((x - ALC.x) / ALC.hw, 2)); }
function plateau(x, z) {
  let y = (fbm(x / 60, z / 60, 7, 4) - 0.5) * 3 + (fbm(x / 9, z / 9, 8, 3) - 0.5) * 0.4;
  y += 3.2 * smooth(0.42, 0.78, fbm(x / 26, z / 26, 12, 4)) + 0.9 * smooth(0.45, 0.8, fbm(x / 8, z / 8, 13, 3));   // pillowed slickrock domes
  // buttes and mesas on the far side of the main canyon and on the horizon
  const bx = x + 700, bz = z + 900, bd = Math.hypot(bx, bz * 0.7);
  y += 160 * step(260, 200, bd + 60 * fbm(x / 80, z / 80, 9, 3));
  for (const [cx, cz, r, h] of [[-1300, -400, 90, 210], [-900, -1500, 140, 180], [400, -1700, 110, 230], [-1900, -1200, 200, 150]]) {
    const dd = Math.hypot(x - cx, z - cz) + 30 * fbm(x / 50, z / 50, 10, 2); y += h * step(r + 25, r - 5, dd) + 0.3 * h * step(r * 2.2, r, dd);
  }
  return y;
}
// ---------------------------------------------------------------------------------------------------------------
// Canyon geometry. A heightfield cannot hold a clean vertical cliff (its triangles saw-tooth along every rim), so
// each canyon is a swept mesh: a cross-section profile of cliffs, ledges, talus and benches laid along the canyon's
// axis, with vertices exactly on every ledge edge. The swept profile can also fold back on itself, which is how the
// side canyon's far wall gets a real overhanging alcove. The heightfield carries the plateau and the horizon mesas and
// drops into a hidden pit just behind each swept rim.
// ---------------------------------------------------------------------------------------------------------------
const PIT = -420;
const alcBack = x => 18.5 + 12 * Math.sqrt(alcove(x));

// a profile is built from ops; every row gets the same number of points so the rows stitch into one grid
function profileBuilder(d0, y0) {
  const pts = [[d0, y0, 0]];
  const to = (d, y, n = 1, steep = 0) => { const [pd, py] = pts[pts.length - 1]; for (let i = 1; i <= n; i++) pts.push([pd + (d - pd) * i / n, py + (y - py) * i / n, steep]); };
  const cliff = (H, W, k, n = 6) => {                               // H metres up over W metres out, in k ledges
    for (let i = 0; i < k; i++) { const [pd, py] = pts[pts.length - 1]; const st = W / k;
      to(pd + st * 0.25, py + H / k - 0.25, n, 1); to(pd + st, py + H / k, 1, 0); }
  };
  return { pts, to, cliff };
}
function sideParams(x, far) {
  const a = far ? alcove(x) : 0, sq = Math.sqrt(a);
  const n = (fbm(x / 30, far ? 1 : 2, 4, 3) - 0.5) * 2;
  const bt = (ridged(x / 26 + (far ? 3 : 8), 0.7, 2, 3) - 0.45) * 2;
  const nr = (1.2 * n + 3.2 * bt + 1.4 * (fbm(x / 7, far ? 5 : 6, 4, 2) - 0.5)) * (1 - a);
  const nl = 2.0 * n + 1.6 * bt;
  const L = 7 + nl, r0 = 18.5 + nr;
  const rT = sq > 0.01 ? 20.2 * sq + (r0 + 2.2) * (1 - sq) : r0 + 2.2;            // top of the rim cliff
  const back = sq > 0.01 ? alcBack(x) : r0;
  const pitD = Math.max(rT + 1.6, back + 2.5), rollEnd = Math.max(rT + 9.5 + 2 * n, pitD + 2.5);
  return { a, sq, n, L, r0, rT, back, pitD, rollEnd };
}
const dip = (d, rT, rollEnd) => { const t = Math.min(1, Math.max(0, (d - rT) / (rollEnd - rT))); return -4.2 * (1 - t) * (1 - t) * (1 - t * 0.3); };
// one side of the side canyon, from the axis outwards: wash, lower cliff, bench, rim cliff (or alcove), rollover
function sideProfile(x, far, P = sideParams(x, far)) {
  const { sq, L, r0, rT, back, rollEnd } = P;
  const sgn = far ? -1 : 1, z0 = zs(x), pl = d => plateau(x, z0 + sgn * d);
  const fl = -70 + 1.2 * (fbm(x / 40, 3, 3, 3) - 0.5);
  const b = profileBuilder(0, fl - 0.6);
  b.to(2.5, fl, 1); b.to(L - 1, fl + 1.4, 2);
  b.to(L, fl + 2.0, 1);
  b.cliff(-31.6 - (fl + 2.0), 2.6, 3, 5);                                          // lower red cliff up to the bench at -31.6
  const t1 = 0.8 * (fbm(x / 9, far ? 7 : 8, 2, 3) - 0.3), t2 = 1.6 * (fbm(x / 13, far ? 9 : 10, 2, 3) - 0.2);
  const benchEnd = Math.min(back, r0) - 0.6;
  b.to(L + 2.6 + (benchEnd - L - 2.6) * 0.35, -31.6 + t1 * 0.5, 2); b.to(benchEnd, -31.2 + Math.max(0, t2), 3);     // bench with talus heaped at the foot
  const top = pl(rT) - 4.2;
  // rim cliff: plain ledged wall, or (on the far side at the alcove) back wall, curved ceiling, overhanging front face
  const N = [[r0, -31.0], [r0 + 0.3, -31 + (top + 31) * 0.36], [r0 + 1.0, -31 + (top + 31) * 0.38], [r0 + 1.3, -31 + (top + 31) * 0.7],
    [r0 + 1.9, -31 + (top + 31) * 0.72], [rT, top]];
  const A = [[back, -31.0], [back + 0.5, -24.5], [back - 0.3 * (back - 19.5), -17.5], [back - 0.75 * (back - 19.5), -13.2], [19.6, -11.6], [20.2, top]];
  const s = sq * sq * (3 - 2 * sq);                                               // arch-shaped in elevation: the lip rises toward the middle
  for (let i = 0; i < 6; i++) { const d = N[i][0] * (1 - s) + A[i][0] * s, y = N[i][1] * (1 - s) + A[i][1] * s; b.to(d, y, i === 0 ? 1 : (i % 2 ? 5 : 1), i % 2 ? 1 : 0); }
  for (const f of [0.08, 0.3, 0.6, 1.0]) { const d = rT + (rollEnd - rT) * f; b.to(d, pl(d) + dip(d, rT, rollEnd) + (f === 1 ? 0.03 : 0), 1); }
  return b.pts;
}
// main canyon, one side from the river: beach, schist inner gorge, sandstone slope, the long red cliff, shale slopes, rim
function mainParams(z, side) {
  const n = k => (fbm(z / 95 + k, side * 3 + k, k, 4) - 0.5) * 2;
  const spur = 30 * (fbm(z / 150 + side * 7, side, 5, 4) - 0.5) * 2 + 9 * (ridged(z / 47 + side * 3, 2.7, 1, 3) - 0.45);
  const gul = 4 * Math.pow(1 - Math.abs(noise3(z / 17, side * 5, 3) * 2 - 1), 3);
  const rim = 184 + 8 * n(5) + spur + gul * 0.7, rT = rim + 9;
  return { n, spur, gul, rim, rT, pitD: rT + 2.5, rollEnd: rT + 14 };
}
function mainProfile(z, side, P = mainParams(z, side)) {
  const { n, spur, gul, rim, rT, rollEnd } = P;
  const c = rx(z), pl = d => plateau(c + side * d, z);
  const b = profileBuilder(0, -184.5);
  b.to(16, -183.6, 2); b.to(23, -181.6, 1);
  const g0 = 45 + 6 * n(1) + spur * 0.3 + gul;
  b.to(g0, -176, 3); b.cliff(41, 9, 3, 5);                                          // dark schist inner gorge
  const r0 = 116 + 9 * n(3) + spur + gul;
  b.to(g0 + 9 + (r0 - g0 - 9) * 0.5, -122 + 4 * n(2), 4); b.to(r0, -113, 3);       // brown sandstone slope
  b.cliff(58, 14, 4, 5);                                                            // the long red cliff, in ledges
  b.to(r0 + 14 + (rim - r0 - 14) * 0.45, -48 + 3 * n(4), 4); b.to(rim, -40, 3);     // red shale slopes
  const top = pl(rT) - 3;
  b.cliff(top + 40, 9, 3, 5);                                                       // pale rim sandstone
  for (const f of [0.15, 0.45, 1.0]) { const d = rT + (rollEnd - rT) * f; b.to(d, pl(d) + dip(d, rT, rollEnd) * 0.7 + (f === 1 ? 0.03 : 0), 1); }
  return b.pts;
}
const lerpProfile = (pts, d) => { for (let i = 1; i < pts.length; i++) if (pts[i][0] >= d && pts[i - 1][0] <= d) { const t = (d - pts[i - 1][0]) / Math.max(1e-4, pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; } return null; };
const SIDE_X0 = -110, SIDE_X1 = 400;
function inSide(x) { return x > SIDE_X0 && x < SIDE_X1; }

// heightfield: plateau, rollovers, and pits hidden under the swept meshes
function hfY(x, z) {
  let y = plateau(x, z);
  const c = rx(z), side = x > c ? 1 : -1, dm = Math.abs(x - c);
  if (dm < 330) { const P = mainParams(z, side); if (dm < P.pitD) return PIT; if (dm < P.rollEnd) y += dip(dm, P.rT, P.rollEnd) * 0.7 - 0.35; }
  if (inSide(x)) { const far = z < zs(x), ds = Math.abs(z - zs(x)); if (ds < 60) { const P = sideParams(x, far); if (ds < P.pitD) return PIT; if (ds < P.rollEnd) y = Math.min(y, plateau(x, z) + dip(ds, P.rT, P.rollEnd) - 0.35); } }
  return y;
}
// true ground height for placing things and the player (no overhang: alcove floor where the alcove is)
function groundY(x, z) {
  let y = plateau(x, z);
  const c = rx(z), side = x > c ? 1 : -1, dm = Math.abs(x - c);
  if (dm < 330) { const P = mainParams(z, side); if (dm < P.rollEnd) { const v = lerpProfile(mainProfile(z, side, P), dm); if (v !== null) y = Math.min(y, v); } }
  if (inSide(x)) { const far = z < zs(x), ds = Math.abs(z - zs(x)); if (ds < 60) { const P = sideParams(x, far); if (ds < P.rollEnd) {
    if (P.sq > 0.01 && ds < P.back) return -31.2; const v = lerpProfile(sideProfile(x, far, P), ds); if (v !== null) y = Math.min(y, v); } } }
  return y;
}
const height = groundY;
// a point on the face of the side canyon's rim cliff at height y (matching the mesh's relief), for things fixed to the wall
function wallPoint(x, y, far) {
  const pts = sideProfile(x, far); let d = null;
  for (let i = 1; i < pts.length; i++) if (pts[i][2] && pts[i][1] >= y && pts[i - 1][1] <= y && pts[i - 1][1] > -32) { const t = (y - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1]); d = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t; break; }
  if (d === null) d = sideParams(x, far).r0;
  const rel = 0.7 * (noise3(x / 3.2, y / 2.4, 4) - 0.5) * 2 + 0.35 * (noise3(x / 0.9, y / 0.8, 7) - 0.5);   // same relief the swept mesh adds
  return far ? { x, z: zs(x) - (d - rel) } : { x, z: zs(x) + d + rel };
}
function lipZ(x) { const P = sideParams(x, false); return zs(x) + P.rT + 0.9; }

// lay a profile along an axis into one indexed grid; faces get a little horizontal relief so walls are not planar
function sweptMesh(rows, mat, { relief = 0.8, seed = 0 } = {}) {
  const nP = rows[0].pts.length, pos = [], idx = [];
  for (const r of rows) for (const [d, y, st] of r.pts) {
    const dd = d + (st ? relief * (noise3(r.s / 3.2, y / 2.4, seed) - 0.5) * 2 + relief * 0.5 * (noise3(r.s / 0.9, y / 0.8, seed + 3) - 0.5) : 0);
    pos.push(r.ax + r.nx * dd, y, r.az + r.nz * dd);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < nP - 1; j++) { const a = i * nP + j, b = a + nP; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // winding check: the first floor vertex must face up
  if (g.attributes.normal.getY(Math.floor(nP / 2)) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  // sky occlusion baked per vertex: how much sky each point sees across its own cross-section, darker under overhangs
  const col = new Float32Array(pos.length), nrm = g.attributes.normal;
  rows.forEach((r, i) => { const P = r.pts, n = P.length;
    for (let j = 0; j < n; j++) { const [dj, yj] = P[j]; let aL = 0, aR = 0;
      for (let k = 0; k < n; k++) { if (k === j) continue; const dd = P[k][0] - dj, dy = P[k][1] - yj; if (dy <= 0) continue; const a = Math.atan2(dy, Math.abs(dd) + 0.3); if (dd < 0 || (dd === 0 && k < j)) aL = Math.max(aL, a); else aR = Math.max(aR, a); }
      const sv = Math.max(0, (Math.PI - aL - aR) / Math.PI), v = i * n + j, ny = nrm.getY(v);
      const ao = (0.3 + 0.7 * Math.pow(sv, 0.65)) * (0.4 + 0.6 * Math.min(1, (ny + 1) * 0.6));
      col[v * 3] = ao; col[v * 3 + 1] = ao * 0.98; col[v * 3 + 2] = ao * 0.96; } });
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
function sideCanyonMesh(mat, phone) {
  const rows = [];
  const step = x => { const dc = Math.abs(x - CAM.x); return (phone ? 1.6 : 1) * (dc < 80 ? 0.45 : dc < 160 ? 0.9 : 1.8); };
  for (let x = SIDE_X0; x <= SIDE_X1; x += step(x)) {
    const z0 = zs(x), t = (zs(x + 0.1) - z0) / 0.1, l = Math.hypot(1, t), nx = -t / l, nz = 1 / l;
    const far = sideProfile(x, true), near = sideProfile(x, false);
    const pts = [...far.slice(1).reverse().map(p => [-p[0], p[1], p[2]]), ...near];
    if (x < 20) for (const p of pts) {                                       // where the main canyon is lower, tuck this mesh under it
      const wx = x + p[0] * nx, wz = z0 + p[0] * nz, c = rx(wz), side = wx > c ? 1 : -1, dm = Math.abs(wx - c), P = mainParams(wz, side);
      if (dm < P.rollEnd) { const v = lerpProfile(mainProfile(wz, side, P), dm); if (v !== null) p[1] = Math.min(p[1], v - 0.8); } }
    rows.push({ ax: x, az: z0, nx, nz, s: x, pts });
  }
  return sweptMesh(rows, mat, { relief: 0.7, seed: 4 });
}
function mainCanyonMesh(mat, phone) {
  const rows = [];
  for (let z = 420; z >= -3300; z -= (phone ? 5 : 3) * (z < -900 || z > 200 ? 2 : 1)) {
    const c = rx(z), t = (rx(z + 0.1) - c) / 0.1, l = Math.hypot(t, 1), nx = 1 / l, nz = -t / l;     // normal points to +x (east)
    const east = mainProfile(z, 1), west = mainProfile(z, -1);
    const pts = [...west.slice(1).reverse().map(p => [-p[0], p[1], p[2]]), ...east];
    // the side canyon's mouth is notched into the east wall
    if (z > -100 && z < 15) for (const p of pts) if (p[0] > 0) { const x = c + p[0] * nx, zz = z + p[0] * nz; if (x > SIDE_X0) { const ds = Math.abs(zz - zs(x)); if (ds < 40) { const v = groundSide(x, zz); if (v !== null) p[1] = Math.min(p[1], v - 1.2); } } }
    rows.push({ ax: c, az: z, nx, nz, s: z, pts });
  }
  return sweptMesh(rows, mat, { relief: 2.2, seed: 9 });
}
function groundSide(x, z) { const far = z < zs(x), ds = Math.abs(z - zs(x)); const P = sideParams(x, far); return ds < P.rollEnd ? lerpProfile(sideProfile(x, far, { ...P, sq: 0, back: P.r0, rT: P.r0 + 2.2 }), ds) : null; }

// rock colour in world space: the canyon's strata by elevation, so cliff and prop rock match
const ROCK_GLSL = /* glsl */`
float bedW(vec3 wp){ return (wp.y + 4.0 * (vnoise(wp * 0.015) - 0.5)) * 0.42 + 0.25 * vnoise(wp * vec3(0.02, 0.0, 0.02)); }
vec3 strata(vec3 wp){
  float y = wp.y + 4.0 * (vnoise(wp * 0.015) - 0.5);
  vec3 c = vec3(0.17, 0.12, 0.11);                                                         // schist
  c = mix(c, vec3(0.36, 0.25, 0.17), stp(-137.0, -134.0, y));                               // brown sandstone
  c = mix(c, vec3(0.5, 0.2, 0.12), stp(-114.0, -111.0, y));                                 // red limestone cliff
  c = mix(c, vec3(0.46, 0.17, 0.1), stp(-56.0, -53.0, y));                                  // red shale
  c = mix(c, vec3(0.74, 0.6, 0.42), stp(-41.0, -38.0, y));                                  // pale cross-bedded sandstone
  c = mix(c, vec3(0.8, 0.62, 0.48), stp(-4.0, -1.5, y));                                    // salmon slickrock on the rim
  float bw = bedW(wp);                                                                       // bedding planes, level, each bed its own tone
  float bed = fract(bw), bedId = floor(bw);
  c *= (0.86 + 0.22 * hash13(vec3(bedId, 3.0, 7.0))) * (0.72 + 0.32 * stp(0.06, 0.2, bed) * istp(0.88, 0.99, bed));
  float cross = fract((y + 0.35 * (wp.x * 0.7 + wp.z * 0.7)) * 1.4 + 2.0 * vnoise(wp * 0.1));  // cross-bedding in the rim sandstone
  c *= 1.0 - 0.1 * stp(0.85, 0.95, cross) * stp(-40.0, -38.0, y) * istp(-4.0, -2.0, y);
  vec3 g = vec3(0.6, 0.42, 0.38); float vein = istp(0.0, 0.03, abs(vnoise(wp * 0.08) - 0.5)) * istp(-136.0, -133.0, y);
  return mix(c, g, vein * 0.7); }
vec3 varnish(vec3 wp, vec3 c, float steepness){
  float s = vnoise(vec3(wp.x * 0.9, wp.y * 0.02, wp.z * 0.9)) * 0.65 + vnoise(vec3(wp.x * 3.0, wp.y * 0.06, wp.z * 3.0)) * 0.35;
  float fromRim = stp(-60.0, -6.0, wp.y + 30.0 * (vnoise(vec3(wp.x * 0.05, 0.0, wp.z * 0.05)) - 0.5));
  float st = stp(0.6, 0.72, s) * steepness * (0.35 + 0.65 * fromRim);
  c = mix(c, vec3(0.07, 0.05, 0.04), st * 0.6);                                             // black manganese streaks hanging from the rim
  c = mix(c, c * vec3(1.15, 0.95, 0.8), stp(0.3, 0.6, vnoise(wp * vec3(0.3, 0.06, 0.3))) * steepness * 0.4 * (1.0 - st));   // iron staining
  return c; }`;

function color(x, z, h, slope) { return [1, 1, 1]; }                          // all colour is in the shader; vertex colour is occlusion

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.00042);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
  const dbg = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('cam') : null;
  const LOOK = new THREE.Vector3(62, -27, -58);
  if (dbg) { const v = dbg.split(':').map(Number); CAM.x = v[0]; CAM.z = v[1]; LOOK.set(v[2], v[3], v[4]); }
  if (isNaN(CAM.z)) CAM.z = lipZ(CAM.x) + 0.8;                                   // stand on the rollover, just back from the drop
  CAM.y = height(CAM.x, CAM.z) + 1.7; camera.position.copy(CAM); VIEW_YAW = Math.atan2(LOOK.x - CAM.x, -(LOOK.z - CAM.z));
  camera.lookAt(LOOK);

  const ter = makeWarpedTerrain({ size: 5200, seg: phone ? 320 : 520, a: 0.03, height: hfY, color, rough: 0.9, center: [CAM.x, CAM.z] });
  const TER_GLSL = ROCK_GLSL + /* glsl */`
    float pothole(vec3 wp, out float wet){                                                      // rain-carved potholes in the slickrock, some holding water
      vec2 q = wp.xz * 0.22 + 0.6 * vec2(vnoise(wp * 0.5), vnoise(wp * 0.5 + 9.0));
      vec2 pc = floor(q); vec2 po = 0.25 + 0.5 * vec2(hash13(vec3(pc, 1.0)), hash13(vec3(pc, 2.0)));
      float pd = length(fract(q) - po) / (0.12 + 0.14 * hash13(vec3(pc, 3.0)));
      float on = step(0.9, hash13(vec3(pc, 4.0))) * stp(0.75, 0.92, gN.y) * stp(-2.0, -0.5, wp.y);
      wet = on * step(0.5, hash13(vec3(pc, 5.0))) * istp(0.0, 0.75, pd);
      return on * istp(0.55, 1.0, pd); }
    float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
    float sdTrap(vec2 p, float r1, float r2, float he){
      vec2 k1 = vec2(r2, he), k2 = vec2(r2 - r1, 2.0 * he); p.x = abs(p.x);
      vec2 ca = vec2(p.x - min(p.x, (p.y < 0.0) ? r1 : r2), abs(p.y) - he);
      vec2 cb = p - k1 + k2 * clamp(dot(k1 - p, k2) / dot(k2, k2), 0.0, 1.0);
      float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0; return s * sqrt(min(dot(ca, ca), dot(cb, cb))); }
    // a panel of old rock paintings on the far wall left of the alcove: tall ghostly figures, a spiral, a bighorn, handprints
    vec3 rockArt(vec3 wp, vec3 c, float st){
      if (wp.x < 98.0 || wp.x > 111.5 || wp.y < -31.2 || wp.y > -24.0 || st < 0.5) return c;
      if (wp.z > -42.0 + 5.0 * sin(wp.x / 23.0) - 12.0) return c;
      vec2 p = vec2(wp.x - 62.0, wp.y);
      vec3 R = vec3(0.5, 0.15, 0.09), W = vec3(0.86, 0.82, 0.74);
      float red = 0.0, wht = 0.0;
      for (int i = 0; i < 3; i++) {
        float fx = 39.6 + float(i) * 1.9, h = 4.0 + 0.4 * sin(float(i) * 2.3), b = -30.4;
        vec2 q = p - vec2(fx, b + 0.8 + (h - 1.4) * 0.5);
        float body = sdTrap(q, 0.28, 0.48, (h - 1.4) * 0.5);
        float head = length(p - vec2(fx, b + h - 0.35)) - 0.26;
        float horn = min(sdSeg(p, vec2(fx - 0.15, b + h - 0.2), vec2(fx - 0.45, b + h + 0.25)), sdSeg(p, vec2(fx + 0.15, b + h - 0.2), vec2(fx + 0.45, b + h + 0.25))) - 0.05;
        red = max(red, istp(0.0, 0.03, min(min(body, head), horn)));
        vec2 dg = fract(q * vec2(3.0, 2.4)) - 0.5;                                   // rows of white dots down each body
        wht = max(wht, istp(0.09, 0.13, length(dg)) * istp(-0.05, 0.0, body) * step(0.0, -body - 0.08));
      }
      vec2 s = p - vec2(46.2, -27.4); float r = length(s), a = atan(s.y, s.x);
      wht = max(wht, istp(0.06, 0.1, abs(fract(r / 0.17 - a / 6.2832) - 0.5)) * istp(0.75, 0.85, r));   // spiral
      vec2 bq = p - vec2(47.9, -29.6);                                                // bighorn: body, legs, curled horns
      float bh = length(bq / vec2(0.62, 0.24)) - 1.0;
      bh = min(bh * 0.24, min(min(sdSeg(p, vec2(47.5, -29.7), vec2(47.45, -30.25)), sdSeg(p, vec2(47.7, -29.7), vec2(47.72, -30.25))), min(sdSeg(p, vec2(48.15, -29.7), vec2(48.1, -30.25)), sdSeg(p, vec2(48.35, -29.7), vec2(48.4, -30.25)))) - 0.035);
      bh = min(bh, abs(length(p - vec2(48.62, -29.15)) - 0.22) - 0.035);
      bh = min(bh, sdSeg(p, vec2(48.48, -29.5), vec2(48.6, -29.25)) - 0.05);
      red = max(red, istp(0.0, 0.03, bh));
      for (int k = 0; k < 5; k++) { vec2 hp = p - vec2(36.9 + float(k) * 0.42, -28.6 + 0.12 * sin(float(k) * 1.7));   // handprints, sprayed white
        float palm = length(hp / vec2(0.09, 0.11)) - 1.0; float fing = 1e3;
        for (int f = 0; f < 4; f++) fing = min(fing, sdSeg(hp, vec2(-0.06 + float(f) * 0.04, 0.08), vec2(-0.075 + float(f) * 0.05, 0.2 - abs(float(f) - 1.5) * 0.02)) - 0.018);
        wht = max(wht, istp(0.0, 0.02, min(palm * 0.09, fing))); }
      float wear = stp(0.25, 0.65, vnoise(wp * 2.3) * 0.7 + vnoise(wp * 9.0) * 0.3 + 0.15);   // flaked and faded
      c = mix(c, R * (0.8 + 0.3 * vnoise(wp * 5.0)), red * wear * 0.85);
      c = mix(c, W, wht * wear * 0.8);
      return c; }
    float joint(vec3 wp){                                                                       // vertical joints splitting the walls into blocks
      float u = wp.x + wp.z, f = fract(u / 5.3 + 0.7 * vnoise(vec3(wp.x * 0.03, wp.y * 0.01, wp.z * 0.03)));
      return istp(0.0, 0.025, min(f, 1.0 - f)) * stp(0.35, 0.6, vnoise(vec3(u * 0.2, wp.y * 0.12, 1.0))) * istp(60.0, 220.0, length(wp - cameraPosition)); }
    float recess(vec3 wp){ float bw = bedW(wp), fb = fract(bw), hard = hash13(vec3(floor(bw), 3.0, 7.0));
      return (1.0 - hard) * pow(sin(3.14159 * fb), 0.6); }                                    // soft beds weathered back between hard ones
    float detailH(vec3 wp){
      float st = istp(0.45, 0.8, abs(gN.y)), w;
      float h = (fbm4(wp * 0.6) - 0.5) * 0.12 * (1.0 - st);
      h += st * (-0.45 * recess(wp) - 0.3 * joint(wp) + (vnoise(vec3(wp.x * 0.9, wp.y * 2.4, wp.z * 0.9)) - 0.5) * 0.06 + (fbm4(wp * 0.25) - 0.5) * 0.35);
      h -= 0.14 * pothole(wp, w);
      float xb = fract((wp.x * 0.6 + wp.z * 0.8) * 0.45 + 5.0 * vnoise(wp * 0.03));                                    // cross-bed ribs standing out on the slickrock
      h += 0.02 * stp(0.8, 0.95, xb) * (1.0 - st) * stp(-3.0, -1.0, wp.y);
      return h; }
    vec3 detailC(vec3 wp, vec3 base){
      float st = istp(0.45, 0.8, gN.y), flatness = stp(0.75, 0.95, gN.y), w;
      vec3 c = strata(wp) * (0.85 + 0.3 * fbm4(wp * 0.08));
      float top = stp(-3.0, -1.0, wp.y);
      // slickrock: cream to salmon, cross-bed lines sweeping across the bare rock, bleached and iron-stained patches
      vec3 sr = mix(vec3(0.82, 0.62, 0.47), vec3(0.88, 0.76, 0.62), stp(0.35, 0.7, fbm4(wp * 0.035)));
      sr = mix(sr, vec3(0.72, 0.42, 0.28), stp(0.6, 0.8, fbm4(wp * 0.07 + 5.0)) * 0.6);
      float xb = fract((wp.x * 0.6 + wp.z * 0.8) * 0.45 + 5.0 * vnoise(wp * 0.03));
      sr *= 1.0 - 0.13 * stp(0.8, 0.95, xb) + 0.05 * stp(0.3, 0.6, xb);
      c = mix(c, sr * (0.9 + 0.2 * fbm4(wp * 0.5)), top * (1.0 - st));
      c = varnish(wp, c, st);
      vec3 soil = mix(vec3(0.62, 0.34, 0.2), vec3(0.72, 0.46, 0.3), fbm4(wp * 0.3));          // red sand drifted into hollows and benches
      float crust = stp(0.58, 0.68, fbm4(wp * 1.3 + 2.0)) * stp(0.45, 0.6, fbm4(wp * 0.11));
      soil = mix(soil, vec3(0.13, 0.11, 0.09), crust * 0.85);                                  // black living crust on the sand
      float sand = flatness * (top * stp(0.55, 0.7, fbm4(wp * 0.06 + 7.0)) + (1.0 - top) * stp(0.35, 0.55, fbm4(wp * 0.05 + 3.0)));
      c = mix(c, soil, sand);
      c = mix(c, vec3(0.15, 0.13, 0.11), stp(0.72, 0.8, vnoise(wp * 2.3)) * stp(0.5, 0.7, vnoise(wp * 0.2)) * (1.0 - sand) * top * 0.7);   // black lichen spots
      c = mix(c, vec3(0.8, 0.5, 0.15), stp(0.82, 0.86, vnoise(wp * 9.0 + 4.0)) * stp(0.55, 0.7, vnoise(wp * 0.3)) * (1.0 - sand) * 0.5 * istp(4.0, 25.0, length(wp - cameraPosition)));   // orange lichen rosettes
      float ph = pothole(wp, w);
      c = mix(c, vec3(0.38, 0.26, 0.18), ph * 0.55);
      c = mix(c, vec3(0.32, 0.4, 0.5), w * 0.9);                                                // rainwater, holding the sky
      c *= 1.0 - st * (0.22 * recess(wp) + 0.5 * joint(wp));
      c = rockArt(wp, c, st);
      return c * base; }`;                                                                       // base = baked sky occlusion
  addDetail(ter.material, TER_GLSL, { bump: 1.2, fade: [20, 160], eps: 0.03 });
  ter.castShadow = !phone; scene.add(ter);
  const wallMat = addDetail(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true }), TER_GLSL, { bump: 1.3, fade: [20, 200], eps: 0.03, full3d: true });
  const sc = sideCanyonMesh(wallMat, phone), mc = mainCanyonMesh(wallMat, phone);
  sc.castShadow = mc.castShadow = !phone; scene.add(sc, mc);

  scene.add(new THREE.HemisphereLight(0xa8bcd8, 0x8a4a30, phone ? 1.5 : 1.1));
  const sun = new THREE.DirectionalLight(0xffd2a0, phone ? 3.4 : 4.2);
  sun.position.set(40 + SUN.x * 300, SUN.y * 300, -60 + SUN.z * 300); sun.target.position.set(40, -30, -60); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -95; c.right = 95; c.top = 95; c.bottom = -95; c.far = 700; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.12; }

  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  addDetail(rockMat, ROCK_GLSL + /* glsl */`float detailH(vec3 wp){ return (fbm4(wp * 0.9) - 0.5) * 0.3 + (vnoise(wp * vec3(0.6, 4.0, 0.6)) - 0.5) * 0.15; }
    vec3 detailC(vec3 wp, vec3 base){ float st = istp(0.45, 0.8, gN.y); vec3 c = strata(wp) * (0.8 + 0.35 * fbm4(wp * 0.2)); c = varnish(wp, c, st);
      return mix(c, c * 0.55, istp(-0.2, 0.4, gN.y) * 0.6); }`, { bump: 1.2, fade: [10, 120], eps: 0.03, full3d: true });

  scene.add(village());
  scene.add(bridge(phone));
  scene.add(river());
  const v = vegetation(phone); scene.add(...v);
  scene.add(boulders(rockMat, phone));
  scene.add(ravens());

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`uniform vec3 uSun; vec3 skyColor(vec3 d){
    float e = clamp(d.y, -0.2, 1.0), s = max(dot(d, uSun), 0.0);
    vec3 c = mix(vec3(0.86, 0.74, 0.62), vec3(0.5, 0.62, 0.8), stp(0.0, 0.25, e));
    c = mix(c, vec3(0.2, 0.36, 0.66), stp(0.2, 0.8, e));
    c += vec3(1.0, 0.68, 0.38) * pow(s, 5.0) * 0.55 + vec3(1.0, 0.85, 0.6) * pow(s, 60.0) * 1.4;
    // towering cumulus over the plateau, lit warm on the sun side
    vec2 uv = d.xz / max(d.y + 0.06, 0.06); float cl = fbm4(vec3(uv * 0.5, 7.0)) + 0.25 * fbm4(vec3(uv * 2.0, 8.0));
    float m = stp(0.62, 0.8, cl) * stp(0.02, 0.12, e) * istp(0.35, 0.6, e);
    vec3 cc = mix(vec3(0.55, 0.56, 0.64), vec3(1.0, 0.86, 0.72), stp(0.66, 0.9, cl) * (0.4 + 0.6 * s));
    c = mix(c, cc, m * 0.9);
    return c; }`, { uSun: { value: SUN } }));
  const sg = glowSprite(0xffe9c8, 70, 0.3); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.3, radius: 0.5, threshold: 1.25 }, exposure: 1.0 };
}

// the cliff village: stone rooms of coursed masonry, some two storeys, a round tower, beam ends, doors and ladders
function village() {
  const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  addDetail(stone, /* glsl */`
    // dressed sandstone blocks laid in wavy courses, thick mud mortar chinked with small spalls, patches of old plaster
    float course(vec3 wp, out float joint, out float id, out float dome){
      float u0 = wp.x + wp.z, y = wp.y / 0.23 + 0.35 * vnoise(vec3(u0 * 0.7, 1.0, 2.0)); float row = floor(y), fy = fract(y);
      float u = u0 / (0.28 + 0.32 * hash13(vec3(row, 2.0, 1.0))) + hash13(vec3(row, 1.0, 1.0)) * 3.0; float b = floor(u), fu = fract(u);
      id = hash13(vec3(row, b, 3.0));
      joint = max(max(istp(0.0, 0.12, fy), stp(0.9, 1.0, fy)), max(istp(0.0, 0.08, fu), stp(0.93, 1.0, fu)));
      vec2 q = vec2(fu * 2.0 - 1.0, fy * 2.0 - 1.0); dome = sqrt(max(0.0, 1.0 - q.x * q.x * 0.5 - q.y * q.y * 0.8));
      return fy; }
    float detailH(vec3 wp){ float j, id, dm; course(wp, j, id, dm); return dm * 0.03 - j * 0.03; }
    vec3 detailC(vec3 wp, vec3 base){ float j, id, dm; course(wp, j, id, dm);
      vec3 c = mix(vec3(0.6, 0.5, 0.38), vec3(0.55, 0.42, 0.32), stp(0.4, 0.7, id));
      c = mix(c, vec3(0.6, 0.57, 0.52), stp(0.8, 0.95, id)) * (0.85 + 0.25 * vnoise(wp * 6.0));
      float spall = stp(0.6, 0.75, vnoise(wp * 18.0)) * j;
      c = mix(c, vec3(0.5, 0.41, 0.31), j * 0.6);                                          // mud mortar
      c = mix(c, vec3(0.42, 0.38, 0.33), spall * 0.8);                                       // chinking spalls
      float pl = stp(0.62, 0.7, fbm4(wp * 0.9)); c = mix(c, vec3(0.62, 0.54, 0.44), pl * 0.7); // remnants of plaster
      c = mix(c, c * 0.5, istp(-31.2, -30.4, wp.y));                                          // dirt at the base
      c = mix(c, c * 0.45, stp(0.55, 0.8, vnoise(vec3(wp.x * 0.8, wp.y * 0.3, wp.z * 0.8))) * 0.5);   // smoke staining
      return c; }`, { bump: 1.0, fade: [5, 70], eps: 0.01, full3d: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 1 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a5238, roughness: 0.95 });
  const g = new THREE.Group(), R = rand(12), OX = ALC.x - 52;          // layout drawn around x = 52, shifted to the alcove
  const floorY = -31.2;
  const mud = new THREE.MeshStandardMaterial({ color: 0x8c6c4e, roughness: 1 });
  const room = (x0, back, w, d, h, ruined) => { const x = x0 + OX;
    const z = zs(x) - Math.min(19.5 + back, alcBack(x) - d / 2 - 0.5);       // back = metres into the alcove from its mouth, kept off the back wall
    const T = 0.32;
    const seg = (cx, cz, sx, sz, hh) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, hh, sz), stone); b.position.set(cx, floorY + hh / 2 - 0.2, cz); g.add(b); };
    const H = () => ruined ? h * (0.3 + 0.6 * R()) : h;
    for (const sz of [1, -1]) for (let k = 0; k < 3; k++) seg(x - w / 2 + w * (k + 0.5) / 3, z + sz * (d / 2 - T / 2), w / 3 + 0.01, T, H());   // front and back walls
    for (const sx of [1, -1]) for (let k = 0; k < 2; k++) seg(x + sx * (w / 2 - T / 2), z - d / 2 + T + (d - 2 * T) * (k + 0.5) / 2, T, (d - 2 * T) / 2 + 0.01, H());
    if (!ruined) {                                                           // mud-and-pole roof, doorway or window facing out, beam ends below the roof
      const rf = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.22, d + 0.12), mud); rf.position.set(x, floorY + h - 0.1, z); g.add(rf);
      const door = R() < 0.5;
      const o = new THREE.Mesh(new THREE.BoxGeometry(door ? 0.55 : 0.35, door ? 0.95 : 0.35, 0.1), dark);
      o.position.set(x + (R() - 0.5) * w * 0.4, floorY + (door ? 0.3 : h * 0.55), z + d / 2 + 0.02); g.add(o);
      for (let k = 0; k < Math.floor(w / 0.6); k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 5), wood); b.rotation.x = Math.PI / 2; b.position.set(x - w / 2 + 0.35 + k * 0.6, floorY + h - 0.35, z + d / 2 + 0.2); g.add(b); }
    } else {                                                                 // a roofless shell: dark fill and fallen stone inside
      const f = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * T, 0.1, d - 2 * T), mud); f.position.set(x, floorY - 0.15, z); g.add(f);
    }
    return z;
  };
  // ground floor rooms across the alcove floor, deeper ones taller, a second storey in the middle
  const rooms = [[40, 6, 3.2, 3, 2.4, 1], [43.6, 5, 3.6, 3.2, 2.6, 0], [47.4, 7, 3.0, 3, 2.5, 0], [50.6, 7.5, 3.4, 3.4, 5.0, 0], [54.4, 7, 3.2, 3, 2.6, 0],
    [57.8, 6, 3.4, 3.2, 2.7, 0], [61.2, 5, 3.0, 3, 2.4, 1], [64.0, 4, 2.6, 2.6, 1.6, 1], [52.2, 3.2, 2.6, 2.4, 1.3, 1]];
  for (const r of rooms) room(r[0], r[1], r[2], r[3], r[4], r[5]);
  for (const r of [[67.4, 4.5, 3.0, 2.8, 2.4, 0], [35.4, 4, 2.8, 2.6, 2.0, 1], [56.4, 9.5, 2.6, 2.4, 2.0, 0], [46.0, 9.5, 2.4, 2.2, 1.8, 0]]) room(r[0], r[1], r[2], r[3], r[4], r[5]);
  // T-shaped doorways on the tall rooms: a narrow lower slot under a wider upper opening
  for (const x0 of [50.6]) { const x = x0 + OX, z = zs(x) - Math.min(19.5 + 7.5, alcBack(x) - 2.2) + 1.62;
    const lo = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.1), dark); lo.position.set(x, floorY + 2.9, z); g.add(lo);
    const hi = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.1), dark); hi.position.set(x, floorY + 3.45, z); g.add(hi); }
  // roofed kiva in the plaza: a low round wall flush with the floor, a beam-and-mud roof, the hatch and its ladder poking out
  { const x = 61.5 + OX, z = zs(x) - 21.0;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.45, 28), stone); wall.position.set(x, floorY + 0.2, z); g.add(wall);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.8), dark); hatch.position.set(x, floorY + 0.44, z); g.add(hatch);
    for (const s of [-0.2, 0.2]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 3.4, 5), wood); pole.position.set(x + s, floorY + 1.5, z + 0.2); pole.rotation.x = 0.28; g.add(pole); }
    for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 4), wood); r.rotation.z = Math.PI / 2; r.position.set(x, floorY + 0.8 + k * 0.6, z + 0.2 + (0.8 + k * 0.6 - 1.5) * Math.tan(0.28)); g.add(r); } }
  // a granary tucked onto a ledge high on the wall beyond the alcove, reached by toe-holds pecked into the rock
  { const x = 93, P = sideParams(x, true), H = P.rT > 0 ? (plateau(x, zs(x) - P.rT) - 4.2 + 31) : 27, ly = -31 + H * 0.36;
    const wp = wallPoint(x, ly + 0.3, true);
    const gr = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.1, 2, 1, 1), stone); gr.position.set(wp.x, ly + 0.55, wp.z + 0.35); g.add(gr);
    const gd = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), dark); gd.position.set(wp.x, ly + 0.6, wp.z + 0.92); g.add(gd);
    for (let k = 0; k < 13; k++) { const y = -30.6 + k * (ly - -30.6) / 13, q = wallPoint(x - 1.4 + (k % 2) * 0.5 + Math.sin(k * 0.7) * 0.3, y, true);
      const th = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), dark); th.scale.set(1.2, 0.6, 0.5); th.position.set(q.x, y, q.z + 0.02); g.add(th); } }
  // round tower
  const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.85, 4.4, 20, 1, false), stone); tw.position.set(45.6 + OX, floorY + 2.0, zs(45.6 + OX) - 21.5); g.add(tw);
  const twd = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.1), dark); twd.position.set(45.6 + OX, floorY + 3.0, tw.position.z + 1.78); g.add(twd);
  // ladders leaning on the two-storey room and the tower
  for (const [x, z0, h] of [[49.6 + OX, zs(49.6 + OX) - 25.1, 3.4], [44.2 + OX, zs(44.2 + OX) - 19.7, 2.6]]) {
    for (const s of [-0.22, 0.22]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, h + 0.8, 5), wood); pole.position.set(x + s, floorY + h / 2, z0 + 0.45); pole.rotation.x = -0.22; g.add(pole); }
    for (let k = 0; k < 6; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4), wood); r.rotation.z = Math.PI / 2; r.position.set(x, floorY + 0.4 + k * h / 6, z0 + 0.45 + 0.22 * (0.4 + k * h / 6) * 0.22); g.add(r); }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const m = mergeGroup(g);
  // rubble below the ruined rooms and spilling over the bench lip
  const rb = rockGeometry({ detail: 1, seed: 4, tint: [0.45, 0.35, 0.26], flat: 0.2 });
  const rmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, color: 0xd8b898 });
  const list = []; for (let i = 0; i < 160; i++) { const x = 37 + OX + R() * 30, back = R() * 9; const z = zs(x) - Math.min(19.5 + back, alcBack(x) - 0.6) + (R() < 0.3 ? 1.5 : 0); const s = 0.12 + Math.pow(R(), 2) * 0.35; list.push({ x, y: floorY - 0.2 + s * 0.2, z, s, sy: s * 0.7, ry: R() * 6 }); }
  m.add(instances(rb, rmat, list));
  return m;
}

// plank-and-rope bridge across the side canyon, sagging, a few planks gone
function bridge(phone) {
  const x = BRIDGE_X, z0 = zs(x) + 23, z1 = zs(x) - 23, y0 = height(x, z0), y1 = height(x, z1);
  const L = z0 - z1, sag = 3.6, W = 1.3;
  const deckY = t => y0 + (y1 - y0) * t - sag * 4 * t * (1 - t) + 0.25;
  const rope = new THREE.MeshStandardMaterial({ color: 0x8e7856, roughness: 0.95 });
  addDetail(rope, /* glsl */`float detailH(vec3 wp){ return 0.0; } vec3 detailC(vec3 wp, vec3 base){ return base * (0.75 + 0.35 * vnoise(wp * vec3(30.0))); }`, { bump: 0, fade: [1, 2] });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a6448, roughness: 0.95 });
  addDetail(wood, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp * vec3(40.0, 4.0, 4.0)) - 0.5) * 0.004; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.6 + 0.5 * vnoise(wp * vec3(30.0, 2.0, 2.0))); return mix(c, vec3(0.5, 0.48, 0.44), stp(0.55, 0.75, vnoise(wp * 4.0)) * 0.6); }`, { bump: 1.0, fade: [3, 40], eps: 0.005, full3d: true });
  const g = new THREE.Group(), R = rand(31);
  const curve = (dx, lift, sagK) => { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3(x + dx, y0 + (y1 - y0) * t - sag * sagK * 4 * t * (1 - t) + lift, z0 - t * L)); } return new THREE.CatmullRomCurve3(pts); };
  const ropes = [];
  for (const s of [-1, 1]) { ropes.push(new THREE.TubeGeometry(curve(s * W / 2, 0.2, 1), 80, 0.035, 5)); ropes.push(new THREE.TubeGeometry(curve(s * (W / 2 + 0.05), 1.25, 0.85), 80, 0.03, 5)); }
  for (let t = 0.03; t < 0.98; t += 0.035) for (const s of [-1, 1]) {                   // suspender cords from hand rope to deck
    const a = new THREE.Vector3(x + s * W / 2, deckY(t) - 0.03, z0 - t * L), b = new THREE.Vector3(x + s * (W / 2 + 0.05), y0 + (y1 - y0) * t - sag * 0.85 * 4 * t * (1 - t) + 1.25, z0 - t * L);
    ropes.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.012, 3)); }
  const planks = [];
  for (let t = 0.0; t <= 1.0; t += 0.0085) { if (R() < 0.08 && t > 0.1 && t < 0.9) continue; const tilt = R() < 0.06 ? (R() - 0.5) * 0.9 : (R() - 0.5) * 0.06;
    const dy = (deckY(t + 0.001) - deckY(t)) / (0.001 * L);
    planks.push({ x: x + (R() - 0.5) * 0.06, y: deckY(t), z: z0 - t * L, sx: W * (0.92 + R() * 0.12), sy: 0.035, sz: 0.24, rx: Math.atan(dy) * -1 + tilt * 0.2, rz: tilt, ry: (R() - 0.5) * 0.05 }); }
  g.add(new THREE.Mesh(mergeGeometries(ropes.map(r => { r.deleteAttribute('uv'); return r; })), rope));
  g.add(instances(new THREE.BoxGeometry(1, 1, 1), wood, planks));
  for (const [zz, yy, dir] of [[z0, y0, 1], [z1, y1, -1]]) for (const s of [-1, 1]) {    // anchor posts with lashings and stakes
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.2, 7), wood); post.position.set(x + s * (W / 2 + 0.15), yy + 0.7, zz + dir * 0.6); post.rotation.x = dir * 0.12; g.add(post);
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 4, 10), rope); l.rotation.x = Math.PI / 2; l.position.set(post.position.x, yy + 0.3 + k * 0.08, post.position.z); g.add(l); }
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 5), wood); stake.position.set(x + s * 1.3, yy + 0.2, zz + dir * 2.6); stake.rotation.x = -dir * 0.4; g.add(stake);
    ropes.length = 0; g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(post.position.x, yy + 1.5, post.position.z), new THREE.Vector3(stake.position.x, yy + 0.5, stake.position.z)), 1, 0.025, 4), rope));
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return mergeGroup(g);
}

// the river far below: silty green-brown, white water over the rapids
function river() {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 160); const p = geo.attributes.position; const pos = [];
  const N = 200, Lz = 3600; const vtx = [], idx = [];
  for (let i = 0; i <= N; i++) { const z = 400 - i * Lz / N, c = rx(z); for (const s of [-1, 1]) vtx.push(c + s * 22, -182.3, z); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    uniforms: { uFog: { value: FOG }, uSun: { value: SUN } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uFog; uniform vec3 uSun; varying vec3 vW; ${GLSL_NOISE}
      void main(){ float dist = length(cameraPosition - vW);
        vec3 c = mix(vec3(0.16, 0.2, 0.12), vec3(0.3, 0.26, 0.16), vnoise(vec3(vW.xz * 0.05, 1.0)));
        float rap = stp(0.62, 0.75, fbm4(vec3(vW.xz * vec2(0.08, 0.02), 2.0))); float foam = stp(0.45, 0.7, vnoise(vec3(vW.xz * 0.6, 3.0))) * rap;
        c = mix(c, vec3(0.85, 0.85, 0.8), foam * 0.85 + rap * 0.15);
        c += vec3(0.4, 0.35, 0.3) * 0.15;
        c = mix(c, uFog, 1.0 - exp(-pow(0.00042 * dist, 2.0)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  return new THREE.Mesh(g, m);
}

// juniper on the rims and benches: twisted shreddy trunks under dense dark scale-leaf crowns; grey sage all around
function vegetation(phone) {
  const R = rand(91), trees = [], sage = [];
  const ok = (x, z) => { const y = height(x, z), e = 1.2; const sx = height(x + e, z) - height(x - e, z), sz = height(x, z + e) - height(x, z - e); return Math.hypot(sx, sz) / (2 * e) < 0.35 ? y : null; };
  for (let i = 0; i < (phone ? 900 : 2200) && trees.length < (phone ? 110 : 220); i++) {
    const a = R() * 6.283, d = 4 + Math.pow(R(), 1.3) * 320; const x = CAM.x + Math.cos(a) * d, z = CAM.z + Math.sin(a) * d;
    if (Math.abs(x - BRIDGE_X) < 3 && Math.abs(z - zs(x)) < 30) continue; { const dx = x - CAM.x, dz = z - CAM.z; if (Math.hypot(dx, dz) < 14) continue; if (inView(x, z, 70, 0.6)) continue; }
    const y = ok(x, z); if (y === null) continue; if (y > -1 && fbm(x / 40, z / 40, 3, 3) < 0.42) continue;
    const s = 2.5 + R() * 4; trees.push({ x, y: y - 0.2, z, s, sx: s * (0.7 + R() * 0.5), sz: s * (0.7 + R() * 0.5), ry: R() * 6.3, rz: (R() - 0.5) * 0.3 });
  }
  for (let i = 0; i < (phone ? 2500 : 6000); i++) {
    const a = R() * 6.283, d = 5 + Math.pow(R(), 1.5) * 150; const x = CAM.x + Math.cos(a) * d, z = CAM.z + Math.sin(a) * d; const y = ok(x, z); if (y === null) continue;
    if (inView(x, z, 12, 0.7)) continue;
    if (fbm(x / 15, z / 15, 4, 3) < 0.38) continue; const s = 0.25 + R() * R() * 0.5; sage.push({ x, y: y + s * 0.25, z, s, sy: s * 0.85, ry: R() * 6.3 });
  }
  const trunkParts = []; const tr = rand(5);
  for (let k = 0; k < 3; k++) { const a = tr() * 6.283, pts = [new THREE.Vector3(0, -0.05, 0)]; let p = new THREE.Vector3();
    for (let j = 1; j <= 4; j++) { p = p.clone().add(new THREE.Vector3(Math.cos(a + j) * 0.06 + (tr() - 0.5) * 0.05, 0.14, Math.sin(a + j) * 0.06)); pts.push(p); }
    trunkParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035 - k * 0.006, 6)); }
  const trunk = mergeGeometries(trunkParts.map(t => { t.deleteAttribute('uv'); return t; }));
  const bark = new THREE.MeshStandardMaterial({ color: 0x6a5a4a, roughness: 0.95 });
  addDetail(bark, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp * vec3(30.0, 3.0, 30.0)) - 0.5) * 0.02; }
    vec3 detailC(vec3 wp, vec3 base){ return mix(base * (0.6 + 0.6 * vnoise(wp * vec3(25.0, 2.0, 25.0))), vec3(0.62, 0.6, 0.56), stp(0.55, 0.7, vnoise(wp * 6.0)) * 0.5); }`, { bump: 1.0, fade: [3, 40], eps: 0.01, full3d: true });
  const leafTex = leafClusterTex({ seed: 15, hue: 95, n: 70, kind: 'needle', sat: 16, light: 32 });
  const crownMat = leafMaterial(leafTex, { tint: 0xa8b898, translucency: 0.05 }); crownMat.roughness = 0.85; crownMat.emissive.set(0x1c2418); crownMat.emissiveIntensity = 0.6;
  const clump = clumpGeometry({ n: phone ? 18 : 28, seed: 16, flat: 0.5, card: 0.9 });
  const crowns = [];
  for (const t of trees) for (let k = 0; k < 4; k++) { const a = R() * 6.283, rr = R() * 0.18 * t.s;
    crowns.push({ x: t.x + Math.cos(a) * rr, y: t.y + t.s * (0.42 + R() * 0.25), z: t.z + Math.sin(a) * rr, s: t.s * (0.2 + R() * 0.12), sy: t.s * 0.18, ry: R() * 6.3 }); }
  const sageMat = leafMaterial(sageTex(), { tint: 0xffffff, translucency: 0.0 }); sageMat.roughness = 0.9; sageMat.emissive.set(0x3a4038); sageMat.emissiveIntensity = 0.45;
  const sageGeo = clumpGeometry({ n: 30, seed: 18, flat: 1.0, card: 0.6 });
  return [instances(trunk, bark, trees), instances(clump, crownMat, crowns), instances(sageGeo, sageMat, sage, { shadow: false })];
}

// big sagebrush: woody grey twigs carrying small silver-green three-lobed leaves, pale and dusty
function sageTex() {
  const r = rand(77);
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x0 = w * (0.2 + r() * 0.6), y0 = h * (0.25 + r() * 0.6), a = -Math.PI / 2 + (r() - 0.5) * 1.6, L = w * (0.15 + r() * 0.2);
      g.strokeStyle = `hsl(30, 8%, ${30 + r() * 12}%)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke();
      for (let k = 0; k < 14; k++) { const t = 0.2 + 0.8 * k / 14, px = x0 + Math.cos(a) * L * t + (r() - 0.5) * 6, py = y0 + Math.sin(a) * L * t + (r() - 0.5) * 6;
        g.fillStyle = `hsl(${85 + r() * 25}, ${10 + r() * 10}%, ${52 + r() * 18}%)`;
        g.save(); g.translate(px, py); g.rotate(a + (r() - 0.5) * 2.2); g.beginPath(); g.ellipse(0, 0, 4.5, 2, 0, 0, 6.283); g.fill(); g.restore(); }
    }
  });
}

function boulders(mat, phone) {
  const geo = rockGeometry({ detail: phone ? 2 : 3, seed: 21, facet: 0.25, strata: 0.6, tint: [0.6, 0.5, 0.4], flat: 0.3 });
  geo.deleteAttribute('color');
  const R = rand(23), list = [];
  for (let i = 0; i < (phone ? 260 : 600); i++) { const a = R() * 6.283, d = 2 + Math.pow(R(), 1.6) * 200; const x = CAM.x + Math.cos(a) * d, z = CAM.z + Math.sin(a) * d;
    const dc = Math.hypot(x - CAM.x, z - CAM.z); if (dc < 3) continue; const y = height(x, z);
    if (Math.max(Math.abs(height(x + 1.2, z) - y), Math.abs(height(x - 1.2, z) - y), Math.abs(height(x, z + 1.2) - y), Math.abs(height(x, z - 1.2) - y)) > 1.2) continue;   // never on or against a cliff
    const s = (0.15 + Math.pow(R(), 3.5) * 3.0) * Math.min(1, 0.15 + dc / 40);
    list.push({ x, y: y + s * 0.1, z, sx: s * (1 + R() * 0.5), sy: s * (0.5 + R() * 0.4), sz: s, ry: R() * 6.3 }); }
  return instances(geo, mat, list);
}

function ravens() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, -0.55, 0.08, 0.05, 0, 0, 0.15, 0, 0, -0.3, 0, 0, 0.15, 0.55, 0.08, 0.05, 0, 0, 0.15, -0.07, 0, 0.45, 0.07, 0, 0.45], 3));
  g.computeVertexNormals();
  const m = new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.DoubleSide, fog: true });
  const R = rand(41), list = [];
  for (const [x, y, z] of [[20, -14, -70], [27, -11, -76], [-60, -25, -110], [-30, 10, -160], [5, -55, -48]]) list.push({ x, y, z, s: 1.4, ry: R() * 6.3, rz: (R() - 0.5) * 0.5 });
  return instances(g, m, list, { shadow: false });
}
export { height as ground };
