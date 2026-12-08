// 12/7 夜 持ち主「腰を落とす動きは、手を膝に付く感じにならないか」: 投球と投球の間(プレーの外)の野手は、両手を膝の少し上について上体を前に傾けて休む。
// 投手が投げる動きに入ったら(プレーが始まったら)0.25 秒で手を離して、いつもの構え(fld_ready_idle)へ戻る。
// 見た目だけ: 前の動き(mixer)の後に、背骨・首・腕の骨だけを上書きする(脚・足の骨は触らないので、一塁の足の判定 footOn1 は変わらない)。
// 次のこまで前の動きを流す前に、上書きした骨を元へ戻す(kneeUndo)。three.js の PropertyMixer は値が変わらない骨に書かないので、戻さないと形が積み重なる。
// 重み: 選手の kneeT(0/1、defense.js・main.js が入れる)へ、上げる時は約 0.4 秒、下げる時は 0.25 秒で。構え(ready)の時だけ効かせる。
import * as THREE from 'three';

const BONES = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qr = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _rt = new THREE.Vector3(), _fw = new THREE.Vector3();
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _T = new THREE.Vector3(), _P = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _hip = new THREE.Vector3(), _knee = new THREE.Vector3();
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clampN(x, 0, 1); return x * x * (3 - 2 * x); };

// 骨を世界の軸で回す
function rotW(b, axis, ang) {
  if (!b || !b.parent || !ang) return;
  b.parent.getWorldQuaternion(_qp);
  _qw.setFromAxisAngle(axis, ang);
  _q.copy(_qp).invert().multiply(_qw).multiply(_qp);
  b.quaternion.premultiply(_q);
  b.updateMatrixWorld(true);
}
function rotWq(b, qW) {
  b.parent.getWorldQuaternion(_qp);
  _q.copy(_qp).invert().multiply(qW).multiply(_qp);
  b.quaternion.premultiply(_q);
  b.updateMatrixWorld(true);
}
// 2 本の骨(上腕 a・前腕 b・手 c)で、手首が T に来るように。pole: 肘の向く所
function ik2(a, b, c, T, pole) {
  a.getWorldPosition(_A); b.getWorldPosition(_B); c.getWorldPosition(_C);
  const lab = _A.distanceTo(_B), lbc = _B.distanceTo(_C);
  const d = clampN(_v.copy(T).sub(_A).length(), Math.abs(lab - lbc) + 0.02, (lab + lbc) * 0.999);
  const cur = _v.copy(_A).sub(_B).normalize().angleTo(_v2.copy(_C).sub(_B).normalize());
  const want = Math.acos(clampN((lab * lab + lbc * lbc - d * d) / (2 * lab * lbc), -1, 1));
  _ax.crossVectors(_v2.copy(_B).sub(_A), _v3.copy(_C).sub(_B));
  if (_ax.lengthSq() < 1e-8) _ax.crossVectors(_v2.copy(_B).sub(_A), _v3.copy(pole).sub(_A));
  if (_ax.lengthSq() > 1e-8) { _ax.normalize(); rotW(b, _ax, -(want - cur)); }
  c.getWorldPosition(_C);
  _qr.setFromUnitVectors(_v.copy(_C).sub(_A).normalize(), _v2.copy(T).sub(_A).normalize());
  rotWq(a, _qr);
  // 肘を pole の方へ(肩 → 狙いの軸の周りに回す)
  b.getWorldPosition(_B);
  const axis = _v.copy(T).sub(_A).normalize();
  const e = _v2.copy(_B).sub(_A); e.addScaledVector(axis, -e.dot(axis));
  const p = _v3.copy(pole).sub(_A); p.addScaledVector(axis, -p.dot(axis));
  if (e.lengthSq() > 1e-6 && p.lengthSq() > 1e-6) { e.normalize(); p.normalize(); let ang = Math.acos(clampN(e.dot(p), -1, 1)); if (_C.crossVectors(e, p).dot(axis) < 0) ang = -ang; rotW(a, axis, ang); }
}

