// Deep space: inside a star-forming nebula. Reference: Hubble and Webb images of the Pillars of Creation and
// the Carina "Cosmic Cliffs": rust-orange dust columns with glowing ionised edges, blue-teal gas, young stars with
// six-pointed diffraction spikes, a dense field of faint background stars. Foreground: dark rocky debris and a
// broken ring station (original design) for scale.
import * as THREE from 'three';
import { rand, hex, rockGeometry, scatter, addDetail, skyDome, stars, glowSprite } from './lib.js';

export const meta = { name: 'Deep space nebula', id: 'deepspace', chapter: 'Deep Space' };
const STAR = new THREE.Vector3(-0.35, 0.42, -0.84).normalize();   // the bright young star lighting everything

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 8000);
  camera.position.set(0, 0, 0); camera.lookAt(-0.15, 0.12, -1);
  scene.add(new THREE.HemisphereLight(0x3a5a78, 0x4a2a18, 0.35));            // nebula glow fill: teal above, rust below
  const key = new THREE.DirectionalLight(0xcfe0ff, 4.0); key.position.copy(STAR).multiplyScalar(100); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a50, 0.9); rim.position.set(0.6, -0.2, 0.4); scene.add(rim);

  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
  addDetail(rockMat, /* glsl */`
    float detailH(vec3 wp){ float cr = vnoise(wp*0.15); return (fbm4(wp*0.9)-0.5)*0.5 + (vnoise(wp*4.0)-0.5)*0.08 - 0.35*smoothstep(0.66, 0.74, cr) + 0.15*smoothstep(0.74, 0.78, cr); }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.7 + 0.5*fbm4(wp*0.5));
      c = mix(c, vec3(0.32, 0.22, 0.16), smoothstep(0.6, 0.8, fbm4(wp*0.2 + 5.0))*0.6);
      c += vec3(0.6, 0.55, 0.5)*smoothstep(0.93, 0.99, vnoise(wp*3.0))*0.6;      // bright mineral flecks
      return c; }`, { bump: 1.2, fade: [30, 400], eps: 0.15, full3d: true });
  const big = rockGeometry({ detail: phone ? 3 : 4, seed: 61, tint: hex(0x4a4642), tint2: hex(0x6e6258), flat: 2 });
  const mid = rockGeometry({ detail: 2, seed: 62, tint: hex(0x3e3a36), tint2: hex(0x6a5e52), flat: 2 });
  const place = (n, geo, sizeFn, rMin, rMax, seed, bias = 0) => scene.add(scatter(geo, rockMat, n, (i, r) => {
    let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1);
    const l = Math.hypot(x, y, z) || 1; const d = rMin + Math.pow(r(), 0.8) * (rMax - rMin);
    x = x / l * d; y = y / l * d * 0.45; z = z / l * d - bias;
    if (z > 20) return null;
    const s = sizeFn(r); return { x, y, z, sx: s * (0.8 + r() * 0.6), sy: s * (0.6 + r() * 0.5), sz: s, rx: r() * 6, ry: r() * 6, rz: r() * 6 };
  }, seed));
  place(phone ? 5 : 8, big, r => 20 + r() * 45, 300, 900, 63, 300);
  place(phone ? 70 : 170, mid, r => 0.8 + Math.pow(r(), 3) * 9, 40, 700, 64, 150);
  const station = ringStation(); station.position.set(-330, -40, -560); station.rotation.set(0.35, -0.5, 0.25); scene.add(station);

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 8000);
  bgScene.add(skyDome(/* glsl */`
    uniform vec3 uStar;
    vec3 skyColor(vec3 d){
      // concentrate the nebula ahead of the player
      float focus = smoothstep(-0.3, 0.7, dot(d, normalize(vec3(-0.1, 0.15, -1.0))));
      vec3 p = d * 2.2;
      vec3 w = vec3(fbm4(p + 1.3), fbm4(p + 7.1), fbm4(p + 3.7));
      vec3 q = p + (w - 0.5) * 1.6;
      float gas = fbm(q * 1.4);
      float tint = fbm4(q * 0.9 + 11.0);
      vec3 col = mix(vec3(0.05, 0.30, 0.42), vec3(0.45, 0.10, 0.16), smoothstep(0.35, 0.65, tint));   // teal oxygen vs red hydrogen
      col = mix(col, vec3(0.65, 0.42, 0.22), smoothstep(0.6, 0.78, gas) * 0.25);
      vec3 c = col * pow(gas, 2.4) * 1.5 * (0.25 + 0.75*focus);
      // dust columns: vertical stretch, dark interiors, bright ionised rims facing the star
      vec3 pd = vec3(d.x * 4.2, d.y * 1.5, d.z * 4.2) + (w - 0.5) * 0.9;
      float dust = fbm(pd + 20.0);
      float body = smoothstep(0.49, 0.54, dust);
      float rimB = (smoothstep(0.455, 0.49, dust) - smoothstep(0.49, 0.53, dust));
      float facing = 0.5 + 0.5 * dot(normalize(d - uStar * 0.6), uStar);
      vec3 dustCol = mix(vec3(0.20, 0.09, 0.04), vec3(0.42, 0.20, 0.08), fbm4(pd * 3.0));
      c = mix(c, dustCol * (0.15 + 0.6 * fbm4(pd * 5.0)) * (0.3 + 0.7*focus), body);
      c += vec3(0.95, 0.55, 0.28) * rimB * focus * (0.15 + facing * facing) * 0.55;
      // a faint galactic band elsewhere
      float band = exp(-pow(dot(d, normalize(vec3(0.2, 1.0, 0.3))) * 3.0, 2.0));
      c += vec3(0.05, 0.05, 0.07) * band * fbm4(d * 9.0) * (1.0 - focus);
      // glow around the bright star
      float mu = max(dot(d, uStar), 0.0);
      c += vec3(0.6, 0.75, 1.0) * pow(mu, 120.0) * 0.5 + vec3(0.3, 0.4, 0.6) * pow(mu, 10.0) * 0.12;
      return c;
    }`, { uStar: { value: STAR } }));
  bgScene.add(stars({ count: phone ? 4000 : 12000, radius: 900, bright: 0.9, size: 2.0 }));
  // young stars with Webb-style six-point spikes
  const r = rand(5);
  const big6 = [[STAR, 0xd8e6ff, 150], [new THREE.Vector3(0.25, 0.3, -0.92), 0xfff0d8, 90], [new THREE.Vector3(-0.55, -0.05, -0.83), 0xcfe0ff, 70], [new THREE.Vector3(0.05, 0.55, -0.83), 0xffe2c8, 55], [new THREE.Vector3(0.5, -0.2, -0.85), 0xdde8ff, 45]];
  for (const [dir, col, size] of big6) { const g = glowSprite(col, size, 1.0); g.position.copy(dir).normalize().multiplyScalar(850); bgScene.add(g); }
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.45, radius: 0.55, threshold: 1.3 }, exposure: 1.0 };
}

