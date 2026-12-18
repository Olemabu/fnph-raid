// FNPH Raid — Mania brute: charge motion, skid, breathing vents, armour surface, sparks.
// Designed to drop onto Mythos's existing brute model. Budget: +1 draw for sparks/dust
// (one Points system shared by every brute), 0 extra draws for vents/armour (shader patch).
//
// Reference board: rhino folds over a heavy shoulder (weight), scarred armour with uneven
// edge wear (80.lv weapon art tips), red vents that breathe and run hot before a charge.
//
// Usage:
//   import { ManiaMotion, patchManiaArmor, SparkPool, markVents } from './mania.js';
//   markVents(ventGeometry);                  // or paint vertex colour red = vent on the model
//   patchManiaArmor(bruteMaterial, { quality: 'phone' });
//   const sparks = new SparkPool(256); scene.add(sparks.points);
//   const motion = new ManiaMotion(bruteGroup, { onSkid: (pos, dir, k) => sparks.emit(pos, dir, k) });
//   motion.charge(targetWorldPos);           // when it decides to charge
//   // per frame: motion.update(dt, time); sparks.update(dt);
//   //            bruteMaterial.userData.setHeat(motion.heat); setTime(time)

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Motion: idle -> windup (dip, rear up, paw) -> dash -> skid (slide, sparks) -> recover
// ---------------------------------------------------------------------------
const easeInCubic = (x) => x * x * x;
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);

