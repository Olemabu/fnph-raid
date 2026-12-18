// The Rift Road engine: loads a panorama world, walks the Bulwark R-07 through it on a loop path,
// spawns enemy waves, fires the cannon on a right answer, and dissolves one world into the next (the rift wave).
// Real-time version of the preview renderer (journey.js in the Dec 18 preview).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { rand } from './scenes/lib.js';
import { Embers, Tracers, cannonView, swarmSquad, stalkerSquad, bruteSquad, wraithSquad, wardenSquad } from './scenes/journey-fx.js';
import * as title from './scenes/title.js';
import * as dunes from './scenes/dunes.js';
import * as canyon from './scenes/canyon.js';
import * as rainforest from './scenes/rainforest.js';
import * as mangrove from './scenes/mangrove.js';
import * as reef from './scenes/reef.js';
import * as kelp from './scenes/kelp.js';
import * as wreck from './scenes/wreck.js';
import * as trench from './scenes/trench.js';
import * as snowforest from './scenes/snowforest.js';
import * as earthorbit from './scenes/earthorbit.js';
import * as moon from './scenes/moon.js';
import * as mars from './scenes/mars.js';
import * as jupiter from './scenes/jupiter.js';
import * as io from './scenes/io.js';
import * as saturn from './scenes/saturn.js';
import * as titan from './scenes/titan.js';
import * as deepspace from './scenes/deepspace.js';
import * as hyperspace from './scenes/hyperspace.js';
import * as crystal from './scenes/crystal.js';
import * as fungus from './scenes/fungus.js';

const MODS = { title, dunes, canyon, rainforest, mangrove, reef, kelp, wreck, trench, snowforest, earthorbit, moon, mars, jupiter, io, saturn, titan, deepspace, hyperspace, crystal, fungus };
export const BLEND = 2.6;
export const SPEED = { walk: 3.0, deck: 2.6, sub: 2.3, float: 4 };
export const INTRO = 3.4;

// ---------- a world: built scene, its loop path, its render target ----------
export function loadWorld(renderer, stop, { phone, W, H, seed }) {
  const mod = MODS[stop.world];
  const P = mod.build(renderer, { phone });
  const cam = P.camera; cam.aspect = W / H; cam.updateProjectionMatrix();
  if (!cam.parent) P.scene.add(cam);
  const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
  let yaw = Math.atan2(dir.x, -dir.z) + THREE.MathUtils.degToRad(stop.yaw || 0);
  let pitch = stop.pitch !== undefined ? THREE.MathUtils.degToRad(stop.pitch) : Math.asin(dir.y);
  const ground = mod.ground || null;
  const start = cam.position.clone(); if (stop.lift) start.y += stop.lift;
  let eye = ground ? start.y - ground(start.x, start.z) : 0;
  if (stop.world === 'title') { start.set(-0.6, 0, 22.5); eye = 4.2; pitch = THREE.MathUtils.degToRad(stop.finale ? 4 : 2); yaw = 0; }
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
  const side = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const groundAt = (x, z) => stop.world === 'title' ? 0 : ground ? ground(x, z) : start.y - 1.7;

  // The loop path: an ellipse that leaves the start heading forward, swings out to one side and comes back,
  // so a world can hold as many waves as its topic needs without walking off the edge of the scene.
  // Hyperspace is a straight run. Arc length is tabulated so the walking speed stays even.
  const a = stop.loop?.[0] ?? 15, b = stop.loop?.[1] ?? 4;
  const N = 512, table = new Float32Array(N + 1);
  const ell = th => [a * Math.sin(th), b * (1 - Math.cos(th))];
  for (let i = 1; i <= N; i++) { const [f0, l0] = ell((i - 1) / N * Math.PI * 2), [f1, l1] = ell(i / N * Math.PI * 2); table[i] = table[i - 1] + Math.hypot(f1 - f0, l1 - l0); }
  const per = table[N];
  const thetaAt = s => {
    s = ((s % per) + per) % per; let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m] < s) lo = m; else hi = m; }
    const k = (s - table[lo]) / Math.max(table[hi] - table[lo], 1e-6);
    return (lo + k) / N * Math.PI * 2;
  };
  const local = s => {
    if (stop.transit) return { f: s, l: 0, h: 0 };
    const th = thetaAt(s), [f, l] = ell(th);
    return { f, l, h: Math.atan2(b * Math.sin(th), a * Math.cos(th)) };
  };
  const posAt = s => {
    const { f, l } = local(s);
    const p = start.clone().addScaledVector(fwd, f).addScaledVector(side, l);
    if (stop.mode === 'walk') p.y = groundAt(p.x, p.z) + eye;
    else if (stop.mode === 'sub') { const g = ground ? ground(p.x, p.z) : -1e9; p.y = Math.max(start.y, g + 2.2); }
    else p.y = start.y;
    return p;
  };
  const headingAt = s => yaw + local(s).h;

  // env map for the cannon's metal: the world's own sky
  let env = null;
  if (P.bgScene) { const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(P.bgScene, 0, 0.1, 5000).texture; pm.dispose(); }
  else if (P.scene.environment) env = P.scene.environment;
  const embers = new Embers(); P.scene.add(embers.points);
  const blood = new Embers(400, { blood: true }); blood.u.uG.value = -7; P.scene.add(blood.points);
  const tracers = new Tracers(24, stop.mode === 'sub' ? new THREE.Color(3, 6, 8) : new THREE.Color(9, 5, 1.6)); P.scene.add(tracers.group);
  let gun = null;
  if (stop.mode !== 'sub') { gun = cannonView(env); cam.add(gun.root); }
  const muzzle = gun ? gun.muzzle : (() => { const o = new THREE.Object3D(); o.position.set(0.0, -0.45, -1.4); cam.add(o); return o; })();
  const flashLight = new THREE.PointLight(0xffa040, 0, 6, 2); flashLight.position.set(0.4, -0.25, -1.2); cam.add(flashLight);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  rt.depthTexture = new THREE.DepthTexture(W, H); rt.depthTexture.type = THREE.UnsignedIntType;
  if (stop.world === 'title') P.scene.traverse(o => { if (o.name === 'bulwark') P._mech = o; });
  const ctx = { scene: P.scene, quality: phone ? 'phone' : 'high', embers, R: rand(seed), player: start.clone(), fwd: fwd.clone(), time: 0 };
  return { stop, P, cam, rt, env, start, fwd, side, yaw, pitch, posAt, headingAt, groundAt, ctx, gun, muzzle, tracers, embers, blood, flashLight,
    s: 0, v: 0, heading: yaw, aimYaw: 0, aimPitch: 0, spin: 0, recoil: 0, lastShot: -9, shake: 0, target: null, bursts: [], wave: null,
    exposure: P.exposure ?? 1, bloom: P.bloom || { strength: 0.35, radius: 0.5, threshold: 1.2 }, near: cam.near, far: cam.far };
}

