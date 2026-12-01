// 12/1 ガチャの 3D の演出(持ち主 9:30「ガチャの演出ですが3dとかもっと使って派手な演出にして毎回引きたくなるような感じの仕組み作ってください」)。
// 流れ(1 回 約 3.5 秒・10 回 約 5.5 秒。押すと捕る所まで進む・「飛ばす」ですぐ一覧):
//   1. 夜の球場で照明が一斉に落ちる(カチャン)
//   2. 打席から打球が夜空へ高く上がる(3D のボール・光の尾)。10 回は先に花火の打ち上げが 9 発(色は飾りだけ = 結果の色ではない)
//      上がる途中で光の色が「低い色 → 本当の色」へ上がる(昇格)。色は出た物の一番高いレア度と必ず同じ。本当の色より上は出さない
//   3. 一人称のグラブ(ゲームと同じ fp_glove)で捕る
//   4. 捕った所からレア度の色の光の柱・花火・紙吹雪(3D の粒)。照明がレア度の色で点き直す。カメラが引いて球場が見える
//   5. SSR・球場は金(球場は虹)の柱と、スタンドの観客の総立ち・フラッシュ
//   6. 球場が当たった時は、その球場の絵の札が 3D でぐるっと回って現れる(stadium)
// 中身と確率は gear.js の pull で先に決まっている。ここは見せ方だけ(結果は変えない)。
// 軽さ: ゲームの描画は演出の間だけ止める(__app.pause / resume)。ここは別の小さな canvas(影なし・照明は半球の光 1 つ + 球の点光 1 つ・
//   スマホは解像度 1.25 倍まで・粒 1,400・紙吹雪 140・観客 1,000)。こまが重ければ解像度と粒を半分に。
//   WebGL が作れない・?no3d=1・「動きを減らす」の設定の端末は今までの 2D の演出(gear.js)に戻る。
import * as THREE from 'three';

const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
const TOUCH = (() => { try { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; } catch (e) { return false; } })();
const LOW = TOUCH || Q.has('g3low');
const CFG = LOW ? { pr: 1.25, aa: false, fw: 1400, cf: 140, crowd: 1000, stars: 500, flash: 160 } : { pr: 1.75, aa: true, fw: 3200, cf: 320, crowd: 2200, stars: 1100, flash: 320 };
const ORD = ['N', 'R', 'SR', 'SSR', 'ST'];
const HEX = { N: 0xeef4ff, R: 0x3f8cff, SR: 0xb45cff, SSR: 0xffc21a, ST: 0xffffff };
const PAL = {
  N: [0xffffff, 0xdfe8ff, 0xbfd0ff], R: [0x3f8cff, 0x8fc4ff, 0xffffff, 0x2fd0ff], SR: [0xb45cff, 0xe7c8ff, 0xff7ad9, 0xffffff],
  SSR: [0xffd23a, 0xfff3b0, 0xffae00, 0xffffff, 0xff8a1a], ST: [0xff4d6d, 0xffb21a, 0x3ddc84, 0x3fa9ff, 0xb45cff, 0xffffff],
  deco: [0xffffff, 0xd8e6ff, 0xfff0d0, 0xcfefff],   // 10 回の先の打ち上げ(飾り。レア度の色は使わない)
};
const C0 = new THREE.Vector3(0, 0, -20);          // 球場の真ん中(本塁は原点、中堅は −z)
const CAM0 = new THREE.Vector3(0, 1.65, -80);     // 中堅の守り位置(自分の目)
const CAMB = new THREE.Vector3(0, 9, -103);       // 捕った後に引く所
const LOOKB = new THREE.Vector3(0, 27, -30);
const PIL_Z = -73;                                  // 光の柱(捕った所の少し前)
const HOME = new THREE.Vector3(0, 1.0, 0);
const GLOVE_T = new THREE.Vector3(-0.09, -0.13, -0.78);   // 捕る時のポケットの所(カメラから見た所)
const POCKET = new THREE.Vector3(-0.008, 0.165, 0.005);    // グラブの模型のポケット(main.js の FPG.pocket と同じ)
const POSE = new THREE.Euler(-0.5, 0.3, -0.7);            // main.js の FPG.rx・ry・rz と同じ向き
const GS_ = TOUCH ? 0.62 : 0.72;                          // グラブの大きさ(縦の画面は小さめ)
const DIRF = new THREE.Vector3(0, 0.78, 1).normalize();   // 捕る時に見上げる向き

let R = null, failed = false, disposing = false, S = null, cur = null, ST = null, raf = 0, last = 0, pausedMain = false, perfQ = 1, frames = [];
const own = [];   // ここで作った物(閉じる時に捨てる)
const mk = (x) => { own.push(x); return x; };
const rnd = Math.random, lerp = (a, b, u) => a + (b - a) * u, clamp01 = (x) => Math.max(0, Math.min(1, x));
const sm = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const smr = (a, b, x) => sm((x - a) / (b - a));

export function can() {
  if (failed || Q.has('no3d') || Q.get('g3') === '0') return false;
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false; } catch (e) { /* */ }
  return !!(window.WebGLRenderingContext);
}
function ensure() {
  if (R) return true;
  if (failed) return false;
  try {
    const cv = document.createElement('canvas'); cv.className = 'g3cv';
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: CFG.aa, alpha: false, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, CFG.pr));
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.setClearColor(0x02040c, 1);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (disposing) return; failed = true; try { stop(); } catch (er) { /* */ } }, false);   // 閉じる時に自分で手放した分は数えない
    build();
    return true;
  } catch (e) { console.warn('gacha3d', e); failed = true; R = null; return false; }
}
function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = mk(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t; }
const glowTex = () => tex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.75)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
const ringTex = () => tex(128, (g, s) => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.shadowColor = '#fff'; g.shadowBlur = 12; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 14, 0, Math.PI * 2); g.stroke(); });

