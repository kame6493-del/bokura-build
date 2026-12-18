// 12/5 uzrreal1213 持ち主「UZRの計算方法ですが現実世界の計算方法と完全に合わせるような形でしっかり組んでください 特に範囲とかはちゃんと反映されるように」
// 12/5 21時 持ち主「ふつうの人でも同じ区域の打球を8〜9割捕れます 区域の分け方考えて」・範囲は「距離と時間で数える」(Statcast の OAA の考え方):
//   区域を「球場の向きと距離」から「その野手の守備位置から見た形」(届くまでの余り・使える時間・ゴロは送球の間に合い方・向き)に変えた。
//   1 つの区域の中で難しさがそろい、区域ごとの平均のアウト率が 0〜1 まで広がる(楽 0.95 以上・ギリギリ 0.3〜0.6・届かない 0 近く)。
// 現実の UZR(Mitchel Lichtman。FanGraphs の UZR と DELTA の日本版)の作りは そのまま使う:
//  出どころ: FanGraphs の UZR 入門 https://blogs.fangraphs.com/the-fangraphs-uzr-primer/ ・ https://library.fangraphs.com/defense/uzr/
//            DELTA 岡田友輔「守備評価に対する基礎的な考え方」 https://1point02.jp/op/gnav/column/bs/column.aspx?cid=53002
//            DELTA の用語集 https://1point02.jp/op/gnav/glossary/gls_explanation.aspx?eid=20026
//            打球の種類の角度の区切りは MLB Statcast(ゴロ 10 度未満・ライナー 10〜25・フライ 25〜50・ポップ 50 超)
//  UZR = 範囲(RngR)+ 失策(ErrR)+ 併殺(DPR。内野)+ 肩(ARM。外野)
//  範囲: 箱ごとの平均のアウトの割合と比べる。自分がアウト +(1 − p全体)× 得点価値 / 安打 −p自分 × 得点価値 / ほかの野手がアウト 0 / 失策は範囲 0
//    p自分 = その箱(自分の位置から見た形)で自分の位置がアウトにした割合、p全体 = だれかがアウトにした割合(全体の減点を責任の割合で分けた分)
//    得点価値 = その箱の安打の平均の値(単打 0.45・二塁打 0.78・三塁打 1.14)+ アウトの値 0.26(DELTA)。ファウルのフライは 0.25(アウトとファウルの差)
//  数える打球(持ち主「これまでどおり」): 内野・投手・捕手はゴロ・ライナー・ポップ・ファウルのフライ、外野はライナー・フライ・ファウルのフライ。
//    数えない: 本塁打・ファウルのゴロ・外野へのゴロ・人が届かないスタンドイン(career.js・versus.js の standin1205)
//  失策: 自分が処理した打球(アウト・失策)ごとに +e × 0.74、失策で −(1 − e) × 0.74(DELTA の 期待失策 − 失策 × 0.74)
//  併殺: 一塁に走者・2 アウト未満で自分が捕ったゴロ。併殺 +(1 − r) × 0.52・できない −r × 0.52(r は箱ごとの平均の併殺の割合。DELTA の 0.52)
//  平均を 0 に: 位置ごとの 1 球あたりの片寄り(ctr・ctrT)を引く(FanGraphs は位置ごとに合計がほぼ 0 になるよう合わせる)
//  乱数は使わない。同じ打球・同じ守備位置なら誰の画面でも同じ数(対戦の 2 人で同じ)。
//  表は docs/uzrreal1213_tools/ のまねの試験(人の動き: 反応 0.45 秒・8.3 m/s・届く幅 1.4 m・飛び込み +0.9 m・跳ぶ)で作った
import { UZR_TAB } from './uzr_tab.js?v=1213uzr2';

