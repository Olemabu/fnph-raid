// Shared vegetation kit for the forest panoramas: canvas leaf textures, trunks with buttress roots, foliage clumps
// built from alpha-tested leaf cards, fern fronds, hanging vines and light shafts. Everything instanced or merged so
// each kind of plant costs one draw (plus its shadow pass).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, noise3, fbm, smooth, addDetail, GLSL_NOISE } from './lib.js';

export function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; return t;
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// a cluster of broad leaves on a transparent card (tropical: long ovate leaves with drip tips and a pale midrib)
export function leafClusterTex({ seed = 1, hue = 105, n = 34, size = 512, kind = 'broad', sat = 35, light = 18 } = {}) {
  const r = rand(seed);
  return canvasTex(size, size, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const cx = w * (0.15 + r() * 0.7), cy = h * (0.15 + r() * 0.7), a = r() * 6.283;
      const L = w * (kind === 'needle' ? 0.12 + r() * 0.08 : 0.14 + r() * 0.12), W = L * (kind === 'needle' ? 0.08 : 0.32 + r() * 0.12);
      const l = light + r() * 22, s = sat + r() * 30, hh = hue + (r() - 0.5) * 22;
      g.save(); g.translate(cx, cy); g.rotate(a);
      if (kind === 'needle') {   // a spray of needles along a twig
        g.strokeStyle = hsl(hh, s, l * 0.7); g.lineWidth = 2; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke();
        for (let k = -10; k <= 10; k++) { const x = (k / 10) * L; g.strokeStyle = hsl(hh, s, l + r() * 10); g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + W * 2, -W * 6); g.stroke(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + W * 2, W * 6); g.stroke(); }
      } else {
        const grd = g.createLinearGradient(0, -W, 0, W); grd.addColorStop(0, hsl(hh, s, l * 0.75)); grd.addColorStop(0.5, hsl(hh, s, l + 6)); grd.addColorStop(1, hsl(hh, s, l * 0.7));
        g.fillStyle = grd; g.beginPath(); g.moveTo(-L, 0);
        g.bezierCurveTo(-L * 0.5, -W * 1.2, L * 0.5, -W * 1.1, L * 1.15, 0);       // drip tip
        g.bezierCurveTo(L * 0.5, W * 1.1, -L * 0.5, W * 1.2, -L, 0); g.fill();
        g.strokeStyle = hsl(hh, s * 0.6, l + 18, 0.7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 1.05, 0); g.stroke();
        g.strokeStyle = hsl(hh, s * 0.6, l + 10, 0.35); g.lineWidth = 1;
        for (let k = -3; k <= 3; k++) { const x = k * L * 0.25; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + L * 0.2, -W * 0.8); g.moveTo(x, 0); g.lineTo(x + L * 0.2, W * 0.8); g.stroke(); }
      }
      g.restore();
    }
  });
}
// a fern frond: rachis with paired pinnae tapering to the tip
export function frondTex({ seed = 2, hue = 100 } = {}) {
  const r = rand(seed);
  return canvasTex(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = hsl(hue, 30, 22); g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 4); g.stroke();
    for (let y = h - 30; y > 10; y -= 9) { const t = 1 - y / h, L = w * 0.46 * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.1)) + 4;
      for (const s of [-1, 1]) { g.fillStyle = hsl(hue + (r() - 0.5) * 12, 40 + r() * 15, 24 + r() * 12); g.beginPath(); g.ellipse(w / 2 + s * L / 2, y - 3, L / 2, 4.2, s * -0.35, 0, 6.283); g.fill(); } }
  });
}

