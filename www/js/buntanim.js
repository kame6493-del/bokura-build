// 12/7 bunt1216 持ち主「バントのモーションですがもっときれいな感じになりませんかね」
// 打者の送りバントの見た目だけを作り直す層。athletes.js が前の動き(bat_stance → bat_bunt(CMU 124_08)→ 走者の run_start)を流した後に、骨の回転と
// 見た目の入れ物(rig.model の位置)・バットの見た目だけを上書きする。
//   - 打つ時刻・当たる所・打球・打者が走り出す時刻と速さ・判定は一切変えない。root の位置と向き・タイマー・乱数には書かない。Math.random も使わない。
//   - 時刻は defense.js が毎こま入れる BV(見た目のためだけの写し)から読む。同じ時刻なら同じ形(こまの長さに頼らない)。
//   - 次のこまで前の動きを流す前に、上書きした骨を前の形へ戻す(buntRestore)。three.js の PropertyMixer は値が変わらないと書き直さないため。
//   - ?nobuntfix=1 で、この層を丸ごと使わない(前の動きのまま)。
// 形(右打ち。左打ちは鏡):
//   構え → 投手が足を上げる頃(打つ 1.05〜0.6 秒前)に、両足の母指球で回って(ピボット)胸を投手へ向ける。腰は 45 度・胸は 8 割。
//   膝を曲げて腰を落とし、上体はやや前へ。バットはストライクゾーンの上でほぼ水平(先を少し上げる)、上の手はバットの芯の近くへ滑らせ、下の手はグリップ。
//   腕は伸ばしきらない(肘を下へ・ゆとり)。球が来るにつれ膝で高さを合わせ(腕の形は変えない)、目はバットの後ろから球を追う。
//   当たる瞬間にバットを少し引く。転がったのを見て、バットを足もとへ置き(手を離して落ちる)、体を一塁へ向けて前傾のまま走り出す。
//   走者に替わった後の最初の 0.6 秒も同じ走りの形でつなぎ、前の走りの動きへ戻す。
import * as THREE from 'three';

export const BUNTANIM = typeof location === 'undefined' || !/[?&]nobuntfix=1/.test(location.search);
// defense.js が毎こま入れる(見た目だけ): on(バントの場面)・tc(打つ時刻からの秒)・lh・batter・runner(打者走者の人)・runPos(打者走者の位置)・runStart(走り出す時刻 tc)・ball(球の位置)・first(一塁)
export const BV = { on: false, tc: -9, lh: false, batter: null, runner: null, runPos: null, runStart: 0.35, ball: null, first: null, host: null, playId: 0 };

const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)\d/;
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clampN(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3();
const _m = new THREE.Matrix4();
// three の new Mesh・new BufferGeometry は uuid を作るのに Math.random を呼ぶ。試合の途中で作ると、Math.random を使う所(同じ種の比べなど)の
// 並びがずれるので、作る間だけ自前の数で uuid を作り、すぐ元の Math.random に戻す(ゲームの乱数の並びは 1 つも進めない)。
let _uidN = 12345;
function noRand(fn) {
  const mr = Math.random;
  Math.random = () => (_uidN = (Math.imul(_uidN, 1103515245) + 12345) >>> 0) / 4294967296;
  try { return fn(); } finally { Math.random = mr; }
}

// ---------------------------------------------------------------- 骨の取り出し・戻し
function st(ath) { return ath._bn || (ath._bn = { applied: false, list: null }); }
function bodyBones(ath) {
  const s = st(ath);
  if (s.list) return s.list;
  const L = [];
  ath.rig.inner.traverse((o) => { if (o.isBone && !FINGER.test(o.name) && !/_end$|HeadTop/.test(o.name)) L.push(o); });
  s.list = L; s.idx = new Map(L.map((b, i) => [b, i]));
  s.legQ = new Float64Array(L.length * 4); s.legP = new Float64Array(L.length * 3);   // 前の動きの形(戻す用)
  s.stQ = new Float64Array(L.length * 4); s.stP = new Float64Array(L.length * 3); s.hasSt = false;   // 構えの形(バントの元)
  s.tmpQ = new Float64Array(L.length * 4); s.tmpP = new Float64Array(L.length * 3);
  return L;
}
function save(L, Q, P) { for (let i = 0; i < L.length; i++) { const q = L[i].quaternion, p = L[i].position; Q[i * 4] = q.x; Q[i * 4 + 1] = q.y; Q[i * 4 + 2] = q.z; Q[i * 4 + 3] = q.w; P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; } }
function load(L, Q, P) { for (let i = 0; i < L.length; i++) { L[i].quaternion.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]); L[i].position.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } }

// 前のこまの上書きを戻す(athletes.js の _update が、前の動きを流す前に呼ぶ)
export function buntRestore(ath) {
  const s = ath._bn; if (!s || !s.applied) return;
  load(s.list, s.legQ, s.legP);
  ath.rig.model.position.set(0, 0, 0);
  s.applied = false;
}

