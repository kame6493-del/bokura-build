// 11/28 夜 一人称で見える自分のミット(持ち主「キャッチャーファーストですがミットになるようにしてください」、23 時「形もっとちゃんと忠実に」)。
// 軽い形(球・輪・筒を組む。三角は 1 つ 1〜2 万まで)を、本物のミットの形の特徴に沿って作る。前の形は fpmitt.js.bak_v3_1128。
// 座標はスキャンのグラブ(models/fp_glove.glb)と同じ「手首が原点・y 指先・z 手のひらの向き(ポケットの口が +z)」。親指とウェブは −x の側(下の形は +x で作って最後に左右を返す)。
// 球はポケットの中心(main.js の FPG.pocket = x −0.008・y 0.165・z 0.005)に置かれるので、そこがくぼみの奥になるように作る。
//   捕手(キャッチャーミット): ほぼ円形でグラブより一回り大きい。縁は分厚い一体の土手(下の土手と親指側・小指側が特に太く丸い)、深いくぼみ、
//     上(親指の側)は縁が切れて短く太い革ひものウェブ、縁を回る太い革ひも、背面は手を入れる口と人差し指の穴(指当て)
//   一塁(ファーストミット): 長い楕円で先がやや細い本体(指は分かれていない)、本体の横に長い親指、間に大きく深い格子のウェブ、浅く長いポケット、縁の革ひも
// 革の質感は小さな法線の絵(128 px を作って全員で 1 枚)で、しわと細かい凹凸を付ける。色は頂点の明るさ × 材質の色(着せ替えのグラブの色)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const L = { leather: 1.0, pad: 1.06, pocket: 0.66, lace: 0.3, cuff: 0.42, palm: 0.8 };
const TAU = Math.PI * 2;
function shade(g, v) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, col = new Float32Array(n * 3), p = g.attributes.position;
  for (let i = 0; i < n; i++) { const s = typeof v === 'function' ? v(p.getX(i), p.getY(i), p.getZ(i)) : v; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) { const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = p.getX(i) * 8; uv[i * 2 + 1] = p.getY(i) * 8; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
}
// 外形: u(0〜2π、0 = +x 親指の側、π/2 = 上)→ 中心からの (x, y)。縁の太さ tube(u)。outline・tube は関数
// 縁は輪を外形に沿わせた管。skip(u) が true の所は縁を作らない(ウェブの切れ目)
let DET = 1;   // 形の細かさ(三人称は 0.5)
function rimTube(outline, tube, cz, skip, seg0 = 96, rad0 = 14) {
  const seg = Math.max(24, Math.round(seg0 * DET)), rad = Math.max(6, Math.round(rad0 * DET));
  const pos = [], uvs = [], idx = [];
  const us = [];
  for (let i = 0; i <= seg; i++) { const u = (i / seg) * TAU; if (!skip || !skip(u)) us.push(u); else us.push(null); }
  const ring = [];
  for (let i = 0; i <= seg; i++) {
    const u = us[i]; if (u == null) { ring.push(null); continue; }
    const [x, y] = outline(u), [x2, y2] = outline(u + 0.01), tx = x2 - x, ty = y2 - y, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl, t = tube(u);
    const base = pos.length / 3; ring.push(base);
    for (let j = 0; j <= rad; j++) {
      const v = (j / rad) * TAU;
      pos.push(x + nx * t * Math.cos(v), y + ny * t * Math.cos(v), cz + t * 1.1 * Math.sin(v) + t * 0.15);
      uvs.push(i / seg * 12, j / rad * 2);
    }
  }
  for (let i = 0; i < seg; i++) {
    const a = ring[i], b = ring[i + 1]; if (a == null || b == null) continue;
    for (let j = 0; j < rad; j++) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
  }
  // 切れ目の端はふさぐ(丸い端)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// 外形の内側の椀(口が +z、深さ depth(r) でくぼむ)。r = 0 が中心、1 が外形
function bowl(outline, cx, cy, cz, depth, shape) {
  const seg = Math.max(24, Math.round(72 * DET)), rings = Math.max(6, Math.round(14 * DET)), pos = [], uvs = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i <= seg; i++) {
      const u = (i / seg) * TAU, [x, y] = outline(u);
      pos.push(cx + (x - cx) * r, cy + (y - cy) * r, cz - depth * (shape ? shape(r, u) : Math.cos(r * Math.PI / 2)));
      uvs.push((x - cx) * r * 8, (y - cy) * r * 8);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// 背面(手の甲の側のふくらみ): 外形の上にかぶせる浅い殻
function backShell(outline, cx, cy, cz, bulge, k = 1.13) { const o2 = (u) => { const [x, y] = outline(u); return [cx + (x - cx) * k, cy + (y - cy) * k]; }; return bowl(o2, cx, cy, cz, bulge, (r) => Math.cos(r * Math.PI / 2) ** 0.6); }   // 縁の外まで覆う背中   // 縁から後ろ(−z)へふくらむ
function bar(x0, y0, z0, x1, y1, z1, r, s) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 8, 1); g.scale(1, 1, 0.55); g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(x0, y0, z0);
  return shade(g, s ?? L.lace);
}
// 縁を巻く革ひも: 縁の管の表(手のひらの側)から外側を越えて裏へ回る帯。少し斜めに巻く
function rimLaces(outline, tube, cz, n, skip, r) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const u0 = (i / n) * TAU; if (skip && skip(u0)) continue;
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const f = k / 8, v = (1 - f) * 1.9 + f * -1.15, u = u0 - 0.035 + 0.07 * f;
      const [x, y] = outline(u), [x2, y2] = outline(u + 0.01), tx = x2 - x, ty = y2 - y, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl, t = tube(u) * 1.12;
      pts.push(new THREE.Vector3(x + nx * t * Math.cos(v), y + ny * t * Math.cos(v), cz + t * 1.1 * Math.sin(v) + tube(u) * 0.15));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), DET < 1 ? 6 : 10, r, DET < 1 ? 4 : 5, false); g.scale(1, 1, 1);
    out.push(shade(g, L.lace));
  }
  return out;
}
function cuff(cx, cy, cz, w, d) {
  const g = new THREE.CylinderGeometry(1, 1.06, 1, 28, 1, true); g.scale(w, 0.07, d); g.translate(cx, cy, cz);
  const strap = new THREE.CylinderGeometry(1.08, 1.08, 1, 28, 1, true); strap.scale(w, 0.026, d); strap.translate(cx, cy + 0.012, cz);
  return [shade(g, L.cuff), shade(strap, L.cuff * 0.7)];
}
// 背面の人差し指の穴(指当て): 背中の上の方に、縁の付いた小さな輪と穴の暗い所
function fingerHole(x, y, z) {
  const ring = new THREE.TorusGeometry(0.016, 0.006, 8, 20); ring.translate(x, y, z);
  const hole = new THREE.CircleGeometry(0.014, 18); hole.rotateY(Math.PI); hole.translate(x, y, z - 0.001);
  return [shade(ring, L.leather * 0.9), shade(hole, 0.12)];
}

