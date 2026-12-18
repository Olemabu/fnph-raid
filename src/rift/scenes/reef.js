// Coral reef, 12 m down, seen from the pilot seat of the submersible. Reference: photographs and survey video of
// Indo-Pacific fringing reefs: a white sand channel winding between two reef walls built of coral, sunbeams and
// caustic light rippling over everything, water that turns blue-green and then deep blue with distance, branching and
// table corals, brain coral domes, purple sea fans, tube and barrel sponges, a giant clam, anemones with their fish,
// clouds of blue-green damselfish over the coral, orange basslets along the wall, a green turtle passing overhead,
// and a reef shark patrolling the blue at the edge of sight.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, makeWarpedTerrain, addDetail } from './lib.js';
import { instances, lightShafts } from './veg.js';
import { cockpit, waterDome, marineSnow, bubbles, fishGeometry, fishMaterial, school, schoolList, GLSL_CAUSTIC } from './sub.js';
import { branchCoral, coralMaterial, brainGeometry, brainMaterial, tableGeometry, fanTexture, fanGeometry, tubeSpongeGeometry, barrelSpongeGeometry, anemoneGeometry, clamGeometry, urchinGeometry, starGeometry, turtle, SPECIES } from './marine.js';

export const meta = { name: 'Coral reef, 12 m', id: 'reef', chapter: 'Underwater' };
const FOG = new THREE.Color().setRGB(0.05, 0.27, 0.36);
const SAND = -13;
const cx = z => 2.6 * Math.sin(z / 19) + 1.5 * Math.sin(z / 7.3 + 1);
const halfW = z => 6.5 + 2 * Math.sin(z / 13 + 2);
function reefness(x, z) { const d = Math.abs(x - cx(z)) - halfW(z); return smooth(-1.5, 3.5, d + 2.2 * (fbm(x / 6, z / 6, 3, 3) - 0.5)); }
function height(x, z) {
  let h = SAND + 0.35 * (fbm(x / 14, z / 14, 1, 3) - 0.5);
  const r = reefness(x, z);
  const top = -6.8 + 2.4 * (fbm(x / 9, z / 9, 5, 4) - 0.5) + 1.2 * (ridged(x / 4, z / 4, 2, 3) - 0.5);
  h = h + (top - h) * r;
  // isolated coral heads (bommies) in the sand channel
  for (const [bx, bz, br, bh] of BOMMIES) { const d = Math.hypot(x - bx, z - bz) / br; h = Math.max(h, SAND + bh * Math.pow(Math.max(0, 1 - d * d), 0.6) + 0.4 * (fbm(x / 2, z / 2, 7, 3) - 0.5) * (d < 1 ? 1 : 0)); }
  // the reef slope drops off into the blue far ahead and to the sides
  h -= 35 * smooth(-70, -150, z) + 25 * smooth(55, 110, Math.abs(x));
  return h;
}
const BOMMIES = [[cx(-18) + 1.5, -18, 3.2, 4.2], [cx(-36) - 2.5, -36, 2.4, 3.0], [cx(-9) - 3.0, -9, 1.6, 1.8]];
function color(x, z, h) {
  const r = reefness(x, z), bom = h > SAND + 0.9 && r < 0.5 ? 1 : 0;
  const sand = mixc(hex(0xc8c0a4), hex(0xd8d2bc), fbm(x / 5, z / 5, 2, 3));
  const rock = mixc(hex(0x6a5a48), hex(0x8a7a5e), fbm(x / 3, z / 3, 4, 3));
  return mixc(sand, rock, Math.max(r, bom));
}

