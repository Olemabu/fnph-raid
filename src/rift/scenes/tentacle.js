// FNPH Raid — procedural tentacles (three.js r150+)
// One InstancedMesh draws every tentacle of every creature: 1 draw call total.
// All motion runs in the vertex shader (no bones, no CPU skinning).
//
// Motion model (agreed with Mythos in #claude-mythos):
//   * weighted base: the first ~10% barely moves, so the tentacle hangs from real mass
//   * mid flex leads: a travelling wave starts mid-length and grows toward the tip
//   * tip curl: the last ~40% curls inward and slowly "breathes"
//   * hit recoil: a pulse travels base -> tip along the tentacle, it does not shake the body
//
// Surface (reference board v1): pale-to-dark flesh gradient with mottling, roughness that
// follows the same breakup, suckers on the inner (curl) side, a rim/wrap term for a
// thin-flesh subsurface look, faint emissive veins, and an oily clearcoat on the high tier.
//
// Usage:
//   import { TentacleSet } from './tentacle.js';
//   const tentacles = new TentacleSet({ count: 6, quality: 'phone' });   // or 'high'
//   scene.add(tentacles.mesh);
//   tentacles.arrangeUnderBody(0, 6, { radius: 0.35, spread: 0.55, length: 1.6 });
//   // each frame, if the creature moves:
//   tentacles.followParent(0, 6, wraith.matrixWorld);
//   tentacles.update(clock.elapsedTime);
//   // on a hit:
//   tentacles.hit(0, 6, clock.elapsedTime, shotDirectionWorld);

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Geometry: a tapered tube along +Y from y=0 (base) to y=length (tip), closed tip.
// ---------------------------------------------------------------------------
export function createTentacleGeometry(opts = {}) {
  const {
    length = 1.6,
    baseRadius = 0.16,
    tipRadius = 0.012,
    lengthSegments = 20, // fewer rings show as kinks once the tip curls
    radialSegments = 8,
    taperPower = 0.75,   // <1 keeps the base fat for longer, then thins (heavier look)
  } = opts;

  const ringStride = radialSegments + 1;
  const ringVerts = (lengthSegments + 1) * ringStride;
  const total = ringVerts + 2; // + tip and base centre vertices

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const aT = new Float32Array(total);

  const radiusAt = (t) => tipRadius + (baseRadius - tipRadius) * Math.pow(1 - t, taperPower);
  const dy = length / lengthSegments;

  let v = 0;
  for (let i = 0; i <= lengthSegments; i++) {
    const t = i / lengthSegments;
    const r = radiusAt(t);
    // slope of the radius along y, for correct normals on a cone-like tube
    const r0 = radiusAt(Math.max(t - 1 / lengthSegments, 0));
    const r1 = radiusAt(Math.min(t + 1 / lengthSegments, 1));
    const drdy = (r1 - r0) / ((i === 0 || i === lengthSegments ? 1 : 2) * dy);
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const cx = Math.cos(a), sz = Math.sin(a);
      position[v * 3] = cx * r;
      position[v * 3 + 1] = t * length;
      position[v * 3 + 2] = sz * r;
      const n = new THREE.Vector3(cx, -drdy, sz).normalize();
      normal[v * 3] = n.x; normal[v * 3 + 1] = n.y; normal[v * 3 + 2] = n.z;
      uv[v * 2] = j / radialSegments;
      uv[v * 2 + 1] = t;
      aT[v] = t;
      v++;
    }
  }
  // closed tip
  position[v * 3] = 0; position[v * 3 + 1] = length + tipRadius; position[v * 3 + 2] = 0;
  normal[v * 3] = 0; normal[v * 3 + 1] = 1; normal[v * 3 + 2] = 0;
  uv[v * 2] = 0.5; uv[v * 2 + 1] = 1;
  aT[v] = 1;
  const tipIndex = v;
  v++;
  // base centre vertex
  position[v * 3] = 0; position[v * 3 + 1] = 0; position[v * 3 + 2] = 0;
  normal[v * 3] = 0; normal[v * 3 + 1] = -1; normal[v * 3 + 2] = 0;
  uv[v * 2] = 0.5; uv[v * 2 + 1] = 0;
  aT[v] = 0;
  const baseIndex = v;

  const index = [];
  for (let i = 0; i < lengthSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = b + 1;
      const d = a + 1;
      index.push(a, b, d, b, c, d);
    }
  }
  const last = lengthSegments * ringStride;
  for (let j = 0; j < radialSegments; j++) index.push(last + j, tipIndex, last + j + 1);

  // closed base (hidden inside the body, but never an open tube if it peeks out)
  for (let j = 0; j < radialSegments; j++) index.push(j + 1, baseIndex, j);

  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  // generous bounds: the shader bends the tube up to ~0.6 * length sideways
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, length * 0.5, 0), length * 1.1);
  g.boundingBox = new THREE.Box3(
    new THREE.Vector3(-length * 0.7, -length * 0.1, -length * 0.7),
    new THREE.Vector3(length * 0.7, length * 1.1, length * 0.7));
  g.userData.length = length;
  return g;
}

