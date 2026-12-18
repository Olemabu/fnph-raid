// FNPH Raid panorama library: shared noise, terrain, rocks, sky and frame setup.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- seeded random + CPU noise ----------
export function rand(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; };
}
function h3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
const sm = t => t * t * (3 - 2 * t);
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
  const L = (a, b, t) => a + (b - a) * t;
  return L(
    L(L(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), L(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy),
    L(L(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), L(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}
export function fbm(x, y, z = 0, oct = 5, lac = 2.03, gain = 0.5) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); n += a; x = x * lac + 5.3; y = y * lac + 1.7; z = z * lac + 9.1; a *= gain; }
  return s / n;
}
export function ridged(x, y, z = 0, oct = 5) {
  let a = 0.5, s = 0, n = 0, w = 1;
  for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise3(x, y, z) * 2 - 1); v *= v * w; w = Math.min(1, v * 2); s += a * v; n += a; x = x * 2.1 + 3.1; y = y * 2.1 + 7.7; z = z * 2.1; a *= 0.5; }
  return s / n;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // linear

// ---------- GLSL noise chunk ----------
export const GLSL_NOISE = /* glsl */`
float hash13(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<6;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
float fbm4(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
float stp(float a, float b, float x){ return smoothstep(a, b, x); }          // a < b only (swiftshader)
float istp(float a, float b, float x){ return 1.0 - smoothstep(a, b, x); }  // falling edge
`;
export const TONE_OUT = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;

// ---------- terrain ----------
// height(x,z) -> metres; color(x,z,h,slope,nrm) -> linear rgb
export function makeTerrain({ size = 800, seg = 256, height, color, rough = 0.95, metal = 0 }) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = color(p.getX(i), p.getZ(i), p.getY(i), 1 - n.getY(i), n);
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = false;
  return mesh;
}

// ---------- rocks ----------
// A lumpy rock with strata / facets, flattened base. vertex colours from a base tint + noise.
export function rockGeometry({ detail = 3, seed = 1, facet = 0.0, strata = 0, tint = [0.3, 0.25, 0.2], tint2 = null, flat = 0.35 }) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let d = 1 + 0.38 * (fbm(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3, 4) - 0.5) * 2 + 0.08 * (noise3(v.x * 6 + seed, v.y * 6, v.z * 6) - 0.5);
    if (facet > 0) { // wind-cut facets: quantise along a few planes
      const f = Math.max(v.x * 0.8 + v.y * 0.35 + v.z * 0.5, -v.x * 0.5 + v.y * 0.3 + v.z * 0.8, v.y * 0.9 - v.x * 0.3);
      d -= facet * Math.max(0, f - 0.5);
      d -= 0.06 * Math.abs(Math.sin((v.x * 0.8 + v.z * 0.6) * 9 + noise3(v.x * 3, v.y * 3, v.z * 3) * 3)) * facet; // wind flutes
    }
    v.multiplyScalar(d);
    if (strata > 0) v.y += strata * Math.sin(v.y * 22.0) * 0.02;
    if (v.y < -flat) v.y = -flat + (v.y + flat) * 0.15;
    p.setXYZ(i, v.x, v.y, v.z);
    const k = fbm(v.x * 3 + seed, v.y * 3, v.z * 3, 3);
    let c = mixc(tint, tint2 || tint, smooth(0.35, 0.65, k));
    if (strata > 0) { const b = 0.85 + 0.25 * Math.sin(v.y * 22.0 + k * 3); c = c.map(x => x * b); }
    const ao = 0.55 + 0.45 * smooth(-flat, 0.4, v.y);
    col[i * 3] = c[0] * ao; col[i * 3 + 1] = c[1] * ao; col[i * 3 + 2] = c[2] * ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
