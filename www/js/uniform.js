// ユニフォーム(11/18): 架空の高校 4 校の色・胸の文字・帽子の記章・背番号・パイピング・土の汚れ。
// 体の形は変えず、材質(シェーダー)と、体に沿わせた薄い板の絵だけで作る。引き継ぎは docs/ユニフォームの引き継ぎ.md。
// 絵(胸の文字・記章・数字)は ChatGPT で作った白黒の絵(白 = 形)を models/players_v3/uniform/ に置き、ここで学校の色に塗る。
import * as THREE from 'three';
import { KIT } from './figures.js';

// 学校(名前も記章も架空。検索で同じ名前の高校が出ない事を確かめた)
// letter: 胸の文字の色 / outline: 文字の縁(null で無し)/ pipe: パイピング / pipeK: [袖口, 前立て, 襟, ズボンの横の線]
export const SCHOOLS = {
  soha: { name: '蒼波', jersey: 0xeeeff1, pants: 0xeeeff1, cap: 0x1c2b4a, sock: 0x1c2b4a, under: 0x1c2b4a, belt: 0x1c2b4a,
    letter: 0x1c2b4a, outline: null, pipe: 0x1c2b4a, pipeK: [1, 1, 1, 0], emblem: 0xf2f2ee, num: 0x1c2b4a, numOutline: null },
  takanomori: { name: '鷹ノ森', jersey: 0x8f939a, pants: 0x8f939a, cap: 0x5a1a24, sock: 0x5a1a24, under: 0x5a1a24, belt: 0x16161a,
    letter: 0x641b28, outline: 0xf0eee8, pipe: 0x5a1a24, pipeK: [1, 0, 1, 1], emblem: 0xf0eee8, num: 0x641b28, numOutline: 0xf0eee8 },
  hinoura: { name: '緋ノ浦', jersey: 0xf1f1ef, pants: 0xf1f1ef, cap: 0x1b2440, sock: 0x1b2440, under: 0x1b2440, belt: 0x1b2440,
    letter: 0xb51e2a, outline: 0x1b2440, pipe: 0xb51e2a, pipeK: [1, 1, 1, 0], emblem: 0xc8202c, num: 0xb51e2a, numOutline: 0x1b2440 },
  kaedehara: { name: '楓原', jersey: 0xeef0ee, pants: 0xeef0ee, cap: 0x1d4a33, sock: 0x1d4a33, under: 0x1d4a33, belt: 0x16161a,
    letter: 0x1d4a33, outline: null, pipe: 0x1d4a33, pipeK: [1, 0, 1, 1], emblem: 0xf2f2ee, num: 0x1d4a33, numOutline: null },
};
const pickS = { home: 'soha', away: 'takanomori' };
const OFF = new URLSearchParams(location.search).has('nouni');   // ?nouni=1 で前の無地のユニフォーム(比べる用)
const DRESSED = new Set();
// 守る側・攻める側の学校を替える(ゲームの作業者用。例 setSchools('hinoura', 'kaedehara'))
export function setSchools(home, away) {
  if (SCHOOLS[home]) pickS.home = home; if (SCHOOLS[away]) pickS.away = away;
  for (const a of DRESSED) a.dress();
}
export function schoolOf(kit) {
  const side = kit && kit.side === 'away' ? 'away' : kit === KIT.away ? 'away' : 'home';
  return { side, key: pickS[side], S: SCHOOLS[pickS[side]] };
}
// 体の色: 学校の色。帽子だけ別の色(自分の印のオレンジ)はそのまま
export function uniformKit(kit) {
  if (OFF || !kit || kit.plain || !kit.side) return kit;   // 学校の印(side)の無い服(審判など)はそのまま
  const { side, S } = schoolOf(kit);
  const base = KIT[side] || KIT.home;
  return { ...kit, jersey: S.jersey, pants: S.pants, sock: S.sock, under: S.under, belt: S.belt, cap: kit.cap !== base.cap ? kit.cap : S.cap };
}

