// Earth orbit at sunrise, from the deck of an original station. Reference: astronaut photographs from low Earth orbit
// (~400 km: the horizon sits ~20 degrees below level and curves visibly; the atmosphere is a thin bright blue band
// with an orange-red layer at the terminator; city lights trace coasts and rivers on the night side; cloud fields
// show cumulus "popcorn" and long frontal bands; sun glint on the ocean). The station is our own design: a grated
// EVA deck with handrails, a truss to two solar wings, a quilted white module with portholes, a radiator panel and
// a docked capsule.
import * as THREE from 'three';
import { fbm, noise3, smooth, hex, rand, glowSprite, stars, mergeGroup, GLSL_NOISE, TONE_OUT } from './lib.js';

export const meta = { name: 'Earth orbit, sunrise', id: 'earthorbit', chapter: 'Orbit' };
const SUN = new THREE.Vector3(0.72, 0.13, 0.68).normalize();       // low, behind the player: the terminator runs across the view
const R = 800, ALT = 0.063;                                          // planet radius, altitude as a fraction of it

function orbitEarth(segs) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN } },
    vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`uniform vec3 uSun; varying vec3 vO; varying vec3 vN; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        vec3 o = normalize(vO), N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float fine = 1.0 - smoothstep(150.0, 700.0, dist);
        float land = fbm(o * 2.2 + vec3(4.0)) + 0.18 * fbm(o * 9.0) + 0.07 * fbm(o * 38.0) * fine;
        float isLand = smoothstep(0.595, 0.605, land);
        float lat = abs(o.y);
        vec3 ocean = mix(vec3(0.004, 0.02, 0.07), vec3(0.01, 0.07, 0.13), smoothstep(0.56, 0.6, land));   // shelf water is lighter
        float dry = smoothstep(0.55, 0.7, fbm(o * 5.0 + 9.0));
        vec3 ground = mix(vec3(0.05, 0.09, 0.03), vec3(0.32, 0.24, 0.14), dry);
        ground = mix(ground, vec3(0.16, 0.14, 0.12), smoothstep(0.66, 0.78, land) * 0.7);      // uplands
        ground *= 0.8 + 0.4 * fbm4(o * 90.0);
        float river = (1.0 - smoothstep(0.0, 0.01, abs(fbm4(o * 30.0) - 0.5))) * isLand * smoothstep(0.6, 0.66, land) * fine;
        vec3 c = mix(ocean, ground, isLand);
        c = mix(c, vec3(0.85, 0.88, 0.92), smoothstep(0.8, 0.88, lat));
        // clouds: frontal bands + cumulus popcorn + thin cirrus
        vec3 q = o * 3.0; q += 0.6 * vec3(fbm4(o * 4.0), fbm4(o * 4.0 + 2.0), fbm4(o * 4.0 + 5.0));
        float front = smoothstep(0.6, 0.72, fbm(vec3(q.x * 1.4, q.y * 3.2, q.z * 1.4)));
        float pop = smoothstep(0.62, 0.72, vnoise(o * 260.0)) * smoothstep(0.45, 0.6, fbm4(o * 10.0)) * fine;
        float cirrus = smoothstep(0.55, 0.75, fbm4(vec3(o.x * 60.0, o.y * 12.0, o.z * 60.0))) * 0.35 * fine;
        float cloud = clamp(front + pop * 0.9 + cirrus, 0.0, 1.0);
        float nl = dot(N, L);
        float day = smoothstep(-0.06, 0.12, nl);
        vec3 sunCol = mix(vec3(1.0, 0.5, 0.22), vec3(1.0, 0.97, 0.93), smoothstep(0.0, 0.12, nl));    // reddened light near the terminator
        vec3 lit = c * pow(max(nl, 0.0), 0.7) * 3.6 * sunCol;
        lit += sunCol * vec3(1.8, 1.6, 1.4) * pow(max(dot(reflect(-L, N), V), 0.0), 90.0) * (1.0 - isLand) * (1.0 - cloud) * day;   // glint
        // clouds lit, with their shadows offset on the ground, and tops catching the first light past the terminator
        lit = mix(lit, vec3(0.95) * sunCol * pow(max(nl + 0.05, 0.0), 0.7) * 3.4 * (0.8 + 0.35 * fbm4(o * 400.0)), cloud);
        float city = smoothstep(0.7, 0.86, vnoise(o * 1500.0)) * 1.4 * smoothstep(0.5, 0.68, fbm4(o * 14.0)) * isLand + river * 0.6 * smoothstep(0.55, 0.7, fbm4(o * 14.0));
        lit += vec3(1.0, 0.62, 0.28) * city * (1.0 - day) * (1.0 - cloud * 0.75) * 1.8;
        float mu = max(dot(N, V), 0.0);
        float twi = smoothstep(-0.12, 0.0, nl) * (1.0 - smoothstep(0.0, 0.08, nl));
        lit += mix(vec3(0.12, 0.3, 0.9), vec3(1.0, 0.4, 0.12), twi) * pow(1.0 - mu, 7.0) * smoothstep(-0.12, 0.15, nl) * 1.2;    // haze toward the limb
        gl_FragColor = vec4(lit, 1.0);
        ${TONE_OUT}
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(R, segs, segs / 2), m);
}
function atmosphere() { // the thin glowing band above the limb, blue on the day side, orange-red at the terminator
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun);
        float rim = 1.0 - abs(dot(N, V));
        float band = pow(smoothstep(0.0, 1.0, rim), 14.0);                 // thin: only right at the limb
        float nl = dot(N, L);
        float sunside = smoothstep(-0.35, 0.25, nl);
        float twi = smoothstep(-0.3, 0.0, nl) * (1.0 - smoothstep(0.0, 0.35, nl));
        float fwd = pow(max(dot(-V, L), 0.0), 6.0);                        // strong forward scattering toward the sun
        vec3 c = mix(vec3(0.25, 0.5, 1.0), vec3(1.0, 0.42, 0.12), twi) * band * sunside * (1.2 + 3.0 * fwd);
        gl_FragColor = vec4(c, 1.0);
        ${TONE_OUT}
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 256, 128), m);
}

function texCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

function station(phone) {
  const r = rand(17);
  const cells = texCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#8a7a48'; g.fillRect(0, 0, w, h);
    const n = 8, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 18 + Math.floor(r() * 10); g.fillStyle = `rgb(${v},${v + 14},${v + 46})`; g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      g.strokeStyle = 'rgba(190,190,200,0.55)'; g.lineWidth = 1.5;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(i * s + 3, j * s + k * s / 4); g.lineTo(i * s + s - 3, j * s + k * s / 4); g.stroke(); }
    }
  });
  const quilt = texCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#d8d6d0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { const v = 190 + Math.floor(r() * 50); g.fillStyle = `rgba(${v},${v},${v - 6},0.35)`; g.fillRect(r() * w, r() * h, 2 + r() * 30, 1 + r() * 4); }   // crinkles
    g.strokeStyle = 'rgba(120,118,110,0.6)'; g.lineWidth = 2; g.setLineDash([6, 5]);
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.stroke(); }
    g.setLineDash([]); g.fillStyle = 'rgba(80,80,80,0.5)'; for (let k = 0; k < 16; k++) { g.beginPath(); g.arc((k % 4 + 0.5) * w / 4, (Math.floor(k / 4) + 0.5) * h / 4, 4, 0, 6.3); g.fill(); }
  });
  const grate = texCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#5a5c60'; g.fillRect(0, 0, w, h); g.fillStyle = '#141518';
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) g.fillRect(i * 32 + 4, j * 32 + 4, 24, 24);
    g.fillStyle = 'rgba(255,200,40,0.85)'; for (let i = 0; i < 8; i++) { g.save(); g.translate(0, 0); g.restore(); }
  });
  const M = {
    cells: new THREE.MeshStandardMaterial({ map: cells, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide }),
    quilt: new THREE.MeshStandardMaterial({ map: quilt, roughness: 0.85 }),
    grate: new THREE.MeshStandardMaterial({ map: grate, roughness: 0.55, metalness: 0.7 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.4, metalness: 0.8 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc89a3a, roughness: 0.35, metalness: 0.9 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffd080, emissiveIntensity: 3 }),
    rad: new THREE.MeshStandardMaterial({ color: 0xe8e8ec, roughness: 0.25, metalness: 0.2 }),
  };
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // EVA deck: grating 7 x 9 m, edge frame, handrails with posts, foot restraints
  { const geo = new THREE.BoxGeometry(7, 0.12, 9); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 9); add(geo, M.grate, 2.7, -0.06, -2.5); }
  for (const sx of [-0.8, 6.2]) { add(new THREE.BoxGeometry(0.12, 0.2, 9), M.gold, sx, 0, -2.5); }
  add(new THREE.BoxGeometry(7.1, 0.2, 0.12), M.gold, 2.7, 0, -7);
  for (const sx of [-0.7, 6.1]) { add(new THREE.CylinderGeometry(0.03, 0.03, 8.6, 8), M.gold, sx, 1.05, -2.6, Math.PI / 2); for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), M.metal, sx, 0.52, 1.5 - k * 2.1); }
  add(new THREE.CylinderGeometry(0.03, 0.03, 6.8, 8), M.gold, 2.7, 1.05, -6.9, 0, 0, Math.PI / 2);
  for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), M.metal, 0.8 + k * 1.6, 0.52, -6.9);
  add(new THREE.BoxGeometry(0.5, 0.08, 0.3), M.metal, 2.1, 0.04, -1.5); add(new THREE.BoxGeometry(0.5, 0.08, 0.3), M.metal, 3.3, 0.04, -1.5);
  // the main truss running left out past the deck, with square bays
  const tLen = 70, tx0 = -3.5;
  for (const [y, z] of [[1.2, -8.6], [1.2, -10.6], [-0.8, -8.6], [-0.8, -10.6]]) add(new THREE.BoxGeometry(tLen, 0.14, 0.14), M.metal, tx0 - tLen / 2, y, z);
  for (let k = 0; k <= 28; k++) { const x = tx0 - k * 2.5;
    add(new THREE.BoxGeometry(0.1, 2.0, 0.1), M.metal, x, 0.2, -8.6); add(new THREE.BoxGeometry(0.1, 2.0, 0.1), M.metal, x, 0.2, -10.6);
    add(new THREE.BoxGeometry(0.08, 2.83, 0.08), M.metal, x - 1.25, 0.2, -8.6, 0, 0, (k % 2 ? 1 : -1) * Math.PI / 4.4); }
  // solar wings on a rotary joint at the far end of the truss, one up, one down, tilted to the sun
  const wx = tx0 - 52;
  add(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 20), M.metal, wx, 0.2, -9.6, 0, 0, Math.PI / 2);
  for (const side of [1, -1]) for (const off of [-4.5, 4.5]) {
    const p = add(new THREE.PlaneGeometry(8, 32, 1, 1), M.cells, wx + off, 0.2 + side * 19, -9.6, 0, 0.55, 0);
    const uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 8);
    add(new THREE.BoxGeometry(0.12, 32, 0.12), M.metal, wx + off + (off > 0 ? -4 : 4) * 0.98, 0.2 + side * 19, -9.6);
  }
  add(new THREE.BoxGeometry(0.3, 40, 0.3), M.gold, wx, 0.2, -9.6);
  // radiator panel standing off the truss above the deck
  add(new THREE.BoxGeometry(12, 0.08, 4), M.rad, -14, 6.5, -9.6, 0.15, 0, 0.05);
  for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(12, 0.1, 0.06), M.metal, -14, 6.5 + 0.06, -11.3 + k * 0.7, 0.15, 0, 0.05);
  add(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 8), M.metal, -14, 3.6, -9.6);
  // quilted module to the right with portholes and a lamp, then a docked capsule
  const mod = add(new THREE.CylinderGeometry(2.2, 2.2, 14, 32, 1), M.quilt, 9.0, 1.2, -6.0, Math.PI / 2, 0, 0);
  { const uv = mod.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 4); }
  for (const z of [-1.5, 1.5]) add(new THREE.CylinderGeometry(2.25, 2.25, 0.25, 32), M.metal, 9.0, 1.2, -6 + z * 4, Math.PI / 2);
  for (let k = 0; k < 4; k++) { add(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16), M.lamp, 6.8, 1.6, -10.5 + k * 2.6, 0, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.27, 0.05, 6, 16), M.metal, 6.78, 1.6, -10.5 + k * 2.6, 0, Math.PI / 2, 0); }
  add(new THREE.CylinderGeometry(1.0, 1.0, 1.4, 24), M.metal, 9.0, 1.2, -13.6, Math.PI / 2);                 // docking ring
  add(new THREE.CylinderGeometry(1.1, 1.9, 2.8, 24), M.quilt, 9.0, 1.2, -15.6, Math.PI / 2);                 // capsule body
  add(new THREE.CylinderGeometry(1.95, 1.95, 0.5, 24), M.gold, 9.0, 1.2, -17.2, Math.PI / 2);                // heat shield edge
  for (const s of [1, -1]) add(new THREE.PlaneGeometry(1.6, 4.5), M.cells, 9.0 + s * 3.4, 1.2, -16.4, -Math.PI / 2, 0, 0);
  add(new THREE.TorusGeometry(0.25, 0.03, 6, 12, Math.PI), M.gold, 6.75, 2.6, -4, 0, Math.PI / 2, 0);
  const pl = new THREE.PointLight(0xffd8a0, 6, 10, 2); pl.position.set(5.5, 3.4, -2); g.add(pl);
  return mergeGroup(g);
}

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
  camera.position.set(0.3, 1.7, 0.5); camera.lookAt(-20, -6.8, -16);
  scene.add(new THREE.HemisphereLight(0x161a22, 0x4a6aa0, 1.4));             // earthshine from below
  const sun = new THREE.DirectionalLight(0xfff0dc, 4.0); scene.add(sun);
  sun.position.copy(SUN).multiplyScalar(120); sun.target.position.set(0, 0, -5); scene.add(sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.far = 400; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; }
  scene.add(station(phone));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 8000);
  bgScene.add(stars({ count: phone ? 1000 : 2500, radius: 3000, bright: 0.25 }));
  const earth = orbitEarth(phone ? 256 : 512); earth.position.set(0, -R * (1 + ALT), 0); earth.rotation.set(0.9, -1.0, 0.3); bgScene.add(earth);
  const atm = atmosphere(); atm.position.copy(earth.position); bgScene.add(atm);
  const sg = glowSprite(0xfff4e8, 140, 0.7); sg.position.copy(SUN).multiplyScalar(2600); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.5, radius: 0.5, threshold: 1.2 }, exposure: 1.0 };
}