// place: (i, r) -> {x,y,z, sx,sy,sz, ry, rx?} or null
export function scatter(geom, mat, count, place, seed = 3) {
  const r = rand(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
  const list = [];
  for (let i = 0; i < count; i++) { const o = place(i, r); if (o) list.push(o); }
  const im = new THREE.InstancedMesh(geom, mat, list.length);
  list.forEach((o, i) => {
    e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
    s.set(o.sx, o.sy ?? o.sx, o.sz ?? o.sx); t.set(o.x, o.y, o.z);
    m.compose(t, q, s); im.setMatrixAt(i, m);
  });
  im.castShadow = true; im.receiveShadow = true;
  return im;
}

// ---------- star field (points, 1 draw) ----------
export function stars({ count = 6000, radius = 900, seed = 9, size = 2.2, band = null, bright = 1 }) {
  const r = rand(seed), pos = new Float32Array(count * 3), col = new Float32Array(count * 3), sz = new Float32Array(count);
  const temps = [[0.62, 0.72, 1.0], [0.8, 0.86, 1.0], [1.0, 0.97, 0.92], [1.0, 0.86, 0.62], [1.0, 0.7, 0.45]];
  for (let i = 0; i < count; i++) {
    let x, y, z;
    do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1 || x * x + y * y + z * z < 0.01);
    if (band && r() < band.share) { // concentrate along a galactic band
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
      const d = x * band.n[0] + y * band.n[1] + z * band.n[2];
      x -= band.n[0] * d * 0.85; y -= band.n[1] * d * 0.85; z -= band.n[2] * d * 0.85;
    }
    const l = Math.hypot(x, y, z);
    pos[i * 3] = x / l * radius; pos[i * 3 + 1] = y / l * radius; pos[i * 3 + 2] = z / l * radius;
    const c = temps[Math.min(4, Math.floor(Math.pow(r(), 1.6) * 5))];
    const mag = Math.pow(r(), 7.0);
    const b = (0.25 + 3.2 * mag) * bright;
    col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    sz[i] = size * (0.6 + 2.2 * mag);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; void main(){ vC=color; gl_PointSize=size; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); float a=exp(-r*r*18.0); gl_FragColor=vec4(vC*a, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -5;
  return pts;
}

// ---------- glow sprite (sun / star / lights) ----------
export function glowSprite(color, scale, spikes = 0) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uSpikes: { value: spikes } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uC; uniform float uSpikes; varying vec2 vUv;
      void main(){ vec2 d=(vUv-0.5)*2.0; float r=length(d);
        float core = exp(-r*r*900.0)*30.0 + exp(-r*16.0)*0.9 + exp(-r*5.0)*0.18;
        float sp = 0.0;
        if(uSpikes>0.0){ sp = exp(-abs(d.x)*260.0)*exp(-abs(d.y)*3.4) + exp(-abs(d.y)*260.0)*exp(-abs(d.x)*3.4);
          vec2 e=vec2(d.x+d.y, d.x-d.y)*0.7071; sp += 0.35*(exp(-abs(e.x)*300.0)*exp(-abs(e.y)*6.0)+exp(-abs(e.y)*300.0)*exp(-abs(e.x)*6.0)); }
        float a = (core + sp*uSpikes) * (1.0 - smoothstep(0.85, 1.0, r));
        gl_FragColor = vec4(uC*a, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, depthTest: true,
  });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); s.scale.setScalar(scale);
  s.onBeforeRender = (r, sc, cam) => s.quaternion.copy(cam.quaternion);
  s.frustumCulled = false;
  return s;
}

// ---------- dust / particle motes ----------
export function motes({ count = 800, box = [60, 20, 60], center = [0, 8, 0], color = 0xffffff, size = 2, opacity = 0.5, seed = 4, additive = true }) {
  const r = rand(seed), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { pos[i * 3] = center[0] + (r() - 0.5) * box[0]; pos[i * 3 + 1] = center[1] + (r() - 0.5) * box[1]; pos[i * 3 + 2] = center[2] + (r() - 0.5) * box[2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

// ---------- frame: background layer + foreground layer + bloom ----------
export function makeFrame(renderer, { bgScene, bgCam, scene, camera, bloom = null, exposure = 1 }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const size = renderer.getSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: bloom ? 4 : 0 });
  const composer = new EffectComposer(renderer, rt);
  if (bgScene) composer.addPass(new RenderPass(bgScene, bgCam));
  const fg = new RenderPass(scene, camera);
  if (bgScene) { fg.clear = false; fg.clearDepth = true; }
  composer.addPass(fg);
  if (bloom) composer.addPass(new UnrealBloomPass(size, bloom.strength, bloom.radius, bloom.threshold));
  composer.addPass(new OutputPass());
  return {
    render() {
      if (bgCam) { bgCam.quaternion.copy(camera.quaternion); bgCam.fov = camera.fov; bgCam.aspect = camera.aspect; bgCam.updateProjectionMatrix(); }
      renderer.info.autoReset = false; renderer.info.reset();
      composer.render();
      const calls = renderer.info.render.calls, tris = renderer.info.render.triangles;
      return { calls, tris };
    },
  };
}

// count draws and triangles of the scene layers alone (no post)
export function sceneCost(renderer, layers) {
  renderer.info.autoReset = false; renderer.info.reset();
  const rt = new THREE.WebGLRenderTarget(64, 64);
  renderer.setRenderTarget(rt);
  for (const [s, c] of layers) if (s) renderer.render(s, c);
  renderer.setRenderTarget(null); rt.dispose();
  return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
}

export function sunLight(scene, dir, color, intensity, { shadow = false, extent = 60, mapSize = 2048, target = [0, 0, 0] } = {}) {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(target[0] + dir[0] * 200, target[1] + dir[1] * 200, target[2] + dir[2] * 200);
  l.target.position.set(...target); scene.add(l.target);
  if (shadow) {
    l.castShadow = true; l.shadow.mapSize.set(mapSize, mapSize);
    const c = l.shadow.camera; c.left = -extent; c.right = extent; c.top = extent; c.bottom = -extent; c.near = 1; c.far = 500;
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.04;
  }
  scene.add(l); return l;
}

// ---------- per-pixel ground detail for MeshStandardMaterial ----------
// glsl must define:  float detailH(vec3 wp);  vec3 detailC(vec3 wp, vec3 base);
// bump = strength of normal perturbation; fade = [near, far] distance where detail fades out
export function addDetail(material, glsl, { bump = 1.0, fade = [25, 90], eps = 0.04, full3d = false } = {}) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uBump = { value: bump };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef USE_INSTANCING\nvWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nuniform float uBump;\nvec3 gN;\n${GLSL_NOISE}\n${glsl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n gN = normalize(cross(dFdx(vWP), dFdy(vWP))); if (gN.y < 0.0 && ${full3d ? 'false' : 'true'}) gN = -gN;\n diffuseColor.rgb = detailC(vWP, diffuseColor.rgb);`)
      .replace('#include <emissivemap_fragment>', glsl.includes('detailE') ? '#include <emissivemap_fragment>\n totalEmissiveRadiance += detailE(vWP);' : '#include <emissivemap_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float dCam = length(vWP - cameraPosition);
          float k = uBump * (1.0 - smoothstep(${fade[0].toFixed(1)}, ${fade[1].toFixed(1)}, dCam));
          if (k > 0.001) {
            float e = ${eps.toFixed(3)} * (1.0 + dCam * 0.02);
            float h0 = detailH(vWP), hx = detailH(vWP + vec3(e,0.0,0.0)), hz = detailH(vWP + vec3(0.0,0.0,e));
            ${full3d ? 'float hy = detailH(vWP + vec3(0.0,e,0.0)); vec3 gW = vec3((hx-h0)/e, (hy-h0)/e, (hz-h0)/e);' : 'vec3 gW = vec3((hx - h0) / e, 0.0, (hz - h0) / e);'}
            vec3 gV = (viewMatrix * vec4(gW, 0.0)).xyz;
            ${full3d ? 'gV -= normal * dot(gV, normal);' : ''}
            normal = normalize(normal - gV * k);
          }
        }`);
  };
  material.customProgramCacheKey = () => 'detail' + glsl.length + (full3d ? 'f' : '');
  return material;
}

