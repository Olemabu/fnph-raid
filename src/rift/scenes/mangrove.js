// Mangrove swamp in the late afternoon. Reference: red mangrove stands (arching stilt roots from the trunk into the
// water, dense glossy crowns), black mangrove mudflats bristling with pencil-like breathing roots, a band of oysters and
// barnacles on every root at the tide line, still tea-coloured water that mirrors the forest, floating leaves, humid haze.
// The player stands on an original weathered boardwalk; an original half-sunk wooden skiff lies in the mud.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { fbm, ridged, smooth, mixc, hex, rand, makeWarpedTerrain, addDetail, skyDome, glowSprite, motes, mergeGroup, GLSL_NOISE } from './lib.js';
import { leafClusterTex, clumpGeometry, leafMaterial, instances } from './veg.js';

export const meta = { name: 'Mangrove Swamp', id: 'mangrove', chapter: 'Forests' };
const SUN = new THREE.Vector3(0.42, 0.2, -0.88).normalize();
const FOG = new THREE.Color().setRGB(0.62, 0.6, 0.48);
const WL = 0;                                                        // water level
const walkX = z => (z > -26 ? 0 : (z + 26) * -0.55);                // boardwalk runs ahead, then bends right... (x grows negative = left)

function height(x, z) {
  let h = -0.55 + (fbm(x / 40, z / 40, 0, 5) - 0.5) * 1.6 + (fbm(x / 8, z / 8, 1, 3) - 0.5) * 0.25;
  h += 0.9 * smooth(0.55, 0.75, fbm(x / 28 + 3, z / 28, 2, 4));                       // mudflats that break the surface
  h -= 0.8 * smooth(0.6, 0.72, fbm(x / 60, z / 60 + 5, 4, 3));                        // deeper channels
  h += 0.75 * smooth(9, 3, Math.hypot(x - 5.2, z + 7));                                  // the bank where the skiff lies
  return h;
}
function color(x, z, h) {
  let c = mixc(hex(0x2e2618), hex(0x4a3c26), fbm(x / 6, z / 6, 3, 3));
  c = mixc(c, hex(0x5a5038), smooth(0.05, 0.4, h) * 0.6);                              // drier crust above the water
  return c;
}
const MUD = /* glsl */`
float crabHoles(vec3 wp){ vec2 p = wp.xz * 1.6; vec2 c = floor(p); vec2 o = vec2(hash13(vec3(c, 1.0)), hash13(vec3(c, 2.0))); float d = length(fract(p) - o);
  return (1.0 - smoothstep(0.035, 0.06, d)) * step(0.55, hash13(vec3(c, 3.0))); }
float detailH(vec3 wp){ return (fbm4(wp*1.4)-0.5)*0.06 + (vnoise(wp*7.0)-0.5)*0.015 - crabHoles(wp)*0.05; }
vec3 detailC(vec3 wp, vec3 base){
  float wet = 1.0 - smoothstep(0.0, 0.25, wp.y);
  vec3 c = base * (0.75 + 0.5*fbm4(wp*0.9)) * mix(1.0, 0.55, wet);
  c = mix(c, vec3(0.05, 0.04, 0.03), crabHoles(wp));
  c = mix(c, vec3(0.22, 0.3, 0.12), smoothstep(0.62, 0.78, fbm4(wp*0.4)) * wet * 0.6);       // green algal film
  float leaf = step(0.985, hash13(floor(vec3(wp.xz*6.0, 4.0)))); c = mix(c, vec3(0.45, 0.3, 0.08), leaf*0.8);
  return c; }`;