// a broken ring station: an incomplete torus with spokes, hab windows and running lights
function ringStation() {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x9a9ea4, metalness: 0.75, roughness: 0.45 });
  addDetail(hull, /* glsl */`
    float detailH(vec3 wp){ vec2 g = abs(fract(wp.xz*0.08) - 0.5); return -0.3*smoothstep(0.46, 0.49, max(g.x, g.y)); }
    vec3 detailC(vec3 wp, vec3 base){ vec2 g = abs(fract(wp.xy*vec2(0.08, 0.11)) - 0.5); float seam = smoothstep(0.46, 0.49, max(g.x, g.y));
      vec3 c = base * (0.75 + 0.4*vnoise(floor(wp*0.08)*7.3));
      c = mix(c, c*0.5, seam);
      c = mix(c, vec3(0.2, 0.16, 0.14), smoothstep(0.6, 0.8, fbm4(wp*0.05))*0.6);   // scorch
      return c; }`, { bump: 1, fade: [100, 900], eps: 0.5, full3d: true });
  const lit = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc890, emissiveIntensity: 3 });
  const red = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff2010, emissiveIntensity: 8 });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(90, 9, 16, 96, Math.PI * 1.55), hull); g.add(torus);
  const wins = new THREE.Mesh(new THREE.TorusGeometry(90, 9.15, 4, 96, Math.PI * 1.55), lit);
  wins.material = lit; wins.scale.set(1, 1, 0.06); g.add(wins);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2; if (a > Math.PI * 1.55) continue;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 82, 8), hull); sp.position.set(Math.cos(a) * 45, Math.sin(a) * 45, 0); sp.rotation.z = a - Math.PI / 2; g.add(sp);
    const l = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), red); l.position.set(Math.cos(a) * 99, Math.sin(a) * 99, 0); g.add(l);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 40, 16), hull); hub.rotation.x = Math.PI / 2; g.add(hub);
  // torn end: dangling girders
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * 1.55, gird = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 14 + k * 4), hull);
    gird.position.set(Math.cos(a) * (84 + k * 3), Math.sin(a) * (84 + k * 3), 4 + k * 2); gird.rotation.set(0.4 * k, 0.3, a); g.add(gird);
  }
  return g;
}
