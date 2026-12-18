// Mars: crater floor on a clear afternoon. Reference: Perseverance Mastcam-Z panoramas (Jezero, Falbreen):
// butterscotch haze at the horizon, darker tan zenith, layered pale outcrops, dark basaltic sand ripples,
// wind-faceted dark boulders (ventifacts), crater rim hills fading into dust.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, sunLight, motes, glowSprite } from './lib.js';

export const meta = { name: 'Mars', id: 'mars', chapter: 'Red Planet' };

const SUN = new THREE.Vector3(0.52, 0.36, -0.78).normalize();
const pathX = z => 4 + 5 * Math.sin(z / 37) + 2 * Math.sin(z / 13.0);

function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 210, z / 210, 0, 5) - 0.5) * 14;
  // crater rim hills on the horizon
  h += smooth(300, 760, d) * (ridged(x / 240 + 3, z / 240, 0, 5) * 150 + 30);
  // layered outcrop / scarp at mid distance
  const t = fbm(x / 70 + 11, z / 70 - 4, 0, 4);
  const scarp = smooth(0.545, 0.575, t) * (5 + 6 * fbm(x / 30, z / 30, 1, 3)) * smooth(18, 40, d);
  h += scarp;
  // transverse aeolian ridges (mega-ripples) in low ground
  const low = smooth(0.48, 0.38, t) * (1 - smooth(260, 500, d));
  h += low * 0.45 * Math.pow(Math.abs(Math.sin((x * 0.82 + z * 0.57) / 2.8 + fbm(x / 25, z / 25, 2, 3) * 6)), 1.6);
  // small lumps
  h += (fbm(x / 6, z / 6, 3, 4) - 0.5) * 0.6 * (1 - smooth(60, 200, d));
  return h;
}

const SAND = hex(0x4a2e1f), DUST = hex(0xb06a3c), ROCK = hex(0x8e5a3a), PALE = hex(0xc9926a), DARK = hex(0x3b2a22);
function color(x, z, h, slope) {
  const t = fbm(x / 70 + 11, z / 70 - 4, 0, 4);
  const n = fbm(x / 9, z / 9, 5, 4);
  let c = mixc(DUST, ROCK, smooth(0.35, 0.7, n));
  c = mixc(c, SAND, smooth(0.47, 0.37, t) * 0.75);                          // dark basaltic sand in lows
  c = mixc(c, PALE, smooth(0.55, 0.62, t) * (0.55 + 0.45 * Math.sin(h * 7.4) ** 2)); // banded pale strata
  // steep faces: exposed strata, alternating pale sandstone and darker mudstone layers
  const band = 0.5 + 0.5 * Math.sin(h * 5.2 + fbm(x / 12, z / 12, 7, 3) * 2.5);
  const face = mixc(mixc(hex(0x6e4430), hex(0xc08a62), band * band), DARK, smooth(0.8, 1.0, Math.sin(h * 17) ** 2) * 0.4);
  c = mixc(c, face, smooth(0.22, 0.5, slope));
  const d = Math.hypot(x, z);
  c = mixc(c, hex(0xa0603a), smooth(250, 700, d) * 0.6);
  return c;
}

