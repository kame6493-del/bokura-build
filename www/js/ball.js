// 縫い目の見える球 + うすい残像
import * as THREE from 'three';
import { PHYS } from './physics.js';
import { mulberry32 } from './util.js';

function seamPoint(t, out) {
  // テニスボール型の縫い目 (a + b = 1)
  const a = 0.62, b = 0.38;
  const x = a * Math.cos(t) + b * Math.cos(3 * t);
  const y = a * Math.sin(t) - b * Math.sin(3 * t);
  const z = 2 * Math.sqrt(a * b) * Math.sin(2 * t);
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}

function makeBallTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#f3f0e8'; x.fillRect(0, 0, W, H);
  const rnd = mulberry32(42);
  for (let i = 0; i < 6000; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(200,190,175,0.18)' : 'rgba(255,255,255,0.25)';
    x.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  // 3D の点 → 正距円筒 (three の SphereGeometry の UV に合わせる)
  const toUV = (p) => {
    const lon = Math.atan2(p[2], -p[0]); // three: x = -cos(u*2π) sin, z = sin(u*2π) sin
    let u = lon / (2 * Math.PI); if (u < 0) u += 1;
    const v = Math.acos(Math.max(-1, Math.min(1, p[1]))) / Math.PI;
    return [u * W, v * H];
  };
  const N = 1400;
  const p = [0, 0, 0], q = [0, 0, 0];
  // 縫い目の溝
  x.strokeStyle = 'rgba(150,120,110,0.55)'; x.lineWidth = 3;
  for (let i = 0; i < N; i++) {
    seamPoint(i / N * Math.PI * 2, p); seamPoint((i + 1) / N * Math.PI * 2, q);
    const A = toUV(p), B = toUV(q);
    if (Math.abs(A[0] - B[0]) > W / 2) continue;
    x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke();
  }
  // 赤い糸 (縫い目に直角の短い斜線、108 針)
  x.strokeStyle = '#c8202a'; x.lineWidth = 3.2; x.lineCap = 'round';
  const M = 108;
  for (let i = 0; i < M; i++) {
    const t = i / M * Math.PI * 2;
    seamPoint(t, p); seamPoint(t + 0.002, q);
    const tan = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const tl = Math.hypot(...tan); tan.forEach((v, k) => (tan[k] = v / tl));
    // 法線 = p、横向き = p × tan
    const side = [p[1] * tan[2] - p[2] * tan[1], p[2] * tan[0] - p[0] * tan[2], p[0] * tan[1] - p[1] * tan[0]];
    for (const s of [-1, 1]) {
      const a = [p[0] + side[0] * 0.09 * s + tan[0] * 0.03, p[1] + side[1] * 0.09 * s + tan[1] * 0.03, p[2] + side[2] * 0.09 * s + tan[2] * 0.03];
      const b = [p[0] + side[0] * 0.025 * s - tan[0] * 0.01, p[1] + side[1] * 0.025 * s - tan[1] * 0.01, p[2] + side[2] * 0.025 * s - tan[2] * 0.01];
      const A = toUV(a.map((v) => v / Math.hypot(...a))), B = toUV(b.map((v) => v / Math.hypot(...b)));
      if (Math.abs(A[0] - B[0]) > W / 2) continue;
      x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class BallView {
  constructor(scene) {
    this.tex = makeBallTexture();
    this.visScale = 1.0;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(PHYS.r, 32, 16),
      new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.55, emissive: 0x222222 }));
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    this.mesh.visible = false;
    // 残像 (直近の位置をつなぐ帯)
    this.N = 40;
    this.hist = [];
    const g = new THREE.BufferGeometry();
    this.trailPos = new Float32Array(this.N * 2 * 3);
    this.trailAlpha = new Float32Array(this.N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.trailAlpha, 1));
    const idx = [];
    for (let i = 0; i < this.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.trailMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(0xdfe9ff) }, strength: { value: 0.35 } },
      vertexShader: 'attribute float alpha; varying float va; void main(){ va = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float strength; varying float va; void main(){ gl_FragColor = vec4(color * va * strength * 0.8, va * strength); }',
    });
    this.trail = new THREE.Mesh(g, this.trailMat);
    this.trail.frustumCulled = false;
    scene.add(this.trail);
    this.trail.visible = false;
    this.spin = new THREE.Vector3();
  }
  show(v) { this.mesh.visible = v; if (!v) { this.trail.visible = false; this.hist.length = 0; } }
  setSpin(w) { this.spin.set(w[0], w[1], w[2]); }
  update(pos, dt, cam, width = 0.03, strength = 0.35) {
    if (!this.mesh.visible) { this.trail.visible = false; return; }
    this.mesh.position.copy(pos);
    // 回転は本当の回転軸のまま (スロー時に縫い目が回って見える)
    const om = this.spin.length();
    if (om > 0 && dt > 0) {
      const ax = this.spin.clone().divideScalar(om);
      this.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, om * dt));
    }
    // 遠くても見えるように、見かけの大きさに下限を付ける
    const dist = pos.distanceTo(cam.position);
    const s = Math.max(this.visScale, dist * 0.0045 / PHYS.r * (cam.fov / 40));
    this.mesh.scale.setScalar(s);
    // 残像
    this.hist.unshift(pos.clone());
    if (this.hist.length > this.N) this.hist.length = this.N;
    if (this.hist.length < 3) { this.trail.visible = false; return; }
    this.trail.visible = true;
    this.trailMat.uniforms.strength.value = strength;
    const camPos = cam.position;
    for (let i = 0; i < this.N; i++) {
      const p = this.hist[Math.min(i, this.hist.length - 1)];
      const q = this.hist[Math.min(i + 1, this.hist.length - 1)] || p;
      const dir = p.clone().sub(q);
      if (dir.lengthSq() < 1e-10) dir.set(0, 0, 1);
      const view = p.clone().sub(camPos);
      const side = dir.cross(view).normalize().multiplyScalar(width * Math.sqrt(s) * (1 - i / this.N));
      this.trailPos.set([p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z], i * 6);
      const a = i < this.hist.length ? Math.pow(1 - i / this.N, 1.6) : 0;
      this.trailAlpha[i * 2] = a; this.trailAlpha[i * 2 + 1] = a;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.alpha.needsUpdate = true;
  }
  clearTrail() { this.hist.length = 0; this.trail.visible = false; }
}