// ---------- a wave of enemies, placed ahead of where you stopped ----------
// hp: how many right answers each unit takes, so 8 questions spread over however many enemies the stop has.
export function spawnWave(world, questions, t) {
  const { stop, ctx } = world;
  const here = world.posAt(world.s), h = world.heading;
  const fwd = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), side = new THREE.Vector3(Math.cos(h), 0, Math.sin(h));
  ctx.player.copy(here); ctx.fwd.copy(fwd); ctx.time = t;
  const before = new Set(ctx.scene.children);
  const at = (lat, f, k = 0.72) => here.clone().addScaledVector(side, lat).addScaledVector(fwd, Math.max(f * k, 11));
  const squads = [];
  for (const w of stop.wave || []) {
    if (w.type === 'swarm') { const c = at(w.side, w.dist); c.y = here.y + w.h; squads.push(swarmSquad(ctx, { n: w.n, at: c, hold: 10 })); }
    if (w.type === 'brute') { const list = w.at.map(([l, f]) => { const p = at(l, f); p.y = world.groundAt(p.x, p.z); return p; }); const sq = bruteSquad(ctx, { list }); sq.units.forEach((u, i) => u.chargeAt = t + 0.4 + i * 0.5); squads.push(sq); }
    if (w.type === 'stalker') { const list = w.at.map(([l, f]) => { const p = at(l, f); p.y = world.groundAt(p.x, p.z); return p; }); squads.push(stalkerSquad(ctx, { list })); }
    if (w.type === 'wraith') { const list = w.at.map(([l, f, hh]) => { const p = at(l, f); p.y = here.y + (hh || 0); return p; }); squads.push(wraithSquad(ctx, { list })); }
    if (w.type === 'warden') { const p = at(w.at[0], w.at[1], 1); p.y = here.y + w.at[2]; const sq = wardenSquad(ctx, { at: p, scale: w.scale }); sq.openAt = t + 0.6; squads.push(sq); }
  }
  const added = ctx.scene.children.filter(o => !before.has(o));
  let units = squads.flatMap(s => s.units);
  // nearest first, the Warden's belly hatch last
  const order = u => (u.type === 'hatch' ? 1e3 : 0) + u.pos().distanceTo(here);
  units.sort((x, y) => order(x) - order(y));
  // a swarm of nine with a wave of three questions: the extra drones go down with the last hit
  const n = Math.max(questions, 1);
  if (units.length > n) { const keep = units.slice(0, n); keep[n - 1].extra = units.slice(n); units = keep; }
  units.forEach((u, i) => { u.hp = Math.floor(n / units.length) + (i < n % units.length ? 1 : 0); u.hits = 0; });
  const wave = { squads, units, added, born: t };
  world.wave = wave;
  return wave;
}
export function clearWave(world) {
  const w = world.wave; if (!w) return;
  for (const o of w.added) { o.parent?.remove(o); }
  world.wave = null; world.target = null; world.bursts.length = 0;
}
export const liveUnits = world => (world.wave?.units || []).filter(u => u.alive && !u.dead);
export const currentTarget = world => liveUnits(world)[0] || null;