// ------------------------------------------------------------ 革の法線の絵(しわ・細かい凹凸。128 px、全員で 1 枚)
let NTX = null;
function leatherNormal() {
  if (NTX) return NTX;
  const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N);
  const h = new Float32Array(N * N); let s = 12345; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 900; k++) { const x = rnd() * N, y = rnd() * N, r = 1 + rnd() * 3, a = rnd() * 0.6 - 0.3; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.hypot(dx, dy); if (d < r) { const X = (Math.floor(x + dx) + N) % N, Y = (Math.floor(y + dy) + N) % N; h[Y * N + X] += a * (1 - d / r); } } }
  for (let k = 0; k < 26; k++) { let x = rnd() * N, y = rnd() * N; const ang = rnd() * Math.PI; for (let t = 0; t < 30; t++) { x += Math.cos(ang) + (rnd() - 0.5) * 0.6; y += Math.sin(ang) + (rnd() - 0.5) * 0.6; const X = (Math.floor(x) + N) % N, Y = (Math.floor(y) + N) % N; h[Y * N + X] -= 0.9; } }   // しわ
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], hy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -hx * 0.9, ny = -hy * 0.9, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * N + x) * 4;
    im.data[i] = (nx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  NTX = new THREE.CanvasTexture(cv); NTX.wrapS = NTX.wrapT = THREE.RepeatWrapping; NTX.repeat.set(5, 5);
  return NTX;
}