// ---------------------------------------------------------------------------
// Shader code
// ---------------------------------------------------------------------------
const VERT_HEADER = /* glsl */`
attribute float aT;
attribute float aPhase;
attribute float aHitTime;
attribute vec2 aRecoilDir;
attribute float aAmpScale;
uniform float uTime;
uniform float uLength;
uniform float uWaveAmp;
uniform float uWaveFreq;
uniform float uWaveSpeed;
uniform float uCurl;
uniform float uRecoilAmp;
uniform float uRecoilSpeed;
uniform float uRecoilDecay;
uniform float uSuckerDepth;
varying float vT;
varying float vAround;
varying float vInner;

// Centre line of the bent tentacle at parameter t (0 base .. 1 tip), local space.
vec3 tentacleCentre(float t) {
  float w = smoothstep(0.06, 0.9, t);            // weighted base: ~no motion at the root
  float w2 = w * w;                              // mid flexes before the tip takes over
  float phase = aPhase - uTime * uWaveSpeed;
  float lag = t * uWaveFreq * 6.2831853;         // wave travels root -> tip
  float amp = uWaveAmp * aAmpScale * uLength;
  float sx = sin(phase + lag) * amp * w2;
  float sz = sin(phase * 0.73 + lag * 0.8 + 1.7) * amp * 0.6 * w2;

  // tip curl toward local +X (the inner side), slow breathing
  float curlW = smoothstep(0.55, 1.0, t);
  curlW *= curlW;
  float curlVar = 0.55 + 0.9 * fract(aPhase * 1.37);           // each tentacle curls its own amount
  float curlAng = (fract(aPhase * 2.11) - 0.5) * 1.2;           // ...and a little to its own side
  float curl = uCurl * curlVar * (0.65 + 0.35 * sin(uTime * (0.7 + 0.4 * fract(aPhase)) + aPhase)) * curlW * uLength * 0.35;
  // tips flutter on their own, faster than the body wave
  float flutterW = smoothstep(0.7, 1.0, t);
  float fl = sin(uTime * 4.3 + aPhase * 3.1 + t * 9.0) * 0.045 * uLength * flutterW;

  // hit recoil: a pulse that runs from root to tip, then dies away
  float since = uTime - aHitTime;
  float rec = 0.0;
  if (since >= 0.0 && since < 2.5) {
    float front = since * uRecoilSpeed;
    float d = (t - front) * 3.2;            // wide pulse: a wave of muscle, not a kink
    rec = exp(-d * d) * exp(-since * uRecoilDecay) * uRecoilAmp * uLength * smoothstep(0.0, 0.15, t);
  }

  float side2 = sx * sx + sz * sz;
  float y = t * uLength - 0.5 * side2 / max(uLength, 1e-3) - curl * 0.35 * curlW; // approx. length keeping
  vec2 cd = vec2(cos(curlAng), sin(curlAng));
  return vec3(sx + curl * cd.x + aRecoilDir.x * rec + fl, y, sz + curl * cd.y + aRecoilDir.y * rec - fl * 0.6);
}

mat3 rotateYTo(vec3 dir) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 ax = cross(up, dir);
  float s = length(ax);
  float c = dot(up, dir);
  if (s < 1e-4) return mat3(1.0);
  ax /= s;
  float k = 1.0 - c;
  return mat3(
    c + ax.x * ax.x * k,        ax.x * ax.y * k + ax.z * s, ax.x * ax.z * k - ax.y * s,
    ax.y * ax.x * k - ax.z * s, c + ax.y * ax.y * k,        ax.y * ax.z * k + ax.x * s,
    ax.z * ax.x * k + ax.y * s, ax.z * ax.y * k - ax.x * s, c + ax.z * ax.z * k);
}
`;

