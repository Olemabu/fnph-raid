// Snowy pine forest at golden hour. Reference: boreal spruce-fir forest in deep winter (narrow spire crowns with
// drooping branches loaded with snow, snow-buried lower whorls, a frozen lake with pressure cracks and wind-swept
// drifts, low sun throwing long blue shadows, snow glinting, wind ripples, animal tracks). Prop: an original log cabin
// with a snow-loaded roof, a lit window, firewood under the eaves and chimney smoke.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fbm, ridged, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, glowSprite, motes, mergeGroup, GLSL_NOISE } from './lib.js';
import { firBranchTex, coniferGeometry, trunkGeometry, barkMaterial, instances, canvasTex } from './veg.js';

export const meta = { name: 'Snow Pine Forest', id: 'snowforest', chapter: 'Forests' };
const SUN = new THREE.Vector3(-0.55, 0.12, -0.83).normalize();
const FOG = new THREE.Color().setRGB(0.6, 0.62, 0.7);
const ICE = -2.0, LX = -10, LZ = -95;
const lakeD = (x, z) => Math.hypot((x - LX) / 80, (z - LZ) / 55) + (fbm(x / 40, z / 40, 3, 3) - 0.5) * 0.25;
const CAB = { x: -19, z: -22, ry: 0.71 };
const trailX = z => -1.5 + 5 * Math.sin(z / 11) - z * 0.12;              // a fox trail wandering from the foreground to the lake