// a red mangrove: a short trunk that splits into a crown, with stilt roots arching from the trunk down into the water
function mangroveGeometry({ seed = 1, roots = 14, segs = 10, radial = 5 } = {}) {
  const r = rand(seed), parts = [];
  const tube = (pts, rad) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, rad, radial, false);
  parts.push(tube([new THREE.Vector3(0, 0.18, 0), new THREE.Vector3(0.01, 0.4, 0.005), new THREE.Vector3(-0.01, 0.62, 0)], 0.03));
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * 6.283 + r() * 0.4, y0 = 0.2 + r() * 0.22, R0 = 0.14 + r() * 0.2, dx = Math.cos(a), dz = Math.sin(a);
    const kink = 0.4 + r() * 0.3;
    parts.push(tube([new THREE.Vector3(dx * 0.02, y0, dz * 0.02), new THREE.Vector3(dx * R0 * kink, y0 + 0.03 + r() * 0.04, dz * R0 * kink), new THREE.Vector3(dx * R0 * 0.9, y0 * 0.45, dz * R0 * 0.9), new THREE.Vector3(dx * R0, -0.06, dz * R0)], 0.011 + r() * 0.004));
  }
  for (let i = 0; i < 6; i++) { const a = r() * 6.283, L = 0.1 + r() * 0.12;                // limbs up into the crown
    parts.push(tube([new THREE.Vector3(0, 0.58, 0), new THREE.Vector3(Math.cos(a) * L * 0.5, 0.7, Math.sin(a) * L * 0.5), new THREE.Vector3(Math.cos(a) * L, 0.8 + r() * 0.08, Math.sin(a) * L)], 0.012)); }
  for (let i = 0; i < 3; i++) { const a = r() * 6.283, L = 0.12 + r() * 0.1, y = 0.7 + r() * 0.1;   // aerial roots dropping from the limbs
    parts.push(tube([new THREE.Vector3(Math.cos(a) * L, y, Math.sin(a) * L), new THREE.Vector3(Math.cos(a) * (L + 0.02), y * 0.5, Math.sin(a) * (L + 0.02)), new THREE.Vector3(Math.cos(a) * (L + 0.03), -0.05, Math.sin(a) * (L + 0.03))], 0.0035)); }
  return mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; }));
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0085);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  const deck = WL + 1.0, eye = deck + 1.7; camera.position.set(0, eye, 3); camera.lookAt(-3, eye - 1.6, -30);

  const ter = makeWarpedTerrain({ size: 1200, seg: phone ? 200 : 340, a: 0.06, height, color, rough: 0.6 });
  addDetail(ter.material, MUD, { bump: 1.0, fade: [6, 40], eps: 0.02 });
  ter.layers.enable(1); scene.add(ter);
  scene.add(new THREE.HemisphereLight(0xc8d0b0, 0x4a3c20, 1.2));
  const sun = new THREE.DirectionalLight(0xffd08a, 3.2); sun.position.copy(SUN).multiplyScalar(150); sun.target.position.set(-3, 0, -25); sun.layers.enable(1); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -55; c.right = 55; c.top = 55; c.bottom = -55; c.far = 400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; }

  // trees: mangroves with stilt roots near and mid; beyond, a wall of crowns over dark root shade
  const R = rand(71), trees = [];
  const clear = (x, z) => Math.abs(x - walkX(z)) > 3.2 && Math.hypot(x - 5.2, z + 7) > 5;
  for (let i = 0; i < (phone ? 260 : 600) && trees.length < (phone ? 100 : 150); i++) {
    const t = R() * 6.283, d = 6 + Math.pow(R(), 0.85) * 130; const x = Math.cos(t) * d, z = Math.sin(t) * d; if (!clear(x, z)) continue;
    if (fbm(x / 50, z / 50, 9, 3) < 0.45 && d > 25) continue;                                      // open lagoons between stands
    if (z < 0 && d < 60 && Math.abs(Math.atan2(x, -z) + 0.1) < 0.12) continue;                       // keep the view down the channel
    const H = 6 + R() * 6; trees.push({ x, y: WL - 0.1, z, s: H, sx: H * (0.85 + R() * 0.3), sz: H * (0.85 + R() * 0.3), ry: R() * 6.3, rz: (R() - 0.5) * 0.08 });
  }
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.85 });
  addDetail(bark, /* glsl */`
    float detailH(vec3 wp){ return (vnoise(wp*vec3(8.0, 3.0, 8.0))-0.5)*0.02 + step(0.6, hash13(floor(wp*vec3(30.0, 30.0, 30.0)))) * (1.0 - smoothstep(0.0, 0.5, abs(wp.y - 0.25)))*0.01; }
    vec3 detailC(vec3 wp, vec3 base){
      vec3 c = base * (0.65 + 0.5*fbm4(wp*vec3(4.0, 1.5, 4.0)));
      c = mix(c, vec3(0.55, 0.5, 0.48), smoothstep(0.7, 0.85, vnoise(wp*5.0))*0.5);                             // grey lichen patches
      float tide = (1.0 - smoothstep(0.08, 0.28, abs(wp.y - 0.22))) * smoothstep(0.35, 0.6, vnoise(wp*vec3(6.0, 2.0, 6.0)) + 0.15);                                                // oyster and barnacle band
      float shells = 0.6 + 0.6*vnoise(wp*40.0); c = mix(c, vec3(0.5, 0.48, 0.42)*shells, tide*0.55);
      c = mix(c, vec3(0.12, 0.1, 0.06), 1.0 - smoothstep(-0.05, 0.12, wp.y));                                     // wet and dark below the water
      return c; }`, { bump: 1.2, fade: [5, 35], eps: 0.01, full3d: true });
  const mg = mangroveGeometry({ seed: 3, roots: phone ? 10 : 15, segs: phone ? 6 : 8, radial: phone ? 4 : 5 });
  const treeMesh = instances(mg, bark, trees); treeMesh.layers.enable(1); scene.add(treeMesh);
  const leafTex = leafClusterTex({ seed: 31, hue: 88, n: 46, kind: 'broad' });
  const leafMat = leafMaterial(leafTex, { tint: 0xd8e8b0, translucency: 0.2 }); leafMat.roughness = 0.45;
  const clump = clumpGeometry({ n: phone ? 20 : 30, seed: 32, flat: 0.55, card: 1.1 });
  const crowns = [];
  for (const t of trees) for (let k = 0; k < 7; k++) { const a = R() * 6.283, rr = Math.sqrt(R()) * 0.22 * t.s;
    crowns.push({ x: t.x + Math.cos(a) * rr, y: t.y + t.s * (0.78 + R() * 0.14) - rr * 0.3, z: t.z + Math.sin(a) * rr, s: t.s * (0.17 + R() * 0.08), sy: t.s * 0.12, ry: R() * 6.3 }); }
  const crownMesh = instances(clump, leafMat, crowns); crownMesh.layers.enable(1); scene.add(crownMesh);
  // the distant wall: domes of foliage with dark root shade beneath, cheap, never shadowed
  const wall = [];
  for (let i = 0; i < (phone ? 600 : 1000); i++) { const t = R() * 6.283, d = 120 + Math.pow(R(), 1.4) * 380; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    if (fbm(x / 70, z / 70, 9, 3) < 0.42) continue; const s = 7 + R() * 8; wall.push({ x, y: WL - 0.2, z, s, sy: s * (0.55 + R() * 0.25), ry: R() * 6.3 }); }
  const dome = new THREE.SphereGeometry(1, 10, 7, 0, 6.283, 0, Math.PI * 0.62); dome.translate(0, 0.62, 0);
  { const p = dome.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.5) { p.setY(i, Math.max(0, y - 0.4)); p.setX(i, p.getX(i) * 0.85); p.setZ(i, p.getZ(i) * 0.85); }
    const k = 1 + 0.18 * (fbm(p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2, 2) - 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } dome.computeVertexNormals(); }
  const domeMat = new THREE.MeshStandardMaterial({ color: 0x3a5228, roughness: 0.8 });
  addDetail(domeMat, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.55 + 0.8*fbm4(wp*0.6)); return mix(vec3(0.07, 0.06, 0.04), c, smoothstep(1.0, 3.0, wp.y)); }`, { bump: 0, fade: [1, 2] });
  const wallMesh = instances(dome, domeMat, wall, { shadow: false }); wallMesh.layers.enable(1); scene.add(wallMesh);

  // black-mangrove breathing roots on every exposed mudflat
  const pn = []; for (let i = 0; i < (phone ? 2500 : 7000); i++) { const t = R() * 6.283, d = 2 + Math.pow(R(), 1.2) * 60; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const h = height(x, z); if (h < WL - 0.25 || Math.abs(x - walkX(z)) < 1.1) continue; pn.push({ x, y: h - 0.05, z, s: 0.02 + R() * 0.015, sy: 0.12 + R() * 0.28, rz: (R() - 0.5) * 0.25, rx: (R() - 0.5) * 0.25 }); }
  const pencil = new THREE.ConeGeometry(1, 1, 5, 1); pencil.translate(0, 0.5, 0);
  scene.add(instances(pencil, bark, pn, { shadow: false }));

  // still water that mirrors the forest (planar reflection on PC, faked on phone), with floating leaves and the sun's glitter
  const W = 900, geo = new THREE.PlaneGeometry(W, W);
  const water = phone ? new THREE.Mesh(geo) : new Reflector(geo, { textureWidth: 1024, textureHeight: 576, clipBias: 0.003 });
  if (!phone) water.camera.layers.set(1);
  water.material = new THREE.ShaderMaterial({
    uniforms: { tRefl: { value: phone ? null : water.getRenderTarget().texture }, textureMatrix: { value: phone ? new THREE.Matrix4() : water.material.uniforms.textureMatrix.value },
      uFog: { value: FOG }, uDen: { value: 0.0085 }, uSun: { value: SUN }, uHas: { value: phone ? 0 : 1 } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vW; void main(){ vUv4 = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tRefl; uniform float uHas; uniform vec3 uFog; uniform float uDen; uniform vec3 uSun; varying vec4 vUv4; varying vec3 vW; ${GLSL_NOISE}
      vec3 sky(vec3 d){ float e = clamp(d.y, 0.0, 1.0); return mix(vec3(0.85, 0.78, 0.6), vec3(0.5, 0.6, 0.72), smoothstep(0.0, 0.5, e)) + vec3(1.0, 0.7, 0.35)*pow(max(dot(d, uSun), 0.0), 12.0)*0.8; }
      void main(){ vec3 v = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float e = 0.08; vec3 q = vec3(vW.xz*0.7, 0.0); float h0 = fbm4(q), hx = fbm4(q + vec3(e, 0.0, 0.0)), hz = fbm4(q + vec3(0.0, e, 0.0));
        float rip = 0.012 * (1.0 - smoothstep(20.0, 120.0, dist));
        vec3 n = normalize(vec3(-(hx-h0)/e*rip*6.0, 1.0, -(hz-h0)/e*rip*6.0));
        vec3 rd = reflect(-v, n);
        vec3 refl = sky(rd);
        if (uHas < 0.5) refl = mix(refl * 0.7, vec3(0.1, 0.11, 0.06), (1.0 - smoothstep(0.02, 0.2, rd.y)) * (0.6 + 0.4*fbm4(vec3(vW.x*0.05, 1.0, 1.0))));   // no mirror on phone: the forest wall darkens the low reflection
        if (uHas > 0.5) { vec2 uv = vUv4.xy / vUv4.w + n.xz * 0.6 * rip * 3.0; vec4 r = texture2D(tRefl, uv); refl = mix(refl, r.rgb, r.a > 0.0 ? 1.0 : 0.0); }
        float fr = 0.25 + 0.75*pow(1.0 - max(dot(n, v), 0.0), 3.0); if (uHas < 0.5) fr *= 0.6;
        vec3 body = vec3(0.09, 0.065, 0.03) * (0.8 + 0.4*fbm4(vec3(vW.xz*0.05, 2.0)));
        vec3 c = mix(body, refl * vec3(0.88, 0.82, 0.68), fr);
        c += vec3(1.0, 0.82, 0.5) * pow(max(dot(rd, uSun), 0.0), 300.0) * 5.0;
        vec2 lp = vW.xz * 2.2; vec2 lc = floor(lp); float lh = hash13(vec3(lc, 6.0)); vec2 lo = vec2(hash13(vec3(lc, 7.0)), lh); vec2 ld = fract(lp) - lo;
        float la = lh * 6.283; ld = mat2(cos(la), -sin(la), sin(la), cos(la)) * ld;
        float leaf = (1.0 - smoothstep(0.05, 0.07, length(ld*vec2(1.0, 2.4)))) * step(0.93, hash13(vec3(lc, 8.0))) * (1.0 - smoothstep(10.0, 40.0, dist));
        c = mix(c, mix(vec3(0.5, 0.38, 0.1), vec3(0.3, 0.35, 0.1), hash13(vec3(lc, 9.0))), leaf);
        float scum = smoothstep(0.66, 0.8, fbm4(vec3(vW.xz*0.12, 3.0))) * (1.0 - smoothstep(30.0, 90.0, dist));
        c = mix(c, vec3(0.2, 0.24, 0.1), scum * 0.55);
        c = mix(c, uFog, 1.0 - exp(-pow(uDen*dist, 2.0)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  water.rotation.x = -Math.PI / 2; water.position.y = WL; scene.add(water);

  scene.add(boardwalk(phone));
  scene.add(skiff());
  scene.add(motes({ count: phone ? 250 : 600, box: [40, 8, 40], center: [-3, 2.5, -15], color: 0xfff0b0, size: phone ? 1.5 : 1.8, opacity: 0.45, seed: 12 }));   // gnats in the sun

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`uniform vec3 uSun; vec3 skyColor(vec3 d){ float e = clamp(d.y, -0.2, 1.0); float s = max(dot(d, uSun), 0.0);
    vec3 c = mix(vec3(0.9, 0.82, 0.62), vec3(0.45, 0.58, 0.74), smoothstep(0.0, 0.55, e));
    c += vec3(1.0, 0.7, 0.35) * pow(s, 10.0) * 0.6 + vec3(1.0, 0.85, 0.6) * pow(s, 80.0) * 1.2;
    float cl = smoothstep(0.5, 0.78, fbm4(vec3(d.xz / max(d.y, 0.05) * 0.5, 4.0))) * smoothstep(0.03, 0.25, e);   // tall humid cumulus
    c = mix(c, mix(vec3(0.96, 0.93, 0.86), vec3(1.0, 0.82, 0.6), pow(s, 2.0)), cl * 0.75);
    return c; }`, { uSun: { value: SUN } }));
  const sg = glowSprite(0xfff2d0, 80, 0.4); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.4, radius: 0.5, threshold: 1.1 }, exposure: 1.05 };
}

// an original boardwalk: grey, sun-split planks on stringers, square posts driven into the mud, a top rail and a rope
function boardwalk(phone) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 0.9 });
  addDetail(wood, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*vec3(30.0, 2.0, 1.5))-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.6+0.55*fbm4(wp*vec3(9.0, 3.0, 0.6))); c *= 0.75 + 0.25*smoothstep(0.1, 0.3, vnoise(wp*vec3(40.0, 4.0, 2.0)));
      c = mix(c, vec3(0.2, 0.24, 0.12), (1.0 - smoothstep(0.0, 0.6, wp.y))*0.7);              // slime and weed at the waterline
      return c; }`, { bump: 1.2, fade: [4, 30], eps: 0.01, full3d: true });
  const list = [], posts = [], R = rand(81), deck = WL + 1.0, w = 1.7;
  for (let z = 6; z > -62; z -= 0.18) {
    const x = walkX(z), dx = walkX(z - 0.5) - x, a = Math.atan2(-dx, 0.5);
    if (R() < 0.03 && z < -4) continue;                                             // a few missing planks
    const sag = 0.02 * Math.sin(z * 0.8) + (R() - 0.5) * 0.012;
    list.push({ x, y: deck + sag, z, sx: w + (R() - 0.5) * 0.06, sy: 0.04, sz: 0.15, ry: a + (R() - 0.5) * 0.04, rz: (R() - 0.5) * 0.02 });
  }
  for (let z = 5; z > -62; z -= 2.0) { const x = walkX(z), a = Math.atan2(-(walkX(z - 0.5) - x), 0.5);
    for (const s of [-1, 1]) { const px = x + Math.cos(a) * s * (w / 2 + 0.05), pz = z - Math.sin(a) * s * (w / 2 + 0.05); const bottom = Math.min(height(px, pz), WL - 0.4) - 0.5;
      posts.push({ x: px, y: (bottom + deck + 1.05) / 2, z: pz, sx: 0.11, sy: deck + 1.05 - bottom, sz: 0.11, ry: a + (R() - 0.5) * 0.1, rz: (R() - 0.5) * 0.04 });
      list.push({ x: px - Math.sin(a) * 0, y: deck + 1.0, z: pz - 1.0, sx: 0.07, sy: 0.09, sz: 2.05, ry: a, rz: (R() - 0.5) * 0.03 });                       // top rail
      list.push({ x: px, y: deck - 0.1, z: pz - 1.0, sx: 0.06, sy: 0.14, sz: 2.05, ry: a }); } }                                                              // stringer
  const g = new THREE.Group();
  g.add(instances(new THREE.BoxGeometry(1, 1, 1), wood, list));
  g.add(instances(new THREE.BoxGeometry(1, 1, 1), wood, posts));
  g.traverse(o => o.layers && o.layers.enable(1));
  return g;
}

