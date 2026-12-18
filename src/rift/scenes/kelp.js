// Kelp forest, 14 m down in cold green water, seen from the submersible. Reference: photographs and film of giant kelp
// forests on temperate rocky coasts: golden-brown stipes rising from root-like holdfasts on the rocks all the way to the
// surface, blades hung along each stipe on small gas floats, a thick canopy of fronds lying on the surface overhead,
// shafts of sunlight between the columns, a rocky bottom carpeted with pink coralline crust, purple urchins, orange sea
// stars and red anemones, bright orange damselfish, rockfish in the shadows, a school of silver perch, and a sea lion
// twisting through the stalks. All models original.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, smooth, mixc, hex, rand, rockGeometry, makeWarpedTerrain, addDetail, mergeGroup } from './lib.js';
import { instances, lightShafts, canvasTex } from './veg.js';
import { cockpit, waterDome, marineSnow, bubbles, fishGeometry, fishMaterial, schoolList, GLSL_CAUSTIC } from './sub.js';
import { urchinGeometry, starGeometry, anemoneGeometry, SPECIES } from './marine.js';

export const meta = { name: 'Kelp forest, 14 m', id: 'kelp', chapter: 'Underwater' };
const FOG = new THREE.Color().setRGB(0.045, 0.2, 0.17);
const BOT = -16;
function height(x, z) {
  let h = BOT + 2.4 * (fbm(x / 16, z / 16, 1, 4) - 0.5) * 2 + 1.1 * (ridged(x / 5, z / 5, 3, 3) - 0.5);
  h += 1.4 * smooth(0.55, 0.75, fbm(x / 7, z / 7, 8, 3));                 // rocky ledges
  h -= 2.2 * smooth(0.6, 0.8, fbm(x / 22 + 4, z / 22, 9, 3));              // sand gullies
  return h;
}
function color(x, z, h) {
  const g = smooth(0.6, 0.8, fbm(x / 22 + 4, z / 22, 9, 3));
  const rock = mixc(hex(0x4a3c34), hex(0x6a4a48), fbm(x / 3, z / 3, 4, 3));
  return mixc(rock, mixc(hex(0x8a8068), hex(0xa09478), fbm(x / 4, z / 4, 2, 2)), g);
}
const TER = /* glsl */`
  ${GLSL_CAUSTIC}
  float detailH(vec3 wp){ return (vnoise(wp * 3.0) - 0.5) * 0.12 + (vnoise(wp * 14.0) - 0.5) * 0.03 + smoothstep(0.6, 0.7, vnoise(wp * 2.0)) * 0.06; }
  vec3 detailC(vec3 wp, vec3 base){
    float sand = smoothstep(0.18, 0.3, base.g);
    vec3 r = base * (0.7 + 0.5 * vnoise(wp * 5.0));
    r = mix(r, vec3(0.75, 0.38, 0.45), smoothstep(0.45, 0.6, fbm4(wp * 0.8)) * 0.7);              // pink coralline crust
    r = mix(r, vec3(0.75, 0.15, 0.16), smoothstep(0.78, 0.84, vnoise(wp * 4.0 + 3.0)) * 0.8);       // fields of strawberry anemones
    r = mix(r, vec3(0.3, 0.38, 0.14), smoothstep(0.55, 0.7, vnoise(wp * 1.3 + 7.0)) * 0.45);        // olive turf
    r = mix(r, vec3(0.9, 0.85, 0.7), smoothstep(0.86, 0.9, vnoise(wp * 9.0 + 5.0)) * 0.6);          // white encrusting sponge
    r = mix(r, r * 0.4, smoothstep(0.35, 0.0, gN.y) * 0.6);
    vec3 s = base * (0.85 + 0.2 * vnoise(wp * 8.0)); s = mix(s, vec3(0.3, 0.26, 0.2), smoothstep(0.7, 0.8, vnoise(wp * 2.0)) * 0.5);   // drift kelp litter in the sand
    vec3 c = mix(r, s, sand);
    float k = caustic(wp, 1.3) * smoothstep(0.3, 0.9, gN.y) * 0.6 * (1.0 - smoothstep(8.0, 35.0, length(wp - cameraPosition)));
    return c * (1.0 + k); }`;

