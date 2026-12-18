// 12/8 throwstep1217 持ち主「選手の動作ボール投げるモーションもっとリアルにしてください 踏み込みがある感じというか」:
// 自動の野手の送球に、踏み込み(投げる手と逆の左足を投げる方へ踏み出す)・後ろ足から前足への体重移動・腰が先に回って肩が続く・投げ終わりに後ろ足が前へ出る、を足す。
// 距離で大きさを変える(外野の返球はクロウホップの大きな踏み込み、内野の遠い送球は中くらい、近い送球は小さく素早く)。捕手の二塁送球は、しゃがんだ形から立ち上がって小さく踏み込む。
// 見た目だけ: throwfix.js が送球の動きを重ねた後に、腰の骨の位置と向き・背骨のひねり・脚の骨を上書きし、次のこまの前に戻す(stepUndo)。
// 根っこ(root)・位置・向き・タイマー・乱数(Math.random も)には書かない。球を放す時刻・速さ・行き先はゲームが決めたまま(ここは時刻を読むだけ)。
// 足は地面に置いた所から動かさない(脚は 2 本の骨の IK で、足首を置いた所へ合わせる)。足の裏は体の元の形(バインド)の平らな向きから、つま先の向きだけ回す。
// ?nothrowstep=1 で前のまま(12/7 の throwfix のまま)。一塁ベースの近く(3 m)は throwfix と同じく脚を触らない(一塁の足の判定のため)→ この層はまるごと使わない。
import * as THREE from 'three';

export const THROWSTEP = !(typeof location !== 'undefined' && /[?&]nothrowstep=1/.test(location.search));