// grid warped so vertices crowd near the centre (fine detail under the player, coarse at the horizon)
export function makeWarpedTerrain({ size = 1600, seg = 384, a = 0.05, height, color, rough = 0.95, center = [0, 0] }) {
  const g = new THREE.PlaneGeometry(2, 2, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, S = size / 2;
  const w = u => S * (a * u + (1 - a) * u * u * u);
  for (let i = 0; i < p.count; i++) {
    const x = w(p.getX(i)) + center[0], z = w(p.getZ(i)) + center[1];
    p.setXYZ(i, x, height(x, z), z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = color(p.getX(i), p.getZ(i), p.getY(i), 1 - n.getY(i));
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
  return mesh;
}

// sky dome in a background scene: glsl defines vec3 skyColor(vec3 dir)
export function skyDome(glsl, uniforms = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir;\n${GLSL_NOISE}\n${glsl}\nvoid main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);\n${TONE_OUT}\n}`,
    side: THREE.BackSide, depthWrite: false, toneMapped: true,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), m); s.frustumCulled = false; s.renderOrder = -10;
  return s;
}

// GLSL crater field for detail shaders: returns height offset from a jittered grid of craters (bowl + raised rim)
export const GLSL_CRATERS = /* glsl */`
float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float craterField(vec2 p, float density){
  vec2 c = floor(p); float h = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = c + vec2(float(i), float(j));
    float r0 = h12(cell);
    if (r0 > density) continue;
    vec2 ctr = cell + vec2(h12(cell + 3.1), h12(cell + 7.7));
    float rad = 0.12 + 0.38 * pow(h12(cell + 1.9), 2.0);
    float d = length(p - ctr) / rad;
    float age = 0.35 + 0.65 * h12(cell + 5.3);
    float bowl = (d * d - 1.0) * 0.35 * age * (1.0 - smoothstep(0.85, 1.0, d));
    float rim = exp(-pow((d - 1.0) * 3.2 * (1.6 - age * 0.6), 2.0)) * 0.12 * age;
    float ejecta = exp(-(d - 1.0) * 2.0) * 0.03 * smoothstep(1.0, 1.2, d);
    h += (bowl + rim + ejecta) * rad;
  }
  return h;
}`;

// merge a prop group into one mesh per material (fewer draws); lights and non-mesh children are kept
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function mergeGroup(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(), keep = [];
  group.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh) {
      let g = o.geometry.clone(); if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
    } else if (o !== group && (o.isLight || o.isPoints || o.isSprite)) keep.push(o);
  });
  const out = new THREE.Group();
  out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale);
  for (const [mat, gs] of byMat) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = true; m.receiveShadow = true; out.add(m); }
  for (const k of keep) { const w = new THREE.Vector3(); k.getWorldPosition(w); k.parent.remove(k); k.position.copy(w.applyMatrix4(inv)); out.add(k); }
  return out;
}