// ---------------------------------------------------------------- 絵(白黒の形 → 学校の色)
const DIR = 'models/players_v3/uniform/';
const imgs = {};
function loadImg(name) {
  if (imgs[name]) return imgs[name];
  const e = { img: new Image(), ok: false, crops: null };
  e.img.onload = () => { e.ok = true; for (const a of DRESSED) a.dress(); };
  e.img.onerror = () => { e.fail = true; };
  e.img.src = DIR + name;
  imgs[name] = e;
  return e;
}
// 白い所を形として、透明の地の 1 枚にする(地は黒)。外側の余白は切る
const maskCache = new Map();
function maskOf(name) {
  if (maskCache.has(name)) return maskCache.get(name);
  const e = loadImg(name); if (!e.ok) return null;
  const w = e.img.naturalWidth, h = e.img.naturalHeight;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(e.img, 0, 0);
  const d = g.getImageData(0, 0, w, h); const p = d.data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0, k = 0; i < p.length; i += 4, k++) {
    const l = Math.max(p[i], p[i + 1], p[i + 2]);
    const a = Math.max(0, Math.min(255, (l - 60) * 255 / 140));
    p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a;
    if (a > 40) { const x = k % w, y = (k / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  g.putImageData(d, 0, 0);
  const m = { c, x0, y0, x1, y1, cols: null };
  maskCache.set(name, m);
  return m;
}
// 数字の絵(0〜9 を横に並べた 1 枚)を、白の列のすき間で 10 個に分ける
function digitBoxes(m) {
  if (m.cols) return m.cols;
  const g = m.c.getContext('2d', { willReadFrequently: true }); const w = m.c.width, h = m.c.height;
  const d = g.getImageData(0, 0, w, h).data; const col = new Uint8Array(w);
  for (let x = 0; x < w; x++) for (let y = m.y0; y <= m.y1; y++) if (d[(y * w + x) * 4 + 3] > 60) { col[x] = 1; break; }
  const runs = []; let s = -1;
  for (let x = 0; x <= w; x++) { const on = x < w && col[x]; if (on && s < 0) s = x; if (!on && s >= 0) { if (x - s > 4) runs.push([s, x - 1]); s = -1; } }
  // 細い切れ端(すき間で割れた 1 つの字)はとなりとつなぐ
  while (runs.length > 10) { let bi = 0, bg = 1e9; for (let i = 0; i < runs.length - 1; i++) { const gp = runs[i + 1][0] - runs[i][1]; if (gp < bg) { bg = gp; bi = i; } } runs.splice(bi, 2, [runs[bi][0], runs[bi + 1][1]]); }
  m.cols = runs.length === 10 ? runs : null;
  return m.cols;
}
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
// 形を色で塗って(縁取りがあれば外に縁を付けて)canvas に描く
function paint(g, src, sx, sy, sw, sh, dx, dy, dw, dh, fill, outline, ow) {
  const t = document.createElement('canvas'); t.width = Math.ceil(dw + ow * 2 + 4); t.height = Math.ceil(dh + ow * 2 + 4);
  const tg = t.getContext('2d');
  const tint = (col) => { const u = document.createElement('canvas'); u.width = t.width; u.height = t.height; const ug = u.getContext('2d');
    ug.drawImage(src, sx, sy, sw, sh, ow + 2, ow + 2, dw, dh); ug.globalCompositeOperation = 'source-in'; ug.fillStyle = hex(col); ug.fillRect(0, 0, u.width, u.height); return u; };
  if (outline != null && ow > 0) { const o = tint(outline); for (let a = 0; a < 16; a++) tg.drawImage(o, Math.cos(a / 16 * Math.PI * 2) * ow, Math.sin(a / 16 * Math.PI * 2) * ow); }
  tg.drawImage(tint(fill), 0, 0);
  g.drawImage(t, dx - ow - 2, dy - ow - 2);
}

// ---------------------------------------------------------------- 体に沿わせた薄い板
// 体の元の形(立ち姿)から、高さ y の前(dir=1)・後ろ(dir=-1)の面の z を x ごとに調べる
const profCache = new Map();
function profile(geo, slotIdx, y, dir, xs) {
  const ck = geo.uuid + '|' + slotIdx + '|' + y.toFixed(3) + '|' + dir + '|' + xs.length + '|' + xs[0].toFixed(3);
  if (profCache.has(ck)) return profCache.get(ck);
  const P = geo.attributes.position, S = geo.attributes.slot; const out = [];
  for (const x of xs) {
    let best = null;
    for (let i = 0; i < P.count; i++) {
      if (S && Math.round(S.getX(i)) !== slotIdx) continue;
      if (Math.abs(P.getY(i) - y) > 0.025 || Math.abs(P.getX(i) - x) > 0.025) continue;
      const z = P.getZ(i); if (best === null || z * dir > best * dir) best = z;
    }
    out.push(best);
  }
  // 見つからない所はとなりから
  for (let i = 0; i < out.length; i++) if (out[i] === null) out[i] = out[i - 1] ?? out.find((v) => v !== null) ?? 0;
  profCache.set(ck, out);
  return out;
}
// 曲げた板: 幅 w・高さ h、中心 (0, y)、前後 dir。体の面から off だけ浮かせる。模型の座標で作り、骨の座標へ移す
function bentPlate(geo, slotIdx, y, w, h, dir, off) {
  const n = 12, rows = 4, xs = Array.from({ length: n + 1 }, (_, i) => -w / 2 + (w * i) / n);
  // 行ごとに、その高さの面を調べる(上下 2cm の一番外側。板が布の中へ沈まないように)
  const prof = Array.from({ length: rows + 1 }, (_, j) => {
    const yy = y - h / 2 + (h * j) / rows;
    const a = profile(geo, slotIdx, yy - 0.02, dir, xs), b = profile(geo, slotIdx, yy, dir, xs), c = profile(geo, slotIdx, yy + 0.02, dir, xs);
    return xs.map((_, k) => (dir > 0 ? Math.max(a[k], b[k], c[k]) : Math.min(a[k], b[k], c[k])));
  });
  const g = new THREE.PlaneGeometry(w, h, n, rows);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), yy = p.getY(i);
    const k = Math.round(((x + w / 2) / w) * n), j = Math.round(((yy + h / 2) / h) * rows);
    p.setXYZ(i, dir > 0 ? x : -x, y + yy, prof[j][k] + dir * off);
  }
  // 背中(dir < 0)は x を逆にして置くので、絵の左右はそのままで後ろから正しく読める(uv を返すと鏡文字になる。11/18 全員の背中で確かめた)
  g.computeVertexNormals();
  return g;
}
// 体に貼る板の材質。動きで布が少しふくらんでも沈まないよう、描く時だけカメラの方へ 1.2cm 寄せる。
// 動きを左右反転して使う時(athletes.js の model.scale.x = -1)は字が鏡文字になるので、その時だけ絵の左右を戻す
function pullForward(m) {
  m.side = THREE.DoubleSide;   // 左右反転すると面の表裏も入れ替わる
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
if (determinant(mat3(modelMatrix)) < 0.0) vMapUv.x = 1.0 - vMapUv.x;
#endif`).replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 mv2 = mvPosition; mv2.xyz += normalize(-mvPosition.xyz) * 0.012; gl_Position = projectionMatrix * mv2; }`); };
  m.customProgramCacheKey = () => 'uniform-plate-v2';
  return m;
}
function plateMat(tex) {
  return pullForward(new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.02, roughness: 0.8, depthWrite: false }));
}
// 模型の座標(立ち姿)の物を骨に付ける
function attachToBone(r, bone, mesh, skinned) {
  // 骨に付ける位置は、組み立てた時の姿勢でなく「体を作った時の姿勢(bind)」から決める(その時の姿勢に左右されない)
  const sk = skinned && skinned.skeleton, idx = sk ? sk.bones.indexOf(bone) : -1;
  let toBone;
  if (idx >= 0) toBone = new THREE.Matrix4().copy(sk.boneInverses[idx]).multiply(skinned.bindMatrix);
  else { r.inner.updateMatrixWorld(true); toBone = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(r.inner.matrixWorld); }
  mesh.geometry.applyMatrix4(toBone);
  bone.add(mesh);
}

