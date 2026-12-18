// FNPH Raid journey: shared effects - embers, tracers, muzzle flash, the Bulwark R-07 cannon view, and the enemy squads
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand } from './lib.js';
import { DelusionSwarm, patchDelusionBone } from './delusion.js';
import { ParanoiaStalker, patchParanoiaChitin, makeStalkerLegs } from './paranoia.js';
import { ManiaMotion, patchManiaArmor, armorPlate } from './mania.js';
import { TentacleSet } from './tentacle.js';
import { patchWardenHull, WardenHatches } from './warden.js';
import { droneGeometry, stalkerGeometry, bruteGeometry, wraithBodyGeometry, wardenGeometry } from './enemy-geo.js';

export const ENEMY_SCALE = 0.75;   // Nelson, Dec 16: enemies a quarter smaller

// ---------- embers: one Points draw for every burst in a world ----------
export class Embers {
  constructor(max = 1200, { blood = false } = {}) {
    this.max = max; this.next = 0;
    const g = new THREE.BufferGeometry();
    this.p0 = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.born = new Float32Array(max).fill(-99); this.col = new Float32Array(max * 3); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.p0, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(this.v, 3));
    g.setAttribute('aBorn', new THREE.BufferAttribute(this.born, 1));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.u = { uT: { value: 0 }, uScale: { value: 400 }, uG: { value: -3.5 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: blood ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aVel, aCol; attribute float aBorn, aSize; uniform float uT, uScale, uG; varying vec3 vC; varying float vA;
        void main(){ float age = uT - aBorn; float life = 1.1;
          vec3 p = position + aVel * age * (1.0 - 0.35 * age) + vec3(0.0, 0.5 * uG * age * age, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float k = clamp(age / life, 0.0, 1.0);
          vA = (age < 0.0 || age > life) ? 0.0 : (1.0 - k) * (1.0 - k);
          vC = ${blood ? 'aCol' : 'aCol * (1.0 + 3.0 * (1.0 - k))'};
          gl_PointSize = vA > 0.0 ? aSize * uScale / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: blood
        // blood is opaque-ish and dark, not a glow: it reads against bright skies as well as dark ones
        ? `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, min(1.0, vA * 1.6) * (1.0 - r * r)); }`
        : `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC * vA * (1.0 - r), 1.0); }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.g = g;
  }
  burst(pos, t, { n = 60, speed = 4, color = [1.0, 0.35, 0.08], size = 0.12, up = 1.5, R = Math.random }) {
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % this.max;
      this.p0.set([pos.x + (R() - 0.5) * 0.4, pos.y + (R() - 0.5) * 0.4, pos.z + (R() - 0.5) * 0.4], i * 3);
      const th = R() * 6.283, ph = Math.acos(2 * R() - 1), s = speed * (0.3 + 0.7 * R());
      this.v.set([Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s * 0.7 + up, Math.sin(ph) * Math.sin(th) * s], i * 3);
      this.born[i] = t - R() * 0.05; const w = 0.7 + 0.6 * R(); this.col.set([color[0] * w, color[1] * w, color[2] * w], i * 3); this.size[i] = size * (0.5 + R());
    }
    for (const a of ['position', 'aVel', 'aBorn', 'aCol', 'aSize']) this.g.attributes[a].needsUpdate = true;
  }
}

// ---------- tracers ----------
export class Tracers {
  constructor(n = 24, color = new THREE.Color(9, 5, 1.6)) {
    this.list = []; this.group = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0, -0.5);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; this.group.add(m); this.list.push({ m, born: -9 });
    }
    this.k = 0;
  }
  fire(from, to, t, width = 0.045) {
    const it = this.list[this.k++ % this.list.length]; it.born = t; it.from = from.clone(); it.to = to.clone(); it.width = width;
  }
  update(t) {
    for (const it of this.list) {
      const age = t - it.born; if (age < 0 || age > 0.09) { it.m.visible = false; continue; }
      // a short bright bolt that travels from the muzzle to the target in 0.09 s
      const k = age / 0.09, d = it.to.clone().sub(it.from), L = d.length();
      const head = it.from.clone().addScaledVector(d, Math.min(1, k * 1.3)), len = Math.min(L * 0.35, 6);
      it.m.position.copy(head); it.m.lookAt(head.clone().add(d)); it.m.scale.set(it.width, it.width, len); it.m.visible = true;
      it.m.material.opacity = 1 - k * 0.5;
    }
  }
}

// ---------- the Bulwark R-07 rotary cannon, seen from the cockpit (lower right) ----------
export function cannonView(envMap) {
  const root = new THREE.Group();
  const gun = new THREE.MeshStandardMaterial({ color: 0x2c2f33, metalness: 0.85, roughness: 0.36, envMap, envMapIntensity: 1.8 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xb8b09a, metalness: 0.15, roughness: 0.55, envMap, envMapIntensity: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.4, roughness: 0.7, envMap, envMapIntensity: 0.4 });
  const hazard = new THREE.MeshStandardMaterial({ color: 0xc89a2a, metalness: 0.2, roughness: 0.5, envMap, envMapIntensity: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.4, 0.8) });
  // gauntlet running out of the bottom-right corner, the receiver on top of it
  const cyl = (r1, r2, l, m, x, y, z, seg = 20) => { const c = new THREE.CylinderGeometry(r1, r2, l, seg); c.rotateX(Math.PI / 2); const o = new THREE.Mesh(c, m); o.position.set(x, y, z); root.add(o); return o; };
  const gauntlet = cyl(0.1, 0.125, 0.55, paint, 0.03, -0.11, 0.32); gauntlet.rotation.x = 0.18;
  cyl(0.128, 0.128, 0.05, hazard, 0.03, -0.1, 0.06);
  cyl(0.088, 0.096, 0.44, gun, 0, 0, -0.1);                                   // receiver
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.096, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dark); cap.rotation.x = Math.PI / 2; cap.position.z = 0.12; root.add(cap);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.36), dark); rail.position.set(0, 0.1, -0.1); root.add(rail);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.005, 6, 32), glow); ring.position.z = -0.02; root.add(ring);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.11, 20), paint); drum.rotation.z = Math.PI / 2; drum.position.set(0.16, -0.05, -0.06); root.add(drum);
  const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.03, 20), hazard); drumBand.rotation.z = Math.PI / 2; drumBand.position.set(0.16, -0.05, -0.06); root.add(drumBand);
  const chute = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.12, -0.02, -0.12), new THREE.Vector3(0.06, 0.02, -0.16), new THREE.Vector3(0.02, 0.05, -0.2)]), 12, 0.022, 8), dark); root.add(chute);
  // the six-barrel cluster spins on its own group
  const spin = new THREE.Group(); spin.position.set(0, -0.01, -0.34); root.add(spin);
  const bar = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const c = new THREE.CylinderGeometry(0.016, 0.018, 0.78, 10, 1); c.rotateX(Math.PI / 2); c.translate(Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.39); bar.push(c);
    const bore = new THREE.CylinderGeometry(0.009, 0.009, 0.01, 8); bore.rotateX(Math.PI / 2); bore.translate(Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.785); }
  spin.add(new THREE.Mesh(mergeGeometries(bar), gun));
  for (const [z, r, l] of [[-0.06, 0.075, 0.07], [-0.4, 0.07, 0.04], [-0.72, 0.072, 0.06]]) { const c = new THREE.CylinderGeometry(r, r, l, 18); c.rotateX(Math.PI / 2); const m = new THREE.Mesh(c, z < -0.6 ? hazard : gun); m.position.z = z; spin.add(m); }
  const hub = new THREE.CylinderGeometry(0.022, 0.022, 0.8, 8); hub.rotateX(Math.PI / 2); hub.translate(0, 0, -0.4); spin.add(new THREE.Mesh(hub, dark));
  // muzzle flash: two crossed additive cards and a star at the end of the barrels
  const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.4, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: flashTexture(), fog: false });
  const flash = new THREE.Group(); flash.position.set(0, -0.01, -1.12); root.add(flash);
  for (const r of [0, Math.PI / 2]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.34), fm); pl.rotation.set(Math.PI / 2, 0, r); pl.rotateX(0); pl.position.z = -0.05; flash.add(pl); }
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm); flash.add(star); flash.visible = false;
  root.position.set(0.3, -0.27, -0.55); root.rotation.set(0.03, 0.1, 0); root.scale.setScalar(0.85);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, -0.01, -1.15); root.add(muzzle);
  return { root, spin, flash, muzzle, star };
}
function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,200,120,0.8)'); g.addColorStop(1, 'rgba(255,80,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}

// ---------- enemy squads: every unit has pos(), hit(t), kill(t), alive ----------
// ctx: { scene, ground(x,z)|null, quality, embers, R, player: Vector3 }
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());

export function swarmSquad(ctx, { n = 8, at, scale = 1.7, hold = 9 }) {
  const mat = patchDelusionBone(new THREE.MeshStandardMaterial(), { quality: ctx.quality });
  const s = scale * ENEMY_SCALE;
  const sw = new DelusionSwarm(geo('drone' + ctx.quality, () => droneGeometry(ctx.quality)).clone(), mat, { count: n, centre: at.clone(), radius: 2.2 * s, random: ctx.R, scale: s, speed: 2.4 * s });
  ctx.scene.add(sw.mesh);
  const units = sw.d.map((d, i) => ({ type: 'drone', alive: true, pos: () => d.p.clone(), hit: () => sw.hit(i), kill: t => { sw.kill(i); ctx.embers.burst(d.p, t, { n: 40, color: [0.9, 1.0, 0.55], speed: 3, size: 0.09, R: ctx.R }); } }));
  return { units, update(dt, t) {
    // the swarm closes in to hover in front of the player, then holds there
    const want = ctx.player.clone().add(ctx.fwd.clone().multiplyScalar(hold)); want.y = Math.max(want.y + 1.6, at.y - 2);
    sw.centre.lerp(want, Math.min(dt * 0.45, 1)); sw.update(dt);
  } };
}

export function stalkerSquad(ctx, { list }) {
  const quality = ctx.quality, n = list.length;
  const bodyMat = patchParanoiaChitin(quality === 'high' ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial(), { quality });
  const legs = makeStalkerLegs({ quality, count: n });
  const bodyGeo = geo('stalker' + quality, () => stalkerGeometry(quality, rand(7)));
  const units = [];
  list.forEach((p, i) => {
    const holder = new THREE.Group(); holder.position.set(0, p.y, 0); holder.scale.setScalar(1.7 * ENEMY_SCALE); ctx.scene.add(holder);
    const body = new THREE.Mesh(bodyGeo, bodyMat); holder.add(body);
    // stalker works in holder space: ground at y = 0
    const inv = 1 / holder.scale.x; body.position.set(p.x * inv, 0.62, p.z * inv);
    holder.position.set(0, p.y, 0);
    const tgt = new THREE.Vector3();
    const st = new ParanoiaStalker(body, legs, { slot: i, random: ctx.R, target: tgt });
    const u = { type: 'stalker', alive: true, holder, body, st, tgt, dying: -1,
      pos: () => body.getWorldPosition(new THREE.Vector3()),
      hit: () => st.hit(),
      kill: t => { u.alive = false; u.dying = t; ctx.embers.burst(u.pos(), t, { n: 70, color: [1.0, 0.25, 0.06], speed: 3.5, R: ctx.R }); } };
    units.push(u);
  });
  // legs live in holder space too: they share the first holder's transform, so all holders use one transform
  units.forEach(u => { u.holder.position.copy(units[0].holder.position); });
  units[0].holder.add(legs);
  return { units, update(dt, t) {
    for (const u of units) {
      u.tgt.copy(ctx.player).sub(u.holder.position).divideScalar(u.holder.scale.x);
      // keep the stand-off: stop creeping toward the player inside 8 m
      const d = u.body.position.distanceTo(new THREE.Vector3(u.tgt.x, u.body.position.y, u.tgt.z)) * u.holder.scale.x;
      if (u.dying < 0) { if (d < 8 && u.st.state !== 'freeze') u.st.setState('freeze', 0.6); u.st.update(dt); }
      else { const k = Math.min((t - u.dying) / 0.35, 1); u.body.scale.setScalar(Math.max(1 - k, 0.001)); u.body.position.y -= dt * 1.2; u.st.update(dt * 0.2); }
    }
  } };
}

export function bruteSquad(ctx, { list }) {
  const units = [];
  for (const p of list) {
    const mat = patchManiaArmor(new THREE.MeshStandardMaterial(), { quality: ctx.quality });
    const holder = new THREE.Group(); holder.position.set(p.x, p.y, p.z); holder.scale.setScalar(1.35 * ENEMY_SCALE); ctx.scene.add(holder);
    const o = new THREE.Group(); o.add(new THREE.Mesh(geo('brute', bruteGeometry), mat)); holder.add(o);
    o.rotation.y = Math.atan2(ctx.player.x - p.x, ctx.player.z - p.z);
    const mo = new ManiaMotion(o, { random: ctx.R, onSkid: (q, d, k) => { if (ctx.R() < 0.5) ctx.embers.burst(o.localToWorld(new THREE.Vector3(0, 0.05, 0.9)), ctx.time, { n: 2, color: [1, 0.55, 0.2], speed: 2, size: 0.06, up: 0.6, R: ctx.R }); } });
    const u = { type: 'brute', alive: true, holder, o, mo, mat, dying: -1, heatKick: 0, charged: false,
      pos: () => o.localToWorld(new THREE.Vector3(0, 1.0, 0.4)),
      hit: () => { u.heatKick = 1; },
      kill: t => { u.alive = false; u.dying = t; ctx.embers.burst(u.pos(), t, { n: 110, color: [1.0, 0.32, 0.06], speed: 5, size: 0.16, R: ctx.R }); } };
    units.push(u);
  }
  return { units, update(dt, t) {
    for (const u of units) {
      if (u.dying < 0) {
        // charge at the player once, stop 8 m short (stand-off)
        if (!u.charged && t > u.chargeAt) {
          const to = ctx.player.clone(); const local = u.holder.worldToLocal(to.clone());
          const d = local.clone().setY(0); const L = d.length(); if (L > 8 / u.holder.scale.x) d.setLength(L - 8 / u.holder.scale.x);
          u.mo.charge(d.setY(0)); u.charged = true;
        }
        u.mo.update(dt, t); u.heatKick = Math.max(0, u.heatKick - dt * 4);
        u.mat.userData.setHeat(Math.min(1, u.mo.heat + u.heatKick)); u.mat.userData.setTime(t);
      } else {
        const k = Math.min((t - u.dying) / 1.1, 1), e = k * k * (3 - 2 * k);
        u.o.rotation.z = 1.45 * e; u.o.position.y = -0.9 * k * k; u.mat.userData.setHeat(Math.max(0, 1 - k * 1.5));
      }
    }
  } };
}

export function wraithSquad(ctx, { list }) {
  const n = list.length, per = 7;
  const tent = new TentacleSet({ count: n * per, quality: ctx.quality, geometry: { length: 1.75 } });
  tent.mesh.frustumCulled = false; ctx.scene.add(tent.mesh);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b2530, roughness: 0.38 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3.2, 2.9) });
  const units = list.map((p, i) => {
    const w = new THREE.Group(); w.position.copy(p); w.scale.setScalar(2.2 * ENEMY_SCALE);
    w.add(new THREE.Mesh(geo('wraith', wraithBodyGeometry), bodyMat));
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), eyeMat); e.position.set(s * 0.15, 0.08, 0.42); w.add(e); }
    ctx.scene.add(w);
    tent.arrangeUnderBody(i * per, per, { radius: 0.18, height: -0.15, spread: 0.6, random: ctx.R });
    const u = { type: 'wraith', alive: true, w, base: p.clone(), dying: -1, ph: ctx.R() * 6,
      pos: () => w.position.clone(),
      hit: () => tent.hit(i * per, per, ctx.time, ctx.fwd.clone()),
      kill: t => { u.alive = false; u.dying = t; tent.hit(i * per, per, t, ctx.fwd.clone()); ctx.embers.burst(w.position, t, { n: 80, color: [0.3, 1.0, 0.95], speed: 3, size: 0.13, up: 0.6, R: ctx.R }); } };
    return u;
  });
  return { units, update(dt, t) {
    units.forEach((u, i) => {
      // drift in toward the player, hold at about 10 m, bob and turn to face
      const want = ctx.player.clone().add(ctx.fwd.clone().multiplyScalar(10)).add(u.base.clone().sub(ctx.player).setY(0).normalize().multiplyScalar(0));
      want.y = u.base.y; want.x = u.base.x + (want.x - u.base.x) * 0.5;
      if (u.dying < 0) u.w.position.lerp(new THREE.Vector3(want.x, u.base.y + Math.sin(t * 1.1 + u.ph) * 0.15, want.z), Math.min(dt * 0.35, 1));
      else { const k = Math.min((t - u.dying) / 0.6, 1); u.w.scale.setScalar(2.2 * ENEMY_SCALE * Math.max(1 - k, 0.001)); u.w.position.y -= dt * 0.8; }
      u.w.lookAt(ctx.player.x, u.w.position.y, ctx.player.z);
      u.w.updateMatrixWorld(); tent.followParent(i * per, per, u.w.matrixWorld);
    });
    tent.update(t);
  } };
}

export function wardenSquad(ctx, { at, scale = 2.2 }) {
  const mat = patchWardenHull(new THREE.MeshStandardMaterial(), { quality: ctx.quality });
  const ship = new THREE.Mesh(geo('warden', wardenGeometry), mat); ship.position.copy(at); ship.scale.setScalar(scale);
  ctx.scene.add(ship);
  const hatches = new WardenHatches(mat, { count: 4 });
  const local = [[0, -0.565, 1.9], [-1.58, -0.05, -1.6], [1.58, -0.05, -1.6]];
  let opened = false, dead = -1;
  const unit = i => ({ type: 'hatch', alive: true, pos: () => ship.localToWorld(new THREE.Vector3(...local[i])), hit: () => hatches.hit(i),
    kill: t => { hatches.kill(i); ctx.embers.burst(ship.localToWorld(new THREE.Vector3(...local[i])), t, { n: 90, color: [1, 0.4, 0.1], speed: 5, size: 0.2, R: ctx.R }); } });
  const units = [unit(1), unit(2), unit(0)];
  const sq = { units, ship, update(dt, t) {
    if (!opened && t > sq.openAt) { hatches.open(0); hatches.open(1); hatches.open(2); opened = true; }
    hatches.update(dt, t);
    if (dead < 0 && units.every(u => !u.alive)) { dead = t; ctx.embers.burst(ship.position, t, { n: 220, color: [1, 0.45, 0.12], speed: 9, size: 0.35, R: ctx.R }); }
    if (dead < 0) { ship.rotation.set(-0.3 + Math.sin(t * 0.7) * 0.04, Math.atan2(ctx.player.x - ship.position.x, ctx.player.z - ship.position.z) + 0.35, Math.sin(t * 0.5) * 0.05); ship.position.y = at.y + Math.sin(t * 0.9) * 0.4; }
    else { const k = t - dead; ship.rotation.z += dt * 0.6; ship.rotation.x -= dt * 0.25; ship.position.y = at.y - 4 * k * k; if (ctx.R() < 0.6) ctx.embers.burst(ship.position, t, { n: 6, color: [1, 0.5, 0.15], speed: 4, size: 0.3, R: ctx.R }); }
  } };
  return sq;
}