// one right answer: a short burst into the target; the last of its hits kills it (and any drones riding with it)
export function fireAt(world, u, t) {
  u.hits++;
  const kill = u.hits >= u.hp;
  if (kill) u.dead = true;
  world.bursts.push({ u, t0: t, kill, h1: 0, h2: 0, done: 0 });
  world.target = u;
}
// a burst that kills exactly the enemy you shot (a drone riding with a squad leader, say), whatever its hit count
export function fireKill(world, u, t) {
  u.dead = true;
  world.bursts.push({ u, t0: t, kill: true, h1: 0, h2: 0, done: 0 });
  world.target = u;
}
// a wrong answer: the burst hits the enemy you chose, it shrugs it off and lives
export function fireMiss(world, u, t) {
  world.bursts.push({ u, t0: t, kill: false, miss: true, h1: 0, h2: 0, done: 0 });
  world.target = u;
}
// blood: a short crimson spray on the enemy that was hit, bigger on the kill, gone in under a second
function splat(world, p, t, big) {
  const R = world.ctx.R;
  world.blood.burst(p, t, { n: big ? 44 : 16, color: [0.55, 0.02, 0.03], speed: big ? 3.0 : 1.7, size: big ? 0.16 : 0.11, up: 0.6, R });
  world.blood.burst(p, t, { n: big ? 12 : 5, color: [0.3, 0.0, 0.01], speed: big ? 1.4 : 0.9, size: big ? 0.26 : 0.18, up: 0.2, R });
}