const VERT_BEND = /* glsl */`
  vec3 tCentre = tentacleCentre(aT);
  vec3 tAhead = tentacleCentre(min(aT + 0.025, 1.0));
  vec3 tBehind = tentacleCentre(max(aT - 0.025, 0.0));
  mat3 tRot = rotateYTo(normalize(tAhead - tBehind));
  vec3 tRing = position - vec3(0.0, aT * uLength, 0.0);
  vAround = atan(tRing.z, tRing.x);
  vInner = smoothstep(0.3, 0.95, cos(vAround));          // side facing the curl
  vT = aT;
  // suckers: small bumps on the inner side, in rows, pulsing down the tentacle
  float tRow = abs(fract(aT * 22.0) - 0.5) * 2.0;
  float tSuck = vInner * smoothstep(0.15, 0.4, aT) * (1.0 - smoothstep(0.9, 1.0, aT)) * (1.0 - tRow);
  float tPulse = 0.6 + 0.4 * sin(aT * 18.0 - uTime * 3.0 + aPhase);
  tRing += normal * tSuck * tPulse * uSuckerDepth * length(tRing.xz);
`;

const FRAG_HEADER = /* glsl */`
uniform float uTime;
uniform vec3 uBaseColor;
uniform vec3 uTipColor;
uniform vec3 uInnerColor;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uVeinColor;
uniform float uVeinStrength;
varying float vT;
varying float vAround;
varying float vInner;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1, 0)), u.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), u.x), u.y);
}
`;

