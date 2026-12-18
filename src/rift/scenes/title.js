// FNPH Raid: opening screen background. Night raid on a hospital compound: a red storm vortex full of
// ribbed winged beasts, a burning ward, green-lit colonnades behind a perimeter wall with razor wire,
// palms, a wet courtyard that mirrors the fire, and the Kestrel (the player's mecha) standing on a
// broken wall in the foreground. Original design throughout; the compound is generic, not a real plan.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, smooth, rand, hex, mixc, addDetail, mergeGroup, skyDome, rockGeometry, glowSprite, GLSL_NOISE } from './lib.js';
import { Rig, buildMech, buildGunship, mechMaterials } from './mech.js';
import { canvasTex, trunkGeometry, barkMaterial, fernGeometry, frondTex, leafMaterial, clumpGeometry, leafClusterTex, instances } from './veg.js';

export const meta = { name: 'Opening screen', id: 'title', chapter: 'Menu' };

const V = new THREE.Vector3(0.32, 0.52, -0.79).normalize();          // the eye of the storm
const FIRE = new THREE.Vector3(15, 8, -38);                           // the burning ward
const FOG = new THREE.Color().setRGB(0.07, 0.014, 0.012);

// ---------- sky: a slow red vortex, smoke banks low down, the fire's glow on the horizon ----------
const SKY = /* glsl */`
uniform vec3 uV; uniform vec3 uF; uniform float uT;
vec3 skyColor(vec3 d){
  vec3 T = normalize(cross(uV, vec3(0.0, 1.0, 0.0))), B = cross(T, uV);
  vec2 p = vec2(dot(d, T), dot(d, B)) / (1.0 + max(dot(d, uV), -0.9));       // stereographic about the eye
  float r = length(p);
  float th = atan(p.y, p.x) + 2.4 * log(r + 0.04) - uT * 0.02;                 // logarithmic spiral arms
  vec2 u = vec2(cos(th), sin(th)) * (1.2 + r * 1.6);
  float c1 = fbm(vec3(u * 1.7, r * 3.0 + 1.0));
  float c2 = fbm4(vec3(u * 5.0 + 7.0, r * 9.0));
  float dens = smoothstep(0.38, 0.72, c1 * 0.75 + c2 * 0.35);
  float inner = exp(-r * 2.2);
  vec3 col = mix(vec3(0.035, 0.004, 0.004), vec3(0.42, 0.04, 0.02), dens) * (0.3 + 1.1 * inner);
  col += vec3(1.1, 0.18, 0.05) * smoothstep(0.6, 0.95, c2) * dens * inner * 0.7;                // bright filaments in the arms
  col += vec3(1.8, 0.55, 0.18) * exp(-r * r * 160.0) * 0.8 + vec3(0.6, 0.07, 0.02) * exp(-r * 7.0) * 0.35;   // the glowing eye
  // smoke banks low in the sky, underlit by the fire
  float hz = istp(0.0, 0.32, d.y);
  float smk = smoothstep(0.42, 0.7, fbm(vec3(d.xz / max(d.y + 0.25, 0.05) * 1.2, 3.0) + vec3(0.0, uT * 0.01, 0.0)));
  float fg = exp(-pow(acos(clamp(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uF.x, 0.0, uF.z))), -1.0, 1.0)) * 2.2, 2.0));
  col = mix(col, vec3(0.02, 0.006, 0.005), smk * hz * 0.85);
  col += vec3(0.8, 0.18, 0.04) * fg * hz * hz * (0.4 + 0.7 * smk);
  col = mix(col, vec3(0.09, 0.015, 0.012), istp(-0.08, 0.02, d.y));
  return col; }`;

// ---------- the Kestrel ----------
// standing on the broken wall, weight on the right leg, turned toward the burning ward; seen from behind-left
const ARMOR = /* glsl */`
  float detailH(vec3 wp){ return fbm4(wp * 9.0) * 0.004 - smoothstep(0.62, 0.7, fbm4(wp * 3.3 + 2.0)) * 0.006; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = base * (0.82 + 0.3 * fbm4(wp * 2.2));
    float streak = smoothstep(0.55, 0.8, fbm4(wp * vec3(7.0, 0.9, 7.0) + 3.0));                     // rust running down the plates
    c = mix(c, vec3(0.32, 0.12, 0.05), streak * 0.55);
    float chip = smoothstep(0.7, 0.73, fbm4(wp * 12.0 + 11.0)) * smoothstep(0.45, 0.6, fbm4(wp * 2.0 + 4.0));                                     // paint chipped to bare metal
    c = mix(c, vec3(0.08, 0.075, 0.07), chip);
    c = mix(c, c * 0.45, smoothstep(0.5, 0.85, fbm4(wp * 1.3 + 5.0)) * 0.5);                      // soot
    return c; }`;
const STEEL = /* glsl */`
  float detailH(vec3 wp){ return fbm4(wp * 14.0) * 0.003; }
  vec3 detailC(vec3 wp, vec3 base){ return base * (0.75 + 0.45 * fbm4(wp * 4.0)) + vec3(0.06, 0.03, 0.01) * smoothstep(0.6, 0.8, fbm4(wp * 3.0 + 1.0)); }`;

