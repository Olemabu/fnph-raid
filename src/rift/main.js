// FNPH Raid: The Rift Road. One continuous journey through every MCQ in the deck.
// Twenty panorama worlds, one syllabus topic each, Barnawa first and last. You walk, a wave of enemies meets you,
// each enemy falls to right answers, then you walk on; when a world's topic is done the rift wave carries you to the next.
// Opened from the FNPH Raid home screen (src/rift-launch.js). Answers go through the game's own grade(), so mastery
// is shared with every other mode. Your place is saved after every answer under fnphraid.rift.v1.
import * as THREE from 'three';
import { ROUTE, CHAPTERS } from './scenes/journey-route.js';
import { BLEND, SPEED, INTRO, loadWorld, spawnWave, clearWave, liveUnits, currentTarget, fireAt, fireKill, fireMiss, step, renderWorld, resizeWorld, disposeWorld, makeComposite } from './engine.js';

const KEY = 'fnphraid.rift.v1';
const WAVE_SIZE = 8;
const FIRST_WALK = 8, NEXT_WALK = 12, TRANSIT_TIME = 4.2;
const NAMES = { swarm: 'Delusion swarm', brute: 'Mania brute', stalker: 'Paranoia stalker', wraith: 'Dementia wraith', warden: 'Asylum Warden' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.v === 1 ? v : null; } catch (e) { return null; } };
const persist = s => { try { s.updated = Date.now(); localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } };

const CSS = `
#riftRoot{position:fixed;inset:0;z-index:2147483000;background:#000;color:#f2ead8;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#riftRoot canvas{display:block;position:absolute;inset:0;width:100%;height:100%}
#riftRoot button{font:inherit;color:inherit;cursor:pointer}
.rfHud{position:absolute;inset:0;pointer-events:none}
.rfWhere{position:absolute;left:max(16px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));text-shadow:0 1px 3px #000,0 0 12px #000;max-width:46vw}
.rfWhere .rf-ch{font-size:12px;letter-spacing:.18em;text-transform:uppercase;opacity:.9}
.rfWhere .rf-nm{font-size:clamp(18px,2.6vw,28px);font-weight:700;margin-top:2px}
.rfWhere .rf-tp{font-size:clamp(13px,1.5vw,16px);opacity:.92;margin-top:2px}
.rfWhere .rf-st{font-size:13px;opacity:.75;margin-top:3px}
.rfMap{position:absolute;right:max(12px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));width:min(360px,44vw);height:auto;aspect-ratio:360/150;background:rgba(8,8,12,.55);border:1px solid rgba(255,255,255,.15);border-radius:10px}
.rfRet{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border:2px solid rgba(255,255,255,.55);border-radius:50%;transition:border-color .15s,transform .15s}
.rfRet.rf-lock{border-color:#ffd27a;transform:scale(1.25);box-shadow:0 0 10px rgba(255,210,122,.8)}
.rfRet:after{content:"";position:absolute;left:11px;top:11px;width:4px;height:4px;background:rgba(255,255,255,.8);border-radius:50%}
.rfCap{position:absolute;left:50%;top:40%;transform:translateX(-50%);width:min(720px,86vw);padding:10px 18px;background:rgba(6,6,10,.62);border-left:3px solid #e0a040;border-radius:6px;font-size:clamp(15px,2vw,21px);line-height:1.35;text-shadow:0 1px 2px #000;opacity:0;transition:opacity .4s}
.rfWave{margin-top:8px;font-size:15px;letter-spacing:.04em;min-height:1.3em}
.rfWave b{font-size:16px}
.rfPauseBtn{position:absolute;right:max(12px,env(safe-area-inset-right));top:calc(max(10px,env(safe-area-inset-top)) + min(360px,44vw) * .4167 + 8px);pointer-events:auto;background:rgba(10,10,14,.7);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:8px 14px}
.rfQ{position:absolute;left:max(12px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom));width:min(430px,40vw);max-height:54vh;overflow:auto;background:rgba(8,9,13,.84);border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:10px 12px;pointer-events:auto;box-shadow:0 8px 30px rgba(0,0,0,.6)}
.rfQ[hidden]{display:none}
.rfQ .rf-meta{font-size:12px;letter-spacing:.06em;opacity:.8;display:flex;flex-wrap:wrap;gap:4px 12px;margin-bottom:6px}
.rfQ .rf-meta .rf-pq{color:#ffd27a;font-weight:700}
.rfStem{position:absolute;left:max(14px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));width:min(600px,50vw);max-height:34vh;overflow:auto;background:rgba(8,9,13,.8);border:1px solid rgba(255,255,255,.16);border-left:3px solid #ff7a5a;border-radius:10px;padding:9px 12px;pointer-events:auto}
.rfStem[hidden]{display:none}
.rfStem .rf-meta{font-size:12px;letter-spacing:.06em;opacity:.85;display:flex;flex-wrap:wrap;gap:3px 12px;margin-bottom:5px}
.rfStem .rf-meta .rf-pq{color:#ffd27a;font-weight:700}
.rfStem .rf-stem{font-size:clamp(14px,1.75vw,18px);line-height:1.36}
#riftRoot.rf-asking .rfWhere{display:none}
.rfQ .rf-help{font-size:12px;opacity:.75;margin:0 0 7px}
.rfQ .rf-opts{display:grid;gap:6px}
.rfQ .rf-opt{display:flex;gap:9px;align-items:flex-start;text-align:left;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:7px 9px;font-size:clamp(13px,1.5vw,16px);line-height:1.28}
.rfQ .rf-opt .rf-k{flex:0 0 auto;min-width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:#000;border:2px solid #fff}
.rfQ .rf-opt.rf-aimed{outline:2px solid #ffd27a;outline-offset:1px}
.rfTags{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.rfTag{position:absolute;left:0;top:0;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:2px solid #fff;color:#000;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px rgba(0,0,0,.7),0 2px 8px rgba(0,0,0,.8);will-change:transform}
.rfTag i{position:absolute;left:50%;top:100%;width:2px;margin-left:-1px;background:rgba(255,255,255,.85);box-shadow:0 0 2px #000;height:var(--l,14px)}
.rfTag.rf-edge i{display:none}
.rfTag.rf-lock{box-shadow:0 0 0 3px #000,0 0 0 6px #ffd27a,0 0 18px rgba(255,210,122,.9)}
.rfTag.rf-edge{opacity:.75;width:24px;height:24px;margin:-12px 0 0 -12px;font-size:14px}
.rfTag.rf-gone{display:none}
.rfFire{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));width:92px;height:92px;border-radius:50%;border:3px solid #ffd27a;background:rgba(190,60,30,.55);font-weight:800;font-size:18px;letter-spacing:.08em;pointer-events:auto;touch-action:none;box-shadow:0 4px 18px rgba(0,0,0,.6)}
.rfFire:active,.rfFire.rf-down{background:rgba(255,120,60,.8)}
.rfFire[hidden]{display:none}
.rfHint{position:absolute;left:50%;top:calc(50% + 34px);transform:translateX(-50%);font-size:14px;padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.55);opacity:0;transition:opacity .3s;white-space:nowrap}
.rfQ .rf-opt.rf-focus{outline:2px solid #ffd27a;outline-offset:1px}
.rfQ .rf-opt.rf-right{background:rgba(60,170,90,.45);border-color:#8fe08a}
.rfQ .rf-opt.rf-wrong{background:rgba(190,50,40,.5);border-color:#ff7a5a}
.rfQ .rf-opt:disabled{cursor:default}
.rfQ .rf-teach{margin-top:10px;padding:10px 12px;border-left:3px solid #ff7a5a;background:rgba(255,255,255,.05);border-radius:6px;font-size:clamp(14px,1.6vw,16px);line-height:1.4}
.rfQ .rf-teach p{margin:4px 0}
.rfQ .rf-go{margin-top:10px;width:100%;padding:11px;border-radius:8px;border:1px solid #ffd27a;background:rgba(255,210,122,.16);font-weight:700}
.rfQ .rf-go.rf-focus{outline:2px solid #ffd27a;outline-offset:2px}
.rfScreen{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;background:radial-gradient(ellipse at center,rgba(0,0,0,.45),rgba(0,0,0,.88));padding:20px;overflow:auto;text-shadow:0 2px 8px #000}
.rfScreen[hidden]{display:none}
.rfScreen h1{margin:0;font-size:clamp(32px,6vw,58px);letter-spacing:.08em}
.rfScreen h2{margin:0;font-size:clamp(15px,2.2vw,22px);font-weight:400;opacity:.92;max-width:760px}
.rfScreen p{margin:0;max-width:680px;opacity:.88;line-height:1.45}
.rfScreen .rf-big{width:min(860px,92vw);height:auto;aspect-ratio:360/150}
.rfScreen .rf-row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.rfScreen button{padding:12px 20px;border-radius:9px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);font-weight:600;min-width:180px}
.rfScreen button.rf-main{border-color:#ffd27a;background:rgba(255,210,122,.2)}
.rfScreen button.rf-focus{outline:2px solid #ffd27a;outline-offset:2px}
.rfBar{width:min(520px,80vw);height:8px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}
.rfBar i{display:block;height:100%;background:linear-gradient(90deg,#e0a040,#ffd27a)}
.rfLoad{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:12px 20px;background:rgba(6,6,10,.75);border-radius:8px;font-size:17px}
.rfLoad[hidden]{display:none}
@media (max-width:640px){.rfQ{width:min(430px,62vw)}.rfStem{width:calc(100vw - 30px);top:calc(max(10px,env(safe-area-inset-top)) + 46vw * .4167 + 52px)}.rfFire{width:76px;height:76px;font-size:15px}.rfMap{width:46vw}.rfPauseBtn{top:calc(max(10px,env(safe-area-inset-top)) + 46vw * .4167 + 8px)}.rfWhere{max-width:calc(54vw - 40px)}.rfWhere .rf-nm{font-size:17px}.rfWave{font-size:13px}.rfWave b{font-size:13px}.rfWhere .rf-st{display:none}}
`;