const D2R = Math.PI / 180;
const DBG = typeof location !== 'undefined' && /[?&]tsdbg=1/.test(location.search);
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clampN(x, 0, 1); return x * x * (3 - 2 * x); };
const ease = (x) => { x = clampN(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };   // 足の運び(始めと終わりが止まる)

// 形の型(右投げ。全員右投げ)。時刻は「放す時刻からの秒」(τ)で、Dn 秒より前の時刻は使える時間に合わせて縮める。
// 足の所は根っこの所から [前(投げる向き), 右] の m。yaw はつま先の向き(度、投げる向きから右へ)。lift は足を上げる高さ。
//   heel: 後ろ足(右)が投げる時につま先で回る([始め, 終わり], 傾き度, つま先の向き)
// hips: [τ, 前, 右, 高さの差]、pel: 腰の向き・sho: 肩の向き(度。90 = 体の正面が右 = 左肩が投げる先を向く閉じた形、0 = 投げる先を向く、負 = 投げ終わりで左へ回り切る)
// 最初の点(null)は、この層が始まった時の形(捕った形)のまま。
export const PLANS = {
  // 内野の遠い送球(遊撃・三塁から一塁、中継の送球など): 右足を体の後ろへ入れ替え、左足を 0.7 m ほど踏み出す
  inf: {
    Dn: 0.55, post: 0.85,
    R: [{ a: -0.50, b: -0.34, to: [-0.24, 0.14], yaw: 85, lift: 0.06 }, { a: 0.10, b: 0.36, to: [0.24, 0.21], yaw: -5, lift: 0.15 }, { a: 0.56, b: 0.72, to: [-0.02, 0.12], yaw: 10, lift: 0.05 }],
    L: [{ a: -0.31, b: -0.10, to: [0.46, -0.04], yaw: 30, lift: 0.14 }, { a: 0.44, b: 0.60, to: [0.04, -0.12], yaw: 5, lift: 0.05 }],
    heel: [-0.10, 0.10, 38, 40],
    hips: [[-0.50], [-0.34, -0.12, 0.06, -0.03], [-0.18, -0.09, 0.04, -0.05], [-0.08, 0.01, 0.0, -0.08], [0.0, 0.11, -0.02, -0.07], [0.12, 0.19, 0.0, -0.05], [0.36, 0.22, 0.05, -0.02], [0.55, 0.13, 0.02, -0.01], [0.75, 0.0, 0.0, 0]],
    pel: [[-0.50], [-0.34, 80], [-0.10, 72], [0.0, 10], [0.12, -25], [0.35, -40], [0.75, 0]],
    sho: [[-0.50], [-0.30, 95], [-0.06, 88], [0.02, 5], [0.14, -40], [0.40, -50], [0.75, 0]],
  },
  // 中継(外野からの球を受けて、グラブの側へ回って投げる): 形は内野の遠い送球と同じ
  relay: null,
  // 内野の近い送球(二塁から一塁など 20 m まで): 小さく素早い踏み込み
  snap: {
    Dn: 0.40, post: 0.65,
    R: [{ a: -0.36, b: -0.24, to: [-0.10, 0.15], yaw: 80, lift: 0.05 }, { a: 0.08, b: 0.28, to: [0.10, 0.22], yaw: 0, lift: 0.10 }, { a: 0.42, b: 0.56, to: [-0.02, 0.12], yaw: 10, lift: 0.04 }],
    L: [{ a: -0.22, b: -0.07, to: [0.27, -0.03], yaw: 30, lift: 0.09 }, { a: 0.32, b: 0.46, to: [0.03, -0.12], yaw: 5, lift: 0.04 }],
    heel: [-0.06, 0.08, 30, 45],
    hips: [[-0.36], [-0.24, -0.06, 0.05, -0.03], [-0.07, 0.02, 0.0, -0.06], [0.0, 0.07, -0.01, -0.05], [0.28, 0.12, 0.04, -0.02], [0.58, 0.0, 0.0, 0]],
    pel: [[-0.36], [-0.24, 70], [-0.07, 62], [0.0, 8], [0.12, -25], [0.30, -30], [0.58, 0]],
    sho: [[-0.36], [-0.22, 85], [-0.05, 78], [0.02, 5], [0.14, -35], [0.32, -38], [0.58, 0]],
  },
  // 外野の返球: 捕った後に右足で小さく跳ねて(クロウホップ)体の後ろへ入れ、左足を 1 m ほど大きく踏み出して投げる。投げ終わりに右足が大きく前へ
  of: {
    Dn: 1.0, post: 1.05,
    R: [{ a: -0.80, b: -0.56, to: [-0.38, 0.10], yaw: 85, lift: 0.11 }, { a: 0.12, b: 0.44, to: [0.36, 0.22], yaw: -5, lift: 0.20 }, { a: 0.68, b: 0.86, to: [-0.02, 0.12], yaw: 10, lift: 0.06 }],
    L: [{ a: -0.68, b: -0.50, to: [0.06, -0.08], yaw: 40, lift: 0.08 }, { a: -0.40, b: -0.12, to: [0.64, -0.05], yaw: 30, lift: 0.18 }, { a: 0.54, b: 0.72, to: [0.06, -0.12], yaw: 5, lift: 0.06 }],
    heel: [-0.12, 0.12, 42, 35],
    hips: [[-0.80], [-0.64, -0.18, 0.04, 0.03], [-0.50, -0.34, 0.07, -0.05], [-0.30, -0.30, 0.06, -0.06], [-0.10, -0.02, 0.0, -0.12], [0.0, 0.15, -0.02, -0.10], [0.14, 0.28, 0.0, -0.06], [0.44, 0.31, 0.06, -0.02], [0.68, 0.17, 0.02, -0.01], [0.92, 0.0, 0.0, 0]],
    pel: [[-0.80], [-0.55, 85], [-0.12, 75], [0.0, 8], [0.14, -30], [0.45, -42], [0.92, 0]],
    sho: [[-0.80], [-0.50, 98], [-0.08, 92], [0.02, 5], [0.16, -45], [0.50, -52], [0.92, 0]],
  },
  // 捕手の二塁送球: しゃがんだ形(throwfix が catcher_set を流す)から立ち上がり、右足を体の下へ小さく入れて、左足を小さく踏み出す
  catcher: {
    Dn: 0.62, post: 0.8, start: [[0.02, -0.27, -10], [-0.04, 0.27, 20]],   // しゃがんだ時の足(左・右)[前, 右, つま先の向き]
    R: [{ a: -0.50, b: -0.36, to: [0.02, 0.13], yaw: 85, lift: 0.06 }, { a: 0.08, b: 0.32, to: [0.28, 0.20], yaw: 0, lift: 0.12 }, { a: 0.50, b: 0.66, to: [-0.02, 0.12], yaw: 10, lift: 0.05 }],
    L: [{ a: -0.30, b: -0.09, to: [0.40, -0.06], yaw: 30, lift: 0.10 }, { a: 0.40, b: 0.56, to: [0.04, -0.12], yaw: 5, lift: 0.05 }],
    heel: [-0.08, 0.08, 32, 45],
    hips: [[-0.62], [-0.36, 0.00, 0.06, -0.03], [-0.10, 0.07, 0.0, -0.06], [0.0, 0.15, -0.02, -0.05], [0.32, 0.25, 0.04, -0.02], [0.50, 0.14, 0.02, -0.01], [0.70, 0.0, 0.0, 0]],
    pel: [[-0.62], [-0.36, 80], [-0.10, 70], [0.0, 8], [0.12, -25], [0.35, -35], [0.70, 0]],
    sho: [[-0.58], [-0.30, 95], [-0.05, 85], [0.02, 5], [0.14, -40], [0.40, -45], [0.70, 0]],
  },
};
PLANS.relay = { ...PLANS.inf, Dn: 0.6 };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _k = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _s = new THREE.Vector3();

// バインドの形(体の元の T の形)の足の向き・つま先までの長さ・足首の高さ(体の形の座標)。全員同じ体なので 1 回だけ
let BIND = null;
function bindOf(ath) {
  if (BIND) return BIND;
  const m = ath.parts && ath.parts.Body && ath.parts.Body.find((x) => x.isSkinnedMesh); if (!m) return null;
  const sk = m.skeleton, B = ath.rig.bones, out = {};
  for (const side of ['l', 'r']) {
    const fi = sk.bones.indexOf(B['foot_' + side]), bi = sk.bones.indexOf(B['ball_' + side]); if (fi < 0 || bi < 0) return null;
    const Mf = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[fi], m.bindMatrix).invert();
    const Mb = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[bi], m.bindMatrix).invert();
    const pf = new THREE.Vector3(), qf = new THREE.Quaternion(), sf = new THREE.Vector3(); Mf.decompose(pf, qf, sf);
    const pb = new THREE.Vector3().setFromMatrixPosition(Mb);
    out[side] = { q: qf, pf, pb };
  }
  BIND = { mesh: m.name, sides: out };
  return BIND;
}