function plate(w, h, d, { r = 0.11, taper = [1, 1], shear = 0 } = {}) {      // a bevelled box, narrower at the top or bottom
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h + 0.5, s = taper[0] + (taper[1] - taper[0]) * t; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * (1 + (s - 1) * 0.5) + shear * (t - 0.5)); }
  g.computeVertexNormals(); return g;
}
function kestrel({ ivory, steel, glow, hot }) {
  const root = new THREE.Group();
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
  const joint = (parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); parent.add(g); return g; };
  const ball = r => new THREE.SphereGeometry(r, 16, 12);
  const cyl = (r0, r1, h, s = 14) => new THREE.CylinderGeometry(r0, r1, h, s);

  // legs: hip joint at y 3.8; the left foot stands higher on the wall
  const pelvis = joint(root, 0, 3.85, 0);
  add(pelvis, plate(1.25, 0.5, 0.78, { taper: [0.8, 1] }), steel, 0, 0, 0);
  add(pelvis, plate(0.9, 0.7, 0.14, { taper: [0.75, 1] }), ivory, 0, -0.3, 0.45, 0.25, 0, 0);                          // rear skirt
  for (const s of [-1, 1]) {                                                                         // skirt plates
    add(pelvis, plate(0.55, 0.75, 0.12, { taper: [0.75, 1] }), ivory, s * 0.55, -0.25, -0.05, 0, s * 0.35, s * 0.22);
    add(pelvis, plate(0.5, 0.6, 0.1, { taper: [0.8, 1] }), ivory, s * 0.3, -0.2, 0.42, -0.25, 0, 0);
  }
  const leg = (s, bendH, bendK, bendA, rot) => {
    const hip = joint(pelvis, s * 0.42, -0.15, 0, bendH, rot, s * 0.05);
    add(hip, ball(0.24), steel, 0, 0, 0);
    add(hip, plate(0.5, 1.4, 0.58, { taper: [0.82, 1] }), steel, 0, -0.75, 0);
    add(hip, plate(0.34, 1.2, 0.62, { taper: [0.75, 1.05] }), ivory, s * 0.2, -0.72, 0.02, 0, 0, s * 0.05);   // outer thigh armour
    add(hip, plate(0.46, 0.5, 0.2, { taper: [0.8, 1] }), ivory, 0, -0.5, -0.33, 0.1, 0, 0);
    const knee = joint(hip, 0, -1.5, 0, bendK, 0, 0);
    add(knee, ball(0.25), steel, 0, 0, 0);
    add(knee, plate(0.46, 0.5, 0.22, { taper: [0.6, 1], r: 0.08 }), ivory, 0, 0.08, -0.26, -0.25, 0, 0);        // knee guard
    add(knee, plate(0.5, 1.65, 0.55, { taper: [1.15, 0.85] }), steel, 0, -0.9, 0.02);
    add(knee, plate(0.56, 1.5, 0.3, { taper: [1.2, 0.85], shear: -0.08 }), ivory, 0, -0.85, -0.2);              // shin plate
    add(knee, plate(0.2, 1.0, 0.4, { taper: [1, 0.7] }), ivory, s * 0.3, -1.0, 0.05, 0, 0, s * 0.06);           // calf fin
    for (const k of [0, 1]) add(knee, cyl(0.05, 0.05, 0.9, 8), steel, s * 0.12 * (k ? -1 : 1), -0.9, 0.3, 0.1, 0, 0);   // pistons
    const ankle = joint(knee, 0, -1.78, 0, bendA, 0, 0);
    add(ankle, ball(0.2), steel, 0, 0, 0);
    add(ankle, plate(0.66, 0.32, 1.25, { taper: [1.1, 0.85] }), steel, 0, -0.22, -0.12);
    add(ankle, plate(0.6, 0.18, 0.55, { r: 0.05 }), ivory, 0, -0.08, -0.52, 0.12, 0, 0);                         // toe cap
    add(ankle, plate(0.5, 0.25, 0.3), ivory, 0, -0.12, 0.45, -0.2, 0, 0);                                         // heel spur
  };
  leg(-1, -0.32, 0.55, -0.22, 0.12);          // left leg steps up onto the higher block
  leg(1, 0.1, 0.12, -0.2, -0.05);
  // waist and chest
  const waist = joint(pelvis, 0, 0.3, 0, 0.06, -0.12, 0.02);
  add(waist, cyl(0.36, 0.46, 0.55, 18), steel, 0, 0.2, 0);
  for (let i = 0; i < 4; i++) add(waist, cyl(0.44 - i * 0.02, 0.44 - i * 0.02, 0.06, 18), ivory, 0, 0.02 + i * 0.13, 0);   // ribbed waist rings
  const chest = joint(waist, 0, 0.55, 0, 0.04, 0, 0);
  add(chest, plate(1.6, 1.2, 1.0, { taper: [0.66, 1.1], r: 0.1 }), ivory, 0, 0.58, 0);
  add(chest, plate(0.62, 0.7, 0.18, { taper: [0.7, 1] }), ivory, -0.36, 0.7, -0.5, -0.12, 0.25, 0);               // chest plates, angled
  add(chest, plate(0.62, 0.7, 0.18, { taper: [0.7, 1] }), ivory, 0.36, 0.7, -0.5, -0.12, -0.25, 0);
  add(chest, plate(0.9, 0.22, 0.6, { taper: [0.9, 1] }), steel, 0, 1.18, 0.05);                                   // collar
  add(chest, plate(0.32, 0.12, 0.06), glow, 0, 0.5, -0.52);                                                       // chest lamp
  // back pack: two thrusters, cooling fins, a hatch
  const pack = joint(chest, 0, 0.6, 0.6, 0.08, 0, 0);
  add(pack, plate(1.0, 1.05, 0.48, { taper: [0.85, 1] }), ivory, 0, 0, 0);
  for (const s of [-1, 1]) {
    add(pack, cyl(0.17, 0.22, 0.75, 16), steel, s * 0.33, -0.55, 0.18);
    add(pack, new THREE.CircleGeometry(0.16, 16), hot, s * 0.33, -0.93, 0.18, Math.PI / 2, 0, 0);
    for (let k = 0; k < 4; k++) add(pack, plate(0.04, 0.6, 0.3, { r: 0.01 }), steel, s * (0.1 + k * 0.06), 0.15, 0.26);
  }
  add(pack, plate(0.5, 0.45, 0.06), steel, 0, 0.25, 0.25);
  for (const s of [-1, 1]) add(pack, plate(0.1, 0.06, 0.04, { r: 0.015 }), hot, s * 0.42, 0.42, 0.25);                // red marker lights
  for (const s of [-1, 1]) add(pack, plate(0.36, 0.08, 0.04, { r: 0.015 }), glow, s * 0.25, -0.25, 0.245);            // vent glow
  add(pack, cyl(0.025, 0.04, 1.8, 6), steel, -0.38, 1.25, 0.1, -0.25, 0, 0.12);                                         // whip antenna
  add(pack, plate(0.16, 0.5, 0.16), steel, 0.38, 0.65, 0.05);                                                          // sensor mast
  add(pack, plate(0.08, 0.05, 0.04), glow, 0.38, 0.92, -0.04);
  // shoulders and arms
  const arm = (s, sx, sy, el, wr, swing) => {
    const sh = joint(chest, s * 1.02, 1.0, 0.02, swing, 0, s * sx);
    add(sh, ball(0.3), steel, 0, 0, 0);
    add(sh, plate(1.05, 0.7, 1.15, { taper: [1, 0.78], r: 0.22 }), ivory, s * 0.2, 0.3, 0, 0, 0, s * 0.38);       // pauldron
    add(sh, plate(0.7, 0.42, 0.86, { taper: [1, 0.85], r: 0.16 }), ivory, s * 0.32, -0.12, 0, 0, 0, s * 0.62);
    add(sh, plate(0.12, 1.0, 0.6, { taper: [0.35, 1] }), ivory, s * 0.12, 0.85, 0.15, 0.3, 0, s * 0.12);              // shoulder fin
    add(sh, cyl(0.2, 0.18, 1.0), steel, 0, -0.6, 0);
    const elb = joint(sh, 0, -1.12, 0, el, 0, s * sy);
    add(elb, ball(0.21), steel, 0, 0, 0);
    add(elb, plate(0.44, 1.15, 0.5, { taper: [0.85, 1.1] }), ivory, 0, -0.6, 0);
    add(elb, plate(0.12, 1.0, 0.38, { taper: [0.5, 1] }), ivory, s * 0.27, -0.55, 0.05);                           // forearm blade
    const hand = joint(elb, 0, -1.25, 0, wr, 0, 0);
    add(hand, plate(0.34, 0.32, 0.3), steel, 0, 0, 0);
    for (let f = 0; f < 3; f++) add(hand, plate(0.08, 0.3, 0.08, { r: 0.02 }), steel, -0.1 + f * 0.1, -0.26, -0.08, -0.4, 0, 0);
    add(hand, plate(0.08, 0.22, 0.08, { r: 0.02 }), steel, s * -0.18, -0.15, -0.1, -0.3, 0, s * 0.4);
    return hand;
  };
  arm(-1, 0.14, 0.04, -0.28, 0.1, 0.08);
  const rh = arm(1, 0.1, -0.06, -0.55, 0.15, -0.1);
  // rifle held low in the right hand, muzzle down toward the courtyard
  const gun = joint(rh, 0, -0.15, -0.1, 0.95, 0, 0);
  add(gun, plate(0.26, 0.42, 2.4, { r: 0.04 }), steel, 0, 0, -0.6);
  add(gun, plate(0.22, 0.2, 0.9), ivory, 0, 0.25, -0.3);
  add(gun, cyl(0.07, 0.07, 1.4, 10), steel, 0, 0.05, -2.4, Math.PI / 2, 0, 0);
  add(gun, plate(0.14, 0.5, 0.26), steel, 0, -0.38, -0.2, 0.25, 0, 0);
  // neck and head: an angular helm, a cyan visor slit, two long crest fins swept back
  const neck = joint(chest, 0, 1.25, -0.08, 0.1, 0.35, 0);
  add(neck, cyl(0.15, 0.2, 0.35, 12), steel, 0, 0.1, 0);
  const head = joint(neck, 0, 0.45, 0, -0.08, 0, 0); head.scale.setScalar(1.3);
  add(head, plate(0.46, 0.4, 0.54, { taper: [1, 0.85], r: 0.07 }), ivory, 0, 0, 0);
  add(head, plate(0.5, 0.16, 0.3, { taper: [0.8, 1], r: 0.04 }), ivory, 0, -0.17, -0.2, 0.3, 0, 0);             // jaw guard
  add(head, plate(0.4, 0.06, 0.05, { r: 0.015 }), glow, 0, 0.03, -0.28);                                           // visor
  for (const s of [-1, 1]) {
    const fin = joint(head, s * 0.12, 0.18, 0.02, -0.75, s * 0.1, s * 0.32);
    add(fin, plate(0.09, 1.6, 0.3, { taper: [1, 0.2], r: 0.03 }), ivory, 0, 0.78, 0);
    add(fin, plate(0.05, 0.6, 0.12, { taper: [1, 0.3], r: 0.015 }), steel, s * 0.03, 0.25, 0.1);
  }
  add(head, plate(0.1, 0.3, 0.3, { taper: [1, 0.5] }), ivory, 0, 0.28, -0.12, -0.3, 0, 0);
  return root;
}