function height(x, z) {
  const d = Math.hypot(x, z), ld = lakeD(x, z);
  let h = (fbm(x / 90, z / 90, 0, 5) - 0.5) * 10 + (fbm(x / 20, z / 20, 1, 3) - 0.5) * 1.4;
  h += 7 * smooth(1.0, 2.0, ld);                                               // land rises away from the lake
  h += (ICE - 1.2 - h) * smooth(1.08, 0.94, ld);                                // lake bowl
  const m = smooth(320, 720, d); if (m > 0) h += m * (ridged(x / 520, z / 520, 7, 5) * 300 + (fbm(x / 160, z / 160, 8, 4) - 0.5) * 70);   // mountains
  h += (fbm(x / 6, z / 6, 9, 3) - 0.5) * 0.35 * smooth(0.95, 1.1, ld);           // drifts
  const cd = Math.hypot(x - CAB.x, z - CAB.z); h += (height0(CAB.x, CAB.z) - h) * smooth(7, 4, cd);   // level cabin site
  return h;
}
function height0(x, z) { const ld = lakeD(x, z); let h = (fbm(x / 90, z / 90, 0, 5) - 0.5) * 10; h += 7 * smooth(1.0, 2.0, ld); return h; }
function color(x, z, h, slope) {
  let c = mixc(hex(0xe8ecf4), hex(0xd4dcec), fbm(x / 30, z / 30, 2, 3));
  const rock = smooth(0.45, 0.65, slope) * smooth(200, 400, Math.hypot(x, z));
  c = mixc(c, mixc(hex(0x3a3a44), hex(0x5a5862), fbm(x / 50, z / 50, 5, 3)), rock * 0.85);
  return c;
}
const SNOW = /* glsl */`
float prints(vec3 wp){ // paired fox prints along a wandering line
  float z = wp.z; if (z > 1.0 || z < -40.0) return 0.0; float best = 0.0;
  float c = floor(z / 0.34);
  for (int k = -1; k <= 1; k++){ float zc = (c + float(k)) * 0.34 + 0.17; float side = mod(c + float(k), 2.0) * 2.0 - 1.0;
    float xc = -1.5 + 5.0*sin(zc/11.0) - zc*0.12 + side*0.07;
    vec2 d = vec2(wp.x - xc, z - zc); best = max(best, (1.0 - smoothstep(0.03, 0.07, length(d * vec2(1.0, 0.75)))) * step(0.12, hash13(vec3(zc, 5.0, 1.0)))); }
  return best; }
float ripples(vec3 wp){ vec2 p = wp.xz + vec2(fbm4(wp*0.15)*4.0, 0.0); return sin(p.y*5.5 + p.x*1.2 + fbm4(wp*0.6)*5.0) * (0.5 + 0.5*fbm4(wp*0.25)); }
float detailH(vec3 wp){ return ripples(wp)*0.012 + (fbm4(wp*1.2)-0.5)*0.05 - prints(wp)*0.035 + (vnoise(wp*14.0)-0.5)*0.004; }
vec3 detailC(vec3 wp, vec3 base){
  float rock = 1.0 - smoothstep(0.7, 0.85, base.b);
  vec3 c = base * (0.96 + 0.06*fbm4(wp*0.5));
  c = mix(c, c*vec3(0.85, 0.89, 1.0), prints(wp)*0.45);
  return c; }
vec3 detailE(vec3 wp){ // glints: tiny facets catching the low sun, only near the camera
  vec3 cell = floor(wp * 38.0); float h = hash13(cell); float dCam = length(wp - cameraPosition);
  float tw = step(0.996, h) * (1.0 - smoothstep(4.0, 22.0, dCam)) * (0.4 + 0.6*hash13(cell + 3.1));
  return vec3(1.0, 0.92, 0.8) * tw * 2.4; }`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0022);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-6, eye - 5, -80);

  const ter = makeWarpedTerrain({ size: 2400, seg: phone ? 220 : 400, a: 0.05, height, color, rough: 0.85 });
  addDetail(ter.material, SNOW, { bump: 1.0, fade: [6, 45], eps: 0.015 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x9ab0dc, 0xe4e8f2, phone ? 1.25 : 1.05));
  const sun = new THREE.DirectionalLight(0xffb878, phone ? 3.0 : 3.6); sun.position.copy(SUN).multiplyScalar(150); sun.target.position.set(-6, 0, -30); scene.add(sun, sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.far = 400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08; }

  // conifers: near and mid trees are real whorled crowns, distant ones cheap snowy spires
  const R = rand(61), near = [], far = [];
  const freeAt = (x, z) => lakeD(x, z) > 1.04 && Math.hypot(x - CAB.x, z - CAB.z) > 8 && Math.abs(x - trailX(z)) > 1.2;
  const N = phone ? 320 : 600;
  for (let i = 0; i < N * 3 && near.length < N; i++) {
    const t = R() * 6.283, d = 7 + Math.pow(R(), 0.9) * 330; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    if (!freeAt(x, z)) continue; if (d < 14 && R() < 0.6) continue;
    const va = Math.abs(Math.atan2(x, -z) + 0.075); if (z < 0 && d < 85 && va < 0.3 + 0.1 * fbm(d / 10, 0, 1, 2)) continue;   // open view to the lake
    const ld = lakeD(x, z); if (ld < 1.25 && R() < 0.5) continue;                            // thinner along the shore
    const hg = 9 + R() * 16 + (d > 100 ? 4 : 0); near.push({ x, y: height(x, z) - 0.4, z, s: hg, sx: hg * (0.85 + R() * 0.3), sz: hg * (0.85 + R() * 0.3), ry: R() * 6.3, rz: (R() - 0.5) * 0.03 });
  }
  for (let i = 0; i < (phone ? 1600 : 2400); i++) {
    const t = R() * 6.283, d = 300 + Math.pow(R(), 1.3) * 650; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const h = height(x, z); if (h > 210 + fbm(x / 100, z / 100, 2, 2) * 60 || lakeD(x, z) < 1.05) continue;                      // tree line
    const sl = (height(x + 4, z) - h) / 4; if (Math.abs(sl) > 0.9) continue;
    const hg = 12 + R() * 14; far.push({ x, y: h - 1, z, s: hg * 0.32, sy: hg, ry: R() * 6.3 });
  }
  const branchTex = firBranchTex({ seed: 21, hue: 138, light: 14 });
  const needleMat = new THREE.MeshStandardMaterial({ map: branchTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, color: 0xc8d8c4 });
  addDetail(needleMat, /* glsl */`
    float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){
      float lump = fbm4(wp*2.2) + vnoise(wp*9.0)*0.35;
      float snow = smoothstep(0.62, 0.8, lump) * smoothstep(0.2, 0.6, gN.y);
      return mix(base, vec3(0.9, 0.93, 0.98), snow); }`, { bump: 0, fade: [1, 2] });
  const conifer = coniferGeometry({ tiers: phone ? 14 : 22, per: phone ? 7 : 10, segs: 2, radius: 0.21, droop: 0.42, seed: 7 });
  scene.add(instances(conifer, needleMat, near));
  const bark = barkMaterial({ color: 0x5a3a2a, moss: 0.15, lichen: 0.5, mossColor: [0.35, 0.38, 0.3] });
  const trunk = trunkGeometry({ seg: 7, rings: 6, buttress: 0, flare: 0.35, taper: 0.15, bend: 0.01, seed: 3 });
  scene.add(instances(trunk, bark, near.map(t => ({ x: t.x, y: t.y, z: t.z, sx: t.s * 0.011, sy: t.s * 0.95, sz: t.s * 0.014, ry: t.ry })), { shadow: false }));
  const spire = new THREE.ConeGeometry(1, 1, 7, 4, true); spire.translate(0, 0.5, 0);
  { const p = spire.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.25 * Math.sin(y * 30); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } spire.computeVertexNormals(); }
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x24362c, roughness: 0.9 });
  addDetail(spireMat, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ float s = smoothstep(0.55, 0.75, fbm4(wp*vec3(0.6, 1.6, 0.6))); return mix(base, vec3(0.78, 0.82, 0.9), s*0.7); }`, { bump: 0, fade: [1, 2] });
  scene.add(instances(spire, spireMat, far, { shadow: false }));
  // a dark inner crown inside every near tree, so the whorls read as dense foliage rather than separate fronds
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x18281e, roughness: 1 });
  addDetail(coreMat, /* glsl */`float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.6 + 0.7*vnoise(wp*vec3(6.0, 14.0, 6.0)));
      return mix(c, vec3(0.86, 0.9, 0.96), smoothstep(0.6, 0.8, fbm4(wp*2.0)) * 0.6); }`, { bump: 0, fade: [1, 2] });
  const core = new THREE.ConeGeometry(1, 1, 10, 6, true); core.translate(0, 0.5, 0);
  { const p = core.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.3 * (fbm(Math.cos(a) * 2, y * 6, Math.sin(a) * 2, 2) - 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } core.computeVertexNormals(); }
  scene.add(instances(core, coreMat, near.map(t => ({ x: t.x, y: t.y + t.s * 0.12, z: t.z, sx: t.sx * 0.075, sy: t.s * 0.8, sz: t.sz * 0.075, ry: t.ry })), { shadow: true }));

  // frozen lake: black clear ice, pressure cracks, wind-blown snow streaks, a sky reflection and the sun's glare
  const ice = new THREE.Mesh(new THREE.CircleGeometry(200, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uFog: { value: FOG }, uDen: { value: 0.0022 }, uSun: { value: SUN } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uFog; uniform float uDen; uniform vec3 uSun; ${GLSL_NOISE}
      float vor(vec2 p){ vec2 c = floor(p); float d1 = 9.0, d2 = 9.0;
        for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)); vec2 o = vec2(hash13(vec3(c+g,1.0)), hash13(vec3(c+g,2.0)));
          float d = length(g + o - fract(p)); if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        return d2 - d1; }
      void main(){ vec3 v = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        vec2 p = vW.xz;
        float crack = 1.0 - smoothstep(0.0, 0.05 + dist*0.0006, vor(p*0.09 + fbm4(vec3(p*0.05, 1.0))*0.8));
        float fine = (1.0 - smoothstep(0.0, 0.03 + dist*0.0006, vor(p*0.35 + 7.0))) * (1.0 - smoothstep(20.0, 80.0, dist));
        float streak = smoothstep(0.58, 0.82, fbm4(vec3(p.x*0.012, p.y*0.06, 3.0)) + (vnoise(vec3(p*0.3, 2.0))-0.5)*0.3);
        float fr = 0.04 + 0.96*pow(1.0 - max(v.y, 0.0), 5.0);
        vec3 deep = vec3(0.05, 0.08, 0.1) + vec3(0.04, 0.07, 0.08)*fbm4(vec3(p*0.03, 4.0));
        vec3 sky = mix(vec3(0.55, 0.62, 0.78), vec3(1.0, 0.72, 0.5), pow(max(dot(reflect(-v, vec3(0,1,0)), uSun), 0.0), 6.0));
        vec3 c = mix(deep, sky, fr * 0.7);
        c += vec3(1.0, 0.8, 0.55) * pow(max(dot(reflect(-v, vec3(0,1,0)), uSun), 0.0), 400.0) * 6.0 * (1.0 - streak);
        c = mix(c, vec3(0.7, 0.76, 0.86), crack * 0.6 + fine * 0.3);
        c = mix(c, mix(vec3(0.82, 0.85, 0.92), vec3(1.0, 0.86, 0.74), 0.3), streak * 0.9);
        c = mix(c, uFog, 1.0 - exp(-pow(uDen*dist, 2.0)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  ice.position.set(LX, ICE, LZ); ice.scale.set(1.0, 1, 0.75); scene.add(ice);

  // boulders and a fallen log, every top face capped with snow
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  addDetail(rockMat, /* glsl */`float detailH(vec3 wp){ return (fbm4(wp*3.0)-0.5)*0.05; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.7+0.5*fbm4(wp*2.0)); return mix(c, vec3(0.9, 0.92, 0.97), smoothstep(0.35, 0.6, gN.y + (fbm4(wp*1.4)-0.5)*0.5)); }`, { bump: 1.2, fade: [6, 40], eps: 0.02, full3d: true });
  const boulder = rockGeometry({ detail: phone ? 2 : 3, seed: 62, tint: hex(0x3c3c44), tint2: hex(0x5a5860), flat: 0.4 });
  scene.add(scatter(boulder, rockMat, phone ? 26 : 50, (i, r) => { const t = r() * 6.283, d = 5 + Math.pow(r(), 1.2) * 60; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    if (!freeAt(x, z)) return null; const s = 0.3 + Math.pow(r(), 2.5) * 1.6; return { x, y: height(x, z) - s * 0.35, z, sx: s * 1.3, sy: s * 0.8, sz: s, ry: r() * 6.3 }; }, 63));
  scene.add(logAndStumps(bark, phone));
  const cab = cabin(phone); scene.add(cab); cab.updateMatrixWorld(true); const cp = cab.localToWorld(cab.userData.chimney.clone());

  // chimney smoke drifting downwind
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
    vertexShader: `varying vec2 vU; varying float vFogDepth; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vFogDepth = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vU; uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; ${GLSL_NOISE}
      void main(){ float y = vU.y; float cx = 0.25 + 0.5*pow(y, 1.6) + (vnoise(vec3(y*6.0, 1.0, 0.0))-0.5)*0.08;
        float w = 0.03 + 0.22*y; float a = (1.0 - smoothstep(w*0.3, w, abs(vU.x - cx))) * (1.0 - smoothstep(0.6, 1.0, y)) * smoothstep(0.0, 0.05, y);
        a *= 0.55 + 0.45*fbm4(vec3(vU*vec2(8.0, 5.0), 2.0)); vec3 c = mix(vec3(0.7, 0.68, 0.72), vec3(0.95, 0.82, 0.72), smoothstep(0.3, 0.9, vU.x)*0.6);
        c = mix(c, fogColor, 1.0 - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth));
        gl_FragColor = vec4(c, a*0.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  smoke.material.fog = true; smoke.scale.set(16, 22, 1);
  { const dx = camera.position.x - cp.x, dz = camera.position.z - cp.z, l = Math.hypot(dx, dz); smoke.position.set(cp.x + dz / l * 4, cp.y + 11, cp.z - dx / l * 4); smoke.lookAt(camera.position.x, smoke.position.y, camera.position.z); } scene.add(smoke);

  scene.add(motes({ count: phone ? 900 : 2200, box: [70, 30, 70], center: [-4, eye + 6, -25], color: 0xffffff, size: phone ? 2 : 2.4, opacity: 0.75, seed: 9, additive: false }));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`uniform vec3 uSun; vec3 skyColor(vec3 d){ float e = clamp(d.y, -0.2, 1.0); float s = max(dot(d, uSun), 0.0);
    vec3 c = mix(vec3(0.95, 0.72, 0.56), vec3(0.36, 0.5, 0.78), smoothstep(-0.02, 0.45, e));
    c = mix(c, vec3(0.62, 0.62, 0.72), 1.0 - smoothstep(-0.05, 0.08, e));
    c += vec3(1.0, 0.6, 0.3) * pow(s, 8.0) * 0.7 + vec3(1.0, 0.8, 0.55) * pow(s, 64.0) * 1.2;
    float cl = smoothstep(0.55, 0.8, fbm4(vec3(d.xz / max(d.y, 0.06) * 0.8, 1.0))) * smoothstep(0.02, 0.2, e);   // thin high cloud, lit from below
    c = mix(c, mix(vec3(0.85, 0.7, 0.72), vec3(1.0, 0.75, 0.55), pow(s, 3.0)), cl * 0.6);
    return c; }`, { uSun: { value: SUN } }));
  const sg = glowSprite(0xfff0d8, 90, 0.4); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.45, radius: 0.5, threshold: 1.1 }, exposure: 1.0 };
}

