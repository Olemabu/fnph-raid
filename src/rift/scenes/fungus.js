// Alien fungus forest at night. Built from real fungal anatomy pushed to alien scale: parasol fruiting bodies with
// glowing gill fans, a ring on the stem and a bulbous base; translucent bell caps; bracket shelves stepping up the
// giant stalks; open tube fungi; a living mycelium mat whose threads glow; drifting spores and luminous seep pools.
// Overhead, a ringed giant and its moon. Prop: an original crashed escape pod, overgrown, its beacon still blinking.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged, smooth, mixc, hex, rand, makeWarpedTerrain, addDetail, skyDome, stars, glowSprite, motes, mergeGroup, GLSL_NOISE } from './lib.js';
import { canvasTex, vinesGeometry, instances } from './veg.js';

export const meta = { name: 'Alien Fungus Forest', id: 'fungus', chapter: 'Forests' };
const MOON = new THREE.Vector3(-0.35, 0.5, -0.79).normalize();
const PLANET = new THREE.Vector3(0.42, 0.36, -0.83).normalize();
const FOG = new THREE.Color().setRGB(0.09, 0.05, 0.16);
const POOLS = [[6, -14, 3.2], [-10, -30, 4.5], [14, -38, 3.6], [-3, -55, 5]];
const POD = { x: -7.5, z: -9 };

function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 50, z / 50, 0, 5) - 0.5) * 5 + (fbm(x / 9, z / 9, 1, 3) - 0.5) * 0.8;
  h += smooth(60, 260, d) * (ridged(x / 200, z / 200, 3, 4) * 60);
  for (const [px, pz, pr] of POOLS) h -= 0.9 * smooth(pr * 1.4, pr * 0.6, Math.hypot(x - px, z - pz));
  h -= 0.8 * smooth(4.5, 1.5, Math.hypot(x - POD.x, z - POD.z)) - 0.4 * smooth(7, 4, Math.hypot(x - POD.x, z - POD.z));   // crater with a lip
  return h;
}
const poolLevel = ([px, pz, pr]) => { let m = 1e9; for (let a = 0; a < 6.28; a += 0.5) m = Math.min(m, height(px + Math.cos(a) * pr * 1.25, pz + Math.sin(a) * pr * 1.25)); return m - 0.25; };
function color(x, z, h) { return mixc(hex(0x4a3e5c), hex(0x6a5872), fbm(x / 7, z / 7, 2, 3)); }
const GROUND = /* glsl */`
float threads(vec3 wp){ float a = abs(fbm4(vec3(wp.xz*0.9, 1.0)) - 0.5); float b = abs(fbm4(vec3(wp.xz*2.6 + 9.0, 2.0)) - 0.5);
  return (1.0 - smoothstep(0.0, 0.01, a)) + (1.0 - smoothstep(0.0, 0.007, b)) * 0.5; }
float detailH(vec3 wp){ return (fbm4(wp*1.6)-0.5)*0.08 + (vnoise(wp*9.0)-0.5)*0.02 + threads(wp)*0.015; }
vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.7+0.6*fbm4(wp*0.8)); c = mix(c, vec3(0.55, 0.5, 0.62), threads(wp)*0.5);
  c = mix(c, vec3(0.16, 0.08, 0.22), smoothstep(0.6, 0.8, fbm4(wp*0.3))*0.6); return c; }
vec3 detailE(vec3 wp){ float d = length(wp - cameraPosition); float pulse = 0.6 + 0.4*vnoise(vec3(wp.xz*0.15, 3.0));
  return vec3(0.15, 0.8, 1.0) * threads(wp) * pulse * 0.45 * (1.0 - smoothstep(30.0, 90.0, d)); }`;