// one kelp plant: several stipes from a holdfast, each carrying blades on gas floats, lying along the surface at the top
function kelpTexture() {
  return canvasTex(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#6a4a18'; c.fillRect(0, 0, 24, 24);                 // stipe / float colour at the corner
    // blade: a long golden ribbon with crinkled margins, a little transparent toward the edges
    const r = rand(5);
    for (let k = 0; k < 2; k++) {
      const x0 = 40 + k * 240, wB = 200;
      const grad = c.createLinearGradient(x0, 0, x0 + wB, 0); grad.addColorStop(0, '#5a4010'); grad.addColorStop(0.5, '#a07a28'); grad.addColorStop(1, '#5a4010');
      c.fillStyle = grad; c.beginPath(); c.moveTo(x0 + wB / 2, 10);
      for (let y = 10; y <= 500; y += 8) { const wid = wB / 2 * Math.min(1, (y - 10) / 80) * (1 - Math.pow((y - 10) / 490, 3) * 0.6) * (0.82 + 0.18 * Math.sin(y * 0.045 + k)) + 3 * Math.sin(y * 0.7); c.lineTo(x0 + wB / 2 + wid, y); }
      for (let y = 500; y >= 10; y -= 8) { const wid = wB / 2 * Math.min(1, (y - 10) / 80) * (1 - Math.pow((y - 10) / 490, 3) * 0.6) * (0.82 + 0.18 * Math.sin(y * 0.04 + 2 + k)) + 3 * Math.sin(y * 0.65 + 1); c.lineTo(x0 + wB / 2 - wid, y); }
      c.fill();
      // corrugations across the blade, a darker midline, small spots of encrusting bryozoan
      c.globalAlpha = 0.25; c.strokeStyle = '#3a2808'; c.lineWidth = 3; for (let y = 30; y < 490; y += 10) { c.beginPath(); c.moveTo(x0 + 20, y + Math.sin(y) * 3); c.quadraticCurveTo(x0 + wB / 2, y + 6, x0 + wB - 20, y + Math.cos(y) * 3); c.stroke(); }
      c.globalAlpha = 0.5; c.fillStyle = '#d8d0b0'; for (let i = 0; i < 30; i++) { c.beginPath(); c.arc(x0 + 40 + r() * (wB - 80), 60 + r() * 420, 2 + r() * 5, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    }
  });
}
function kelpPlant(seed, H) {
  const r = rand(seed), parts = [];
  const n = 3 + Math.floor(r() * 3);
  const solidUV = g => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.02, 0.98); return g; };
  // holdfast: a tangle of root-like haptera
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, l = 0.25 + r() * 0.3; const pts = [new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(Math.cos(a) * l * 0.5, 0.2, Math.sin(a) * l * 0.5), new THREE.Vector3(Math.cos(a) * l, -0.05, Math.sin(a) * l)];
    parts.push(solidUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.03, 5))); }
  for (let s = 0; s < n; s++) {
    const a = r() * 6.28, lean = 0.4 + r() * 0.8, phase = r() * 6.28, top = H * (0.85 + r() * 0.2);
    const curve = [], N = 24;
    for (let i = 0; i <= N; i++) { const t = i / N, y = 0.3 + t * top;
      const sway = Math.sin(t * 3 + phase) * 0.6 * t + lean * t * t * 2.2;
      curve.push(new THREE.Vector3(Math.cos(a) * 0.15 + sway, Math.min(y, H), Math.sin(a) * 0.15 + Math.sin(t * 2 + phase) * 0.4 * t)); }
    // at the surface the stipe lies over and trails along it for a few metres
    for (let i = 1; i <= 6; i++) { const p0 = curve[curve.length - 1]; curve.push(new THREE.Vector3(p0.x + 0.6, H - 0.05 * Math.sin(i), p0.z + 0.2 * Math.sin(i + phase))); }
    const cv = new THREE.CatmullRomCurve3(curve);
    parts.push(solidUV(new THREE.TubeGeometry(cv, 60, 0.012, 4)));
    // blades every ~40 cm, alternating sides, each on a float
    const L = cv.getLength();
    for (let d = 0.7, k = 0; d < L - 0.2; d += 0.36 + r() * 0.12, k++) {
      const t = d / L, p = cv.getPointAt(t), tan = cv.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(tan, k * 2.4 + r() * 0.6);
      const bl = 0.65 + r() * 0.4, bw = 0.2 + r() * 0.09;
      const b = new THREE.PlaneGeometry(bw, bl, 1, 4);
      const pa = b.attributes.position; for (let i = 0; i < pa.count; i++) { const v = pa.getY(i) / bl + 0.5; pa.setZ(i, Math.sin(v * 2.5 + k) * 0.06 * v + v * v * 0.12); pa.setY(i, pa.getY(i) + bl / 2); }
      const uv = b.attributes.uv; const col = k % 2; for (let i = 0; i < uv.count; i++) uv.setX(i, (40 + col * 240 + uv.getX(i) * 200) / 512);
      // hang the blade from the float, angled out and drooping a little in the current
      const up = tan.clone().multiplyScalar(0.6).add(side.clone().multiplyScalar(0.8)).add(new THREE.Vector3(0.25, 0, 0)).normalize();
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), side, up); const q = new THREE.Quaternion().setFromRotationMatrix(m);
      const q2 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      b.applyQuaternion(q2); b.translate(p.x + side.x * 0.04, p.y + side.y * 0.04, p.z + side.z * 0.04); parts.push(b);
      const fl = new THREE.SphereGeometry(0.022, 6, 4); fl.scale(1, 1.6, 1); fl.applyQuaternion(q2); fl.translate(p.x + side.x * 0.03, p.y, p.z + side.z * 0.03); parts.push(solidUV(fl));
    }
  }
  for (let i = 0; i < parts.length; i++) { let g = parts[i]; if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); parts[i] = g; }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