export class ManiaMotion {
  constructor(object, {
    windup = 0.55, dashSpeed = 7.5, skidDecel = 14, recover = 0.6,
    mass = 1.0, onSkid = null, onStomp = null, random = Math.random,
    feet = [[-0.62, 0.7], [0.62, 0.7]],
  } = {}) {
    this.random = random; this.feet = feet;
    this.obj = object;
    this.base = object.position.clone();
    this.baseRot = object.rotation.clone();
    this.cfg = { windup, dashSpeed, skidDecel, recover, mass };
    this.onSkid = onSkid; this.onStomp = onStomp;
    this.state = 'idle';
    this.t = 0;
    this.vel = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, 1);
    this.target = new THREE.Vector3();
    this.heat = 0;          // 0..1, drives vent glow
    this.pose = { dip: 0, pitch: 0, roll: 0, squash: 0, yawSlide: 0 };
  }

  charge(targetWorld) {
    if (this.state !== 'idle' && this.state !== 'recover') return;
    this.target.copy(targetWorld);
    this.dir.subVectors(targetWorld, this.obj.position).setY(0).normalize();
    this.state = 'windup'; this.t = 0;
  }

  update(dt, time) {
    const c = this.cfg, p = this.pose, o = this.obj;
    this.t += dt;
    let heatTarget = 0.25;
    switch (this.state) {
      case 'idle': {
        // heavy breathing: shoulders rise and fall, slight weight shift
        p.dip = Math.sin(time * 1.6) * 0.025;
        p.pitch = Math.sin(time * 1.6 + 0.6) * 0.02;
        p.roll = Math.sin(time * 0.8) * 0.02;
        p.squash = Math.sin(time * 1.6) * 0.015;
        p.yawSlide *= 0.9;
        heatTarget = 0.25 + 0.1 * Math.max(0, Math.sin(time * 1.6));
        break;
      }
      case 'windup': {
        // crouch on the front legs, lift the rear, a short shudder: telegraphs the charge
        const k = Math.min(this.t / c.windup, 1);
        const crouch = Math.sin(k * Math.PI * 0.5);
        p.dip = -0.16 * crouch;
        p.pitch = 0.14 * crouch;                       // nose down
        p.squash = 0.08 * crouch;                      // wider, lower
        p.roll = Math.sin(this.t * 38) * 0.015 * k;    // shudder
        heatTarget = 0.4 + 0.6 * k;                    // vents run hot before it goes
        // face the target
        o.rotation.y = Math.atan2(this.dir.x, this.dir.z);
        if (k >= 1) {
          this.state = 'dash'; this.t = 0;
          this.vel.copy(this.dir).multiplyScalar(c.dashSpeed * 0.35);
          this.onStomp?.(o.position.clone());
        }
        break;
      }
      case 'dash': {
        // accelerate hard, lean into it, gallop bob
        const speed = Math.min(this.vel.length() + dt * c.dashSpeed * 3.2, c.dashSpeed);
        this.vel.copy(this.dir).multiplyScalar(speed);
        o.position.addScaledVector(this.vel, dt);
        p.pitch = 0.2;
        p.dip = -0.06 + Math.abs(Math.sin(this.t * 13)) * 0.07;
        p.squash = -0.04 + Math.abs(Math.sin(this.t * 13)) * 0.06;
        p.roll = Math.sin(this.t * 6.5) * 0.04;
        heatTarget = 1;
        const toTarget = this.target.clone().sub(o.position).setY(0);
        if (toTarget.dot(this.dir) < speed * speed / (2 * c.skidDecel) || this.t > 2.2) {
          this.state = 'skid'; this.t = 0;
          // brute turns its body as it brakes, rear swings out (one side, picked per charge)
          this.skidSide = this.random() < 0.5 ? -1 : 1;
        }
        break;
      }
      case 'skid': {
        const speed = Math.max(this.vel.length() - c.skidDecel * dt, 0);
        this.vel.setLength(speed);
        o.position.addScaledVector(this.vel, dt);
        const k = 1 - speed / c.dashSpeed;              // 0 at start of skid -> 1 stopped
        p.pitch = 0.2 - 0.34 * easeOutCubic(k);         // rocks back onto its haunches
        p.dip = -0.1 * (1 - k);
        p.squash = 0.06 * (1 - k);
        p.roll = this.skidSide * 0.1 * Math.sin(k * Math.PI);
        p.yawSlide = this.skidSide * 0.45 * easeOutCubic(k); // rear swings round
        heatTarget = 1;
        if (speed > 0.6 && this.onSkid) {
          // sparks from the front feet, opposite to travel, more at speed
          const fwd = this.dir.clone();
          const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
          for (const [fx, fz] of this.feet) {
            const foot = o.position.clone().addScaledVector(fwd, fz).addScaledVector(side, fx);
            foot.y = this.base.y + 0.02;
            this.onSkid(foot, fwd.clone().negate(), speed / c.dashSpeed);
          }
        }
        if (speed === 0) { this.state = 'recover'; this.t = 0; }
        break;
      }
      case 'recover': {
        const k = Math.min(this.t / c.recover, 1);
        // settle with one heavy overshoot
        const settle = Math.sin(k * Math.PI * 1.5) * (1 - k);
        p.pitch = -0.14 * (1 - easeInCubic(k)) + settle * 0.04;
        p.dip = settle * 0.05;
        p.squash = settle * 0.04;
        p.roll *= 0.9;
        heatTarget = 0.6 - 0.35 * k;                    // vents cool, slowly
        if (k >= 1) { this.state = 'idle'; this.t = 0; }
        break;
      }
    }
    // vents heat fast, cool slow
    const rate = heatTarget > this.heat ? 6 : 1.2;
    this.heat += (heatTarget - this.heat) * Math.min(dt * rate, 1);

    o.position.y = this.base.y + p.dip * c.mass;
    const yaw = Math.atan2(this.dir.x, this.dir.z) + p.yawSlide;
    if (this.state !== 'idle') o.rotation.set(p.pitch, yaw, p.roll, 'YXZ');
    else o.rotation.set(this.baseRot.x + p.pitch, o.rotation.y, this.baseRot.z + p.roll, 'YXZ');
    o.scale.set(1 + p.squash, 1 - p.squash, 1 + p.squash * 0.5);
  }
}