// 体の材質(athletes.js の bodyMaterial)に足すシェーダー: パイピングと土の汚れ。vObjP・vObjN・vSlot は athletes.js が作る
export function uniformUniforms() {
  return { uPipe: { value: new THREE.Color(0x1c2b4a) }, uPipeK: { value: new THREE.Vector4(0, 0, 0, 0) }, uDirt: { value: 0 }, uCatch: { value: 0 } };
}
export function uniformShader(sh, U) {
  Object.assign(sh.uniforms, U);
  // ベルトの形が腰の後ろで下へ垂れて見える所は、ズボンの色にする(形の直しは docs の案)
  sh.vertexShader = sh.vertexShader.replace('vSlot = slot;', 'vSlot = slot; if (uPipeK.x + uPipeK.y + uPipeK.z + uPipeK.w > 0.0 && slot > 3.5 && slot < 4.5 && (position.y < 0.9 || position.z < -0.11)) { vSlotCol = cols[1]; vSlot = 1.0; }')
    .replace('#include <common>', `#include <common>
uniform vec4 uPipeK;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uPipe; uniform vec4 uPipeK; uniform float uDirt; uniform float uCatch;
float uHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float uNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(uHash(i), uHash(i + vec3(1,0,0)), f.x), mix(uHash(i + vec3(0,1,0)), uHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(uHash(i + vec3(0,0,1)), uHash(i + vec3(1,0,1)), f.x), mix(uHash(i + vec3(0,1,1)), uHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('// 白い布でも陰影が残るよう、布の反射率を本物の布くらいに', `// 白い布でも陰影が残るよう、布の反射率を本物の布くらいに
{ // ユニフォーム(uniform.js): パイピング(袖口・前立て・襟・ズボンの横)と土の汚れ
  float ax = abs(vObjP.x);
  float pipe = 0.0;
  if (vSlot < 0.5) {
    float aa = max(fwidth(ax), 0.0015);
    pipe = max(pipe, uPipeK.x * smoothstep(0.371 - aa, 0.371 + aa, ax) * step(1.3, vObjP.y));                      // 袖口
    pipe = max(pipe, uPipeK.y * (1.0 - smoothstep(0.0035, 0.0035 + aa, abs(ax - 0.019))) * step(0.03, vObjP.z) * step(0.95, vObjP.y) * step(vObjP.y, 1.455));   // 前立ての 2 本の線
    float rr = length(vObjP.xz - vec2(0.0, -0.015));
    pipe = max(pipe, uPipeK.z * step(1.43, vObjP.y) * smoothstep(0.064, 0.07, rr) * (1.0 - smoothstep(0.082, 0.088, rr)));   // 襟(首まわりの細い線)
  }
  if (vSlot > 0.5 && vSlot < 1.5) {
    float side = sign(vObjP.x) * normalize(vObjN).x;
    pipe = max(pipe, uPipeK.w * smoothstep(0.9, 0.95, side) * step(0.42, vObjP.y) * step(vObjP.y, 0.885));          // ズボンの横の線
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uPipe * 0.82, pipe);
  if (uCatch > 0.5) {   // 捕手の防具(形は変えず色で): 胸当て(上着の前)とレガース(すねの前)
    float chest = step(vSlot, 0.5) * smoothstep(0.035, 0.06, vObjP.z) * step(0.98, vObjP.y) * step(vObjP.y, 1.44) * step(ax, 0.2);
    float rib = 0.85 + 0.15 * step(0.5, fract(vObjP.y * 18.0));
    float shin = step(0.5, vSlot) * step(vSlot, 3.5) * smoothstep(-0.06, -0.03, vObjP.z) * step(0.12, vObjP.y) * step(vObjP.y, 0.5);
    float knee = shin * smoothstep(0.42, 0.46, vObjP.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, uPipe * 0.55 * rib, max(chest, shin));
    diffuseColor.rgb = mix(diffuseColor.rgb, uPipe * 0.35, knee);
  }
  if (uDirt > 0.0 && vSlot > 0.5 && vSlot < 3.5 && abs(vSlot - 2.0) > 0.5) {
    float n = uNoise(vObjP * 38.0) * 0.6 + uNoise(vObjP * 95.0) * 0.4;
    float knee = smoothstep(0.43, 0.48, vObjP.y) * (1.0 - smoothstep(0.6, 0.66, vObjP.y)) * smoothstep(-0.05, 0.0, vObjP.z);   // 膝の前
    float seat = smoothstep(0.7, 0.76, vObjP.y) * (1.0 - smoothstep(0.86, 0.9, vObjP.y)) * smoothstep(-0.07, -0.11, vObjP.z) * 0.6;   // お尻(滑り込み)
    float shin = (1.0 - smoothstep(0.13, 0.22, vObjP.y)) * 0.35;   // 足首の上(ソックス)
    float d = clamp((knee + seat + shin) * uDirt * smoothstep(0.45, 0.8, n), 0.0, 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.32, 0.23), d * 0.45);
  }
}`);
}

// ---------------------------------------------------------------- 人ごと
// _build の後に 1 回: 胸の文字・背番号・帽子とヘルメットの記章の板を作る
export function buildUniform(a, baseGeo) {
  const r = a.rig; if (!r || OFF) return;
  DRESSED.add(a);
  const body = a.parts.Body[0];
  const geo = baseGeo || (body && body.geometry);
  const sp = r.bones.spine_03 || r.bones.spine_02, head = r.bones.Head || r.bones.head;
  r.uni = {};
  if (geo && geo.attributes.slot && sp) {
    // 胸の文字(幅 26cm・高さ 9cm、胸の高さ)
    const cc = document.createElement('canvas'); cc.width = 512; cc.height = 180;
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
    const chest = new THREE.Mesh(bentPlate(geo, 0, 1.31, 0.31, 0.108, 1, 0.005), plateMat(ct));
    chest.receiveShadow = true; chest.visible = false;
    attachToBone(r, sp, chest, body);
    r.uni.chest = { mesh: chest, c: cc, tex: ct, key: '' };
    // 背番号(体の背中に沿わせる。前の平らな板は使わない)
    if (r.numPlate) {
      const old = r.numPlate; old.parent && old.parent.remove(old);
      const back = new THREE.Mesh(bentPlate(geo, 0, 1.255, 0.24, 0.24, -1, 0.006), old.material);
      back.material.alphaTest = 0.02; pullForward(back.material); back.material.polygonOffset = false; back.receiveShadow = true; back.visible = false;
      attachToBone(r, sp, back, body);
      r.numPlate = back;
    }
  }
  // 帽子・ヘルメットの記章(前の真ん中、5cm)
  if (head) {
    for (const [part, zf, y] of [['Cap', 0.103, 1.702], ['Helmet', 0.112, 1.700]]) {
      if (!a.parts[part] || !a.parts[part].length) continue;
      const ec = document.createElement('canvas'); ec.width = ec.height = 128;
      const et = new THREE.CanvasTexture(ec); et.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.PlaneGeometry(0.052, 0.052);
      g.rotateX(-0.6);   // つばの上の、上を向いた面に合わせる
      g.translate(0, y, zf + 0.004);
      const em = new THREE.Mesh(g, plateMat(et)); em.visible = false;
      attachToBone(r, head, em, body);
      r.uni[part] = { mesh: em, c: ec, tex: et, key: '' };
    }
  }
}
// 色を塗り直す(学校・番号が替わった時、絵が読み込まれた時)
export function dressUniform(a) {
  const r = a.rig; if (!r || !r.uni) return;
  const { key, S } = schoolOf(a.kit);
  const plain = a.isUmp || !a.kit || a.kit.plain || !a.kit.side;
  // 材質(パイピング・汚れ)
  for (const m of a.parts.Body) {
    const U = m.material.userData.uni; if (!U) continue;
    U.uPipe.value.setHex(S.pipe); U.uPipeK.value.set(...(plain ? [0, 0, 0, 0] : S.pipeK));
    U.uDirt.value = plain ? 0 : dirtOf(a);
    U.uCatch.value = !plain && a.opt && a.opt.mitt ? 1 : 0;
  }
  // 胸の文字
  const ch = r.uni.chest;
  if (ch) {
    const m = plain ? null : maskOf(`chest_${key}.png`);
    ch.mesh.visible = !!m && !(a.opt && a.opt.mitt);
    const k = key + '|' + (m ? 1 : 0);
    if (m && ch.key !== k) {
      ch.key = k;
      const g = ch.c.getContext('2d'); g.clearRect(0, 0, ch.c.width, ch.c.height);
      const sw = m.x1 - m.x0 + 1, sh = m.y1 - m.y0 + 1;
      const ow = S.outline != null ? 7 : 0;
      const sc = Math.min((ch.c.width - 8 - ow * 2) / sw, (ch.c.height - 8 - ow * 2) / sh);
      const dw = sw * sc, dh = sh * sc;
      paint(g, m.c, m.x0, m.y0, sw, sh, (ch.c.width - dw) / 2, (ch.c.height - dh) / 2, dw, dh, S.letter, S.outline, ow);
      ch.tex.needsUpdate = true;
    }
  }
  // 帽子・ヘルメットの記章
  for (const part of ['Cap', 'Helmet']) {
    const e = r.uni[part]; if (!e) continue;
    const m = plain ? null : maskOf(`emblem_${key}.png`);
    const { side } = schoolOf(a.kit);
    const custom = a.kit.cap !== (KIT[side] || KIT.home).cap;   // 自分の印の帽子(オレンジ)は記章なし
    e.mesh.visible = !!m && !custom && a.parts[part].some((x) => x.visible);
    const k = key + '|' + (m ? 1 : 0);
    if (m && e.key !== k) {
      e.key = k;
      const g = e.c.getContext('2d'); g.clearRect(0, 0, 128, 128);
      const sw = m.x1 - m.x0 + 1, sh = m.y1 - m.y0 + 1, sc = Math.min(116 / sw, 116 / sh);
      paint(g, m.c, m.x0, m.y0, sw, sh, (128 - sw * sc) / 2, (128 - sh * sc) / 2, sw * sc, sh * sc, S.emblem, null, 0);
      e.tex.needsUpdate = true;
    }
  }
}
// 汚れ: 内野手と捕手は多め、外野は少し、投手・打者・走者は少し
function dirtOf(a) {
  const n = +a.number || 0;
  if (n === 2) return 0.8; if (n >= 3 && n <= 6) return 0.65; if (n >= 7 && n <= 9) return 0.35; if (n === 1) return 0.2;
  return 0.3;
}
// 背番号を絵の数字で描く。絵がまだ無ければ false(athletes.js が前の書き方で描く)
export function drawNumber(a, canvas, num, colorOverride) {
  if (OFF || !a.kit || !a.kit.side) return false;
  const m = maskOf('digits.png'); if (!m) return false;
  const boxes = digitBoxes(m); if (!boxes) return false;
  const { S } = schoolOf(a.kit);
  const g = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  const ds = String(num).split('').map((d) => boxes[+d]).filter(Boolean);
  if (!ds.length) return false;
  const sh = m.y1 - m.y0 + 1, gap = 0.08 * sh;
  const tw = ds.reduce((t, b) => t + (b[1] - b[0] + 1), 0) + gap * (ds.length - 1);
  const ow = S.numOutline != null || colorOverride != null ? Math.round(W * 0.035) : 0;
  const sc = Math.min((W * 0.9 - ow * 2) / tw, (H * 0.86 - ow * 2) / sh);
  let x = (W - tw * sc) / 2;
  const y = (H - sh * sc) / 2;
  for (const b of ds) {
    const bw = b[1] - b[0] + 1;
    paint(g, m.c, b[0], m.y0, bw, sh, x, y, bw * sc, sh * sc, colorOverride ?? S.num, colorOverride != null ? 0xf4f2ea : S.numOutline, ow);
    x += (bw + gap) * sc;
  }
  return true;
}
// 背番号の板の絵の大きさ(高さが足りないので 256 にする)
export const NUM_CANVAS = 256;
// 必要な絵を先に読み始める
export function preloadUniform() { for (const k of Object.keys(SCHOOLS)) { loadImg(`chest_${k}.png`); loadImg(`emblem_${k}.png`); } loadImg('digits.png'); }