export function buildMitt(kind, lod) {
  const g = mittGeometry(kind, lod);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0, envMapIntensity: 0.75, side: THREE.DoubleSide, normalMap: leatherNormal(), normalScale: new THREE.Vector2(1.0, 1.0) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.name = 'fpMitt_' + kind;
  mesh.userData.tris = g.attributes.position.count / 3;
  return mesh;
}
// 形だけ(種類と細かさごとに 1 つを覚えて使い回す。三人称の選手は全員で 1 つ)
const GEO = {};
export function mittGeometry(kind, lod) {
  const key = kind + (lod ? '_lod' : ''); if (GEO[key]) return GEO[key];
  DET = lod ? 0.5 : 1;
  try { GEO[key] = makeGeo(kind); } finally { DET = 1; }
  return GEO[key];
}
let MAT3 = null;
export function mittMaterial3p() { if (!MAT3) MAT3 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0, envMapIntensity: 0.75, side: THREE.DoubleSide, color: 0x7a4a26 }); return MAT3; }
function makeGeo(kind) {
  const P = [];
  if (kind === 'c') {
    // キャッチャーミット: ほぼ円形(半径 横 0.122・縦 0.128)、親指の側(+x)と小指の側(−x)を丸くふくらませ、上の親指寄り(u 0.35〜1.05)がウェブの切れ目
    const cx = -0.006, cy = 0.17, cz = 0.03;
    const outline = (u) => { const b = 1 + 0.07 * Math.pow(Math.cos(u), 2) - 0.03 * Math.max(0, Math.sin(u)); return [cx + Math.cos(u) * 0.122 * b, cy + Math.sin(u) * 0.128 * (1 + 0.04 * Math.max(0, -Math.sin(u)))]; };
    const web = (u) => { const w = ((u % TAU) + TAU) % TAU; return w > 0.38 && w < 1.02; };
    // 縁(土手): 下(u ≈ 3π/2)がいちばん太く、親指・小指の側も太い。上は少し細い
    const tube = (u) => 0.029 + 0.016 * Math.pow(Math.max(0, -Math.sin(u)), 1.5) + 0.008 * Math.pow(Math.max(0, Math.cos(u)), 2);   // 下の土手と親指の側がいちばん厚い
    P.push(shade(rimTube(outline, tube, cz, web), (x, y) => L.pad - 0.08 * Math.max(0, (cy - 0.1 - y) * 8)));
    P.push(...rimLaces(outline, tube, cz, 18, web, 0.0062));
    // 深いくぼみ(奥はくぼみの色、口の近くは革)
    P.push(shade(bowl(outline, cx, cy, cz + 0.01, 0.085, (r) => Math.cos(r * Math.PI / 2) ** 0.7), (x, y) => { const r = Math.hypot((x - cx) / 0.122, (y - cy) / 0.128); return L.pocket + 0.3 * Math.min(1, r * r); }));
    // 背面のふくらみと、手を入れる口・人差し指の穴
    P.push(shade(backShell(outline, cx, cy, cz - 0.01, 0.078), L.leather * 0.96));
    P.push(...fingerHole(cx + 0.02, cy + 0.035, cz - 0.086));
    // ウェブ: 切れ目に短く太い革ひもの格子(縦 3 本・横 3 本)と、奥の暗い当て革
    const [ax, ay] = outline(0.38), [bx, by] = outline(1.02), mx = (ax + bx) / 2, my = (ay + by) / 2;
    const wb = new THREE.CircleGeometry(0.04, 20); wb.scale(1.1, 1, 1); wb.translate(mx - 0.006, my - 0.006, cz - 0.006); P.push(shade(wb, L.lace * 1.3));
    for (let i = 0; i < 3; i++) { const t = (i + 1) / 4; P.push(bar(ax + (bx - ax) * t - 0.018, ay + (by - ay) * t - 0.02, cz + 0.004, ax + (bx - ax) * t + 0.016, ay + (by - ay) * t + 0.018, cz + 0.006, 0.0075)); }
    for (let i = 0; i < 3; i++) { const t = 0.25 + i * 0.25; P.push(bar(ax - 0.008, ay + (by - ay) * 0.1 + (my - ay) * t * 0.2 + i * 0.012, cz + 0.009, bx + 0.004, by - 0.006 + i * 0.006, cz + 0.009, 0.0062)); }
    // 親指の部分と本体の境目(ウェブの下から土手へ、くぼみの中を通る革ひもの継ぎ目)
    const [hx0, hy0] = outline(1.02), [hx1, hy1] = outline(5.6), dz = (x, y) => cz + 0.014 - 0.085 * Math.cos(Math.min(1, Math.hypot((x - cx) / 0.122, (y - cy) / 0.128)) * Math.PI / 2) ** 0.7;
    for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 0.7) / 6, b0 = Math.sin(t0 * Math.PI) * 0.03, b1 = Math.sin(t1 * Math.PI) * 0.03;
      const xa = hx0 + (hx1 - hx0) * t0 - b0 - 0.01, ya = hy0 + (hy1 - hy0) * t0, xb = hx0 + (hx1 - hx0) * t1 - b1 - 0.01, yb = hy0 + (hy1 - hy0) * t1;
      P.push(bar(xa, ya, dz(xa, ya), xb, yb, dz(xb, yb), 0.0055)); }
    P.push(...cuff(cx + 0.004, 0.035, cz - 0.026, 0.052, 0.04));
  } else {
    // ファーストミット: 本体は長い楕円(横 0.058・縦 0.158)で先が細い。浅く長いポケット。+x に長い親指、間に大きく深い格子のウェブ
    const cx = -0.036, cy = 0.19, cz = 0.026;
    const outline = (u) => { const top = Math.max(0, Math.sin(u)); return [cx + Math.cos(u) * 0.058 * (1 - 0.28 * top * top), cy + Math.sin(u) * 0.158]; };
    const tube = (u) => 0.02 + 0.008 * Math.max(0, -Math.sin(u));
    P.push(shade(rimTube(outline, tube, cz, null), L.pad));
    P.push(...rimLaces(outline, tube, cz, 22, (u) => { const w = ((u % TAU) + TAU) % TAU; return w > 6.0 || w < 1.2; }, 0.0048));   // ウェブの側の縁にはひもを巻かない
    P.push(shade(bowl(outline, cx, cy, cz + 0.006, 0.05, (r) => Math.cos(r * Math.PI / 2)), (x, y) => { const r = Math.hypot((x - cx) / 0.058, (y - cy) / 0.158); return L.pocket + 0.32 * Math.min(1, r * r); }));
    P.push(shade(backShell(outline, cx, cy, cz - 0.01, 0.052), L.leather * 0.96));
    P.push(...fingerHole(cx + 0.008, cy + 0.02, cz - 0.0625));
    // 親指: 本体と平行に長い袋(付け根は手首の近く、先は y 0.30)。縁の革ひも
    const tx = 0.094, thY = 0.172, thOut = (u) => [tx + Math.cos(u) * 0.026, thY + Math.sin(u) * 0.105 - 0.004 * Math.cos(u)];
    P.push(shade(bowl(thOut, tx, thY, cz + 0.004, -0.016, (r) => Math.cos(r * Math.PI / 2) ** 0.5), L.pad));   // 前はふくらんだ詰め物
    P.push(shade(backShell(thOut, tx, thY, cz - 0.002, 0.03, 1.2), L.leather * 0.96));
    P.push(...rimLaces(thOut, () => 0.006, cz + 0.002, 14, (u) => Math.cos(u) < -0.2, 0.0035));
    // 付け根(手首の側で本体と親指をつなぐ革)
    const root = new THREE.SphereGeometry(1, 20, 12); root.scale(0.07, 0.034, 0.032); root.translate(0.036, 0.072, cz - 0.01); P.push(shade(root, L.leather));
    // ウェブ: 本体の右の縁と親指の内側の間(y 0.13〜0.32)。深い当て革と、格子の革ひも(横 7 本・縦 3 本)
    const x0 = cx + 0.058 + 0.014, x1 = tx - 0.024;
    const wbg = bowl((u) => [(x0 + x1) / 2 + Math.cos(u) * (x1 - x0) * 0.55, 0.225 + Math.sin(u) * 0.1], (x0 + x1) / 2, 0.225, cz + 0.004, 0.03, (r) => Math.cos(r * Math.PI / 2));
    P.push(shade(wbg, L.lace * 1.2));
    for (let i = 0; i < 7; i++) { const y = 0.14 + i * 0.026, w = 1 - 0.15 * Math.max(0, (y - 0.26) / 0.06); P.push(bar(x0 - 0.004, y, cz + 0.01, x0 + (x1 - x0) * w + 0.004, y + 0.004, cz + 0.01, 0.0052, L.lace * 1.6)); }
    for (let i = 0; i < 3; i++) { const x = x0 + (x1 - x0) * (0.2 + i * 0.3); P.push(bar(x, 0.13, cz + 0.013, x - 0.002, 0.31, cz + 0.013, 0.0045, L.lace * 1.6)); }
    P.push(...cuff(0.0, 0.035, cz - 0.022, 0.056, 0.038));
  }
  // 革のむら(作り物の光沢を和らげる)
  for (const x of P) { const c = x.attributes.color, p = x.attributes.position; for (let i = 0; i < c.count; i++) { const n = 0.94 + 0.06 * Math.sin(p.getX(i) * 310 + p.getY(i) * 170) * Math.sin(p.getY(i) * 260 - p.getZ(i) * 120); c.setXYZ(i, c.getX(i) * n, c.getY(i) * n, c.getZ(i) * n); } }
  const parts = P.map((x) => { const g = x.index ? x.toNonIndexed() : x; if (!g.attributes.normal) g.computeVertexNormals(); return g; });
  const g = mergeGeometries(parts);
  // スキャンのグラブと同じ向きにそろえる(親指・ウェブは −x の側)。ポケットの中心(x −0.008)を軸に左右を返し、三角の向きも返す
  g.scale(-1, 1, 1); g.translate(-0.016, 0, 0);
  { const pa = g.attributes; for (const k of Object.keys(pa)) { const A = pa[k], n = A.itemSize; for (let t = 0; t < A.count; t += 3) for (let c = 0; c < n; c++) { const a1 = A.array[(t + 1) * n + c]; A.array[(t + 1) * n + c] = A.array[(t + 2) * n + c]; A.array[(t + 2) * n + c] = a1; } } }   // 法線は scale で一緒に返っている(計り直すと角ばるので計り直さない)
  for (const x of P) x.dispose();
  return g;
}
// 12/1 持ち主「現実世界のミット参考にしてちゃんと3dで作ってください」: 一人称のミットは Blender で作った模型(models/fp_mitt_c.glb・fp_mitt_fb.glb、
//   作り方は tools/mitt_1201_build.py)。座標は上の形と同じ(手首が原点・y 指先・z ポケットの口・親指とウェブは −x)。模型の中身はスキャンのグラブと同じく y を 0.154 下げてあり、
//   ここで 0.154 上げて置く(着せ替えの柄のシェーダーが同じ座標で使えるように)。閉じる動きは形の変化 close(0 番)。色の絵は茶の革・白い糸・暗い穴で、着せ替えの色・柄・糸の色は
//   cosmetics の patchGlove がそのまま掛かる。読めない時は上の作った形のまま(main.js の fpMittSet)
const GLB = {};
export function loadMittModel(loader, kind) {
  if (GLB[kind]) return GLB[kind];
  GLB[kind] = new Promise((res, rej) => loader.load('models/fp_mitt_' + kind + '.glb', (g) => {
    let mesh = null;
    g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    if (!mesh) { rej(new Error('fp_mitt: no mesh')); return; }
    const m = mesh.material; m.metalness = 0; m.roughness = 0.56; m.envMapIntensity = 0.8; m.color.setRGB(1, 1, 1);
    if (m.map) m.map.anisotropy = 4;
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.name = 'fpMittGlb_' + kind;
    if (mesh.morphTargetInfluences) mesh.morphTargetInfluences.fill(0);
    const inner = g.scene; inner.position.set(0, 0.154, 0);
    const root = new THREE.Group(); root.name = 'fpMitt_' + kind; root.add(inner);
    root.userData.glb = true; root.userData.mesh = mesh; root.userData.tris = (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3;
    res(root);
  }, undefined, (e) => { delete GLB[kind]; rej(e); }));
  return GLB[kind];
}
// 着せ替えのグラブの色(js/cosmetics.js。無ければ茶)
export function mittColor() {
  try { const C = window.__bpCos, e = C && C.eq(), c = e && C.get && C.get(e.gcolor); if (c && c.c != null) return c.c; } catch (er) { /* なし */ }
  return 0x8a5528;
}