// a sea lion: a sleek tapering body, long fore-flippers, small rear flippers, a dog-like head with whiskers
function seaLion() {
  const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector2(Math.max(0.01, Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.8) * 0.26 * (1 - t * 0.25)), t * 2.0)); }
  const body = new THREE.LatheGeometry(pts, 24); body.rotateX(-Math.PI / 2); body.translate(0, 0, 1.0);
  const fur = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.35, metalness: 0.05, emissive: 0x1a120a });
  addDetail(fur, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ return base * (0.85 + 0.2 * vnoise(wp * 6.0)) * (0.8 + 0.4 * smoothstep(-0.3, 0.3, gN.y)); }`, { bump: 0, fade: [1, 2], full3d: true });
  const g = new THREE.Group(); g.add(new THREE.Mesh(body, fur));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), fur); head.scale.set(0.9, 0.85, 1.3); head.position.set(0, 0.04, -1.05); g.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), fur); snout.scale.set(1, 0.8, 1.4); snout.position.set(0, 0.0, -1.27); g.add(snout);
  const flip = (len, w) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(w, len * 0.3, w * 0.5, len); sh.lineTo(-w * 0.2, len * 0.95); sh.quadraticCurveTo(-w * 0.1, len * 0.4, 0, 0);
    const e = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }); e.rotateX(Math.PI / 2); return e; };
  for (const s of [-1, 1]) { const f = new THREE.Mesh(flip(0.6, 0.2), fur); f.position.set(s * 0.2, -0.08, -0.55); f.rotation.set(0.05, s * (Math.PI / 2 + 0.75), s * 0.12); f.scale.x = s; g.add(f);
    const b = new THREE.Mesh(flip(0.35, 0.16), fur); b.position.set(s * 0.05, 0.0, 1.0); b.rotation.set(0, s * 0.25 + Math.PI, 0); b.scale.x = s; g.add(b); }
  return mergeGroup(g);
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.042);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1500);
  const eye = new THREE.Vector3(0, -10.2, 6); camera.position.copy(eye); camera.lookAt(1.5, -8.4, -20); scene.add(camera);
  const sz = renderer.getSize(new THREE.Vector2());

  const ter = makeWarpedTerrain({ size: 600, seg: phone ? 240 : 380, a: 0.06, height, color, rough: 0.9, center: [0, -15] });
  addDetail(ter.material, TER, { bump: 1.3, fade: [4, 35], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x9ad8b0, 0x30302a, 1.3));
  const sun = new THREE.DirectionalLight(0xd8f8d0, 3.0); sun.position.set(25, 120, -60); sun.target.position.set(0, BOT, -12); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -28; c.right = 28; c.top = 28; c.bottom = -28; c.far = 300; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; }

  const R = rand(8);
  const near = (x, z) => Math.hypot(x - eye.x, z - eye.z);
  // boulders and cobbles
  const rockG = rockGeometry({ detail: phone ? 3 : 4, seed: 41, tint: [0.3, 0.24, 0.22], tint2: [0.38, 0.28, 0.26], flat: 0.3 });
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  addDetail(rockMat, TER.replace('float sand = smoothstep(0.18, 0.3, base.g);', 'float sand = 0.0;'), { bump: 1.3, fade: [4, 35], eps: 0.02, full3d: true });
  const rocks = []; for (let i = 0; i < (phone ? 120 : 260); i++) { const x = (R() - 0.5) * 70, z = 10 - Math.pow(R(), 0.8) * 70; if (near(x, z) < 3) continue; const s = 0.3 + Math.pow(R(), 2.5) * 2.4; rocks.push({ x, y: height(x, z) - s * 0.2, z, s, sy: s * (0.5 + R() * 0.4), ry: R() * 6.3 }); }
  scene.add(instances(rockG, rockMat, rocks));

  // the forest: plants rooted on the rocks, thinning toward a sandy clearing along the line of sight
  const tex = kelpTexture();
  const kelpMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xc0a060, emissiveIntensity: 0.55 });   // light shining through the blades
  const plants = [kelpPlant(1, 15.5), kelpPlant(2, 15), kelpPlant(3, 16)];
  const lists = [[], [], []];
  for (let i = 0; i < (phone ? 150 : 320); i++) { const x = (R() - 0.5) * 80, z = 14 - Math.pow(R(), 0.7) * 85;
    if (near(x, z) < 2.2) continue;
    const lane = Math.abs(x - (1.5 + (z - 6) * -0.06)) < 2.0 && z < 2 && z > -30;                   // a clearer lane ahead of the sub
    if (lane && R() < 0.85) continue;
    const y = height(x, z); lists[i % 3].push({ x, y, z, s: 1, sx: 0.9 + R() * 0.3, sy: (-0.3 - y) / 15.5, sz: 0.9 + R() * 0.3, ry: R() * 0.6 - 0.3 }); }
  lists.forEach((l, k) => scene.add(instances(plants[k], kelpMat, l)));

  // bottom life: purple urchins in the barrens, orange and ochre sea stars, red anemones, a few drifting kelp blades
  const life = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const onBottom = (n, f) => { const out = []; for (let i = 0; i < n; i++) { const x = (R() - 0.5) * 40, z = 8 - Math.pow(R(), 0.9) * 40; if (near(x, z) < 2.5) continue; out.push(f(x, z, height(x, z))); } return out; };
  scene.add(instances(urchinGeometry(13), life, onBottom(phone ? 120 : 260, (x, z, y) => ({ x, y, z, s: 0.6 + R() * 0.5, ry: R() * 6 })), { shadow: false, color: () => new THREE.Color().setRGB(0.5 + R() * 0.3, 0.1, 0.6 + R() * 0.3).multiplyScalar(6) }));
  scene.add(instances(starGeometry(0xffffff), life, onBottom(phone ? 30 : 60, (x, z, y) => ({ x, y: y + 0.03, z, s: 0.9 + R() * 0.8, ry: R() * 6.3 })), { shadow: false, color: (o, i) => new THREE.Color([0xff7020, 0xc89040, 0x9a3050][i % 3]) }));
  scene.add(instances(anemoneGeometry(17, 0xd03838, 0xffa0a0), life, onBottom(phone ? 20 : 40, (x, z, y) => ({ x, y, z, s: 0.7 + R() * 0.6, ry: R() * 6.3 })), { shadow: false }));

  // fish: garibaldi near the rocks, rockfish hanging in the stalks, a big school of silver perch, a sea lion
  const fm = fishMaterial();
  const gar = fishGeometry({ pattern: SPECIES.garibaldi, len: 0.28, depth: 0.15, width: 0.06, tail: 0.08, dorsal: 0.05, fork: 0.1 });
  scene.add(instances(gar, fm, [...schoolList({ center: [eye.x - 1.6, -12.0, eye.z - 6.5], n: 2, radius: [0.6, 0.2, 0.6], heading: 0.8, spread: 0.6, seed: 2 }),
    ...schoolList({ center: [eye.x + 3, -13.2, eye.z - 13], n: 3, radius: [2, 0.4, 2], heading: -1, spread: 1.2, seed: 3 })], { shadow: false }));
  const rock = fishGeometry({ pattern: SPECIES.rockfish, len: 0.4, depth: 0.14, width: 0.08, tail: 0.1, dorsal: 0.07, fork: 0.05 });
  scene.add(instances(rock, fm, schoolList({ center: [eye.x - 3, -11, eye.z - 14], n: 7, radius: [3, 1.2, 3], heading: 1.4, spread: 0.6, seed: 4 }), { shadow: false }));
  const perch = fishGeometry({ pattern: SPECIES.perch, len: 0.22, depth: 0.1, width: 0.035, tail: 0.07, dorsal: 0.03, fork: 0.7, nu: 16, nv: 8 });
  scene.add(instances(perch, fishMaterial({ metal: 0.6, rough: 0.25 }), [...schoolList({ center: [eye.x + 4.5, -7.5, eye.z - 17], n: phone ? 90 : 220, radius: [3.5, 1.6, 2.5], heading: -1.5, spread: 0.25, seed: 5 })], { shadow: false }));
  const sl = seaLion(); sl.position.set(eye.x - 2.6, -8.0, eye.z - 8.5); sl.rotation.set(-0.15, -1.35, 0.35); sl.scale.setScalar(1.15); scene.add(sl);

  // sunlight through the canopy: many narrow beams, and the floating canopy itself overhead
  const shafts = []; for (let i = 0; i < (phone ? 14 : 26); i++) { const x = (R() - 0.5) * 36, z = 4 - R() * 40; shafts.push([x, 0, z, 0.6 + R() * 1.8, 20, new THREE.Vector3(-0.15, -1, 0.25)]); }
  scene.add(lightShafts(shafts, 0xc8f0a0, 0.09));
  scene.add(marineSnow({ count: phone ? 700 : 1600, center: [eye.x, eye.y, eye.z - 10], box: [22, 12, 26], color: 0xe0f0d0, size: 1.5, opacity: 0.4, seed: 21 }));
  scene.add(bubbles({ streams: [[eye.x - 2.6 - 0.9, -7.9, eye.z - 8.2, 7, 30]], phone }));

  cockpit(camera, { phone, aspect: sz.x / sz.y, depth: -eye.y, heading: 218, o2: 91, batt: 66, temp: 13, torps: 3, mode: 'shallow',
    sonar: [[0.25, -0.4, 4], [-0.3, -0.2, 7], [0.05, -0.6, 3]] });

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(waterDome({ top: new THREE.Color().setRGB(0.35, 0.65, 0.4), mid: FOG, bottom: new THREE.Color().setRGB(0.01, 0.04, 0.03), window: 0.75, sun: new THREE.Vector3(0.2, 1, -0.45), sunTint: new THREE.Color(1, 1, 0.8) }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.35, radius: 0.5, threshold: 1.0 }, exposure: 1.15 };
}
export { height as ground };