const V2 = (r, y) => new THREE.Vector2(r, y);
const bendX = y => 0.04 * Math.sin(y * 2.6) * y;
function lathe(pts, segs, bend = true) { const g = new THREE.LatheGeometry(pts, segs); if (bend) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bendX(p.getY(i))); } g.computeVertexNormals(); return g; }
// giant parasol: stem with a bulb and a ring, a broad cap, a fan of gills under it. groups: 0 stem, 1 cap, 2 gills
function parasolGeometry(segs) {
  const stem = lathe([V2(0, 0), V2(0.06, 0.005), V2(0.065, 0.03), V2(0.04, 0.07), V2(0.032, 0.2), V2(0.027, 0.66), V2(0.06, 0.68), V2(0.075, 0.665), V2(0.03, 0.7), V2(0.024, 0.92), V2(0.0, 0.93)], segs);
  const cap = lathe([V2(0, 1.0), V2(0.12, 0.99), V2(0.25, 0.955), V2(0.34, 0.91), V2(0.375, 0.885), V2(0.38, 0.872), V2(0.37, 0.868)], segs * 2);
  const gill = lathe([V2(0.37, 0.868), V2(0.25, 0.885), V2(0.1, 0.905), V2(0.025, 0.915)], segs * 2);
  return mergeGeometries([stem, cap, gill], true);
}
// bell: a slender stem and a translucent conical bell. groups: 0 stem, 1 bell, 2 gills
function bellGeometry(segs) {
  const stem = lathe([V2(0, 0), V2(0.05, 0.01), V2(0.035, 0.05), V2(0.028, 0.6), V2(0.0, 0.62)], segs);
  const bell = lathe([V2(0, 1.0), V2(0.08, 0.99), V2(0.16, 0.93), V2(0.22, 0.82), V2(0.26, 0.68), V2(0.29, 0.58), V2(0.3, 0.55)], segs * 2);
  const gill = lathe([V2(0.3, 0.55), V2(0.2, 0.62), V2(0.08, 0.7), V2(0.02, 0.74)], segs * 2);
  return mergeGeometries([stem, bell, gill], true);
}
// a cluster of open tube fungi. groups: 0 outer wall, 1 glowing throat
function tubesGeometry(seed, n) {
  const r = rand(seed), outer = [], inner = [];
  for (let i = 0; i < n; i++) { const h = 0.4 + r() * 0.6, w = 0.6 + r() * 0.5, a = r() * 6.283, d = i === 0 ? 0 : 0.08 + r() * 0.12;
    const o = lathe([V2(0.07 * w, 0), V2(0.05 * w, h * 0.5), V2(0.065 * w, h * 0.92), V2(0.1 * w, h), V2(0.085 * w, h + 0.005)], 10, false);
    const t = lathe([V2(0.085 * w, h + 0.005), V2(0.055 * w, h * 0.9), V2(0.035 * w, h * 0.55), V2(0.0, h * 0.5)], 10, false);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)).setPosition(Math.cos(a) * d, 0, Math.sin(a) * d);
    o.applyMatrix4(m); t.applyMatrix4(m); outer.push(o); inner.push(t); }
  return mergeGeometries([mergeGeometries(outer), mergeGeometries(inner)], true);
}
const stripesTex = (n = 64) => canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * w; const grd = g.createLinearGradient(x - 1.6, 0, x + 1.6, 0); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(x - 1.6, 0, 3.2, h); }
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,0.85)'); v.addColorStop(0.5, 'rgba(0,0,0,0.2)'); v.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }, { repeat: true });

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.016);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-1, eye + 3.5, -30);

  const ter = makeWarpedTerrain({ size: 1400, seg: phone ? 200 : 340, a: 0.06, height, color, rough: 0.9 });
  addDetail(ter.material, GROUND, { bump: 1.0, fade: [6, 45], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x6a5ab0, 0x3a2a50, 1.4));
  const moon = new THREE.DirectionalLight(0xb8c4ff, 2.2); moon.position.copy(MOON).multiplyScalar(150); moon.target.position.set(0, 0, -25); scene.add(moon, moon.target);
  if (!phone) { moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); const c = moon.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.far = 400; moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05; }

  const R = rand(91), taken = [];
  const free = (x, z, r) => { if (Math.hypot(x - POD.x, z - POD.z) < 5 + r || Math.hypot(x, z) < 3 + r) return false; for (const [px, pz, pr] of POOLS) if (Math.hypot(x - px, z - pz) < pr * 1.2 + r * 0.5) return false;
    for (const t of taken) if (Math.hypot(x - t[0], z - t[1]) < t[2] + r) return false; return true; };
  // giant parasols: a few towering near the glade, many receding into the fog
  const giants = [];
  for (const [x, z, H] of [[9, -24, 34], [-16, -36, 26], [2, -48, 40], [-28, -18, 22], [22, -12, 18]]) { giants.push({ x, y: height(x, z) - 0.3, z, s: H, ry: R() * 6.3 }); taken.push([x, z, H * 0.1]); }
  for (let i = 0; i < 400 && giants.length < (phone ? 40 : 70); i++) { const t = R() * 6.283, d = 25 + Math.pow(R(), 0.8) * 220; const x = Math.cos(t) * d, z = Math.sin(t) * d; const H = 14 + R() * 26;
    if (!free(x, z, H * 0.12)) continue; giants.push({ x, y: height(x, z) - 0.3, z, s: H * (0.9 + R() * 0.2), sy: H, sz: H * (0.9 + R() * 0.2), ry: R() * 6.3 }); taken.push([x, z, H * 0.1]); }
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xd6ccbc, roughness: 0.6 });
  addDetail(stemMat, /* glsl */`
    float veins(vec3 wp){ return 1.0 - smoothstep(0.0, 0.03, abs(fbm4(wp*vec3(1.6, 0.25, 1.6)) - 0.5)); }
    float detailH(vec3 wp){ return (fbm4(wp*vec3(2.0, 0.5, 2.0))-0.5)*0.04 + veins(wp)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.6+0.5*fbm4(wp*vec3(1.5, 0.3, 1.5))); return mix(c, c*vec3(0.6, 0.5, 0.75), smoothstep(0.5, 0.8, fbm4(wp*0.4))); }
    vec3 detailE(vec3 wp){ return vec3(0.2, 0.75, 1.0) * veins(wp) * 0.5 + vec3(0.25, 0.2, 0.35) * 0.08; }`, { bump: 1.2, fade: [6, 50], eps: 0.03, full3d: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2c1c4c, roughness: 0.45 });
  addDetail(capMat, /* glsl */`
    float spots(vec3 wp){ vec3 p = wp*0.7; vec3 c = floor(p); float best = 0.0;
      for (int k = 0; k < 8; k++){ vec3 g = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)); vec3 o = vec3(hash13(c+g), hash13(c+g+7.1), hash13(c+g+3.3));
        float s = 0.12 + 0.18*hash13(c+g+1.7); best = max(best, (1.0 - smoothstep(s*0.7, s, length(g + o - fract(p)))) * step(0.4, hash13(c+g+9.0))); }
      return best; }
    float detailH(vec3 wp){ return spots(wp)*0.04 + (fbm4(wp*1.5)-0.5)*0.03; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.7+0.5*fbm4(wp*0.5)); c = mix(c, vec3(0.45, 0.2, 0.6), smoothstep(0.5, 0.8, fbm4(wp*0.2))*0.5); return mix(c, vec3(0.8, 0.9, 1.0), spots(wp)*0.6); }
    vec3 detailE(vec3 wp){ return vec3(0.3, 0.9, 1.0) * spots(wp) * 1.4; }`, { bump: 1.0, fade: [6, 60], eps: 0.03, full3d: true });
  const gillTex = stripesTex(160);
  const gillMat = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x30d8ff, emissiveIntensity: 1.1, emissiveMap: gillTex, roughness: 0.8, side: THREE.DoubleSide });
  scene.add(instances(parasolGeometry(phone ? 10 : 16), [stemMat, capMat, gillMat], giants));

  // translucent bells in groves
  const bells = [];
  for (let c = 0; c < (phone ? 18 : 34); c++) { const t = R() * 6.283, d = 6 + Math.pow(R(), 0.9) * 90; const cx = Math.cos(t) * d, cz = Math.sin(t) * d; const n = 3 + Math.floor(R() * 6);
    for (let k = 0; k < n; k++) { const x = cx + (R() - 0.5) * 6, z = cz + (R() - 0.5) * 6, H = 1.5 + R() * 5; if (!free(x, z, H * 0.3)) continue;
      bells.push({ x, y: height(x, z) - 0.1, z, s: H, ry: R() * 6.3, rz: (R() - 0.5) * 0.2, rx: (R() - 0.5) * 0.2 }); taken.push([x, z, H * 0.25]); } }
  const bellStem = new THREE.MeshStandardMaterial({ color: 0xe0d0dc, roughness: 0.5, emissive: 0x401838, emissiveIntensity: 0.5 });
  const bellMat = new THREE.MeshStandardMaterial({ color: 0x4a1446, roughness: 0.3, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
  addDetail(bellMat, /* glsl */`
    float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ return base*(0.8+0.35*vnoise(wp*vec3(6.0, 1.5, 6.0))); }
    vec3 detailE(vec3 wp){ vec3 v = normalize(cameraPosition - wp); float rim = pow(1.0 - abs(dot(gN, v)), 2.5);
      float ribs = 0.6 + 0.4*smoothstep(0.3, 0.7, vnoise(wp*vec3(14.0, 2.0, 14.0)));
      return vec3(1.0, 0.25, 0.75) * (rim * 1.0 + 0.05) * ribs; }`, { bump: 0, fade: [1, 2], full3d: true });
  const bellGill = new THREE.MeshStandardMaterial({ color: 0x200818, emissive: 0xff4aa8, emissiveIntensity: 2.0, emissiveMap: stripesTex(48), roughness: 0.8, side: THREE.DoubleSide });
  scene.add(instances(bellGeometry(phone ? 8 : 12), [bellStem, bellMat, bellGill], bells));

  // bracket shelves stepping up the giant stalks
  const shelves = [];
  for (const g of giants.slice(0, phone ? 20 : 40)) { const H = g.sy || g.s, n = 2 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) { const y = 0.12 + R() * 0.45, a = R() * 6.283, r = 0.03 * H; const bx = bendX(y) * (g.sx || g.s);
      shelves.push({ x: g.x + Math.cos(g.ry) * bx + Math.cos(a) * r * 0.8, y: g.y + y * H, z: g.z - Math.sin(g.ry) * bx + Math.sin(a) * r * 0.8, s: H * (0.03 + R() * 0.025), sy: H * 0.014, ry: -a + Math.PI / 2 }); } }
  const shelfGeo = new THREE.SphereGeometry(1, 14, 6, -Math.PI / 2, Math.PI, 0, Math.PI * 0.55); shelfGeo.scale(1, 1, 1);
  { const p = shelfGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.5 - 0.2 * (p.getX(i) ** 2 + p.getZ(i) ** 2)); shelfGeo.computeVertexNormals(); }
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x8a4a1c, roughness: 0.6, side: THREE.DoubleSide });
  addDetail(shelfMat, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ float band = 0.5 + 0.5*sin(length(wp.xz - floor(wp.xz*0.2)*5.0)*0.0 + wp.y*40.0 + fbm4(wp*3.0)*6.0); return base*(0.55 + 0.5*band); }
    vec3 detailE(vec3 wp){ return vec3(1.0, 0.5, 0.12) * smoothstep(0.2, 0.7, -gN.y) * 0.6; }`, { bump: 0, fade: [1, 2], full3d: true });
  scene.add(instances(shelfGeo, shelfMat, shelves));

  // tube fungi and glowing buttons carpeting the ground
  const tubeL = []; for (let i = 0; i < (phone ? 40 : 80); i++) { const t = R() * 6.283, d = 9 + Math.pow(R(), 1.1) * 70; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (!free(x, z, 0.3)) continue;
    const s = 1.2 + R() * 2.2; tubeL.push({ x, y: height(x, z) - 0.05, z, s, sy: s * 1.6, ry: R() * 6.3 }); }
  const tubeWall = new THREE.MeshStandardMaterial({ color: 0x7a9a86, roughness: 0.55 });
  addDetail(tubeWall, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*vec3(10.0, 30.0, 10.0))-0.5)*0.01; } vec3 detailC(vec3 wp, vec3 base){ return base*(0.6+0.7*vnoise(wp*vec3(8.0, 1.0, 8.0))); }
    vec3 detailE(vec3 wp){ return vec3(0.3, 0.9, 0.6) * smoothstep(0.75, 0.95, sin(wp.y*9.0 + vnoise(wp*3.0)*3.0)) * 0.35; }`, { bump: 0.8, fade: [4, 30], eps: 0.01, full3d: true });
  const tubeThroat = new THREE.MeshStandardMaterial({ color: 0x201008, emissive: 0xffa030, emissiveIntensity: 1.5, roughness: 0.7, side: THREE.DoubleSide });
  scene.add(instances(tubesGeometry(5, 7), [tubeWall, tubeThroat], tubeL));
  const btn = mergeGeometries([new THREE.SphereGeometry(1, 8, 4, 0, 6.283, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 1.2, 0), new THREE.CylinderGeometry(0.25, 0.35, 1.3, 5).translate(0, 0.6, 0)].map(g => { g.deleteAttribute('uv'); return g; }));
  const btnL = []; for (let i = 0; i < (phone ? 900 : 2200); i++) { const t = R() * 6.283, d = 2.5 + Math.pow(R(), 1.0) * 50; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    if (fbm(x / 6, z / 6, 7, 2) < 0.5) continue; const s = 0.03 + Math.pow(R(), 3) * 0.12; btnL.push({ x, y: height(x, z) - 0.02, z, s, ry: R() * 6.3, rx: (R() - 0.5) * 0.4 }); }
  scene.add(instances(btn, new THREE.MeshStandardMaterial({ color: 0x9ad860, emissive: 0x7ae070, emissiveIntensity: 0.8, roughness: 0.5 }), btnL, { shadow: false }));

  // glowing spore strands hanging from the nearest caps
  const strands = [];
  for (const g of giants.slice(0, 5)) { const H = g.sy || g.s, rr = 0.36 * (g.sx || g.s), top = g.y + 0.87 * H;
    for (let k = 0; k < (phone ? 6 : 10); k++) { const a = R() * 6.283, x = g.x + Math.cos(a) * rr * (0.7 + R() * 0.3) + bendX(0.9) * H, z = g.z + Math.sin(a) * rr * (0.7 + R() * 0.3); const L = 1.5 + R() * 5;
      strands.push([x, top, z, x + (R() - 0.5) * 1.5, top - L, z + (R() - 0.5) * 1.5, -0.4 - R() * 0.8]); } }
  scene.add(new THREE.Mesh(vinesGeometry(strands, { radius: 0.014 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.8, 1.0), fog: true })));

  // luminous seep pools
  const poolGeo = mergeGeometries(POOLS.map(p => { const g = new THREE.CircleGeometry(p[2] * 1.3, 40).rotateX(-Math.PI / 2); g.translate(p[0], poolLevel(p), p[1]); return g; }));
  scene.add(new THREE.Mesh(poolGeo, new THREE.ShaderMaterial({ uniforms: { uFog: { value: FOG }, uDen: { value: 0.016 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uFog; uniform float uDen; varying vec3 vW; ${GLSL_NOISE}
      void main(){ vec3 v = normalize(cameraPosition - vW); float d = length(cameraPosition - vW);
        float rip = sin(length(vW.xz - floor(vW.xz/7.0)*7.0)*9.0 + fbm4(vec3(vW.xz, 1.0))*8.0)*0.5 + 0.5;
        float fr = pow(1.0 - max(v.y, 0.0), 4.0);
        vec3 c = mix(vec3(0.0, 0.5, 0.55), vec3(0.05, 1.4, 1.2), fbm4(vec3(vW.xz*0.5, 2.0))) * (0.6 + 0.4*rip);
        c = mix(c, vec3(0.3, 0.2, 0.5), fr*0.25);
        c += vec3(0.6, 1.0, 1.0) * smoothstep(0.85, 0.95, vnoise(vec3(vW.xz*3.0, 5.0))) * 0.8;
        c = mix(c, uFog, 1.0 - exp(-pow(uDen*d, 2.0)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })));

  scene.add(pod(phone));
  scene.add(motes({ count: phone ? 900 : 2400, box: [60, 18, 60], center: [0, 6, -22], color: 0x60e0ff, size: phone ? 2 : 2.4, opacity: 0.85, seed: 13 }));
  scene.add(motes({ count: phone ? 120 : 300, box: [50, 14, 50], center: [0, 5, -20], color: 0xff70d0, size: phone ? 3 : 4, opacity: 0.8, seed: 14 }));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`uniform vec3 uP; uniform vec3 uM;
    vec3 skyColor(vec3 d){ float e = clamp(d.y, -0.2, 1.0);
      vec3 c = mix(vec3(0.16, 0.08, 0.24), vec3(0.02, 0.015, 0.06), smoothstep(-0.05, 0.6, e));
      vec3 q = d * 3.0; float neb = fbm4(q + fbm4(q*1.7)*1.5); c += vec3(0.35, 0.1, 0.45) * smoothstep(0.45, 0.85, neb) * 0.5 * smoothstep(0.0, 0.3, e) + vec3(0.05, 0.3, 0.4) * smoothstep(0.6, 0.9, fbm4(q*1.3 + 4.0)) * 0.35 * smoothstep(0.0, 0.3, e);
      // the ringed giant: banded disc, lit from the side, its ring crossing in front
      vec3 P = normalize(uP); float ang = acos(clamp(dot(d, P), -1.0, 1.0)); float Rp = 0.16;
      vec3 up = normalize(vec3(0.15, 1.0, 0.0) - P * dot(vec3(0.15, 1.0, 0.0), P)); vec3 rt = normalize(cross(P, up));
      vec2 pl = vec2(dot(d, rt), dot(d, up)) / Rp;
      float ring = length(vec2(pl.x, (pl.y - pl.x*0.18) * 4.2)); float inRing = smoothstep(1.35, 1.4, ring) * (1.0 - smoothstep(2.1, 2.2, ring)) * (0.6 + 0.4*sin(ring*40.0));
      if (ang < Rp) { float z = sqrt(max(0.0, 1.0 - dot(pl, pl))); vec3 nrm = normalize(rt*pl.x + up*pl.y + P*z*-1.0);
        float lit = clamp(dot(vec3(pl, z), normalize(vec3(-0.8, 0.3, 0.6))), 0.0, 1.0);
        float bands = 0.5 + 0.5*sin(pl.y*22.0 + fbm4(vec3(pl*3.0, 1.0))*4.0);
        vec3 pc = mix(vec3(0.85, 0.55, 0.4), vec3(0.95, 0.8, 0.65), bands) * (0.04 + 1.1*lit);
        c = mix(c, pc, smoothstep(Rp, Rp*0.98, ang));
        if (pl.y < pl.x*0.18) c = mix(c, vec3(0.9, 0.8, 0.7)*0.8, inRing*0.85); else c = mix(c, c*0.3, inRing*smoothstep(0.0, 0.2, z)*0.6); }
      else c = mix(c, vec3(0.9, 0.8, 0.7)*0.7, inRing*0.85);
      c += vec3(0.9, 0.6, 0.5) * exp(-max(ang - Rp, 0.0)*30.0) * 0.08;
      // the moon
      float am = acos(clamp(dot(d, normalize(uM)), -1.0, 1.0)); if (am < 0.03) c = mix(c, vec3(0.85, 0.88, 1.0)*(0.7 + 0.3*vnoise(d*400.0)), smoothstep(0.03, 0.028, am));
      c += vec3(0.6, 0.7, 1.0) * exp(-am*25.0) * 0.12;
      return c; }`, { uP: { value: PLANET }, uM: { value: MOON } }));
  bgScene.add(stars({ count: phone ? 3000 : 7000, radius: 900, seed: 15, size: 1.8, bright: 0.9 }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.55, radius: 0.5, threshold: 1.0 }, exposure: 1.0 };
}

// an original escape pod, nose-down in its crater: panelled hull, heat-scorched, the hatch blown, an interior light, a red beacon, fungus taking it over
function pod(phone) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.45, metalness: 0.6 });
  addDetail(hullMat, /* glsl */`
    float panels(vec3 wp){ vec3 f = abs(fract(wp*vec3(1.4, 1.1, 1.4)) - 0.5); return 1.0 - smoothstep(0.47, 0.49, max(max(f.x, f.y), f.z)*0.0 + max(f.x, f.y)); }
    float detailH(vec3 wp){ return -(1.0 - panels(wp))*0.01 + (vnoise(wp*12.0)-0.5)*0.004; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.75 + 0.3*vnoise(wp*3.0)); c *= 0.55 + 0.45*panels(wp);
      float burn = smoothstep(0.35, 0.8, fbm4(wp*0.8) + (0.6 - wp.y)*0.4); c = mix(c, vec3(0.06, 0.05, 0.05), burn*0.85);
      c = mix(c, vec3(0.18, 0.4, 0.35), smoothstep(0.6, 0.8, fbm4(wp*1.5))*0.6);       // fungal crust
      return c; }`, { bump: 1.0, fade: [4, 30], eps: 0.01, full3d: true });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 2.6, 8, phone ? 14 : 24), hullMat); g.add(body);
  for (let k = 0; k < 3; k++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.9), hullMat); const a = k * 2.094; fin.position.set(Math.cos(a) * 1.2, 1.5, Math.sin(a) * 1.2); fin.rotation.y = -a; g.add(fin); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.17, 0.07, 6, 30), hullMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; g.add(ring);
  const hatchFrame = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 24), hullMat); hatchFrame.position.set(0, 0.2, 1.12); g.add(hatchFrame);
  const inside = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), new THREE.MeshStandardMaterial({ color: 0x080a10, emissive: 0x9ad0ff, emissiveIntensity: 1.4 })); inside.position.set(0, 0.2, 1.11); g.add(inside);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 24), hullMat); hatch.rotation.set(1.2, 0.4, 0.3); hatch.position.set(0.9, -0.9, 1.9); g.add(hatch);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.15) })); lens.position.set(0, 2.45, 0); g.add(lens);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const m = mergeGroup(g); const y = height(POD.x, POD.z);
  m.position.set(POD.x, y + 0.4, POD.z); m.rotation.set(0.5, 0.9, -0.45);
  const beacon = glowSprite(0xff3020, 4, 0.6); beacon.position.set(0, 2.45, 0); m.add(beacon);
  const lamp = new THREE.PointLight(0x9ad0ff, 8, 12, 1.4); lamp.position.set(0, 0.2, 1.8); m.add(lamp);
  return m;
}
export { height as ground };