export const OF = ['LF', 'CF', 'RF'];
export const RV_OUT = 0.26, RV_1B = 0.45, RV_2B = 0.78, RV_3B = 1.14;   // DELTA の係数
export const ERR_RV = 0.74, DP_RV = 0.52, FOUL_RV = 0.25;               // DELTA: 失策 0.74・併殺 0.52。ファウルのフライ 0.25(前と同じ)
export const HM = { RT: 0.45, V: 8.3, R: 1.4, DIVE: 0.9 };              // 人のまね(defense.js の HUMAN_RT・DIFF.std・DIVE_EXTRA)
// 区域の区切り: 余り(m。届く距離 − 要る距離)・使える時間(秒)・ゴロの送球の間に合い方(秒)
export const M_CUT = [-6, -4, -3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3, 4, 6];
export const T_CUT_A = [1.0, 2.0, 3.5, 5.0], T_CUT_G = [0.6, 1.0, 1.6];
export const THR_CUT = [-0.6, -0.2, 0.2, 0.6];
const D2R = Math.PI / 180;
const fair = (x, z) => z <= 0.02 && Math.abs(x) <= -z + 0.04;
const bin = (v, C) => { let i = 0; while (i < C.length && v >= C[i]) i++; return i; };
const sig = (x) => 1 / (1 + Math.exp(-x));

