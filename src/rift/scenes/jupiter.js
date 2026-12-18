// Jupiter, seen from the ice of Europa. Reference: Galileo images of Europa (bright water ice cut by
// long double ridges and "lineae" stained red-brown by salts, chaos blocks of rafted ice), Juno/Cassini
// colour views of Jupiter. Jupiter is drawn larger than true (about 22 degrees across) for the game.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, sunLight, stars, glowSprite } from './lib.js';
import { giant } from './giants.js';

export const meta = { name: 'Jupiter from Europa', id: 'jupiter', chapter: 'Outer Planets' };
const SUN = new THREE.Vector3(0.85, 0.22, -0.1).normalize();

// families of long ridges, each a gently curving line field
const FAM = [[0.93, 0.36, 260, 0.0], [0.28, 0.96, 430, 1.7], [-0.62, 0.78, 610, 3.1], [0.99, -0.12, 170, 0.6]];
function ridgeField(x, z) {
  let h = 0, stain = 0;
  for (const [a, b, sp, ph] of FAM) {
    const u = (x * a + z * b) + 40 * Math.sin((x * b - z * a) / 700 + ph) + 25 * fbm(x / 300, z / 300, ph, 3) + 70;
    const k = u / sp; const f = Math.abs(k - Math.round(k)) * sp; // distance to the nearest ridge line, metres
    const strength = smooth(0.3, 0.55, noise3(x / 900 + ph, z / 900, 1)) * (sp > 300 ? 1.0 : 0.55);
    // double ridge: two crests with a central trough, flanks lightly gullied
    const w = sp > 300 ? 1.0 : 0.6;
    const crest = Math.exp(-Math.pow((f - 22 * w) / (13 * w), 2)) * 34 * w * strength * (0.85 + 0.3 * fbm(x / 25, z / 25, ph, 3));
    const trough = Math.exp(-Math.pow(f / (7 * w), 2)) * 14 * w * strength;
    h += crest - trough * 0.5;
    stain = Math.max(stain, Math.exp(-Math.pow(f / (40 * w), 2)) * strength);
  }
  const near = smooth(110, 260, Math.hypot(x, z));
  return [h * near, stain * near];
}
function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 160, z / 160, 0, 5) - 0.5) * 6;
  h += ridgeField(x, z)[0];
  h += (fbm(x / 7, z / 7, 2, 4) - 0.5) * 0.5 * (1 - smooth(50, 200, d));
  // chaos region: disrupted hummocky ground off to the right
  const ch = smooth(0.58, 0.7, fbm(x / 240 + 5, z / 240, 4, 3)) * smooth(40, 90, d);
  h += ch * (ridged(x / 30, z / 30, 1, 4) * 6);
  h += smooth(500, 900, d) * ridged(x / 300, z / 300, 2, 4) * 60;
  return h;
}
function color(x, z, h, slope) {
  const [, stain] = ridgeField(x, z);
  const n = fbm(x / 30, z / 30, 3, 4);
  let c = mixc(hex(0xe8f1fa), hex(0xc6d8ea), n);
  c = mixc(c, hex(0x9a5a3a), smooth(0.2, 0.9, stain) * 0.85);
  const ch = smooth(0.58, 0.7, fbm(x / 240 + 5, z / 240, 4, 3));
  c = mixc(c, hex(0x8a5e46), ch * smooth(0.4, 0.7, fbm(x / 12, z / 12, 9, 3)) * 0.7);
  c = mixc(c, hex(0xa3b4c4), smooth(0.3, 0.7, slope) * 0.5);
  return c;
}
const DETAIL = /* glsl */`
float detailH(vec3 wp){ return (fbm4(wp*1.3) - 0.5)*0.08 + (vnoise(wp*7.0)-0.5)*0.015; }
vec3 detailC(vec3 wp, vec3 base){
  vec3 c = base * (0.9 + 0.18*fbm4(wp*0.9));
  float glint = smoothstep(0.985, 0.999, vnoise(wp*38.0));     // frost glints
  c += vec3(1.6, 1.8, 2.2) * glint * (1.0 - smoothstep(4.0, 25.0, length(wp - cameraPosition)));
  // fine brownish salt streaks along the ground
  c = mix(c, c*vec3(0.8, 0.66, 0.56), smoothstep(0.66, 0.82, fbm4(vec3(wp.x*0.03, 0.0, wp.z*0.12))) * 0.35);
  return c;
}`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05070c, 0.0006);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0);
  camera.lookAt(-30, eye + 7.5, -40);

  const ter = makeWarpedTerrain({ size: 2000, seg: phone ? 200 : 400, a: 0.045, height, color, rough: 0.55 });
  addDetail(ter.material, DETAIL, { bump: 0.9, fade: [15, 70] });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x2a3448, 0x141016, 0.9));
  const jup = new THREE.DirectionalLight(0xffc89a, 0.55); jup.position.set(-30, 17, -40); scene.add(jup);        // Jupitershine
  sunLight(scene, SUN.toArray(), 0xfff6ea, 2.4, { shadow: !phone, extent: 55, target: [-14, 0, -24] });

  // rafted ice blocks (chaos terrain) and loose ice
  const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  addDetail(iceMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*3.0)-0.5)*0.06; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.85 + 0.3*fbm4(wp*2.0)); c = mix(c, vec3(0.6,0.4,0.3), smoothstep(0.65,0.8,fbm4(wp*vec3(1.0,4.0,1.0)))*0.4);
      c += vec3(1.5,1.7,2.0)*smoothstep(0.985, 0.999, vnoise(wp*40.0)); return c; }`, { bump: 1.2, fade: [8, 50], eps: 0.02, full3d: true });
  const block = rockGeometry({ detail: phone ? 1 : 2, seed: 12, facet: 1.1, tint: hex(0xd8e2ea), tint2: hex(0xb9c9d6), flat: 0.25 });
  scene.add(scatter(block, iceMat, phone ? 60 : 160, (i, r) => {
    const a = r() * Math.PI * 2, d = 18 + Math.pow(r(), 1.0) * 260; const x = Math.cos(a) * d, z = -Math.sin(a) * d;
    if (Math.abs(Math.atan2(-z, x) - 2.2) < 0.25 && d < 60) return null;    // keep the view to Jupiter clear
    const s = 0.4 + Math.pow(r(), 3) * 4.5; return { x, y: height(x, z) - s * 0.25, z, sx: s * (0.8 + r() * 0.8), sy: s * (0.35 + r() * 0.5), sz: s, ry: r() * 6.3, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 };
  }, 31));
  const chip = rockGeometry({ detail: 1, seed: 13, facet: 0.8, tint: hex(0xe3eaf0), tint2: hex(0xa8b8c6), flat: 0.2 });
  scene.add(scatter(chip, iceMat, phone ? 500 : 1500, (i, r) => {
    const a = r() * Math.PI * 2, d = 1.5 + Math.pow(r(), 1.3) * 45; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.04 + Math.pow(r(), 4) * 0.35; return { x, y: height(x, z) - s * 0.2, z, sx: s, sy: s * 0.6, sz: s * 1.2, ry: r() * 6.3 };
  }, 32));

  // a small cryobot drill station (original design): tripod mast, drill casing, lit cabin, cable into a melt hole
  scene.add(drillStation(height, -24, -17));

  // background: stars, Jupiter, Io, sun glow
  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(stars({ count: phone ? 2500 : 6000, radius: 1500, bright: 0.6, band: { n: [0.3, 0.9, 0.3], share: 0.4 } }));
  const sunWorld = SUN.clone();
  const J = giant('jupiter', 180, sunWorld, phone ? 96 : 192);
  const jdir = new THREE.Vector3(-30, 17, -40).normalize();
  J.position.copy(jdir).multiplyScalar(780); J.rotation.z = 0.05; bgScene.add(J);
  const io = new THREE.Mesh(new THREE.SphereGeometry(9, 48, 24), new THREE.MeshStandardMaterial({ color: 0xd8c066, roughness: 0.9 }));
  io.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 p = normalize(vNormal); float s = fract(sin(dot(floor(p*12.0), vec3(12.9,78.2,37.7)))*43758.5); diffuseColor.rgb *= (s > 0.8 ? 0.45 : 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75,0.45,0.2), smoothstep(0.6,0.9,fract(s*7.0))*0.5); }`); };
  io.position.copy(jdir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.32).add(new THREE.Vector3(0, -0.07, 0)).normalize().multiplyScalar(700)); bgScene.add(io);
  const bsun = new THREE.DirectionalLight(0xffffff, 2.2); bsun.position.copy(SUN); bgScene.add(bsun);
  const sg = glowSprite(0xfff2dd, 90, 0.6); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.3, radius: 0.5, threshold: 2.0 }, exposure: 1.0 };
}