// ------------------------------------------------------------------ 場面を作る(1 回だけ)
function build() {
  const scene = mk(new THREE.Scene());
  const cam = new THREE.PerspectiveCamera(60, 1, 0.03, 1500); scene.add(cam);
  const G = glowTex(), RG = ringTex();
  // 空(縦のグラデーション + 照明の明かりの映り)
  const skyM = mk(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(0x01030b) }, uHor: { value: new THREE.Color(0x0a1638) }, uLit: { value: 1 }, uTint: { value: new THREE.Color(0xbcd2ff) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uTop, uHor, uTint; uniform float uLit; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(uHor, uTop, pow(h, 0.45)); c += uTint * uLit * pow(1.0 - h, 7.0) * 0.55; gl_FragColor = vec4(c, 1.0); }',
  }));
  const sky = new THREE.Mesh(mk(new THREE.SphereGeometry(700, 24, 12)), skyM); sky.position.copy(C0); sky.renderOrder = -2; scene.add(sky);
  // 星
  { const n = CFG.stars, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = 0.12 + rnd() * 0.88, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y); p[i * 3] = C0.x + Math.cos(a) * r * 650; p[i * 3 + 1] = y * 650; p[i * 3 + 2] = C0.z + Math.sin(a) * r * 650; }
    const g = mk(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const st = new THREE.Points(g, mk(new THREE.PointsMaterial({ color: 0xffffff, size: LOW ? 1.6 : 1.8, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }))); st.renderOrder = -1; scene.add(st); }
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x1c2a1c, 2.2); scene.add(hemi);
  // 芝(刈った縞)・内野の土・塁
  const turf = tex(256, (g, s) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2f7a34' : '#28692d'; g.fillRect(0, i * s / 16, s, s / 16); } });
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping; turf.repeat.set(6, 6);
  const field = new THREE.Mesh(mk(new THREE.CircleGeometry(106, 64)), mk(new THREE.MeshLambertMaterial({ map: turf }))); field.rotation.x = -Math.PI / 2; field.position.copy(C0); scene.add(field);
  const dirt = mk(new THREE.MeshLambertMaterial({ color: 0x8a5a36 }));
  const inf = new THREE.Mesh(mk(new THREE.CircleGeometry(29, 40)), dirt); inf.rotation.x = -Math.PI / 2; inf.position.set(0, 0.03, -18.4); scene.add(inf);
  const ing = new THREE.Mesh(mk(new THREE.PlaneGeometry(25, 25)), mk(new THREE.MeshLambertMaterial({ color: 0x2c7431 }))); ing.rotation.set(-Math.PI / 2, 0, Math.PI / 4); ing.position.set(0, 0.05, -19.4); scene.add(ing);
  const hp = new THREE.Mesh(mk(new THREE.CircleGeometry(4.5, 24)), dirt); hp.rotation.x = -Math.PI / 2; hp.position.set(0, 0.06, 0); scene.add(hp);
  const baseG = mk(new THREE.BoxGeometry(0.5, 0.1, 0.5)), baseM = mk(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  for (const [x, z] of [[19.4, -19.4], [0, -38.8], [-19.4, -19.4], [0, 0]]) { const b = new THREE.Mesh(baseG, baseM); b.position.set(x, 0.1, z); b.rotation.y = Math.PI / 4; scene.add(b); }
  // 外野の柵・スタンド(席の段の縞)・屋根の縁
  const fence = new THREE.Mesh(mk(new THREE.CylinderGeometry(106, 106, 3.2, 72, 1, true)), mk(new THREE.MeshLambertMaterial({ color: 0x0f3d26, side: THREE.BackSide }))); fence.position.set(C0.x, 1.6, C0.z); scene.add(fence);
  const rows = tex(64, (g, s) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2b3852' : '#1d2740'; g.fillRect(0, i * s / 16, s, s / 16); } });
  rows.wrapS = rows.wrapT = THREE.RepeatWrapping; rows.repeat.set(40, 2);
  const stand = new THREE.Mesh(mk(new THREE.CylinderGeometry(152, 109, 32, 72, 1, true)), mk(new THREE.MeshLambertMaterial({ map: rows, side: THREE.BackSide }))); stand.position.set(C0.x, 3.2 + 16, C0.z); scene.add(stand);
  const roof = new THREE.Mesh(mk(new THREE.CylinderGeometry(156, 154, 5, 72, 1, true)), mk(new THREE.MeshLambertMaterial({ color: 0x141a2a, side: THREE.DoubleSide }))); roof.position.set(C0.x, 37, C0.z); scene.add(roof);
  // 観客(箱を並べる。立つ時は高さを伸ばして跳ねる)
  const crowdM = mk(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const crowd = new THREE.InstancedMesh(mk(new THREE.BoxGeometry(1, 1, 1)), crowdM, CFG.crowd);
  const CW = { a: new Float32Array(CFG.crowd), r: new Float32Array(CFG.crowd), y: new Float32Array(CFG.crowd), h: new Float32Array(CFG.crowd), up: new Float32Array(CFG.crowd), ph: new Float32Array(CFG.crowd), want: new Float32Array(CFG.crowd) };
  { const col = new THREE.Color(), cols = [0xf2f2f2, 0x1f4fd0, 0xd0283a, 0xf0c020, 0x2a2a2a, 0x3aa65a, 0xff8a3a, 0xbfc8d8];
    for (let i = 0; i < CFG.crowd; i++) { const t = rnd(); CW.a[i] = rnd() * Math.PI * 2; CW.r[i] = 110 + 40 * t; CW.y[i] = 3.6 + 30.5 * t; CW.ph[i] = rnd() * 6.28; crowd.setColorAt(i, col.setHex(cols[(rnd() * cols.length) | 0])); }
    crowd.instanceColor.needsUpdate = true; }
  scene.add(crowd);
  // スタンドのフラッシュ(SSR・球場の総立ちの時に光る)
  const flN = CFG.flash, flP = new Float32Array(flN * 3), flC = new Float32Array(flN * 3), flT = new Float32Array(flN);
  for (let i = 0; i < flN; i++) { const t = rnd(), a = rnd() * Math.PI * 2, r = 110 + 40 * t; flP[i * 3] = C0.x + Math.cos(a) * r; flP[i * 3 + 1] = 5 + 30 * t; flP[i * 3 + 2] = C0.z + Math.sin(a) * r; }
  const flG = mk(new THREE.BufferGeometry()); flG.setAttribute('position', new THREE.BufferAttribute(flP, 3)); flG.setAttribute('color', new THREE.BufferAttribute(flC, 3));
  const flash = new THREE.Points(flG, mk(new THREE.PointsMaterial({ size: LOW ? 9 : 11, sizeAttenuation: false, map: G, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); scene.add(flash);
  // 照明の塔(頭の板と光の玉。材質は全部で 1 つずつ = 一斉に点く・落ちる)
  const headM = mk(new THREE.MeshBasicMaterial({ color: 0xffffff })), poleM = mk(new THREE.MeshLambertMaterial({ color: 0x1a2030 }));
  const glowM = mk(new THREE.SpriteMaterial({ map: G, color: 0xfff6e0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const poleG = mk(new THREE.CylinderGeometry(0.9, 1.4, 64, 8)), headG = mk(new THREE.BoxGeometry(17, 9, 1.2));
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2, x = C0.x + Math.cos(a) * 160, z = C0.z + Math.sin(a) * 160;
    const p = new THREE.Mesh(poleG, poleM); p.position.set(x, 32, z); scene.add(p);
    const h = new THREE.Mesh(headG, headM); h.position.set(x, 66, z); h.lookAt(C0.x, 20, C0.z); scene.add(h);
    const s = new THREE.Sprite(glowM); s.position.set(x, 66, z).lerp(new THREE.Vector3(C0.x, 66, C0.z), 0.02); s.scale.set(70, 70, 1); scene.add(s);
  }
  // 打球(本物の大きさの球 + 画面で見える光 + 光の尾 + 色の点光)
  const ball = new THREE.Mesh(mk(new THREE.SphereGeometry(0.0366, 18, 12)), mk(new THREE.MeshBasicMaterial({ color: 0xffffff }))); scene.add(ball);
  const bglowM = mk(new THREE.SpriteMaterial({ map: G, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false }));
  const bglow = new THREE.Sprite(bglowM); bglow.scale.set(0.09, 0.09, 1); scene.add(bglow);
  const ringM = mk(new THREE.SpriteMaterial({ map: RG, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, opacity: 0 }));
  const ring = new THREE.Sprite(ringM); scene.add(ring);
  const TRN = 44, trP = new Float32Array(TRN * 3), trC = new Float32Array(TRN * 3);
  const trG = mk(new THREE.BufferGeometry()); trG.setAttribute('position', new THREE.BufferAttribute(trP, 3)); trG.setAttribute('color', new THREE.BufferAttribute(trC, 3));
  const trail = new THREE.Points(trG, mk(new THREE.PointsMaterial({ size: LOW ? 16 : 18, sizeAttenuation: false, map: G, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); trail.frustumCulled = false; scene.add(trail);
  const plight = new THREE.PointLight(0xffffff, 0, 6, 2); scene.add(plight);
  // 花火の粒(使い回しの池)
  const n = CFG.fw, fP = new Float32Array(n * 3), fC = new Float32Array(n * 3);
  const fwG = mk(new THREE.BufferGeometry()); fwG.setAttribute('position', new THREE.BufferAttribute(fP, 3)); fwG.setAttribute('color', new THREE.BufferAttribute(fC, 3));
  const fw = new THREE.Points(fwG, mk(new THREE.PointsMaterial({ size: LOW ? 7 : 8, sizeAttenuation: false, map: G, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); fw.frustumCulled = false; scene.add(fw);
  const FW = { n, P: fP, C: fC, V: new Float32Array(n * 3), B: new Float32Array(n * 3), L: new Float32Array(n), M: new Float32Array(n), D: new Float32Array(n), head: 0, live: 0 };
  // 打ち上げの玉(10 回の飾り・花火の上がる途中)
  const shells = []; const shM = mk(new THREE.SpriteMaterial({ map: G, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false }));
  for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(shM); s.scale.set(0.03, 0.03, 1); s.visible = false; scene.add(s); shells.push({ s, on: false }); }
  // 紙吹雪
  const cfM = mk(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  const conf = new THREE.InstancedMesh(mk(new THREE.PlaneGeometry(0.42, 0.66)), cfM, CFG.cf); conf.frustumCulled = false;
  { const c = new THREE.Color(); for (let i = 0; i < CFG.cf; i++) conf.setColorAt(i, c.setHex(0xffffff)); conf.instanceColor.needsUpdate = true; }
  const CF = { on: new Uint8Array(CFG.cf), p: new Float32Array(CFG.cf * 3), v: new Float32Array(CFG.cf * 3), r: new Float32Array(CFG.cf * 3), w: new Float32Array(CFG.cf * 3) };
  scene.add(conf);
  // 光の柱(縁が明るい筒・上へ薄く・球場は虹)
  const pilM = mk(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(0xffffff) }, uA: { value: 0 }, uT: { value: 0 }, uRb: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA, uT, uRb; varying vec2 vUv; varying vec3 vN; varying vec3 vV;' +
      'vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }' +
      'void main(){ float f = abs(dot(normalize(vN), vV)); float core = pow(f, 2.0); float y = vUv.y; float fade = pow(1.0 - y, 1.3) * smoothstep(0.0, 0.02, y);' +
      ' float fl = 0.85 + 0.15 * sin(uT * 23.0 + y * 40.0); vec3 c = mix(uC, hue(fract(y * 1.6 - uT * 0.6)), uRb);' +
      ' float a = (0.25 + 0.95 * core) * fade * uA * fl; gl_FragColor = vec4(c * a + vec3(1.0) * a * core * 0.55, 1.0); }',
  }));
  const pillar = new THREE.Mesh(mk(new THREE.CylinderGeometry(1, 1.25, 1, 40, 1, true)), pilM); pillar.visible = false; scene.add(pillar);
  const gringM = mk(new THREE.MeshBasicMaterial({ map: RG, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  const gring = new THREE.Mesh(mk(new THREE.PlaneGeometry(1, 1)), gringM); gring.rotation.x = -Math.PI / 2; scene.add(gring);
  // グラブ(カメラの子。ゲームで読み込み済みの fp_glove を写して使う。無ければ読み込む)
  const gloveRoot = new THREE.Group(); gloveRoot.visible = false; cam.add(gloveRoot);
  const gloveLight = new THREE.PointLight(0xffe8cc, 0, 2.2, 2); gloveLight.position.set(0.25, 0.35, -0.25); cam.add(gloveLight);   // グラブだけを照らす(照明を落とした後も見えるように)
  S = { scene, cam, hemi, skyM, headM, glowM, crowd, CW, flash, flT, flC, ball, bglow, bglowM, ring, ringM, trail, trP, trC, TRN, plight, fw, FW, shells, conf, CF, pillar, pilM, gring, gringM, gloveRoot, gloveLight, glove: null };
  loadGlove();
}
function loadGlove() {
  const A = window.__app;
  const prep = (g) => { g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = false; } }); S.glove = g; S.gloveRoot.add(g); };
  try { if (A && A.fpGlove) { const g = A.fpGlove.clone(true); g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1); prep(g); return; } } catch (e) { /* 下へ */ }
  import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
    new GLTFLoader().load('models/fp_glove.glb', (gl) => {
      const inner = gl.scene; inner.position.set(0, 0.154, 0);
      inner.traverse((o) => { if (o.isMesh) { const m = o.material; m.metalness = 0; m.roughness = 0.6; m.color.setRGB(0.84, 0.8, 0.78); } own.push(o.geometry, o.material); });
      const g = new THREE.Group(); g.add(inner); prep(g);
    }, undefined, () => fallbackMitt());
  }).catch(() => fallbackMitt());
}
function fallbackMitt() {
  import('./fpmitt.js').then(({ buildMitt }) => { const m = buildMitt('c'); m.material.color.setHex(0x8a5528); own.push(m.material); const g = new THREE.Group(); g.add(m); S.glove = g; S.gloveRoot.add(g); }).catch(() => { /* グラブ無しでも進む */ });
}

// ------------------------------------------------------------------ 粒
function fwBurst(x, y, z, count, pal, speed, life) {
  const F = S.FW, c = new THREE.Color();
  count = Math.round(count * perfQ);
  for (let k = 0; k < count; k++) {
    const i = F.head; F.head = (F.head + 1) % F.n;
    let ux = rnd() * 2 - 1, uy = rnd() * 2 - 1, uz = rnd() * 2 - 1; const l = Math.hypot(ux, uy, uz) || 1; const sp = speed * (0.75 + rnd() * 0.3) / l;
    F.P[i * 3] = x; F.P[i * 3 + 1] = y; F.P[i * 3 + 2] = z;
    F.V[i * 3] = ux * sp; F.V[i * 3 + 1] = uy * sp + 2; F.V[i * 3 + 2] = uz * sp;
    c.setHex(pal[(rnd() * pal.length) | 0]); F.B[i * 3] = c.r; F.B[i * 3 + 1] = c.g; F.B[i * 3 + 2] = c.b;
    F.M[i] = F.L[i] = life * (0.7 + rnd() * 0.5); F.D[i] = rnd() < 0.25 ? 1 : 0;   // 4 つに 1 つはちらちら
  }
}
function fwStep(dt, t) {
  const F = S.FW; let live = 0;
  for (let i = 0; i < F.n; i++) {
    if (F.L[i] <= 0) { if (F.C[i * 3] || F.C[i * 3 + 1] || F.C[i * 3 + 2]) { F.C[i * 3] = F.C[i * 3 + 1] = F.C[i * 3 + 2] = 0; } continue; }
    live++;
    F.L[i] -= dt; const d = Math.exp(-1.6 * dt);
    F.V[i * 3] *= d; F.V[i * 3 + 1] = F.V[i * 3 + 1] * d - 6.5 * dt; F.V[i * 3 + 2] *= d;
    F.P[i * 3] += F.V[i * 3] * dt; F.P[i * 3 + 1] += F.V[i * 3 + 1] * dt; F.P[i * 3 + 2] += F.V[i * 3 + 2] * dt;
    let a = Math.pow(clamp01(F.L[i] / F.M[i]), 1.4) * 1.6; if (F.D[i] && F.L[i] < F.M[i] * 0.6) a *= (Math.sin(t * 40 + i) > 0 ? 1.2 : 0.15);
    F.C[i * 3] = F.B[i * 3] * a; F.C[i * 3 + 1] = F.B[i * 3 + 1] * a; F.C[i * 3 + 2] = F.B[i * 3 + 2] * a;
  }
  F.live = live;
  S.fw.geometry.attributes.position.needsUpdate = true; S.fw.geometry.attributes.color.needsUpdate = true;
}
function shell(x, z, vy, at, burstAfter, pal, n, sp) { cur.shells.push({ x, z, y: 1, vx: (rnd() - 0.5) * 3, vy, t0: at, tb: at + burstAfter, pal, n, sp, done: false, sp0: null }); }
function shellStep(t, dt) {
  let k = 0;
  for (const sh of cur.shells) {
    if (sh.done || t < sh.t0) continue;
    if (!sh.spr) { const f = S.shells.find((x) => !x.on); if (f) { f.on = true; sh.spr = f; f.s.visible = true; } }
    sh.x += sh.vx * dt; sh.vy -= 9.8 * dt; sh.y += sh.vy * dt;
    if (sh.spr) sh.spr.s.position.set(sh.x, sh.y, sh.z);
    if (t >= sh.tb) { sh.done = true; fwBurst(sh.x, sh.y, sh.z, sh.n, sh.pal, sh.sp, 1.5); if (sh.spr) { sh.spr.on = false; sh.spr.s.visible = false; } if (sh.snd && window.__gachaSfx) { /* 打ち上げの音は鳴らさない(重なりすぎる) */ } }
    k++;
  }
  return k;
}
function confSpawn(n, pal, center) {
  const F = S.CF, col = new THREE.Color(); let k = 0;
  for (let i = 0; i < CFG.cf && k < n; i++) {
    if (F.on[i]) continue; F.on[i] = 1; k++;
    F.p[i * 3] = center.x + (rnd() - 0.5) * 26; F.p[i * 3 + 1] = center.y + 4 + rnd() * 16; F.p[i * 3 + 2] = center.z + (rnd() - 0.5) * 16;
    F.v[i * 3] = (rnd() - 0.5) * 1.5; F.v[i * 3 + 1] = -(2 + rnd() * 2.2); F.v[i * 3 + 2] = (rnd() - 0.5) * 1.5;
    F.r[i * 3] = rnd() * 6; F.r[i * 3 + 1] = rnd() * 6; F.r[i * 3 + 2] = rnd() * 6;
    F.w[i * 3] = (rnd() - 0.5) * 12; F.w[i * 3 + 1] = (rnd() - 0.5) * 12; F.w[i * 3 + 2] = (rnd() - 0.5) * 8;
    S.conf.setColorAt(i, col.setHex(pal[(rnd() * pal.length) | 0]));
  }
  S.conf.instanceColor.needsUpdate = true;
}
const _o = new THREE.Object3D();
function confStep(dt, t) {
  const F = S.CF;
  for (let i = 0; i < CFG.cf; i++) {
    if (!F.on[i]) { _o.position.set(0, -999, 0); _o.scale.set(0.0001, 0.0001, 0.0001); _o.updateMatrix(); S.conf.setMatrixAt(i, _o.matrix); continue; }
    F.p[i * 3] += (F.v[i * 3] + Math.sin(t * 2 + i) * 0.8) * dt; F.p[i * 3 + 1] += F.v[i * 3 + 1] * dt; F.p[i * 3 + 2] += F.v[i * 3 + 2] * dt;
    F.r[i * 3] += F.w[i * 3] * dt; F.r[i * 3 + 1] += F.w[i * 3 + 1] * dt; F.r[i * 3 + 2] += F.w[i * 3 + 2] * dt;
    if (F.p[i * 3 + 1] < -1) F.on[i] = 0;
    _o.position.set(F.p[i * 3], F.p[i * 3 + 1], F.p[i * 3 + 2]); _o.rotation.set(F.r[i * 3], F.r[i * 3 + 1], F.r[i * 3 + 2]); _o.scale.set(1, 1, 1); _o.updateMatrix(); S.conf.setMatrixAt(i, _o.matrix);
  }
  S.conf.instanceMatrix.needsUpdate = true;
}
function crowdStep(t, force) {
  const W = S.CW; let moving = force;
  for (let i = 0; i < W.a.length; i++) {
    const want = W.want[i], d = want - W.up[i];
    if (Math.abs(d) > 0.002) { W.up[i] += d * 0.12; moving = true; }
    if (W.up[i] > 0.01) moving = true;
  }
  if (!moving) return;
  for (let i = 0; i < W.a.length; i++) {
    const u = Math.max(0, W.up[i]), h = 1.25 + 1.1 * u, jump = u > 0.5 ? Math.max(0, Math.sin(t * 9 + W.ph[i])) * 0.9 * u : 0;
    _o.position.set(C0.x + Math.cos(W.a[i]) * W.r[i], W.y[i] + h / 2 + jump, C0.z + Math.sin(W.a[i]) * W.r[i]);
    _o.rotation.set(0, -W.a[i], 0); _o.scale.set(1.1, h, 0.8); _o.updateMatrix(); S.crowd.setMatrixAt(i, _o.matrix);
  }
  S.crowd.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ 進め方
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const lookQ = (from, to, out) => out.setFromRotationMatrix(_m.lookAt(from, to, UP));
function setTier(t) {
  const c = new THREE.Color(HEX[t]);
  S.bglowM.color.copy(c); S.ringM.color.copy(c); S.plight.color.copy(c);
  cur.tier = t;
}
// 遊ぶ。o: { box, steps:[色の段], top, many, onTier(t, k, silent), onBurst(), sfx }。true = 3D で始めた
export function play(o) {
  if (!can() || !ensure()) return false;
  stopLoop(); if (ST) stadiumEnd();
  const many = !!o.many, steps = o.steps && o.steps.length ? o.steps : [o.top];
  const tOff = 0.4, tl = many ? 2.4 : 0.85, T = many ? 1.95 : 1.5, tc = tl + T;
  const H = many ? 36 : 32;
  // 捕る所(最後の向きでカメラから見た GLOVE_T)
  const qF = lookQ(CAM0, _v.copy(CAM0).add(DIRF), new THREE.Quaternion());
  const PE = GLOVE_T.clone().applyQuaternion(qF).add(CAM0);
  cur = { o, many, steps, top: o.top, t: 0, tOff, tl, T, tc, H, qF, PE, k: 0, promo: [], shells: [], fired: {}, look: new THREE.Vector3(0, 6, 0), burst: false, dealT: 0, tier: steps[0] };
  for (let k = 1; k < steps.length; k++) cur.promo.push({ t: tl + T * (0.22 + 0.5 * k / steps.length), tier: steps[k], k, done: false });
  // 10 回: 先に飾りの打ち上げ 9 発(外野の柵の内側から。色はレア度と関係ない白・淡い色)
  if (many) for (let i = 0; i < 9; i++) { const j = [4, 2, 6, 0, 8, 3, 5, 1, 7][i]; shell((j - 4) * 9 + (rnd() - 0.5) * 4, -15 + rnd() * 45, 34 + rnd() * 6, 0.6 + i * 0.17, 1.0 + rnd() * 0.2, PAL.deco, 55, 13); }
  // 場面を元に戻す
  const F = S.FW; F.L.fill(0); F.C.fill(0); S.CF.on.fill(0); for (const s of S.shells) { s.on = false; s.s.visible = false; }
  S.CW.want.fill(0); S.CW.up.fill(0); crowdStep(0, true); S.flC.fill(0); S.flash.geometry.attributes.color.needsUpdate = true;
  S.pillar.visible = false; S.pilM.uniforms.uA.value = 0; S.gringM.opacity = 0; S.ringM.opacity = 0;
  S.trC.fill(0); S.ball.visible = false; S.bglow.visible = false; S.plight.intensity = 0;
  S.gloveRoot.visible = false; S.cam.position.copy(CAM0); lookQ(CAM0, cur.look, S.cam.quaternion);
  setTier(steps[0]);
  const box = o.box; box.classList.add('g3'); box.prepend(R.domElement);
  o.box.dataset.g3 = '1';
  pauseMain();
  perfQ = 1; frames = []; last = performance.now(); raf = requestAnimationFrame(loop);
  return true;
}
export const active = () => !!cur && !cur.burst;
// 12/1 ガクつきの直し(持ち主「重くてガクつく」): ガチャの画面を開いた時に、3D の場面・描き方(シェーダー)・絵を先に作っておく。
//   前は「引く」を押した時に作っていて、4 倍遅い CPU で 0.8 秒ほど演出の始めが止まっていた。閉じる時は今までどおり dispose で全部捨てる。?nog3warm=1 で前の形
export function warm() {
  if (R || Q.has('nog3warm') || !can()) return;
  if (!ensure()) return;
  try { R.setSize(64, 64, false); R.compile(S.scene, S.cam); R.render(S.scene, S.cam); } catch (e) { /* 引く時に作る */ }
}
// 押した時: 捕る直前まで進める(昇格はまとめて本当の色へ。音は 1 つだけ)
export function ff() {
  if (!cur || cur.burst) return false;
  if (cur.t < cur.tc - 0.05) {
    const pend = cur.promo.filter((p) => !p.done); pend.forEach((p) => { p.done = true; });
    if (pend.length) { setTier(cur.top); try { cur.o.onTier(cur.top, pend[pend.length - 1].k, false); } catch (e) { /* */ } }
    if (!cur.fired.off) { cur.fired.off = 1; }
    if (!cur.fired.launch) { cur.fired.launch = 1; cur.fired.charge = 1; }
    for (const sh of cur.shells) if (!sh.done) { sh.done = true; if (sh.spr) { sh.spr.on = false; sh.spr.s.visible = false; } }
    cur.t = cur.tc - 0.05; cur.look.copy(cur.PE);
  }
  return true;
}
function stepMain(dt) {
  const c = cur; const t = (c.t += dt); const sfx = window.__gachaSfx && window.__gachaSfx.fx;
  // 1. 照明が落ちる → 捕ったら レア度の色で点き直す
  if (t >= c.tOff && !c.fired.off) { c.fired.off = 1; if (sfx) sfx.lights(); }
  if (t >= c.tl - 0.45 && !c.fired.charge) { c.fired.charge = 1; if (sfx) sfx.charge(c.many); }
  const off = smr(c.tOff, c.tOff + 0.1, t), on2 = c.burst ? smr(c.tc, c.tc + 0.35, t) : 0;
  const lit = Math.max(1 - off, on2);
  const tc = new THREE.Color(HEX[c.top]);
  const lc = new THREE.Color(0xfff6e0).lerp(tc, on2 * (c.top === 'N' ? 0.2 : 0.75));
  S.headM.color.copy(lc).multiplyScalar(0.08 + 0.92 * lit); S.glowM.color.copy(lc); S.glowM.opacity = lit;
  S.hemi.intensity = 0.25 + 2.0 * (1 - off) + 1.5 * on2; S.hemi.color.copy(new THREE.Color(0xcfe0ff).lerp(tc, on2 * 0.5));
  S.skyM.uniforms.uLit.value = lit; S.skyM.uniforms.uTint.value.copy(lc);
  // 2. 打球
  const bs = (t - c.tl) / c.T;
  if (t >= c.tl && !c.fired.launch) { c.fired.launch = 1; if (sfx) sfx.launch(); fwBurst(HOME.x, HOME.y + 0.5, HOME.z, 30, [0xffffff, 0xfff0c0], 6, 0.5); }
  if (bs >= 0 && bs <= 1.0001) {
    const s = clamp01(bs), p = _v.set(lerp(HOME.x, c.PE.x, s), lerp(HOME.y, c.PE.y, s) + 4 * c.H * s * (1 - s), lerp(HOME.z, c.PE.z, s));
    S.ball.visible = S.bglow.visible = true; S.ball.position.copy(p); S.bglow.position.copy(p); S.plight.position.copy(p);
    const dist = p.distanceTo(S.cam.position);
    S.bglow.scale.setScalar(dist < 3 ? 0.03 + 0.03 * dist : 0.075 + 0.03 * Math.sin(t * 30));
    S.plight.intensity = dist < 6 ? 2.5 : 0;
    // 尾(前の所を順にずらす。遠い所ほど暗く)
    const P = S.trP, C = S.trC, n = S.TRN, col = new THREE.Color(HEX[c.tier]);
    for (let i = n - 1; i > 0; i--) { P[i * 3] = P[(i - 1) * 3]; P[i * 3 + 1] = P[(i - 1) * 3 + 1]; P[i * 3 + 2] = P[(i - 1) * 3 + 2]; }
    P[0] = p.x; P[1] = p.y; P[2] = p.z;
    if (bs < 0.02) for (let i = 1; i < n; i++) { P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; }
    const near = dist < 4 ? dist / 4 : 1;
    for (let i = 0; i < n; i++) { const a = Math.pow(1 - i / n, 1.6) * 0.9 * near; C[i * 3] = col.r * a; C[i * 3 + 1] = col.g * a; C[i * 3 + 2] = col.b * a; }
    S.trail.geometry.attributes.position.needsUpdate = true; S.trail.geometry.attributes.color.needsUpdate = true;
    if (!c.burst) c.look.lerp(p, 1 - Math.exp(-5 * dt));
  }
  // 昇格(上がるたびに光の輪とキュイン)
  for (const pr of c.promo) if (!pr.done && t >= pr.t) {
    pr.done = true; setTier(pr.tier); c.ringT = t;
    try { c.o.onTier(pr.tier, pr.k, false); } catch (e) { /* */ }
    fwBurst(S.ball.position.x, S.ball.position.y, S.ball.position.z, 40, PAL[pr.tier], 9, 0.7);
  }
  if (c.ringT != null) { const u = (t - c.ringT) / 0.45; S.ring.position.copy(S.ball.position); S.ringM.opacity = u < 1 ? 1 - u : 0; S.ring.scale.setScalar(0.04 + 0.25 * u); }
  // 10 回の飾りの打ち上げ
  if (c.shells.length) shellStep(t, dt);
  // 3. カメラ: 打球を追う → 捕る前に見上げる向きへ → 捕ったら引いて球場を見る
  const w = smr(c.tc - 0.7, c.tc - 0.12, t);
  lookQ(CAM0, c.look, _q); _q.slerp(c.qF, w);
  const pb = c.burst ? smr(c.tc + 0.22, c.tc + 1.25, t) : 0;
  if (pb > 0) { S.cam.position.lerpVectors(CAM0, CAMB, pb); _v2.copy(c.PE).lerp(LOOKB, pb); lookQ(S.cam.position, _v2, _q2); _q.slerp(_q2, Math.min(1, pb * 1.4)); }
  else S.cam.position.copy(CAM0);
  if (c.burst) { const sh = Math.max(0, 1 - (t - c.tc) / 0.5) * (ORD.indexOf(c.top) >= 3 ? 0.012 : 0.004); _q.multiply(_q2.setFromEuler(new THREE.Euler((rnd() - 0.5) * sh, (rnd() - 0.5) * sh, 0))); }
  S.cam.quaternion.copy(_q);
  // グラブ: 捕る 0.55 秒前に左下から出る → 捕る → 引く時に下へ
  const gIn = smr(c.tc - 0.6, c.tc - 0.18, t), gOut = c.burst ? smr(c.tc + 0.2, c.tc + 0.5, t) : 0;
  if (S.glove && gIn > 0 && gOut < 1) {
    S.gloveRoot.visible = true;
    const q = _q2.setFromEuler(POSE); S.gloveRoot.quaternion.copy(q); S.gloveRoot.scale.setScalar(GS_);
    const tgt = _v.copy(GLOVE_T).add(_v2.set(-0.3 * (1 - gIn) - 0.1 * gOut, -0.38 * (1 - gIn) - 0.5 * gOut, 0.05 * (1 - gIn)));
    const hit = c.burst ? Math.max(0, 1 - (t - c.tc) / 0.15) * 0.025 : 0; tgt.z += hit;
    S.gloveRoot.position.copy(tgt).sub(_v2.copy(POCKET).multiplyScalar(GS_).applyQuaternion(q));
  } else S.gloveRoot.visible = false;
  S.gloveLight.intensity = S.gloveRoot.visible ? 1.6 * gIn * (1 - gOut) : 0;
  // 4. 捕った
  if (!c.burst && t >= c.tc) {
    c.burst = true; c.fired.launch = 1;
    if (sfx) sfx.catchBall();
    S.ball.visible = S.bglow.visible = false; S.trC.fill(0); S.trail.geometry.attributes.color.needsUpdate = true; S.plight.intensity = 0;
    burstFx(c);
    try { c.o.onBurst(); } catch (e) { console.warn(e); }
  }
  if (c.burst) {
    const u = t - c.tc, ti = ORD.indexOf(c.top);
    S.pilM.uniforms.uT.value = t;
    const near = clamp01((Math.hypot(S.cam.position.x - CAM0.x, S.cam.position.z - PIL_Z) - 6) / 18) * 0.7 + 0.3;
    S.pilM.uniforms.uA.value = Math.min(1, u / 0.12) * (ti >= 3 ? 1.25 : 0.65 + 0.15 * ti) * near * (u > 3.2 ? Math.max(0.35, 1 - (u - 3.2) / 2) : 1);
    const grow = 1 - Math.pow(1 - clamp01((u - 0.18) / 0.5), 3);   // 引き始めてから立ち上がる(目の前を柱でふさがない)
    S.pillar.scale.set(ti >= 3 ? 4.6 : 2.4 + 0.6 * ti, 220 * grow, ti >= 3 ? 4.6 : 2.4 + 0.6 * ti); S.pillar.position.set(CAM0.x, 110 * grow, PIL_Z);
    const gu = clamp01(u / 0.9); S.gring.scale.setScalar(2 + 60 * gu); S.gringM.opacity = (1 - gu) * 0.9;
    for (const fz of c.fwq) if (!fz.done && u >= fz.at) { fz.done = true; fwBurst(fz.x, fz.y, fz.z, fz.n, fz.pal, fz.sp, fz.life); }
    if (c.cfAt != null && u >= c.cfAt) { confSpawn(c.cfN, PAL[c.top], _v.copy(S.cam.position).add(new THREE.Vector3(0, 0, 22))); c.cfAt = null; }
    if (c.flashOn) { const fl = S.flC; for (let i = 0; i < CFG.flash; i++) { const on = rnd() < 0.035 ? 1 : 0; fl[i * 3] = fl[i * 3 + 1] = fl[i * 3 + 2] = on ? 1.4 : fl[i * 3] * 0.6; } S.flash.geometry.attributes.color.needsUpdate = true; }
  }
  fwStep(dt, t); confStep(dt, t); crowdStep(t, false);
  // 札が出たら(gear.js の deal)、少しの間だけ動かして止める(電池)
  if (c.o.box.classList.contains('deal')) { if (!c.dealT) c.dealT = t; if (t - c.dealT > 3.2) { freeze(); } }
}
function burstFx(c) {
  const ti = ORD.indexOf(c.top), pal = PAL[c.top];
  S.pillar.visible = true; S.pilM.uniforms.uC.value.setHex(HEX[c.top]); S.pilM.uniforms.uRb.value = c.top === 'ST' ? 1 : 0;
  S.gringM.color.setHex(HEX[c.top]); S.gring.position.set(CAM0.x, 0.2, PIL_Z);
  fwBurst(CAM0.x, 2.5, PIL_Z, [40, 60, 90, 130, 150][ti], pal, 10, 0.9);
  const nb = [2, 4, 7, 12, 16][ti], sz = [55, 70, 90, 110, 110][ti];
  c.fwq = [];
  for (let i = 0; i < nb; i++) c.fwq.push({ at: 0.18 + i * (ti >= 3 ? 0.13 : 0.18) + rnd() * 0.08, x: (rnd() - 0.5) * (TOUCH ? 70 : 130), y: 48 + rnd() * 40, z: 30 + rnd() * 80, n: sz, pal, sp: 14 + ti * 2, life: 1.6 + ti * 0.15, done: false });
  if (ti >= 3) for (let i = 0; i < 4; i++) c.fwq.push({ at: 1.2 + i * 0.22, x: (rnd() - 0.5) * 60, y: 70 + rnd() * 20, z: 50 + rnd() * 50, n: 140, pal: [0xffffff, HEX[c.top]], sp: 22, life: 2.0, done: false });
  c.cfN = ti >= 3 ? CFG.cf : ti === 2 ? Math.round(CFG.cf * 0.45) : 0; c.cfAt = c.cfN ? 0.45 : null;
  // 観客: SSR・球場は総立ち(波のように順に立つ)、SR は 3 割
  const W = S.CW;
  if (ti >= 2) for (let i = 0; i < W.a.length; i++) { const go = ti >= 3 || rnd() < 0.3; if (!go) continue; W.want[i] = 1; W.up[i] = -((W.a[i] / (Math.PI * 2)) * (ti >= 3 ? 0.9 : 0.4)); }
  c.flashOn = ti >= 3;
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!R) return;
  frames.push(dt); if (frames.length === 24) { const avg = frames.slice(4).reduce((a, b) => a + b, 0) / 20; if (avg > 0.034 && perfQ === 1) { perfQ = 0.5; R.setPixelRatio(1); } }
  try {
    if (ST) stepStadium(dt); else if (cur) stepMain(dt); else { stopLoop(); return; }
    draw();
  } catch (e) { console.warn('gacha3d', e); stop(); }
}
function draw() {
  const cv = R.domElement, w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
  const sz = R.getSize(_v2.set(0, 0)); if (sz.x !== w || sz.y !== h) R.setSize(w, h, false);
  const scene = ST ? ST.scene : S.scene, cam = ST ? ST.cam : S.cam;
  cam.aspect = w / Math.max(1, h); cam.fov = ST ? 50 : (w / h < 0.75 ? 66 : 58); cam.updateProjectionMatrix();
  R.render(scene, cam);
}
function freeze() { stopLoop(); }
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
function pauseMain() { const A = window.__app; if (!pausedMain && A && A.pause && A.resume) { try { A.pause(); pausedMain = true; } catch (e) { /* */ } } }
function resumeMain() { const A = window.__app; if (pausedMain && A && A.resume) { try { A.resume(); } catch (e) { /* */ } } pausedMain = false; }
// 飛ばす・OK・閉じる: 3D を外して ゲームの描画を戻す
export function stop() {
  stopLoop();
  if (ST) { try { ST.sc.classList.remove('g3'); } catch (e) { /* */ } ST = null; }
  if (cur) { try { cur.o.box.classList.remove('g3'); delete cur.o.box.dataset.g3; } catch (e) { /* */ } cur = null; }
  if (R && R.domElement.parentNode) R.domElement.parentNode.removeChild(R.domElement);
  resumeMain();
}
export const skip = stop;
// ガチャの画面を閉じた時: 全部捨てる(記憶を返す)
export function dispose() {
  stop();
  if (!R) return;
  for (const x of own) { try { x.dispose && x.dispose(); } catch (e) { /* */ } }
  own.length = 0;
  disposing = true;
  try { R.dispose(); R.forceContextLoss(); } catch (e) { /* */ }
  disposing = false;
  R = null; S = null;
}

// ------------------------------------------------------------------ 球場が当たった時: 球場の絵の札がぐるっと回って現れる
export function stadium(sc, id) {
  if (!can() || !ensure()) return false;
  stopLoop();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200); cam.position.set(0, 0, 7); scene.add(cam);
  const dis = [];
  const k = (x) => { dis.push(x); return x; };
  // 後ろの虹の光(回る)
  const rayM = k(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uT; varying vec2 vUv; vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }' +
      'void main(){ vec2 p = vUv - 0.5; float a = atan(p.y, p.x); float r = length(p); float ray = smoothstep(0.55, 1.0, sin(a * 14.0 + uT * 1.6)); float fall = smoothstep(0.62, 0.0, r);' +
      ' vec3 c = hue(fract(a / 6.2832 + uT * 0.08)); gl_FragColor = vec4(c * (ray * 0.55 + 0.25) * fall + vec3(1.0) * pow(fall, 6.0) * 0.6, 1.0); }' }));
  const rays = new THREE.Mesh(k(new THREE.PlaneGeometry(40, 40)), rayM); rays.position.z = -6; scene.add(rays);
  // 札(前に球場の絵、縁は虹の光)
  const loader = new THREE.TextureLoader();
  const front = k(new THREE.MeshBasicMaterial({ color: 0x223344 }));
  loader.load(`img/stadium_thumbs/${id}.jpg`, (t) => { t.colorSpace = THREE.SRGBColorSpace; k(t); front.map = t; front.color.setHex(0xffffff); front.needsUpdate = true; });
  const edge = k(new THREE.MeshBasicMaterial({ color: 0xfff3b0 })), back = k(new THREE.MeshBasicMaterial({ color: 0x1b2a6e }));
  const card = new THREE.Mesh(k(new THREE.BoxGeometry(3.2, 1.8, 0.07)), [edge, edge, edge, edge, front, back]); scene.add(card);
  const halo = new THREE.Sprite(k(new THREE.SpriteMaterial({ map: S.bglowM.map, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }))); halo.scale.set(9, 6, 1); halo.position.z = -0.4; scene.add(halo);
  // 花火・紙吹雪は 3D の球場の場面の物をここへ移して使う(終わったら戻す)
  scene.add(S.fw); scene.add(S.conf);
  S.FW.L.fill(0); S.FW.C.fill(0); S.CF.on.fill(0);
  ST = { sc, scene, cam, card, rays, rayM, halo, t: 0, dis, fwq: [] };
  for (let i = 0; i < 10; i++) ST.fwq.push({ at: 0.5 + i * 0.25, x: (rnd() - 0.5) * 6, y: (rnd() - 0.3) * 4, z: -2 - rnd() * 2 });
  sc.classList.add('g3'); sc.prepend(R.domElement);
  pauseMain();
  last = performance.now(); raf = requestAnimationFrame(loop);
  return true;
}
function stepStadium(dt) {
  const s = ST, t = (s.t += dt);
  s.rayM.uniforms.uT.value = t;
  const u = 1 - Math.pow(1 - clamp01(t / 1.5), 3);
  const vw = 2 * Math.tan(25 * Math.PI / 180) * 7 * (s.cam.aspect || 0.5);
  const fit = Math.min(1, vw * 0.86 / 3.2);
  s.card.scale.setScalar(fit * (0.15 + 0.85 * u) * (1 + 0.03 * Math.sin(t * 3)));
  s.card.rotation.set(Math.sin(t * 1.3) * 0.08 * u, (1 - u) * Math.PI * 6 + Math.sin(t * 1.1) * 0.12 * u, (1 - u) * 0.5);
  s.card.position.set(0, 0.25 + (1 - u) * 2, (1 - u) * -12);
  s.halo.material.opacity = 0.35 + 0.45 * u;
  if (t > 1.3 && !s.cf) { s.cf = 1; confSpawn(CFG.cf, PAL.ST, new THREE.Vector3(0, -6, -6)); for (let i = 0; i < CFG.cf; i++) { S.CF.p[i * 3] *= 0.35; S.CF.p[i * 3 + 2] = -2 - rnd() * 4; S.CF.v[i * 3 + 1] *= 0.6; } }
  for (const f of s.fwq) if (!f.done && t >= f.at) { f.done = true; fwBurst(f.x, f.y, f.z, 60, PAL.ST, 3.2, 1.2); }
  fwStep(dt, t); confStep(dt, t);
}
export function stadiumEnd() {
  if (!ST) return;
  const s = ST; ST = null;
  stopLoop();
  try { s.sc.classList.remove('g3'); } catch (e) { /* */ }
  if (R && R.domElement.parentNode === s.sc) s.sc.removeChild(R.domElement);
  for (const x of s.dis) { try { x.dispose && x.dispose(); } catch (e) { /* */ } }
  S.scene.add(S.fw); S.scene.add(S.conf); S.FW.L.fill(0); S.FW.C.fill(0); S.CF.on.fill(0);
  // 札の一覧の後ろ(止めた 3D の場面)へ戻す
  if (cur && cur.o.box.isConnected) { cur.o.box.prepend(R.domElement); try { fwStep(0.016, 0); confStep(0.016, 0); draw(); } catch (e) { /* */ } }
  else resumeMain();
}
try { window.__gacha3d = { can, play, ff, stop, dispose, stadium, stadiumEnd, get state() { return { cur: cur ? { t: +cur.t.toFixed(2), tc: cur.tc, tier: cur.tier, top: cur.top, burst: cur.burst } : null, st: ST ? +ST.t.toFixed(2) : null, running: !!raf, perfQ, fw: S ? S.FW.live : 0, failed, pausedMain }; } }; } catch (e) { /* */ }
