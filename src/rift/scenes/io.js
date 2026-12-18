// Io: the volcanic moon of Jupiter. Reference: Galileo and Juno images of Io (sulphur-yellow and ochre plains,
// white sulphur-dioxide frost, rust-red deposits round young vents, black silicate lava flows and lava-floored
// calderas (paterae) with glowing cracks, steep isolated mountains, umbrella-shaped plumes rising hundreds of km),
// with Jupiter filling a large part of the sky. Props are original: a heat-scarred probe on its side.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, stars, glowSprite, motes, mergeGroup, GLSL_NOISE, TONE_OUT } from './lib.js';
import { giant } from './giants.js';

export const meta = { name: 'Io, volcanic moon', id: 'io', chapter: 'Moons' };
const SUN = new THREE.Vector3(-0.62, 0.38, -0.2).normalize();
const CAL = [-6, -62, 46];                       // caldera centre x, z and radius

function lavaMask(x, z) { // long black flows snaking from the caldera
  const u = fbm(x / 60 + 3, z / 60, 5, 4), v = fbm(x / 25, z / 25, 6, 3);
  const ch = Math.abs(u - 0.5) < 0.035 + 0.03 * v ? 1 : 0;
  const cd = Math.hypot(x - CAL[0], z - CAL[1]) / CAL[2];
  const flow = smooth(0.045 + 0.03 * v, 0.02, Math.abs(u - 0.5)) * smooth(400, 120, Math.hypot(x, z)) * smooth(10, 26, Math.hypot(x, z));
  return Math.max(flow, cd < 0.95 ? 1 : 0);
}
function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 200, z / 200, 0, 5) - 0.5) * 8;
  // the player stands at the edge of a lava-plain terrace that drops in a ragged 11 m scarp toward the caldera
  const ez = z + 3.0 * (fbm(x / 9, 3, 0, 4) - 0.5) + 2.0 * (fbm(x / 40, 5, 0, 3) - 0.5);
  h += 11 * smooth(-9, -4.5, ez) * smooth(140, 60, Math.abs(x));
  // caldera (patera): flat lava floor 8 m down, steep scalloped walls, a raised lip
  const cd = Math.hypot(x - CAL[0], z - CAL[1]) / (CAL[2] * (1 + 0.08 * (fbm(Math.atan2(z - CAL[1], x - CAL[0]) * 2, 1, 3, 3) - 0.5)));
  if (cd < 1.4) h += -8 * smooth(1.06, 0.94, cd) + 1.8 * Math.exp(-Math.pow((cd - 1.1) * 5, 2));
  if (cd < 0.95) h = -6.5 + (fbm(x / 8, z / 8, 5, 2) - 0.5) * 0.25;  // flat lake
  // lava flows: slightly raised lobes
  h += lavaMask(x, z) * 0.5 * (cd > 1 ? 1 : 0);
  // a few isolated, tilted-block mountains, as on Io (flat-ish tops, steep scarps), not a mountain range
  const m = smooth(0.57, 0.65, fbm(x / 600 + 2, z / 600 + 7, 3, 3));
  h += smooth(380, 650, d) * m * (110 + 50 * (x / 700) + 18 * ridged(x / 90, z / 90, 4, 4));
  h += (fbm(x / 6, z / 6, 2, 4) - 0.5) * 0.45 * (1 - smooth(50, 200, d));
  return h;
}
function color(x, z, h, slope) {
  const n = fbm(x / 45, z / 45, 4, 4), m = fbm(x / 140 + 7, z / 140, 2, 4);
  let c = mixc(hex(0xb89a2e), hex(0xc8a848), n);                       // sulphur yellow
  c = mixc(c, hex(0xa86a26), smooth(0.45, 0.65, m) * 0.7);             // ochre / orange
  c = mixc(c, hex(0xd2d0b6), smooth(0.6, 0.72, fbm(x / 30 + 2, z / 30, 9, 4)) * 0.75);   // SO2 frost
  const cd = Math.hypot(x - CAL[0], z - CAL[1]) / CAL[2];
  c = mixc(c, hex(0x8c2a12), smooth(2.6, 1.3, cd) * 0.65 * (0.6 + 0.4 * n));                // red ring round the vent
  c = mixc(c, hex(0x5a4a3a), smooth(0.3, 0.6, slope) * 0.5);
  c = mixc(c, hex(0x141210), lavaMask(x, z));                         // black silicate lava
  return c;
}
const DETAIL = /* glsl */`
float calD(vec3 wp){ return length(wp.xz - vec2(${CAL[0].toFixed(1)}, ${CAL[1].toFixed(1)})) / ${CAL[2].toFixed(1)}; }
float plates(vec3 wp){ // crust plates on the lava lake: thin bright seams between dark slabs
  vec2 p = wp.xz * 0.16; vec2 c = floor(p); float m1 = 9.0, m2 = 9.0;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)); vec2 o = vec2(hash13(vec3(c+g,1.0)), hash13(vec3(c+g,7.0)));
    float d = length(g + o - fract(p)); if (d < m1){ m2 = m1; m1 = d; } else if (d < m2) m2 = d; }
  return m2 - m1; }
float detailH(vec3 wp){ float lake = 1.0 - smoothstep(0.85, 0.95, calD(wp));
  return (fbm4(wp*0.9) - 0.5)*0.12 + (vnoise(wp*5.0)-0.5)*0.03 - (1.0 - smoothstep(0.0, 0.08, plates(wp)))*lake*0.25; }
vec3 detailC(vec3 wp, vec3 base){
  float far = smoothstep(30.0, 140.0, length(wp - cameraPosition));
  vec3 c = base * (0.82 + 0.3*mix(fbm4(wp*0.5), 0.5, far));
  float dark = 1.0 - smoothstep(0.03, 0.08, dot(base, vec3(0.33)));
  c = mix(c, base*(0.7 + 0.6*fbm4(wp*vec3(2.0, 2.0, 0.6))), dark*(1.0-far));          // ropy flow texture
  c = mix(c, vec3(0.9, 0.9, 0.82), smoothstep(0.8, 0.9, vnoise(wp*0.9)) * (1.0 - dark) * 0.35 * (1.0 - far));  // frost flecks, near only
  return c;
}
vec3 detailE(vec3 wp){
  float cd = calD(wp);
  float lake = 1.0 - smoothstep(0.86, 0.93, cd);
  float seam = (1.0 - smoothstep(0.0, 0.05, plates(wp))) * (0.5 + 0.5*vnoise(wp*0.3));
  float rim = (smoothstep(0.80, 0.87, cd) - smoothstep(0.88, 0.93, cd)) * (0.55 + 0.45*vnoise(wp*0.4));  // molten edge where the crust breaks on the wall
  float hot = smoothstep(0.65, 0.85, vnoise(wp*0.05));                                                   // a fresh overturn patch
  return vec3(2.6, 0.62, 0.09) * lake * (seam * 1.0 + rim * 1.5 + hot * 0.25);
}`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-8, eye - 5.5, -40);
  const ter = makeWarpedTerrain({ size: 2200, seg: phone ? 200 : 420, a: 0.04, height, color, rough: 0.9 });
  addDetail(ter.material, DETAIL, { bump: 1.0, fade: [15, 80], eps: 0.03 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x2a2418, 0x3a2410, 0.45));
  const jl = new THREE.DirectionalLight(0xffd6a0, 0.45); jl.position.set(30, 25, -40); scene.add(jl);   // Jupiter-light
  const sun = new THREE.DirectionalLight(0xfff4e6, 3.0); sun.position.copy(SUN).multiplyScalar(200).add(new THREE.Vector3(-10, 0, -30)); sun.target.position.set(-10, 0, -30); scene.add(sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -55; c.right = 55; c.top = 55; c.bottom = -55; c.far = 500; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; }
  scene.add(sun);
  const lavaGlow = new THREE.PointLight(0xff5a14, 700, 110, 1.7); lavaGlow.position.set(CAL[0], -2, CAL[1]); scene.add(lavaGlow);

  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  addDetail(rockMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*4.0)-0.5)*0.07 - 0.03*smoothstep(0.62,0.7,vnoise(wp*10.0)); }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.75+0.5*fbm4(wp*2.0)); c = mix(c, vec3(0.5, 0.42, 0.16), smoothstep(0.75, 0.98, gN.y)*smoothstep(0.4,0.7,fbm4(wp*1.5))*0.45); return c; }`, { bump: 1.4, fade: [8, 50], eps: 0.02, full3d: true });
  const basalt = rockGeometry({ detail: phone ? 2 : 3, seed: 81, facet: 0.3, tint: hex(0x1c1814), tint2: hex(0x3a2c20), flat: 0.3 });
  const peb = rockGeometry({ detail: 1, seed: 82, tint: hex(0x2a221a), tint2: hex(0x6a5426), flat: 0.2 });
  scene.add(scatter(basalt, rockMat, phone ? 60 : 140, (i, r) => {
    const t = r() * 6.283, d = 6 + Math.pow(r(), 1.5) * 200; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const s = (0.3 + Math.pow(r(), 3) * 2.4) * (d < 25 ? 0.45 : 1); return { x, y: height(x, z) - s * 0.3, z, sx: s * (1 + r() * 0.5), sy: s * (0.6 + r() * 0.5), sz: s, ry: r() * 6.3 };
  }, 83));
  scene.add(scatter(peb, rockMat, phone ? 600 : 1800, (i, r) => {
    const t = r() * 6.283, d = 1.2 + Math.pow(r(), 1.4) * 40; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const s = 0.03 + Math.pow(r(), 4) * 0.2; return { x, y: height(x, z) - s * 0.2, z, sx: s, sy: s * 0.7, sz: s, ry: r() * 6.3 };
  }, 84));
  scene.add(probe(height, -3.6, -4.6));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(stars({ count: phone ? 1500 : 3500, radius: 1500, bright: 0.35 }));
  const J = giant('jupiter', 210, SUN, phone ? 96 : 192); J.material.uniforms.uGRS.value = 2.2; J.material.uniforms.uGain.value = 1.4;
  J.position.set(36, 13, -40).normalize().multiplyScalar(900); J.rotation.z = -0.15; bgScene.add(J);
  // umbrella plume beyond the horizon: a faint rayed canopy and a thin column, lit by the sun against black sky
  const plume = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU = uv * vec2(2.0, 1.2) - vec2(1.0, 0.0); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vU; ${GLSL_NOISE}
      void main(){ vec2 p = vU; float r = length(vec2(p.x, p.y * 1.35)); float ang = atan(p.y, p.x);
        float shell = istp(0.86, 1.0, r) * smoothstep(0.55, 0.92, r);                   // the bright canopy rim
        float fill = istp(0.3, 1.0, r) * 0.1;                                          // fainter dust inside
        float rays = 0.72 + 0.28 * vnoise(vec3(ang * 26.0, 0.0, 1.0));              // filaments radiating from the vent
        float col = istp(0.0, 0.12, abs(p.x)) * istp(0.0, 0.9, p.y) * 0.35;        // central column
        float edge = smoothstep(0.0, 0.08, p.y);
        float a = ((shell + fill) * rays + col) * edge * (0.75 + 0.25 * fbm4(vec3(p * 6.0, 2.0)));
        gl_FragColor = vec4(vec3(0.72, 0.78, 0.95) * a * 0.2, 1.0); }`,
  }));
  plume.scale.set(340, 340, 1); plume.position.set(430, 174, -1000); plume.lookAt(0, 0, 0); bgScene.add(plume);
  const sg = glowSprite(0xfff2e0, 70, 0.5); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.45, radius: 0.55, threshold: 1.3 }, exposure: 1.0 };
}

