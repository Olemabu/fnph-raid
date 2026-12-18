// Titan, Saturn's largest moon. Reference: the Huygens probe's surface image (rounded water-ice cobbles a few cm to
// ~15 cm on dark orange-brown sand, everything seen through thick orange haze, very dim diffuse light, no shadows to
// speak of), Huygens descent images (pale highlands cut by dark branching drainage channels, a dark lowland plain),
// and Cassini radar of the methane-ethane seas (dark, mirror-smooth liquid with low wave texture). Props are original:
// a saucer-shaped lander with a scorched heat shield and its striped parachute collapsed across the cobbles.
import * as THREE from 'three';
import { fbm, ridged, noise3, smooth, mixc, hex, rand, rockGeometry, scatter, makeWarpedTerrain, addDetail, skyDome, glowSprite, mergeGroup, GLSL_NOISE } from './lib.js';

export const meta = { name: 'Titan, methane shore', id: 'titan', chapter: 'Moons' };
const SUN = new THREE.Vector3(0.45, 0.32, -0.83).normalize();
const SEA = -1.4;                                   // liquid level
const FOG = new THREE.Color().setRGB(0.36, 0.2, 0.085);

function shore(x, z) { // >0 = land, <0 = sea; the shoreline wanders, the sea fills the left and the far middle
  return z + 24 + 10 * (fbm(x / 50, 2, 0, 4) - 0.5) + 0.18 * x;
}
function height(x, z) {
  const d = Math.hypot(x, z);
  const s = shore(x, z);
  let h = 0.9 * (fbm(x / 40, z / 40, 0, 4) - 0.5) + 0.25 * (fbm(x / 9, z / 9, 3, 3) - 0.5) + 1.6 * Math.exp(-Math.pow(d / 14, 2));
  h += SEA - 0.6 + 2.2 * smooth(-10, 25, s);                 // beach slopes under the liquid
  h -= 4 * smooth(0, -40, s);                                // basin floor
  // far shore: pale highlands with dark branching channels (negative ridged noise)
  const far = smooth(170, 300, -z) + smooth(200, 380, Math.abs(x)) * 0.6;
  const hill = Math.pow(fbm(x / 260 + 3, z / 260, 1, 5), 1.6) * 150;
  const chan = Math.pow(1 - ridged(x / 70 + 1, z / 70, 2, 5), 6) * 28;
  h += Math.min(1, far) * (hill - chan);
  return h;
}
function color(x, z, h, slope) {
  const n = fbm(x / 25, z / 25, 4, 4), m = fbm(x / 120, z / 120, 6, 3);
  let c = mixc(hex(0x3a2412), hex(0x5a3a1c), n);                 // dark organic sand
  c = mixc(c, hex(0x6e5032), smooth(0.55, 0.75, m) * 0.6);         // paler patches
  const s = shore(x, z);
  c = mixc(c, hex(0x1e140a), smooth(8, 1, s) * 0.8);                // wet band at the waterline
  const hl = smooth(170, 300, -z);
  c = mixc(c, mixc(hex(0x8a6c48), hex(0x9e8058), n), hl * smooth(10, 60, h) * 0.9);   // pale highlands
  c = mixc(c, hex(0x2a1a0e), hl * smooth(0.6, 1.0, Math.pow(1 - ridged(x / 70 + 1, z / 70, 2, 5), 6)) * 0.85);  // dark channels
  return c;
}
const DETAIL = /* glsl */`
float detailH(vec3 wp){
  float rip = sin(dot(wp.xz, vec2(0.9, 0.42)) * 3.2 + fbm4(wp*0.4)*5.0) * 0.012;              // faint wind ripples
  return (fbm4(wp*1.1)-0.5)*0.05 + (vnoise(wp*9.0)-0.5)*0.012 + rip;
}
vec3 detailC(vec3 wp, vec3 base){
  float far = smoothstep(25.0, 120.0, length(wp - cameraPosition));
  vec3 c = base * (0.86 + 0.28*mix(fbm4(wp*0.7), 0.5, far));
  float grit = smoothstep(0.7, 0.85, vnoise(wp*14.0)) * (1.0 - far);   // pale ice grit in the sand
  return mix(c, vec3(0.42, 0.36, 0.28), grit*0.35);
}`;

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0033);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  const eye = height(0, 0) + 1.7; camera.position.set(0, eye, 0); camera.lookAt(-6, eye - 1.4, -40);

  const ter = makeWarpedTerrain({ size: 2400, seg: phone ? 220 : 400, a: 0.04, height, color, rough: 0.95 });
  addDetail(ter.material, DETAIL, { bump: 1.0, fade: [10, 60], eps: 0.02 });
  scene.add(ter);
  // light: thick haze, so mostly diffuse orange from above with a weak, soft-shadowed sun
  scene.add(new THREE.HemisphereLight(0xc08048, 0x3a2410, 1.5));
  const sun = new THREE.DirectionalLight(0xffc890, 0.9); sun.position.copy(SUN).multiplyScalar(100); scene.add(sun);
  if (!phone) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.far = 300; sun.shadow.radius = 6; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; }

  // the sea: dark liquid, mirror-smooth with low swell, reflecting the haze at grazing angles
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uFog: { value: FOG }, uDen: { value: scene.fog.density }, uSun: { value: SUN } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uFog; uniform float uDen; uniform vec3 uSun; ${GLSL_NOISE}
      void main(){
        vec3 v = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float e = 0.05 * (1.0 - smoothstep(20.0, 300.0, dist));
        float h0 = fbm4(vec3(vW.xz*0.15, 0.0)), hx = fbm4(vec3((vW.xz+vec2(1.0,0.0))*0.15, 0.0)), hz = fbm4(vec3((vW.xz+vec2(0.0,1.0))*0.15, 0.0));
        float s0 = vnoise(vec3(vW.xz*vec2(1.6, 0.7), 3.0));
        vec3 n = normalize(vec3(-(hx-h0)*e*4.0 - (s0-0.5)*e, 1.0, -(hz-h0)*e*4.0));
        vec3 r = reflect(-v, n);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 sky = mix(vec3(0.36, 0.2, 0.085), vec3(0.2, 0.1, 0.04), smoothstep(0.0, 0.6, r.y));
        sky += vec3(0.4, 0.28, 0.14) * pow(max(dot(r, uSun), 0.0), 30.0);
        vec3 c = mix(vec3(0.014, 0.009, 0.005), sky * 0.75, fr);
        float f = 1.0 - exp(-pow(uDen * dist, 2.0));
        c = mix(c, uFog, f);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.position.y = SEA; scene.add(sea);

  // water-ice cobbles: rounded, pale grey-tan, half sunk in the sand; dense near the player like the Huygens view
  const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  addDetail(iceMat, /* glsl */`
    float detailH(vec3 wp){ return (fbm4(wp*6.0)-0.5)*0.02 + (vnoise(wp*28.0)-0.5)*0.006; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base*(0.85+0.3*fbm4(wp*4.0)); return mix(c, c*vec3(0.75,0.6,0.45), smoothstep(0.55,0.75,fbm4(wp*3.0))*0.35); }`,
    { bump: 1.2, fade: [4, 30], eps: 0.008, full3d: true });
  const cob = rockGeometry({ detail: 2, seed: 91, tint: hex(0x8a8274), tint2: hex(0xa49c8c), flat: 0.35 });
  const cobFar = rockGeometry({ detail: 1, seed: 96, tint: hex(0x8a8274), tint2: hex(0xa49c8c), flat: 0.35 });
  const cobBig = rockGeometry({ detail: 2, seed: 94, tint: hex(0x8a8274), tint2: hex(0xa49c8c), flat: 0.35 });
  // smooth the cobble: pull vertices toward a squashed sphere so it reads water-rounded
  { for (const cg of [cob, cobFar, cobBig]) { const p = cg.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const l = v.length(); v.multiplyScalar((0.55 + 0.45 / Math.max(l, 0.2)) ); p.setXYZ(i, v.x, v.y, v.z); } cg.computeVertexNormals(); } }
  const place = (dmin, dmax, pw, smin, smax, sp) => (i, r) => {
    const t = r() * 6.283, d = dmin + Math.pow(r(), pw) * (dmax - dmin); const x = Math.cos(t) * d, z = Math.sin(t) * d;
    if (shore(x, z) < 1.5) return null;
    const s = smin + Math.pow(r(), sp) * (smax - smin);
    return { x, y: height(x, z) - s * 0.25, z, sx: s * (1 + r() * 0.4), sy: s * (0.55 + r() * 0.3), sz: s * (0.9 + r() * 0.3), ry: r() * 6.3, rx: (r() - 0.5) * 0.3 };
  };
  scene.add(scatter(cob, iceMat, phone ? 500 : 900, place(0.8, 7, 1.3, 0.03, 0.16, 2.5), 92));
  scene.add(scatter(cobFar, iceMat, phone ? 700 : 1600, place(7, 24, 1.4, 0.03, 0.15, 2.5), 95));
  scene.add(scatter(cobBig, iceMat, phone ? 140 : 380, place(3, 40, 1.3, 0.12, 0.42, 3), 93));

  scene.add(lander(height));
  scene.add(parachute(height, phone));

  // sky: uniform orange haze, darker toward the zenith, a faint brighter patch where the sun is; no stars, no Saturn
  const bgScene = new THREE.Scene(); const bgCam = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  bgScene.add(skyDome(/* glsl */`
    uniform vec3 uSun;
    vec3 skyColor(vec3 d){
      float e = clamp(d.y, -0.2, 1.0);
      vec3 hor = vec3(0.36, 0.2, 0.085), zen = vec3(0.2, 0.1, 0.04);
      vec3 c = mix(hor, zen, smoothstep(0.0, 0.9, e));
      float mu = max(dot(d, uSun), 0.0);
      c += vec3(0.3, 0.2, 0.09) * pow(mu, 6.0) * 0.55;        // the sun is only a diffuse glow through the haze
      c += vec3(0.3, 0.24, 0.14) * pow(mu, 60.0) * 0.4;
      float layers = fbm(vec3(d.x*2.0, d.y*30.0, d.z*2.0));     // stratified haze layers
      c *= 0.95 + 0.1 * layers * smoothstep(0.03, 0.5, e);
      return mix(c, hor, 1.0 - smoothstep(-0.02, 0.1, e));
    }`, { uSun: { value: SUN } }));
  return { scene, camera, bgScene, bgCam, bloom: phone ? null : { strength: 0.25, radius: 0.5, threshold: 1.4 }, exposure: 1.15 };
}