// ---------- a ribbed, winged beast of the storm: long segmented body, hooked legs, two scythe arms ----------
function beastGeometry() {
  const parts = [];
  const spine = new THREE.CatmullRomCurve3([[0, 0, -1.1], [0, 0.06, -0.6], [0, 0.02, 0], [0, -0.06, 0.6], [0.05, -0.18, 1.2], [0.12, -0.35, 1.6]].map(a => new THREE.Vector3(...a)));
  const body = new THREE.TubeGeometry(spine, 48, 0.12, 8, false);
  { const p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) { const t = uv.getX(i), k = (0.35 + 1.1 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * (1 + 0.25 * Math.max(0, Math.sin(t * 60)));
      const c = spine.getPointAt(t); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); } }
  parts.push(body);
  const hook = (pts, r) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))), 14, r, 5, false);
    const p = g.attributes.position, uv = g.attributes.uv, crv = g.parameters.path; for (let i = 0; i < p.count; i++) { const t = uv.getX(i), k = 1 - 0.85 * t, c = crv.getPointAt(t); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); } return g; };
  for (let i = 0; i < 9; i++) { const z = -0.7 + i * 0.2, L = 0.5 + 0.25 * Math.sin(i * 0.7);
    for (const s of [-1, 1]) parts.push(hook([[0, 0, z], [s * L * 0.6, 0.1, z + 0.05], [s * L, -0.15, z + 0.1], [s * L * 1.05, -0.45, z + 0.02], [s * L * 0.8, -0.6, z - 0.08]], 0.03)); }
  for (const s of [-1, 1]) {                                                                              // the scythe arms, raised and swept forward
    parts.push(hook([[0, 0.05, -0.9], [s * 0.5, 0.6, -1.0], [s * 1.2, 1.0, -0.7], [s * 1.9, 0.9, -0.9], [s * 2.3, 0.4, -1.5], [s * 2.1, 0.0, -1.9]], 0.06));
    // a torn wing membrane from the arm back to the body, scalloped between the ribs
    const arm = new THREE.CatmullRomCurve3([[0, 0.05, -0.9], [s * 0.5, 0.6, -1.0], [s * 1.2, 1.0, -0.7], [s * 1.9, 0.9, -0.9], [s * 2.3, 0.4, -1.5]].map(a => new THREE.Vector3(...a)));
    const N = 18, pos = [];
    for (let k = 0; k < N; k++) { const t0 = k / N, t1 = (k + 1) / N, a0 = arm.getPointAt(t0), a1 = arm.getPointAt(t1);
      const sag = t => 0.25 + 0.2 * Math.abs(Math.sin(t * Math.PI * 4));                                         // scallops
      const b0 = new THREE.Vector3(s * (0.15 + t0 * 1.6), 0.05 - t0 * 0.2, -0.6 + t0 * 1.4 + sag(t0)), b1 = new THREE.Vector3(s * (0.15 + t1 * 1.6), 0.05 - t1 * 0.2, -0.6 + t1 * 1.4 + sag(t1));
      if (k > N - 4) { b0.lerp(a0, 0.6); b1.lerp(a1, 0.6); }
      pos.push(...a0.toArray(), ...b0.toArray(), ...a1.toArray(), ...a1.toArray(), ...b0.toArray(), ...b1.toArray()); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.computeVertexNormals(); parts.push(mg);
    for (let k = 0; k < 6; k++) { const a = k / 6; parts.push(hook([[s * (0.6 + a * 1.4), 0.75 + Math.sin(a * 3) * 0.2, -0.85 - a * 0.1], [s * (0.65 + a * 1.4), 0.4, -0.7], [s * (0.6 + a * 1.4), 0.15, -0.75]], 0.015)); }   // membrane ribs
  }
  const head = new THREE.ConeGeometry(0.13, 0.45, 7); head.rotateX(-Math.PI / 2); head.translate(0, 0, -1.3); parts.push(head);
  return mergeGeometries(parts.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; }));
}

