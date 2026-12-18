// Tropical rainforest floor. Reference: lowland rainforest structure (emergent trees 40-60 m with plank buttress
// roots, a closed canopy at 25-35 m, a dim understorey of ferns, broad-leaved shrubs and saplings, woody lianas
// hanging in loops, a leaf-litter floor, moss on the shaded side of trunks and rocks, and light reaching the floor
// only as sunflecks and shafts through mist). Prop: an original overgrown stone stair and wall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, GLSL_NOISE } from './lib.js';
import { leafClusterTex, frondTex, trunkGeometry, barkMaterial, clumpGeometry, leafMaterial, fernGeometry, vinesGeometry, lightShafts, instances } from './veg.js';

export const meta = { name: 'Rainforest', id: 'rainforest', chapter: 'Forests' };
const SUN = new THREE.Vector3(0.35, 0.86, -0.36).normalize();
const FOG = new THREE.Color().setRGB(0.3, 0.38, 0.28);
const zc = x => -19 + 3.5 * Math.sin(x / 13) + 1.5 * Math.sin(x / 5.1);
function streamD(x, z) { return Math.abs(z - zc(x)); }
function viewD(x, z) { const t = Math.max(0, Math.min(1, (x * -4.5 + z * -26) / (4.5 * 4.5 + 26 * 26))); return Math.hypot(x + 4.5 * t, z + 26 * t); }   // sight line to the ruin
function pathD(x, z) { const ax = 0, az = -1, bx = -4, bz = -17.5, vx = bx - ax, vz = bz - az; const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  const px = ax + vx * t + 0.9 * Math.sin(t * 7), pz = az + vz * t; return Math.hypot(x - px, z - pz); }   // a worn game trail down to the ford
function base(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 60, z / 60, 0, 5) - 0.5) * 6 + (fbm(x / 12, z / 12, 2, 3) - 0.5) * 0.9;
  h += smooth(30, 120, d) * (fbm(x / 140, z / 140, 4, 4) - 0.4) * 12;          // hills beyond
  h += 2.0 * smooth(10, 2, d);                                                      // the player stands on a low rise above the stream
  return h;
}
const surf = x => base(x, zc(x)) - 0.9;                                            // water surface follows the valley floor
function height(x, z) {
  let h = base(x, z);
  const sd = streamD(x, z);
  h = h + (Math.min(h, surf(x) - 0.55 + 0.25 * sd) - h) * smooth(4.0, 0.8, sd);      // carved bed, sloping banks
  h += 0.35 * Math.pow(ridged(x / 3, z / 3, 5, 3), 3) * smooth(1.5, 4, sd);        // roots and hummocks
  return h;
}
function color(x, z, h, slope) {
  const n = fbm(x / 8, z / 8, 4, 4), m = fbm(x / 30, z / 30, 6, 3);
  let c = mixc(hex(0x3a2a18), hex(0x5a4220), n);                                   // soil and litter
  c = mixc(c, hex(0x1e2a0e), smooth(0.55, 0.75, m) * 0.7);                         // moss mats
  const sd = streamD(x, z);
  c = mixc(c, hex(0x1a140c), smooth(3.0, 1.4, sd));                                // wet bank
  c = mixc(c, hex(0x3a3a30), smooth(1.4, 0.6, sd) * 0.8);                           // gravel in the bed
  c = mixc(c, hex(0x6a5030), smooth(1.1, 0.4, pathD(x, z)) * 0.75);                 // bare packed earth on the trail
  return c;
}
const DETAIL = /* glsl */`
float leafSpot(vec3 wp){ // scattered fallen leaves: elongated cells
  vec2 p = wp.xz * 5.5; vec2 c = floor(p); float best = 0.0;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)); float h = hash13(vec3(c+g, 2.0));
    vec2 o = vec2(hash13(vec3(c+g,5.0)), h); float a = h * 6.283; vec2 d = g + o - fract(p); d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    float sz = 0.22 + 0.2*hash13(vec3(c+g, 9.0)); float tip = d.x > 0.0 ? 1.0 + 1.6*d.x/sz : 1.0; float e = length(d * vec2(1.0, 2.8*tip));
    best = max(best, (1.0 - smoothstep(sz*0.85, sz, e)) * step(0.25, hash13(vec3(c+g, 11.0)))); }
  return best; }
float detailH(vec3 wp){ return (fbm4(wp*1.5)-0.5)*0.06 + leafSpot(wp)*0.012 + (vnoise(wp*9.0)-0.5)*0.01; }
vec3 detailC(vec3 wp, vec3 base){
  float far = smoothstep(15.0, 60.0, length(wp - cameraPosition));
  float lf = leafSpot(wp) * (1.0 - far);
  float pick = hash13(floor(vec3(wp.xz*5.5, 7.0)));
  vec3 leafC = mix(vec3(0.2, 0.11, 0.05), vec3(0.34, 0.22, 0.08), pick); leafC = mix(leafC, vec3(0.28, 0.09, 0.04), step(0.85, pick)); leafC = mix(leafC, vec3(0.1, 0.07, 0.04), step(pick, 0.2));
  leafC *= 0.8 + 0.4*vnoise(wp*30.0);
  vec3 c = base * (0.8 + 0.4*fbm4(wp*0.8)) * (0.85 + 0.3*vnoise(wp*12.0));
  return mix(c, leafC, lf * 0.55);
}`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.018);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1500);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-4, eye - 0.6, -30);

  const ter = makeWarpedTerrain({ size: 900, seg: phone ? 200 : 360, a: 0.06, height, color, rough: 0.95 });
  addDetail(ter.material, DETAIL, { bump: 1.0, fade: [8, 40], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x9ab890, 0x4a3a24, phone ? 1.35 : 1.6));
  // phone has no shadow map, so the canopy shade is faked by a dimmer sun
  const sun = new THREE.DirectionalLight(0xfff2d0, phone ? 1.6 : 3.6); sun.position.copy(SUN).multiplyScalar(120); sun.target.position.set(-2, 0, -18); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.far = 300; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; }

  const R = rand(41);
  const free = (x, z) => streamD(x, z) > 3 && pathD(x, z) > 2.2 && Math.hypot(x, z) > 3 && !(Math.abs(x + 4.5) < 6 && z < -19 && z > -31);
  // trees: emergents with plank buttresses, then mid-storey trunks
  const trees = [];
  const pushTree = (x, z, r, hgt, kind) => trees.push({ x, z, r, hgt, kind });
  for (const [x, z, r] of [[-13, -6, 0.95], [10, -27, 1.2], [-20, -34, 1.1], [22, -9, 0.85], [-28, -14, 1.0], [3, -46, 1.3], [-12, -60, 1.15], [30, -40, 1.05]]) pushTree(x, z, r, 42 + R() * 14, 0);
  for (let i = 0; i < (phone ? 55 : 110); i++) { const t = R() * 6.283, d = 6 + Math.pow(R(), 1.1) * 110; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (!free(x, z) || viewD(x, z) < 3.5) continue; pushTree(x, z, 0.18 + R() * 0.4, 14 + R() * 14, 1); }
  const bark = barkMaterial({ color: 0x6a5a48, moss: 0.65, lichen: 0.35 });
  const bigTrunk = trunkGeometry({ seg: phone ? 14 : 22, rings: 26, buttress: 1.0, flare: 0.35, taper: 0.7, bend: 0.015, seed: 2 });
  const smallTrunk = trunkGeometry({ seg: 8, rings: 10, buttress: 0, flare: 0.25, taper: 0.55, bend: 0.05, seed: 7 });
  scene.add(instances(bigTrunk, bark, trees.filter(t => t.kind === 0).map(t => ({ x: t.x, y: height(t.x, t.z) - 0.3, z: t.z, sx: t.r, sy: t.hgt, sz: t.r, ry: R() * 6.3 }))));
  scene.add(instances(smallTrunk, bark, trees.filter(t => t.kind === 1).map(t => ({ x: t.x, y: height(t.x, t.z) - 0.2, z: t.z, sx: t.r, sy: t.hgt, sz: t.r, ry: R() * 6.3, rz: (R() - 0.5) * 0.08 }))));

  // canopy: leaf-card clumps round each crown, plus mid-storey clumps
  const canopyTex = leafClusterTex({ seed: 3, hue: 100, n: 40 }), midTex = leafClusterTex({ seed: 4, hue: 92, n: 30 });
  const clump = clumpGeometry({ n: phone ? 22 : 34, seed: 9, flat: 0.85, card: 1.0 });
  const crowns = [], mids = [];
  for (const t of trees) {   // emergent crowns are broad, layered umbrellas; mid trees get a narrow crown
    const top = height(t.x, t.z) + t.hgt, n = t.kind === 0 ? 12 : 4, spread = t.kind === 0 ? 10 : 3.2, cs = t.kind === 0 ? 5.5 : 2.8;
    for (let k = 0; k < n; k++) { const a = R() * 6.283, rr = Math.sqrt(R()) * spread; crowns.push({ x: t.x + Math.cos(a) * rr, y: top - (rr / spread) * 4 - R() * 3, z: t.z + Math.sin(a) * rr, s: cs * (0.7 + R() * 0.6), sy: cs * (0.7 + R() * 0.3), ry: R() * 6.3 }); }
  }
  // understorey saplings and treelets: thin stems, each with a leafy head
  const saps = [];
  for (let i = 0; i < (phone ? 50 : 120); i++) { const t = R() * 6.283, d = 8 + Math.pow(R(), 1.2) * 60; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (!free(x, z) || viewD(x, z) < 4.5) continue;
    const hg = 3 + R() * 7, gy = height(x, z), lean = (R() - 0.5) * 0.12; saps.push({ x, y: gy - 0.1, z, sx: 0.05 + R() * 0.06, sy: hg, rz: lean, ry: R() * 6.3 });
    const tx = x - Math.sin(lean) * hg, ty = gy + hg;
    for (let k = 0; k < 2; k++) mids.push({ x: tx + (R() - 0.5) * 1.2, y: ty - k * 1.4 - R() * 0.6, z: z + (R() - 0.5) * 1.2, s: 1.5 + R() * 1.3, sy: 0.55 + R() * 0.4, ry: R() * 6.3 }); }
  scene.add(instances(smallTrunk, bark, saps, { shadow: false }));
  scene.add(instances(clump, leafMaterial(canopyTex, { tint: 0xd8f0c0, translucency: 0.3 }), crowns));
  scene.add(instances(clump, leafMaterial(midTex, { tint: 0xc0e0a8, translucency: 0.4 }), mids));

  // understorey: ferns and broad-leaved shrubs
  const fern = fernGeometry({ k: 10, seed: 5, len: 1.0, arch: 0.6 });
  const fernMat = leafMaterial(frondTex({ seed: 6, hue: 98 }), { tint: 0xd0ecb0, translucency: 0.15 });
  const ferns = []; for (let i = 0; i < (phone ? 320 : 380); i++) { const t = R() * 6.283, d = 2.2 + Math.pow(R(), 1.3) * 40; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (streamD(x, z) < 2.2 || pathD(x, z) < 1.0 + 0.6 * R() || (d > 6 && viewD(x, z) < 2.2)) continue;
    ferns.push({ x, y: height(x, z) - 0.05, z, s: (0.5 + R() * 0.9) * (d < 7 ? 0.7 : 1), ry: R() * 6.3 }); }
  scene.add(instances(fern, fernMat, ferns));
  const shrub = fernGeometry({ k: 7, seed: 8, len: 1.3, arch: 0.3 });
  const shrubTex = leafClusterTex({ seed: 12, hue: 110, n: 8, kind: 'broad' });
  const shrubs = []; for (let i = 0; i < (phone ? 40 : 110); i++) { const t = R() * 6.283, d = 2.5 + Math.pow(R(), 1.4) * 35; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (!free(x, z) || (d > 5 && viewD(x, z) < 3)) continue;
    shrubs.push({ x, y: height(x, z) - 0.05, z, s: 1.0 + R() * 1.0, sx: 2.6 + R() * 1.5, sz: 2.6 + R() * 1.5, ry: R() * 6.3 }); }
  scene.add(instances(shrub, leafMaterial(shrubTex, { tint: 0xc8e8b0 }), shrubs));

  // lianas looping down from the canopy
  const vl = []; for (let i = 0; i < (phone ? 18 : 40); i++) { const t = trees[Math.floor(R() * Math.min(trees.length, 40))]; const top = height(t.x, t.z) + t.hgt * (0.6 + R() * 0.3);
    const a = R() * 6.283, L = 4 + R() * 10; const x1 = t.x + Math.cos(a) * L, z1 = t.z + Math.sin(a) * L; vl.push([t.x, top, t.z, x1, Math.max(height(x1, z1) + 0.3, top - 25 - R() * 10), z1, 2 + R() * 6]); }
  const vines = new THREE.Mesh(vinesGeometry(vl, { radius: 0.06 }), bark); vines.castShadow = true; scene.add(vines);

  // mossy boulders in and beside the stream
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  addDetail(rockMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*3.0)-0.5)*0.05; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.75+0.5*fbm4(wp*2.0)); return mix(c, vec3(0.1, 0.18, 0.04)*(0.7+0.6*vnoise(wp*14.0)), smoothstep(0.35, 0.75, gN.y + (fbm4(wp*1.5)-0.5))); }`, { bump: 1.3, fade: [6, 40], eps: 0.02, full3d: true });
  const boulder = rockGeometry({ detail: phone ? 2 : 3, seed: 43, tint: hex(0x3a3830), tint2: hex(0x52504a), flat: 0.35 });
  scene.add(scatter(boulder, rockMat, phone ? 30 : 60, (i, r) => { const x = (r() - 0.5) * 70, zc = -19 + 3.5 * Math.sin(x / 13) + 1.5 * Math.sin(x / 5.1), z = zc + (r() - 0.5) * 7;
    const s = 0.3 + Math.pow(r(), 2) * 1.4; return { x, y: height(x, z) - s * 0.3, z, sx: s * 1.3, sy: s * 0.8, sz: s, ry: r() * 6.3 }; }, 44));

  // stream water: dark, clear at the edges, reflecting the green canopy light
  const wg = new THREE.PlaneGeometry(200, 9, 200, 6).rotateX(-Math.PI / 2); { const wp = wg.attributes.position;
    for (let i = 0; i < wp.count; i++) { const x = wp.getX(i); wp.setY(i, surf(x)); wp.setZ(i, wp.getZ(i) + zc(x)); } wg.computeVertexNormals(); }
  const water = new THREE.Mesh(wg, new THREE.ShaderMaterial({
    uniforms: { uFog: { value: FOG }, uDen: { value: 0.018 } }, transparent: true,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uFog; uniform float uDen; ${GLSL_NOISE}
      void main(){ vec3 v = normalize(cameraPosition - vW); float d = length(cameraPosition - vW);
        float e = 0.05; float h0 = fbm4(vec3(vW.x*0.8 - 0.0, vW.z*2.5, 0.0)); float hx = fbm4(vec3((vW.x+e)*0.8, vW.z*2.5, 0.0)); float hz = fbm4(vec3(vW.x*0.8, (vW.z+e)*2.5, 0.0));
        vec3 n = normalize(vec3(-(hx-h0)/e*0.15, 1.0, -(hz-h0)/e*0.15));
        float fr = 0.03 + 0.97*pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 refl = mix(vec3(0.1, 0.15, 0.08), vec3(0.45, 0.52, 0.42), smoothstep(0.55, 0.95, vnoise(vec3(reflect(-v, n).xz*6.0, 1.0))));
        vec3 c = mix(vec3(0.04, 0.045, 0.025), refl, fr * 0.8);
        float zc = -19.0 + 3.5*sin(vW.x/13.0) + 1.5*sin(vW.x/5.1);         float foam = smoothstep(0.72, 0.85, vnoise(vec3(vW.x*3.0, vW.z*6.0, 2.0))) * 0.12;
        c += foam;
        c = mix(c, uFog, 1.0 - exp(-pow(uDen*d, 2.0)));
        gl_FragColor = vec4(c, 0.85 * smoothstep(0.0, 0.3, 1.0 - abs(vW.z - zc) / 4.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(water);

  scene.add(ruin(height, phone));

  // light shafts slanting down from gaps in the canopy, through the mist
  const sd = SUN.clone().negate(); const sl = [];
  for (let i = 0; i < 9; i++) { const x = -18 + R() * 34, z = -8 - R() * 40; sl.push([x + SUN.x * 30, 30, z + SUN.z * 30, 1.5 + R() * 3, 40, sd]); }
  scene.add(lightShafts(sl, 0xfff0c8, phone ? 0.08 : 0.11));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`vec3 skyColor(vec3 d){ float e = clamp(d.y, -0.2, 1.0); return mix(vec3(0.42, 0.5, 0.4), vec3(0.75, 0.85, 0.9), smoothstep(0.0, 0.8, e)); }`));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.35, radius: 0.6, threshold: 1.2 }, exposure: 1.15 };
}

// an overgrown stone stair climbing a bank, with a broken wall and a carved block, moss on every top face
function ruin(height, phone) {
  const stone = new THREE.MeshStandardMaterial({ color: 0xa09a88, roughness: 0.9 });
  addDetail(stone, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*4.0)-0.5)*0.04; }
    vec3 detailC(vec3 wp, vec3 base){
      vec3 c = base*(0.6+0.55*fbm4(wp*2.5));
      c *= 0.7 + 0.3*smoothstep(0.02, 0.06, abs(fract(wp.y*1.6) - 0.5));        // mortar lines
      c = mix(c, vec3(0.1, 0.2, 0.04)*(0.7+0.6*vnoise(wp*16.0)), smoothstep(0.45, 0.8, gN.y + (fbm4(wp*1.2)-0.5)*0.8));   // moss on tops
      c = mix(c, c*vec3(0.4, 0.42, 0.36), smoothstep(0.5, 0.75, fbm4(wp*vec3(0.5, 3.0, 0.5))) * 0.6);                 // rain streaks
      return c; }`, { bump: 1.4, fade: [6, 40], eps: 0.02, full3d: true });
  const list = [], R = rand(77);
  const bx = -4.5, bz = -22.2, by = height(bx, bz);
  const rise = 0.4, run = 0.62;
  for (let s = 0; s < 9; s++) for (let k = 0; k < 4; k++) { if (R() < 0.1 + s * 0.015) continue;   // stair: 9 steps of 4 slabs, some missing or slipped
    const slip = R() < 0.12 ? 0.25 : 0; list.push({ x: bx - 2.1 + k * 1.4 + (R() - 0.5) * 0.1, y: by - 0.15 + s * rise - slip, z: bz - s * run + slip * 0.6, sx: 1.34 + R() * 0.06, sy: rise, sz: run + 0.05, ry: (R() - 0.5) * 0.07, rz: (R() - 0.5) * 0.05 + slip * 0.4 }); }
  for (const side of [-1, 1]) for (let s = 0; s < 9; s++) { const top = by + s * rise; const rows = side < 0 ? Math.max(1, 3 - Math.floor(s / 4)) : (s > 5 ? 0 : 3);   // stepped side walls, the right one broken off
    for (let r = 0; r < rows; r++) list.push({ x: bx + side * 3.25, y: top - 0.1 + r * 0.46, z: bz - s * run, sx: 0.62, sy: 0.45, sz: run + 0.03, ry: (R() - 0.5) * 0.05 }); }
  const gz = bz - 9 * run - 0.4, gy = by + 9 * rise;                          // a gateway at the head of the stair
  list.push({ x: bx - 2.6, y: gy + 1.9, z: gz, sx: 0.95, sy: 3.8, sz: 0.95, ry: 0.05 });
  list.push({ x: bx + 2.5, y: gy + 1.6, z: gz, sx: 0.95, sy: 3.4, sz: 0.95, ry: -0.04, rz: -0.12 });                      // leaning pillar
  list.push({ x: bx - 0.6, y: gy + 0.4, z: gz + 0.9, sx: 4.2, sy: 0.8, sz: 0.9, ry: 0.35, rz: 0.18 });                    // the fallen lintel across the top step
  list.push({ x: bx - 4.8, y: by + 0.2, z: bz + 0.6, sx: 1.3, sy: 1.7, sz: 0.9, ry: 0.7, rz: 0.3 });                       // a toppled block by the water
  list.push({ x: bx + 4.4, y: by - 0.1, z: bz + 0.9, sx: 0.9, sy: 0.6, sz: 0.8, ry: 1.2, rx: 0.2 });
  return instances(new RoundedBoxGeometry(1, 1, 1, 2, 0.06), stone, list);
}
export { height as ground };