const DETAIL = /* glsl */`
float pathX(float z){ return 4.0 + 5.0*sin(z/37.0) + 2.0*sin(z/13.0); }
float trackMask(vec3 wp){
  float px = abs(wp.x - pathX(wp.z));
  float wheel = (smoothstep(0.6, 0.72, px) - smoothstep(1.02, 1.14, px)) ;   // two ruts 1.4m centre spacing each side
  return wheel * (1.0 - smoothstep(2.0, 6.0, wp.z)) ;
}
float detailH(vec3 wp){
  float sandT = fbm4(vec3(wp.x/70.0+11.0, wp.z/70.0-4.0, 0.0)*1.0);
  float rip = sin((wp.x*0.9 + wp.z*0.42)*7.0 + vnoise(wp*0.8)*5.0);   // fine wind ripples
  float sandy = 1.0 - smoothstep(0.38, 0.5, sandT);
  float h = rip * 0.012 * (0.3 + sandy);
  float yb = wp.y + (vnoise(vec3(wp.x*0.05, 0.0, wp.z*0.05)) - 0.5) * 1.5;
  float bedH = vnoise(vec3(7.0, yb*1.15, 3.0));
  h += 0.07 * smoothstep(0.55, 0.62, bedH);                               // hard beds stand proud as ledges
  h += (fbm4(wp*2.3) - 0.5) * 0.05;                                  // grit
  float tr = trackMask(wp);
  float tread = 0.5 + 0.5*sin(wp.z * 18.0 + sign(wp.x - pathX(wp.z)) * abs(wp.x - pathX(wp.z)) * 9.0);  // chevron tread
  h -= tr * (0.035 + 0.02 * smoothstep(0.3, 0.7, tread));
  return h;
}
vec3 detailC(vec3 wp, vec3 base){
  float tr = trackMask(wp);
  float g = fbm4(wp*1.7);
  vec3 c = base * (0.82 + 0.36*g);
  float pebble = smoothstep(0.78, 0.86, vnoise(wp*6.0)) * 0.5;
  c = mix(c, c*0.45, pebble);
  c = mix(c, c*0.62 + vec3(0.02,0.012,0.008), tr*0.8);                  // freshly turned darker soil
  // exposed strata on steep faces: thin alternating sandstone / mudstone beds with ledges
  float steep = smoothstep(0.25, 0.6, 1.0 - gN.y);
  float y = wp.y + (vnoise(vec3(wp.x*0.05, 0.0, wp.z*0.05)) - 0.5) * 1.5;
  float bed = vnoise(vec3(7.0, y*1.15, 3.0)) * 0.65 + vnoise(vec3(2.0, y*3.1, 9.0)) * 0.35;   // irregular bed thickness
  vec3 strat = mix(vec3(0.30, 0.15, 0.08), vec3(0.50, 0.28, 0.16), smoothstep(0.3, 0.55, bed));
  strat = mix(strat, vec3(0.70, 0.47, 0.31), smoothstep(0.58, 0.75, bed));          // pale sandstone beds
  strat *= 0.86 + 0.2*vnoise(vec3(wp.x*0.2, y*14.0, wp.z*0.2));                     // fine lamination, low contrast
  strat *= 0.8 + 0.35*fbm4(wp*vec3(0.6, 2.0, 0.6));
  steep *= 1.0 - smoothstep(150.0, 400.0, length(wp.xz));
  c = mix(c, strat, steep);
  return c;
}`;

const ROCK_DETAIL = /* glsl */`
float detailH(vec3 wp){ return (fbm4(wp*5.0) - 0.5)*0.05 + (vnoise(wp*22.0)-0.5)*0.008 - 0.02*smoothstep(0.62, 0.7, vnoise(wp*9.0)); }   // grain + vesicle pits
vec3 detailC(vec3 wp, vec3 base){
  vec3 c = base * (0.75 + 0.5*fbm4(wp*3.0));
  c = mix(c, vec3(0.42, 0.22, 0.12), smoothstep(0.55, 0.95, gN.y) * 0.55);     // dust settled on top faces
  c *= 1.0 - 0.4*smoothstep(0.62, 0.7, vnoise(wp*9.0));
  return c; }`;