// ---------------------------------------------------------------------------
// Part marking. ventMask: R = vent (glows), G = hide (leathery skin, not armour),
// B = seam lip (plate edge that picks up heat from the vent beneath it).
// aLocal / aHalf: the part's own box coordinates (-1..1) and half size in metres, so the
// shader knows where plate edges and corners are and wears the paint off them.
// Parts without box coordinates (aHalf = 0) simply get no edge wear.
// ---------------------------------------------------------------------------
export function markPart(geometry, { vent = 0, hide = 0, seam = 0 } = {}) {
  const n = geometry.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = vent; col[i * 3 + 1] = hide; col[i * 3 + 2] = seam; }
  geometry.setAttribute('ventMask', new THREE.BufferAttribute(col, 3));
  if (!geometry.attributes.aLocal) {
    geometry.setAttribute('aLocal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute('aHalf', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  }
  return geometry;
}
export const markVents = (g, v = 1) => markPart(g, { vent: v });
export const markArmor = (g) => markPart(g);

// Angular armour plate: a box, optionally narrower on top (taper) and bent into an arc
// across its width (arc, radians) so it wraps a shoulder or a spine. Flat-shaded facets
// catch the key light like hammered plate. Returned non-indexed, ready to merge.
export function armorPlate(w, h, d, { segX = 6, segZ = 2, arc = 0, taper = 0, flat = true, arcY = 1 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d, segX, 1, segZ);
  const p = g.attributes.position;
  const loc = new Float32Array(p.count * 3), half = new Float32Array(p.count * 3);
  const R = arc > 0 ? w / arc : 0;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i); const z = p.getZ(i);
    loc[i * 3] = x / (w / 2); loc[i * 3 + 1] = y / (h / 2); loc[i * 3 + 2] = z / (d / 2);
    half[i * 3] = w / 2; half[i * 3 + 1] = h / 2; half[i * 3 + 2] = d / 2;
    x *= 1 - taper * (loc[i * 3 + 1] + 1) / 2;
    if (R) { const a = x / R, r = R + y; x = r * Math.sin(a); y = (r * Math.cos(a) - R) * arcY + y * (1 - arcY) * Math.cos(a); }
    p.setXYZ(i, x, y, z);
  }
  g.setAttribute('aLocal', new THREE.BufferAttribute(loc, 3));
  g.setAttribute('aHalf', new THREE.BufferAttribute(half, 3));
  g.deleteAttribute('uv');
  const out = g.toNonIndexed();
  if (flat) out.computeVertexNormals(); else { /* keep box normals */ }
  return out;
}