const TER_GLSL = /* glsl */`
  ${GLSL_CAUSTIC}
  float ripple(vec3 wp){ float w = wp.x * 1.6 + 2.2 * vnoise(wp * 0.25) + 0.4 * sin(wp.z * 0.5); return pow(abs(sin(w)), 1.6); }
  float reefy(vec3 base){ return smoothstep(0.55, 0.45, base.r - base.b * 0.4 + 0.18); }    // rock is darker and warmer than sand
  float detailH(vec3 wp){ float s = (ripple(wp) - 0.5) * 0.06; float k = vnoise(wp * 6.0) * 0.06 + vnoise(wp * 20.0) * 0.02; return s + k * 0.3; }
  vec3 detailC(vec3 wp, vec3 base){
    float sandy = smoothstep(0.22, 0.4, base.g);
    vec3 c = base;
    // sand: ripple crests paler, troughs collecting dark fragments and a little algae, scattered shell bits
    vec3 sd = base * (0.92 + 0.12 * ripple(wp)); sd = mix(sd, vec3(0.45, 0.42, 0.36), smoothstep(0.85, 0.95, vnoise(wp * 9.0)) * (1.0 - ripple(wp)) * 0.6);
    sd = mix(sd, vec3(0.95, 0.94, 0.9), step(0.985, hash13(floor(wp * 14.0))) * 0.7);
    sd = mix(sd, vec3(0.5, 0.52, 0.35), smoothstep(0.7, 0.85, fbm4(wp * 0.35)) * 0.35);
    // reef rock: an encrusted patchwork of coralline algae (pink, purple), turf algae (olive), sponges (orange), living coral (ochre, green)
    float p1 = fbm4(wp * 0.9), p2 = fbm4(wp * 2.3 + 5.0), p3 = vnoise(wp * 5.0);
    vec3 rf = base;
    rf = mix(rf, vec3(0.55, 0.3, 0.45), smoothstep(0.5, 0.66, p1 + 0.08 * vnoise(wp * 12.0)) * 0.6);
    rf = mix(rf, vec3(0.42, 0.42, 0.18), smoothstep(0.45, 0.62, p2 + 0.08 * vnoise(wp * 14.0)) * 0.6);
    rf = mix(rf, vec3(0.75, 0.42, 0.15), smoothstep(0.8, 0.86, p3) * 0.55);
    rf = mix(rf, vec3(0.62, 0.5, 0.25), smoothstep(0.6, 0.7, vnoise(wp * 1.7 + 3.0)) * 0.55);
    rf = mix(rf, vec3(0.3, 0.5, 0.45), smoothstep(0.75, 0.82, vnoise(wp * 3.1 + 9.0)) * 0.5);
    rf = mix(rf, vec3(0.7, 0.28, 0.2), smoothstep(0.8, 0.86, vnoise(wp * 2.4 + 17.0)) * 0.55);   // red encrusting sponge
    rf *= 0.75 + 0.4 * vnoise(wp * 25.0);
    rf = mix(rf, rf * 0.35, smoothstep(0.3, 0.0, gN.y) * 0.6);                                // overhangs and crevices in shade
    c = mix(rf, sd, sandy);
    // light focused by the waves overhead: a moving net of brightness on every upward surface, fading with depth
    float k = caustic(wp, 1.1) * smoothstep(0.2, 0.9, gN.y) * exp((wp.y + 6.0) * 0.12) * (1.0 - smoothstep(10.0, 45.0, length(wp - cameraPosition)));
    c *= 1.0 + 1.6 * k;
    return c; }`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.03);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1500);
  const eye = new THREE.Vector3(0.5, -8.2, 8); camera.position.copy(eye); camera.lookAt(-1.5, -11.2, -22); scene.add(camera);
  const sz = renderer.getSize(new THREE.Vector2());

  const ter = makeWarpedTerrain({ size: 700, seg: phone ? 260 : 420, a: 0.06, height, color, rough: 0.9, center: [0, -20] });
  addDetail(ter.material, TER_GLSL, { bump: 1.2, fade: [4, 40], eps: 0.02 });
  scene.add(ter);

  // light from the surface: green-blue (red is already gone at 12 m), straight down and a little from ahead
  scene.add(new THREE.HemisphereLight(0x9adcf0, 0x6a7a60, 1.5));
  const sun = new THREE.DirectionalLight(0xd8f4ff, 3.0); sun.position.set(-20, 120, -40); sun.target.position.set(0, SAND, -14); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.far = 300; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; }

  const R = rand(5);
  const onReef = (x, z) => reefness(x, z) > 0.75;
  const inView = (x, z) => { const dx = x - eye.x, dz = z - eye.z; return dz < 2 && Math.abs(dx) < 4 + Math.abs(dz) * 1.0; };
  const place = (n, ok, f) => { const out = []; for (let i = 0; i < n * 8 && out.length < n; i++) { const t = R(); const x = (R() - 0.5) * 70, z = 12 - Math.pow(R(), 0.8) * 75; if (!ok(x, z)) continue; const o = f(x, z, height(x, z)); if (o) out.push(o); } return out; };
  const near = (x, z) => Math.hypot(x - eye.x, z - eye.z);

  // big rocky coral heads: rock bodies set into the walls and bommies, so the reef has real overhangs and caves
  const boulder = rockGeometry({ detail: phone ? 3 : 4, seed: 33, facet: 0, tint: [0.32, 0.27, 0.22], tint2: [0.4, 0.32, 0.25], flat: 0.25 });
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  addDetail(rockMat, TER_GLSL.replace('float sandy = smoothstep(0.22, 0.4, base.g);', 'float sandy = 0.0;'), { bump: 1.3, fade: [4, 40], eps: 0.02, full3d: true });
  const heads = place(phone ? 60 : 110, (x, z) => reefness(x, z) > 0.4 && near(x, z) > 4, (x, z, y) => { const s = 0.8 + Math.pow(R(), 2) * 2.6; return { x, y: y - s * 0.3, z, s, sy: s * (0.6 + R() * 0.4), ry: R() * 6.3 }; });
  for (const [bx, bz, br, bh] of BOMMIES) heads.push({ x: bx, y: SAND + bh * 0.45, z: bz, s: br * 0.95, sy: bh * 0.75, ry: R() * 6 });
  scene.add(instances(boulder, rockMat, heads));

  // branching coral thickets (staghorn), table corals stacked along the wall tops, brain coral domes
  const cm = coralMaterial();
  const stag = branchCoral({ seed: 3, levels: 5, spread: 0.6, len: 0.36, thick: 0.04, base: 0xb08a40, tip: 0x90b8f0, bushy: 0.6 });
  scene.add(instances(stag, cm, place(phone ? 260 : 600, (x, z) => (reefness(x, z) > 0.55 || BOMMIES.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br * 0.8)) && near(x, z) > 2.5, (x, z, y) => ({ x, y: y - 0.05, z, s: 1.0 + R() * 1.4, ry: R() * 6.3, rx: (R() - 0.5) * 0.3 }))));
  const bushG = branchCoral({ seed: 8, levels: 4, spread: 0.45, len: 0.2, thick: 0.03, base: 0x8a6a8a, tip: 0xe0b0d8, bushy: 0.9, radial: 5 });
  scene.add(instances(bushG, cm, place(phone ? 200 : 420, (x, z) => reefness(x, z) > 0.35 && near(x, z) > 2, (x, z, y) => ({ x, y: y - 0.03, z, s: 0.9 + R() * 1.2, ry: R() * 6.3 })), { shadow: false }));
  const table = tableGeometry(5);
  scene.add(instances(table, cm, place(phone ? 50 : 100, (x, z) => onReef(x, z) && near(x, z) > 5, (x, z, y) => { const s = 0.8 + R() * 1.4; return { x, y, z, s, sy: s * 0.8, ry: R() * 6.3, rz: (R() - 0.5) * 0.15 }; })));
  const brainCols = [0x9c9450, 0x8a8a60, 0xa88a58];
  scene.add(instances(brainGeometry(3), brainMaterial(0x9c9450), place(phone ? 50 : 110, (x, z) => reefness(x, z) > 0.25 && near(x, z) > 3, (x, z, y) => { const s = 0.5 + Math.pow(R(), 1.5) * 1.1; return { x, y: y - 0.05, z, s, ry: R() * 6.3 }; }), { shadow: false }));

  // purple sea fans standing across the current, tube and barrel sponges, anemones, a giant clam, urchins, sea stars
  const fanMat = new THREE.MeshStandardMaterial({ map: fanTexture(7, '#c03878'), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7 });
  const fanList = place(phone ? 30 : 60, (x, z) => reefness(x, z) > 0.6 && near(x, z) > 3, (x, z, y) => { const s = 0.8 + R() * 1.4; return { x, y: y - 0.05, z, s, sy: s * (0.8 + R() * 0.3), ry: 1.4 + (R() - 0.5) * 0.6 }; });
  scene.add(instances(fanGeometry(), fanMat, fanList, { color: (o, i) => new THREE.Color(i % 3 ? 0xffffff : 0xffc890) }));
  const sponge = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  addDetail(sponge, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp * 60.0) - 0.5) * 0.004; }
    vec3 detailC(vec3 wp, vec3 base){ return base * (0.8 + 0.4 * vnoise(wp * 40.0)); }`, { bump: 1.0, fade: [1, 10], eps: 0.003, full3d: true });
  const tubeCols = [0xff8a30, 0xb058d0, 0xffe040];
  scene.add(instances(tubeSpongeGeometry(9, 0xffffff), sponge, place(phone ? 36 : 72, (x, z) => reefness(x, z) > 0.5 && near(x, z) > 2.5, (x, z, y) => ({ x, y: y - 0.05, z, s: 0.9 + R() * 0.9, ry: R() * 6.3 })), { shadow: false, color: (o, i) => new THREE.Color(tubeCols[i % 3]) }));
  scene.add(instances(barrelSpongeGeometry(), sponge, place(phone ? 6 : 12, (x, z) => reefness(x, z) > 0.6 && near(x, z) > 5, (x, z, y) => ({ x, y: y - 0.2, z, s: 0.9 + R() * 0.8, ry: R() * 6.3 })), { shadow: false }));
  const anem = anemoneGeometry(11, 0xc8b070, 0xf4ecc8);
  const anemList = [{ x: eye.x + 1.8, y: height(eye.x + 1.8, eye.z - 10.5) - 0.02, z: eye.z - 10.5, s: 1.7, ry: 0.3 }];
  anemList.push(...place(phone ? 8 : 16, (x, z) => reefness(x, z) > 0.5 && near(x, z) > 3, (x, z, y) => ({ x, y, z, s: 1 + R() * 0.8, ry: R() * 6.3 })));
  scene.add(instances(anem, cm, anemList, { shadow: false }));
  const clamX = eye.x - 1.0, clamZ = eye.z - 10.5; scene.add(instances(clamGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), [{ x: clamX, y: height(clamX, clamZ) + 0.05, z: clamZ, s: 1.1, ry: 0.3, rx: -0.12 }], { shadow: false }));
  scene.add(instances(urchinGeometry(13), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), place(phone ? 40 : 90, (x, z) => reefness(x, z) > 0.2 && reefness(x, z) < 0.9, (x, z, y) => ({ x, y, z, s: 0.7 + R() * 0.6, ry: R() * 6 })), { shadow: false }));
  scene.add(instances(starGeometry(0x2060d0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), place(phone ? 10 : 20, (x, z) => reefness(x, z) < 0.3, (x, z, y) => ({ x, y: y + 0.02, z, s: 0.8 + R() * 0.5, ry: R() * 6.3 })), { shadow: false }));
  // broken coral rubble scattered on the sand at the foot of the walls
  const rub = new THREE.CylinderGeometry(0.03, 0.04, 0.3, 5); rub.rotateZ(Math.PI / 2);
  if (!phone) scene.add(instances(rub, new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.9 }), place(phone ? 300 : 900, (x, z) => { const r = reefness(x, z); return r > 0.02 && r < 0.25; }, (x, z, y) => ({ x, y: y + 0.02, z, s: 0.5 + R(), ry: R() * 6.3, rx: R() * 0.5 })), { shadow: false }));

  // fish: a cloud of chromis over the staghorn in front, basslets streaming along the right wall, tangs, butterflies,
  // a parrotfish grazing the bommie, anemonefish in their anemone, and a shark at the edge of visibility
  const fm = fishMaterial();
  const mk = (sp, o = {}) => fishGeometry({ pattern: SPECIES[sp], ...o });
  const chromis = mk('chromis', { len: 0.09, depth: 0.045, width: 0.02, tail: 0.04, dorsal: 0.012, nu: 14, nv: 8 });
  scene.add(instances(chromis, fm, [...schoolList({ center: [eye.x - 2.2, -9.4, eye.z - 7], n: phone ? 60 : 140, radius: [1.8, 0.7, 1.8], heading: 0.6, spread: 1.2, seed: 2, size: 1.4 }),
    ...schoolList({ center: [cx(-28) + 4, -9, -28], n: phone ? 50 : 110, radius: [2.5, 1.2, 2.5], heading: 2.0, spread: 1.2, seed: 3, size: 1.4 })], { shadow: false }));
  const anthias = mk('anthias', { len: 0.08, depth: 0.03, width: 0.016, tail: 0.04, dorsal: 0.01, nu: 14, nv: 8, fork: 0.9 });
  scene.add(school(anthias, fm, { center: [cx(-14) + 8.5, -10.5, -14], n: phone ? 80 : 200, radius: [1.5, 2.2, 6], heading: 0.1, spread: 0.6, seed: 4 }));
  const tang = mk('tang', { len: 0.2, depth: 0.16, width: 0.04, tail: 0.06, dorsal: 0.05, fork: 0.1 });
  scene.add(school(tang, fm, { center: [cx(-10) - 1, -10.4, -10], size: 1.3, n: 9, radius: [2, 0.6, 2], heading: -0.8, spread: 0.4, seed: 5 }));
  const bfly = mk('butterfly', { len: 0.16, depth: 0.13, width: 0.03, tail: 0.04, dorsal: 0.04, fork: 0.0 });
  scene.add(instances(bfly, fm, [...schoolList({ center: [eye.x + 2.2, -9.4, eye.z - 6.2], n: 2, radius: [0.4, 0.2, 0.4], heading: -1.2, spread: 0.2, seed: 6, size: 1.3 }),
    ...schoolList({ center: [cx(-20) - 6, -8.2, -20], n: 4, radius: [1, 0.4, 1], heading: 2.2, spread: 0.3, seed: 7, size: 1.3 })], { shadow: false }));
  const parrot = mk('parrot', { len: 0.55, depth: 0.2, width: 0.11, tail: 0.14, dorsal: 0.04, fork: 0.2, snout: 0.35 });
  scene.add(school(parrot, fm, { center: [BOMMIES[0][0] + 1.5, SAND + 3.4, BOMMIES[0][1] + 1.5], n: 2, radius: [1.4, 0.4, 1.4], heading: 2.4, spread: 0.4, size: 1, seed: 8 }));
  const clown = mk('clown', { len: 0.09, depth: 0.04, width: 0.022, tail: 0.03, dorsal: 0.012, fork: 0.0 });
  scene.add(school(clown, fm, { center: [anemList[0].x, anemList[0].y + 0.55, anemList[0].z], n: 3, radius: [0.25, 0.1, 0.25], heading: 0.4, spread: 1.6, seed: 9 }));
  const shark = mk('shark', { len: 2.0, depth: 0.32, width: 0.3, tail: 0.6, dorsal: 0.32, fork: 0.3, snout: 0.55, nu: 30, nv: 14 });
  scene.add(school(shark, fm, { center: [-16, -12, -50], n: 1, radius: [0.1, 0.1, 0.1], heading: -1.2, spread: 0, seed: 10 }));
  // a green turtle gliding over the left wall
  const tt = turtle(); tt.position.set(-4.5, -6.2, -11); tt.rotation.set(0.1, 0.9, -0.12); tt.scale.setScalar(1.3); scene.add(tt);

  // sunbeams slanting down through the water, marine snow, a stream of bubbles from a crack in the reef
  const shafts = []; for (let i = 0; i < (phone ? 10 : 18); i++) { const x = (R() - 0.5) * 40, z = -2 - R() * 45; shafts.push([x, 0, z, 1.5 + R() * 3, 22, new THREE.Vector3(0.18, -1, 0.3)]); }
  scene.add(lightShafts(shafts, 0x9ae8f0, 0.07));
  scene.add(marineSnow({ count: phone ? 700 : 1600, center: [eye.x, eye.y - 1, eye.z - 12], box: [26, 10, 30], color: 0xd8f0ec, size: 1.6, opacity: 0.45, seed: 11 }));
  scene.add(bubbles({ streams: [[cx(-15) - 7.5, height(cx(-15) - 7.5, -15), -15, 9, 40], [cx(-26) + 7, height(cx(-26) + 7, -26), -26, 12, 30]], phone }));

  // the submersible
  cockpit(camera, { phone, aspect: sz.x / sz.y, depth: -eye.y, heading: 352, o2: 97, batt: 84, temp: 27, torps: 4, mode: 'shallow',
    sonar: [[-0.12, -0.3, 5], [0.2, -0.45, 4], [-0.35, -0.55, 3], [0.05, -0.75, 6]] });

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(waterDome({ top: new THREE.Color().setRGB(0.3, 0.75, 0.85), mid: FOG, bottom: new THREE.Color().setRGB(0.01, 0.06, 0.1), window: 1, sun: new THREE.Vector3(-0.15, 1, -0.3), sunTint: new THREE.Color(0.9, 1, 0.95) }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.35, radius: 0.5, threshold: 1.0 }, exposure: 1.1 };
}
export { height as ground };