// ---------------------------------------------------------------- 動きの絵を直接読む(Mixer に混ぜない)
const SAMP = new Map();
function sampler(base, name) {
  let s = SAMP.get(name);
  if (s !== undefined) return s;
  const clip = base && base.clips[name];
  if (!clip) { SAMP.set(name, null); return null; }
  const ent = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.'), node = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
    if (FINGER.test(node)) continue;
    if (prop === 'quaternion' || (prop === 'position' && node === 'mixamorigHips')) ent.push({ node, prop, it: t.createInterpolant() });
  }
  s = { ent, dur: clip.duration };
  SAMP.set(name, s);
  return s;
}
function blendClip(ath, s, t, w, only) {
  if (!s || w <= 0.001) return;
  const B = ath.rig.bones;
  t = ((t % s.dur) + s.dur) % s.dur;
  for (const e of s.ent) {
    const b = B[e.node]; if (!b) continue;
    if (only && !only(e.node)) continue;
    const r = e.it.evaluate(t);
    if (e.prop === 'quaternion') { _q.fromArray(r); if (w >= 0.999) b.quaternion.copy(_q); else b.quaternion.slerp(_q, w); }
    else { _a.fromArray(r); b.position.lerp(_a, w); }
  }
}

// ---------------------------------------------------------------- 骨を世界の向きで回す
function rotW(bone, q) {   // 世界での回転 q を骨に足す(骨の付け根まわり)
  bone.parent.getWorldQuaternion(_qp);
  _qw.copy(_qp).invert().multiply(q).multiply(_qp);
  bone.quaternion.premultiply(_qw);
}
function setWQ(bone, qw) { bone.parent.getWorldQuaternion(_qp); bone.quaternion.copy(_qp.invert().multiply(qw)); }
function wq(bone, out) { return bone.getWorldQuaternion(out); }
function wp(bone, out) { return bone.getWorldPosition(out); }
// 2 本の骨の IK: 付け根 a・中 b・先 c を、先が target に来るよう回す。pole は曲がる向きの目安の点。
function ik2(up, mid, end, target, pole) {
  const A = wp(up, new THREE.Vector3()), Bp = wp(mid, new THREE.Vector3()), C = wp(end, new THREE.Vector3());
  const l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C);
  const T = target.clone().sub(A); let lt = T.length();
  lt = clampN(lt, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const d = T.normalize();
  const cosA = clampN((l1 * l1 + lt * lt - l2 * l2) / (2 * l1 * lt), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const pv = pole.clone().sub(A); pv.addScaledVector(d, -pv.dot(d));
  if (pv.lengthSq() < 1e-8) { pv.copy(Bp).sub(A); pv.addScaledVector(d, -pv.dot(d)); }
  pv.normalize();
  const Bw = A.clone().addScaledVector(d, l1 * cosA).addScaledVector(pv, l1 * sinA);
  _q.setFromUnitVectors(_a.copy(Bp).sub(A).normalize(), _b.copy(Bw).sub(A).normalize());
  rotW(up, _q); up.updateMatrixWorld(true);
  const B2 = wp(mid, new THREE.Vector3()), C2 = wp(end, new THREE.Vector3());
  const Tw = A.clone().addScaledVector(d, lt);
  _q.setFromUnitVectors(_a.copy(C2).sub(B2).normalize(), _b.copy(Tw).sub(B2).normalize());
  rotW(mid, _q); mid.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- バットの見た目(上の手に付けた固い形。手の中を滑らせる)
function makeProxy(ath, lh) {
  const s = st(ath);
  const key = lh ? 'L' : 'R';
  s.proxy = s.proxy || {};
  if (s.proxy[key] !== undefined) return s.proxy[key];
  const src = (lh ? ath.parts.BatL : ath.parts.Bat).find((m) => m.isSkinnedMesh);
  if (!src) { s.proxy[key] = null; return null; }
  const g = src.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pa = g.attributes.position, tally = {};
  for (let i = 0; i < pa.count; i++) for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > 0) { const b = si.getComponent(i, c); tally[b] = (tally[b] || 0) + w; } }
  const bi = +Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
  const M = new THREE.Matrix4().multiplyMatrices(src.skeleton.boneInverses[bi], src.bindMatrix);
  const geo = noRand(() => new THREE.BufferGeometry());
  geo.setAttribute('position', g.attributes.position.clone()); if (g.attributes.normal) geo.setAttribute('normal', g.attributes.normal.clone());
  if (g.index) geo.setIndex(g.index.clone());
  geo.applyMatrix4(M);
  // 長い向き(主軸)と、太い端(先)・細い端(グリップ)
  const P = [], C = new THREE.Vector3();
  for (let i = 0; i < geo.attributes.position.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(geo.attributes.position, i); P.push(v); C.add(v); }
  C.multiplyScalar(1 / P.length);
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of P) { const d = [p.x - C.x, p.y - C.y, p.z - C.z]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cov[a][b] += d[a] * d[b]; }
  let e = new THREE.Vector3(1, 0.3, 0.2).normalize();
  for (let k = 0; k < 60; k++) e = new THREE.Vector3(cov[0][0] * e.x + cov[0][1] * e.y + cov[0][2] * e.z, cov[1][0] * e.x + cov[1][1] * e.y + cov[1][2] * e.z, cov[2][0] * e.x + cov[2][1] * e.y + cov[2][2] * e.z).normalize();
  let lo = 1e9, hi = -1e9; for (const p of P) { const t = _a.copy(p).sub(C).dot(e); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const rad = (end) => { let r = 0, n = 0; for (const p of P) { const t = _a.copy(p).sub(C).dot(e); if (Math.abs(t - end) < (hi - lo) * 0.2) { r += _a.addScaledVector(e, -t).length(); n++; } } return n ? r / n : 0; };
  if (rad(lo) > rad(hi)) { e.negate(); const t = lo; lo = -hi; hi = -t; }
  // 手首(骨の元)に一番近い軸の上の点 = 握る所
  const c0 = C.clone().addScaledVector(e, -C.dot(e));
  const knobD = c0.clone().sub(C).dot(e) - lo;   // 握る所がグリップの端から何 m か
  const mesh = noRand(() => new THREE.Mesh(geo, src.material)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'buntBat';
  const bone = src.skeleton.bones[bi]; bone.add(mesh);
  s.proxy[key] = { mesh, bone, e, c0, knobD, len: hi - lo, src };
  return s.proxy[key];
}
// 置いたバット(打者が消えた後も地面に残す。次の場面の初めに消す)
function dropBat(ath, P, tcRel, tDrop) {
  const s = st(ath);
  const host = BV.host; if (!host || !s.heldW || s.heldFor !== BV.playId) return;
  if (!s.drop) { s.drop = noRand(() => new THREE.Mesh(P.mesh.geometry, P.mesh.material)); s.drop.castShadow = true; s.drop.matrixAutoUpdate = false; s.drop.frustumCulled = false; s.drop.name = 'buntBatDrop'; host.add(s.drop); }
  if (s.dropFor !== BV.playId) {   // 手を離した時の形(最後に握っていたこま)から
    s.drop.parent.updateMatrixWorld(true);
    s.drop0 = new THREE.Matrix4().copy(s.drop.parent.matrixWorld).invert().multiply(s.heldW);
    // 落ちた後: 先を少し投手の側へ、水平に寝かせる
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); s.drop0.decompose(pos, q, sc);
    const ax = P.e.clone().applyQuaternion(q); ax.y = 0; if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); ax.normalize();
    const qf = new THREE.Quaternion().setFromUnitVectors(P.e.clone().applyQuaternion(q).normalize(), ax).multiply(q);
    const mid = P.c0.clone().addScaledVector(P.e, -P.knobD + P.len * 0.5);   // バットの真ん中(形の中の点)
    const midW0 = mid.clone().applyQuaternion(q).add(pos);
    s.dropA = { pos, q, qf, sc, mid, midW0, ax };
    s.dropFor = BV.playId;
  }
  const D = s.dropA, t = Math.max(0, tcRel - tDrop);
  const fallT = Math.sqrt(Math.max(0.02, (D.midW0.y - 0.035)) / 4.9);
  const k = Math.min(1, t / fallT), k2 = sm(k);
  const qq = _q.copy(D.q).slerp(D.qf, k2);
  // 真ん中の点が落ちる(手を離した所から、少し前へ)
  const mw = _a.copy(D.midW0).addScaledVector(D.ax, 0.12 * k2);
  mw.y = k < 1 ? D.midW0.y - 4.9 * t * t : 0.035;
  const p = _b.copy(D.mid).applyQuaternion(qq).negate().add(mw);
  s.drop.matrix.compose(p, qq, D.sc); s.drop.matrixWorldNeedsUpdate = true;
  s.drop.visible = true;
}
export function buntHideDrop(ath) { const s = ath && ath._bn; if (s && s.drop) s.drop.visible = false; }