// ---------- advance a world by dt and pose its camera ----------
const _v = new THREE.Vector3();
export function step(world, t, dt, { speed = 0, pitchOverride = null, intro = -1, aim = null } = {}) {
  const { stop, cam, ctx } = world;
  world.v += (speed - world.v) * Math.min(dt * 2.2, 1);
  world.s += world.v * dt;
  const pos = world.posAt(world.s);
  // heading follows the path, smoothed
  const hw = world.headingAt(world.s);
  let dh = hw - world.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); world.heading += dh * Math.min(dt * 3, 1);
  // a heavy walk: footfall dip every 0.9 m, a little roll; underwater and in space a slow drift instead
  const bobAmp = stop.mode === 'walk' || stop.mode === 'deck' ? Math.min(world.v / 3, 1) : 0;
  const ph = world.s / 1.8 * Math.PI * 2;
  pos.y += bobAmp * (-0.07 * Math.abs(Math.sin(ph / 2)) + 0.035);
  if (stop.mode === 'sub' || stop.mode === 'float') pos.y += Math.sin(t * 0.9) * 0.08;
  cam.position.copy(pos);
  ctx.player.copy(pos); ctx.time = t; ctx.fwd.set(Math.sin(world.heading), 0, -Math.cos(world.heading));
  // aim: the player's own aim during a fight (main.js passes it in); otherwise turn toward the enemy being hit,
  // and ease back to the path when nothing is happening
  const tgt = aim ? null : world.bursts.find(b => !b.done)?.u || null;
  let wantY = 0, wantP = 0, aimRate = 4;
  if (aim) { wantY = aim.yaw; wantP = aim.pitch; aimRate = 14; }
  else if (tgt) { const d = tgt.pos().sub(pos); wantY = Math.atan2(d.x, -d.z) - world.heading; wantY = Math.atan2(Math.sin(wantY), Math.cos(wantY)); wantP = Math.atan2(d.y, Math.hypot(d.x, d.z)) - world.pitch; wantY = THREE.MathUtils.clamp(wantY, -0.6, 0.6); wantP = THREE.MathUtils.clamp(wantP, -0.35, 0.45); }
  world.aimYaw += (wantY - world.aimYaw) * Math.min(dt * aimRate, 1); world.aimPitch += (wantP - world.aimPitch) * Math.min(dt * aimRate, 1);
  world.shake = Math.max(0, world.shake - dt * 2.5);
  const sh = world.shake * world.shake, jx = (Math.random() - 0.5) * 0.05 * sh, jy = (Math.random() - 0.5) * 0.05 * sh;
  const pitch = (pitchOverride ?? world.pitch) + world.aimPitch;
  const roll = bobAmp * 0.008 * Math.sin(ph / 2) + world.recoil * 0.004;
  cam.rotation.set(0, 0, 0); cam.rotation.order = 'YXZ';
  cam.rotation.y = -(world.heading + world.aimYaw) + jx; cam.rotation.x = pitch + world.recoil * 0.01 + jy; cam.rotation.z = roll;
  // the prologue's establishing shot: the title camera pushing in on the parked Bulwark; then you take the controls
  if (intro >= 0 && intro < INTRO) {
    const k = intro / INTRO; cam.position.set(-0.6, 2.4, 22.5 - 1.2 * k); cam.rotation.set(0, 0, 0); cam.lookAt(1.0, 6.6, -8);
    if (world.gun) world.gun.root.visible = false; if (world.P._mech) world.P._mech.visible = true;
  } else if (stop.world === 'title') { if (world.gun) world.gun.root.visible = true; if (world.P._mech) world.P._mech.visible = false; }
  cam.updateMatrixWorld(true);
  // bursts
  let firing = false, live = null;
  for (const b of world.bursts) {
    if (b.done) continue;
    const age = t - b.t0; firing = true; live = b;
    if (!b.h1 && age >= 0.12) { b.h1 = 1; b.u.hit(t); if (!b.miss) splat(world, b.u.pos(), t, false); }
    if (!b.h2 && age >= 0.26) { b.h2 = 1; if (b.kill) { b.u.hit(t); splat(world, b.u.pos(), t, true); } }
    if (age >= 0.42) {
      b.done = 1;
      if (b.kill) { b.u.kill(t); b.u.alive = false; for (const x of b.u.extra || []) { x.kill(t); x.alive = false; } }
    }
    break; // one burst at a time
  }
  world.bursts = world.bursts.filter(b => !b.done);
  world.spin += (firing ? 1 : -0.6) * dt * 3; world.spin = THREE.MathUtils.clamp(world.spin, 0, 1);
  if (world.gun) world.gun.spin.rotation.z += world.spin * dt * 45;
  world.recoil = Math.max(0, world.recoil - dt * 12);
  if (firing && t - world.lastShot >= 0.06) {
    world.lastShot = t; world.recoil = 1;
    const b = live;
    const from = world.muzzle.getWorldPosition(new THREE.Vector3());
    const to = b.u.pos().add(_v.set((ctx.R() - 0.5) * 0.5, (ctx.R() - 0.5) * 0.5, (ctx.R() - 0.5) * 0.5));
    world.tracers.fire(from, to, t, stop.mode === 'sub' ? 0.03 : 0.045);
    if (ctx.R() < 0.4) world.embers.burst(to, t, { n: 4, color: [1, 0.7, 0.3], speed: 3, size: 0.06, up: 0.5, R: ctx.R });
  }
  const flick = firing && Math.floor(t * 24) % 2 === 0;
  if (world.gun) {
    world.gun.flash.visible = flick; world.gun.flash.rotation.z = ctx.R() * 6.28; world.gun.flash.scale.setScalar(0.8 + ctx.R() * 0.5);
    world.gun.root.position.z = -0.55 + world.recoil * 0.025;
  }
  world.flashLight.intensity = flick ? 30 : 0;
  world.tracers.update(t);
  world.embers.u.uT.value = t; world.embers.u.uScale.value = world.rt.height * 0.9;
  world.blood.u.uT.value = t; world.blood.u.uScale.value = world.rt.height * 0.9;
  if (world.wave) for (const s of world.wave.squads) s.update(dt, t);
  if (world.P.update) world.P.update(t + 4);
  return firing;
}

export function renderWorld(renderer, world) {
  const { P, cam, rt } = world;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); const ac = renderer.autoClear; renderer.autoClear = false; renderer.clear();
  if (P.bgScene) { P.bgCam.quaternion.copy(cam.getWorldQuaternion(new THREE.Quaternion())); P.bgCam.fov = cam.fov; P.bgCam.aspect = cam.aspect; P.bgCam.updateProjectionMatrix(); renderer.render(P.bgScene, P.bgCam); renderer.clearDepth(); }
  renderer.render(P.scene, cam);
  renderer.autoClear = ac; renderer.setRenderTarget(null);
}

