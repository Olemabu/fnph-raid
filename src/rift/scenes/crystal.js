// An alien crystal world (original). Reference points from nature: quartz and amethyst growth habits (six-sided
// prisms with pyramidal tips, growing in clusters that fan out from a shared base), obsidian flow surfaces
// (glassy black with conchoidal fractures and banding), and the colour of twilight under a low sun. Two suns:
// a large orange one sitting on the horizon and a small blue-white one higher up; rock islands float in the distance.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, glowSprite, stars, GLSL_NOISE } from './lib.js';

export const meta = { name: 'Crystal world', id: 'crystal', chapter: 'Alien worlds' };
const SUN_A = new THREE.Vector3(-0.72, 0.07, -0.69).normalize();    // big orange sun, almost on the horizon
const SUN_B = new THREE.Vector3(0.55, 0.42, -0.72).normalize();     // small blue-white sun
const FOG = new THREE.Color().setRGB(0.16, 0.09, 0.2);

function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 120, z / 120, 0, 5) - 0.5) * 10;
  h += Math.pow(ridged(x / 60 + 4, z / 60, 2, 4), 2) * 3.5 * smooth(20, 60, d);        // flow ridges
  const mesa = smooth(0.58, 0.63, fbm(x / 260 + 1, z / 260 + 5, 3, 4));
  h += mesa * 60 * smooth(150, 300, d);
  h += (fbm(x / 5, z / 5, 2, 3) - 0.5) * 0.3 * (1 - smooth(30, 120, d));
  return h;
}
function color(x, z, h, slope) {
  const n = fbm(x / 30, z / 30, 4, 4), b = fbm(x / 90, z / 90, 8, 3);
  let c = mixc(hex(0x120e18), hex(0x1e1828), n);                 // obsidian
  c = mixc(c, hex(0x2a1e36), smooth(0.55, 0.7, b) * 0.6);          // violet flow bands
  c = mixc(c, hex(0x3a3448), smooth(0.3, 0.7, slope) * 0.4);
  return c;
}
const DETAIL = /* glsl */`
float conch(vec3 wp){ // conchoidal fracture: nested scalloped rings in the glass
  vec2 p = wp.xz * 1.1; vec2 c = floor(p); float best = 9.0, ring = 0.0;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)); vec2 o = vec2(hash13(vec3(c+g,3.0)), hash13(vec3(c+g,9.0)));
    float d = length(g + o - fract(p)); if (d < best){ best = d; ring = fract(d * 6.0 + hash13(vec3(c+g,4.0))); } }
  return ring * (1.0 - smoothstep(0.2, 0.7, best)) * smoothstep(0.45, 0.7, vnoise(wp*0.3)); }
float detailH(vec3 wp){ return (fbm4(wp*0.6)-0.5)*0.12 + conch(wp)*0.008 + (vnoise(wp*7.0)-0.5)*0.01; }
vec3 detailC(vec3 wp, vec3 base){
  float far = smoothstep(25.0, 120.0, length(wp - cameraPosition));
  vec3 c = base * (0.8 + 0.4*mix(fbm4(wp*vec3(0.3, 0.0, 1.4)), 0.5, far));        // banding in the glass
  return c;
}
vec3 detailE(vec3 wp){
  float dc = length(wp - cameraPosition);
  float near = 1.0 - smoothstep(4.0, 22.0, dc);
  float glint = smoothstep(0.955, 0.99, vnoise(wp*26.0)) * near;                  // crystal grit catching the light
  float vein = (1.0 - smoothstep(0.0, 0.0045, abs(fbm4(wp*vec3(0.09, 0.0, 0.09)) - 0.5))) * (1.0 - smoothstep(25.0, 110.0, dc));  // glowing seams in the ground
  return vec3(0.5, 0.85, 1.0) * glint * 1.2 + vec3(0.45, 0.22, 1.0) * vein * 0.7;
}`;
const CRYSTAL = /* glsl */`
vec3 gTint;
float detailH(vec3 wp){ return (vnoise(wp*vec3(3.0, 0.4, 3.0))-0.5)*0.02; }
vec3 detailC(vec3 wp, vec3 base){ gTint = base; return base * 0.35 * (0.75 + 0.4*vnoise(wp*vec3(1.5, 0.25, 1.5))); }
vec3 detailE(vec3 wp){
  vec3 v = normalize(cameraPosition - wp);
  float fres = pow(1.0 - abs(dot(v, gN)), 3.0);
  float core = smoothstep(0.55, 0.95, vnoise(wp*vec3(0.8, 0.12, 0.8) + vec3(0.0, wp.y*0.05, 0.0)));   // light trapped inside the prism
  float growth = smoothstep(0.9, 1.0, fract(wp.y * 0.35 + vnoise(wp*0.4) * 1.5));                   // growth lines (phantoms)
  vec3 tint = gTint * 2.2;
  return tint * (fres * 0.8 + core * 0.5 + growth * 0.06);
}`;