const SLAB_DETAIL = /* glsl */`
float bedS(vec3 wp){ float y = wp.y*3.5 + vnoise(wp*0.9)*1.2; return vnoise(vec3(4.0, y*1.6, 1.0))*0.7 + vnoise(vec3(1.0, y*4.5, 6.0))*0.3; }
float detailH(vec3 wp){ return 0.03*smoothstep(0.5, 0.6, bedS(wp)) + (fbm4(wp*6.0)-0.5)*0.025; }
vec3 detailC(vec3 wp, vec3 base){
  float b = bedS(wp);
  vec3 c = mix(vec3(0.40, 0.22, 0.12), vec3(0.62, 0.40, 0.26), smoothstep(0.35, 0.6, b));
  c = mix(c, vec3(0.78, 0.58, 0.42), smoothstep(0.62, 0.78, b)*0.8);
  c *= 0.8 + 0.35*fbm4(wp*vec3(2.0, 8.0, 2.0));
  c = mix(c, vec3(0.45, 0.24, 0.13), smoothstep(0.6, 0.95, gN.y)*0.5);
  return c; }`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const fogC = new THREE.Color().setRGB(0.6, 0.38, 0.23);
  scene.fog = new THREE.FogExp2(fogC, 0.0021);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0);
  camera.lookAt(-6, eye - 1.2, -40);

  const ter = makeWarpedTerrain({ size: 1700, seg: phone ? 200 : 400, a: 0.045, height, color });
  addDetail(ter.material, DETAIL, { bump: 1.0, fade: [18, 70] });
  scene.add(ter);

  // lights: weak blue-ish fill from the sky? Mars sky fill is warm.
  scene.add(new THREE.HemisphereLight(0xd8a67c, 0x4a2a1a, 0.55));
  sunLight(scene, SUN.toArray(), 0xfff1dd, 3.1, { shadow: !phone, extent: 45, target: [-4, 0, -25] });

  // rocks
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  addDetail(rockMat, ROCK_DETAIL, { bump: 1.6, fade: [10, 45], eps: 0.02, full3d: true });
  const slabMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  addDetail(slabMat, SLAB_DETAIL, { bump: 1.4, fade: [12, 60], eps: 0.02, full3d: true });
  const basalt = rockGeometry({ detail: phone ? 2 : 3, seed: 3, facet: 0.55, tint: hex(0x3a2b24), tint2: hex(0x6b4a36), flat: 0.3 });
  const layered = rockGeometry({ detail: phone ? 2 : 3, seed: 8, strata: 1, tint: hex(0xa06a48), tint2: hex(0xc79a74), flat: 0.45 });
  const pebble = rockGeometry({ detail: 1, seed: 5, tint: hex(0x3c2c25), tint2: hex(0x7a5038), flat: 0.2 });
  const onGround = (x, z, sink) => height(x, z) - sink;
  scene.add(scatter(basalt, rockMat, phone ? 70 : 140, (i, r) => {
    const a = r() * Math.PI * 2, d = 5 + Math.pow(r(), 1.6) * 160; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x - pathX(z)) < 2.4 && z < 6) return null;
    const s = 0.35 + Math.pow(r(), 3) * 2.6; return { x, y: onGround(x, z, s * 0.25), z, sx: s * (1 + r() * 0.6), sy: s * (0.55 + r() * 0.4), sz: s, ry: r() * 6.3, rx: (r() - 0.5) * 0.3 };
  }, 21));
  scene.add(scatter(layered, slabMat, phone ? 25 : 50, (i, r) => {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.2, d = 14 + r() * 90; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.8 + r() * 2.2; return { x, y: onGround(x, z, s * 0.45), z, sx: s * 1.5, sy: s * 0.85, sz: s * 1.1, ry: r() * 6.3, rz: (r() - 0.5) * 0.25 };
  }, 22));
  scene.add(scatter(pebble, rockMat, phone ? 900 : 2600, (i, r) => {
    const a = r() * Math.PI * 2, d = 1.2 + Math.pow(r(), 1.3) * 40; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x - pathX(z)) < 1.3 && z < 6) return null;
    const s = 0.025 + Math.pow(r(), 4) * 0.16; return { x, y: onGround(x, z, s * 0.2), z, sx: s, sy: s * 0.7, sz: s * (0.8 + r() * 0.4), ry: r() * 6.3 };
  }, 23));

  // abandoned lander: original design (octagonal bus, gold foil, three legs, dish, tilted panel, dust on top)
  scene.add(lander(height, -7.5, -13));

  // airborne dust

  // background: sky dome + sun
  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`
    uniform vec3 uSun;
    vec3 skyColor(vec3 d){
      float e = clamp(d.y, -0.2, 1.0);
      vec3 hor = vec3(0.60, 0.38, 0.23), zen = vec3(0.30, 0.17, 0.10);
      vec3 c = mix(hor, zen, smoothstep(0.0, 0.75, e));
      float mu = max(dot(d, uSun), 0.0);
      c += vec3(0.42, 0.40, 0.38) * pow(mu, 12.0) * 0.9;                      // forward-scatter glow round the sun
      c += vec3(0.55, 0.62, 0.78) * pow(mu, 160.0) * 1.4;                    // pale blue-white aureole close in
      c += vec3(60.0, 56.0, 50.0) * smoothstep(0.99996, 0.99999, mu);       // small sun disc (2/3 Earth's)
      float streak = fbm(vec3(d.x*3.0, d.y*14.0, d.z*3.0));                  // thin dust streaks
      c *= 0.93 + 0.12 * streak * smoothstep(0.02, 0.4, e);
      c = mix(c, hor, 1.0 - smoothstep(-0.02, 0.08, e));
      return c;
    }`, { uSun: { value: SUN } }));

  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.35, radius: 0.5, threshold: 1.6 }, exposure: 1.0 };
}

