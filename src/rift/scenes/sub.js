// Shared kit for the four underwater panoramas. The player's equipment underwater is a small submersible, so every
// underwater view is seen from its pilot seat: the thick flange of the acrylic bow dome framing the view, the padded
// hull interior in the corners, an instrument console below (sonar, depth, heading, oxygen, battery, torpedoes), and
// outside the dome the floodlight pods, a manipulator arm and a torpedo tube. All original design (the "SV-3 Kestrel").
// Also here: the water itself (absorption fog, the bright Snell's window overhead in shallow water), caustic light on
// the bottom, sunbeams, marine snow, bubbles, floodlight beams, and a fish builder with painted species patterns.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, addDetail, GLSL_NOISE, glowSprite, mergeGroup } from './lib.js';
import { canvasTex, instances } from './veg.js';

// ---------- caustics: a sharp bright network of light focused by surface waves, for any detail shader ----------
export const GLSL_CAUSTIC = /* glsl */`
float vorEdge(vec2 p){ vec2 c = floor(p); float f1 = 9.0, f2 = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = c + vec2(float(i), float(j));
    vec2 o = g + 0.5 + 0.42 * vec2(sin(hash13(vec3(g, 1.0)) * 6.283 + 1.3), cos(hash13(vec3(g, 2.0)) * 6.283 + 0.7));
    float d = length(p - o); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  return f2 - f1; }
float caustic(vec3 wp, float scale){ vec2 p = wp.xz / scale; p += 0.55 * vec2(vnoise(vec3(p * 0.7, 1.0)), vnoise(vec3(p * 0.7, 5.0)));   // waves bend the network
  float a = vorEdge(p), b = vorEdge(p * 1.31 + 4.1 + 0.3 * vec2(vnoise(vec3(p * 1.4, 2.0)), vnoise(vec3(p * 1.4, 9.0))));
  float w = 0.08 + 0.1 * vnoise(vec3(p * 0.9, 3.0));                                      // lines swell and thin
  return pow(1.0 - smoothstep(0.0, w * 1.6, a), 1.6) * 0.65 + pow(1.0 - smoothstep(0.0, w, b), 2.0) * 0.5; }`;

// ---------- the water around us, seen in the background layer ----------
// shallow: the surface overhead with the bright wavy Snell's window; deep: only the faint blue of the last light from
// above, falling to black below
export function waterDome({ top, mid, bottom, window = 0, sun = new THREE.Vector3(0.2, 1, -0.3), sunTint = new THREE.Color(1, 1, 0.9) }) {
  const s = sun.clone().normalize();
  const glsl = /* glsl */`uniform vec3 uTop, uMid, uBot, uSun, uSunC; uniform float uWin;
    vec3 skyColor(vec3 d){
      float e = d.y;
      vec3 c = mix(uMid, uTop, smoothstep(0.0, 0.9, e));
      c = mix(c, uBot, smoothstep(0.0, -0.5, e));
      // light falling from above scatters toward the sun's side
      c += uSunC * pow(max(dot(d, uSun), 0.0), 6.0) * 0.18 * uWin;
      if (uWin > 0.0 && e > 0.0) {
        // Snell's window: the whole sky squeezed into a cone of about 48 degrees, rimmed by bright, broken wave facets
        vec2 q = d.xz / max(e, 0.05);
        float rr = length(d.xz) / max(length(d), 1e-3);
        float w = vnoise(vec3(q * 2.2, 1.0)) * 0.6 + vnoise(vec3(q * 6.0, 3.0)) * 0.4;
        float win = 1.0 - smoothstep(0.62, 0.78, rr + (w - 0.5) * 0.16);
        vec3 sky = mix(vec3(0.75, 0.92, 1.0), uSunC * 1.6, pow(max(dot(d, uSun), 0.0), 18.0));
        float rip = 0.55 + 0.6 * smoothstep(0.35, 0.75, vnoise(vec3(q * 9.0, 7.0)));          // wave facets flicker the light
        c = mix(c, sky * rip, win * uWin);
        // outside the window the surface is a mirror of the dark water below, with soft moving glints
        float glint = smoothstep(0.7, 0.9, vnoise(vec3(q * 4.0, 9.0))) * (1.0 - win) * smoothstep(0.1, 0.5, e);
        c += vec3(0.25, 0.45, 0.5) * glint * uWin * 0.5;
      }
      return c; }`;
  const uniforms = { uTop: { value: new THREE.Color(top) }, uMid: { value: new THREE.Color(mid) }, uBot: { value: new THREE.Color(bottom) },
    uSun: { value: s }, uSunC: { value: sunTint }, uWin: { value: window } };
  const m = new THREE.ShaderMaterial({ uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir;\n${GLSL_NOISE}\n${glsl}\nvoid main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    side: THREE.BackSide, depthWrite: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), m); dome.frustumCulled = false; dome.renderOrder = -10;
  return dome;
}

