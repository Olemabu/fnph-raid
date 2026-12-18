// FNPH Raid: Paranoia spider stalker, surface + gait study (original design)
// Two draws per stalker: one merged body (carapace, abdomen, fangs, eyes), one InstancedMesh for all 24 leg segments.
//
//   const body = new THREE.Mesh(myBodyGeo, patchParanoiaChitin(new THREE.MeshStandardMaterial(), { quality }));
//   const legs = makeStalkerLegs({ quality });            // InstancedMesh, 24 instances
//   scene.add(body, legs);
//   const s = new ParanoiaStalker(body, legs, { target, random });
//   s.update(dt)   each frame;  s.hit()  on a correct answer hit;  s.state  is 'creep' | 'freeze' | 'dart'
//
// Mark body parts before merging:  markStalker(geo, { eye: 0|1|2, spot: 0..1 })
//   eye 1 = front eye cluster (always lit), eye 2 = the "watching" eyes on the abdomen (open while it freezes)
//   spot 1 = abdomen (velvety, folium markings); 0 = glossy carapace and the rest
import * as THREE from 'three';

export function markStalker(geometry, { eye = 0, spot = 0, fang = 0, id = Math.random() } = {}) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = eye; a[i * 3 + 1] = eye ? id : spot; a[i * 3 + 2] = fang; }
  geometry.setAttribute('aStalk', new THREE.BufferAttribute(a, 3));
  return geometry;
}

const CHITIN_COMMON = /* glsl */`
  uniform float uPTime, uPWatch, uPHit;
  uniform vec3 uPShell, uPMark, uPEye, uPFilm;
  float pHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float pNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); vec3 w = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), w.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), w.x), w.y),
               mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), w.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), w.x), w.y), w.z);
  }
  // oil-slick thin film: hue drifts with grazing angle
  vec3 pFilm(float f) { return 0.5 + 0.5 * cos(6.2832 * (f * 1.4 + vec3(0.0, 0.33, 0.67))); }
`;