export function resizeWorld(world, W, H) {
  world.rt.setSize(W, H);
  world.cam.aspect = W / H; world.cam.updateProjectionMatrix();
}

// free a world's GPU memory once the rift has carried you out of it
export function disposeWorld(world) {
  if (!world) return;
  const seen = new Set();
  const free = root => root && root.traverse(o => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { if (seen.has(m)) continue; seen.add(m); for (const v of Object.values(m)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); } m.dispose(); }
  });
  free(world.P.scene); free(world.P.bgScene);
  for (const v of [world.P.scene.environment, world.P.scene.background, world.env]) if (v && v.isTexture) v.dispose();
  world.rt.depthTexture?.dispose(); world.rt.dispose();
}

// ---------- composite: the rift wave dissolves world A into world B from the horizon in ----------
export function makeComposite(renderer, W, H, { phone }) {
  const shader = {
    uniforms: { tDiffuse: { value: null }, tA: { value: null }, dA: { value: null }, tB: { value: null }, nA: { value: 0.1 }, fA: { value: 1000 },
      p: { value: 0 }, eA: { value: 1 }, eB: { value: 1 }, time: { value: 0 }, aspect: { value: W / H }, blend: { value: 0 }, hurt: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `#include <packing>
      uniform sampler2D tA, dA, tB; uniform float nA, fA, p, eA, eB, time, aspect, blend, hurt; varying vec2 vUv;
      float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      vec3 pain(vec3 c){ vec2 d = vUv - 0.5; float v = smoothstep(0.25, 0.75, length(d * vec2(aspect, 1.0)) / aspect * 1.4); return mix(c, vec3(2.4, 0.15, 0.05), v * hurt * 0.85); }
      void main(){
        vec3 a = texture2D(tA, vUv).rgb * eA;
        if (blend < 0.5) { gl_FragColor = vec4(pain(a), 1.0); return; }
        vec3 b = texture2D(tB, vUv).rgb * eB;
        float z = texture2D(dA, vUv).x;
        float dist = z >= 1.0 ? 1e5 : -perspectiveDepthToViewZ(z, nA, fA);
        vec2 q = vUv * vec2(aspect, 1.0);
        float n = vn(q * 5.0 + vec2(0.0, time * 0.6)) * 0.6 + vn(q * 13.0 - vec2(time * 0.9, 0.0)) * 0.4;
        float pe = p * p * (3.0 - 2.0 * p);
        float logR = mix(log(3000.0), log(0.02), pe);
        float x = log(max(dist, 0.01)) - logR + (n - 0.5) * 1.1;
        float m = smoothstep(-0.06, 0.06, x);
        float edge = exp(-x * x / 0.006) * (1.0 - pe * 0.6);
        vec3 rift = vec3(5.0, 0.9, 0.35) * edge + vec3(2.5, 1.6, 1.2) * exp(-x * x / 0.0006) * 0.6;
        gl_FragColor = vec4(pain(mix(a, b, m) + rift), 1.0);
      }`,
  };
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
  const pass = new ShaderPass(shader); composer.addPass(pass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(phone ? W / 2 : W, phone ? H / 2 : H), 0.35, 0.5, 1.2); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fxaa = new ShaderPass(FXAAShader); fxaa.uniforms.resolution.value.set(1 / W, 1 / H); composer.addPass(fxaa);
  return {
    setSize(w, h) { composer.setSize(w, h); bloom.setSize(phone ? w / 2 : w, phone ? h / 2 : h); fxaa.uniforms.resolution.value.set(1 / w, 1 / h); pass.uniforms.aspect.value = w / h; },
    dispose() { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); bloom.dispose(); },
    render(A, B, p, time, hurt = 0) {
      const u = pass.uniforms;
      u.tA.value = A.rt.texture; u.dA.value = A.rt.depthTexture; u.nA.value = A.near; u.fA.value = A.far; u.eA.value = A.exposure;
      u.blend.value = B ? 1 : 0; u.p.value = p; u.time.value = time; u.hurt.value = hurt;
      if (B) { u.tB.value = B.rt.texture; u.eB.value = B.exposure; }
      const mix = (x, y) => B ? x + (y - x) * p : x;
      bloom.strength = mix(A.bloom.strength, B?.bloom.strength); bloom.radius = mix(A.bloom.radius, B?.bloom.radius); bloom.threshold = mix(A.bloom.threshold, B?.bloom.threshold);
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
      composer.render();
    },
  };
}