// ---------- the hospital: long single-storey wards with colonnades, cream walls with a green dado ----------
const WALL = /* glsl */`
  float detailH(vec3 wp){ return fbm4(wp * 6.0) * 0.01; }
  vec3 detailC(vec3 wp, vec3 base){
    vec3 c = base * (0.75 + 0.35 * fbm4(wp * 1.2));
    float dado = 1.0 - smoothstep(1.05, 1.1, wp.y);
    c = mix(c, vec3(0.05, 0.16, 0.08) * (0.8 + 0.3 * fbm4(wp * 3.0)), dado * step(0.5, base.r));        // green lower band on the cream walls
    c = mix(c, c * vec3(0.55, 0.5, 0.45), smoothstep(0.55, 0.8, fbm4(wp * vec3(2.0, 0.5, 2.0) + 4.0)) * 0.6);   // rain streaks and mould
    c *= 0.6 + 0.4 * smoothstep(-0.2, 0.6, wp.y);                                                        // dirt splash at the foot
    c *= 1.0 - 0.8 * smoothstep(31.0, 34.0, -wp.z) * smoothstep(2.0, 6.0, wp.y + fbm4(wp * 0.7) * 4.0) * step(wp.z, -30.0);   // soot above the burning windows
    return c; }`;
function wardGeometry(list) {                         // each: [x0, z0, length along x, depth, height, colonnade side (+1 front)]
  const walls = [], roofs = [], windows = [], dark = [];
  for (const [x0, z0, L, D, H, front] of list) {
    const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
    walls.push(box(L, H, D, x0 + L / 2, H / 2, z0));
    walls.push(box(L + 0.4, 0.35, D + 3.6, x0 + L / 2, 0.17, z0 + 0.0));                                // plinth and veranda floor
    // colonnade on the front: square pillars, a beam
    for (let x = x0 + 0.6; x < x0 + L; x += 2.6) walls.push(box(0.36, H - 0.35, 0.36, x, (H - 0.35) / 2 + 0.35, z0 + D / 2 + 1.6));
    walls.push(box(L, 0.4, 0.4, x0 + L / 2, H - 0.2, z0 + D / 2 + 1.6));
    // windows and doors along the front wall, and breeze-block panels
    for (let x = x0 + 1.9, k = 0; x < x0 + L - 1; x += 2.6, k++) {
      if (k % 4 === 2) dark.push(box(1.2, 2.3, 0.1, x, 1.5, z0 + D / 2 + 0.03));
      else if (k % 4 === 0) windows.push(box(1.4, 1.1, 0.08, x, 1.9, z0 + D / 2 + 0.04));
      else windows.push(box(1.2, 1.2, 0.08, x, 1.9, z0 + D / 2 + 0.04));
      if (H > 5) { windows.push(box(1.2, 1.1, 0.08, x, 5.0, z0 + D / 2 + 0.04)); walls.push(box(2.6, 0.18, 1.4, x, 3.7, z0 + D / 2 + 0.7)); }   // upper floor and its balcony slab
    }
    // hipped roof of corrugated sheet, overhanging the colonnade
    const rg = new THREE.PlaneGeometry(L + 1.2, (D + 4.4) * 0.56, 120, 6), p = rg.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, Math.sin(x * 9) * 0.03, -y); }
    rg.computeVertexNormals();
    for (const s of [-1, 1]) { const g = rg.clone(); g.rotateX(s * 0.28); g.rotateY(s > 0 ? 0 : Math.PI); g.translate(x0 + L / 2, H + 0.75, z0 + s * (D + 4.4) * 0.27 + 0.8); roofs.push(g); }
  }
  return { walls: mergeGeometries(walls), roofs: mergeGeometries(roofs), windows: mergeGeometries(windows), dark: mergeGeometries(dark) };
}

// a palm crown: broad arching fronds with leaflets, drooping at the tips, a few dead ones hanging
function palmCrown(k, len) {
  const r = rand(31), parts = [];
  for (let i = 0; i < k; i++) {
    const dead = i >= k - 3, L = len * (0.8 + r() * 0.35) * (dead ? 0.8 : 1), up = dead ? -1.2 : 0.55 - r() * 0.5;
    const g = new THREE.PlaneGeometry(1.0, L, 2, 12); g.translate(0, L / 2, 0);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) / L, x = p.getX(j);
      const ang = up - t * t * 2.0;                                              // rises, then droops at the tip
      const reach = t * L * Math.cos(up - t * t * 1.0), h = t * L * Math.sin(ang) * 0.6;
      p.setXYZ(j, x * (1 - 0.3 * t), h - Math.abs(x) * 0.35, -reach); }        // leaflets fold down into a V
    g.rotateY((i / k) * 6.283 + r() * 0.3); g.computeVertexNormals();
    const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, n.getX(j) * 0.3, 1, n.getZ(j) * 0.3);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// ---------- fire and smoke: billboards facing the camera ----------