// ---------- drifting particles: marine snow (organic flakes) or fine silt ----------
export function marineSnow({ count = 1500, center = [0, 0, 0], box = [40, 20, 40], color = 0xd8e4e0, size = 2, opacity = 0.55, seed = 5 }) {
  const r = rand(seed), pos = new Float32Array(count * 3), sz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // denser near the camera so the water reads as a volume
    const t = Math.pow(r(), 1.8);
    pos[i * 3] = center[0] + (r() - 0.5) * box[0] * (0.25 + t); pos[i * 3 + 1] = center[1] + (r() - 0.5) * box[1] * (0.25 + t); pos[i * 3 + 2] = center[2] + (r() - 0.5) * box[2] * (0.25 + t);
    sz[i] = 0.4 + Math.pow(r(), 3) * 1.6;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uS: { value: size }, uO: { value: opacity } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float sz; uniform float uS; varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      float d = -mv.z; gl_PointSize = clamp(uS * sz * 6.0 / max(d, 0.6), 1.0, 7.0); vF = exp(-d * 0.05); }`,
    fragmentShader: `uniform vec3 uC; uniform float uO; varying float vF; void main(){ vec2 q = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.15, 0.5, length(q));
      gl_FragColor = vec4(uC, a * uO * (0.25 + 0.75 * vF)); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; return p;
}

// ---------- rising bubbles: little silver spheres with a bright rim ----------
export function bubbles({ streams, seed = 7, phone = false }) {
  const r = rand(seed), list = [];
  for (const [x, y, z, h, n] of streams) for (let i = 0; i < (phone ? n / 2 : n); i++) { const t = Math.sqrt(r());
    list.push({ x: x + (r() - 0.5) * 0.3 * (1 + t * 4), y: y + t * h, z: z + (r() - 0.5) * 0.3 * (1 + t * 4), s: 0.012 + r() * r() * 0.05 }); }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN, vV; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN, vV; void main(){ float f = 1.0 - abs(dot(vN, vV)); float a = pow(f, 3.0) * 0.9 + smoothstep(0.85, 1.0, dot(vN, normalize(vec3(-0.3, 0.8, 0.5)))) * 0.8;
      gl_FragColor = vec4(vec3(0.85, 0.95, 1.0) * a * 0.6, 1.0); }` });
  const im = instances(new THREE.SphereGeometry(1, 10, 8), m, list, { shadow: false }); im.renderOrder = 7; return im;
}

// ---------- the beams of the floodlights through the water: additive cones, bright at the lamp and fading out ----------
export function beamCone({ length = 30, angle = 0.32, color = 0xdfeeff, strength = 0.35, density = 0.06 }) {
  const g = new THREE.ConeGeometry(Math.tan(angle) * length, length, 40, 24, true); g.translate(0, -length / 2, 0); g.rotateX(Math.PI / 2); g.translate(0, 0, 0);
  // cone apex at origin, opening toward -z
  g.rotateY(Math.PI);
  const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uS: { value: strength }, uL: { value: length }, uD: { value: density } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP, vN, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uS, uL, uD; varying vec3 vP, vN, vW; ${GLSL_NOISE}
      void main(){ float t = clamp(-vP.z / uL, 0.0, 1.0);
        float edge = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.5);             // soft at the cone's silhouette
        float along = exp(-t * uL * uD) * smoothstep(0.0, 0.04, t) * smoothstep(1.0, 4.5, length(vW - cameraPosition));   // no hard edge where the cone passes the dome
        float grain = 0.7 + 0.3 * vnoise(vW * 1.3);
        gl_FragColor = vec4(uC * edge * along * grain * uS, 1.0); }` });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 8; mesh.frustumCulled = false; return mesh;
}

