// Saturn, from just above the A ring. Reference: Cassini natural-colour mosaics: pale butterscotch globe with
// soft bands, blue-grey north, the rings' shadow thrown across the globe, B ring bright and dense, the dark
// Cassini division, the Encke gap in the A ring, ring particles of water ice from pebbles to house-sized blocks.
import * as THREE from 'three';
import { rand, hex, rockGeometry, scatter, addDetail, stars, glowSprite, motes } from './lib.js';
import { giant, rings } from './giants.js';

export const meta = { name: 'Saturn ring plane', id: 'saturn', chapter: 'Outer Planets' };
const SUN = new THREE.Vector3(0.45, 0.3, 0.84).normalize();

export function build(renderer, { phone = false } = {}) {
  // foreground: ring particles in metres around the player
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
  camera.position.set(0, 0, 0); camera.lookAt(-100, -17, 6);
  scene.add(new THREE.HemisphereLight(0x3a3630, 0xd8ccb4, 1.1));   // the bright ring below lights the undersides
  const sl = new THREE.DirectionalLight(0xfff4e6, 2.6); sl.position.copy(SUN).multiplyScalar(100); scene.add(sl);
  const planetFill = new THREE.DirectionalLight(0xd8b888, 0.5); planetFill.position.set(-100, -5, 0); scene.add(planetFill);  // Saturnshine
  const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  addDetail(iceMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*1.6)-0.5)*0.25 + (vnoise(wp*7.0)-0.5)*0.05 - 0.12*smoothstep(0.62, 0.72, vnoise(wp*0.9)); }
    vec3 detailC(vec3 wp, vec3 base){
      vec3 c = base*(0.8 + 0.35*fbm4(wp*0.8));
      c = mix(c, vec3(0.62, 0.52, 0.42), smoothstep(0.66, 0.85, fbm4(wp*0.4 + 3.0))*0.35);    // tholin/dust staining
      c += vec3(1.4, 1.5, 1.7) * smoothstep(0.988, 0.999, vnoise(wp*12.0));               // frost glints
      return c; }`, { bump: 1.4, fade: [10, 160], eps: 0.06, full3d: true });
  const r = rand(77);
  const big = rockGeometry({ detail: phone ? 2 : 3, seed: 41, tint: hex(0xf2f3f4), tint2: hex(0xd6d0c6), flat: 2 });
  const mid = rockGeometry({ detail: 2, seed: 42, tint: hex(0xf4f4f2), tint2: hex(0xd0c8bc), flat: 2 });
  const sm = rockGeometry({ detail: 1, seed: 43, tint: hex(0xf0ece6), tint2: hex(0xb8ae9e), flat: 2 });
  const slab = (n, geo, sizeFn, spread, thick, seed) => scene.add(scatter(geo, iceMat, n, (i, rr) => {
    const x = (rr() - 0.5) * spread, z = (rr() - 0.5) * spread, y = (rr() - 0.5) * thick - 6;
    if (Math.hypot(x, y + 6, z) < 6) return null;
    const s = sizeFn(rr); return { x, y, z, sx: s * (0.8 + rr() * 0.5), sy: s * (0.7 + rr() * 0.4), sz: s * (0.8 + rr() * 0.5), rx: rr() * 6, ry: rr() * 6, rz: rr() * 6 };
  }, seed));
  slab(phone ? 14 : 28, big, rr => 3 + Math.pow(rr(), 3) * 14, 1100, 50, 51);
  slab(phone ? 80 : 220, mid, rr => 0.5 + Math.pow(rr(), 2) * 2.5, 520, 30, 52);
  slab(phone ? 500 : 1500, sm, rr => 0.04 + Math.pow(rr(), 2) * 0.4, 170, 18, 53);
  // a derelict survey probe tumbling among the ice (original design)
  scene.add(probe(-34, -4.5, 9));
  // glittering ice dust
  scene.add(motes({ count: phone ? 600 : 2000, box: [120, 14, 120], center: [-30, -5, 0], color: 0xfff6ea, size: 1.4, opacity: 0.6 }));

  // background: Saturn in planet radii x100
  const R = 100;
  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.05, 8000);
  bgCam.position.set(2.16 * R, 13, 0);
  bgScene.add(stars({ count: phone ? 2000 : 5000, radius: 4000, bright: 0.5 }));
  const S = giant('saturn', R, SUN, phone ? 128 : 256);
  S.material.uniforms.uGain.value = 1.35;
  bgScene.add(S);
  const ring = rings(R, SUN, phone ? 384 : 1024); bgScene.add(ring);
  // Mimas-like moon with its great crater, beyond the rings
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 64, 32), new THREE.MeshStandardMaterial({ color: 0xcfcac2, roughness: 1 }));
  moon.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 p = normalize(vNormal); float cr = length(p.xy - vec2(0.35, 0.25)); diffuseColor.rgb *= 0.75 + 0.25*smoothstep(0.18, 0.42, cr) ; diffuseColor.rgb *= 1.0 - 0.25*(smoothstep(0.38,0.42,cr) - smoothstep(0.44,0.5,cr)); }`); };
  moon.position.set(-1.5 * R, 0.62 * R, -2.4 * R); bgScene.add(moon);
  const bl = new THREE.DirectionalLight(0xffffff, 2.5); bl.position.copy(SUN); bgScene.add(bl);
  const sg = glowSprite(0xfff4e0, 60, 0.7); sg.position.copy(SUN).multiplyScalar(3500); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.35, radius: 0.5, threshold: 1.6 }, exposure: 1.0 };
}

function probe(x, y, z) {
  const g = new THREE.Group();
  const foil = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, metalness: 0.85, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, metalness: 0.6, roughness: 0.4 });
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10), foil); g.add(bus);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.0, 24, 10, 0, Math.PI * 2, 0, 0.75), white); dish.position.y = 1.9; dish.rotation.x = Math.PI; g.add(dish);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 6), dark); boom.rotation.z = Math.PI / 2; boom.position.set(3, -0.4, 0); g.add(boom);
  const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8), dark); rtg.rotation.z = Math.PI / 2; rtg.position.set(-1.8, -0.4, 0); g.add(rtg);
  for (let k = 0; k < 6; k++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 1.4), dark); fin.position.set(-1.8, -0.4, 0); fin.rotation.x = k / 6 * Math.PI; g.add(fin); }
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), white); mag.position.set(6, -0.4, 0); g.add(mag);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, y, z); g.rotation.set(0.5, 0.9, 0.3);
  return g;
}