function logAndStumps(bark0, phone) {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.92 });
  addDetail(bark, /* glsl */`
    float detailH(vec3 wp){ float f = abs(fbm4(vec3(wp.x*3.0, wp.y*3.0, wp.z*0.4)) - 0.5); return -(1.0 - smoothstep(0.0, 0.08, f))*0.04 + (vnoise(wp*6.0)-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.6+0.6*fbm4(wp*vec3(3.0, 3.0, 0.6)));
      float s = smoothstep(0.45, 0.7, gN.y + (fbm4(wp*2.5)-0.5)*0.6); return mix(c, vec3(0.9, 0.92, 0.97), s); }`, { bump: 1.4, fade: [6, 40], eps: 0.02, full3d: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef0f8, roughness: 0.8 });
  const lx = 3.5, lz = -7, ly = height(lx, lz);
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 9, 12, 1), bark); log.rotation.set(0, 0.4, Math.PI / 2); log.position.set(lx, ly + 0.2, lz); g.add(log);
  const rg = new THREE.CylinderGeometry(0.42, 1.0, 0.45, 14, 3); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.35 * Math.pow(Math.abs(Math.sin(a * 4.5)), 3) * (p.getY(i) < 0 ? 1 : 0.3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } rg.computeVertexNormals(); }
  const root = new THREE.Mesh(rg, bark); root.rotation.set(0, 0.4, Math.PI / 2); root.position.set(lx + Math.cos(0.4) * 4.6, ly + 0.25, lz - Math.sin(0.4) * 4.6); g.add(root);
  const R = rand(64);
  for (const [x, z] of [[-4, -9], [7, -14], [-9, -5], [12, -4]]) { const y = height(x, z), r = 0.25 + R() * 0.2, h = 0.4 + R() * 0.5;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, h, 10), bark); s.position.set(x, y + h / 2 - 0.1, z); g.add(s);
    const c = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 12, 6, 0, 6.283, 0, Math.PI / 2), snowMat); c.scale.y = 0.5; c.position.set(x, y + h - 0.12, z); g.add(c); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// an original log cabin: notched round logs, a steep roof under a thick cushion of snow, a stone chimney, a lit window