function drillStation(height, x, z) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.7, roughness: 0.4 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xc0581c, roughness: 0.55, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x111820, emissive: 0xffb060, emissiveIntensity: 2.2, roughness: 0.2 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xcfe8ff, emissiveIntensity: 6 });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7.4, 6), metal);
    leg.position.set(Math.cos(a) * 1.7, 3.5, Math.sin(a) * 1.7); leg.lookAt(0, 7.2 + 3.5, 0); leg.rotateX(Math.PI / 2); g.add(leg);
  }
  const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 5.2, 12), orange); casing.position.y = 4.2; g.add(casing);
  for (let k = 0; k < 4; k++) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.12, 12), metal); band.position.y = 2.2 + k * 1.3; g.add(band); }
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), new THREE.MeshStandardMaterial({ color: 0x0a1a28, emissive: 0x0c3a55, emissiveIntensity: 0.6, roughness: 0.1 }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 0.06; g.add(hole);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.4), new THREE.MeshStandardMaterial({ color: 0xd4d8dc, roughness: 0.6 })); cabin.position.set(4.2, 1.2, 0.6); g.add(cabin);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.05), glass); win.position.set(4.2, 1.55, 1.83); g.add(win);
  const lp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lamp); lp.position.set(0, 7.6, 0); g.add(lp);
  const pl = new THREE.PointLight(0xcfe8ff, 30, 28, 1.6); pl.position.set(0, 7.4, 0); g.add(pl);
  const warm = new THREE.PointLight(0xffb060, 2.5, 6, 2); warm.position.set(4.2, 1.0, 3.4); g.add(warm);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, height(x, z) - 0.1, z);
  return g;
}
export { height as ground };
