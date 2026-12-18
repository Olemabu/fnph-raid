// The Moon: highland plain at low sun. Reference: Apollo 15-17 surface photography (grey regolith that looks
// brown-grey under low sun, black sky, rounded old crater rims, fresh small craters with bright ejecta, boulders
// rolled from a crater wall, the opposition surge making the ground bright away from the sun), and Earth in the
// sky as Apollo crews photographed it. Props are original: a two-seat rover and its tracks, boot prints.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, stars, glowSprite, GLSL_CRATERS, GLSL_NOISE, TONE_OUT, mergeGroup } from './lib.js';

export const meta = { name: 'The Moon', id: 'moon', chapter: 'Moons' };
const SUN = new THREE.Vector3(0.88, 0.17, 0.44).normalize();

// big craters as a fixed list (metres)
const CR = (() => { const r = rand(91), a = []; for (let i = 0; i < 260; i++) { const rad = 3 + Math.pow(r(), 3.2) * 140; const d = 15 + Math.pow(r(), 0.8) * 900; const t = r() * 6.283; if (d - rad * 1.6 < 45) continue; a.push([Math.cos(t) * d, Math.sin(t) * d, rad, 0.5 + r() * 0.6]); }
  a.push([-60, -170, 95, 1.0]); a.push([110, -320, 160, 0.8]); return a; })();