function probe(height, x, z) {
  // an original lander-probe on its side: hexagonal bus in gold foil, white dish, a boom with a heat-source can, three legs
  const g = new THREE.Group();
  const foil = new THREE.MeshStandardMaterial({ color: 0xc8962e, metalness: 0.9, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222220, metalness: 0.6, roughness: 0.5 });
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.8, 6), foil); bus.position.y = 0.4; g.add(bus);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.06, 6), dark); top.position.y = 0.82; g.add(top);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 8, 0, Math.PI * 2, 0, 0.55), white); dish.position.y = 0.4; dish.rotation.x = Math.PI; dish.position.y = 1.55; g.add(dish);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), dark); feed.position.y = 1.2; g.add(feed);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), white); boom.position.set(1.4, 0.35, 0); boom.rotation.z = Math.PI / 2; g.add(boom);
  const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 10), dark); rtg.position.set(2.45, 0.35, 0); rtg.rotation.z = Math.PI / 2; g.add(rtg);
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.25), dark); f.position.set(2.45, 0.35, 0); f.rotation.x = i * Math.PI / 3; f.translateY(0.2); g.add(f); }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), white);
    leg.position.set(Math.cos(a) * 0.85, -0.2, Math.sin(a) * 0.85); leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(leg);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10), white); pad.position.set(Math.cos(a) * 1.1, -0.72, Math.sin(a) * 1.1); g.add(pad); }
  g.position.set(x, height(x, z) + 0.6, z); g.scale.setScalar(0.8); g.rotation.set(-0.35, 2.6, -1.15);   // tipped over at the scarp edge, dish facing the player
  return mergeGroup(g);
}
export { height as ground };