// (τ, 値) の点を滑らかにつなぐ(Catmull-Rom、端は止まる)
function curve(keys, tau, col) {
  const n = keys.length;
  if (tau <= keys[0][0]) return keys[0][col];
  if (tau >= keys[n - 1][0]) return keys[n - 1][col];
  let i = 0; while (i < n - 2 && tau > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const s = (tau - k1[0]) / (k2[0] - k1[0] || 1);
  const p1 = k1[col], p2 = k2[col];
  const m1 = i === 0 ? 0 : ((p2 - k0[col]) / (k2[0] - k0[0] || 1)) * (k2[0] - k1[0]);
  const m2 = i + 2 >= n ? 0 : ((k3[col] - p1) / (k3[0] - k1[0] || 1)) * (k2[0] - k1[0]);
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * p1 + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * p2 + (s3 - s2) * m2;
}
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const yawOf = (x, z) => Math.atan2(x, z);

// 骨を世界の回り q だけ回す(親の向きで局所へ直す)
function rotWorld(bone, q) {
  bone.getWorldQuaternion(_qw); bone.parent.getWorldQuaternion(_qp);
  _qw.premultiply(q); _qp.invert(); bone.quaternion.copy(_qp.multiply(_qw)); bone.updateMatrixWorld(true);
}
function setWorldQ(bone, qWorld) {
  bone.parent.getWorldQuaternion(_qp); _qp.invert(); bone.quaternion.copy(_qp.multiply(qWorld)); bone.updateMatrixWorld(true);
}

function st(ath) { return ath._ts || (ath._ts = { saved: [], q: [], hp: new THREE.Vector3(), hips: null, V: null, on: false }); }
function save(s, b) { if (s.saved.indexOf(b) >= 0) return; s.saved.push(b); const i = s.saved.length - 1; (s.q[i] = s.q[i] || new THREE.Quaternion()).copy(b.quaternion); }
// 前の動きを流す前(throwfix の thrUndo の最初)に呼ぶ: この層で上書きした骨を戻す
export function stepUndo(ath) {
  const s = ath._ts; if (!s || !s.on) return;
  for (let i = s.saved.length - 1; i >= 0; i--) s.saved[i].quaternion.copy(s.q[i]);
  if (s.hips) s.hips.position.copy(s.hp);
  s.saved.length = 0; s.hips = null; s.on = false;
}

// 足の所(根っこの座標 [前, 右])・つま先の向き・つま先で回る傾きを、τ から決める
function footAt(F, tau, k, init, heel, tau0) {
  let p0 = init[0], r0 = init[1], y0 = init[2], lift = 0, s = 1, pitch = 0, done = 0;
  for (const st of F) {
    const a = st.a * (st.a < 0 ? k : 1), b = st.b * (st.b < 0 ? k : 1);
    // 最初の一歩の前は、置いたままつま先の付け根で少し回る(腰が回るのに足だけ残ってねじれないように)
    if (done === 0) { const pv = 0.6 * sm((Math.min(tau, a) - tau0) / Math.max(0.1, a - tau0)); y0 = y0 + (st.yaw - y0) * pv; }
    if (tau < a) break;
    if (tau >= b) { p0 = st.to[0]; r0 = st.to[1]; y0 = st.yaw; done++; continue; }
    s = (tau - a) / (b - a); const e = ease(s);
    const f = p0 + (st.to[0] - p0) * e, r = r0 + (st.to[1] - r0) * e, y = y0 + (st.yaw - y0) * sm(s * 1.3);
    return { f, r, yaw: y, lift: st.lift * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.05)), 0.6), pitch: 14 * Math.sin(Math.PI * s), swing: true };
  }
  if (heel && done === 1) {   // 後ろ足がつま先で回る(投げる時。最初の一歩で後ろへ置いた後、投げ終わりに前へ出すまで)
    const a = heel[0] * (heel[0] < 0 ? k : 1), b = heel[1];
    if (tau > a) { const h = sm((tau - a) / Math.max(0.05, b - a)); pitch = heel[2] * h; y0 = y0 + (heel[3] - y0) * h; }
  }
  return { f: p0, r: r0, yaw: y0, lift, pitch, swing: false };
}

