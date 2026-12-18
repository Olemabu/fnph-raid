// Hyperspace: a tunnel of stretched starlight. Not a real place, so the reference is the visual language of
// relativistic aberration (stars crowding forward and blue-shifting) plus long-exposure light trails.
import * as THREE from 'three';
import { rand, GLSL_NOISE, TONE_OUT, glowSprite } from './lib.js';

export const meta = { name: 'Hyperspace', id: 'hyperspace', chapter: 'Deep Space' };

export function build(renderer, { phone = false } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
  camera.position.set(0, 0, 0); camera.lookAt(0.06, -0.02, -1);
  const uT = { value: 0 };
  // tunnel wall
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 5000, 96, 1, true), new THREE.ShaderMaterial({
    uniforms: { uT },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`uniform float uT; varying vec3 vP;
      ${GLSL_NOISE}
      void main(){
        float a = atan(vP.z, vP.x);                // around the tunnel
        float z = vP.y;                            // along the tunnel (cylinder axis = local y)
        float tw = a + z * 0.0009;                 // slow twist
        float s1 = vnoise(vec3(cos(tw)*30.0, sin(tw)*30.0, z*0.004 - uT*2.0));
        float s2 = vnoise(vec3(cos(tw)*90.0, sin(tw)*90.0, z*0.012 - uT*5.0));
        float streak = pow(s1, 8.0) * 0.9 + pow(s2, 14.0) * 1.2;
        float clouds = fbm4(vec3(cos(tw)*4.0, sin(tw)*4.0, z*0.002 - uT));
        vec3 base = mix(vec3(0.02, 0.05, 0.16), vec3(0.18, 0.06, 0.30), clouds);
        vec3 col = base * (0.4 + 0.9*clouds) + vec3(0.45, 0.65, 1.0) * streak;
        float far = smoothstep(200.0, 2400.0, -z);   // the far end of the tunnel brightens
        col += vec3(0.5, 0.6, 1.0) * pow(far, 4.0) * 0.6;
        gl_FragColor = vec4(col, 1.0);
        ${TONE_OUT}
      }`,
    side: THREE.BackSide, depthWrite: false,
  }));
  tunnel.rotation.x = Math.PI / 2; tunnel.position.z = -2400; scene.add(tunnel);

  // star streaks: line segments converging on the vanishing point, colour shifts blue at the centre, red at the rim
  const r = rand(17), N = phone ? 600 : 1500, pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const ang = r() * Math.PI * 2, rad = 3 + Math.pow(r(), 0.7) * 55, z0 = -10 - Math.pow(r(), 0.6) * 2200, len = 40 + r() * 400 * (rad / 58);
    const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
    pos.set([x, y, z0, x * 1.02, y * 1.02, z0 + len], i * 6);
    const t = rad / 58, b = 0.25 + Math.pow(r(), 3) * 1.6;
    const c = [0.6 + 0.4 * t, 0.75 + 0.1 * t, 1.0 - 0.35 * t].map(v => v * b);
    col.set([c[0] * 0.15, c[1] * 0.15, c[2] * 0.15, ...c], i * 6);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  // brighter, thicker trails as thin quads near the camera
  const qn = phone ? 40 : 90, qg = new THREE.PlaneGeometry(1, 1);
  const qm = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; void main(){ float a = exp(-pow((vUv.x-0.5)*5.0, 2.0)) * smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y)); gl_FragColor = vec4(vec3(0.7, 0.85, 1.0)*a*1.4, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
  });
  const im = new THREE.InstancedMesh(qg, qm, qn), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < qn; i++) {
    const ang = r() * Math.PI * 2, rad = 8 + r() * 45, z0 = -30 - r() * 700, len = 60 + r() * 220;
    const pos3 = new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, z0);
    e.set(Math.PI / 2, 0, 0); q.setFromEuler(e); const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang + Math.PI / 2); q.premultiply(q2);
    m.compose(pos3, q, new THREE.Vector3(0.25 + r() * 0.5, len, 1)); im.setMatrixAt(i, m);
  }
  im.frustumCulled = false; scene.add(im);
  const core = glowSprite(0xdde8ff, 700, 0.0); core.material.uniforms.uC.value.multiplyScalar(0.35); core.position.set(0, 0, -2600); scene.add(core);
  return { scene, camera, bgScene: null, bgCam: null, bloom: phone ? null : { strength: 0.55, radius: 0.6, threshold: 1.2 }, exposure: 1.0, update(t) { uT.value = t; } };
}
