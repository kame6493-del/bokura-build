// 12/7 夜 持ち主「野手が投げる感じですが、投げるモーション良い感じに付けられますかね」: 自動の野手の送球の見た目(?nothrowfix=1 で前のまま)。
// 前は 0.35 秒の切り出し(放す 0.22 秒前から 0.13 秒後まで)だけを流していた。捕ってから投げるまでは立ったまま、投げた後はすぐ棒立ちに戻っていた。
// ここでは、ゲームが決めた「放す時刻」(defense.js の送球の予約 later(turn))に、動きの「放す」(events.release)がちょうど来るように、
// 握り替え → 踏み出し・肩を入れる → 腕を振る → 体が前へ流れて後ろ足が出る、までを流す。合わせるのは見た目の方で、ゲームの時刻は変えない。
//   距離で形を変える: 近い送球は短く速い腕の振り(スナップ)、遠い送球はしっかり振る。外野はステップして投げる動き(throw_of の捕った後)。
// 見た目だけ: 前の動き(mixer)の後に骨を上書きし、次のこまで前の動きを流す前に戻す(thrUndo)。root・位置・向き・タイマー・乱数には書かない。Math.random も使わない。
// 一塁ベースの近く(3 m)では脚・足の骨を触らない(一塁の足の判定 footOn1 のため)。自分(プレイヤー)の体には使わない(手の位置を送球の出る所に使うため)。
import * as THREE from 'three';
import { THROWSTEP, PLANS as STEP, stepApply, stepUndo } from './throwstep.js';   // 12/8 throwstep1217 踏み込み・体重移動・腰と肩の回り(?nothrowstep=1 で前のまま)

export const THROWFIX = !(typeof location !== 'undefined' && /[?&]nothrowfix=1/.test(location.search));
const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)\d/;
const LEG = /(UpLeg|Leg|Foot|ToeBase)/;
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _v2 = new THREE.Vector3();
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clampN(x, 0, 1); return x * x * (3 - 2 * x); };