function lander(height, x, z) {
  const g = new THREE.Group();
  const foil = new THREE.MeshStandardMaterial({ color: 0x8a6a30, metalness: 0.8, roughness: 0.42 });
  addDetail(foil, `float detailH(vec3 wp){ return (vnoise(wp*vec3(9.0,14.0,9.0))-0.5)*0.03 + (vnoise(wp*31.0)-0.5)*0.008; }
    vec3 detailC(vec3 wp, vec3 base){ float dust = smoothstep(0.3, 0.9, gN.y) + 0.35*fbm4(wp*4.0);
      vec3 c = base*(0.7 + 0.6*vnoise(wp*vec3(9.0,14.0,9.0)));
      return mix(c, vec3(0.45, 0.25, 0.14), clamp(dust, 0.0, 0.85)); }`, { bump: 2.5, fade: [5, 40], eps: 0.01, full3d: true });
  const white = new THREE.MeshStandardMaterial({ color: 0xb59a86, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.5, metalness: 0.4 });
  const cell = new THREE.MeshStandardMaterial({ color: 0x1c2236, roughness: 0.35, metalness: 0.6 });
  addDetail(cell, `float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ vec2 g = abs(fract(wp.xz*vec2(3.2, 3.2)) - 0.5); float line = smoothstep(0.44, 0.48, max(g.x, g.y));
      vec3 c = mix(base, vec3(0.55, 0.5, 0.45), line*0.6);
      return mix(c, vec3(0.42, 0.24, 0.14), smoothstep(0.35, 0.75, fbm4(wp*2.0))*0.8); }`, { bump: 0, fade: [1, 2] });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.9, 8), foil); body.position.y = 1.15; g.add(body);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 8), white); deck.position.y = 1.62; g.add(deck);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.3, lx = Math.cos(a), lz = Math.sin(a);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), dark);
    leg.position.set(lx * 1.35, 0.6, lz * 1.35); leg.rotation.set(lz * 0.5, 0, -lx * 0.5); g.add(leg);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 10), dark); pad.position.set(lx * 1.7, 0.02, lz * 1.7); g.add(pad);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), dark); mast.position.set(0.4, 2.2, 0.2); g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, 0.9), white); dish.position.set(0.4, 2.85, 0.2); dish.rotation.set(-1.0, 0.4, 0); g.add(dish);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 1.2), cell); panel.position.set(-1.9, 1.5, 0); panel.rotation.set(0, 0, 0.35); g.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.03, 1.3), white); frame.position.set(-1.9, 1.48, 0); frame.rotation.set(0, 0, 0.35); g.add(frame);
  // a second panel broken off and lying in the sand
  const broken = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.1), cell); broken.position.set(2.6, 0.08, 1.4); broken.rotation.set(0.05, 0.7, 0.08); g.add(broken);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, height(x, z) - 0.35, z); g.rotation.set(0.12, 0.8, -0.14);
  return g;
}
export { height as ground };