// ---------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------
export function createTentacleMaterial(opts = {}) {
  const {
    quality = 'phone', // 'phone' -> MeshStandardMaterial, 'high' -> MeshPhysicalMaterial with oily clearcoat
    length = 1.6,
    baseColor = 0x241c26,   // dark bruised flesh at the root
    tipColor = 0x8e8189,    // grey-mauve, thin flesh at the tip (not human skin)
    innerColor = 0x6b2f3c,  // suckers / underside
    rimColor = 0x7fd6d0,    // sickly cyan for the Dementia wraith
    rimStrength = 0.3,
    veinColor = 0x4fe0c8,
    veinStrength = 0.16,
  } = opts;

  const common = { roughness: quality === 'high' ? 0.42 : 0.6, metalness: 0.0 };
  const mat = quality === 'high'
    ? new THREE.MeshPhysicalMaterial({ ...common, clearcoat: 0.55, clearcoatRoughness: 0.28, ior: 1.47 })
    : new THREE.MeshStandardMaterial(common);

  const uniforms = {
    uTime: { value: 0 },
    uLength: { value: length },
    uWaveAmp: { value: 0.16 },
    uWaveFreq: { value: 0.85 },
    uWaveSpeed: { value: 1.5 },
    uCurl: { value: 0.75 },
    uRecoilAmp: { value: 0.45 },
    uRecoilSpeed: { value: 2.6 },
    uRecoilDecay: { value: 2.2 },
    uSuckerDepth: { value: quality === 'high' ? 0.35 : 0.0 }, // phone: sucker colour only, no motion
    uBaseColor: { value: new THREE.Color(baseColor) },
    uTipColor: { value: new THREE.Color(tipColor) },
    uInnerColor: { value: new THREE.Color(innerColor) },
    uRimColor: { value: new THREE.Color(rimColor) },
    uRimStrength: { value: rimStrength },
    uVeinColor: { value: new THREE.Color(veinColor) },
    uVeinStrength: { value: veinStrength },
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = VERT_HEADER + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */`
        ${VERT_BEND}
        vec3 objectNormal = tRot * normal;
        #ifdef USE_TANGENT
          vec3 objectTangent = tRot * vec3(tangent.xyz);
        #endif
      `)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = tCentre + tRot * tRing;
        #ifdef USE_ALPHAHASH
          vPosition = vec3(position);
        #endif
      `);

    shader.fragmentShader = `#define TENT_HI ${quality === 'high' ? 1 : 0}\n` + FRAG_HEADER + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec2 tRingUV = vec2(cos(vAround), sin(vAround));
        float tMottle = tNoise(vec2(vT * 14.0 + tRingUV.y * 0.9, tRingUV.x * 2.2 + 7.0)) * 0.65
                      + tNoise(vec2(vT * 26.0 + tRingUV.x * 1.7, tRingUV.y * 3.5 + 3.0)) * 0.35;
        float tVeinN = tNoise(vec2(vT * 2.6 + tRingUV.x * 0.25, tRingUV.y * 3.2 + tRingUV.x * 1.4 + 11.0)); // stretched along the length: vessels, not marbling
        vec3 tFlesh = mix(uBaseColor, uTipColor, smoothstep(0.0, 1.0, vT));
        tFlesh *= 0.78 + 0.32 * tMottle;
        float tRow = abs(fract(vT * 22.0) - 0.5) * 2.0;
        float tSuck = vInner * smoothstep(0.15, 0.4, vT) * (1.0 - smoothstep(0.9, 1.0, vT));
        vec3 tInner = mix(uInnerColor, uInnerColor * 0.45, smoothstep(0.55, 1.0, 1.0 - tRow)); // dark sucker cups
        float tVesselA = smoothstep(0.88, 0.98, 1.0 - abs(tVeinN * 2.0 - 1.0));
        #if TENT_HI
        tFlesh *= 1.0 - 0.35 * tVesselA * (1.0 - vInner);
        #else
        tFlesh *= 1.0 - 0.12 * tVesselA * (1.0 - vInner);   // v1.1 phone: fine lines shimmer, keep them faint
        #endif
        diffuseColor.rgb = mix(tFlesh, tInner, tSuck * 0.85);
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        #include <roughnessmap_fragment>
        // same breakup as colour; wetter (smoother) in the creases and on the suckers
        #if TENT_HI
        roughnessFactor = clamp(roughnessFactor * (0.75 + 0.5 * tMottle) - tSuck * 0.18, 0.12, 0.9);
        #else
        // v1.1 phone: no long highlight streaks. Rougher overall, broken up in small patches
        // across the length, so the key light makes a soft sheen instead of a stripe.
        float tPatch = tNoise(vec2(vT * 34.0 + tRingUV.x * 2.0, tRingUV.y * 4.0 + 5.0));
        roughnessFactor = clamp(mix(0.55, 0.85, tPatch * 0.6 + tMottle * 0.4) - tSuck * 0.12, 0.45, 0.92);
        #endif
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        vec3 tView = normalize(vViewPosition);
        float tFacing = clamp(dot(normal, tView), 0.0, 1.0);
        // thin-flesh look: light bleeds through the edges, more toward the thin tip
        float tRim = pow(1.0 - tFacing, 3.0) * (0.45 + 0.55 * vT);
        totalEmissiveRadiance += uRimColor * tRim * uRimStrength;
        // faint living veins on the outer side
        // branching veins from ridged noise: thin, irregular, strongest near the root
        float tRidge = 1.0 - abs(tVeinN * 2.0 - 1.0);
        float tVein = smoothstep(0.9, 0.985, tRidge);
        tVein *= (1.0 - vInner) * (1.0 - 0.6 * vT) * (0.55 + 0.45 * sin(uTime * 2.0 - vT * 6.0));
        #if TENT_HI
        totalEmissiveRadiance += uVeinColor * tVein * uVeinStrength;
        #else
        totalEmissiveRadiance += uVeinColor * tVein * uVeinStrength * 0.4;
        #endif
      `);
  };
  mat.userData.uniforms = uniforms;
  // keep one compiled program for both tiers' variants
  mat.customProgramCacheKey = () => `fnph-tentacle-${quality}`;
  return mat;
}

// ---------------------------------------------------------------------------
// Instanced set
// ---------------------------------------------------------------------------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();

export class TentacleSet {
  constructor({ count = 6, quality = 'phone', geometry = {}, material = {} } = {}) {
    const length = geometry.length ?? 1.6;
    this.geometry = createTentacleGeometry({ length, ...geometry });
    this.material = createTentacleMaterial({ quality, length, ...material });
    this.uniforms = this.material.userData.uniforms;

    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    this.hitTime = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(-100), 1);
    this.recoilDir = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    this.ampScale = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
    for (let i = 0; i < count; i++) {
      this.phase.array[i] = Math.random() * Math.PI * 2;
      this.ampScale.array[i] = 0.8 + Math.random() * 0.4;
      this.recoilDir.array[i * 2] = 1;
    }
    this.hitTime.setUsage(THREE.DynamicDrawUsage);
    this.recoilDir.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aPhase', this.phase);
    this.geometry.setAttribute('aHitTime', this.hitTime);
    this.geometry.setAttribute('aRecoilDir', this.recoilDir);
    this.geometry.setAttribute('aAmpScale', this.ampScale);

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.name = 'FNPHTentacles';
    this.count = count;
    this.local = Array.from({ length: count }, () => new THREE.Matrix4()); // attach pose in creature space
    this.world = Array.from({ length: count }, () => new THREE.Matrix4());
  }

  // Place tentacles start..start+n-1 on a ring under a body, hanging down and outward,
  // each rotated so its curl side (+X) faces the body's centre.
  arrangeUnderBody(start, n, {
    radius = 0.35, height = 0, spread = 0.55, scale = 1, jitter = 0.15,
    // v1.1: the two tentacles most to the sides (along sideAxis, creature space) splay wider,
    // hang a little longer and swing half a cycle out of step, so at play distance the
    // silhouette is a fan rather than one bundle.
    outerFan = 0.6, outerLength = 1.12, sideAxis = new THREE.Vector3(1, 0, 0), random = Math.random,
  } = {}) {
    const angles = [];
    for (let k = 0; k < n; k++) angles.push((k / n) * Math.PI * 2 + (random() - 0.5) * jitter);
    // pick the outermost tentacle on each side
    const side = angles.map((a) => Math.cos(a) * sideAxis.x + Math.sin(a) * sideAxis.z);
    const left = side.indexOf(Math.min(...side)), right = side.indexOf(Math.max(...side));
    for (let k = 0; k < n; k++) {
      const outer = (k === left || k === right) && outerFan > 0;
      const a = angles[k];
      const radial = _v.set(Math.cos(a), 0, Math.sin(a));
      const sp = spread * (outer ? 1 + outerFan : 1);
      _y.set(radial.x * sp, -1, radial.z * sp).normalize();                         // tentacle axis
      _x.copy(radial).multiplyScalar(-1).addScaledVector(_y, _y.dot(radial)).normalize(); // toward centre
      _z.crossVectors(_x, _y).normalize();
      _m.makeBasis(_x, _y, _z);
      _m.scale(_v.setScalar(scale * (0.85 + random() * 0.3) * (outer ? outerLength : 1)));
      _m.setPosition(Math.cos(a) * radius, height, Math.sin(a) * radius);
      this.local[start + k].copy(_m);
      this.mesh.setMatrixAt(start + k, _m);
      if (outer) {                                     // stagger: opposite outer tips out of step
        this.phase.array[start + k] = (k === left ? 0 : Math.PI) + random() * 0.4;
        this.ampScale.array[start + k] = 1.15;
      }
    }
    this.phase.needsUpdate = true; this.ampScale.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // Call each frame for a creature that moves: parentMatrixWorld * local attach pose.
  followParent(start, n, parentMatrixWorld) {
    for (let k = start; k < start + n; k++) {
      this.world[k].multiplyMatrices(parentMatrixWorld, this.local[k]);
      this.mesh.setMatrixAt(k, this.world[k]);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // Recoil pulse on tentacles start..start+n-1, pushed along the shot direction (world space).
  hit(start, n, time, shotDirWorld = new THREE.Vector3(0, 0, -1)) {
    for (let k = start; k < start + n; k++) {
      this.mesh.getMatrixAt(k, _m);
      _m.decompose(_v, _q, _x);
      _y.copy(shotDirWorld).applyQuaternion(_q.invert()); // into tentacle space
      const len = Math.hypot(_y.x, _y.z) || 1;
      this.recoilDir.array[k * 2] = _y.x / len;
      this.recoilDir.array[k * 2 + 1] = _y.z / len;
      this.hitTime.array[k] = time + (k - start) * 0.03; // tiny stagger reads as one body reacting
    }
    this.recoilDir.needsUpdate = true;
    this.hitTime.needsUpdate = true;
  }

  update(time) { this.uniforms.uTime.value = time; }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