function flames(cam, list, phone) {
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 aF; varying vec2 vU; varying vec4 vF; void main(){ vU = uv; vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; varying vec2 vU; varying vec4 vF; ${GLSL_NOISE}
      void main(){ vec2 q = vU - vec2(0.5, 0.0); float n = fbm4(vec3(q.x * 3.0 + vF.x, vU.y * 2.2 - uT * 1.4 + vF.x, vF.y));
        float shape = istp(0.0, 0.5, abs(q.x) * (1.3 + vU.y * 1.8)) * istp(0.15, 1.0, vU.y + n * 0.55) * smoothstep(0.0, 0.08, vU.y);
        float k = shape * smoothstep(0.25, 0.75, n + 0.3 - vU.y * 0.25);
        vec3 c = mix(vec3(1.6, 0.25, 0.03), vec3(3.2, 1.6, 0.5), smoothstep(0.35, 0.9, k)) * k * vF.z;
        gl_FragColor = vec4(c, 1.0); }` });
  const parts = [];
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  for (const [x, y, z, w, h, s] of list) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
    g.lookAt(new THREE.Vector3(cam.position.x - x, 0, cam.position.z - z)); g.translate(x, y, z);
    const a = new Float32Array(g.attributes.position.count * 4); for (let i = 0; i < a.length; i += 4) { a[i] = s * 7.1; a[i + 1] = s * 3.3; a[i + 2] = 1; a[i + 3] = 0; }
    g.setAttribute('aF', new THREE.BufferAttribute(a, 4)); parts.push(g); }
  const mesh = new THREE.Mesh(mergeGeometries(parts), m); mesh.renderOrder = 4; mesh.frustumCulled = false; return mesh;
}
function smoke(list) {
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; varying vec2 vU; varying vec3 vW; ${GLSL_NOISE}
      void main(){ vec2 q = vU - 0.5; float n = fbm(vec3(vW.x * 0.07 - uT * 0.05, vW.y * 0.06 - uT * 0.1, vW.z * 0.07));
        float a = istp(0.05, 0.5, length(q * vec2(1.0, 0.8))) * smoothstep(0.32, 0.55, n);
        float lit = istp(6.0, 18.0, vW.y);                                     // glow of the fire on the underside
        vec3 c = mix(vec3(0.012, 0.006, 0.006), vec3(0.45, 0.1, 0.025), lit * (0.3 + 0.7 * n));
        gl_FragColor = vec4(c, a); }` });
  const parts = list.map(([x, y, z, w, h, ry]) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(ry); g.translate(x, y, z); return g; });
  const mesh = new THREE.Mesh(mergeGeometries(parts), m); mesh.renderOrder = 3; return mesh;
}
function embers(count, center, box, size) {
  const r = rand(77), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = center[0] + (r() - 0.5) * box[0]; pos[i * 3 + 1] = center[1] + r() * box[1]; pos[i * 3 + 2] = center[2] + (r() - 0.5) * box[2]; seed[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uH: { value: box[1] }, uSize: { value: size } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT, uH, uSize; attribute float aS; varying float vA;
      void main(){ vec3 p = position; p.y = position.y + mod(uT * (0.6 + aS) + aS * uH, uH) - aS * uH * 0.2; p.x += sin(uT * (1.0 + aS) + aS * 20.0) * 0.6; p.z += cos(uT * 0.7 + aS * 13.0) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (0.5 + aS) / -mv.z; vA = 0.5 + 0.5 * sin(uT * 6.0 + aS * 40.0); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)); gl_FragColor = vec4(vec3(2.4, 0.7, 0.15) * a * (0.4 + 0.6 * vA), 1.0); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

// a coil of razor wire along a line
function razorWire(a, b, radius = 0.22, turns = 60) {
  const pts = [], A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize();
  const u = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(d, u).normalize();
  for (let i = 0; i <= turns * 12; i++) { const t = i / (turns * 12), th = t * turns * 6.283; pts.push(A.clone().addScaledVector(d, t * L).addScaledVector(u, Math.sin(th) * radius + radius).addScaledVector(v, Math.cos(th) * radius)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 12, 0.012, 3, false);
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0085);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 2000);
  camera.position.set(-0.6, 2.4, 22.5); camera.lookAt(1.0, 6.6, -8); scene.add(camera); camera.updateMatrixWorld();
  const R = rand(5);

  // sky, and the same sky as the reflection source for the wet ground and the armour
  const bgScene = new THREE.Scene(), bgCam = new THREE.PerspectiveCamera(52, 1, 0.1, 5000);
  const skyU = { uV: { value: V }, uF: { value: FIRE.clone().sub(camera.position).normalize() }, uT: { value: 0 } };
  bgScene.add(skyDome(SKY, skyU));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(bgScene, 0, 0.1, 3000).texture; scene.environmentIntensity = 0.3;

  // light: the red storm behind, the fire to the right, a cool green spill from the wards, a dim fill
  scene.add(new THREE.HemisphereLight(0x4a1410, 0x0c0605, 0.3));
  const storm = new THREE.DirectionalLight(0xff4a30, 1.4); storm.position.copy(V).multiplyScalar(80).add(new THREE.Vector3(0, 0, -20)); storm.target.position.set(-3, 3, 0); scene.add(storm, storm.target);
  if (!phone) { storm.castShadow = true; storm.shadow.mapSize.set(2048, 2048); const c = storm.shadow.camera; c.left = -12; c.right = 12; c.top = 12; c.bottom = -12; c.near = 20; c.far = 200; storm.shadow.bias = -0.0008; storm.shadow.normalBias = 0.04; }
  const fireL = new THREE.PointLight(0xff6a20, 2600, 60, 2); fireL.position.set(FIRE.x, 11, FIRE.z + 10); scene.add(fireL);
  const fireL2 = new THREE.PointLight(0xff8030, 50, 30, 2); fireL2.position.set(12, 3.5, -22); scene.add(fireL2);
  const key = new THREE.PointLight(0xffa060, 30, 14, 1.5); key.position.set(-0.5, 5.5, 4.5 + 3.7); scene.add(key);          // warm kick on the mecha from the fire side
  const coolKey = new THREE.PointLight(0xbcd0ff, 45, 18, 1.5); coolKey.position.set(-7.5, 9.5, 11); scene.add(coolKey);   // cool searchlight spill from the left on the mech
  const rim = new THREE.DirectionalLight(0xcfd4ff, 0.9); rim.position.set(-22, 26, 34); rim.target.position.set(-3.5, 4, 4); scene.add(rim, rim.target);
  const green = new THREE.PointLight(0x60ff90, 40, 22, 1.6); green.position.set(3.5, 2.6, -15.5); scene.add(green);

  // the courtyard: worn concrete and laterite, wet, with puddles that mirror the sky and fire
  const gGeo = new THREE.PlaneGeometry(260, 260, 1, 1); gGeo.rotateX(-Math.PI / 2);
  const gMat = new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.8, metalness: 0.0 });
  gMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP2;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float pud = smoothstep(0.54, 0.58, fbm4(vWP2 * vec3(0.22, 1.0, 0.3) + 3.0));
        float path = istp(1.6, 2.2, abs(vWP2.x * 0.15 + vWP2.z * 0.35 + 3.0));
        diffuseColor.rgb = mix(vec3(0.1, 0.085, 0.075), vec3(0.2, 0.09, 0.05), fbm4(vWP2 * 0.4)) * (0.55 + 0.6 * fbm4(vWP2 * 3.0)) * (0.8 + 0.4 * fbm4(vWP2 * 11.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.09, 0.09), path);
        diffuseColor.rgb *= 1.0 - pud * 0.55;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(0.9, 0.13, smoothstep(0.54, 0.58, fbm4(vWP2 * vec3(0.22, 1.0, 0.3) + 3.0)));`);
  };
  const ground = new THREE.Mesh(gGeo, gMat); ground.receiveShadow = true; scene.add(ground);

  // the wards: a near one with its colonnade lit green, a far one burning
  const wardMat = addDetail(new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 }), WALL, { bump: 1, fade: [5, 60], eps: 0.03 });
  const roofMat = addDetail(new THREE.MeshStandardMaterial({ color: 0x5a3a2c, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide }), `float detailH(vec3 wp){ return 0.0; } vec3 detailC(vec3 wp, vec3 b){ return mix(b, vec3(0.25, 0.08, 0.03), smoothstep(0.45, 0.75, fbm4(wp * vec3(0.6, 2.0, 2.0)))) * (0.7 + 0.4 * fbm4(wp * 3.0)); }`, { bump: 0 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x7affb0, emissiveIntensity: 1.6 });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x050302 });
  const W = wardGeometry([[-17, -18, 21, 6, 3.3, 1], [24, -30, 16, 6, 3.3, 1], [-34, -30, 14, 6, 3.3, 1]]);
  const Wb = wardGeometry([[3, -38, 24, 8, 7.4, 1]]);                                  // the burning two-storey block
  const burnMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff6a18, emissiveIntensity: 2.2 });
  for (const [g, m] of [[mergeGeometries([W.walls, Wb.walls]), wardMat], [mergeGeometries([W.roofs, Wb.roofs]), roofMat], [W.windows, winMat], [Wb.windows, burnMat], [mergeGeometries([W.dark, Wb.dark]), darkMat]]) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = !phone; mesh.receiveShadow = true; scene.add(mesh); }
  // breeze-block screen panels on the near ward: a lattice lit from behind
  const lat = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#d8ccb0'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(32 + x * 64, 32 + y * 64, 22, 0, 7); c.fill(); c.fillRect(20 + x * 64, 6 + y * 64, 24, 8); } });
  const latE = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#7affa8'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(32 + x * 64, 32 + y * 64, 22, 0, 7); c.fill(); } });
  const latMat = new THREE.MeshStandardMaterial({ map: lat, emissiveMap: latE, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.9 });
  scene.add(instances(new THREE.PlaneGeometry(2.0, 2.0), latMat, [{ x: -4.3, y: 1.6, z: -14.94, s: 1 }, { x: -9.5, y: 1.6, z: -14.94, s: 1 }, { x: 29.5, y: 1.6, z: -26.94, s: 1 }], { shadow: false }));

  // the fire: flames along the far ward's roof and out of its windows, smoke rolling left over the compound
  const fl = [];
  for (let i = 0; i < (phone ? 22 : 40); i++) { const x = 4 + R() * 22, w = 1.5 + R() * 4.5, h = (2 + R() * 4) * (0.5 + 1.6 * Math.exp(-Math.pow((x - 16) / 6, 2))) * (R() < 0.15 ? 1.8 : 1); fl.push([x, 7.6 + R() * 1.2, -38 + R() * 3, w, h, R() * 10]); }
  for (let i = 0; i < 9; i++) if (R() < 0.7) fl.push([4.9 + i * 2.6, i % 2 ? 4.4 : 1.3, -33.8, 1.5, 2.2 + R() * 1.5, R() * 10]);
  const fire = flames(camera, fl, phone); scene.add(fire);
  { const gs = glowSprite(0xff5a18, 46); gs.position.set(15, 9, -41); gs.material.opacity = 0.55; gs.renderOrder = 2; scene.add(gs); }
  const sm = [];
  for (let i = 0; i < (phone ? 10 : 18); i++) { const t = i / 18; sm.push([16 - t * 30 + (R() - 0.5) * 5, 9 + t * 15 + R() * 4, -42 - R() * 10, 12 + t * 16, 10 + t * 10, (R() - 0.5) * 0.4]); }
  const smk = smoke(sm); scene.add(smk);
  const emb = embers(phone ? 160 : 360, [12, 5, -30], [34, 26, 26], phone ? 220 : 300); scene.add(emb);
  const emb2 = embers(phone ? 30 : 60, [-1, 0.5, 6.7], [12, 8, 8], 70); scene.add(emb2);

  // the perimeter wall on the right, with pillars, razor wire and a steel gate lit by a green lamp
  const wallParts = [], wallDark = [];
  { const A = new THREE.Vector3(7, 0, -3), B = new THREE.Vector3(24, 0, -21), d = B.clone().sub(A), L = d.length(), ry = Math.atan2(-d.z, d.x);
    for (let t = 0; t < L; t += 3.2) { const p = A.clone().addScaledVector(d, t / L);
      if (Math.abs(t - 9.6) < 2.5) continue;                                                     // the gate gap
      const panel = new THREE.BoxGeometry(3.2, 2.4, 0.22); panel.rotateY(ry); panel.translate(p.x + d.x / L * 1.6, 1.2, p.z + d.z / L * 1.6); wallParts.push(panel);
      const pil = new THREE.BoxGeometry(0.5, 2.8, 0.5); pil.rotateY(ry); pil.translate(p.x, 1.4, p.z); wallParts.push(pil); }
    const g0 = A.clone().addScaledVector(d, 8.2 / L), gate = [];
    for (let k = 0; k < 14; k++) { const b = new THREE.BoxGeometry(0.06, 2.3, 0.06); b.translate(k * 0.2, 1.2, 0); gate.push(b); }
    for (const y of [0.3, 1.2, 2.2]) { const b = new THREE.BoxGeometry(2.8, 0.08, 0.08); b.translate(1.3, y, 0); gate.push(b); }
    const gg = mergeGeometries(gate); gg.rotateY(ry); gg.translate(g0.x, 0, g0.z); wallDark.push(gg);
    wallDark.push(razorWire([A.x, 2.45, A.z], [B.x, 2.45, B.z], 0.2, 70));
    const lamp = new THREE.PointLight(0x70ff90, 25, 12, 1.5); lamp.position.set(g0.x - 0.3, 3.0, g0.z + 0.4); scene.add(lamp); }
  const concMat = addDetail(new THREE.MeshStandardMaterial({ color: 0xb8ad98, roughness: 0.95 }), WALL, { bump: 1, fade: [4, 40], eps: 0.02 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.5, metalness: 0.7 });
  { const w = new THREE.Mesh(mergeGeometries(wallParts), concMat); w.castShadow = !phone; w.receiveShadow = true; scene.add(w); scene.add(new THREE.Mesh(mergeGeometries(wallDark), ironMat)); }

  // a guard tower behind the left ward; its searchlight sweeps the swarm
  { const T = [-13, 0, -26], parts = [];
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const g = new THREE.CylinderGeometry(0.1, 0.14, 11, 6); g.rotateZ(dx * 0.05); g.rotateX(-dz * 0.05); g.translate(T[0] + dx * 1.1, 5.5, T[2] + dz * 1.1); parts.push(g); }
    for (const y of [3, 6.5]) for (const [w, d, x, z] of [[2.4, 0.08, 0, -1.05], [2.4, 0.08, 0, 1.05], [0.08, 2.4, -1.05, 0], [0.08, 2.4, 1.05, 0]]) { const g = new THREE.BoxGeometry(w, 0.08, d); g.translate(T[0] + x, y, T[2] + z); parts.push(g); }
    const cab = new THREE.BoxGeometry(2.8, 1.8, 2.8); cab.translate(T[0], 11.6, T[2]); parts.push(cab);
    const rf = new THREE.ConeGeometry(2.3, 0.9, 4); rf.rotateY(Math.PI / 4); rf.translate(T[0], 12.95, T[2]); parts.push(rf);
    const lamp = new THREE.CylinderGeometry(0.35, 0.45, 0.7, 12); lamp.rotateX(-0.9); lamp.translate(T[0] + 0.9, 12.8, T[2] + 0.9); parts.push(lamp);
    for (const x of [-0.2, 3.0]) { const g = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6); g.translate(x, 1.3, -11.5); parts.push(g); }   // signboard posts
    { const g = new THREE.BoxGeometry(3.5, 1.14, 0.05); g.rotateY(-0.12); g.translate(1.4, 2.2, -11.5); parts.push(g); }
    scene.add(new THREE.Mesh(mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)), ironMat));
    }

  // a painted signboard in front of the near ward, faded and rust-streaked
  { const tex = canvasTex(512, 160, (c, w, h) => { c.fillStyle = '#1d4a2c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8d2b8'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#e4dcc0'; c.textAlign = 'center'; c.font = 'bold 30px sans-serif'; c.fillText('FEDERAL NEURO-PSYCHIATRIC', w / 2, 52); c.fillText('HOSPITAL', w / 2, 88);
      c.font = 'bold 22px sans-serif'; c.fillText('WARD C  ·  ACUTE ADMISSIONS', w / 2, 128);
      for (let i = 0; i < 26; i++) { const x = R() * w; const g = c.createLinearGradient(x, 0, x, h); g.addColorStop(0, 'rgba(90,40,15,0.0)'); g.addColorStop(0.3 + R() * 0.4, 'rgba(90,40,15,0.35)'); g.addColorStop(1, 'rgba(90,40,15,0.0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + R() * 5, h); } });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.06), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    b.position.set(1.4, 2.2, -11.46); b.rotation.y = -0.12; scene.add(b); }

  // palms and a big dark tree at the left edge
  const bark = barkMaterial({ color: 0x4a3a30, moss: 0.2, lichen: 0.1 });
  const palms = [[-1.5, -12, 9.5], [12.5, -9, 8.0], [21, -15, 10.5], [-17, -24, 11], [4.5, -30, 12]];
  const trunk = trunkGeometry({ taper: 0.65, bend: 0.03, seed: 3 });
  scene.add(instances(trunk, bark, palms.map(([x, z, h], i) => ({ x, y: 0, z, s: 0.2, sy: h, ry: i * 1.7, rz: (i % 2 ? 0.06 : -0.05) })), { shadow: !phone }));
  const crown = palmCrown(16, 3.6);
  const frondM = leafMaterial(frondTex({ seed: 4, hue: 100 }), { tint: 0x5a6a48, translucency: 0.04 });
  scene.add(instances(crown, frondM, palms.map(([x, z, h], i) => ({ x: x + (i % 2 ? 0.06 : -0.05) * h, y: h - 0.2, z, s: 1, ry: i * 2.1 })), { shadow: !phone }));
  const leaves = leafMaterial(leafClusterTex({ seed: 12, hue: 100, light: 10 }), { tint: 0x3a4030, translucency: 0.02 });
  const clump = clumpGeometry({ n: 40, seed: 7, flat: 0.5, card: 1.1 });
  const tl = []; for (let i = 0; i < (phone ? 18 : 34); i++) tl.push({ x: -10.5 + (R() - 0.5) * 7, y: 7.5 + R() * 4, z: -2 + (R() - 0.5) * 5, s: 1.5 + R() * 1.5, ry: R() * 6.3 });
  for (let i = 0; i < 14; i++) tl.push({ x: -20 + (R() - 0.5) * 16, y: 4 + R() * 3, z: -26 + (R() - 0.5) * 6, s: 2 + R() * 1.5, ry: R() * 6.3 });
  scene.add(instances(clump, leaves, tl, { shadow: false }));
  scene.add(instances(trunkGeometry({ taper: 0.4, bend: 0.06, seed: 9 }), bark, [{ x: -10.5, y: 0, z: -2, s: 0.45, sy: 9, ry: 0 }], { shadow: !phone }));
  // shrubs along the ward
  const sh = []; for (let i = 0; i < 26; i++) sh.push({ x: -13 + R() * 22, y: 0.4, z: -12.5 + R() * 1.5, s: 0.8 + R() * 0.6, ry: R() * 6.3 });
  scene.add(instances(clump, leaves, sh, { shadow: false }));

  // the broken wall in the foreground: two blocks of a collapsed boundary wall, rebar, rubble
  const conc = addDetail(new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 0.95 }), `float detailH(vec3 wp){ return fbm(wp * 3.0) * 0.05 + fbm4(wp * 14.0) * 0.01; }
    vec3 detailC(vec3 wp, vec3 b){ return b * (0.55 + 0.5 * fbm4(wp * 1.6)) * (1.0 - smoothstep(0.55, 0.75, fbm4(wp * 4.0 + 2.0)) * 0.4); }`, { bump: 1.4, fade: [2, 30], eps: 0.01, full3d: true });
  const fore = new THREE.Group(); const FZ = 3.7; fore.position.z = FZ;
  // the Bulwark mech is posed first so the rubble blocks can sit under its soles
  const mechRig = new Rig({ lod: phone ? 0.5 : 1, seed: 7 });
  buildMech(mechRig); mechRig.root.name = 'bulwark';
  mechRig.root.position.set(-3.9, 1.15, 0.3 + FZ); mechRig.root.rotation.y = Math.PI + 0.78; mechRig.root.updateMatrixWorld(true);
  const soles = mechRig.feet.map(p => p.clone().applyMatrix4(mechRig.root.matrixWorld));
  const blk = (w, h, d, x, y, z, rx, ry, rz) => { const g = new THREE.BoxGeometry(w, h, d, 8, 6, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const n = fbm(p.getX(i) * 0.9 + x, p.getY(i) * 0.9 + y, p.getZ(i) * 0.9 + z, 3) - 0.5; p.setXYZ(i, p.getX(i) * (1 + n * 0.25), p.getY(i) + n * 0.15, p.getZ(i) * (1 + n * 0.3)); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, conc); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); fore.add(m); };
  for (const [i, f] of soles.entries()) { const h = f.y + 0.06; blk(i ? 2.6 : 3.2, h, 2.4, f.x, h / 2 - 0.08, f.z - FZ, 0, 0.5 + i * 0.2, 0); }   // blocks under the soles
  blk(3.0, 1.0, 0.9, -1.4, 0.3, 2.6, 0.2, -0.3, 0.25);
  blk(2.2, 0.8, 0.8, -7.2, 0.35, 1.8, 0.1, 0.9, -0.2);
  const rb = rockGeometry({ detail: 1, seed: 21, facet: 1.0, flat: 0.6, tint: [0.3, 0.28, 0.26] });
  const rl = []; for (let i = 0; i < 18; i++) rl.push({ x: -7 + R() * 9, y: 0.0, z: 1 + R() * 5, s: 0.1 + R() * 0.28, ry: R() * 6, rx: R() });
  for (const o of rl) o.z += FZ; scene.add(instances(rb, conc, rl, { shadow: !phone }));
  const rebar = []; for (let i = 0; i < 5; i++) { const x = -6 + R() * 5, z = 0 + R() * 2.5; const pts = [new THREE.Vector3(x, 1.0, z), new THREE.Vector3(x + (R() - 0.5) * 0.4, 1.5 + R() * 0.3, z + (R() - 0.5) * 0.3), new THREE.Vector3(x + (R() - 0.5) * 0.9, 1.7 + R() * 0.4, z + (R() - 0.5) * 0.6)];
    rebar.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.025, 5, false)); }
  fore.add(new THREE.Mesh(mergeGeometries(rebar), ironMat));
  const foreM = mergeGroup(fore); foreM.traverse(o => { if (o.isMesh) { o.castShadow = !phone; o.receiveShadow = true; } }); scene.add(foreM);

  // the Bulwark: a heavy, layered gun-mech, three-quarter to camera, cannon arm forward
  const mechMats = mechMaterials(1.15);
  const visorL = new THREE.PointLight(0x60f0ff, 4, 4, 2); visorL.position.copy(new THREE.Vector3(0, 9.6, -1.2).applyMatrix4(mechRig.root.matrixWorld)); scene.add(visorL);

  // the gunship: tilt-fan, high in the storm, searchlight on the mech
  const gsPos = new THREE.Vector3(-0.07, 0.74, 0.5).unproject(camera); gsPos.sub(camera.position).normalize().multiplyScalar(44).add(camera.position);
  // built into the mech's rig so both bake into the same five meshes
  const gsJ = new THREE.Group(); gsJ.applyMatrix4(new THREE.Matrix4().copy(mechRig.root.matrixWorld).invert().multiply(new THREE.Matrix4().compose(gsPos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 2.3, 0.3, 'YXZ')), new THREE.Vector3(1, 1, 1))));
  mechRig.root.add(gsJ); const gs = buildGunship(mechRig, gsJ);
  mechRig.root.updateMatrixWorld(true);
  const lensP = new THREE.Vector3(0, -0.3, 0).applyMatrix4(gs.light.matrixWorld);
  { const mb = mechRig.bake(mechMats, { shadow: !phone }); mb.name = 'bulwark'; scene.add(mb); }
  { const aim = new THREE.Vector3(5.5, 0.0, -6.0), dir = aim.clone().sub(lensP), Lb = dir.length(); dir.normalize();
    const bg2 = new THREE.CylinderGeometry(3.2, 0.3, Lb, 24, 1, true); bg2.translate(0, -Lb / 2, 0); bg2.rotateX(Math.PI);
    const beam = new THREE.Mesh(bg2, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying float vY; varying vec3 vN, vV; void main(){ vY = position.y / ${Lb.toFixed(1)}; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vY; varying vec3 vN, vV; void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float a = edge * (0.35 + 0.65 * exp(-vY * 2.0)) * smoothstep(0.0, 0.03, vY) * (1.0 - smoothstep(0.85, 1.0, vY)) * 0.16; gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * a, 1.0); }` }));
    beam.position.copy(lensP); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); beam.renderOrder = 5; scene.add(beam);
    const sp = new THREE.SpotLight(0xd8e4ff, 2600, 0, 0.16, 0.6, 2); sp.position.copy(lensP); sp.target.position.copy(aim); scene.add(sp, sp.target);
    const gl2 = glowSprite(0xe8f0ff, 2.2); gl2.position.copy(lensP); scene.add(gl2); }

  // the swarm: beasts in the storm, the big ones nearest the eye; their eyes glow green
  const bg = beastGeometry();
  const bMat = new THREE.MeshStandardMaterial({ color: 0x1a0d0b, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide, emissive: 0x200402 });
  const bl = [], eyes = [];
  const ENEMY_SCALE = 0.75;   // Nelson, Dec 16: enemies a quarter smaller
  const place = (dist, az, el, s, yaw, roll) => { s *= ENEMY_SCALE; const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); const p = camera.position.clone().addScaledVector(dir, dist);
    bl.push({ x: p.x, y: p.y, z: p.z, s, ry: yaw, rz: roll, rx: 0.15 });
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, yaw, roll)), new THREE.Vector3(s, s, s));
    for (const sx of [-1, 1]) eyes.push(new THREE.Vector3(sx * 0.07, 0.06, -1.32).applyMatrix4(m));
    for (let k = 0; k < 4; k++) eyes.push(new THREE.Vector3((k % 2 ? 1 : -1) * 0.12, 0.02, -0.5 + k * 0.3).applyMatrix4(m)); };
  place(70, -0.62, 0.52, 6, 2.3, -0.3);                      // two big ones banking near the eye of the storm
  place(100, 0.5, 0.42, 9, 0.9, -0.25);
  for (let i = 0; i < (phone ? 16 : 30); i++) { const az = -0.75 + R() * 1.7, el = 0.2 + R() * 0.6; if (Math.abs(az - 0.32) < 0.15 && Math.abs(el - 0.5) < 0.12) continue; { const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); if (d.angleTo(gsPos.clone().sub(camera.position)) < 0.16) continue; } place(120 + R() * 200, az, el, 3 + R() * 4, (R() - 0.5) * 3.5, (R() - 0.5) * 0.7); }
  const swarm = instances(bg, bMat, bl, { shadow: false }); scene.add(swarm);
  { const g = new THREE.BufferGeometry().setFromPoints(eyes);
    const m = new THREE.PointsMaterial({ color: new THREE.Color(0.6, 3.0, 0.8), size: 3.2, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); }

  const update = t => { skyU.uT.value = t; fire.material.uniforms.uT.value = t; smk.material.uniforms.uT.value = t; emb.material.uniforms.uT.value = t; emb2.material.uniforms.uT.value = t;
    fireL.intensity = 2600 * (0.85 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1)); };
  update(4.0);
  return { scene, camera, bgScene, bgCam, update, bloom: phone ? null : { strength: 0.45, radius: 0.5, threshold: 1.1 }, exposure: 0.8 };
}