// ---------------------------------------------------------------- 時刻の形(右打ちの角度。左打ちは向きを鏡)
const T_PIV0 = -1.05, T_PIV1 = -0.62;   // 回る(投手の足が上がる頃)
// 打者の 1 こま(tc = 打つ時刻からの秒)
function batterPose(ath, base, tc) {
  const s = st(ath), B = ath.rig.bones, lh = BV.lh, sx = lh ? -1 : 1;
  const root = ath.root;
  root.updateMatrixWorld(true);
  const toW = (x, y, z, out) => out.set(x * sx, y, z).applyMatrix4(root.matrixWorld);   // 右打ちの座標(前 = -z = 本塁の上・-x = 投手)→ 世界
  const dirW = (x, y, z, out) => { const n = Math.hypot(x, y, z); return n < 1e-9 ? out.set(0, 0, 0) : out.set(x * sx, y, z).transformDirection(root.matrixWorld).multiplyScalar(n); };   // transformDirection は長さ 1 にするので戻す
  const PM = root.parent.matrixWorld;   // 守備の座標(本塁 = 原点。defense.js の位置)→ 世界
  const Dw = (v) => v.applyMatrix4(PM);
  const L = bodyBones(ath);
  // ---- 元の形: 構えの形(場面の前のこま)。無ければ前の動きのまま
  if (s.hasSt) load(L, s.stQ, s.stP);
  ath.rig.inner.updateMatrixWorld(true);
  const piv = sm((tc - T_PIV0) / (T_PIV1 - T_PIV0));
  const tRun = BV.runStart;                 // 走り出す時刻(右 0.35・左 0.22 秒)
  const tRel = tRun - 0.04;                 // バットを離す
  const after = sm((tc - 0.06) / Math.max(0.1, tRel - 0.06));   // 当てた後、一塁へ向き直る
  const runW = sm((tc - (tRel - 0.1)) / 0.36);              // 走りの形へ
  // 一塁・投手の向き(根っこから見た角度、+ = 投手の側へ回る)
  const yawTo = (wx, wz) => { const v = Dw(_a.set(wx, 0, wz)).applyMatrix4(_m.copy(root.matrixWorld).invert()); return Math.atan2(-v.x * sx, -v.z); };
  const yP = yawTo(0, -18.4), y1 = BV.first ? yawTo(BV.first.x, BV.first.z) : 45 * D2R;
  // ---- 走り(当てた後): 走りの動きを前傾で重ねる(歩幅は走り出しほど小さく)
  if (runW > 0) {
    const sR = sampler(base, 'run_fast');
    const ph = Math.max(0, tc - tRel) * (1.7 + Math.min(0.5, Math.max(0, tc - tRel)) * 0.6);
    blendClip(ath, sR, ph * 0.5 + 0.06, runW);
    ath.rig.inner.updateMatrixWorld(true);
  }
  const hips = B.pelvis, sp = [B.spine_01, B.spine_02, B.spine_03];
  // 当たる所(世界の p0。左打ちでも同じ所)を右打ちの座標で。遠い時(左打ち)は、回りながら本塁の側へ少し寄る(見た目の入れ物だけ)
  const C = Dw(new THREE.Vector3(-0.25, 0.95, -0.55)).applyMatrix4(_m.copy(root.matrixWorld).invert()); C.x *= sx;
  const shift0 = clampN(-C.z - 0.62, 0, 0.25), shift = shift0 * piv * (1 - after);
  if (shift > 1e-4) { ath.rig.model.position.set(0, 0, -shift); ath.rig.model.updateMatrixWorld(true); }
  // ---- 腰: 落とす・回す
  const drop0 = 0.08 * piv + 0.06 * sm((tc + 0.42) / 0.38);   // 構え → 回って 8 cm → 球に合わせて膝でさらに 6 cm
  const dropC = 0.14;                                          // 当たる時の落とし(この高さでバットが球に合う)
  const dropRun = 0.12 - 0.06 * sm((tc - tRel) / 0.7);   // 走り出しは低く、だんだん起きる
  const drop = lerp(drop0, dropRun, runW);
  const yawHips = lerp(piv * yP * 0.5, y1, Math.max(after, runW));
  const yawChest = lerp(piv * yP * 0.32, 0, Math.max(after, runW));   // 胸は腰より先へ(合わせて 8 割)
  const lean = lerp(piv * 14, 26 - 12 * sm((tc - tRel) / 0.8), runW) * D2R;
  {
    const hp = wp(hips, _c); hp.y -= drop; hp.add(dirW(0.05 * piv * (1 - runW), 0, 0, _g));   // 腰を少し後ろへ(バットと体の間にゆとり)
    hips.position.copy(hips.parent.worldToLocal(hp.clone()));
    _q.setFromAxisAngle(UP, yawHips * sx); rotW(hips, _q);
    hips.updateMatrixWorld(true);
  }
  {
    const fwd = dirW(-Math.sin(yawHips + yawChest), 0, -Math.cos(yawHips + yawChest), _d).normalize();
    const ax = _e.crossVectors(UP, fwd).normalize();
    for (let i = 0; i < 3; i++) {
      _q.setFromAxisAngle(UP, yawChest / 3 * sx); rotW(sp[i], _q);
      _q.setFromAxisAngle(ax, lean / 3); rotW(sp[i], _q);
    }
    hips.updateMatrixWorld(true);
    // 肩の線を水平に近く(構えの横の傾きが、回した後に残らないように)
    const sl = wp(B.upperarm_l, new THREE.Vector3()), sr = wp(B.upperarm_r, new THREE.Vector3());
    const line = sl.sub(sr); const tilt = Math.atan2(line.y, Math.hypot(line.x, line.z));
    const cf = _f.crossVectors(UP, line.setY(0).normalize()).normalize();   // 胸の前(左肩 − 右肩 と上から)
    const kL = 0.8 * (1 - runW);
    _q.setFromAxisAngle(cf, tilt * kL * 0.5); rotW(sp[1], _q); sp[1].updateMatrixWorld(true);
    _q.setFromAxisAngle(cf, tilt * kL * 0.5); rotW(sp[2], _q); sp[2].updateMatrixWorld(true);
  }
  // ---- 脚: 足は構えの所に置いたまま、母指球で回る(後ろ足は大きく)。走りに入ったら脚は走りの形
  const legW = 1 - runW;
  if (legW > 0.001 && s.hasSt) {
    for (const side of ['l', 'r']) {
      const front = (side === 'l') !== lh;   // 右打ちの前足は左
      const fy = (front ? 0.55 : 0.85) * yawHips * sx;
      const th = B['thigh_' + side], ca = B['calf_' + side], ft = B['foot_' + side], ball = B['ball_' + side];
      const st0 = s.feet && s.feet[side]; if (!st0) continue;
      // 構えの時の足首・母指球(世界)から、母指球まわりに回した足首
      const sh = dirW(0, 0, -shift, _g);
      const toe = _a.copy(st0.ball).add(sh), ank = _b.copy(st0.ank).add(sh).sub(toe).applyAxisAngle(UP, fy).add(toe);
      if (!front) ank.y += 0.035 * piv;   // 後ろ足のかかとが少し上がる
      const pre = []; for (const b of [th, ca, ft]) pre.push(b.quaternion.clone());
      const hipP = wp(th, _c); const fdir = _d.copy(st0.ball).sub(st0.ank).setY(0).applyAxisAngle(UP, fy).normalize();
      const pole = _e.copy(hipP).add(ank).multiplyScalar(0.5).addScaledVector(fdir, 0.6);
      ik2(th, ca, ft, ank, pole);
      _q.setFromAxisAngle(UP, fy); _q2.copy(_q).multiply(st0.fq); setWQ(ft, _q2); ft.updateMatrixWorld(true);
      if (legW < 0.999) { [th, ca, ft].forEach((b, i) => b.quaternion.slerp(pre[i], 1 - legW)); th.updateMatrixWorld(true); }
    }
  }
  // ---- 頭: 投手の手 → 来る球 → 転がった球 → 一塁
  {
    let tg;
    if (tc < -0.45) tg = _f.set(-0.18, 1.81, -17.46);
    else if (tc < 0.02) { const k = clampN((tc + 0.45) / 0.45, 0, 1); tg = _f.set(-0.18 * (1 - k) + (-0.25) * k * 0, 1.81 - 0.91 * k + Math.sin(k * Math.PI) * 0.15, -17.46 + 16.91 * k); }
    else tg = BV.ball ? _f.copy(BV.ball) : _f.set(-0.25, 0.3, -3);
    if (tc > 0.02 && BV.first) { const k = sm((tc - tRel + 0.1) / 0.3); tg.lerp(_g.set(BV.first.x, 1.0, BV.first.z), k); }
    aimHead(ath, s, Dw(tg));
  }
  // ---- バットと腕
  const P = makeProxy(ath, lh);
  const top = lh ? 'l' : 'r', bot = lh ? 'r' : 'l';
  if (P && s.hasSt && tc < tRel) {
    // 当たる所(世界の p0)から、バットの形を決める。右打ちの座標で
    const axL = new THREE.Vector3(-0.12, 0.15, -1).normalize();     // 本塁の上へ・先を少し上げる・少し投手の側へ
    const give = 0.055 * sm((tc + 0.05) / 0.09) * (1 - 0.4 * sm((tc - 0.05) / 0.2));   // 当たる瞬間に少し引く
    const C2 = C.clone(); C2.x += give; C2.y += dropC - drop0;   // 腕の形はそのまま、膝で高さを合わせる
    // 当てた後は、バットを下ろしながら体の前へ引く(置きに行く)
    if (after > 0) { C2.y -= 0.14 * after; C2.x += 0.1 * after; C2.z += 0.08 * after; axL.lerp(_b.set(0.05, -0.12, -1).normalize(), after).normalize(); }   // 当てた後: バットを少し下げて体の前へ引き、そこで手を離す
    const dC = clampN(0.62 + Math.max(0, -(C2.z + shift) - 0.62), 0.62, 0.74);   // 当たる所はグリップの端から 62 cm(上の手の先)。遠い時は先の方
    const K = C2.clone().addScaledVector(axL, -dC);
    const slide = 0.3 * sm((tc - T_PIV0 - 0.08) / 0.34);          // 上の手を芯の近くへ滑らせる
    const gTop = P.knobD + slide, gBot = 0.07;   // 上の手はグリップの端から 40 cm ほど(芯の手前)
    const toWv = (v, out) => toW(v.x, v.y, v.z, out);
    const axW = dirW(axL.x, axL.y, axL.z, new THREE.Vector3()).normalize();
    const Gt = toWv(K.clone().addScaledVector(axL, gTop), new THREE.Vector3());
    const Gb = toWv(K.clone().addScaledVector(axL, gBot), new THREE.Vector3());
    // 手の向き: 今の手の向きからバットの向きへ回す(上の手はバットに沿わせ、指を球の来る側から隠す)
    const hT = B['hand_' + top], hB = B['hand_' + bot];
    const QT0 = wq(hT, new THREE.Quaternion()), QB0 = wq(hB, new THREE.Quaternion());
    const eT = P.e.clone().applyQuaternion(QT0);
    const QTd = new THREE.Quaternion().setFromUnitVectors(eT, axW).multiply(QT0);
    const QBd = s.botGrip ? new THREE.Quaternion().setFromUnitVectors(s.botGrip.e.clone().applyQuaternion(QB0), axW).multiply(QB0) : QB0.clone();
    const QT = QT0.clone().slerp(QTd, piv), QB = QB0.clone().slerp(QBd, piv);
    // 手首の目標 = 握る所 − 手の中の握る所
    const wT = Gt.clone().sub(P.c0.clone().applyQuaternion(QTd));
    const wB = s.botGrip ? Gb.clone().sub(s.botGrip.c0.clone().applyQuaternion(QBd)) : Gb.clone();
    const curT = wp(hT, new THREE.Vector3()), curB = wp(hB, new THREE.Vector3());
    // 回る前(構え)から、なめらかに手を前へ(肩の高さを経て)
    const k = piv;
    const arc = Math.sin(k * Math.PI) * 0.08;
    const tT = curT.clone().lerp(wT, k); tT.y += arc;
    const tB = curB.clone().lerp(wB, k); tB.y += arc;
    for (const [side, tgt] of [[top, tT], [bot, tB]]) {
      const ua = B['upperarm_' + side], la = B['lowerarm_' + side], hd = B['hand_' + side];
      const sh = wp(ua, new THREE.Vector3()), el = wp(la, new THREE.Vector3());
      // 肘は下へ・少し外へ(体の横)
      const outS = (side === 'l') !== lh ? 1 : -1;   // 右打ちの左腕は体の +z の側
      const poleW = sh.clone().add(tgt).multiplyScalar(0.5).add(dirW(0.12, -0.5, 0.18 * outS, new THREE.Vector3()));
      ik2(ua, la, hd, tgt, el.lerp(poleW, k));
    }
    setWQ(hT, QT); hT.updateMatrixWorld(true);
    setWQ(hB, QB); hB.updateMatrixWorld(true);
    // バットを手の中で滑らせる(上の手が芯の近く)
    P.mesh.position.copy(P.e).multiplyScalar(-slide);
    P.mesh.visible = true;
    P.mesh.updateMatrixWorld(true); s.heldW = (s.heldW || new THREE.Matrix4()).copy(P.mesh.matrixWorld); s.heldFor = BV.playId; s.dropP = P;
    for (const m of ath.parts.Bat.concat(ath.parts.BatL, ath.parts.BatOld)) m.visible = false;
    s.hidBat = true;
    s.slide = slide;
  } else if (P) {
    P.mesh.visible = false;
    if (tc >= tRel) { for (const m of ath.parts.Bat.concat(ath.parts.BatL, ath.parts.BatOld)) m.visible = false; s.hidBat = true; }
  }
  // ---- 走り出し: 見た目の入れ物を打者走者の位置へ寄せる(走者に替わる所でずれない)
  if (BV.runPos && tc > tRun - 0.02) {
    const v = root.worldToLocal(Dw(_a.copy(BV.runPos))); v.y = 0;
    ath.rig.model.position.copy(v);
  }
  ath.rig.inner.updateMatrixWorld(true);
}
// 頭: 首 4 割・頭 6 割で目標へ向ける(左右は世界の上まわり、上下は顔の横の軸まわり)。顔の前は構えの時に投手を見ている形から測る
function aimHead(ath, s, tg) {
  const B = ath.rig.bones, H = B.Head, N = B.neck_01; if (!H || !N || !s.headF) return;
  H.updateMatrixWorld(true);
  const hp = wp(H, _b);
  const f = s.headF.clone().applyQuaternion(wq(H, _q2));
  const want = _c.copy(tg).sub(hp).normalize();
  const yaw = Math.atan2(want.x, want.z) - Math.atan2(f.x, f.z);
  const yw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const lim = 75 * D2R;
  const yc = clampN(yw, -lim, lim);
  _q.setFromAxisAngle(UP, yc * 0.4); rotW(N, _q); N.updateMatrixWorld(true);
  _q.setFromAxisAngle(UP, yc * 0.6); rotW(H, _q); H.updateMatrixWorld(true);
  const f2 = s.headF.clone().applyQuaternion(wq(H, _q2));
  const pitch = Math.asin(clampN(want.y, -1, 1)) - Math.asin(clampN(f2.y, -1, 1));
  const side = _d.crossVectors(f2, UP).normalize();
  _q.setFromAxisAngle(side, clampN(pitch, -40 * D2R, 30 * D2R) * 0.85); rotW(H, _q); H.updateMatrixWorld(true);   // side = 前 × 上: + で顔が上を向く
  // 首の傾き(耳が肩へ倒れる)を戻す: 両目を水平に近く(8 割)
  if (s.headU) {
    const qh = wq(H, _q2), f3 = s.headF.clone().applyQuaternion(qh), u = s.headU.clone().applyQuaternion(qh);
    const want = UP.clone().addScaledVector(f3, -UP.dot(f3)).normalize();
    u.addScaledVector(f3, -u.dot(f3)).normalize();
    const ang = Math.atan2(_e.crossVectors(u, want).dot(f3), u.dot(want));
    _q.setFromAxisAngle(f3, ang * 0.8); rotW(H, _q); H.updateMatrixWorld(true);
  }
}
// 構えの形を覚える(場面の前のこま)。足の位置・下の手の握り・顔の前の向きも
function rememberStance(ath, base, lh) {
  const s = st(ath), B = ath.rig.bones, L = bodyBones(ath);
  // 構えの動き(bat_stance・左は _lh)の初めの形。前の動きの形はこの後で戻す
  save(L, s.tmpQ, s.tmpP);
  // 動きの絵に無い骨(根っこなど)は作った時の形に(前の動きの値を残さない)
  if (!s.restQ) {
    const src = {}; base.scene.traverse((o) => { if (o.isBone) src[o.name] = o; });
    s.restQ = new Float64Array(L.length * 4); s.restP = new Float64Array(L.length * 3);
    const tmpL = L.map((b) => src[b.name] || b); save(tmpL, s.restQ, s.restP);
  }
  load(L, s.restQ, s.restP);
  blendClip(ath, sampler(base, lh ? 'bat_stance_lh' : 'bat_stance'), 0, 1);
  save(L, s.stQ, s.stP); s.hasSt = true;
  ath.rig.inner.updateMatrixWorld(true);
  s.feet = {};
  for (const side of ['l', 'r']) s.feet[side] = { ank: wp(B['foot_' + side], new THREE.Vector3()), ball: wp(B['ball_' + side], new THREE.Vector3()), fq: wq(B['foot_' + side], new THREE.Quaternion()) };
  // 構えでは顔は投手を見ている: 頭の骨から見た「前」
  const H = B.Head;
  if (H && !s.headF) {
    // 顔の前: 作った時の形(T の姿勢)では体の前 = 模型の +Z。頭の骨から見たその向き
    const body = ath.parts.Body.find((m) => m.isSkinnedMesh), sk = body && body.skeleton, i = sk ? sk.bones.indexOf(H) : -1;
    if (i >= 0) {
      const qb = new THREE.Quaternion(), qm = new THREE.Quaternion(), tv = new THREE.Vector3(), sv = new THREE.Vector3();
      new THREE.Matrix4().copy(sk.boneInverses[i]).invert().decompose(tv, qb, sv);
      body.bindMatrix.decompose(tv, qm, sv);
      const iq = qb.clone().invert();
      s.headF = new THREE.Vector3(0, 0, 1).applyQuaternion(qm).applyQuaternion(iq).normalize();
      s.headU = new THREE.Vector3(0, 1, 0).applyQuaternion(qm).applyQuaternion(iq).normalize();
    }
  }
  // 下の手の握り: 構えのバットの軸を、下の手から見た向きと点で
  const P = makeProxy(ath, lh);
  if (P) {
    const bot = B['hand_' + (lh ? 'r' : 'l')];
    P.bone.updateMatrixWorld(true);
    const qT = wq(P.bone, new THREE.Quaternion()), pT = wp(P.bone, new THREE.Vector3());
    const axW = P.e.clone().applyQuaternion(qT), c0W = P.c0.clone().applyQuaternion(qT).add(pT);
    const qB = wq(bot, new THREE.Quaternion()), pB = wp(bot, new THREE.Vector3());
    const iq = qB.clone().invert();
    // 下の手首に一番近い軸の上の点
    const t = pB.clone().sub(c0W).dot(axW); const near = c0W.clone().addScaledVector(axW, t);
    s.botGrip = { e: axW.clone().applyQuaternion(iq), c0: near.sub(pB).applyQuaternion(iq) };
  }
  s.stLh = lh; s.stRoot = ath.root.position.clone();
  load(L, s.tmpQ, s.tmpP); ath.rig.inner.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- 打者走者(走者に替わった後の最初の 0.6 秒)
function runnerPose(ath, base, tc) {
  const tRel = BV.runStart - 0.04;
  const w = 1 - sm((tc - 0.8) / 0.4);
  if (w <= 0.001) return;
  const s = st(ath), L = bodyBones(ath), sb = BV.batter && BV.batter._bn;
  if (sb && sb.hasSt && sb.list && sb.list.length === L.length) load(L, sb.stQ, sb.stP);
  const sR = sampler(base, 'run_fast');
  const ph = Math.max(0, tc - tRel) * (1.7 + Math.min(0.5, Math.max(0, tc - tRel)) * 0.6);
  blendClip(ath, sR, ph * 0.5 + 0.06, 1);
  const B = ath.rig.bones; ath.rig.inner.updateMatrixWorld(true);
  const hips = B.pelvis, hp = wp(hips, _c); hp.y -= 0.12 - 0.06 * sm((tc - tRel) / 0.7); hips.position.copy(hips.parent.worldToLocal(hp.clone()));
  hips.updateMatrixWorld(true);
  const lean = (26 - 12 * sm((tc - tRel) / 0.8)) * D2R;
  ath.root.updateMatrixWorld(true);
  const fwd = _d.set(0, 0, -1).transformDirection(ath.root.matrixWorld); fwd.y = 0; fwd.normalize();
  const ax = _e.crossVectors(UP, fwd).normalize();
  for (const b of [B.spine_01, B.spine_02, B.spine_03]) { _q.setFromAxisAngle(ax, lean / 3); rotW(b, _q); }
  // 前の走りの動きへ戻す(w が 1 → 0)
  if (w < 0.999) for (let i = 0; i < L.length; i++) { _q.set(s.legQ[i * 4], s.legQ[i * 4 + 1], s.legQ[i * 4 + 2], s.legQ[i * 4 + 3]); L[i].quaternion.slerp(_q, 1 - w); _a.set(s.legP[i * 3], s.legP[i * 3 + 1], s.legP[i * 3 + 2]); L[i].position.lerp(_a, 1 - w); }
  ath.rig.inner.updateMatrixWorld(true);
}

// athletes.js の _update の終わりに呼ぶ(前の動きを流し終えた後)
export function buntApply(ath, spec, base) {
  if (!ath.rig) return;
  const s = st(ath), L = bodyBones(ath);
  const isBat = ath === BV.batter, isRun = ath === BV.runner && BV.on;
  if (isBat && ath.kind === 'bat') { if (s.hidBat) { ath.parts[ath.batShown].forEach((m) => (m.visible = true)); s.hidBat = false; } if (s.proxy) for (const k in s.proxy) if (s.proxy[k]) s.proxy[k].mesh.visible = false; return; }
  const bunt = isBat && BV.on && ath.kind === 'swing' && ath.popt && ath.popt.course === 'bunt';
  if (!bunt && !(isRun && BV.tc >= 0.5 && BV.tc < 1.25)) {
    if (s.hidBat) { ath.parts[ath.batShown].forEach((m) => (m.visible = true)); s.hidBat = false; }
    if (s.proxy) for (const k in s.proxy) if (s.proxy[k]) s.proxy[k].mesh.visible = false;
    return;
  }
  save(L, s.legQ, s.legP); s.applied = true;
  if (bunt) { if (!s.hasSt || s.stLh !== BV.lh || !s.stRoot.equals(ath.root.position)) rememberStance(ath, base, BV.lh); batterPose(ath, base, BV.tc); }
  else runnerPose(ath, base, BV.tc);
}

// defense.js が毎こま呼ぶ(ゲームの値は読むだけ): 見た目の写し BV を入れ、置いたバットを進める
let lastPl = null;
export function buntFrame(d) {
  if (!BUNTANIM) return;
  const pl = d.play;
  if (pl !== lastPl) { lastPl = pl; BV.playId++; }
  BV.batter = d.batter; BV.host = d.batter && d.batter.root.parent;
  BV.on = !!(pl && d.kind === 'game' && pl.swingCourse === 'bunt');
  BV.lh = !!(d.g && d.g.hand === 'L');
  BV.tc = pl ? pl.t - pl.contactT : -9;
  const br = d.batterRunner;
  BV.runner = br ? br.fig : null;
  BV.runStart = br && br.startAt != null && pl && pl.phase !== 'pre' ? br.startAt - pl.contactT : BV.lh ? 0.22 : 0.35;
  BV.runPos = BV.on && br && pl.phase !== 'pre' && !br.out ? d.runnerPos(br) : null;
  BV.ball = BV.on && d.ballPos ? (BV.ball || new THREE.Vector3()).copy(d.ballPos) : null;
  BV.first = BV.first || new THREE.Vector3(19.07, 0, -19.4);
  // 置いたバット: この場面でバントを離した後だけ
  const s = d.batter && d.batter._bn;
  if (s && s.drop) s.drop.visible = false;
  if (s && BV.on && s.dropP && s.heldFor === BV.playId && BV.tc >= BV.runStart - 0.04) dropBat(d.batter, s.dropP, BV.tc, BV.runStart - 0.04);
}
