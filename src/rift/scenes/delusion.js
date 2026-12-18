// FNPH Raid: Delusion skeletal swarm drone, surface + swarm study (original design)
// The whole swarm is ONE draw: one merged drone geometry, drawn with an InstancedMesh.
//
//   const mat = patchDelusionBone(new THREE.MeshStandardMaterial(), { quality });
//   const swarm = new DelusionSwarm(droneGeo, mat, { count: 12, centre, random });
//   scene.add(swarm.mesh);  swarm.update(dt, playerPos);  swarm.hit(i);  swarm.kill(i);
//
// Mark parts before merging:  markDelusion(geo, { part, rib, side })
//   part 0 bone, 1 core (false light), 2 sensor eye, 3 wing bone (flaps), 4 wing membrane (rotten, torn; flaps)
//   rib: 0..1 position along the spine for rib flex; side: -1 / +1 for wings and ribs
import * as THREE from 'three';

export function markDelusion(geometry, { part = 0, rib = 0, side = 0 } = {}) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = part; a[i * 3 + 1] = rib; a[i * 3 + 2] = side; }
  geometry.setAttribute('aDel', new THREE.BufferAttribute(a, 3));
  return geometry;
}

export function patchDelusionBone(material, {
  quality = 'phone',
  bone = 0xd8cdb0,     // old ivory
  grime = 0x3a2c22,    // dried marrow / soot in pits and cracks
  core = 0x8f6bff,     // base of the false light; hue drifts per drone
  eye = 0xff5a3a,
} = {}) {
  const u = {
    uDTime: { value: 0 },
    uDBone: { value: new THREE.Color(bone) }, uDGrime: { value: new THREE.Color(grime) },
    uDCore: { value: new THREE.Color(core) }, uDEye: { value: new THREE.Color(eye) },
  };
  const hi = quality === 'high' ? 1 : 0;
  material.roughness = 0.62; material.metalness = 0; material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = /* glsl */`
      attribute vec3 aDel;
      attribute vec4 aDInst;       // per instance: phase, hue, hit, dead
      uniform float uDTime;
      varying vec3 vDObj; varying vec3 vDObjN; varying vec3 vDel; varying vec4 vDInst;
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        float dPh = aDInst.x * 6.2832;
        // ribs breathe: they open outward around the core, more toward the middle of the cage
        float dBreath = sin(uDTime * 3.1 + dPh) * 0.5 + 0.5;
        if (aDel.x < 0.5 && aDel.z != 0.0) {
          float w = sin(3.1416 * aDel.y);
          transformed.x += aDel.z * w * 0.035 * (0.4 + dBreath) * smoothstep(0.02, 0.2, abs(position.x));
        }
        // wing bones flap from the root (|x| small) to the tips
        if (aDel.x > 2.5) {   // wing bones and membrane
          float flap = sin(uDTime * 11.0 + dPh) * (1.0 - aDInst.w);
          float r = max(abs(position.x) - 0.12, 0.0);
          transformed.y += flap * r * 0.75;
          transformed.x -= aDel.z * abs(flap) * r * r * 0.4;
        }
        // dead: the cage sags and the wings fold
        transformed.y -= aDInst.w * 0.08 * abs(position.x);
        vDObj = position; vDObjN = normal; vDel = aDel; vDInst = aDInst;
      `);
    shader.fragmentShader = /* glsl */`
      #define D_HI ${hi}
      uniform float uDTime;
      uniform vec3 uDBone, uDGrime, uDCore, uDEye;
      varying vec3 vDObj; varying vec3 vDObjN; varying vec3 vDel; varying vec4 vDInst;
      float dHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float dNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); vec3 w = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), w.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), w.x), w.y),
                   mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), w.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), w.x), w.y), w.z);
      }
      // cellular distance: porous bone pits
      float dCells(vec3 p) {
        vec3 i = floor(p), f = fract(p); float d = 1.0;
        for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec3 g = vec3(x, y, z); vec3 o = vec3(dHash(i + g), dHash(i + g + 17.0), dHash(i + g + 41.0));
          d = min(d, length(g + o - f));
        }
        return d;
      }
      vec3 dHue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec3 dP = vDObj; vec3 dN = normalize(vDObjN);
        float dPart = vDel.x;
        float dN1 = dNoise(dP * 9.0), dN2 = dNoise(dP * 31.0);
        // ivory with age staining toward the joints and underside
        vec3 dCol = uDBone * (0.78 + 0.3 * dN1);
        dCol = mix(dCol, uDBone * vec3(0.78, 0.66, 0.5), smoothstep(0.35, 0.8, dNoise(dP * 3.5)) * 0.7);
        float dStain = 1.0 - smoothstep(-0.6, 0.2, dN.y);
        dCol = mix(dCol, uDGrime * 1.6, dStain * 0.45);
        float dRough = 0.6;
      #if D_HI
        // porous pits and hairline cracks
        float dPit = 1.0 - smoothstep(0.08, 0.22, dCells(dP * 26.0));
        dCol = mix(dCol, uDGrime, dPit * 0.55);
        float dCrack = 1.0 - smoothstep(0.0, 0.025, abs(dNoise(dP * vec3(5.0, 22.0, 5.0)) - 0.5));
        dCol = mix(dCol, uDGrime * 0.6, dCrack * 0.8);
        dRough = mix(0.5, 0.85, dPit + dCrack * 0.5);
      #else
        dCol *= 0.9 + 0.2 * dN2;
      #endif
        if (dPart > 0.5 && dPart < 2.5) { dCol = vec3(0.02); dRough = 0.15; }   // core and eye: glassy, lit by emissive
        if (dPart > 3.5) {
          // rotten membrane: dark leathery, torn through with holes, ragged toward the trailing edge
          float dTear = dNoise(dP * 14.0) * 0.7 + dNoise(dP * 40.0) * 0.3;
          if (dTear > 0.56 - 0.25 * smoothstep(0.2, 0.7, abs(dP.x))) discard;
          dCol = vec3(0.34, 0.24, 0.2) * (0.7 + 0.6 * dN1);
          dRough = 0.8;
        }
        // dead: charred
        dCol = mix(dCol, dCol * vec3(0.32, 0.27, 0.24), vDInst.w);
        diffuseColor.rgb = dCol;
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        #include <roughnessmap_fragment>
        roughnessFactor = dRough;
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        // the false light: each drone's core drifts through hues and flickers, never holding one colour
        float dHueT = vDInst.y + 0.08 * sin(uDTime * 0.7 + vDInst.x * 9.0) + uDTime * 0.03;
        vec3 dFalse = mix(uDCore, dHue(dHueT), 0.85);
        float dFlick = 0.75 + 0.25 * sin(uDTime * 23.0 + vDInst.x * 50.0) * sin(uDTime * 7.0);
        float dAlive = 1.0 - vDInst.w;
        // core: swirling veins of light over a dimmer glow, so it reads as an energy, not a lamp
        float dSwirl = dNoise(dP * 40.0 + vec3(0.0, uDTime * 1.5, vDInst.x * 10.0));
        float dVein = 1.0 - smoothstep(0.0, 0.12, abs(dSwirl - 0.5));
        if (dPart > 0.5 && dPart < 1.5) totalEmissiveRadiance += dFalse * (0.7 + 1.6 * dVein) * dFlick * dAlive;
        if (dPart > 1.5 && dPart < 2.5) totalEmissiveRadiance += uDEye * 2.2 * dAlive;
        // bones are lit from inside: faces turned toward the core catch its colour
        if (dPart < 0.5 || (dPart > 2.5 && dPart < 3.5)) {
          vec3 dToCore = normalize(vec3(0.0, 0.0, 0.05) - dP);
          float dInner = smoothstep(0.1, 0.9, dot(dN, dToCore)) * (1.0 - smoothstep(0.15, 0.55, length(dP)));
          totalEmissiveRadiance += dFalse * dInner * 0.55 * dFlick * dAlive;
        }
        // membrane: thin and translucent, the core's colour bleeds faintly through it
        if (dPart > 3.5) totalEmissiveRadiance += (vec3(0.1, 0.035, 0.03) + dFalse * 0.06) * dAlive;
        totalEmissiveRadiance += vec3(1.0, 0.92, 0.8) * vDInst.z * 1.4;
      `);
  };
  material.userData.delusion = u;
  return material;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