// ---------------------------------------------------------------------------
// Armour + vents shader patch for MeshStandardMaterial / MeshPhysicalMaterial.
// Procedural triplanar scratches and chipped paint (no textures, no extra draws),
// darker grime in the folds (facing down), heat tint around hot vents, breathing glow.
// ---------------------------------------------------------------------------
export function patchManiaArmor(material, {
  quality = 'phone',
  paint = 0x55514a,        // worn gunmetal paint, warm grey
  bare = 0xc4bdb0,         // bright steel where the paint is worn through
  hide = 0x4a2c24,         // dark leathery skin between the plates
  ventColor = 0xff3a12,
  rimColor = 0xff4a2a,
  rimStrength = 0.18,
  scale = 3.0,             // scratch density per metre
} = {}) {
  const u = {
    uManiaTime: { value: 0 },
    uManiaHeat: { value: 0.25 },
    uPaint: { value: new THREE.Color(paint) },
    uBare: { value: new THREE.Color(bare) },
    uHide: { value: new THREE.Color(hide) },
    uVent: { value: new THREE.Color(ventColor) },
    uManiaRim: { value: new THREE.Color(rimColor) },
    uManiaRimStrength: { value: rimStrength },
    uScratchScale: { value: scale },
  };
  const hi = quality === 'high' ? 1 : 0;
  material.metalness = 0.4;
  material.roughness = 0.6;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = /* glsl */`
      attribute vec3 ventMask;
      attribute vec3 aLocal;
      attribute vec3 aHalf;
      varying vec3 vMask;
      varying vec3 vLocal;
      varying vec3 vHalf;
      varying vec3 vManiaPos;
      varying vec3 vManiaN;
    ` + shader.vertexShader.replace('#include <worldpos_vertex>', /* glsl */`
      #include <worldpos_vertex>
      vMask = ventMask; vLocal = aLocal; vHalf = aHalf;
      vManiaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vManiaN = normalize(mat3(modelMatrix) * objectNormal);
    `);
    shader.fragmentShader = /* glsl */`
      #define MANIA_HI ${hi}
      uniform float uManiaTime, uManiaHeat, uManiaRimStrength, uScratchScale;
      uniform vec3 uPaint, uBare, uHide, uVent, uManiaRim;
      varying vec3 vMask;
      varying vec3 vLocal;
      varying vec3 vHalf;
      varying vec3 vManiaPos;
      varying vec3 vManiaN;
      float mHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 23758.5453); }
      float mNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 w = f * f * (3.0 - 2.0 * f);
        return mix(mix(mHash(i), mHash(i + vec2(1, 0)), w.x), mix(mHash(i + vec2(0, 1)), mHash(i + vec2(1, 1)), w.x), w.y);
      }
      float mTriN(vec3 p, vec3 n, float f) {
        vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
        return mNoise(p.yz * f) * b.x + mNoise(p.xz * f) * b.y + mNoise(p.xy * f) * b.z;
      }
      // directional scratches: thin streaks along one axis
      float mScratch(vec2 p) {
        float n = mNoise(vec2(p.x * 1.3, p.y * 38.0));
        return smoothstep(0.94, 0.99, n) * step(0.55, mNoise(p * 0.8));
      }
      float mTriScratch(vec3 p, vec3 n) {
        vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
        return mScratch(p.yz) * b.x + mScratch(p.xz) * b.y + mScratch(p.xy) * b.z;
      }
      // distance in metres from this point to the nearest edge of its plate
      float mEdgeDist() {
        vec3 d = (1.0 - abs(vLocal)) * vHalf;
        float mn = min(d.x, min(d.y, d.z)), mx = max(d.x, max(d.y, d.z));
        return d.x + d.y + d.z - mn - mx;
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec3 mP = vManiaPos * uScratchScale;
        vec3 mN = normalize(vManiaN);
        float mHasBox = step(1e-4, vHalf.x);
        float mN1 = mTriN(mP, mN, 2.2), mN2 = mTriN(mP, mN, 8.0);
        // edge wear: paint chipped off corners and edges, ragged, wider on exposed top edges
        float mWearW = 0.028 * (0.4 + 1.2 * mN1) * (1.0 + 0.6 * max(mN.y, 0.0));
        float mEdge = mHasBox * (1.0 - smoothstep(mWearW * 0.6, mWearW, mEdgeDist()));
        float mChip = smoothstep(0.78, 0.82, mN1 * 0.6 + mN2 * 0.4);         // a few small chips
        float mScr = mTriScratch(mP, mN);
        float mWorn = clamp(max(max(mEdge, mChip), mScr * 0.8), 0.0, 1.0);
        float mGrime = smoothstep(0.15, -0.6, mN.y);                          // undersides
        vec3 mCol = uPaint * (0.8 + 0.4 * mN1);                              // uneven paint
        mCol = mix(mCol, uBare * (0.85 + 0.2 * mN2), mWorn);
        mCol *= 1.0 - 0.5 * mGrime;
        // hide: mottled, darker in creases, faint warm undertone
        float mFold = mTriN(mP * vec3(1.0, 3.0, 1.0), mN, 3.0);
        vec3 mSkin = uHide * (0.65 + 0.7 * mFold) * (1.0 - 0.35 * mGrime);
        mCol = mix(mCol, mSkin, vMask.g);
        diffuseColor.rgb = mix(mCol, vec3(0.06, 0.012, 0.0), vMask.r);
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        #include <roughnessmap_fragment>
        roughnessFactor = mix(0.62 + 0.12 * mN2, 0.3, mWorn);   // bare steel is smoother
        roughnessFactor = mix(roughnessFactor, 0.85, mGrime * 0.4);
        roughnessFactor = mix(roughnessFactor, 0.78 - 0.25 * mFold, vMask.g);
      `)
      .replace('#include <metalnessmap_fragment>', /* glsl */`
        #include <metalnessmap_fragment>
        metalnessFactor = mix(0.15, 0.95, mWorn);                // paint is dielectric, chips are steel
        metalnessFactor *= (1.0 - vMask.r) * (1.0 - vMask.g);
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        // breathing vents: slow when calm, fast and bright when hot
        float mBreath = 0.55 + 0.45 * sin(uManiaTime * mix(1.6, 7.0, uManiaHeat));
        float mVentGlow = vMask.r * mix(0.5, 3.2, uManiaHeat) * mix(0.65, 1.0, mBreath);
        totalEmissiveRadiance += uVent * mVentGlow;
        // plate lips over a vent pick up the heat: red glow fading in from the edge
        float mLip = vMask.b * mHasBox * (1.0 - smoothstep(0.0, 0.07, mEdgeDist()))
                   * smoothstep(0.2, -0.4, mN.y + 0.3 * mN.z);
        totalEmissiveRadiance += uVent * mLip * uManiaHeat * 0.35 * mix(0.7, 1.0, mBreath);
        float mFace = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uManiaRim * pow(1.0 - mFace, 3.0) * uManiaRimStrength * (0.4 + 0.6 * uManiaHeat) * (1.0 - vMask.r) * (1.0 - 0.6 * vMask.g);
      `);
  };
  material.customProgramCacheKey = () => `fnph-mania-${quality}`;
  material.userData.setHeat = (h) => { u.uManiaHeat.value = h; };
  material.userData.setTime = (t) => { u.uManiaTime.value = t; };
  material.needsUpdate = true;
  return material;
}