function height(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x / 260, z / 260, 0, 5) - 0.5) * 22;
  for (const [cx, cz, r, age] of CR) {
    const dd = Math.hypot(x - cx, z - cz) / r; if (dd > 2.2) continue;
    const bowl = dd < 1 ? (dd * dd - 1) * 0.42 * r * 0.5 * age : 0;
    const rim = Math.exp(-Math.pow((dd - 1) * 2.6 / (0.7 + age * 0.4), 2)) * 0.11 * r * age;
    h += bowl + rim;
  }
  h += smooth(450, 1000, d) * (fbm(x / 420, z / 420, 3, 4) * 1.2) * 240;   // rounded old highland massifs  // highland massifs on the horizon
  h += (fbm(x / 8, z / 8, 2, 4) - 0.5) * 0.5 * (1 - smooth(40, 160, d));
  return h;
}
function color(x, z, h, slope) {
  const n = fbm(x / 40, z / 40, 4, 4);
  let c = mixc(hex(0x5e5a55), hex(0x77726b), n);
  c = mixc(c, hex(0x8c8780), smooth(0.25, 0.6, slope) * 0.6);     // fresher material exposed on slopes
  for (const [cx, cz, r, age] of CR) {                              // bright ejecta rays round young craters
    if (age < 0.95) continue; const dd = Math.hypot(x - cx, z - cz) / r; if (dd > 4) continue;
    const ray = Math.pow(Math.abs(Math.sin(Math.atan2(z - cz, x - cx) * 9 + noise3(x / 30, z / 30, 1) * 3)), 6);
    c = mixc(c, hex(0xa29d95), smooth(4, 1.1, dd) * (0.35 + 0.65 * ray) * 0.6);
  }
  return c;
}
const DETAIL = /* glsl */`
${GLSL_CRATERS}
float roverX(float z){ return -6.0 + 3.0*sin(z/23.0); }
float bootPrints(vec3 wp){
  // a walking trail: alternating left and right boot prints with tread bars
  vec2 p = wp.xz - vec2(3.5 + 1.5*sin(wp.z/11.0), 0.0);
  float stepL = 0.75; float k = floor(wp.z / stepL);
  float side = mod(k, 2.0) * 2.0 - 1.0;
  vec2 c = vec2(side * 0.16, (k + 0.5) * stepL);
  vec2 q = vec2(p.x - c.x, wp.z - c.y);
  float shape = length(q / vec2(0.075, 0.15));
  float tread = 0.5 + 0.5 * sin(q.y * 140.0);
  float m = (1.0 - smoothstep(0.85, 1.0, shape)) * step(-12.0, wp.z) * step(wp.z, -1.5);
  return m * (0.6 + 0.4 * tread);
}
float tracks(vec3 wp){ float px = abs(wp.x - roverX(wp.z)); return (smoothstep(0.75, 0.82, px) - smoothstep(0.98, 1.05, px)) * (1.0 - smoothstep(-11.5, -10.0, wp.z)); }
float detailH(vec3 wp){
  float h = craterField(wp.xz * 0.25, 0.3) * 1.2 + craterField(wp.xz * 1.1 + 7.0, 0.13) * 0.28 * (0.4 + vnoise(wp*0.3)) + craterField(wp.xz * 5.0 + 3.0, 0.12) * 0.05;
  h += (fbm4(wp * 2.0) - 0.5) * 0.03;
  h -= bootPrints(wp) * 0.03;
  h -= tracks(wp) * (0.03 + 0.015 * step(0.5, fract(wp.z * 4.0)));
  return h;
}
vec3 detailC(vec3 wp, vec3 base){
  vec3 c = base * (0.86 + 0.24 * fbm4(wp * 0.6));
  float cf = craterField(wp.xz * 1.1 + 7.0, 0.13);
  c *= 1.0 + clamp(-cf * 3.0, -0.2, 0.25);
  c *= 1.0 - 0.32 * bootPrints(wp) - 0.25 * tracks(wp);     // disturbed regolith is darker
  return c;
}`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-14, eye + 3.5, -40);
  const ter = makeWarpedTerrain({ size: 2200, seg: phone ? 200 : 420, a: 0.04, height, color, rough: 1 });
  addDetail(ter.material, DETAIL, { bump: 1.2, fade: [14, 70], eps: 0.02 });
  scene.add(ter);
  scene.add(new THREE.HemisphereLight(0x1a1c22, 0x2a2826, 0.35));
  const sun = new THREE.DirectionalLight(0xffffff, 3.6); sun.position.copy(SUN).multiplyScalar(200); sun.target.position.set(-10, 0, -30); scene.add(sun.target);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -50; c.right = 50; c.top = 50; c.bottom = -50; c.far = 500; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.position.add(new THREE.Vector3(-10, 0, -30)); }
  scene.add(sun);
  const earthLight = new THREE.DirectionalLight(0x9ab4ff, 0.12); earthLight.position.set(-14, 20, -40); scene.add(earthLight);

  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  addDetail(rockMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*4.0)-0.5)*0.06 - 0.03*smoothstep(0.65, 0.72, vnoise(wp*12.0)); }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.8+0.4*fbm4(wp*3.0)); c = mix(c, vec3(0.35,0.34,0.32), smoothstep(0.5, 0.95, gN.y)*0.6); return c; }`, { bump: 1.4, fade: [8, 50], eps: 0.015, full3d: true });
  const bould = rockGeometry({ detail: phone ? 2 : 3, seed: 71, tint: hex(0x55524e), tint2: hex(0x8a857e), flat: 0.35 });
  const peb = rockGeometry({ detail: 1, seed: 72, tint: hex(0x5a5650), tint2: hex(0x8f8a83), flat: 0.25 });
  scene.add(scatter(bould, rockMat, phone ? 70 : 160, (i, r) => {
    // boulders cluster on the rim of the big crater ahead-left
    const near = r() < 0.6; const t = r() * 6.283, rad = near ? 95 * (0.9 + r() * 0.4) : 10 + r() * 300;
    const x = near ? -60 + Math.cos(t) * rad : Math.cos(t) * rad, z = near ? -170 + Math.sin(t) * rad : Math.sin(t) * rad;
    const s = 0.3 + Math.pow(r(), 3) * (near ? 5 : 2.2); return { x, y: height(x, z) - s * 0.3, z, sx: s * (1 + r() * 0.5), sy: s * (0.6 + r() * 0.4), sz: s, ry: r() * 6.3, rx: (r() - 0.5) * 0.4 };
  }, 73));
  scene.add(scatter(peb, rockMat, phone ? 700 : 2200, (i, r) => {
    const t = r() * 6.283, d = 1.2 + Math.pow(r(), 1.4) * 40; const x = Math.cos(t) * d, z = Math.sin(t) * d;
    const s = 0.02 + Math.pow(r(), 4) * 0.2; return { x, y: height(x, z) - s * 0.25, z, sx: s, sy: s * 0.7, sz: s * 1.1, ry: r() * 6.3 };
  }, 74));
  scene.add(rover(height, -7.6, -9));

  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(stars({ count: phone ? 1500 : 3500, radius: 1500, bright: 0.35 }));
  const earth = earthGlobe(SUN, 46, phone ? 64 : 128); earth.position.set(-14, 21, -40).normalize().multiplyScalar(900); earth.rotation.set(0.3, 1.9, 0.2); bgScene.add(earth);
  const sg = glowSprite(0xffffff, 120, 0.5); sg.position.copy(SUN).multiplyScalar(1400); bgScene.add(sg);
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.3, radius: 0.5, threshold: 1.8 }, exposure: 1.0 };
}

// Earth seen from far away: oceans, procedural continents, clouds, ice caps, thin blue limb, night side dark
export function earthGlobe(sun, radius, segs = 128, { lights = false } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone() } },
    vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`uniform vec3 uSun; varying vec3 vO; varying vec3 vN; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        vec3 o = normalize(vO), N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vW);
        float land = fbm(o * 2.2 + vec3(4.0)) + 0.18 * fbm(o * 9.0);
        float isLand = smoothstep(0.56, 0.58, land);
        float lat = abs(o.y);
        vec3 ocean = mix(vec3(0.01, 0.04, 0.12), vec3(0.02, 0.10, 0.20), smoothstep(0.5, 0.56, land));
        float dry = smoothstep(0.15, 0.35, lat) * (1.0 - smoothstep(0.4, 0.55, lat));
        vec3 ground = mix(vec3(0.08, 0.14, 0.05), vec3(0.42, 0.33, 0.20), dry * smoothstep(0.45, 0.6, fbm(o * 6.0)));
        ground = mix(ground, vec3(0.20, 0.18, 0.15), smoothstep(0.66, 0.75, land) * 0.6);
        vec3 c = mix(ocean, ground, isLand);
        c = mix(c, vec3(0.85, 0.88, 0.92), smoothstep(0.78, 0.86, lat));             // ice caps
        // clouds: streaky bands, swirls at mid latitudes
        vec3 q = o * 3.0; q += 0.5 * vec3(fbm4(o * 4.0), fbm4(o * 4.0 + 2.0), fbm4(o * 4.0 + 5.0));
        float cl = fbm(vec3(q.x * 1.2, q.y * 3.0, q.z * 1.2));
        float cloud = smoothstep(0.5, 0.68, cl);
        float nl = dot(N, L);
        float day = smoothstep(-0.05, 0.25, nl);
        vec3 lit = c * max(nl, 0.0) * 2.4;
        lit += vec3(1.6, 1.5, 1.4) * pow(max(dot(reflect(-L, N), V), 0.0), 60.0) * (1.0 - isLand) * (1.0 - cloud) * day;   // sun glint
        lit = mix(lit, vec3(0.95) * max(nl, 0.0) * 2.6, cloud);
        ${'%LIGHTS%'}
        float mu = max(dot(N, V), 0.0);
        lit += vec3(0.25, 0.45, 1.0) * pow(1.0 - mu, 3.0) * smoothstep(-0.25, 0.3, nl) * 1.3;  // atmosphere limb
        gl_FragColor = vec4(lit, 1.0);
        ${TONE_OUT}
      }`.replace('%LIGHTS%', lights ? `
        float city = smoothstep(0.6, 0.75, vnoise(o * 160.0)) * smoothstep(0.55, 0.7, fbm4(o * 12.0)) * isLand * (1.0 - smoothstep(0.6, 0.8, lat));
        lit += vec3(1.0, 0.6, 0.25) * city * (1.0 - day) * (1.0 - cloud * 0.7) * 1.6;` : ''),
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, segs, segs / 2), m);
}

function rover(height, x, z) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x8c8c88, metalness: 0.7, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0x9a7a38, metalness: 0.85, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xc8c6c0, roughness: 0.6 });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 2.9), frame); chassis.position.y = 0.62; g.add(chassis);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.1, 8, 20), dark); w.position.set(sx * 1.05, 0.42, sz * 1.1); w.rotation.y = Math.PI / 2; g.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10), frame); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); g.add(hub);
    const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14, 1, true, 0, Math.PI), gold); fender.rotation.z = Math.PI / 2; fender.position.set(sx * 1.05, 0.48, sz * 1.1); g.add(fender);
  }
  for (const sx of [-0.45, 0.45]) { const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), white); seat.position.set(sx, 0.75, 0.1); g.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.06), white); back.position.set(sx, 1.0, 0.38); g.add(back); }
  const console_ = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.25), gold); console_.position.set(0, 1.0, -0.6); g.add(console_);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), frame); mast.position.set(0.6, 1.25, -1.0); g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 6, 0, Math.PI * 2, 0, 1.0), white); dish.position.set(0.6, 1.85, -1.0); dish.rotation.set(-0.9, 0.5, 0); g.add(dish);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 0.5), gold); pack.position.set(0, 0.85, 1.25); g.add(pack);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, height(x, z) + 0.02, z); g.rotation.y = 0.35;
  return mergeGroup(g);
}
export { height as ground };