function st(ath) {
  if (ath._kn) return ath._kn;
  const B = ath.rig.bones, list = BONES.map((n) => B[n]).filter(Boolean);
  return (ath._kn = { list, q: new Float64Array(list.length * 4), saved: false, w: 0 });
}
// 前の動きを流す前に呼ぶ: 上書きした骨を戻す
export function kneeUndo(ath) {
  const s = ath._kn; if (!s || !s.saved) return;
  const Q = s.q; for (let i = 0; i < s.list.length; i++) s.list[i].quaternion.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]);
  s.saved = false;
}
// 前の動きを流した後に呼ぶ
export function kneeApply(ath, dt) {
  const r = ath.rig; if (!r) return;
  const B = r.bones; if (!B.spine_01 || !B.upperarm_l || !B.upperarm_r || !B.calf_l || !B.calf_r) return;
  const s = st(ath);
  const want = ath.kneeT && ath.kind === 'ready' ? 1 : 0;
  if (ath.kind !== 'ready') s.w = 0;
  else if (want > s.w) s.w = Math.min(1, s.w + (1 - s.w) * (1 - Math.exp(-dt * 7)) + dt * 0.3);
  else s.w = Math.max(0, s.w - dt / 0.25);
  const w = sm(s.w);
  if (w <= 0.002) return;
  // 前の形を残す
  const Q = s.q; for (let i = 0; i < s.list.length; i++) { const q = s.list[i].quaternion; Q[i * 4] = q.x; Q[i * 4 + 1] = q.y; Q[i * 4 + 2] = q.z; Q[i * 4 + 3] = q.w; }
  s.saved = true;
  ath.root.updateMatrixWorld(true);
  ath.root.getWorldQuaternion(_qr);
  _rt.set(1, 0, 0).applyQuaternion(_qr); _fw.set(0, 0, -1).applyQuaternion(_qr);   // 体の右・前
  // 手首を置く所: 太ももの膝から 28 % 上の、上の面(太ももの太さ 7 cm)。指先は膝の皿の前へ(手のひらが膝の上にかぶさる)
  // 骨の位置から毎こま測るので、体の大きさ・脚の開き・左右が変わっても膝に合う
  const tgt = (side) => {
    B['thigh_' + side].getWorldPosition(_hip); B['calf_' + side].getWorldPosition(_knee);
    return new THREE.Vector3().lerpVectors(_knee, _hip, 0.28).addScaledVector(_up, 0.075).addScaledVector(_fw, 0.02);
  };
  const tip = (side) => { B['calf_' + side].getWorldPosition(_knee); return new THREE.Vector3().copy(_knee).addScaledVector(_fw, 0.09).addScaledVector(_up, 0.02); };
  // 上体を前へ倒す: 本物の野手の休む形(上体 30〜45 度)。少なくとも 0.45 rad、手が届くまで 0.8 rad まで
  const reach = (side) => { B['upperarm_' + side].getWorldPosition(_A); B['lowerarm_' + side].getWorldPosition(_B); B['hand_' + side].getWorldPosition(_C); return _A.distanceTo(_B) + _B.distanceTo(_C); };
  const armL = (reach('l') + reach('r')) / 2;
  let lean = 0;
  for (let i = 0; i < 6; i++) {
    const tl = tgt('l'), tr = tgt('r');
    B.upperarm_l.getWorldPosition(_A); B.upperarm_r.getWorldPosition(_B);
    const far = Math.max(_A.distanceTo(tl), _B.distanceTo(tr));
    if (lean >= 0.45 && far < armL * 0.93) break;
    if (lean >= 0.8) break;
    const step = lean < 0.45 ? 0.45 : 0.1;
    lean += step;
    rotW(B.spine_01, _rt, -step * w * 0.3); rotW(B.spine_02, _rt, -step * w * 0.35); rotW(B.spine_03, _rt, -step * w * 0.35);
  }
  // 頭は前(本塁の方)を見たまま: 首と頭で倒した分を起こす(目線は打者)
  rotW(B.neck_01, _rt, lean * w * 0.5); if (B.Head) rotW(B.Head, _rt, lean * w * 0.5);
  // 両腕: 手首を膝の上へ(肘は外へ少し後ろ)
  for (const side of ['l', 'r']) {
    const a = B['upperarm_' + side], b = B['lowerarm_' + side], c = B['hand_' + side]; if (!a || !b || !c) continue;
    const sg = side === 'l' ? -1 : 1;
    const q0a = a.quaternion.clone(), q0b = b.quaternion.clone(), q0c = c.quaternion.clone();
    _T.copy(tgt(side));
    a.getWorldPosition(_P);
    _P.addScaledVector(_rt, sg * 0.45).addScaledVector(_fw, -0.25).addScaledVector(_up, -0.15);
    ik2(a, b, c, _T, _P.clone());
    // 手の向き: 中指の付け根が膝の皿の前へ向くように(手のひらで膝をつかむ形)。グラブの手はグラブごと膝の上に乗る
    const mid = B[side === 'l' ? 'mixamorigLeftHandMiddle1' : 'mixamorigRightHandMiddle1'];
    if (mid) {
      c.getWorldPosition(_A); mid.getWorldPosition(_B);
      _qr.setFromUnitVectors(_v.copy(_B).sub(_A).normalize(), _v2.copy(tip(side)).sub(_A).normalize());
      rotWq(c, _qr);
    }
    if (w < 0.999) { _q.copy(a.quaternion); a.quaternion.copy(q0a).slerp(_q, w); _q.copy(b.quaternion); b.quaternion.copy(q0b).slerp(_q, w); _q.copy(c.quaternion); c.quaternion.copy(q0c).slerp(_q, w); a.updateMatrixWorld(true); }
  }
}