// ---------- route map: a winding road, one node per stop, coloured by chapter ----------
const N = ROUTE.length;
const node = i => { const x = 22 + i * (316 / (N - 1)); const y = 70 + Math.sin(i * 0.9) * 26 + (i % 2 ? 6 : -6); return [x, y]; };
function drawMap(svg, pos, big, label) {
  const pts = ROUTE.map((_, i) => node(i));
  let s = '';
  CHAPTERS.forEach((c, ci) => {
    const idx = ROUTE.map((r, i) => [r, i]).filter(([r]) => r.ch === ci && !r.finale).map(([, i]) => i);
    const x0 = node(idx[0])[0] - 8, x1 = node(idx[idx.length - 1])[0] + 8;
    s += `<rect x="${x0}" y="112" width="${x1 - x0}" height="3" fill="${c.color}" opacity=".8"/>`;
    s += `<text x="${(x0 + x1) / 2}" y="132" fill="${c.color}" font-size="10" text-anchor="middle" font-weight="600">${c.name}</text>`;
  });
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  s += `<path d="${path}" stroke="rgba(255,255,255,.25)" stroke-width="3" fill="none" stroke-dasharray="4 4"/>`;
  const fi = Math.min(Math.floor(pos), N - 1), ff = pos - fi;
  const done = pts.slice(0, fi + 1).map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
  const cur = fi < N - 1 ? [pts[fi][0] + (pts[fi + 1][0] - pts[fi][0]) * ff, pts[fi][1] + (pts[fi + 1][1] - pts[fi][1]) * ff] : pts[N - 1];
  s += `<path d="${done} L${cur[0]} ${cur[1]}" stroke="#ffd27a" stroke-width="3" fill="none"/>`;
  pts.forEach((p, i) => {
    const c = CHAPTERS[ROUTE[i].ch].color, visited = i <= fi;
    s += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === 0 || i === N - 1 ? 6 : 4.2}" fill="${visited ? c : '#111'}" stroke="${c}" stroke-width="1.6"/>`;
    if (i === 0) s += `<text x="${p[0]}" y="${p[1] - 10}" fill="#fff" font-size="9" text-anchor="middle">Barnawa</text>`;
  });
  s += `<circle cx="${cur[0]}" cy="${cur[1]}" r="8" fill="none" stroke="#fff" stroke-width="2"/><circle cx="${cur[0]}" cy="${cur[1]}" r="3" fill="#fff"/>`;
  if (!big) s += `<text x="12" y="20" fill="#fff" font-size="11" opacity=".85" letter-spacing="1.5">ROUTE MAP</text><text x="348" y="20" fill="#fff" font-size="11" opacity=".85" text-anchor="end">${esc(label || '')}</text>`;
  svg.innerHTML = s;
}

// ---------- sound: a few synthesized effects, off when the game's own sound setting is off ----------
function makeSound() {
  let ac = null;
  const on = () => { try { return JSON.parse(localStorage.getItem('fnphraid.sound') ?? 'true') !== false; } catch (e) { return true; } };
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (ac?.state === 'suspended') ac.resume(); return ac; };
  function noise(dur, f, gain) {
    const a = ctx(); if (!a) return; const n = a.createBufferSource(), b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    n.buffer = b; const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f; const g = a.createGain(); g.gain.value = gain;
    n.connect(fl).connect(g).connect(a.destination); n.start();
  }
  function tone(f0, f1, dur, gain, type = 'sine') {
    const a = ctx(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, a.currentTime); o.frequency.exponentialRampToValueAtTime(f1, a.currentTime + dur);
    g.gain.setValueAtTime(gain, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
  }
  return {
    unlock: () => on() && ctx(),
    shot: () => on() && noise(0.05, 1800, 0.22),
    right: () => on() && tone(660, 990, 0.18, 0.16),
    wrong: () => { if (!on()) return; tone(160, 60, 0.35, 0.3, 'sawtooth'); noise(0.3, 400, 0.35); },
    kill: () => on() && noise(0.5, 700, 0.4),
    rift: () => on() && tone(80, 420, 2.2, 0.12, 'triangle'),
  };
}