// leg = false: body material.  leg = true: leg segment material (needs aLegT from makeStalkerLegs)
export function patchParanoiaChitin(material, {
  quality = 'phone', leg = false,
  shell = 0x241a14,     // near-black brown chitin
  mark = 0x9a8c6a,      // pale bone markings (dorsal chevrons, leg bands)
  eye = 0xa8e02c,       // sickly yellow-green eyeshine
  film = 0.07,          // thin-film iridescence strength
} = {}) {
  const u = {
    uPTime: { value: 0 }, uPWatch: { value: 0 }, uPHit: { value: 0 },
    uPShell: { value: new THREE.Color(shell) }, uPMark: { value: new THREE.Color(mark) },
    uPEye: { value: new THREE.Color(eye) }, uPFilm: { value: new THREE.Vector3(leg ? film * 0.4 : film, 0, 0) },
  };
  const hi = quality === 'high' ? 1 : 0;
  material.roughness = leg ? 0.55 : 0.38; material.metalness = 0.0;
  if (hi && material.isMeshPhysicalMaterial) { material.clearcoat = leg ? 0.2 : 0.55; material.clearcoatRoughness = 0.35; }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = (leg
      ? `attribute float aLegT; varying float vLegT; varying float vSeg;\n`
      : `attribute vec3 aStalk; varying vec3 vStalk;\n`) +
      `varying vec3 vPObj; varying vec3 vPObjN;\n` + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPObj = position; vPObjN = normal;
        ${leg ? 'vLegT = aLegT; vSeg = float(gl_InstanceID - (gl_InstanceID / 3) * 3);' : 'vStalk = aStalk;'}
      `);
    shader.fragmentShader = `#define P_HI ${hi}\n` + CHITIN_COMMON + (leg
      ? `varying float vLegT; varying float vSeg;\n`
      : `varying vec3 vStalk;\n`) +
      `varying vec3 vPObj; varying vec3 vPObjN;\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 pN = normalize(vPObjN); vec3 pP = vPObj;
        float pGrain = pNoise(pP * 18.0);
        vec3 pCol = uPShell * (0.75 + 0.5 * pGrain);
        float pRough = ${leg ? '0.55' : '0.36'};
        float pMarkAmt = 0.0;
        float pEyeLit = 0.0;
        float pCoat = 1.0;
      ${leg ? `
        // pale bands at each joint and a thin mid band: the classic read of a real spider leg
        float pBand = 1.0 - smoothstep(0.05, 0.12, vLegT) + smoothstep(0.88, 0.95, vLegT);
        pBand = max(pBand, (1.0 - smoothstep(0.02, 0.05, abs(vLegT - 0.55))) * step(vSeg, 1.5));
        pMarkAmt = pBand * 0.85;
        // bristles: fine streaks along the segment catch light and roughen it
        #if P_HI
          float pHair = pNoise(vec3(pP.x * 90.0, pP.y * 6.0, pP.z * 90.0));
          pCol *= 0.8 + 0.5 * smoothstep(0.55, 0.9, pHair);
          pRough = mix(pRough, 0.85, smoothstep(0.5, 0.9, pHair));
        #endif
        pCol *= mix(0.65, 1.0, vLegT); // darker at the hip end
      ` : `
        float pEye = vStalk.x;
        // abdomen (behind z < -0.2): segment rings and dorsal chevrons; carapace: radial grooves
        float pAbd = pEye < 0.5 ? vStalk.y : 0.0;   // mark abdomen parts with { spot: 1 }
        float pTop = smoothstep(0.1, 0.6, pN.y);
        float pRing = 1.0 - smoothstep(0.0, 0.05, abs(fract(pP.z * 4.2) - 0.5) - 0.42);
        // folium: a pale leaf band down the back with scalloped, dark-rimmed edges, crossed by pale bars
        float pZ = clamp((-pP.z - 0.1) / 1.1, 0.0, 1.0);
        float pW = (0.27 + 0.06 * sin(pP.z * 16.0)) * pow(sin(3.1416 * clamp(pZ * 0.95 + 0.04, 0.0, 1.0)), 0.6);
        float pLeaf = 1.0 - smoothstep(pW - 0.035, pW, abs(pP.x));
        float pLeafRim = (1.0 - smoothstep(pW, pW + 0.05, abs(pP.x))) - pLeaf;
        float pBar = smoothstep(0.38, 0.47, abs(fract(-pP.z * 3.2 + abs(pP.x) * 2.2) - 0.5)) * (1.0 - smoothstep(pW + 0.1, pW + 0.3, abs(pP.x)));
        float pSpine = 1.0 - smoothstep(0.015, 0.03, abs(pP.x));
        float pDors = pAbd * smoothstep(-0.55, 0.2, pN.y);
        pMarkAmt = pDors * max(pLeaf * (0.5 + 0.5 * pBar), pBar * 0.85) * (1.0 - pSpine * 0.7);
        pCol *= 1.0 - 0.55 * pLeafRim * pDors;
        pMarkAmt *= 0.7 + 0.6 * pNoise(pP * 7.0);
        pCol *= 1.0 - 0.45 * pRing * pAbd;
        float pGroove = 1.0 - smoothstep(0.0, 0.08, abs(sin(atan(pP.x, pP.z - 0.25) * 5.0)));
        pCol *= 1.0 - 0.35 * pGroove * (1.0 - pAbd) * pTop;
        // carapace glossy, abdomen velvety: real spiders read this way, and it stops the "black plastic ball" look
        pRough = mix(0.3, 0.72, pAbd); pCoat = 1.0 - pAbd;
        #if P_HI
          float pFur = pNoise(pP * vec3(70.0, 70.0, 22.0));
          pCol *= mix(1.0, 0.75 + 0.6 * smoothstep(0.45, 0.85, pFur), pAbd);
        #endif
        // fangs: glossy, darker red-black tips
        pCol = mix(pCol, vec3(0.12, 0.03, 0.02), vStalk.z);
        pRough = mix(pRough, 0.2, vStalk.z);
        // eyes: black glossy domes, the light comes from emissive below
        if (pEye > 0.5) { pCol = vec3(0.01); pRough = 0.08; pMarkAmt = 0.0; }
      `}
        pCol = mix(pCol, uPMark * (0.8 + 0.4 * pGrain), clamp(pMarkAmt, 0.0, 1.0));
        diffuseColor.rgb = pCol;
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = pRough;
      `)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= pCoat;
        #endif
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float pFres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
        totalEmissiveRadiance += pFilm(pFres + pGrain * 0.3) * pFres * uPFilm.x * (1.0 - pMarkAmt);
      ${leg ? '' : `
        if (pEye > 0.5) {
          // front cluster always glows; the abdomen eyes open and stare while it freezes, and blink otherwise
          float pBlink = step(0.93, fract(uPTime * 0.35 + vStalk.y * 7.0));
          float pOpen = pEye < 1.5 ? 1.0 : max(uPWatch, 0.18 * (1.0 - pBlink));
          float pPupil = 0.6 + 0.4 * sin(uPTime * 2.0 + vStalk.y * 40.0);
          // phone: eyes are the main read at distance, so they glow harder there
          float pEyeBoost = P_HI == 1 ? 1.0 : 1.7;
          totalEmissiveRadiance += pEyeBoost * uPEye * pOpen * (pEye < 1.5 ? mix(0.6, 1.2, uPWatch) : mix(0.9, 1.8, uPWatch)) * pPupil;
        }
      `}
        totalEmissiveRadiance += vec3(0.9, 0.85, 0.7) * uPHit * 0.9;
      `);
  };
  material.userData.paranoia = u;
  return material;
}

// one tapered segment along +Y (0..1) with aLegT; instanced 24x (8 legs x femur, tibia, tarsus)
export function makeStalkerLegs({ quality = 'phone', count = 1, material } = {}) {
  const radial = quality === 'high' ? 9 : 6;
  const g = new THREE.CylinderGeometry(0.042, 0.062, 1, radial, 4, false);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position; const t = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    t[i] = pos.getY(i);
    // slight knuckle bulge near both ends
    const y = pos.getY(i), b = 1 + 0.25 * Math.exp(-((y - 0.04) ** 2) / 0.002) + 0.15 * Math.exp(-((y - 0.97) ** 2) / 0.002);
    pos.setX(i, pos.getX(i) * b); pos.setZ(i, pos.getZ(i) * b);
  }
  g.setAttribute('aLegT', new THREE.BufferAttribute(t, 1));
  g.computeVertexNormals();
  const mat = material || patchParanoiaChitin(quality === 'high' ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial(), { quality, leg: true });
  const m = new THREE.InstancedMesh(g, mat, 24 * count);
  m.frustumCulled = false;
  return m;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

export class ParanoiaStalker {
  // body: Object3D whose local +Z is forward. legs: InstancedMesh from makeStalkerLegs. slot: which 24-instance block to use
  constructor(body, legs, {
    slot = 0, random = Math.random, target = null,
    femur = 0.78, tibia = 0.86, tarsus = 0.5, height = 0.62,
    creepSpeed = 0.55, dartSpeed = 3.6,
    bodyMaterial = null, legMaterial = null,
  } = {}) {
    Object.assign(this, { body, legs, slot, random, target, femur, tibia, tarsus, height, creepSpeed, dartSpeed });
    this.uBody = (bodyMaterial || body.material)?.userData?.paranoia;
    this.uLeg = (legMaterial || legs.material)?.userData?.paranoia;
    this.time = 0; this.state = 'creep'; this.stateT = 0; this.stateLen = 1.8 + random();
    this.watch = 0; this.hitT = 0; this.rear = 0; this.speed = 0;
    this.legsData = [];
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, k = i % 4;
      const hip = new THREE.Vector3(side * 0.2, 0, 0.3 - k * 0.17);
      const spread = [0.9, 0.35, -0.2, -0.85][k];
      const reach = [1.45, 1.55, 1.5, 1.45][k];
      const rest = new THREE.Vector3(side * reach * Math.cos(spread * 0.75), -height, reach * Math.sin(spread * 0.75) + hip.z * 0.3 + 0.1);
      const group = (k + (side > 0 ? 1 : 0)) % 2; // alternating tetrapod gait
      this.legsData.push({ side, k, hip, rest, group, foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), stepT: 1, stepping: false });
    }
    body.updateMatrixWorld(true);
    for (const L of this.legsData) L.foot.copy(L.rest).applyMatrix4(body.matrixWorld).setY(0);
    this.lift = 0;
  }
  hit() { this.hitT = 1; this.state = 'freeze'; this.stateT = 0; this.stateLen = 0.6; }
  setState(s, len) { this.state = s; this.stateT = 0; this.stateLen = len; }
  update(dt) {
    const r = this.random; this.time += dt; this.stateT += dt;
    // stalk pattern: creep, freeze and rear up to watch, then dart
    if (this.stateT > this.stateLen) {
      if (this.state === 'creep') this.setState('freeze', 0.9 + 0.8 * r());
      else if (this.state === 'freeze') this.setState('dart', 0.45 + 0.3 * r());
      else this.setState('creep', 1.6 + 1.2 * r());
    }
    const goal = this.state === 'dart' ? this.dartSpeed : this.state === 'creep' ? this.creepSpeed : 0;
    this.speed += (goal - this.speed) * Math.min(dt * (this.state === 'dart' ? 10 : 6), 1);
    this.watch += ((this.state === 'freeze' ? 1 : 0) - this.watch) * Math.min(dt * 5, 1);
    this.rear += ((this.state === 'freeze' ? 1 : 0) - this.rear) * Math.min(dt * 4, 1);
    this.hitT = Math.max(0, this.hitT - dt * 4);

    const b = this.body;
    const fwd = _w.set(0, 0, 1).applyQuaternion(b.quaternion); fwd.y = 0; fwd.normalize();
    if (this.target) { // turn toward target, never faster than 2 rad/s
      const want = Math.atan2(this.target.x - b.position.x, this.target.z - b.position.z);
      let d = want - b.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      b.rotation.y += Math.max(-2 * dt, Math.min(2 * dt, d));
    }
    b.position.addScaledVector(fwd, this.speed * dt);
    // body: low and flat when darting, raised front when watching, a small twitch while frozen
    const low = this.state === 'dart' ? -0.12 : 0;
    const twitch = this.state === 'freeze' ? 0.03 * Math.sin(this.time * 31) * (r() > 0.9 ? 1 : 0.2) : 0;
    b.position.y = this.height + low * (this.speed / this.dartSpeed) + 0.04 * Math.sin(this.time * 9) * (this.speed / this.dartSpeed) + 0.12 * this.rear;
    b.rotation.x = -0.32 * this.rear + twitch;
    b.rotation.z = 0.04 * Math.sin(this.time * 2.3) * this.rear;
    b.updateMatrixWorld(true);

    // gait
    const stride = this.state === 'dart' ? 0.55 : 0.32, stepTime = this.state === 'dart' ? 0.085 : 0.2;
    const busy = [0, 0];
    for (const L of this.legsData) if (L.stepping) busy[L.group]++;
    for (const L of this.legsData) {
      const desired = _v.copy(L.rest).applyMatrix4(b.matrixWorld); desired.y = 0;
      // while rearing, the front pair lifts off the ground and reaches forward
      const raised = L.k === 0 && this.rear > 0.05;
      if (raised) {
        const reach = _s.copy(L.rest); reach.y = -0.35 + 0.22 * this.rear + 0.05 * Math.sin(this.time * 7 + L.side);
        reach.z += 0.5 * this.rear; reach.x *= 0.6;
        L.foot.lerp(reach.applyMatrix4(b.matrixWorld), Math.min(dt * 10, 1)); L.stepping = false; continue;
      }
      if (L.stepping) {
        L.stepT = Math.min(L.stepT + dt / stepTime, 1);
        const e = L.stepT * L.stepT * (3 - 2 * L.stepT);
        L.foot.lerpVectors(L.from, L.to, e); L.foot.y = Math.sin(Math.PI * L.stepT) * (this.state === 'dart' ? 0.12 : 0.2);
        if (L.stepT >= 1) { L.stepping = false; L.foot.y = 0; busy[L.group]--; }
      } else if (L.foot.distanceTo(desired) > stride && busy[1 - L.group] === 0) {
        L.stepping = true; L.stepT = 0; L.from.copy(L.foot).setY(0);
        L.to.copy(desired).addScaledVector(fwd, this.speed * stepTime * 1.5); busy[L.group]++;
      } else if (L.foot.y > 0 && !L.stepping) { L.foot.y = Math.max(0, L.foot.y - dt * 2); }
    }
    // IK -> 24 instance matrices
    this.legsData.forEach((L, i) => {
      const hip = _v.copy(L.hip).applyMatrix4(b.matrixWorld);
      const out = _s.copy(L.foot).sub(hip).setY(0).normalize();
      const ankle = L.foot.clone().addScaledVector(_up, this.tarsus * 0.85).addScaledVector(out, 0.14);
      const knee = twoBone(hip, ankle, this.femur, this.tibia);
      const base = (this.slot * 24) + i * 3;
      setSeg(this.legs, base, hip, knee, 1.0);
      setSeg(this.legs, base + 1, knee, ankle, 0.8);
      setSeg(this.legs, base + 2, ankle, L.foot, 0.5);
    });
    this.legs.instanceMatrix.needsUpdate = true;
    for (const u of [this.uBody, this.uLeg]) if (u) { u.uPTime.value = this.time; u.uPWatch.value = this.watch; u.uPHit.value = this.hitT; }
  }
}

function twoBone(a, c, l1, l2) {
  const d = Math.min(a.distanceTo(c), l1 + l2 - 1e-3);
  const dir = c.clone().sub(a).normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const pole = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y).normalize(); // knees high, like a real spider
  return a.clone().addScaledVector(dir, x).addScaledVector(pole, h);
}
function setSeg(mesh, i, p0, p1, thick) {
  const d = _w.copy(p1).sub(p0); const len = d.length();
  _q.setFromUnitVectors(_up, d.divideScalar(len || 1));
  _m.compose(p0, _q, _s.set(thick, len, thick));
  mesh.setMatrixAt(i, _m);
}