// 2 本の骨の IK: 腿(A)・すね(B)・足首(C)を、足首が T に来るように。膝は pole の向きへ
function legIK(thigh, calf, foot, T, pole, w) {
  thigh.getWorldPosition(_a); calf.getWorldPosition(_b); foot.getWorldPosition(_c);
  const la = _a.distanceTo(_b), lb = _b.distanceTo(_c);
  _t.copy(T).sub(_a); let d = _t.length();
  const dmax = (la + lb) * 0.9995, dmin = Math.abs(la - lb) + 1e-3;
  d = clampN(d, dmin, dmax); _t.setLength(d);
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
  _u.copy(_t).normalize();
  _p.copy(pole).addScaledVector(_u, -pole.dot(_u)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1).addScaledVector(_u, -_u.z); _p.normalize();
  _k.copy(_a).addScaledVector(_u, x).addScaledVector(_p, h);   // 膝の所
  const q0t = thigh.quaternion.clone(), q0c = calf.quaternion.clone();
  // 腿を膝へ向ける
  _e.copy(_b).sub(_a).normalize(); _q.setFromUnitVectors(_e, _k.clone().sub(_a).normalize()); rotWorld(thigh, _q);
  // 膝の曲がる面を合わせる(腿の向きの回りにひねる)
  calf.getWorldPosition(_b); foot.getWorldPosition(_c);
  const ax = _b.clone().sub(_a).normalize();
  const cv = _c.clone().sub(_b); cv.addScaledVector(ax, -cv.dot(ax));
  const tv = _a.clone().add(_t).sub(_b); tv.addScaledVector(ax, -tv.dot(ax));
  if (cv.lengthSq() > 1e-6 && tv.lengthSq() > 1e-6) {
    cv.normalize(); tv.normalize();
    const ang = Math.atan2(ax.dot(cv.clone().cross(tv)), cv.dot(tv));
    _q.setFromAxisAngle(ax, ang); rotWorld(thigh, _q);
  }
  // すねを足首へ
  calf.getWorldPosition(_b); foot.getWorldPosition(_c);
  _e.copy(_c).sub(_b).normalize(); _q.setFromUnitVectors(_e, _a.clone().add(_t).sub(_b).normalize()); rotWorld(calf, _q);
  if (w < 0.999) { thigh.quaternion.copy(q0t.slerp(thigh.quaternion, w)); thigh.updateMatrixWorld(true); calf.quaternion.copy(q0c.slerp(calf.quaternion, w)); calf.updateMatrixWorld(true); }
}