// one six-sided prism with a pyramidal tip, base at y=0, height 1, radius 0.12
function prismGeometry() {
  const body = new THREE.CylinderGeometry(0.12, 0.13, 0.78, 6, 3); body.translate(0, 0.39, 0);
  const tip = new THREE.ConeGeometry(0.12, 0.22, 6, 1); tip.translate(0, 0.89, 0);
  const pos = [], idx = [];
  for (const g of [body, tip]) { const gi = g.toNonIndexed(); const p = gi.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();   // flat facets: crystals should look faceted
  return geo;
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0032);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-8, eye + 1.5, -40);

  const ter = makeWarpedTerrain({ size: 2400, seg: phone ? 200 : 400, a: 0.045, height, color, rough: 0.6 });
  ter.material.metalness = 0.05;
  addDetail(ter.material, DETAIL, { bump: 1.0, fade: [12, 70], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x5a4a8a, 0x140c18, 0.7));
  const sa = new THREE.DirectionalLight(0xff9a50, 3.2); sa.position.copy(SUN_A).multiplyScalar(150); scene.add(sa);
  if (!phone) { sa.castShadow = true; sa.shadow.mapSize.set(2048, 2048); const c = sa.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.far = 400; sa.shadow.bias = -0.0005; sa.shadow.normalBias = 0.05; }
  const sb = new THREE.DirectionalLight(0xa0c8ff, 1.1); sb.position.copy(SUN_B).multiplyScalar(150); scene.add(sb);

  // crystals: clusters fanning out from a shared base; colour per instance (violet, cyan, rose)
  const prism = prismGeometry();
  const crysMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.1, vertexColors: false, transparent: false });
  addDetail(crysMat, CRYSTAL, { bump: 0.4, fade: [6, 40], eps: 0.01, full3d: true });
  // vColor isn't defined without vertex colours; instance colours arrive as vColor when instanceColor is set
  const palette = [[0.42, 0.22, 0.85], [0.2, 0.62, 0.9], [0.8, 0.3, 0.7], [0.55, 0.4, 0.95]];
  const R = rand(5), clusters = [];
  const addCluster = (x, z, size, n, hueIdx) => { for (let k = 0; k < n; k++) clusters.push({ x, z, size, k, n, hue: hueIdx }); };
  // big spires on the plain and the horizon
  for (let i = 0; i < (phone ? 22 : 40); i++) { const t = R() * 6.283, d = 25 + Math.pow(R(), 1.2) * 380; addCluster(Math.cos(t) * d, Math.sin(t) * d, 6 + Math.pow(R(), 2) * 55 * smooth(20, 200, d), 3 + Math.floor(R() * 6), Math.floor(R() * 4)); }
  // a hero cluster in front-left and right
  addCluster(-11, -22, 14, 9, 0); addCluster(13, -30, 10, 7, 1); addCluster(-38, -70, 30, 8, 2);
  // small shards round the player
  for (let i = 0; i < (phone ? 50 : 120); i++) { const t = R() * 6.283, d = 2.5 + Math.pow(R(), 1.5) * 25; addCluster(Math.cos(t) * d, Math.sin(t) * d, 0.3 + R() * 1.1, 1 + Math.floor(R() * 4), Math.floor(R() * 4)); }
  const im = new THREE.InstancedMesh(prism, crysMat, clusters.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), tr = new THREE.Vector3(), col = new THREE.Color();
  const r2 = rand(11);
  clusters.forEach((c, i) => {
    const a = (c.k / c.n) * 6.283 + r2() * 0.8, tilt = c.k === 0 ? r2() * 0.15 : 0.25 + r2() * 0.55;
    e.set(Math.cos(a) * tilt, r2() * 6.283, Math.sin(a) * tilt); q.setFromEuler(e);
    const s = c.size * (c.k === 0 ? 1 : 0.4 + r2() * 0.55), w = s * (0.9 + r2() * 0.6);
    sc.set(w, s, w); tr.set(c.x + Math.cos(a) * c.size * 0.03, height(c.x, c.z) - s * 0.06, c.z + Math.sin(a) * c.size * 0.03);
    m4.compose(tr, q, sc); im.setMatrixAt(i, m4);
    const p = palette[c.hue]; const v = 0.8 + r2() * 0.4; col.setRGB(p[0] * v, p[1] * v, p[2] * v); im.setColorAt(i, col);
  });
  im.castShadow = true; im.receiveShadow = true; scene.add(im);

  // glass boulders
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1 });
  addDetail(rockMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*3.0)-0.5)*0.05; }
    vec3 detailC(vec3 wp, vec3 base){ return base*(0.8+0.4*fbm4(wp*vec3(2.0,0.5,2.0))); }`, { bump: 1.2, fade: [8, 50], eps: 0.02, full3d: true });
  const glass = rockGeometry({ detail: phone ? 2 : 3, seed: 61, facet: 0.6, tint: hex(0x100c16), tint2: hex(0x2a2236), flat: 0.3 });
  scene.add(scatter(glass, rockMat, phone ? 60 : 140, (i, r) => {
    const t = r() * 6.283, d = 5 + Math.pow(r(), 1.4) * 120; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const s = 0.2 + Math.pow(r(), 3) * 2.2; return { x, y: height(x, z) - s * 0.25, z, sx: s * 1.3, sy: s * 0.7, sz: s, ry: r() * 6.3 };
  }, 62));

  // floating islands: flat-topped rock with a long tapering underside, crystals hanging beneath
  const isl = rockGeometry({ detail: 3, seed: 71, tint: hex(0x2a2232), tint2: hex(0x3e3248), flat: 2 });
  { const p = isl.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i);
      if (v.y > 0.25) v.y = 0.25 + (v.y - 0.25) * 0.15; else v.y = 0.25 + (v.y - 0.25) * (2.4 + 0.8 * noise3(v.x * 2, 0, v.z * 2)), v.x *= 0.6 + 0.4 * smooth(-2.0, 0.25, v.y), v.z *= 0.6 + 0.4 * smooth(-2.0, 0.25, v.y);
      p.setXYZ(i, v.x, v.y, v.z); } isl.computeVertexNormals(); }
  const islands = [[-180, 110, -420, 34], [120, 150, -520, 46], [260, 90, -330, 22], [-360, 170, -620, 60], [30, 70, -260, 14]];
  const islMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  scene.add(scatter(isl, islMat, islands.length, (i, r) => { const [x, y, z, s] = islands[i]; return { x, y, z, sx: s, sy: s * 0.8, sz: s * 0.9, ry: r() * 6.3 }; }, 72));
  const hang = new THREE.InstancedMesh(prism, crysMat, islands.length * 5); let hi = 0;
  islands.forEach(([x, y, z, s]) => { for (let k = 0; k < 5; k++) { const a = k * 1.256; e.set(Math.PI + Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); q.setFromEuler(e);
    const L = s * (0.5 + r2() * 0.5); sc.set(L * 0.8, L, L * 0.8); tr.set(x + Math.cos(a) * s * 0.25, y - s * 0.6, z + Math.sin(a) * s * 0.25); m4.compose(tr, q, sc); hang.setMatrixAt(hi, m4);
    const p = palette[(k + 1) % 4]; col.setRGB(p[0], p[1], p[2]); hang.setColorAt(hi++, col); } });
  scene.add(hang);

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`
    uniform vec3 uA, uB;
    vec3 skyColor(vec3 d){
      float e = clamp(d.y, -0.2, 1.0);
      vec3 hor = vec3(0.42, 0.2, 0.32), mid = vec3(0.12, 0.08, 0.22), zen = vec3(0.02, 0.02, 0.06);
      vec3 c = mix(hor, mid, smoothstep(0.0, 0.25, e)); c = mix(c, zen, smoothstep(0.25, 0.9, e));
      float ma = max(dot(d, uA), 0.0), mb = max(dot(d, uB), 0.0);
      c += vec3(1.0, 0.45, 0.15) * pow(ma, 8.0) * 0.9 + vec3(1.0, 0.6, 0.3) * pow(ma, 80.0) * 1.2;
      c += vec3(40.0, 20.0, 8.0) * smoothstep(0.9986, 0.9990, ma);            // the large orange disc
      c += vec3(0.4, 0.6, 1.0) * pow(mb, 40.0) * 0.6 + vec3(60.0, 70.0, 90.0) * smoothstep(0.99993, 0.99996, mb);
      float aur = smoothstep(0.15, 0.6, e) * (1.0 - smoothstep(0.6, 0.95, e));
      float band = pow(vnoise(vec3(d.x*4.0 + d.z*2.0, d.y*1.5, 0.0)*2.0), 3.0);
      c += vec3(0.15, 0.6, 0.5) * aur * band * 0.35 * (0.5 + 0.5*sin(d.x*20.0 + vnoise(d*8.0)*6.0));   // faint aurora curtains
      return mix(c, hor, 1.0 - smoothstep(-0.02, 0.06, e));
    }`, { uA: { value: SUN_A }, uB: { value: SUN_B } }));
  bgScene.add(stars({ count: phone ? 1200 : 3000, radius: 1500, bright: 0.5 }));
  // a pale crescent moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshStandardMaterial({ color: 0xc8c0d8, roughness: 1 }));
  moon.position.set(260, 560, -900); bgScene.add(moon);
  const ml = new THREE.DirectionalLight(0xffb070, 2.5); ml.position.copy(SUN_A).multiplyScalar(100); bgScene.add(ml);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.55, radius: 0.55, threshold: 1.1 }, exposure: 1.1 };
}
export { height as ground };