// ---------- fish: a smooth body with forked tail, dorsal, pelvic and pectoral fins; colours painted per vertex ----------
// pattern(u, v, side) -> [r,g,b] linear; u 0 at the nose .. 1 at the tail base, v -1 belly .. 1 back
export function fishGeometry({ len = 1, depth = 0.38, width = 0.16, tail = 0.32, dorsal = 0.12, pattern, nu = 28, nv = 14, fork = 0.6, snout = 0.5 }) {
  const pos = [], col = [], idx = [];
  const prof = u => Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, snout) * 0.92 + 0.04)), 0.75) * (u > 0.85 ? 1 - (u - 0.85) * 4.3 : 1);
  for (let i = 0; i <= nu; i++) { const u = i / nu, r = Math.max(prof(u), 0.08);
    for (let j = 0; j <= nv; j++) { const a = j / nv * Math.PI * 2, cy = Math.cos(a), sx = Math.sin(a);
      const y = cy * depth / 2 * r, x = sx * width / 2 * r * (0.65 + 0.35 * Math.abs(cy) ** 0.2);
      pos.push(x, y + depth * 0.04 * (1 - u), (u - 0.5) * len); const c = pattern(u, cy, Math.sign(sx)); col.push(c[0], c[1], c[2]); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); body.setIndex(idx); body.computeVertexNormals();
  const fins = [], fp = [], fc = [];
  const tri = (a, b, c, ca, cb, cc) => { fp.push(...a, ...b, ...c); fc.push(...ca, ...cb, ...cc); };
  const tz = len / 2 - len * 0.05, tc = pattern(1.0, 0, 1), tc2 = pattern(0.98, 0.9, 1);
  // forked tail: two lobes
  for (const s of [1, -1]) { tri([0, 0, tz - len * 0.04], [0, s * tail * 0.55, tz + tail * 0.75], [0, s * tail * 0.08, tz + tail * (0.75 - fork * 0.45)], tc, tc2, tc);
    tri([0, 0, tz - len * 0.04], [0, s * tail * 0.08, tz + tail * (0.75 - fork * 0.45)], [0, 0, tz + tail * (0.55 - fork * 0.5)], tc, tc, tc); }
  // dorsal and anal fins: long low sails along the back and belly
  const dc = pattern(0.45, 1, 1), ac = pattern(0.7, -1, 1);
  tri([0, depth * 0.42, -len * 0.18], [0, depth * 0.42 + dorsal, len * 0.05], [0, depth * 0.28, len * 0.36], dc, dc, dc);
  tri([0, -depth * 0.36, len * 0.08], [0, -depth * 0.36 - dorsal * 0.7, len * 0.22], [0, -depth * 0.25, len * 0.36], ac, ac, ac);
  // pectoral fins
  const pc = pattern(0.3, 0, 1);
  for (const s of [1, -1]) tri([s * width * 0.45, -depth * 0.05, -len * 0.12], [s * width * 1.3, -depth * 0.15, len * 0.02], [s * width * 0.45, -depth * 0.12, len * 0.03], pc, pc, pc);
  const finG = new THREE.BufferGeometry(); finG.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); finG.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); finG.computeVertexNormals();
  const g = mergeGeometries([body.toNonIndexed(), finG]); g.computeVertexNormals();
  return g;
}
export function fishMaterial({ rough = 0.35, metal = 0.15, emissive = 0x000000 } = {}) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide, emissive, emissiveIntensity: 1 });
}
// a school: fish swimming roughly together, with small turns and spacing, along a heading
export function school(geo, mat, opts) { const list = schoolList(opts); return instances(geo, mat, list, { shadow: false }); }
export function schoolList({ center, n, radius = [4, 2, 4], heading = 0, spread = 0.35, size = 1, sizeVar = 0.25, seed = 1 }) {
  const r = rand(seed), list = [];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, b = (r() - 0.5) * 2, rr = Math.cbrt(r());
    const s = size * (1 + (r() - 0.5) * 2 * sizeVar);
    list.push({ x: center[0] + Math.cos(a) * radius[0] * rr, y: center[1] + b * radius[1] * rr, z: center[2] + Math.sin(a) * radius[2] * rr,
      s, ry: heading + (r() - 0.5) * spread, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.15 }); }
  return list;
}

// ---------- the submersible's cockpit, carried by the camera ----------
const mono = px => `bold ${px}px monospace`;