export class DelusionSwarm {
  constructor(geometry, material, { count = 12, centre = new THREE.Vector3(), radius = 2.2, random = Math.random, speed = 1.6, scale = 1 } = {}) {
    this.scale = scale;
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.inst = new Float32Array(count * 4);
    geometry.setAttribute('aDInst', new THREE.InstancedBufferAttribute(this.inst, 4));
    this.u = material.userData.delusion; this.time = 0; this.centre = centre; this.radius = radius; this.speed = speed;
    this.d = Array.from({ length: count }, (_, i) => ({
      p: centre.clone().add(new THREE.Vector3((random() - 0.5) * radius * 2, (random() - 0.5) * radius * 0.8, (random() - 0.5) * radius * 2)),
      v: new THREE.Vector3((random() - 0.5), 0, (random() - 0.5)).multiplyScalar(speed),
      hit: 0, dead: 0, fall: 0, yaw: 0, bank: 0,
    }));
    this.d.forEach((d, i) => { this.inst[i * 4] = random(); this.inst[i * 4 + 1] = random(); });
  }
  hit(i) { this.d[i].hit = 1; }
  kill(i) { this.d[i].dead = 1e-3; this.d[i].hit = 1; }
  update(dt, look = null) {
    this.time += dt; const n = this.d.length;
    // flock: cohesion to the swarm centre, separation, alignment, and a slow orbit
    for (let i = 0; i < n; i++) {
      const a = this.d[i];
      if (a.dead) { a.dead = Math.min(a.dead + dt * 2, 1); a.fall += dt * 6; a.p.y -= a.fall * dt; a.v.multiplyScalar(0.97); }
      else {
        const acc = this.centre.clone().sub(a.p).multiplyScalar(0.8 / this.scale);
        acc.add(new THREE.Vector3(-(a.p.z - this.centre.z), 0, a.p.x - this.centre.x).multiplyScalar(0.6));
        for (let j = 0; j < n; j++) if (j !== i) {
          const b = this.d[j]; const d = a.p.distanceTo(b.p);
          const sep = 1.0 * this.scale; if (d < sep && d > 1e-4) acc.add(a.p.clone().sub(b.p).multiplyScalar((sep - d) * 6 / d));
          if (d < 1.6 && !b.dead) acc.add(b.v.clone().sub(a.v).multiplyScalar(0.25));
        }
        acc.y += Math.sin(this.time * 1.7 + i) * 0.6;
        a.v.addScaledVector(acc, dt);
        const s = a.v.length(); if (s > this.speed) a.v.multiplyScalar(this.speed / s);
      }
      a.p.addScaledVector(a.v, dt);
      a.hit = Math.max(0, a.hit - dt * 5);
      const yaw = Math.atan2(a.v.x, a.v.z);
      let dy = yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.bank += (-dy * 4 - a.bank) * Math.min(dt * 4, 1); a.yaw += dy * Math.min(dt * 5, 1);
      _e.set(a.dead ? a.dead * 1.2 : -0.12, a.yaw, a.bank + (a.dead ? a.dead * 2.0 : 0));
      _q.setFromEuler(_e); _m.compose(a.p, _q, _s.setScalar(this.scale));
      this.mesh.setMatrixAt(i, _m);
      this.inst[i * 4 + 2] = a.hit; this.inst[i * 4 + 3] = a.dead;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.geometry.attributes.aDInst.needsUpdate = true;
    if (this.u) this.u.uDTime.value = this.time;
  }
}