// 打球の形(道筋だけから決める)。ty: G ゴロ / L ライナー / F フライ / P ポップ(打ち出しの角度。ゴロ・バントの打球はゴロ)、foul: 落ちる所(ゴロは 25 m の所)がファウル
export function shape(path, btype) {
  if (!path || !path.pts || !path.n) return null;
  const P = path.pts, dt = path.dt || 1 / 120;
  const k = Math.min(2, path.n - 1), vx = (P[k * 4] - P[0]) / (k * dt), vy = (P[k * 4 + 1] - P[1]) / (k * dt), vz = (P[k * 4 + 2] - P[2]) / (k * dt);
  const la = Math.atan2(vy, Math.hypot(vx, vz)) / D2R;
  const ground = btype === 'grounder' || btype === 'bunt' || (btype == null && la < 10);
  const ty = ground ? 'G' : la < 25 ? 'L' : la < 50 ? 'F' : 'P';
  const e1 = path.events.find((e) => e.type === 'bounce' || e.type === 'roll' || e.type === 'wall' || e.type === 'stop');
  const q = e1 && e1.p ? e1.p : path.end;
  const o = { ty, la: +la.toFixed(1) };
  if (ground) {
    let px = null;
    for (let i = 0; i < path.n; i++) { const x = P[i * 4], z = P[i * 4 + 2]; if (Math.hypot(x, z) >= 25) { px = [x, z]; break; } }
    const e = path.end || { x: P[(path.n - 1) * 4], z: P[(path.n - 1) * 4 + 2] };
    if (!px) px = [e.x, e.z];
    o.foul = !fair(px[0], px[1]);
  } else {
    o.ld = q ? +Math.hypot(q.x, q.z).toFixed(1) : 0; o.ang = q ? +(Math.atan2(q.x, -q.z) / D2R).toFixed(2) : 0;
    o.foul = !!q && !fair(q.x, q.z); o.wall = !!(e1 && e1.type === 'wall');
  }
  return o;
}
// その野手の守備位置から見た形(人のまね)。d: defense.js の守備(homeOf・standBey・fenceInfo を使う)、g: 場面(走者・アウト)
//  m: 余り(届く距離 − 要る距離 の一番大きい所。走る・飛び込む・跳ぶ)、t: 届く所(届かなければ一番近づける所)の時刻、
//  dir: 動く向き(n 動かない・f 前・s 横・b 後ろ)、thr: ゴロの送球の間に合い方(秒。走者が着く − 送球が着く。一塁、走者一塁・2 アウト未満は二塁も)
export function feat(d, pos, path, g) {
  if (!d || !path || !path.events) return null;
  const at = d.homeOf(pos), of = OF.includes(pos), { RT, V, R, DIVE } = HM;
  const e1 = path.events.find((e) => e.type === 'bounce' || e.type === 'roll' || e.type === 'wall'), b1 = e1 ? e1.t : 1e9;
  const rF = Math.hypot(at.x, at.z), gr = !!(e1 && e1.p && Math.hypot(e1.p.x, e1.p.z) < 50);
  let SB = null; const my = d.my; try { d.my = pos; SB = d.standBey ? d.standBey(path) : null; } catch (e) { SB = null; } finally { d.my = my; }
  let m = -99, best = null, first = null, ma = -99;   // 12/18 ma: 地面に着く前(宙)だけで見た余り(フライ・ライナーを直接捕れたか)
  for (let j = 0; j < path.n; j++) {
    const t = j * path.dt, x = path.pts[j * 4], y = path.pts[j * 4 + 1], z = path.pts[j * 4 + 2], r = Math.hypot(x, z);
    if ((!of || gr) && r > rF + 5 && t > b1) break;
    if (of && !gr && t > b1) break;
    if (SB && SB[j]) continue;
    if (t < 0.25) continue;   // 打った直後(反応する前・捕手の横を通る所)は見ない
    const av = Math.max(0, t - RT) * V, need = Math.hypot(x - at.x, z - at.z) - R;
    let mm = -99;
    if (y > -0.1 && y < 2.4) mm = av - need;
    if (y > -0.2 && y < 1.3) mm = Math.max(mm, av - (need - DIVE));
    if (y > 2.4 && y < 3.9) { const ang = Math.atan2(x, -z) / D2R, nearF = Math.abs(ang) <= 45 && d.fenceInfo(ang).dist - r < 1.4; if (y < (nearF ? 3.9 : 3.2)) mm = Math.max(mm, av - 0.3 - need); }
    if (mm > m) { m = mm; best = { t, x, z }; }
    if (t <= b1 && mm > ma) ma = mm;
    if (mm >= 0 && !first) first = { t, x, z };
  }
  const f = first || best || { t: 9, x: at.x, z: at.z };
  const vx = f.x - at.x, vz = f.z - at.z, L = Math.hypot(vx, vz), ux = -at.x / (rF || 1), uz = -at.z / (rF || 1);
  const c = L > 0.01 ? (vx * ux + vz * uz) / L : 0;
  const dir = L - R < 1.5 ? 'n' : c > 0.5 ? 'f' : c < -0.5 ? 'b' : 's';
  let thr = null, h2 = null;
  if (!of) {
    thr = 4.45 - (f.t + 0.75 + Math.hypot(f.x - 19.07, f.z + 19.4) / 31);
    h2 = 3.6 - (f.t + 0.75 + Math.hypot(f.x, f.z + 38.8) / 31);   // 二塁で走者を刺す間に合い方(併殺の表を作る時に使う)
    if (g && g.bases && g.bases[0] && (g.outs || 0) < 2) thr = Math.max(thr, h2);
  }
  return { m: +m.toFixed(3), t: +f.t.toFixed(3), dir, thr: thr == null ? null : +thr.toFixed(3), h2: h2 == null ? null : +h2.toFixed(3), ma: +ma.toFixed(3) };
}
// ほかの野手の形(区域に入れる)。G: 自分より先に球に届く野手の一番大きい余り・後の野手の一番大きい余り(送球の間に合い方も入れる)、飛球: ほかの野手の一番大きい余り
//  0: だれも届かない(−1 m より下)・1: ギリギリ(−1〜+1 m)・2: 楽に届く(+1 m 以上)
const O_CUT = [-1, 1];
export function othersOf(pos, s, FA) {
  const me = FA[pos]; let a = -99, b = -99;
  for (const k in FA) {
    if (k === pos || !FA[k]) continue; const f = FA[k];
    if (s.ty === 'G' && OF.includes(k)) continue;   // ゴロを外野が捕ってもアウトにならない
    // ゴロは送球が間に合うかも入れる(送球の余り thr 秒を、届く余りと同じ重さの m に直して小さい方。sig(thr/0.3) と sig(m/0.5))
    const e = s.ty === 'G' && f.thr != null ? Math.min(f.m, f.thr * 0.5 / 0.3) : f.m;
    if (s.ty === 'G' && f.t < me.t) a = Math.max(a, e); else b = Math.max(b, e);
  }
  return s.ty === 'G' ? `${bin(a, O_CUT)}${bin(b, O_CUT)}` : `${bin(Math.max(a, b), O_CUT)}`;
}
// 箱の名前(細かい順に)。[ほかの野手の形を入れた箱, 入れない箱]。表に無ければ次の粗い箱へ
export function keysOf(s, F, ob) {
  const mb = bin(F.m, M_CUT);
  if (s.ty === 'G') {
    const tb = bin(F.t, T_CUT_G), hb = F.thr == null ? 'x' : bin(F.thr, THR_CUT);
    return [[`G_${mb}_${hb}_${tb}_${F.dir}_${ob}`, `G_${mb}_${hb}_${tb}_${ob}`, `G_${mb}_${hb}_${ob}`, `G_${mb}_${ob}`], [`G_${mb}_${hb}`, `G_${mb}`, 'G']];
  }
  const ty = s.foul ? 'Q' : s.ty, tb = bin(F.t, T_CUT_A), af = s.foul ? 'Af' : 'A';
  return [[`${ty}_${mb}_${tb}_${F.dir}_${ob}`, `${ty}_${mb}_${tb}_${ob}`, `${ty}_${mb}_${ob}`, `${af}_${mb}_${ob}`], [`${ty}_${mb}`, `${af}_${mb}`, ty]];
}
// 引く順: 自分の位置の表(ほかの野手の形あり)→ 内野・外野をまとめた表(あり)→ 自分の位置(なし)→ まとめた表(なし)
export const groupOf = (pos) => (OF.includes(pos) ? 'OF' : 'IF');
// 数えない理由(無ければ null)。hr: 本塁打、fg: ファウルのゴロ
export function excluded(s, hr) {
  if (hr) return 'hr';
  if (s.ty === 'G' && s.foul) return 'fg';
  return null;
}
// その位置の範囲に入る打球か(外野のゴロは数えない。ほかは数える)
export const counts = (pos, s) => !(OF.includes(pos) && s.ty === 'G');
// 打球の基準(箱を引く)。返す { key, n, pt: 全体のアウトの割合, px: 自分の位置の割合, rv: 得点価値, dp: 平均の併殺の割合(無ければ null), ex: 数えない理由, cnt: 範囲に入るか, m: 余り }
export function ballBase(pos, s, hr, FA, hd) {
  if (hd == null && FIX && FA) { FA = shiftFA(FA, FX.HB); }   // 12/7 uzrfix1216 区域は「人がふつうに守った時」の届き方で引く(下の FX の説明)
  else if (hd) FA = shiftFA(FA, hd);
  const F = FA && FA[pos];
  if (!s) return null;
  const ex = excluded(s, hr), o = { ty: s.ty, foul: !!s.foul, key: '', ex, cnt: !ex && counts(pos, s), pt: 0, px: 0, rv: 0, dp: null, n: 0, m: F ? F.m : null };
  if (ex || !F) return o;
  const T = (UZR_TAB.t || {})[pos] || {};
  const ob = othersOf(pos, s, FA), TG = (UZR_TAB.t || {})[groupOf(pos)] || {}; let row = null;
  for (const L of keysOf(s, F, ob)) { for (const [X, g] of [[T, ''], [TG, '*']]) { for (const k of L) if (X[k]) { row = X[k]; o.key = g + k; break; } if (row) break; } if (row) break; }
  o.ma = F.ma != null ? +F.ma.toFixed(3) : null;
  if (UZ18) { const z0 = s.ty === 'G' ? '00' : '0'; const L0 = keysOf(s, F, z0)[0]; let r0 = null; for (const X of [T, TG]) { for (const k of L0) if (X[k]) { r0 = X[k]; break; } if (r0) break; } o.pa = r0 ? r0[1] : null; }   // 12/18 uzr1218 下の説明
  if (!row) return o;
  // row = [打球の数, 全体の割合, 自分の位置の割合, 得点価値, 併殺の割合(無ければ無い)]
  o.n = row[0]; o.pt = row[1]; o.px = Math.min(row[1], row[2]); o.rv = s.foul ? FOUL_RV : row[3];
  o.dp = row[4] != null ? row[4] : null;
  return o;
}
// 1 球の UZR の内訳。how: out(自分がアウトにした)・miss(安打・ファウルのフライを落とした)・other(ほかの野手がアウト)・err(自分の失策)・none(関わらない)
//  dp: 併殺の機会(一塁に走者・2 アウト未満のゴロを自分がアウトにした)なら 'dp'(併殺にした)か 'no'
//  tgt: 対戦(自分の位置へ向けた打球だけが来る)なら true。平均を 0 にする片寄りを ctrT で引く。キャリアは全部の打球なので ctr
export const E_AVG = { IF: 0.008, OF: 0.005 };   // 平均の失策の割合(1 処理あたり。ふつうの自動の選手 270 試合。人の記録は本番で読めない)
export function ballParts(pos, B, how, dp, tgt) {
  if (FIX) return ballPartsFix(pos, B, how, dp, tgt);
  const r = { rng: 0, err: 0, dpr: 0, arm: 0, xo: 0 };
  if (!B) return r;
  const e = OF.includes(pos) ? E_AVG.OF : E_AVG.IF;
  if (how === 'out' || how === 'err') r.err = how === 'err' ? -(1 - e) * ERR_RV : e * ERR_RV;
  if (B.cnt && B.rv) {
    r.xo = B.px;   // 期待アウト(UZR/150 の「守備試合数」を数える)
    if (how === 'out') r.rng = (1 - B.pt) * B.rv;
    else if (how === 'miss') r.rng = -B.px * B.rv;
    r.rng -= ((tgt ? UZR_TAB.ctrT : UZR_TAB.ctr) || {})[pos] || 0;   // 平均を 0 に
  }
  if (dp && B.dp != null && !B.ex) r.dpr = (dp === 'dp' ? 1 - B.dp : -B.dp) * DP_RV;
  return r;
}