// an original lander: flattened saucer body, charred heat shield tilted beside it, three short legs, a mast with a lamp
function lander(height) {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, metalness: 0.3, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1814, roughness: 0.8 });
  const char = new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 0.95 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x9ad8ff, emissiveIntensity: 6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 12), shell); body.scale.set(1, 0.38, 1); body.position.y = 0.55; g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 6, 40), dark); band.rotation.x = Math.PI / 2; band.position.y = 0.55; g.add(band);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 16), dark); hatch.position.y = 0.92; g.add(hatch);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.0, 6), shell); mast.position.set(0.45, 1.3, 0.1); g.add(mast);
  const lb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 6), lamp); lb.position.set(0.45, 1.82, 0.1); g.add(lb);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.08), shell); boom.position.set(-0.9, 0.85, 0.2); boom.rotation.z = 0.3; g.add(boom);
  const sens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.25, 8), dark); sens.position.set(-1.33, 1.0, 0.2); g.add(sens);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 6), dark);
    leg.position.set(Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8); leg.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(leg);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 12), dark); pad.position.set(Math.cos(a) * 0.92, -0.05, Math.sin(a) * 0.92); g.add(pad); }
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.4, 32, 8, 0, Math.PI * 2, 0, 0.6), char); shield.position.set(2.6, -0.45, -0.6); shield.rotation.set(1.25, 0.3, 0.2); g.add(shield);
  const x = 5.5, z = -13; g.position.set(x, height(x, z) + 0.05, z); g.rotation.set(0.04, -0.7, -0.05);
  const glow = new THREE.PointLight(0x9ad8ff, 3, 6, 2); glow.position.set(x + 0.2, height(x, z) + 1.9, z - 0.3);
  const m = mergeGroup(g); m.add(glow); return m;
}
// the parachute: a round, gored canopy that came down in a loose heap and was dragged out toward the lander by the wind
function parachute(height, phone) {
  const na = phone ? 96 : 160, nr = phone ? 18 : 30, G = 16;
  const geo = new THREE.PlaneGeometry(1, 1, na, nr);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const cx = -1.0, cz = -12.0, lx = 5.5, lz = -13;
  const dirx = (lx - cx), dirz = (lz - cz), dl = Math.hypot(dirx, dirz), ux = dirx / dl, uz = dirz / dl;
  const edge = [];
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) + 0.5) * Math.PI * 2, r = p.getY(i) + 0.5;        // angle round the canopy, radius 0..1
    // collapsed: the canopy is squashed into a long lobe; the side toward the lander is pulled out by the lines
    const toward = Math.cos(a);                                             // +1 = toward the lander
    const rr = r * (2.6 + 1.4 * Math.max(0, toward) + 0.5 * (fbm(a * 1.3, 2, 3, 3) - 0.5));
    const along = rr * Math.cos(a), across = rr * Math.sin(a) * (0.55 + 0.25 * fbm(a, r * 3, 5, 3));
    const x = cx + along * ux - across * uz, z = cz + along * uz + across * ux;
    const gore = Math.abs(Math.sin(a * G / 2));
    const heap = 0.55 * Math.pow(1 - r, 1.5) * (0.7 + 0.6 * fbm(a * 2, r * 2, 9, 3));       // air still trapped near the crown
    const fold = 0.16 * Math.pow(gore, 0.6) * r + 0.22 * Math.pow(ridged(along * 0.9 + 3, across * 0.9, 1, 3), 2) * (1 - 0.6 * r);
    p.setXYZ(i, x, height(x, z) + 0.05 + heap + fold, z);
    const band = Math.floor(((a / (Math.PI * 2)) * G + 0.0001)) % 2;
    const c = r > 0.86 ? hex(0x8a8070) : band ? hex(0xb05a34) : hex(0xd2c8b6);               // hem band, alternating gores
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    if (r > 0.99 && toward > 0.55 && (i % 4 === 0)) edge.push(new THREE.Vector3(x, height(x, z) + 0.1, z));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  addDetail(mat, /* glsl */`
    float detailH(vec3 wp){ return sin(wp.x*18.0+wp.z*7.0)*0.003 + (vnoise(wp*4.0)-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.82 + 0.25*fbm4(wp*2.0)); return mix(c, vec3(0.22,0.13,0.07), smoothstep(0.55,0.8,fbm4(wp*0.7))*0.5); }`, { bump: 1.0, fade: [5, 30], eps: 0.01, full3d: true });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = true;
  const ly = height(lx, lz) + 0.9, pts = [];
  for (const e of edge) pts.push(e, new THREE.Vector3(lx - 0.6, ly - 0.2, lz + 0.1));
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x5a4c3c }));
  const g = new THREE.Group(); g.add(m); g.add(lines); return g;
}
export { height as ground };