// an original small plank skiff, half full of water and mud, its paint peeling, an oar trailing
function skiff() {
  const L = 4.6, B = 1.4, D = 0.6, nu = 24, nv = 10, pos = [], idx = [];
  for (let i = 0; i <= nu; i++) { const u = i / nu, taper = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.6), bow = u > 0.85 ? (u - 0.85) * 2.2 : 0;
    for (let j = 0; j <= nv; j++) { const v = j / nv * Math.PI; const x = Math.cos(v) * B / 2 * taper, y = -Math.sin(v) * D * (0.6 + 0.4 * taper) + bow * 0.4 + 0.08 * Math.sin(u * Math.PI); pos.push(x, y + D, (u - 0.5) * L); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setIndex(idx); hull.computeVertexNormals();
  const paint = new THREE.MeshStandardMaterial({ color: 0x3a6a7a, roughness: 0.85, side: THREE.DoubleSide });
  addDetail(paint, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*vec3(2.0, 22.0, 2.0))-0.5)*0.01; }
    vec3 detailC(vec3 wp, vec3 base){ float peel = smoothstep(0.5, 0.62, fbm4(wp*3.0)); vec3 wood = vec3(0.32, 0.26, 0.18)*(0.6+0.6*vnoise(wp*vec3(2.0, 30.0, 2.0)));
      vec3 c = mix(base*(0.7+0.4*fbm4(wp*6.0)), wood, peel); c *= 0.8 + 0.2*smoothstep(0.03, 0.08, abs(fract(wp.y*9.0) - 0.5));   // plank seams
      return mix(c, vec3(0.16, 0.14, 0.08), 1.0 - smoothstep(0.05, 0.3, wp.y)); }`, { bump: 1.0, fade: [4, 30], eps: 0.01, full3d: true });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(hull, paint));
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a5a44, roughness: 0.9 });
  for (const z of [-0.8, 0.7]) { const t = new THREE.Mesh(new THREE.BoxGeometry(B * 0.9, 0.05, 0.28), wood); t.position.set(0, D * 0.85, z); g.add(t); }
  for (const sd of [-1, 1]) { const pts = []; for (let i = 0; i <= nu; i++) { const u = i / nu, taper = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.6), bow = u > 0.85 ? (u - 0.85) * 2.2 : 0;
    pts.push(new THREE.Vector3(sd * B / 2 * taper, D + bow * 0.4 + 0.08 * Math.sin(u * Math.PI) + 0.02, (u - 0.5) * L)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 4, false), wood)); }
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), wood); oar.rotation.set(0.1, 0, 1.35); oar.position.set(1.2, D * 0.7, 0.2); g.add(oar);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.15), wood); blade.position.set(2.35, D * 0.38, 0.25); blade.rotation.z = -0.22; g.add(blade);
  const bilge = new THREE.Mesh(new THREE.PlaneGeometry(B * 0.85, L * 0.75), new THREE.MeshStandardMaterial({ color: 0x1a1608, roughness: 0.2 })); bilge.rotation.x = -Math.PI / 2; bilge.position.y = D * 0.35; g.add(bilge);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const m = mergeGroup(g); m.position.set(4.3, WL - 0.32, -7); m.rotation.set(0.06, 1.25, 0.16); m.traverse(o => o.layers && o.layers.enable(1));
  return m;
}
export { height as ground };