// 形の型: 動き・再生の速さ(1 = 撮ったまま)・放す時刻の前後に流す秒(ゲームの時間)
//   pre は捕った後に握り替えて構えるまで。post は振り終わって体が前へ流れるまで
export const PROFILES = {
  inf: { clip: 'throw_inf', rate: 1.0, pre: 0.62, post: 0.66 },    // 内野の遠い送球(三塁・遊撃から一塁): 踏み出して肩を入れ、しっかり振る
  snap: { clip: 'throw_inf', rate: 1.45, pre: 0.42, post: 0.46 },  // 内野の近い送球(二塁から一塁など 20 m まで): 短く速い腕の振り
  toss: { clip: 'toss_under', rate: 1.0, pre: 0.45, post: 0.5 },   // 併殺の二塁へ近くから下手のトス
  of: { clip: 'throw_of', rate: 1.0, pre: 0.78, post: 0.8 },       // 外野: 捕った後にステップして(クロウホップ)投げる
  relay: { clip: 'throw_inf', rate: 1.0, pre: 0.62, post: 0.66 },   // 12/8 throwstep: 中継(受けて回って投げる)。踏み込みの層がある時だけ使う
  catcher: { clip: 'catcher_throw', rate: 1.0, pre: 0.5, post: 0.42, lead: 'catcher_set', leadPre: 1.4, leadT: 0.5 },   // 12/8 lead: 踏み込みの層がある時、投げる動きの前はしゃがんだ形   // 捕手の二塁送球
};
// 送球の距離・人で型を選ぶ(defense.js から)
export function throwProfile(k, of, dist, toss, catcher) {
  if (!THROWFIX) return null;
  if (catcher) return 'catcher';
  if (toss) return 'toss';
  if (of) return 'of';
  return dist < 20 ? 'snap' : 'inf';
}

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
    if (prop === 'quaternion' || (prop === 'position' && node === 'mixamorigHips')) ent.push({ node, prop, it: t.createInterpolant(), leg: LEG.test(node) });
  }
  const byNode = {}; for (const e of ent) byNode[e.node + (e.prop === 'quaternion' ? '.q' : '.p')] = e.it;
  s = { ent, byNode, dur: clip.duration, rel: (base.motions[name] && base.motions[name].events && base.motions[name].events.release) ? base.motions[name].events.release.t : clip.duration / 2 };
  SAMP.set(name, s);
  return s;
}
function st(ath) {
  if (ath._thr) return ath._thr;
  const nodes = {}; ath.rig.inner.traverse((o) => { if (o.name) nodes[o.name] = o; });
  return (ath._thr = { nodes, touched: [], q: [], hipP: new THREE.Vector3(), saved: false, w: 0, cut: 0 });
}
// 前の動きを流す前に呼ぶ: 上書きした骨を戻す
export function thrUndo(ath) {
  stepUndo(ath);   // 12/8 踏み込みの層を先に戻す(後に重ねたので)
  const s = ath._thr; if (!s || !s.saved) return;
  for (let i = 0; i < s.touched.length; i++) s.touched[i].quaternion.copy(s.q[i]);
  if (s.hips) s.hips.position.copy(s.hipP);
  s.saved = false;
}
// 前の動きを流した後に呼ぶ。V = ath.thrVis(defense.js が入れる): { rel: 放す時刻(プレーの時刻), now: 今のプレーの時刻, prof, go: 投げた, legs: 脚も動かしてよい }
export function thrApply(ath, dt, base) {
  const V = ath.thrVis, s0 = ath._thr;
  if (!THROWFIX || !V || V.now == null || !ath.rig) { if (s0) s0.w = 0; return; }
  const P0 = PROFILES[V.prof]; if (!P0) return;
  // 12/8 throwstep: 踏み込みの層がある型は、投げ終わりに足を戻す所まで長く流す。捕手はしゃがんだ形(catcher_set)から始める
  const SP = THROWSTEP && V.legs !== false ? STEP[V.prof] : null;
  const P = SP ? { ...P0, post: Math.max(P0.post, SP.post || 0), pre: P0.lead ? P0.leadPre : Math.max(P0.pre, SP.Dn + 0.25) } : P0;   // 捕ってから 0.2 秒後(V.t0)から踏み込みの形へ
  const S = sampler(base, P.clip); if (!S) return;
  const LS = SP && P0.lead ? sampler(base, P0.lead) : null;
  const s = st(ath);
  const tau = V.now - V.rel;   // 放す時刻から(ゲームの時間)
  const t0 = Math.max(-P.pre, V.t0 != null ? V.t0 : -P.pre);   // 捕ってすぐ(捕る形を 0.2 秒は見せる)
  if (tau < t0 || tau > P.post + 0.35) { s.w = 0; return; }
  // 投げなかった(投げる直前に決め直した)時は、すぐ前の動きへ戻す
  if (tau > 0.07 && !V.go) s.cut = Math.min(1, s.cut + dt / 0.15); else if (tau < 0) s.cut = 0;
  // 走り出したら(次の役目へ)早めに抜ける
  const running = ath.kind === 'run' && (ath.spAcc || 0) > 2.2;
  let w = sm((tau - t0) / 0.24) * (1 - sm((tau - (P.post - 0.05)) / 0.35));
  if (running && tau > 0) w = Math.min(w, 1 - sm(tau / 0.2));
  if (running && tau <= 0) w = 0;   // 投げる前に走っている(捕りながら走る等)時は前の動き
  if ((ath.kind === 'catch' && V.prof !== 'relay') || ath.kind === 'dive' || ath.kind === 'jump') w *= tau > -0.15 ? 1 : 0.6;   // 捕る形の終わりから、つなぐ
  w *= 1 - s.cut;
  s.w = w;
  if (w <= 0.002) return;
  const ct = clampN(S.rel + tau * P.rate, 0, S.dur - 1e-4);
  // 12/8 捕手: 放す 0.72 秒前まではしゃがんだ形(catcher_set)、そこから 0.2 秒で投げる動きへ(立ち上がる)
  const lb = LS ? 1 - sm((tau + S.rel / P.rate + 0.05) / 0.2) : 0;
  const lct = LS ? clampN(P0.leadT, 0, LS.dur - 1e-4) : 0;
  const LE = lb > 0.001 ? LS.byNode : null;
  // 前の形を残して、上書きする
  s.touched.length = 0;
  let qi = 0;
  const legs = V.legs !== false;
  for (const e of S.ent) {
    const b = s.nodes[e.node]; if (!b) continue;
    if (e.leg && !legs) continue;
    if (e.prop === 'quaternion') {
      if (!s.q[qi]) s.q[qi] = new THREE.Quaternion();
      s.q[qi].copy(b.quaternion); s.touched[qi] = b; qi++;
      _q.fromArray(e.it.evaluate(ct));
      if (LE && LE[e.node + '.q']) _q.slerp(_q2.fromArray(LE[e.node + '.q'].evaluate(lct)), lb);
      if (w >= 0.999) b.quaternion.copy(_q); else b.quaternion.slerp(_q, w);
    } else if (legs) {
      s.hips = b; s.hipP.copy(b.position);
      _v.fromArray(e.it.evaluate(ct));
      if (LE && LE[e.node + '.p']) _v.lerp(_v2.fromArray(LE[e.node + '.p'].evaluate(lct)), lb);
      b.position.lerp(_v, w);
    }
  }
  s.touched.length = qi;
  if (!legs) s.hips = null;
  s.saved = true;
  if (SP) stepApply(ath, V, tau, w);   // 12/8 踏み込み・体重移動・腰と肩の回り(js/throwstep.js)
}