// ---------- open the Rift Road ----------
export function open(api) {
  // api: { rooms, grade(id, ok), mastered(item), onExit() }
  const phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 560;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = document.createElement('div'); root.id = 'riftRoot'; document.body.append(root);
  root.innerHTML = `
    <div class="rfHud">
      <div class="rfWhere"><div class="rf-ch"></div><div class="rf-nm"></div><div class="rf-tp"></div><div class="rf-st"></div><div class="rfWave"></div></div>
      <svg class="rfMap" viewBox="0 0 360 150"></svg>
      <div class="rfTags"></div>
      <div class="rfRet"></div>
      <div class="rfHint"></div>
      <div class="rfCap"></div>
      <button class="rfPauseBtn" type="button" aria-label="Pause">Pause</button>
    </div>
    <div class="rfStem" hidden></div>
    <div class="rfQ" hidden role="dialog" aria-label="Question"></div>
    <button class="rfFire" type="button" hidden aria-label="Fire">FIRE</button>
    <div class="rfLoad" hidden></div>
    <div class="rfScreen rfMenu"></div>
    <div class="rfScreen rfPause" hidden></div>`;
  const $ = s => root.querySelector(s);
  const qBox = $('.rfQ'), stemBox = $('.rfStem'), tagBox = $('.rfTags'), fireBtn = $('.rfFire'), menu = $('.rfMenu'), pauseScr = $('.rfPause'), loadBox = $('.rfLoad');
  const sound = makeSound();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    menu.innerHTML = `<h1>THE RIFT ROAD</h1><h2>This device can't start 3D graphics (WebGL), so the Rift Road can't run here.</h2><div class="rf-row"><button class="rf-main" data-act="exit">Back to FNPH Raid</button></div>`;
    menu.querySelector('[data-act=exit]').onclick = () => exit();
    return;
  }
  const PR = phone ? 1 : Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = !phone; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  root.prepend(renderer.domElement);
  const size = () => { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); return [v.x, v.y]; };
  let [W, H] = size();
  const comp = makeComposite(renderer, W, H, { phone });

  // ---------- the syllabus behind the route: one topic per world, in deck order ----------
  const rooms = api.rooms.filter(r => r.items.some(it => it.type === 'q'));
  const topicOf = []; let ri = 0;
  ROUTE.forEach((s, i) => { topicOf[i] = s.transit || s.finale ? null : rooms[ri++] || null; });
  const spare = rooms.slice(ri); // a deck with more than 20 topics: the extra ones are played in the finale
  const byId = new Map(); for (const r of rooms) for (const it of r.items) if (it.type === 'q') byId.set(it.id, it);
  const allIds = [...byId.keys()];
  const masteredCount = () => allIds.reduce((n, id) => n + (api.mastered(byId.get(id)) ? 1 : 0), 0);
  // past exam questions first, then the rest, each in deck order; questions already mastered elsewhere are not asked again
  const freshQueue = room => {
    const qs = room.items.filter(it => it.type === 'q' && !api.mastered(it));
    return [...qs.filter(it => it.sourceLabel), ...qs.filter(it => !it.sourceLabel)].map(it => it.id);
  };
  const finaleQueue = carry => {
    const set = new Set(carry.filter(id => byId.has(id)));
    for (const r of spare) for (const it of r.items) if (it.type === 'q') set.add(it.id);
    for (const id of allIds) if (!api.mastered(byId.get(id)) && api.seen?.(byId.get(id))) set.add(id);
    return [...set].filter(id => !api.mastered(byId.get(id)));
  };

  // ---------- game state ----------
  let save = load();
  const G = { mode: 'menu', T: 0, A: null, B: null, stopIdx: 0, phase: 'idle', pT: 0, walkLeft: 0, q: null, hurt: 0, cap: 0, capText: '', waveQ: [], waveNo: 0, worldTotal: 0, lastTick: 0, raf: 0, blendT: 0, dead: false,
    aim: { yaw: 0, pitch: 0 }, steer: { x: 0, y: 0 }, steerT: -9, tags: [], lock: -1, snap: -1, hintT: 0 };

  function exit() {
    if (G.dead) return; G.dead = true;
    cancelAnimationFrame(G.raf);
    removeEventListener('resize', onResize); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true);
    try { clearWave(G.A || {}); } catch (e) { }
    try { disposeWorld(G.A); disposeWorld(G.B); comp.dispose(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { }
    root.remove(); style.remove();
    api.onExit?.();
  }

  // ---------- menu ----------
  const focusables = scr => [...scr.querySelectorAll('button:not([disabled])')];
  let focusIdx = 0;
  const setFocus = (list, i) => { list.forEach(b => b.classList.remove('rf-focus')); if (!list.length) return; focusIdx = (i + list.length) % list.length; list[focusIdx].classList.add('rf-focus'); };
  function showMenu() {
    G.mode = 'menu'; hideQuestion(); pauseScr.hidden = true; menu.hidden = false;
    const m = masteredCount(), total = allIds.length;
    const s = save && !save.done ? save : null;
    const where = s ? ROUTE[s.stop] : null, topic = s ? topicOf[s.stop] : null;
    menu.innerHTML = `
      <h1>THE RIFT ROAD</h1>
      <h2>One journey through 20 worlds and every MCQ in the deck. Each world is one topic, with the past exam questions first. Your place is saved after every answer.</h2>
      <svg class="rf-big" viewBox="0 0 360 150"></svg>
      <div class="rfBar" title="Mastered"><i style="width:${total ? (m / total * 100).toFixed(1) : 0}%"></i></div>
      <p>${m.toLocaleString()} of ${total.toLocaleString()} MCQs mastered across the whole game.</p>
      ${s ? `<p>Saved: <b>${esc(where.name)}</b>${topic ? ` · ${esc(topic.topic)} · ${s.queue.length} question${s.queue.length === 1 ? '' : 's'} left in this world` : ''}.</p>` : ''}
      ${save?.done ? `<p>You closed the rift on ${new Date(save.doneAt || Date.now()).toLocaleDateString()}. Starting again replays every question you haven't mastered.</p>` : ''}
      <div class="rf-row">
        ${s ? `<button class="rf-main" data-act="continue">Continue</button><button data-act="restart">Start again from Barnawa</button>` : `<button class="rf-main" data-act="start">Start the journey</button>`}
        <button data-act="exit">Back to FNPH Raid</button>
      </div>
      <p style="font-size:13px;opacity:.7">In a fight every answer is an enemy marked with its letter. Aim at it and fire: the enemy you shoot is your answer. Aim with the mouse, arrows or WASD, the stick or d-pad, or by dragging on a phone; fire with a click, Space, any pad button, or FIRE. Esc or Start pauses.</p>`;
    drawMap(menu.querySelector('svg'), s ? s.stop : 0, true);
    menu.querySelector('[data-act=continue]')?.addEventListener('click', () => begin(false));
    menu.querySelector('[data-act=start]')?.addEventListener('click', () => begin(true));
    menu.querySelector('[data-act=restart]')?.addEventListener('click', e => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Press again to start over'; return; }
      begin(true);
    });
    menu.querySelector('[data-act=exit]').addEventListener('click', exit);
    setFocus(focusables(menu), 0);
    renderer.setClearColor(0x05060a, 1); renderer.clear();
  }

  // ---------- starting and resuming ----------
  async function begin(fresh) {
    sound.unlock();
    if (fresh || !save || save.done) save = { v: 1, stop: 0, queue: null, carry: [], seen: {}, waves: 0, answered: 0, right: 0, startedAt: Date.now() };
    menu.hidden = true;
    await enterStop(save.stop, { fresh: fresh || !save.queue, intro: save.stop === 0 && (fresh || !save.queue) });
    G.mode = 'play'; G.lastTick = performance.now();
  }

  const nextFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  async function buildWorld(i) {
    loadBox.textContent = `Opening the rift to ${ROUTE[i].name}…`; loadBox.hidden = false;
    await nextFrame();
    const w = loadWorld(renderer, ROUTE[i], { phone, W, H, seed: 11 + i });
    // compile shaders now, so the first frames in the new world don't stall
    try { renderer.compile(w.P.scene, w.cam); if (w.P.bgScene) renderer.compile(w.P.bgScene, w.P.bgCam); } catch (e) { }
    loadBox.hidden = true;
    return w;
  }

  function setupStop(i, { fresh }) {
    G.stopIdx = i; save.stop = i;
    const stop = ROUTE[i], room = topicOf[i];
    if (stop.finale) save.queue = finaleQueue(save.carry || []);
    else if (fresh || !save.queue) save.queue = room ? freshQueue(room) : [];
    // anything mastered in another mode since the save was made is skipped
    save.queue = save.queue.filter(id => byId.has(id) && !api.mastered(byId.get(id)));
    if (fresh) { save.seen = {}; save.waves = 0; }
    if (fresh) save.worldDone = 0;
    G.worldTotal = save.queue.length + (save.worldDone || 0);
    persist(save);
    G.capText = stop.beat; G.cap = 7;
    if (stop.transit) { G.phase = 'transit'; G.pT = G.T; }
    else { G.phase = 'walk'; G.walkLeft = FIRST_WALK; }
  }

  async function enterStop(i, { fresh, intro }) {
    if (G.A) { disposeWorld(G.A); G.A = null; }
    G.A = await buildWorld(i);
    setupStop(i, { fresh });
    if (intro) { G.phase = 'intro'; G.pT = G.T; }
  }

  // the topic is done: build the next world, then the rift wave carries you into it
  async function leave() {
    if (G.phase === 'loading') return;
    G.phase = 'loading';
    const next = G.stopIdx + 1;
    if (next >= ROUTE.length) return victory();
    const B = await buildWorld(next);
    G.B = B; G.blendT = G.T; G.phase = 'blend'; sound.rift();
    setupStopLater = next;
  }
  let setupStopLater = -1;

  function victory() {
    save.done = true; save.doneAt = Date.now(); persist(save);
    G.mode = 'victory'; hideQuestion(); menu.hidden = false;
    const m = masteredCount(), total = allIds.length;
    menu.innerHTML = `<h1>THE RIFT IS CLOSED</h1><h2>Route complete · 20 worlds · ${save.answered.toLocaleString()} answers, ${save.right.toLocaleString()} right</h2>
      <svg class="rf-big" viewBox="0 0 360 150"></svg><div class="rfBar"><i style="width:${total ? (m / total * 100).toFixed(1) : 0}%"></i></div>
      <p>${m.toLocaleString()} of ${total.toLocaleString()} MCQs mastered.</p>
      <div class="rf-row"><button class="rf-main" data-act="exit">Back to FNPH Raid</button></div>`;
    drawMap(menu.querySelector('svg'), N - 1, true);
    menu.querySelector('[data-act=exit]').onclick = exit; setFocus(focusables(menu), 0);
  }

  // ---------- waves and questions ----------
  // Each answer is carried by an enemy in the fight, marked with its letter. You aim at it and fire: the enemy you shoot
  // is the answer you give. Aim assist pulls the crosshair onto the nearest letter in front of you, so you never fire
  // into empty sky. Tapping an answer in the panel (or pressing its number) swings the gun onto that enemy and fires.
  const LETTERS = 'ABCDEF';
  const TAG_COLORS = ['#ffd23f', '#3fd0ff', '#ff6bd6', '#7dff6b', '#ff9a3f', '#ffffff'];
  function startWave() {
    const ids = save.queue.slice(0, WAVE_SIZE);
    G.waveQ = ids.slice(); G.waveNo = (save.waves || 0) + 1;
    spawnWave(G.A, ids.length, G.T);
    G.phase = 'wave'; G.pT = G.T;
    setTimeout(() => { if (G.phase === 'wave' && !G.q) ask(); }, 900);
  }

  function hideQuestion() {
    qBox.hidden = true; stemBox.hidden = true; fireBtn.hidden = true; root.classList.remove('rf-asking');
    G.tags = []; G.lock = -1; tagBox.innerHTML = '';
  }

  // who carries which letter: the squad leaders first, then the drones riding with them, nearest first and lettered
  // left to right; with more answers than enemies (a lone Warden, say) the letters share an enemy, spread around it
  function assignBearers(k) {
    const A = G.A, lead = liveUnits(A);
    const riders = lead.flatMap(u => (u.extra || []).filter(x => x.alive && !x.dead).map(x => Object.assign(x, { owner: u })));
    const pool = [...lead, ...riders];
    if (!pool.length) return [];
    const m = Math.min(k, pool.length), pick = pool.slice(0, m);
    const cam = A.cam, screenX = u => u.pos().project(cam).x;
    pick.sort((x, y) => screenX(x) - screenX(y));
    const share = pick.map(() => 0); for (let i = m; i < k; i++) share[i % m]++;
    const tags = [];
    pick.forEach((u, j) => { const c = share[j] + 1; for (let n = 0; n < c; n++) tags.push({ u, spread: c > 1 ? (n - (c - 1) / 2) : 0 }); });
    tags.sort((x, y) => (screenX(x.u) + x.spread * 0.04) - (screenX(y.u) + y.spread * 0.04));
    return tags.map((t, i) => ({ i, u: t.u, spread: t.spread, el: null, x: 0, y: 0, on: true }));
  }

  const _r = new THREE.Vector3(), _up = new THREE.Vector3(), _p = new THREE.Vector3();
  function tagWorld(t) {
    const p = t.u.pos();
    if (t.spread) {
      const cam = G.A.cam; _r.setFromMatrixColumn(cam.matrixWorld, 0); _up.setFromMatrixColumn(cam.matrixWorld, 1);
      const d = p.distanceTo(cam.position);
      p.addScaledVector(_r, t.spread * Math.max(1.2, d * 0.09)).addScaledVector(_up, Math.abs(t.spread) * d * 0.02);
    }
    return p;
  }
  // the aim (relative to the path heading) that puts a world point under the crosshair, as engine.step reads it
  function aimFor(p) {
    const A = G.A, d = _p.copy(p).sub(A.cam.position);
    let y = Math.atan2(d.x, -d.z) - A.heading; y = Math.atan2(Math.sin(y), Math.cos(y));
    const x = Math.atan2(d.y, Math.hypot(d.x, d.z)) - A.pitch;
    return { yaw: THREE.MathUtils.clamp(y, -AIM_YAW, AIM_YAW), pitch: THREE.MathUtils.clamp(x, -AIM_DOWN, AIM_UP) };
  }

  function ask() {
    const id = G.waveQ[0];
    if (!id) return endWave();
    const it = byId.get(id);
    const opts = shuffle([it.answer, ...(it.wrongs || [])]).slice(0, 6);
    G.q = { it, opts, answered: false, pending: false };
    const room = it.room, stop = ROUTE[G.stopIdx];
    const pos = G.worldTotal - save.queue.length + 1;
    const kinds = [...new Set((stop.wave || []).map(w => NAMES[w.type]))].join(' + ');
    stemBox.innerHTML = `<div class="rf-meta"><span style="color:#ff7a5a;font-weight:700">CONTACT · ${esc(kinds)}</span><span>${esc(stop.finale ? 'Final review' : room.topic)}</span><span>Wave ${G.waveNo} · ${G.waveIdx + 1} of ${G.waveLen}</span><span>${Math.min(pos, G.worldTotal)} of ${G.worldTotal} here</span>${it.sourceLabel ? `<span class="rf-pq">PAST QUESTION · ${esc(it.sourceLabel)}</span>` : ''}</div>
      <div class="rf-stem">${esc(it.prompt)}</div>`;
    qBox.innerHTML = `<p class="rf-help">${phone ? 'Drag to aim, FIRE to shoot' : 'Aim with the mouse, arrows or stick, fire with click, Space or a pad button'}. The enemy you shoot is your answer.</p>
      <div class="rf-opts">${opts.map((o, i) => `<button type="button" class="rf-opt" data-i="${i}"><span class="rf-k" style="background:${TAG_COLORS[i]}">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
    G.tags = assignBearers(opts.length);
    tagBox.innerHTML = G.tags.map(t => `<div class="rfTag" style="background:${TAG_COLORS[t.i]}">${LETTERS[t.i]}<i></i></div>`).join('');
    [...tagBox.children].forEach((el, i) => { G.tags[i].el = el; });
    G.lock = -1; G.acquire = true;
    root.classList.add('rf-asking'); stemBox.hidden = false; qBox.hidden = false; fireBtn.hidden = false;
    qBox.scrollTop = 0; stemBox.scrollTop = 0;
    qBox.querySelectorAll('.rf-opt').forEach(b => b.addEventListener('click', () => lockAndFire(+b.dataset.i)));
    setFocus([], 0);
  }

  // a letter chosen from the panel or a number key: swing onto that enemy, then fire
  function lockAndFire(i) {
    const q = G.q; if (!q || q.answered || q.pending || G.mode !== 'play') return;
    const t = G.tags[i]; if (!t) return answer(i, null);
    q.pending = true; G.lock = i; G.snap = i;
    setTimeout(() => { G.snap = -1; if (G.q === q && !q.answered) { q.pending = false; answer(i, t); } }, 320);
  }

  function fire() {
    if (G.mode !== 'play') return;
    const q = G.q;
    if (!q) return;
    if (q.answered) { const go = qBox.querySelector('.rf-go'); if (go) go.click(); return; }
    if (q.pending) return;
    if (G.lock < 0) { G.hintT = 1.6; $('.rfHint').textContent = 'Aim at a lettered enemy'; return; }
    answer(G.lock, G.tags[G.lock]);
  }

  function answer(i, tag) {
    const q = G.q; if (!q || q.answered || G.mode !== 'play') return;
    q.answered = true;
    const it = q.it, pick = q.opts[i], ok = pick === it.answer;
    const btns = [...qBox.querySelectorAll('.rf-opt')];
    btns.forEach((b, k) => { b.disabled = true; if (q.opts[k] === it.answer) b.classList.add('rf-right'); });
    if (!ok) btns[i].classList.add('rf-wrong');
    api.grade(it.id, ok);
    save.answered++; if (ok) save.right++;
    // take it off the front of the queue; a question you haven't mastered comes back in a later wave of this world,
    // at most three times here, then it waits for the final review at Barnawa
    save.queue.shift(); G.waveQ.shift(); G.waveIdx++;
    save.seen[it.id] = (save.seen[it.id] || 0) + 1;
    if (!api.mastered(it)) {
      if (ROUTE[G.stopIdx].finale || save.seen[it.id] < 3) { const at = Math.min(save.queue.length, WAVE_SIZE + 2 + Math.floor(Math.random() * 5)); save.queue.splice(at, 0, it.id); }
      else if (!save.carry.includes(it.id)) save.carry.push(it.id);
    } else save.worldDone = (save.worldDone || 0) + 1;
    G.worldTotal = save.queue.length + (save.worldDone || 0);
    persist(save);
    const u = tag?.u || currentTarget(G.A);
    sound.shot();
    if (ok) {
      sound.right();
      if (u) {
        if (u.owner) { fireKill(G.A, u, G.T); u.owner.extra = (u.owner.extra || []).filter(x => x !== u); }
        else fireAt(G.A, u, G.T);
        if (u.dead) setTimeout(() => sound.kill(), 420);
      }
      setTimeout(() => { G.q = null; G.tags = []; tagBox.innerHTML = ''; ask(); }, 900);
    } else {
      sound.wrong(); G.hurt = 1; G.A.shake = 1;
      if (u) fireMiss(G.A, u, G.T);
      const why = it.why?.[pick];
      const notes = (it.note || []).filter(Boolean);
      const t = document.createElement('div'); t.className = 'rf-teach';
      t.innerHTML = `<p><b>Answer:</b> ${esc(it.answer)}</p>${why ? `<p><b>Why not "${esc(pick)}":</b> ${esc(why)}</p>` : ''}${notes.map(n => `<p>${esc(n)}</p>`).join('')}${it.concept ? `<p style="opacity:.7;font-size:.9em">Concept: ${esc(it.concept.title)}</p>` : ''}<p style="opacity:.7;font-size:.9em">This question comes back in a later wave.</p>`;
      const go = document.createElement('button'); go.type = 'button'; go.className = 'rf-go'; go.textContent = phone ? 'Continue (or FIRE)' : 'Continue (or fire)';
      go.onclick = () => { G.q = null; G.tags = []; tagBox.innerHTML = ''; ask(); };
      qBox.append(t, go); setFocus([go], 0);
      go.scrollIntoView({ block: 'nearest' });
      // the letters stay up while you read, so you can see which enemy carried the right answer
    }
  }

  function endWave() {
    G.q = null; hideQuestion();
    save.waves = (save.waves || 0) + 1; persist(save);
    // anything still standing goes down
    for (const u of liveUnits(G.A)) { u.hp = u.hits + 1; fireAt(G.A, u, G.T); }
    G.phase = 'clearing'; G.pT = G.T;
  }

  // ---------- aim: the player's steering, aim assist, and the letters following their enemies ----------
  const AIM_YAW = 0.95, AIM_UP = 0.8, AIM_DOWN = 0.4, AIM_RATE = 1.5;
  function updateAim(dt) {
    const A = G.A, steering = Math.abs(G.steer.x) + Math.abs(G.steer.y) > 0.05;
    if (steering) { G.steerT = G.T; G.acquire = false; }
    G.aim.yaw = THREE.MathUtils.clamp(G.aim.yaw + G.steer.x * AIM_RATE * dt, -AIM_YAW, AIM_YAW);
    G.aim.pitch = THREE.MathUtils.clamp(G.aim.pitch + G.steer.y * AIM_RATE * 0.8 * dt, -AIM_DOWN, AIM_UP);
    if (!G.tags.length) {
      // no fight: let the view drift back to the road once you stop steering
      if (G.T - G.steerT > 1.2) { G.aim.yaw *= Math.max(0, 1 - dt * 1.5); G.aim.pitch *= Math.max(0, 1 - dt * 1.5); }
      return;
    }
    // the letters: project each enemy onto the screen; its letter floats just above it on a short stem, so the enemy
    // itself (and the hit on it) stays visible; letters that would sit on top of each other are pushed apart
    const w = innerWidth, h = innerHeight, cx = w / 2, cy = h / 2, LIFT = 30;
    for (const t of G.tags) {
      const alive = t.u.alive && (!t.u.dead || G.A.bursts.some(b => b.u === t.u));
      const p = tagWorld(t).project(A.cam);
      t.on = alive; t.behind = p.z > 1;
      let x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * h;
      if (t.behind) { x = w - x; y = h - 30; }
      t.ax = x; t.ay = y; t.x = x; t.y = y - LIFT;
    }
    for (let it = 0; it < 4; it++) for (const a of G.tags) for (const b of G.tags) {
      if (a === b || !a.on || !b.on) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 36) { const k = (36 - d) / 2 / (d || 1); a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
    // aim assist: the enemy nearest the crosshair within a generous cone is locked; with nothing in the cone, nothing is.
    // When a question comes up the cannon swings onto the nearest lettered enemy by itself, until you steer.
    const R = Math.max(90, Math.min(w, h) * 0.24);
    let best = -1, bd = G.acquire ? 1e9 : R;
    if (G.snap >= 0) best = G.snap;
    else for (const t of G.tags) { if (!t.on || t.behind) continue; const d = Math.hypot(t.ax - cx, t.ay - cy); if (d < bd) { bd = d; best = t.i; } }
    if (!G.q || G.q.answered) best = G.q && G.q.answered ? G.lock : -1;
    G.lock = best;
    // pull the crosshair onto the locked letter: gently while you steer, firmly when you let go or chose from the panel
    if (best >= 0 && G.tags[best]) {
      const want = aimFor(tagWorld(G.tags[best]));
      const pull = G.snap >= 0 ? 14 : steering ? 2.5 : 6;
      G.aim.yaw += (want.yaw - G.aim.yaw) * Math.min(dt * pull, 1);
      G.aim.pitch += (want.pitch - G.aim.pitch) * Math.min(dt * pull, 1);
    }
    const edge = 26;
    for (const t of G.tags) {
      if (!t.el) continue;
      const off = t.behind || t.x < edge || t.x > w - edge || t.y < edge || t.y > h - edge;
      const x = THREE.MathUtils.clamp(t.x, edge, w - edge), y = THREE.MathUtils.clamp(t.y, edge, h - edge);
      t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      t.el.style.setProperty('--l', Math.max(0, Math.min(60, t.ay - y - 15)).toFixed(0) + 'px');
      t.el.classList.toggle('rf-gone', !t.on);
      t.el.classList.toggle('rf-edge', off);
      t.el.classList.toggle('rf-lock', t.i === G.lock);
    }
    qBox.querySelectorAll('.rf-opt').forEach((b, i) => b.classList.toggle('rf-aimed', i === G.lock && !G.q?.answered));
  }

  // ---------- per-frame ----------
  function tick(now) {
    G.raf = requestAnimationFrame(tick);
    const dt = Math.min((now - G.lastTick) / 1000, 0.05); G.lastTick = now;
    if (G.mode !== 'play' || !G.A) return;
    G.T += dt;
    const A = G.A, stop = ROUTE[G.stopIdx], v0 = stop.speed || SPEED[stop.mode];
    let speed = 0, intro = -1;
    switch (G.phase) {
      case 'intro': intro = G.T - G.pT; if (intro >= INTRO) { G.phase = 'walk'; G.walkLeft = FIRST_WALK; G.cap = 6; } break;
      case 'walk': speed = v0; G.walkLeft -= A.v * dt;
        if (G.walkLeft <= 0) { if (save.queue.length) { G.phase = 'stopping'; G.pT = G.T; } else leave(); }
        break;
      case 'stopping': if (G.T - G.pT > 0.9 && A.v < 0.3) { G.waveIdx = 0; G.waveLen = Math.min(save.queue.length, WAVE_SIZE); startWave(); } break;
      case 'clearing': if (!A.bursts.length && G.T - G.pT > 1.0) { G.phase = 'cleared'; G.pT = G.T; } break;
      case 'cleared': if (G.T - G.pT > 1.4) { clearWave(A); if (save.queue.length) { G.phase = 'walk'; G.walkLeft = NEXT_WALK; } else if (stop.finale) victory(); else leave(); } break;
      case 'transit': speed = v0; if (G.T - G.pT > TRANSIT_TIME) leave(); break;
      case 'loading': speed = v0 * 0.5; break;
      case 'blend': speed = v0; break;
    }
    if (intro < 0) updateAim(dt);
    step(A, G.T, dt, { speed, intro, aim: intro < 0 ? G.aim : null });
    G.hurt = Math.max(0, G.hurt - dt * 1.6);
    if (G.phase === 'blend' && G.B) {
      const k = Math.min((G.T - G.blendT) / BLEND, 1), pk = k * k * (3 - 2 * k);
      const Bs = ROUTE[setupStopLater];
      const pitch = A.pitch + (G.B.pitch - A.pitch) * pk;
      step(G.B, G.T, dt, { speed: Bs.speed || SPEED[Bs.mode] });
      G.B.cam.rotation.x = pitch + G.B.aimPitch; G.B.cam.updateMatrixWorld(true);
      renderWorld(renderer, A); renderWorld(renderer, G.B);
      comp.render(A, G.B, k, G.T, G.hurt);
      if (k >= 1) {
        const old = G.A; G.A = G.B; G.B = null; disposeWorld(old);
        setupStop(setupStopLater, { fresh: true });
        G.A.v = Bs.speed || SPEED[Bs.mode];
      }
    } else {
      renderWorld(renderer, A); comp.render(A, null, 0, G.T, G.hurt);
    }
    hud();
  }

  function hud() {
    const stop = ROUTE[G.stopIdx], c = CHAPTERS[stop.ch], room = topicOf[G.stopIdx];
    const where = $('.rfWhere');
    where.querySelector('.rf-ch').textContent = stop.finale ? 'Finale' : `Chapter ${stop.ch + 1} · ${c.name}`;
    where.querySelector('.rf-ch').style.color = c.color;
    where.querySelector('.rf-nm').textContent = stop.name;
    where.querySelector('.rf-tp').textContent = stop.finale ? 'Final review: every question not yet mastered' : room ? room.topic : stop.transit ? 'In transit' : '';
    const left = save.queue.length;
    where.querySelector('.rf-st').textContent = stop.transit ? `World ${G.stopIdx + 1} of ${N}` : `World ${G.stopIdx + 1} of ${N} · ${left} question${left === 1 ? '' : 's'} left here`;
    const frac = G.worldTotal ? 1 - left / G.worldTotal : 1;
    drawMap($('.rfMap'), G.stopIdx + Math.min(frac, 0.999) * (G.phase === 'blend' ? 1 : 0.9), false, `${G.stopIdx + 1} / ${N}`);
    const cap = $('.rfCap');
    G.cap -= 1 / 60;
    const showCap = G.cap > 0 && G.phase !== 'intro' && G.phase !== 'wave';
    if (cap.textContent !== G.capText) cap.textContent = G.capText;
    cap.style.opacity = showCap ? 1 : 0; cap.style.borderLeftColor = c.color;
    const wave = $('.rfWave');
    const units = liveUnits(G.A);
    const kinds = [...new Set((stop.wave || []).map(w => NAMES[w.type]))].join(' + ');
    if (G.phase === 'wave') wave.innerHTML = `<b style="color:#ff7a5a">CONTACT</b> &nbsp;${esc(kinds)} &nbsp;·&nbsp; ${units.length} left`;
    else if (G.phase === 'clearing' || G.phase === 'cleared') wave.innerHTML = `<b style="color:#8fe08a">WAVE CLEARED</b>${save.queue.length ? ' &nbsp;moving on' : stop.finale ? '' : ' &nbsp;topic complete'}`;
    else if (G.phase === 'loading' || G.phase === 'blend') wave.innerHTML = `<b style="color:#ffd27a">RIFT OPENING</b> &nbsp;next: ${esc(ROUTE[Math.min(G.stopIdx + 1, N - 1)].name)}`;
    else wave.innerHTML = '';
    const ret = $('.rfRet'); ret.style.borderColor = G.A.bursts.length ? 'rgba(255,90,60,.95)' : '';
    ret.classList.toggle('rf-lock', G.lock >= 0 && !!G.q && !G.q.answered);
    G.hintT = Math.max(0, G.hintT - 1 / 60); $('.rfHint').style.opacity = G.hintT > 0 ? 1 : 0;
    ret.style.opacity = G.phase === 'intro' ? 0 : 1;
    if (G.phase === 'intro') { $('.rfCap').style.opacity = 1; }
  }

  // ---------- pause ----------
  function pause() {
    if (G.mode !== 'play') return;
    G.mode = 'pause'; pauseScr.hidden = false;
    pauseScr.innerHTML = `<h1>PAUSED</h1><h2>${esc(ROUTE[G.stopIdx].name)}${topicOf[G.stopIdx] ? ' · ' + esc(topicOf[G.stopIdx].topic) : ''}</h2><p>Your place is saved after every answer.</p>
      <div class="rf-row"><button class="rf-main" data-act="resume">Resume</button><button data-act="exit">Save and exit</button></div>`;
    pauseScr.querySelector('[data-act=resume]').onclick = resume;
    pauseScr.querySelector('[data-act=exit]').onclick = () => { persist(save); exit(); };
    setFocus(focusables(pauseScr), 0);
  }
  function resume() { pauseScr.hidden = true; G.mode = 'play'; G.lastTick = performance.now(); if (G.q && G.q.answered && !qBox.hidden) setFocus(focusables(qBox).slice(-1), 0); }
  $('.rfPauseBtn').onclick = () => G.mode === 'pause' ? resume() : pause();

  // ---------- input ----------
  // In a fight the controls aim the cannon and fire it; the answer panel is only a list you can also tap.
  // Menus, the pause screen and the teaching card's Continue keep the old focus-and-press navigation.
  const fighting = () => G.mode === 'play' && !!G.q && !G.q.answered;
  const activeScreen = () => G.mode === 'pause' ? pauseScr : (G.mode === 'menu' || G.mode === 'victory') ? menu : (G.mode === 'play' && G.q && G.q.answered && !qBox.hidden) ? qBox : null;
  function move(d) { const scr = activeScreen(); if (!scr) return; const list = focusables(scr); if (!list.length) return; setFocus(list, list.findIndex(b => b.classList.contains('rf-focus')) + d); list[focusIdx].scrollIntoView({ block: 'nearest' }); }
  function press() { const scr = activeScreen(); if (!scr) { fire(); return; } const b = scr.querySelector('button.rf-focus:not([disabled])') || focusables(scr)[0]; b?.click(); }
  const held = new Set(), keySteer = { x: 0, y: 0 };
  const AIMKEYS = { ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0], ArrowUp: [0, 1], w: [0, 1], W: [0, 1], ArrowDown: [0, -1], s: [0, -1], S: [0, -1] };
  function readKeys() { keySteer.x = 0; keySteer.y = 0; for (const k of held) { const v = AIMKEYS[k]; if (v) { keySteer.x += v[0]; keySteer.y += v[1]; } } keySteer.x = Math.max(-1, Math.min(1, keySteer.x)); keySteer.y = Math.max(-1, Math.min(1, keySteer.y)); }
  function onKey(e) {
    if (G.dead) return;
    const k = e.key;
    if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); e.stopPropagation(); if (G.mode === 'play') pause(); else if (G.mode === 'pause') resume(); return; }
    if (G.mode === 'play' && !activeScreen()) {
      const n = '123456'.indexOf(k);
      if (n >= 0 && k.length === 1 && fighting() && n < G.q.opts.length) { e.preventDefault(); e.stopPropagation(); lockAndFire(n); return; }
      if (AIMKEYS[k]) { e.preventDefault(); e.stopPropagation(); held.add(k); readKeys(); return; }
      if (k === ' ' || k === 'Enter' || k === 'f' || k === 'F') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) fire(); return; }
      e.stopPropagation(); return;
    }
    if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); move(1); }
    else if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); move(-1); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); press(); }
    else e.stopPropagation();
  }
  function onKeyUp(e) { if (held.delete(e.key)) { readKeys(); e.stopPropagation(); } }
  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKeyUp, true);
  addEventListener('blur', () => { held.clear(); readKeys(); });

  // mouse: moving it over the view turns the cannon; a click fires
  // touch: drag anywhere on the view to aim, FIRE (bottom right) to shoot
  const cv = renderer.domElement, drag = { id: null, x: 0, y: 0 };
  cv.addEventListener('pointerdown', e => {
    if (G.mode !== 'play') return;
    sound.unlock();
    if (e.pointerType === 'mouse') { if (e.button === 0) fire(); return; }
    if (drag.id === null) { drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) { } }
  });
  cv.addEventListener('pointermove', e => {
    if (G.mode !== 'play') return;
    let dx, dy;
    if (e.pointerType === 'mouse') { dx = e.movementX || 0; dy = e.movementY || 0; }
    else { if (e.pointerId !== drag.id) return; dx = e.clientX - drag.x; dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; }
    const k = (e.pointerType === 'mouse' ? 0.0032 : 0.0065);
    G.aim.yaw = THREE.MathUtils.clamp(G.aim.yaw + dx * k, -AIM_YAW, AIM_YAW);
    G.aim.pitch = THREE.MathUtils.clamp(G.aim.pitch - dy * k, -AIM_DOWN, AIM_UP);
    if (dx || dy) G.steerT = G.T;
  });
  const endDrag = e => { if (e.pointerId === drag.id) drag.id = null; };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  fireBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fireBtn.classList.add('rf-down'); sound.unlock(); fire(); });
  const fireUp = () => fireBtn.classList.remove('rf-down');
  fireBtn.addEventListener('pointerup', fireUp); fireBtn.addEventListener('pointercancel', fireUp); fireBtn.addEventListener('pointerleave', fireUp);

  // gamepad: in a fight the stick, d-pad or hat aims and any face button fires; elsewhere they move focus and press
  let padPrev = [], padNavT = 0, padDir = '';
  const padSteer = { x: 0, y: 0 };
  function pollPad() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const p = pads[0]; if (!p) { padSteer.x = padSteer.y = 0; return; }
    const cur = p.buttons.map(b => !!b && (b.pressed || b.value > 0.5)), edge = i => cur[i] && !padPrev[i];
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    let nx = Math.abs(ax) > 0.5 ? Math.sign(ax) : 0, ny = Math.abs(ay) > 0.5 ? Math.sign(ay) : 0;
    if (cur[14]) nx = -1; if (cur[15]) nx = 1; if (cur[12]) ny = -1; if (cur[13]) ny = 1;
    let hx = 0, hy = 0;
    // the player's generic pad (0810:0001) reports its d-pad as a hat on axis 9
    if (p.axes.length > 9) { const h = p.axes[9]; const HAT = [[-1, 0, -1], [-.71, 1, -1], [-.43, 1, 0], [-.14, 1, 1], [.14, 0, 1], [.43, -1, 1], [.71, -1, 0], [1, -1, -1]]; for (const [v, x, y] of HAT) if (Math.abs(h - v) < 0.08) { nx = hx = x; ny = hy = y; } }
    if (G.mode === 'play' && !activeScreen()) {
      // analogue aim from the left stick (with a dead zone), full speed from the d-pad or hat
      const dz = v => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
      padSteer.x = cur[14] ? -1 : cur[15] ? 1 : hx || dz(ax);
      padSteer.y = cur[12] ? 1 : cur[13] ? -1 : -hy || -dz(ay);
      if (edge(9)) pause();
      else if ([0, 1, 2, 3, 4, 5, 6, 7, 8].some(edge)) fire();
      padPrev = cur; padDir = '';
      return;
    }
    padSteer.x = padSteer.y = 0;
    const dir = ny ? (ny > 0 ? 'd' : 'u') : nx ? (nx > 0 ? 'r' : 'l') : '';
    const now = performance.now();
    if (dir && (dir !== padDir || now - padNavT > 300)) { padNavT = now; move(dir === 'd' || dir === 'r' ? 1 : -1); }
    padDir = dir;
    if (edge(9)) { if (G.mode === 'play') pause(); else if (G.mode === 'pause') resume(); }
    else if ([0, 1, 2, 3, 4, 5, 6, 7, 8].some(edge)) press();
    padPrev = cur;
  }
  (function padLoop() {
    if (G.dead) return; pollPad();
    G.steer.x = THREE.MathUtils.clamp(keySteer.x + padSteer.x, -1, 1); G.steer.y = THREE.MathUtils.clamp(keySteer.y + padSteer.y, -1, 1);
    requestAnimationFrame(padLoop);
  })();

  function onResize() {
    renderer.setSize(innerWidth, innerHeight); [W, H] = size();
    comp.setSize(W, H); for (const w of [G.A, G.B]) if (w) resizeWorld(w, W, H);
  }
  addEventListener('resize', onResize);
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); persist(save); G.mode = 'menu'; menu.hidden = false; menu.innerHTML = `<h1>THE RIFT ROAD</h1><h2>The graphics stopped on this device. Your place is saved.</h2><div class="rf-row"><button class="rf-main" data-act="exit">Back to FNPH Raid</button></div>`; menu.querySelector('[data-act=exit]').onclick = exit; });

  showMenu();
  G.lastTick = performance.now(); G.raf = requestAnimationFrame(tick);
  return { exit, state: () => ({ mode: G.mode, phase: G.phase, stop: G.stopIdx, queue: save?.queue?.length ?? 0, q: G.q && { prompt: G.q.it.prompt, opts: G.q.opts, answer: G.q.it.answer, answered: G.q.answered }, units: G.A ? liveUnits(G.A).length : 0, lock: G.lock, tags: G.tags.map(t => ({ i: t.i, x: Math.round(t.x), y: Math.round(t.y), on: t.on, type: t.u.type })), aim: { ...G.aim }, save }), fire, lockAndFire, G };
}