// a trunk: tapered cylinder, height 1, base radius 1, with buttress flanges or plain; slight bend
export function trunkGeometry({ seg = 10, rings = 18, buttress = 0.0, flare = 0.0, taper = 0.45, bend = 0.04, seed = 1 } = {}) {
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rings, true); g.translate(0, 0.5, 0);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const y = v.y, a = Math.atan2(v.z, v.x);
    let rr = 1 - (1 - taper) * y;
    const base = Math.pow(Math.max(0, 1 - y / 0.06), 2.2), plank = Math.pow(Math.max(0, 1 - y / 0.1), 2.4);
    const fin = Math.pow(Math.max(0, Math.cos(a * 5 + seed + 0.5 * Math.sin(a * 3 + seed))), 22);   // thin, irregularly spaced fins
    rr *= 1 + flare * base + buttress * plank * fin * 3.2;
    rr *= 1 + 0.06 * (noise3(Math.cos(a) * 2 + seed, y * 8, Math.sin(a) * 2) - 0.5);
    p.setXYZ(i, Math.cos(a) * rr + bend * Math.sin(y * 3 + seed) * y * 8, y, Math.sin(a) * rr + bend * Math.cos(y * 2.3 + seed) * y * 6);
  }
  g.computeVertexNormals(); return g;
}
// bark: vertical fissures, a moss side, lichen spots
export function barkMaterial({ color = 0x5a4a3a, moss = 0.5, fissure = 1.0, mossColor = [0.12, 0.2, 0.05], lichen = 0.3 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  addDetail(m, /* glsl */`
    float detailH(vec3 wp){ float a = atan(wp.z, wp.x);
      float f = abs(fbm4(vec3(wp.x*2.0, wp.y*0.25, wp.z*2.0)) - 0.5);
      return -(1.0 - smoothstep(0.0, 0.08, f)) * 0.05 * ${fissure.toFixed(2)} + (vnoise(wp*vec3(4.0,1.0,4.0))-0.5)*0.02; }
    vec3 detailC(vec3 wp, vec3 base){
      vec3 c = base * (0.7 + 0.5*fbm4(wp*vec3(3.0, 0.6, 3.0)));
      float f = abs(fbm4(vec3(wp.x*2.0, wp.y*0.25, wp.z*2.0)) - 0.5); c *= 0.6 + 0.4*smoothstep(0.0, 0.08, f);
      float mz = smoothstep(0.35, 0.7, fbm4(wp*0.6) + gN.z*0.2 - gN.x*0.1) * ${moss.toFixed(2)} * (1.0 - smoothstep(4.0, 18.0, wp.y));
      c = mix(c, vec3(${mossColor.map(x => x.toFixed(3)).join(',')}) * (0.7 + 0.6*vnoise(wp*12.0)), mz);
      c = mix(c, vec3(0.45, 0.48, 0.38), smoothstep(0.78, 0.86, vnoise(wp*3.0)) * ${lichen.toFixed(2)});
      return c; }`, { bump: 1.4, fade: [6, 40], eps: 0.02, full3d: true });
  return m;
}
// a foliage clump: n leaf cards scattered over a squashed sphere, facing outward; unit radius
export function clumpGeometry({ n = 36, seed = 3, flat = 0.6, card = 0.9 } = {}) {
  const r = rand(seed), parts = [];
  for (let i = 0; i < n; i++) {
    const q = new THREE.PlaneGeometry(card, card);
    const u = r() * 2 - 1, th = r() * 6.283, s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(th), u * flat + 0.2, s * Math.sin(th)).normalize();
    const pos = dir.clone().multiplyScalar(0.55 + r() * 0.45);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0));
    m.multiply(new THREE.Matrix4().makeRotationZ(r() * 6.283)); m.multiply(new THREE.Matrix4().makeRotationX((r() - 0.5) * 1.2));
    m.setPosition(pos); q.applyMatrix4(m);
    const nrm = q.attributes.normal; for (let k = 0; k < nrm.count; k++) nrm.setXYZ(k, dir.x * 0.6 + nrm.getX(k) * 0.4, dir.y * 0.6 + nrm.getY(k) * 0.4 + 0.15, dir.z * 0.6 + nrm.getZ(k) * 0.4);
    parts.push(q);
  }
  return mergeGeometries(parts);
}
export function leafMaterial(tex, { tint = 0xffffff, translucency = 0.12 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, color: tint, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65 });
  m.emissive = new THREE.Color(0x203810); m.emissiveIntensity = translucency;     // light passing through leaves
  return m;
}
// a fern: k fronds arching out from the centre, each a curved strip with a frond texture
export function fernGeometry({ k = 9, seed = 5, len = 1.0, arch = 0.55 } = {}) {
  const r = rand(seed), parts = [];
  for (let i = 0; i < k; i++) {
    const g = new THREE.PlaneGeometry(0.28, len, 1, 8); g.translate(0, len / 2, 0);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const y = p.getY(j) / len; p.setXYZ(j, p.getX(j), Math.sin(y * 1.4) * len * 0.6, -(1 - Math.cos(y * 1.6)) * len * arch - y * len * 0.25); }
    const a = (i / k) * 6.283 + r() * 0.4; g.rotateY(a); g.computeVertexNormals();
    const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, n.getX(j) * 0.3, 1, n.getZ(j) * 0.3);
    parts.push(g);
  }
  return mergeGeometries(parts);
}
// hanging vines: tubes from (x,top,z) sagging down
export function vinesGeometry(list, { radius = 0.05 } = {}) {
  const parts = list.map(([x0, y0, z0, x1, y1, z1, sag]) => {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * sag, z0 + (z1 - z0) * t)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, radius, 5, false);
  });
  return mergeGeometries(parts);
}
// soft light shafts: long additive slabs, brightest in the middle, fading at the ends
export function lightShafts(list, color = 0xfff0c0, strength = 0.12) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uS: { value: strength } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uS; varying vec2 vU; varying vec3 vW; ${GLSL_NOISE}
      void main(){ float across = 1.0 - smoothstep(0.0, 0.5, abs(vU.x - 0.5)); float along = smoothstep(0.0, 0.25, vU.y) * (1.0 - smoothstep(0.7, 1.0, vU.y));
        float dust = 0.75 + 0.25 * vnoise(vW * 0.8);
        float a = across * across * along * dust * uS * (1.0 - smoothstep(10.0, 90.0, length(cameraPosition - vW)) * 0.6);
        gl_FragColor = vec4(uC * a, 1.0); }`,
  });
  const parts = list.map(([x, y, z, w, len, dir]) => { const g = new THREE.PlaneGeometry(w, len); g.translate(0, -len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize()); g.applyQuaternion(q); g.translate(x, y, z); return g; });
  const shafts = new THREE.Mesh(mergeGeometries(parts), m); shafts.renderOrder = 5; return shafts;
}
// place instanced copies of a geometry with explicit matrices from a list of {x,y,z,s,sy,ry,rx,rz}
export function instances(geom, mat, list, { shadow = true, color = null } = {}) {
  const im = new THREE.InstancedMesh(geom, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
  list.forEach((o, i) => { e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e); s.set(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.sx ?? o.s); t.set(o.x, o.y, o.z); m.compose(t, q, s); im.setMatrixAt(i, m);
    if (color) im.setColorAt(i, color(o, i)); });
  im.castShadow = shadow; im.receiveShadow = true; return im;
}

// a spruce or fir branch seen from above: woody axis, side twigs angled forward, short dense needles; tip at the top
export function firBranchTex({ seed = 21, hue = 135, light = 20 } = {}) {
  const r = rand(seed);
  return canvasTex(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); const cx = w / 2;
    const needles = (x0, y0, x1, y1, len, n) => { for (let k = 0; k < n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      for (const s of [-1, 1]) { const a = Math.atan2(y1 - y0, x1 - x0) + s * (0.9 + r() * 0.5); g.strokeStyle = hsl(hue + (r() - 0.5) * 14, 30 + r() * 20, light + r() * 12);
        g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); } } };
    g.strokeStyle = hsl(25, 35, 22); g.lineWidth = 5; g.beginPath(); g.moveTo(cx, h); g.lineTo(cx, 8); g.stroke();
    needles(cx, h, cx, 8, 9, 120);
    for (let y = h - 30; y > 30; y -= 22 + r() * 10) { const t = 1 - y / h, L = (w * 0.47) * Math.min(1, (1 - t) * 1.25) * (0.75 + r() * 0.25);
      for (const s of [-1, 1]) { const x1 = cx + s * L, y1 = y - L * 0.55; g.strokeStyle = hsl(25, 30, 20); g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx, y); g.lineTo(x1, y1); g.stroke();
        needles(cx, y, x1, y1, 7 + r() * 3, Math.floor(L / 3)); } }
  });
}
// a conifer: whorls of drooping branch cards round a vertical axis, longest at the bottom; height 1, unit-free radius
export function coniferGeometry({ tiers = 13, per = 7, segs = 3, radius = 0.24, droop = 0.35, seed = 5, flat = 0 } = {}) {
  const r = rand(seed), pos = [], nrm = [], uv = [], idx = [];
  const card = (y0, a, L, wid) => {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, base = pos.length / 3;
    for (let i = 0; i <= segs; i++) { const s = i / segs, rr = s * L, yy = y0 - droop * L * Math.pow(s, 1.5) + 0.25 * droop * L * Math.pow(s, 5);
      const ww = wid * (1 - 0.35 * s);
      for (const u of [0, 1]) { const o = (u - 0.5) * ww; pos.push(dx * rr + px * o, yy, dz * rr + pz * o); nrm.push(dx * 0.35, 1, dz * 0.35); uv.push(u, s); } }
    for (let i = 0; i < segs; i++) { const a0 = base + i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  };
  for (let i = 0; i < tiers; i++) { const t = i / tiers, y = 0.1 + t * 0.86, L = radius * Math.pow(1 - t, 0.95) * (flat ? 1.2 : 1) + 0.025;
    const n = Math.max(3, Math.round(per * (1 - t * 0.45))), off = r() * 6.283;
    for (let k = 0; k < n; k++) card(y + (r() - 0.5) * 0.02, off + (k / n) * 6.283 + (r() - 0.5) * 0.4, L * (0.85 + r() * 0.3), L * 0.95); }
  for (let k = 0; k < 3; k++) card(0.94, k * 2.09, 0.05, 0.05);                       // leader
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.normalizeNormals(); return g;
}
