// FNPH Raid — Asylum Warden: hull surface and weak-point hatches (surface study).
// Independent of combat logic: the game tells WardenHatches when to open, when a hatch
// is hit and when it is destroyed; this file only makes that readable.
//
// Hull: broad panel groups (readable at phone scale), thin seams with paint worn along
// them, pale institutional paint gone grimy, dark ceramic heat tiles on the underside
// (Orion / shuttle reference), red-and-black warning bands around each hatch, barred
// cold-white windows, violet engine rings.
// Hatches: doors slide apart, the core under them pulses from deep red to white-hot
// before a volley, flashes white when hit, and goes dark and cracked when destroyed.
// Cost: 0 extra draws (one shader patch on the hull material, doors move in the vertex
// shader). Up to 4 hatches per ship.
//
// Usage:
//   markWarden(geo, { kind, hatch, slide })   // per part, before merging (see below)
//   patchWardenHull(material, { quality });
//   const hatches = new WardenHatches(material);
//   hatches.open(0);           // game decides; opening -> charging -> (fire) -> closing
//   hatches.hit(0);  hatches.kill(0);
//   per frame: hatches.update(dt, time);

import * as THREE from 'three';

// kind: 0 hull, 1 hatch core (glows), 2 window, 3 engine ring, 4 hatch door, 5 hatch frame
// hatch: hatch id 0..3 for kinds 1, 4, 5 (-1 = none)
// slide: object-space offset a door travels when fully open
// out: hatch outward normal (object space), doors only
// hinge: for the door that gets blown open on destruction, the local-x edge it hangs from (+1 or -1); 0 = the door that jams
export function markWarden(geometry, { kind = 0, hatch = -1, slide = [0, 0, 0], out = [0, 0, 0], hinge = 0 } = {}) {
  const n = geometry.attributes.position.count;
  const part = new Float32Array(n * 2), sl = new Float32Array(n * 3), ou = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    part[i * 2] = kind; part[i * 2 + 1] = hatch;
    sl[i * 3] = slide[0]; sl[i * 3 + 1] = slide[1]; sl[i * 3 + 2] = slide[2];
    ou[i * 4] = out[0]; ou[i * 4 + 1] = out[1]; ou[i * 4 + 2] = out[2]; ou[i * 4 + 3] = hinge;
  }
  geometry.setAttribute('aWPart', new THREE.BufferAttribute(part, 2));
  geometry.setAttribute('aWSlide', new THREE.BufferAttribute(sl, 3));
  geometry.setAttribute('aWOut', new THREE.BufferAttribute(ou, 4));
  if (!geometry.attributes.aLocal) {
    geometry.setAttribute('aLocal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute('aHalf', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  }
  return geometry;
}

export function patchWardenHull(material, {
  quality = 'phone',
  paint = 0xb4b0a6,          // pale institutional grey, gone dirty
  bare = 0xd8d2c4,
  tile = 0x2a2a2d,           // ceramic heat tiles
  band = 0xa3261c,           // warning band red
  coreCold = 0x6a0a04,
  coreHot = 0xfff0c8,
  window = 0xbfe6ff,
  engine = 0x8a6cff,
  panel = 0.95,              // broad panel size in metres (keep large: phone readability)
  rim = 0.35,                // top-edge silhouette highlight strength (0 = off)
} = {}) {
  const u = {
    uWTime: { value: 0 },
    uWOpen: { value: new Float32Array(4) },
    uWCharge: { value: new Float32Array(4) },
    uWHit: { value: new Float32Array(4) },
    uWDead: { value: new Float32Array(4) },
    uWPaint: { value: new THREE.Color(paint) }, uWBare: { value: new THREE.Color(bare) },
    uWTile: { value: new THREE.Color(tile) }, uWBand: { value: new THREE.Color(band) },
    uWCoreCold: { value: new THREE.Color(coreCold) }, uWCoreHot: { value: new THREE.Color(coreHot) },
    uWWindow: { value: new THREE.Color(window) }, uWEngine: { value: new THREE.Color(engine) },
    uWPanel: { value: panel }, uWRim: { value: rim },
  };
  const hi = quality === 'high' ? 1 : 0;
  material.metalness = 0.3; material.roughness = 0.6;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = /* glsl */`
      attribute vec2 aWPart;
      attribute vec3 aWSlide;
      attribute vec4 aWOut;
      attribute vec3 aLocal;
      attribute vec3 aHalf;
      uniform float uWOpen[4], uWCharge[4], uWHit[4], uWDead[4];
      varying vec3 vWObj; varying vec3 vWObjN;
      varying vec3 vWLocal; varying vec3 vWHalf;
      varying float vWKind; varying float vWOpen, vWCharge, vWHit, vWDead;
    ` + shader.vertexShader
      .replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        int wId = int(aWPart.y + 0.5);
        vWOpen = 0.0; vWCharge = 0.0; vWHit = 0.0; vWDead = 0.0;
        if (aWPart.y > -0.5) {
          vWOpen = uWOpen[wId]; vWCharge = uWCharge[wId]; vWHit = uWHit[wId]; vWDead = uWDead[wId];
        }
        // doors slide apart (eased); a destroyed hatch hangs half open and skewed
        float wSlide = smoothstep(0.0, 1.0, vWOpen);
        // destroyed: asymmetric, so death reads by shape not colour. The hinged door slides to the frame edge
        // and hangs outward from its hinge (~40 deg, sheared); the other jams nearly shut with a twist.
        float wDoor = step(3.5, aWPart.x) * step(aWPart.x, 4.5);
        float wBlow = abs(aWOut.w);
        float wDeadSlide = mix(0.12, 0.6, wBlow);
        wSlide = mix(wSlide, wDeadSlide, vWDead);
        float wHang = 0.5 * (1.0 - aLocal.x * aWOut.w) * 2.0 * aHalf.x * 0.85;
        float wTwist = aLocal.z * aHalf.z * 0.12;
        transformed += wDoor * (aWSlide * wSlide + aWOut.xyz * vWDead * mix(wTwist, wHang, wBlow));
        vWObj = position; vWObjN = normal;
        vWLocal = aLocal; vWHalf = aHalf; vWKind = aWPart.x;
      `);
    shader.fragmentShader = /* glsl */`
      #define W_HI ${hi}
      uniform float uWTime, uWPanel, uWRim;
      uniform vec3 uWPaint, uWBare, uWTile, uWBand, uWCoreCold, uWCoreHot, uWWindow, uWEngine;
      varying vec3 vWObj; varying vec3 vWObjN;
      varying vec3 vWLocal; varying vec3 vWHalf;
      varying float vWKind; varying float vWOpen, vWCharge, vWHit, vWDead;
      float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 w = f * f * (3.0 - 2.0 * f);
        return mix(mix(wHash(i), wHash(i + vec2(1, 0)), w.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), w.x), w.y);
      }
      // broad panels: a grid whose cells are sometimes split in two, so panels vary in size.
      // returns distance to nearest seam (m) in x, panel id hash in y
      vec2 wPanels(vec2 p, float size) {
        vec2 c = floor(p / size); vec2 f = p / size - c;
        float h = wHash(c);
        float d = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float id = h;
        if (h > 0.55) { float g = fract(f.x * 2.0); d = min(d, min(g, 1.0 - g) * 0.5); id = wHash(c + floor(f.x * 2.0) * 7.0); }
        else if (h < 0.2) { float g = fract(f.y * 2.0); d = min(d, min(g, 1.0 - g) * 0.5); id = wHash(c + floor(f.y * 2.0) * 13.0); }
        return vec2(d * size, id);
      }
      vec2 wTri(vec3 p, vec3 n, float size) {
        vec3 b = pow(abs(n), vec3(6.0)); b /= (b.x + b.y + b.z);
        vec2 a = wPanels(p.zy, size), bb = wPanels(p.xz, size), c = wPanels(p.xy, size);
        return a * b.x + bb * b.y + c * b.z;
      }
      float wEdgeDist() {
        vec3 d = (1.0 - abs(vWLocal)) * vWHalf;
        float mn = min(d.x, min(d.y, d.z)), mx = max(d.x, max(d.y, d.z));
        return d.x + d.y + d.z - mn - mx;
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec3 wN = normalize(vWObjN);
        vec3 wP = vWObj;
        float wUnder = smoothstep(-0.25, -0.55, wN.y);
        // top and sides: broad panels
        vec2 wPan = wTri(wP, wN, uWPanel);
        float wSeam = 1.0 - smoothstep(0.006, 0.02, wPan.x);
        float wSeamWear = (1.0 - smoothstep(0.02, 0.06, wPan.x)) * step(0.62, wNoise(wP.xz * 9.0 + wP.y * 5.0));
        vec3 wHull = uWPaint * (0.74 + 0.42 * wPan.y);                       // panel-to-panel tone: broad, readable groups
        // grime: streaks running down from seams on the sides, soot toward the stern
        float wStreak = wNoise(vec2(wP.x * 7.0 + wP.z * 7.0, wP.y * 0.7)) * (1.0 - abs(wN.y));
        wHull *= 1.0 - 0.32 * smoothstep(0.45, 0.95, wStreak);
        wHull *= 1.0 - 0.25 * smoothstep(0.0, -4.0, wP.z) * wNoise(wP.xy * 1.5);
        // underside: dark ceramic tiles with lighter gap filler, uneven soot
        vec2 wT = wPanels(wP.xz, 0.42);
        float wTileSeam = 1.0 - smoothstep(0.005, 0.015, wT.x);
        vec3 wTiles = uWTile * (0.55 + 0.9 * wT.y) * (0.75 + 0.5 * wNoise(wP.xz * 0.5));   // patchwork reads at distance
        wTiles = mix(wTiles, uWTile * 2.2, wTileSeam * 0.7);
        // edge wear on plate edges (same idea as the Mania armour)
        float wHasBox = step(1e-4, vWHalf.x);
        float wEdge = wHasBox * (1.0 - smoothstep(0.015, 0.035 * (0.5 + wNoise(wP.xy * 6.0 + wP.z)), wEdgeDist()));
        float wWorn = max(wEdge, wSeamWear);
        vec3 wCol = mix(wHull, uWBare, wWorn * (1.0 - wUnder));
        wCol *= 1.0 - 0.6 * wSeam * (1.0 - wUnder);
        wCol = mix(wCol, wTiles, wUnder * step(vWKind, 0.5));
        // hatch frame: red and black warning band
        float wFrame = step(4.5, vWKind) * step(vWKind, 5.5);
        float wStripe = step(0.5, fract(dot(vWLocal, vWHalf) * 3.0));
        wCol = mix(wCol, mix(vec3(0.03), uWBand, wStripe) * (1.0 - 0.4 * wWorn), wFrame);
        // doors: darker armour; cracked and scorched once destroyed
        float wDoor = step(3.5, vWKind) * step(vWKind, 4.5);
        wCol = mix(wCol, uWPaint * 0.55 * (0.85 + 0.3 * wNoise(wP.xz * 3.0)), wDoor);
        float wCrack = 1.0 - abs(wNoise(wP.xz * 5.0 + wP.y * 3.0) * 2.0 - 1.0);
        wCrack = smoothstep(0.9, 0.97, wCrack);
        float wScorch = vWDead * smoothstep(1.2, 0.0, length(vWLocal.xz));
        wCol *= 1.0 - 0.75 * max(wScorch * step(3.5, vWKind), wCrack * vWDead * step(3.5, vWKind));
        // glowing parts have a dark base
        float wGlow = step(0.5, vWKind) * step(vWKind, 3.5);
        diffuseColor.rgb = mix(wCol, vec3(0.02), wGlow);
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        #include <roughnessmap_fragment>
        roughnessFactor = mix(0.58 + 0.15 * wPan.y, 0.32, wWorn);
        roughnessFactor = mix(roughnessFactor, 0.85, wUnder);
      `)
      .replace('#include <metalnessmap_fragment>', /* glsl */`
        #include <metalnessmap_fragment>
        metalnessFactor = mix(0.12, 0.9, wWorn) * (1.0 - wUnder) * (1.0 - wGlow);
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        float wPulse = 0.5 + 0.5 * sin(uWTime * mix(3.0, 16.0, vWCharge));
        // hatch core: hidden while shut, deep red to white-hot as it charges
        float wCore = step(0.5, vWKind) * step(vWKind, 1.5);
        // red -> orange -> yellow-white only at the very end, so "about to fire" reads
        vec3 wCoreCol = mix(uWCoreCold, vec3(1.0, 0.32, 0.04), smoothstep(0.0, 0.6, vWCharge));
        wCoreCol = mix(wCoreCol, uWCoreHot, smoothstep(0.8, 1.0, vWCharge));
        float wR = length(vWLocal.xz);
        // keep the rim of the core red-orange even at full charge, so it reads as a hot iris, not a lamp panel
        vec3 wRimCol = mix(uWCoreCold, vec3(1.0, 0.22, 0.03), smoothstep(0.0, 0.5, vWCharge));
        wCoreCol = mix(wCoreCol, wRimCol, smoothstep(0.25, 0.95, wR));
        // energy rings drawn inward while charging, plus iris spokes: reads as a gathering shot
        float wRings = 0.5 + 0.5 * sin(wR * 22.0 + uWTime * mix(4.0, 18.0, vWCharge));
        float wSpokes = 0.75 + 0.25 * sin(atan(vWLocal.z, vWLocal.x) * 8.0);
        float wCoreI = (0.5 + (1.8 * vWCharge + 3.0 * pow(vWCharge, 6.0)) * mix(0.65, 1.0, wPulse)) * smoothstep(0.0, 0.4, vWOpen);
        wCoreI *= mix(1.0, 0.45 + 0.55 * wRings * wSpokes, 0.7) * (1.0 - 0.7 * smoothstep(0.2, 1.0, wR));
        // destroyed: the core dies to a weak ember flicker
        float wEmber = 0.15 * step(0.7, wNoise(vec2(uWTime * 9.0, wP.x * 4.0)));
        wCoreI = mix(wCoreI, wEmber, vWDead);
        totalEmissiveRadiance += wCore * wCoreCol * wCoreI;
        // one broad cool highlight along the top silhouette edge, so the dark hull separates from the sky without brightening it all
        vec3 wUpV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float wFres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
        float wTopRim = wFres * smoothstep(0.05, 0.6, dot(normal, wUpV)) * (1.0 - step(0.5, vWKind));
        totalEmissiveRadiance += vec3(0.72, 0.8, 0.95) * wTopRim * uWRim;
        // hit flash on core, doors and frame of that hatch
        // core flashes hard; doors and frame only take a warm tint so the hatch outline stays readable
        float wHitCore = wCore * 2.2;
        float wHitRim = step(3.5, vWKind) * 0.6;
        totalEmissiveRadiance += vec3(1.0, 0.75, 0.45) * vWHit * (wHitCore + wHitRim);
        // embers glowing in the door cracks after destruction
        totalEmissiveRadiance += vec3(1.0, 0.35, 0.05) * wCrack * vWDead * step(3.5, vWKind) * step(vWKind, 4.5) * 1.2;
        // barred windows: cold white light with dark bars
        float wWin = step(1.5, vWKind) * step(vWKind, 2.5);
        float wBars = step(0.28, fract(vWLocal.x * vWHalf.x * 9.0));
        totalEmissiveRadiance += wWin * uWWindow * wBars * (1.1 + 0.15 * sin(uWTime * 23.0 + wP.x * 3.0) * step(0.85, wNoise(vec2(uWTime * 2.0, wP.x))));
        // engines
        float wEng = step(2.5, vWKind) * step(vWKind, 3.5);
        totalEmissiveRadiance += wEng * uWEngine * (2.2 + 0.4 * sin(uWTime * 30.0 + wP.x * 9.0));
      `);
  };
  material.customProgramCacheKey = () => `fnph-warden-${quality}`;
  material.userData.uniforms = u;
  material.needsUpdate = true;
  return material;
}

// Hatch state machine. Game logic calls open/hit/kill; everything else is presentation.
export class WardenHatches {
  constructor(material, { count = 4, openTime = 0.45, chargeTime = 1.4, holdTime = 0.35, closeTime = 0.6, onFire = null } = {}) {
    this.u = material.userData.uniforms;
    this.cfg = { openTime, chargeTime, holdTime, closeTime };
    this.onFire = onFire;
    this.h = Array.from({ length: count }, () => ({ state: 'closed', t: 0, open: 0, charge: 0, hit: 0, dead: false, deadAmt: 0 }));
  }
  open(i) { const h = this.h[i]; if (h.state === 'closed' && !h.dead) { h.state = 'opening'; h.t = 0; } }
  hit(i) { this.h[i].hit = 1; }
  kill(i) { const h = this.h[i]; h.dead = true; h.state = 'dead'; h.hit = 1; }
  update(dt, time) {
    const c = this.cfg;
    this.u.uWTime.value = time;
    this.h.forEach((h, i) => {
      h.t += dt;
      switch (h.state) {
        case 'opening': h.open = Math.min(h.t / c.openTime, 1); h.charge = 0.1 * h.open;
          if (h.t >= c.openTime) { h.state = 'charging'; h.t = 0; } break;
        case 'charging': h.charge = 0.1 + 0.9 * Math.min(h.t / c.chargeTime, 1);
          if (h.t >= c.chargeTime) { h.state = 'firing'; h.t = 0; this.onFire?.(i); } break;
        case 'firing': h.charge = 1;
          if (h.t >= c.holdTime) { h.state = 'closing'; h.t = 0; } break;
        case 'closing': h.open = 1 - Math.min(h.t / c.closeTime, 1); h.charge *= Math.exp(-dt * 6);
          if (h.t >= c.closeTime) { h.state = 'closed'; h.open = 0; h.charge = 0; } break;
        case 'dead': h.open += (0.55 - h.open) * Math.min(dt * 4, 1); h.charge = 0; h.deadAmt = Math.min(h.deadAmt + dt / 0.25, 1); break;
      }
      h.hit *= Math.exp(-dt * 14);
      this.u.uWOpen.value[i] = h.open; this.u.uWCharge.value[i] = h.charge;
      this.u.uWHit.value[i] = h.hit; this.u.uWDead.value[i] = h.dead ? h.deadAmt * h.deadAmt * (3 - 2 * h.deadAmt) : 0;
    });
  }
}