function cabin(phone) {
  const g = new THREE.Group(), W = 6.4, D = 4.8, H = 2.6, r = 0.17, y0 = height0(CAB.x, CAB.z) - 0.3;
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.9 });
  addDetail(wood, /* glsl */`float detailH(vec3 wp){ return (vnoise(wp*vec3(1.5, 18.0, 1.5))-0.5)*0.03; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.65+0.55*fbm4(wp*vec3(0.8, 6.0, 0.8))); c *= 0.85 + 0.15*vnoise(wp*vec3(0.5, 40.0, 0.5));
      return mix(c, vec3(0.9, 0.92, 0.97), smoothstep(0.75, 0.95, gN.y) * 0.85); }`, { bump: 1.4, fade: [6, 40], eps: 0.02, full3d: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf2f4fa, roughness: 0.75 });
  addDetail(snow, /* glsl */`float detailH(vec3 wp){ return (fbm4(wp*1.5)-0.5)*0.12; } vec3 detailC(vec3 wp, vec3 base){ return base*(0.94+0.06*fbm4(wp*2.0)); }`, { bump: 1.0, fade: [6, 40], eps: 0.03, full3d: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x77736e, roughness: 0.9 });
  addDetail(stone, /* glsl */`float cellE(vec3 wp){ vec2 p = vec2(wp.x + wp.z, wp.y) * vec2(3.0, 4.0); p.x += floor(p.y)*0.5; vec2 f = abs(fract(p) - 0.5); return smoothstep(0.42, 0.48, max(f.x, f.y)); }
    float detailH(vec3 wp){ return -cellE(wp)*0.03 + (fbm4(wp*5.0)-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.6+0.6*hash13(floor(vec3((wp.x+wp.z)*3.0 + floor(wp.y*4.0)*0.5, wp.y*4.0, 1.0)))); c *= 1.0 - cellE(wp)*0.6; return c; }`, { bump: 1.4, fade: [6, 40], eps: 0.01, full3d: true });
  const glass = new THREE.MeshStandardMaterial({ color: 0x201008, emissive: 0xff9a40, emissiveIntensity: 2.2, roughness: 0.3 });
  const logGeo = (len) => new THREE.CylinderGeometry(r, r * 1.05, len, 10, 1).rotateZ(Math.PI / 2);
  const rows = Math.round(H / (r * 1.8));
  for (let i = 0; i < rows; i++) { const y = r + i * r * 1.8, off = (i % 2) * r * 0.9;
    for (const s of [-1, 1]) { const a = new THREE.Mesh(logGeo(W + 0.9), wood); a.position.set(0, y + off, s * D / 2); g.add(a);
      const b = new THREE.Mesh(logGeo(D + 0.9), wood); b.rotation.y = Math.PI / 2; b.position.set(s * W / 2, y + r * 0.9 - off, 0); g.add(b); } }
  // gable ends and roof
  const icy = new THREE.MeshStandardMaterial({ color: 0xd8e8ff, roughness: 0.15, transparent: true, opacity: 0.85 }), RI = rand(66);
  const pitch = 0.72, half = D / 2 + 0.6, rise = Math.tan(pitch) * (D / 2);
  const gable = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise)]);
  for (const s of [-1, 1]) { const ge = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.25, bevelEnabled: false }), wood); ge.rotation.y = Math.PI / 2; ge.position.set(s * W / 2 - 0.12, H + 0.2, 0); g.add(ge); }
  const slopeL = Math.hypot(D / 2 + 0.6, rise + 0.45);
  for (const s of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.16, slopeL), wood); roof.rotation.x = s * pitch; roof.position.set(0, H + 0.2 + rise / 2 - 0.1, s * (D / 4 + 0.15)); g.add(roof);
    const cush = new THREE.Mesh(new RoundedBoxGeometry(W + 1.6, 0.55, slopeL + 0.15, 3, 0.25), snow); cush.rotation.x = s * pitch; cush.position.copy(roof.position);
    cush.position.y += Math.cos(pitch) * 0.34; cush.position.z += s * Math.sin(pitch) * 0.34; g.add(cush);
    for (let k = 0; k < 9; k++) { const ic = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.15 + RI() * 0.35, 5), icy);
      ic.rotation.x = Math.PI; ic.position.set(-W / 2 + 0.4 + k * (W - 0.8) / 8, H + 0.05 - 0.15, s * (half + 0.05)); g.add(ic); }
  }
  // chimney
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.9, H + rise + 1.6, 0.9), stone); ch.position.set(W / 2 + 0.55, (H + rise + 1.6) / 2, -0.6); g.add(ch);
  const chs = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.22, 1.05, 2, 0.08), snow); chs.position.set(W / 2 + 0.55, H + rise + 1.66, -0.6); g.add(chs);
  // front: door, a window with a lit lamp inside, a porch step, firewood under the eave
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.1), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8 })); door.position.set(-1.6, 0.95, D / 2 + 0.2); g.add(door);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), glass); win.position.set(1.0, 1.45, D / 2 + 0.22); g.add(win);
  for (const [w, h, x, y] of [[1.15, 0.08, 1.0, 1.88], [1.15, 0.1, 1.0, 1.02], [0.06, 0.8, 1.0, 1.45], [1.0, 0.05, 1.0, 1.45]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), wood); f.position.set(x, y, D / 2 + 0.25); g.add(f); }
  const sill = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.12, 0.3, 2, 0.05), snow); sill.position.set(1.0, 1.07, D / 2 + 0.33); g.add(sill);
  const R = rand(65);
  for (let i = 0; i < (phone ? 18 : 40); i++) { const row = i % 8, layer = Math.floor(i / 8); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 7).rotateX(Math.PI / 2), wood);
    l.position.set(-W / 2 - 0.6 + (R() - 0.5) * 0.04, 0.12 + layer * 0.2, -1.6 + row * 0.24 + (layer % 2) * 0.1); l.rotation.y = Math.PI / 2; g.add(l); }
  const pile = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.22, 2.1, 2, 0.1), snow); pile.position.set(-W / 2 - 0.6, 0.12 + 5 * 0.2, -0.75); g.add(pile);
  for (const s of [-1, 1]) { const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, 6.283, 0, Math.PI / 2), snow); drift.scale.set(W * 0.6, 0.55, 1.1); drift.position.set(0, 0, s * (D / 2 + 0.7)); g.add(drift); }
  const lamp = new THREE.PointLight(0xff9a40, 3, 9, 1.5); lamp.position.set(1.0, 1.4, D / 2 + 1.2); g.add(lamp);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const m = mergeGroup(g); m.position.set(CAB.x, y0, CAB.z); m.rotation.y = CAB.ry; m.userData.chimney = new THREE.Vector3(W / 2 + 0.55, H + rise + 1.75, -0.6);
  const glow = glowSprite(0xffa050, 2.2, 0); glow.position.set(1.0, 1.45, D / 2 + 0.4); m.add(glow);
  return m;
}
export { height as ground };