// throwfix の thrApply の最後に呼ぶ。V = ath.thrVis、tau = 放す時刻からの秒、w = throwfix の効き具合
export function stepApply(ath, V, tau, w) {
  const s = st(ath);
  if (!THROWSTEP || !V || w <= 0.002 || V.legs === false || !ath.rig || !ath.rig.model.visible) { if (s.V && s.V !== V) s.V = null; return; }
  const plan = PLANS[V.prof]; if (!plan) return;
  const B = ath.rig.bones, hips = B.pelvis, bind = bindOf(ath);
  if (!hips || !bind || !B.thigh_l || !B.calf_l || !B.foot_l || !B.ball_l || !B.upperarm_l || !B.spine_02 || !B.spine_03) return;
  const mesh = ath.parts.Body.find((x) => x.isSkinnedMesh);
  ath.root.updateMatrixWorld(true);
  // 根っこの座標: 前 f(投げる向き)・右 r
  // 前 = 投げる先の向き(始まりで決めて変えない)。中継は捕る時に体が外野を向いているので、根っこの向きでなく投げる先から
  const R = ath.root, ox = R.position.x, oz = R.position.z, gy = R.position.y || 0;
  if (s.V !== V) {
    let dx = V.to ? V.to.x - ox : -Math.sin(R.rotation.y), dz = V.to ? V.to.z - oz : -Math.cos(R.rotation.y); const l = Math.hypot(dx, dz) || 1;
    if (!V.to || l < 0.5) { dx = -Math.sin(R.rotation.y); dz = -Math.cos(R.rotation.y); } else { dx /= l; dz /= l; }
    s.fx = dx; s.fz = dz;
  }
  const fx = s.fx, fz = s.fz, rx = -fz, rz = fx;
  const W = (f, r, y, out) => out.set(ox + fx * f + rx * r, y, oz + fz * f + rz * r);
  const toF = (v) => [(v.x - ox) * fx + (v.z - oz) * fz, (v.x - ox) * rx + (v.z - oz) * rz];
  // 体の大きさ(人ごとに体の大きさが違う)と足首の高さ・つま先までの長さ
  mesh.matrixWorld.decompose(_e, _q2, _s); const sc = _s.y;
  const ank = { l: bind.sides.l.pf.y * sc, r: bind.sides.r.pf.y * sc };
  const toeLen = { l: Math.hypot(bind.sides.l.pb.x - bind.sides.l.pf.x, bind.sides.l.pb.z - bind.sides.l.pf.z) * sc, r: Math.hypot(bind.sides.r.pb.x - bind.sides.r.pf.x, bind.sides.r.pb.z - bind.sides.r.pf.z) * sc };
  // 始まり: 今の形(捕った形)の足・腰を覚える
  if (s.V !== V) {
    s.V = V; s.init = {};
    for (const side of ['l', 'r']) {
      const fp = B['foot_' + side].getWorldPosition(new THREE.Vector3()), bp = B['ball_' + side].getWorldPosition(new THREE.Vector3());
      const [f, r] = toF(fp), [bf, br] = toF(bp);
      let yd = Math.atan2(br - r, bf - f) / D2R;   // つま先の向き(前から右へ、度)
      if (yd < -100) yd += 360;   // 後ろ向き(中継で外野を向いて捕った)は、グラブの側(左)へ回る向きで数える
      s.init[side] = plan.start ? plan.start[side === 'l' ? 0 : 1].slice() : [f, r, yd];
    }
    const hp = hips.getWorldPosition(new THREE.Vector3()); const [hf, hr] = toF(hp);
    s.hip0 = [hf, hr];
    s.pel0 = null; s.sho0 = null; s.tau0 = tau;
  }
  const A = Math.max(0.2, -(V.t0 != null ? V.t0 : -plan.Dn));
  const k = Math.min(1, A / plan.Dn);   // 使える時間が短い時は、放す前の時刻を縮める
  const sk = (t) => (t < 0 ? t * k : t);
  // 上書きする骨を覚える(throwfix の後の形)
  s.on = true; s.saved.length = 0;
  for (const n of ['pelvis', 'spine_02', 'spine_03', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']) save(s, B[n]);
  s.hips = hips; s.hp.copy(hips.position);
  // 足の前の形の向き(つま先で回す時に使う)
  // ---- 腰の位置
  const hk = plan.hips.map((x, i) => (i === 0 ? [sk(x[0]), s.hip0[0], s.hip0[1], 0] : [sk(x[0]), x[1], x[2], x[3]]));
  const hf = curve(hk, tau, 1), hr = curve(hk, tau, 2), hdy = curve(hk, tau, 3);
  hips.getWorldPosition(_e);
  W(hf, hr, _e.y + hdy, _t);
  _e.lerp(_t, w);
  hips.parent.updateMatrixWorld(true); hips.position.copy(hips.parent.worldToLocal(_e.clone())); hips.updateMatrixWorld(true);
  // ---- 腰の向き(左右の腿の付け根の線)
  const facing = (lb, rb) => { lb.getWorldPosition(_a); rb.getWorldPosition(_b); const dx = _b.x - _a.x, dz = _b.z - _a.z; return yawOf(dz, -dx); };   // 体の正面(右 → 左の線を 90 度回す)
  const desire = (deg) => { const th = deg * D2R; return yawOf(fx * Math.cos(th) + rx * Math.sin(th), fz * Math.cos(th) + rz * Math.sin(th)); };
  const relDeg = (psi) => { const f0 = yawOf(fx, fz); return -wrap(psi - f0) / D2R; };   // 前から右へ(度)
  const pk = plan.pel, shk = plan.sho;
  if (s.pel0 == null) { s.pel0 = relDeg(facing(B.thigh_l, B.thigh_r)); if (s.pel0 < -100) s.pel0 += 360; }
  const pkk = pk.map((x, i) => (i === 0 ? [sk(x[0]), s.pel0] : [sk(x[0]), x[1]]));
  const pd = curve(pkk, tau, 1);
  let dpsi = wrap(desire(pd) - facing(B.thigh_l, B.thigh_r));
  _q.setFromAxisAngle(UP, dpsi * w); rotWorld(hips, _q);
  // ---- 肩の向き(背骨の上 2 本でひねる)
  if (s.sho0 == null) { s.sho0 = relDeg(facing(B.upperarm_l, B.upperarm_r)); if (s.sho0 < -100) s.sho0 += 360; }
  const skk = shk.map((x, i) => (i === 0 ? [sk(x[0]), s.sho0] : [sk(x[0]), x[1]]));
  const sd = curve(skk, tau, 1);
  dpsi = wrap(desire(sd) - facing(B.upperarm_l, B.upperarm_r));
  _q.setFromAxisAngle(UP, dpsi * w * 0.5); rotWorld(B.spine_02, _q); rotWorld(B.spine_03, _q);
  // ---- 足: 置く所を決め、届かない時は腰を下げる
  const feet = {};
  for (const side of ['l', 'r']) {
    const fa = footAt(side === 'l' ? plan.L : plan.R, tau, k, s.init[side], side === 'r' ? plan.heel : null, s.tau0);
    const yawW = desire(fa.yaw);
    const tdx = Math.sin(yawW), tdz = Math.cos(yawW);
    const pit = fa.pitch * D2R, L = toeLen[side];
    // つま先で回る時は、つま先の付け根を支点に足首を上げる
    const T = W(fa.f, fa.r, gy + ank[side] + fa.lift, new THREE.Vector3());
    if (pit > 0 && !fa.swing) { T.x -= tdx * L * (1 - Math.cos(pit)) * -1; T.z -= tdz * L * (1 - Math.cos(pit)) * -1; T.y += L * Math.sin(pit); }
    feet[side] = { T, yawW, pit, tdx, tdz };
  }
  // 届かない時は腰を下げる(足が浮かないように)
  let drop = 0;
  for (const side of ['l', 'r']) {
    B['thigh_' + side].getWorldPosition(_a); B['calf_' + side].getWorldPosition(_b); B['foot_' + side].getWorldPosition(_c);
    const reach = (_a.distanceTo(_b) + _b.distanceTo(_c)) * 0.985, T = feet[side].T;
    const hz = Math.hypot(T.x - _a.x, T.z - _a.z), v = _a.y - T.y;
    if (hz < reach && Math.hypot(hz, v) > reach) drop = Math.max(drop, v - Math.sqrt(reach * reach - hz * hz));
  }
  if (drop > 0) { hips.getWorldPosition(_e); _e.y -= Math.min(0.25, drop) * w; hips.position.copy(hips.parent.worldToLocal(_e.clone())); hips.updateMatrixWorld(true); }
  // ---- 脚の IK と足の向き。足は始まりから置いた所に留める(効き具合は早く 1 に。腰・向きの効き具合 w とは別)
  const wl = Math.min(1, w * 3);
  if (DBG) s.dbg = { l: feet.l.T.toArray(), r: feet.r.T.toArray(), w, wl, tau };
  for (const side of ['l', 'r']) {
    const F = feet[side];
    const pole = new THREE.Vector3(F.tdx * 0.7 + fx * 0.3, 0, F.tdz * 0.7 + fz * 0.3).normalize();
    legIK(B['thigh_' + side], B['calf_' + side], B['foot_' + side], F.T, pole, wl);
    // 足の裏: バインドの平らな向きを、つま先の向きへ回し、つま先で回る時は前へ傾ける
    mesh.getWorldQuaternion(_q2);
    const bq = _q2.clone().multiply(bind.sides[side].q);
    const bt = bind.sides[side].pb.clone().sub(bind.sides[side].pf).applyQuaternion(_q2);
    _q.setFromAxisAngle(UP, wrap(F.yawW - yawOf(bt.x, bt.z))); bq.premultiply(_q);
    if (F.pit > 0) { _u.set(F.tdz, 0, -F.tdx); _q.setFromAxisAngle(_u, F.pit); bq.premultiply(_q); }
    B['foot_' + side].getWorldQuaternion(_qw);
    setWorldQ(B['foot_' + side], _qw.slerp(bq, wl));
  }
}