// ---------------------------------------------------------------------------
// Sparks + dust: one pooled Points system shared by every brute (1 draw).
// ---------------------------------------------------------------------------
export class SparkPool {
  constructor(max = 256) {
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.kind = new Float32Array(max);       // 0 spark, 1 dust
    this.age = new Float32Array(max).fill(1e9);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    g.setAttribute('aKind', new THREE.BufferAttribute(this.kind, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 420 } },   // set to ~0.6 x viewport height in px
      vertexShader: /* glsl */`
        attribute float aAge, aLife, aKind;
        uniform float uScale;
        varying float vK, vKind;
        void main() {
          float k = clamp(aAge / max(aLife, 1e-3), 0.0, 1.0);
          vK = k; vKind = aKind;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = aKind < 0.5 ? mix(0.07, 0.02, k) : mix(0.18, 0.6, k);
          gl_PointSize = (aAge > aLife) ? 0.0 : size * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying float vK, vKind;
        void main() {
          vec2 d = gl_PointCoord - 0.5; float r = length(d);
          if (r > 0.5) discard;
          if (vKind < 0.5) {
            vec3 c = mix(vec3(1.0, 0.72, 0.32), vec3(0.9, 0.25, 0.04), vK);
            gl_FragColor = vec4(c * (1.0 - vK) * 1.6, (1.0 - r * 2.0));
          } else {
            gl_FragColor = vec4(vec3(0.22, 0.18, 0.14) * (1.0 - vK), (1.0 - r * 2.0) * 0.45 * (1.0 - vK));
          }
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.cursor = 0;
  }

  _spawn(p, v, life, kind) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.life[i] = life; this.kind[i] = kind; this.age[i] = 0;
  }

  // called by ManiaMotion during a skid; k = 0..1 speed
  emit(pos, backDir, k) {
    const n = Math.ceil(5 * k);
    for (let j = 0; j < n; j++) {
      const v = backDir.clone().multiplyScalar(2 + Math.random() * 4 * k);
      v.x += (Math.random() - 0.5) * 2.5; v.z += (Math.random() - 0.5) * 2.5;
      v.y = 1 + Math.random() * 2.5 * k;
      this._spawn(pos, v, 0.25 + Math.random() * 0.35, 0);
    }
    if (Math.random() < 0.6 * k) {
      const v = backDir.clone().multiplyScalar(0.6 + Math.random()); v.y = 0.3 + Math.random() * 0.4;
      this._spawn(pos, v, 0.9 + Math.random() * 0.6, 1);
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] > this.life[i]) continue;
      this.age[i] += dt;
      const sp = this.kind[i] < 0.5;
      this.vel[i * 3 + 1] -= (sp ? 9.8 : 0.4) * dt;
      const drag = sp ? 0.98 : 0.94;
      for (let a = 0; a < 3; a++) { this.vel[i * 3 + a] *= drag; this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt; }
      if (sp && this.pos[i * 3 + 1] < 0.01) { this.pos[i * 3 + 1] = 0.01; this.vel[i * 3 + 1] *= -0.3; } // bounce off floor
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aAge.needsUpdate = true;
  }
}