export function cockpit(camera, { phone = false, aspect = 16 / 9, depth = 12, heading = 274, o2 = 96, batt = 81, temp = 26, torps = 4, mode = 'shallow', sonar = [], warn = '' }) {
  const g = new THREE.Group(); camera.add(g);
  const st = new THREE.Group(); g.add(st);                // everything that doesn't move is merged into one mesh per material at the end
  const nearMat = (o) => { const m = new THREE.MeshStandardMaterial(o); m.fog = false; return m; };
  const R = rand(91);
  const hw = 0.70 * Math.max(aspect, 1.45);             // half-width of the view at 1 m

  // --- hull interior: a padded dark shell around the dome opening, with stencilled labels, seen in the corners
  const pad = nearMat({ color: 0x2c3034, roughness: 0.85 });
  addDetail(pad, /* glsl */`
    float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ return base; }`, { bump: 0, fade: [0.1, 0.2] });
  const ringZ = -0.62, ringR = hw * 0.62 * 1.04;
  {
    // the shell is drawn in camera space as a flat annulus with a quilted, stitched insulation pattern
    const sh = new THREE.Mesh(new THREE.RingGeometry(ringR + 0.03, ringR * 3.2, 96, 6), new THREE.ShaderMaterial({ fog: false, depthWrite: true,
      uniforms: { uR: { value: ringR } },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uR; varying vec2 vP; ${GLSL_NOISE}
        void main(){ float r = length(vP), a = atan(vP.y, vP.x);
          vec2 q = vec2(a * 9.0, r * 22.0); vec2 f = abs(fract(q) - 0.5);
          float quilt = 0.65 + 0.35 * (1.0 - pow(max(f.x, f.y) * 2.0, 3.0));           // padded diamonds
          float stitch = step(0.46, max(f.x, f.y)) * step(0.5, fract(q.x * 6.0 + q.y * 6.0));
          vec3 c = vec3(0.07, 0.075, 0.08) * quilt * (0.8 + 0.3 * vnoise(vec3(vP * 30.0, 1.0)));
          c = mix(c, vec3(0.02), stitch * 0.6);
          c *= 0.35 + 0.65 * smoothstep(uR * 2.2, uR * 1.05, r);                         // falls into shadow away from the instrument light
          c += vec3(0.08, 0.04, 0.015) * smoothstep(0.0, -uR * 1.4, vP.y) * smoothstep(uR * 2.0, uR, r);   // warm spill from the console below
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    sh.position.z = ringZ - 0.005; sh.renderOrder = 20; st.add(sh);
  }
  // the flange: a thick machined titanium ring holding the dome, a ring of bolts, a rubber seal line, a stamped plate
  const ti = nearMat({ color: 0x8a9096, roughness: 0.38, metalness: 0.85 });
  addDetail(ti, /* glsl */`
    float detailH(vec3 wp){ return (vnoise(wp * vec3(300.0, 300.0, 4.0)) - 0.5) * 0.002; }
    vec3 detailC(vec3 wp, vec3 base){ float br = 0.8 + 0.3 * vnoise(vec3(atan(wp.y, wp.x) * 400.0, length(wp.xy) * 3.0, 1.0));   // circular brushing marks
      vec3 c = base * br; c = mix(c, c * vec3(0.7, 0.62, 0.5), smoothstep(0.6, 0.85, vnoise(wp * 40.0)) * 0.4);   // a little tarnish
      return c; }`, { bump: 0.5, fade: [0.2, 3], eps: 0.002, full3d: true });
  const flange = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.035, 16, 160), ti); flange.position.z = ringZ; flange.renderOrder = 21; st.add(flange);
  const flange2 = new THREE.Mesh(new THREE.RingGeometry(ringR + 0.02, ringR + 0.075, 160, 1), ti); flange2.position.z = ringZ - 0.002; st.add(flange2);
  const blackRub = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 });
  const seal = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.03, 0.008, 6, 160), blackRub); seal.position.z = ringZ - 0.01; st.add(seal);
  const boltG = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6); boltG.rotateX(Math.PI / 2);
  const bolts = []; const nb = phone ? 36 : 48;
  for (let i = 0; i < nb; i++) { const a = i / nb * Math.PI * 2; bolts.push({ x: Math.cos(a) * (ringR + 0.052), y: Math.sin(a) * (ringR + 0.052), z: ringZ + 0.008, s: 1, rz: R() }); }
  const boltM = instances(boltG, ti, bolts, { shadow: false }); g.add(boltM);

  // --- the console under the dome: a sloped panel with screens, switches and two control grips
  const panel = nearMat({ color: 0x1a1d20, roughness: 0.6, metalness: 0.3 });
  addDetail(panel, /* glsl */`
    float detailH(vec3 wp){ return 0.0; }
    vec3 detailC(vec3 wp, vec3 base){ vec3 c = base * (0.8 + 0.35 * vnoise(wp * 60.0));
      c = mix(c, vec3(0.32, 0.3, 0.27), smoothstep(0.75, 0.9, vnoise(wp * 18.0)) * 0.25);              // worn paint at touch points
      return c; }`, { bump: 0, fade: [0.2, 1] });
  const con = new THREE.Group(); con.position.set(0, -0.445, -0.64); con.rotation.x = -1.05; st.add(con);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.5, 0.5, 0.05), panel); slab.position.set(0, -0.12, -0.03); con.add(slab);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.5, 0.03, 0.08), panel); lip.position.set(0, 0.13, 0.0); con.add(lip);
  // screens
  const atlas = document.createElement('canvas'); atlas.width = 2048; atlas.height = 512; const actx = atlas.getContext('2d'); let slot = 0;
  const scrMat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  const screenTex = (draw) => { const k = slot++; actx.save(); actx.translate(k * 512, 0); actx.beginPath(); actx.rect(0, 0, 512, 512); actx.clip(); draw(actx, 512, 512); actx.restore(); return k; };
  const scr = (k, w, h, x, y) => { const pg = new THREE.PlaneGeometry(w, h); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4);
    const m = new THREE.Mesh(pg, scrMat); m.position.set(x, y, 0.001); con.add(m); const bz = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.006), panel); bz.position.set(x, y, -0.003); con.add(bz); return m; };
  const deep = mode === 'deep';
  const amber = deep ? '#ffb347' : '#ffcc66', green = '#7cff9a', red = '#ff5a4a';
  // sonar: circular scope, range rings, a sweep with afterglow, blips (from the scene), bearing ticks
  scr(screenTex((c, w, h) => {
    c.fillStyle = '#020a05'; c.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R0 = w * 0.44;
    const gr = c.createRadialGradient(cx, cy, 0, cx, cy, R0); gr.addColorStop(0, 'rgba(20,80,40,0.5)'); gr.addColorStop(1, 'rgba(5,30,12,0.2)'); c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(124,255,154,0.35)'; c.lineWidth = 2; for (let k = 1; k <= 4; k++) { c.beginPath(); c.arc(cx, cy, R0 * k / 4, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(cx - R0, cy); c.lineTo(cx + R0, cy); c.moveTo(cx, cy - R0); c.lineTo(cx, cy + R0); c.stroke();
    for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, l = k % 6 ? 0.04 : 0.08; c.beginPath(); c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); c.lineTo(cx + Math.cos(a) * R0 * (1 - l), cy + Math.sin(a) * R0 * (1 - l)); c.stroke(); }
    const sw = -0.9; for (let k = 0; k < 60; k++) { const a = sw - k * 0.012; c.strokeStyle = `rgba(124,255,154,${0.5 * (1 - k / 60)})`; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); c.stroke(); }
    for (const [bx, by, s] of sonar) { c.fillStyle = green; c.shadowColor = green; c.shadowBlur = 12; c.beginPath(); c.arc(cx + bx * R0, cy + by * R0, s, 0, 7); c.fill(); }
    c.shadowBlur = 0; c.fillStyle = green; c.font = mono(26); c.fillText('SONAR', 18, 36); c.fillText('R 200m', w - 130, 36); c.fillText('N', cx - 8, cy - R0 - 2 + 22);
    // the sub itself at the centre
    c.beginPath(); c.moveTo(cx, cy - 10); c.lineTo(cx + 7, cy + 9); c.lineTo(cx - 7, cy + 9); c.closePath(); c.fill();
  }), 0.2, 0.2, -hw * 0.42, -0.02);
  // nav block: depth, heading tape, attitude, speed
  scr(screenTex((c, w, h) => {
    c.fillStyle = '#05080c'; c.fillRect(0, 0, w, h);
    c.fillStyle = amber; c.font = mono(30); c.fillText('DEPTH', 24, 52); c.font = mono(84); c.fillText(depth.toFixed(1).padStart(6, ' '), 4, 140); c.font = mono(30); c.fillText('m', 420, 140);
    c.font = mono(26); c.fillText(`HDG ${String(heading).padStart(3, '0')}`, 24, 200); c.fillText(`SPD 1.4 kn`, 270, 200);
    // heading tape
    c.strokeStyle = amber; c.lineWidth = 2; c.strokeRect(20, 220, w - 40, 60);
    for (let k = -8; k <= 8; k++) { const hd = (heading + k * 5 + 360) % 360, x = w / 2 + k * 28; c.beginPath(); c.moveTo(x, 280); c.lineTo(x, hd % 15 ? 268 : 255); c.stroke();
      if (hd % 15 === 0) { c.font = mono(18); c.fillText(String(hd).padStart(3, '0'), x - 16, 248); } }
    c.fillStyle = red; c.beginPath(); c.moveTo(w / 2, 284); c.lineTo(w / 2 - 8, 296); c.lineTo(w / 2 + 8, 296); c.fill();
    // attitude ball
    const ax = 130, ay = 400, ar = 90; c.save(); c.beginPath(); c.arc(ax, ay, ar, 0, 7); c.clip(); c.fillStyle = '#123a5a'; c.fillRect(ax - ar, ay - ar, 2 * ar, 2 * ar);
    c.translate(ax, ay); c.rotate(-0.06); c.fillStyle = '#4a3418'; c.fillRect(-ar, 8, 2 * ar, ar); c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(-ar, 8); c.lineTo(ar, 8); c.stroke(); c.restore();
    c.strokeStyle = amber; c.lineWidth = 4; c.beginPath(); c.moveTo(ax - 50, ay); c.lineTo(ax - 15, ay); c.lineTo(ax, ay + 12); c.lineTo(ax + 15, ay); c.lineTo(ax + 50, ay); c.stroke();
    c.fillStyle = amber; c.font = mono(24); c.fillText(`PITCH -4`, 260, 370); c.fillText(`ROLL  +2`, 260, 405); c.fillText(`TRIM  OK`, 260, 440); c.fillText(`ALT ${deep ? '3.2' : '2.6'}m`, 260, 475);
  }), 0.2, 0.2, -hw * 0.14, -0.02);
  // life support and weapons
  scr(screenTex((c, w, h) => {
    c.fillStyle = '#05080c'; c.fillRect(0, 0, w, h); c.font = mono(28);
    const bar = (label, v, y, col) => { c.fillStyle = col; c.fillText(label, 24, y); c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(190, y - 24, 280, 26); c.fillRect(192, y - 22, 276 * v / 100, 22); c.fillText(`${v}%`, 190 + 286, y); };
    bar('O2', o2, 60, green); bar('BATT', batt, 110, batt > 30 ? green : red); bar('CO2 SCR', 88, 160, green); bar('BALLAST', 47, 210, amber);
    c.fillStyle = amber; c.fillText(`HULL ${(depth / 10 + 1).toFixed(depth > 100 ? 0 : 1)} bar`, 24, 270); c.fillText(`H2O ${temp}°C`, 290, 270);
    c.fillStyle = '#ff6a50'; c.fillText('TORPEDO', 24, 330); for (let k = 0; k < 4; k++) { c.fillStyle = k < torps ? '#ff6a50' : '#3a2a28'; c.fillRect(220 + k * 64, 306, 50, 28); }
    c.fillStyle = green; c.fillText('ARM  READY', 24, 380); c.fillText('LAMPS ' + (deep ? '100%' : '40%'), 270, 380);
    if (warn) { c.fillStyle = red; c.fillRect(20, 410, w - 40, 60); c.fillStyle = '#000'; c.font = mono(32); c.fillText(warn, 34, 452); }
    else { c.fillStyle = green; c.font = mono(24); c.fillText('SV-3 KESTREL  ALL SYSTEMS NOMINAL', 24, 450); }
  }), 0.2, 0.2, hw * 0.14, -0.02);
  // sidescan strip: a scrolling image of the bottom below
  scr(screenTex((c, w, h) => {
    c.fillStyle = '#100800'; c.fillRect(0, 0, w, h);
    const r = rand(17);
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const d = Math.abs(x - w / 2) / (w / 2);
      const v = (d < 0.05 ? 0 : (0.25 + 0.55 * Math.sin(y * 0.03 + Math.sin(x * 0.02) * 2) ** 2 * (1 - d * 0.6) + r() * 0.25)) * (deep ? 0.8 : 1);
      c.fillStyle = `rgb(${Math.floor(255 * v)},${Math.floor(170 * v)},${Math.floor(60 * v)})`; c.fillRect(x, y, 2, 2); }
    c.fillStyle = amber; c.font = mono(26); c.fillText('SIDESCAN 120kHz', 14, 34);
  }), 0.2, 0.2, hw * 0.42, -0.02);
  { const t = new THREE.CanvasTexture(atlas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; scrMat.map = t; }
  // switch rows, indicator lamps
  const lampG = new THREE.CircleGeometry(0.006, 10); const lampList = [];
  const lampCols = deep ? [0xff8a30, 0x50ff80, 0x50ff80, 0xff3030] : [0x50ff80, 0x50ff80, 0xffc040, 0x50ff80];
  for (let k = 0; k < 28; k++) { const x = -hw * 0.6 + k * hw * 1.2 / 27, y = -0.16;
    lampList.push({ x, y, k });
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.022), ti); sw.position.set(x, y - 0.03, 0.012); sw.rotation.x = (k * 7 % 3 === 0) ? 0.5 : -0.5; con.add(sw);
    const gd = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.004), panel); gd.position.set(x, y - 0.03, 0.002); con.add(gd); }
  { const lm = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }); const li = instances(lampG, lm, lampList.map(o => ({ x: o.x, y: o.y, z: 0.002, s: 1 })), { shadow: false, color: (o, i) => new THREE.Color(lampCols[i % 4]) });
    con.updateMatrix(); li.applyMatrix4(con.matrix); g.add(li); }
  // two control grips rising from the console, with thumb hats and triggers
  const grip = nearMat({ color: 0x15171a, roughness: 0.75 }); const redMat = nearMat({ color: 0xb02010, roughness: 0.5 });
  for (const s of [-1, 1]) { const gp = new THREE.Group(); gp.position.set(s * hw * 0.78, -0.06, 0.02); gp.rotation.set(0.95, 0, -s * 0.12); con.add(gp);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.04, 14), grip); gp.add(boot);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.1, 10), ti); stem.position.y = 0.06; gp.add(stem);
    const hd = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.08, 6, 12), grip); hd.position.y = 0.14; hd.rotation.z = s * 0.1; gp.add(hd);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), s > 0 ? redMat : grip); hat.position.set(0, 0.2, -0.008); gp.add(hat);
    const trig = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.012), ti); trig.position.set(0, 0.16, -0.03); gp.add(trig); }
  // a small laminated checklist card clipped to the frame, and a sticker
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.12), new THREE.MeshStandardMaterial({ fog: false, roughness: 0.4, map: canvasTex(256, 360, (c, w, h) => {
    c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c02818'; c.fillRect(0, 0, w, 60); c.fillStyle = '#fff'; c.font = mono(34); c.fillText('EMERGENCY', 60, 44);
    c.fillStyle = '#222'; c.font = mono(22); ['1 DROP WEIGHTS', '2 BLOW MAIN BALLAST', '3 CUT ARM (RED T)', '4 BEACON ON', '5 O2 BYPASS 1.2', '6 SURFACE: VENT'].forEach((t, i) => c.fillText(t, 26, 110 + i * 56));
    c.strokeStyle = '#888'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); }) }));
  card.position.set(-hw * 1.02, -0.36, -0.6); card.rotation.set(-0.1, 0.5, 0.06); st.add(card);

  // a warm instrument light inside, and a cool fill on the console from the water outside
  const inside = new THREE.PointLight(0xffa860, deep ? 0.25 : 0.12, 1.4, 2); inside.position.set(0, -0.25, -0.35); g.add(inside);
  const fill = new THREE.PointLight(deep ? 0x4060a0 : 0x80c0e0, deep ? 0.08 : 0.35, 1.6, 2); fill.position.set(0, 0.3, -0.5); g.add(fill);

  // --- the acrylic: faint reflections of the cockpit, scratches, and a little condensation toward the rim
  const ac = new THREE.Mesh(new THREE.CircleGeometry(ringR * 1.02, 96), new THREE.ShaderMaterial({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uR: { value: ringR }, uDeep: { value: deep ? 1 : 0 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uR, uDeep; varying vec2 vP; ${GLSL_NOISE}
      void main(){ vec2 p = vP / uR; float r = length(p);
        float arc = exp(-pow((length(p - vec2(-0.35, 0.65)) - 0.9) * 14.0, 2.0)) * smoothstep(-0.2, 0.6, p.y) * 0.05;   // a long soft reflection of the hatch light
        float rim = smoothstep(0.82, 1.0, r) * 0.05;
        float fog = smoothstep(0.86, 1.0, r) * smoothstep(0.4, 0.7, vnoise(vec3(p * 40.0, 1.0))) * 0.07;              // condensation beading at the rim
        float scr = 0.0; for (int i = 0; i < 10; i++) { float fi = float(i); vec2 o = vec2(hash13(vec3(fi, 1.0, 2.0)), hash13(vec3(fi, 3.0, 4.0))) * 1.4 - 0.7;
          float a = hash13(vec3(fi, 5.0, 6.0)) * 3.1416; vec2 d = vec2(cos(a), sin(a)); vec2 q = p - o; float t = dot(q, d);
          scr += (1.0 - smoothstep(0.0, 0.0018, abs(q.x * d.y - q.y * d.x))) * (1.0 - smoothstep(0.015, 0.07, abs(t))) * 0.05; }   // short hairline scratches
        vec3 c = vec3(1.0, 0.85, 0.65) * arc + vec3(0.6, 0.75, 0.8) * (rim + fog) + vec3(0.8) * scr;
        gl_FragColor = vec4(c * (uDeep > 0.5 ? 0.6 : 1.0), 1.0); }` }));
  ac.position.z = -0.4; ac.renderOrder = 30; st.add(ac);

  // --- outside the dome: two floodlight pods on struts above, the manipulator arm, the torpedo tube
  const paint = new THREE.MeshStandardMaterial({ color: 0xd8a020, roughness: 0.55, metalness: 0.2 });
  addDetail(paint, /* glsl */`
    float detailH(vec3 wp){ return (vnoise(wp * 50.0) - 0.5) * 0.004; }
    vec3 detailC(vec3 wp, vec3 base){ float chip = smoothstep(0.66, 0.74, fbm4(wp * 9.0));
      vec3 c = mix(base * (0.85 + 0.25 * vnoise(wp * 20.0)), vec3(0.25, 0.25, 0.26), chip);
      c = mix(c, vec3(0.35, 0.18, 0.08), smoothstep(0.7, 0.9, vnoise(wp * 7.0)) * 0.35);           // rust weeping from fixings
      return c; }`, { bump: 0.8, fade: [0.5, 6], eps: 0.004, full3d: true });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6a7078, roughness: 0.45, metalness: 0.8 });
  const lamps = []; const lensMat = new THREE.MeshBasicMaterial({ color: deep ? 0xfff6e0 : 0x8a9088, toneMapped: true });
  for (const s of [-1, 1]) {
    const pod = new THREE.Group(); pod.position.set(s * hw * 1.02, 0.66, -2.0); pod.scale.setScalar(0.7); st.add(pod);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.3, 20), paint); body.rotation.x = Math.PI / 2; pod.add(body);
    const fins = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.1, 20, 1, true), steel); fins.rotation.x = Math.PI / 2; fins.position.z = 0.12; pod.add(fins);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), lensMat); lens.position.z = -0.151; lens.rotation.y = Math.PI; pod.add(lens);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.06), paint); strut.position.set(s * 0.45, 0.08, 0.05); strut.rotation.z = s * 0.15; pod.add(strut);
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.02, 6, 20), steel); clamp.position.z = 0.02; pod.add(clamp);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.05, 0.15), new THREE.Vector3(-s * 0.1, -0.2, 0.35), new THREE.Vector3(-s * 0.35, -0.15, 0.6)]), 12, 0.012, 5), blackRub); pod.add(cable);
    const lt = new THREE.SpotLight(0xf2f6ff, deep ? 260 : 14, deep ? 70 : 30, deep ? 0.42 : 0.38, 0.55, 1.6); lt.position.copy(pod.position).add(new THREE.Vector3(0, 0, -0.16));
    const tgt = new THREE.Object3D(); tgt.position.copy(pod.position).add(new THREE.Vector3(-s * 0.9, -1.4, -14)); g.add(lt, tgt); lt.target = tgt;
    if (deep) { const flare = glowSprite(0xfff2dc, 0.9, 0.3); flare.position.copy(pod.position).add(new THREE.Vector3(0, 0, -0.17)); flare.material.fog = false; g.add(flare); }
    lamps.push({ pod, light: lt });
  }
  // manipulator arm: shoulder, upper arm, elbow, forearm, wrist, three-finger claw, hydraulic hoses
  {
    const arm = new THREE.Group(); arm.position.set(hw * 0.62, -0.74, -1.65); st.add(arm);
    const seg = (len, r, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, len, 16), mat); m.geometry.translate(0, len / 2, 0); return m; };
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), steel); arm.add(shoulder);
    const up = new THREE.Group(); up.rotation.set(-1.05, 0, 0.35); arm.add(up);
    up.add(seg(0.55, 0.07, paint));
    const elbow = new THREE.Group(); elbow.position.y = 0.55; up.add(elbow);
    elbow.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 16).rotateZ(Math.PI / 2), steel));
    const fore = new THREE.Group(); fore.rotation.x = 0.85; elbow.add(fore);
    fore.add(seg(0.45, 0.055, paint));
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.35, 8), steel); ram.position.set(0.07, 0.22, 0.03); fore.add(ram);
    const wrist = new THREE.Group(); wrist.position.y = 0.45; wrist.rotation.x = 0.35; fore.add(wrist);
    wrist.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.08, 14), steel));
    for (let k = 0; k < 3; k++) { const f = new THREE.Group(); f.rotation.y = k * 2.094; wrist.add(f);
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.03), steel); a.position.set(0, 0.09, 0.035); a.rotation.x = 0.35; f.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.025), steel); b.position.set(0, 0.17, 0.035); b.rotation.x = -0.35; f.add(b); }
    // hydraulic hoses looping along the arm
    const hose = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.05, 0.0, 0.05), new THREE.Vector3(-0.08, 0.3, 0.1), new THREE.Vector3(-0.06, 0.55, 0.06)]), 16, 0.012, 5);
    up.add(new THREE.Mesh(hose, blackRub));
    arm.traverse(o => { if (o.isMesh) o.castShadow = false; });
  }
  // torpedo tube under the left side, its loaded torpedo's nose with a red warhead band showing
  {
    const tube = new THREE.Group(); tube.position.set(-hw * 0.8, -0.64, -1.9); tube.rotation.set(0.02, -0.04, 0); tube.scale.setScalar(0.72); st.add(tube);
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 24, 1, true), paint); casing.rotation.x = Math.PI / 2; tube.add(casing);
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 24), steel); muzzle.position.z = -0.45; tube.add(muzzle);
    const torp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 20), steel); torp.rotation.x = Math.PI / 2; torp.position.z = -0.25; tube.add(torp);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel); nose.rotation.x = -Math.PI / 2; nose.position.z = -0.5; tube.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.05, 20), redMat); band.rotation.x = Math.PI / 2; band.position.z = -0.42; tube.add(band);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 24), steel); strap.position.z = -0.1; tube.add(strap);
  }
  g.remove(st); const merged = mergeGroup(st); g.add(merged);
  // the cockpit's own render order: the shell and acrylic overlays keep theirs
  merged.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
    if (o.material.uniforms && o.material.uniforms.uDeep) o.renderOrder = 30; else if (o.material.uniforms && o.material.uniforms.uR) o.renderOrder = 20; } });
  g.traverse(o => { if (o.isMesh || o.isSprite) o.frustumCulled = false; });
  return { group: g, lamps };
}