// 12/7 uzrfix1216 持ち主「正面のゴロとってもマイナスになる」「現実と同じような動きに」「現実に寄りすぎるとマイナスに振れる事なんか多くなってるので良い感じに」
//   「今の上手い人はランキングで200戦くらいで+122(1位の人)…これくらいのバランスで良かった」。?nouzrfix=1 で前の数え方(上の ballParts の下の式)。
//   原因: 1) 併殺の機会(一塁に走者・2 アウト前のゴロ)で一塁へ投げてアウトにすると、併殺の成分が −(平均の併殺の割合 0.8〜0.96)× 0.52 = −0.42〜−0.50。
//            ゲームの案内は一塁も正しい塁にしているのに、範囲の +0.01 より大きく引いていた。現実(DELTA)の起点の平均の併殺の割合は 45% ほどで、二塁で封殺した時だけを機会に数える
//         2) 区域の基準(表)は「反応 0.45 秒の人のまね」が捕る割合。遊ぶ人はそれより遅れやすく、対戦はギリギリの打球が 6 割なので、落とした時の −p×価値 が積み重なる
//            (対戦の累計の中央値は 1 試合 −0.38・マイナスの人が 77%。12/7 にランキングを読んだ数)
//   直し(現実の考え方 = 平均の野手と比べてアウト 1 つの価値で数える、は残す):
//    a. 区域を引く時、全員の動き出しを FX.HB 秒遅らせた形で引く(人がふつうに守った時の届き方。届く余り m を HB×8.3 m、送球の間に合い方を HB 秒減らす)
//    b. 捕ってアウトにした打球は 0 より下にしない。併殺を取れなかった時の引きは、範囲と失策の足し点の分まで(アウトにした 1 球の合計は 0 以上)
//    c. 捕れなかった打球の引きは、ふつうの人が捕る割合 px が FX.P0 より下ならほぼ 0、FX.P1 で全部(届かない打球を見送っても引かない・捕れたはずの打球を落とすと大きく引く)
//    d. 平均を 0 にする片寄り(ctr)は引かない(ふつうの人で 0 か少しプラス)
//   失策・肩・トリプルプレー・捕手の盗塁は前のまま
const FIX = (() => { try { return !/[?&]nouzrfix=1/.test(location.search); } catch (e) { return true; } })();
export const FX = { HB: 0.1, P0: 0.2, P1: 0.7, KO: 1.0, KM: 1.0 };   // docs/_uzrfix1216/grid2.py・grid3.py で選んだ(notes.md)
export const isFix = () => FIX;
export function shiftFA(FA, hd) {
  if (!FA || !hd) return FA;
  const o = {};
  for (const k in FA) { const f = FA[k]; o[k] = f ? { ...f, m: f.m - hd * HM.V, ma: f.ma == null ? null : f.ma - hd * HM.V, thr: f.thr == null ? null : f.thr - hd, h2: f.h2 == null ? null : f.h2 - hd } : f; }
  return o;
}
export const missW = (px) => Math.max(0, Math.min(1, (px - FX.P0) / (FX.P1 - FX.P0)));
export function ballPartsFix(pos, B, how, dp, tgt) {
  const r = { rng: 0, err: 0, dpr: 0, arm: 0, xo: 0 };
  if (!B) return r;
  if (tgt && UZ18 && B.cnt && B.rv) { const pa = B.pa != null ? B.pa : B.px; B = { ...B, pt: pa, px: pa }; }   // 12/18 uzr1218 対戦は「自分の位置の平均の野手が 1 人で捕る割合」と比べる
  const e = OF.includes(pos) ? E_AVG.OF : E_AVG.IF;
  if (how === 'out' || how === 'err') r.err = how === 'err' ? -(1 - e) * ERR_RV : e * ERR_RV;
  if (B.cnt && B.rv) {
    r.xo = B.px;
    if (how === 'out') r.rng = Math.max(0, (1 - B.pt) * B.rv * FX.KO);
    else if (how === 'miss') r.rng = -B.px * B.rv * FX.KM * missW(B.px);
  }
  if (dp && B.dp != null && !B.ex) {
    if (dp === 'dp') r.dpr = (1 - B.dp) * DP_RV;
    else r.dpr = -Math.min(B.dp * DP_RV, Math.max(0, r.rng + r.err));
  }
  return r;
}
// 12/18 uzr1218 App Store のレビュー(12/12 星4)「オンライン対戦の時に同じ打球をアウトにした人もできなかった人も UZR が変わらない」・持ち主「特に UZR の数値」:
//   原因: 範囲の基準は「その区域をだれか(9 人のまね)がアウトにした割合 pt」と「自分の位置がアウトにした割合 px」(FanGraphs の責任の割合)。
//     対戦は自分の位置へ向けた打球だけが来て、味方は自動の選手なのに、投手が飛び込めば届く横のライナーなどは pt 1.0・px 0 になり、
//     捕ってもアウト +0.006、捕れなくても 0 だった(対戦の打球で 遊撃 18%・二塁 22%・一塁 28%・三塁 30%・投手 40%・捕手 59%・左翼 17%・右翼 17% がこの形。
//     docs/_uzr1218/notes.md)。
//   直し: 対戦(tgt)は、ほかの野手が届かない区域(ほかの野手の形 0)の割合 pa = 「その位置の平均の野手が 1 人で捕る割合」を pt と px に使う
//     (MLB Statcast の Outs Above Average と同じく、1 つの打球を 1 人の野手の機会として、その野手の捕る見込みと比べる)。表に無ければ前の px。
//     キャリアの試合(9 人が全部の打球を守る)は前のまま(責任の割合で分ける)。
//   ma: その打球を地面に着く前に捕れた余り(自分の位置。人がふつうに守った時)。わざと落として拾った時に使う(airCatchable)。
//   ?nouzr1218=1 で前の数え方。
const UZ18 = (() => { try { return !/[?&]nouzr1218=1/.test(location.search); } catch (e) { return true; } })();
export const isUz18 = () => UZ18;
// 地面に着く前にふつうの人が捕れた飛球(フライ・ライナー・ポップ。ファウルは外す)か
export const airCatchable = (B) => !!(UZ18 && B && B.ty !== 'G' && !B.foul && B.ma != null && B.ma >= 0);
export const sumParts = (r) => r.rng + r.err + r.dpr + r.arm;
// 打球から 1 度に(career.js・versus.js が使う)。d の場面(g)・守備位置はその時のまま。9 人みな同じ人のまねで形を出す(区域はほかの野手の届き方も入れる)
export function baseFor(d, pos, batted) {
  if (!batted || !batted.path) return null;
  const s = shape(batted.path, batted.type); let hr = false; try { hr = !!d.pathHR(batted.path); } catch (e) { hr = false; }
  let FA = null;
  if (s && !excluded(s, hr)) { FA = {}; for (const k of ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) FA[k] = feat(d, k, batted.path, d.g); }
  return ballBase(pos, s, hr, FA);
}
// UZR/150 に当たる数(FanGraphs: 守備試合数 = 平均の野手が自分の打球で取るアウトの数 ÷ その位置の 1 試合の平均のアウト)。
//  「1 試合の平均のアウト」は本物の 1 試合(9 回)の数(career.js の REAL_CH と同じ。MLB の定位置の選手のおよその守備機会。出どころの数字は資料に無く、前からの見積もり)
export const OPG = { P: 1.5, C: 1.0, '1B': 2.5, '2B': 4.6, '3B': 2.7, SS: 4.4, LF: 1.9, CF: 2.6, RF: 2.0 };
export const uzr150 = (pos, u, xo) => (xo > 0 && OPG[pos] ? (u / (xo / OPG[pos])) * 150 : 0);
export const sitOf = () => '';   // 前の版の陣形の補正(守備位置から見た区域にしたので要らない。呼んでも空)
export const VER = 'r3';   // 12/18 uzr1218
export { sig };
