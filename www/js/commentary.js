// 実況の文の選び方(commentary)。defense.js の say() から呼ばれ、場面の言葉に「打球の行方の続き」と「点差の状況」を足す。
// 本物の中継の型: 短い句で区切って打球を追い(打った → 三遊間 → 抜けた → レフト前)、点が入ったら点差の意味を言い切る(同点・勝ち越し・サヨナラ)。
// 名前は使わず守備位置で呼ぶ。言葉の音は manifest.json の voice(1 つのキーに 2〜5 通り。同じ物は続けて鳴らさない)。

// 今のプレーで本塁に還った走者の数(点はプレーの終わりに足されるので、それまではここで数える)
function runsSoFar(def) {
  return [def.batterRunner, ...(def.runners || [])].filter((r) => r && !r.out && r.scored).length;
}

// 点差の言葉: 還った点で同点・勝ち越し(逆転)・サヨナラになったか
function scoreWord(def, pl) {
  const g = def.g;
  if (!g || !g.score) return null;
  // ツーアウトからのフォースアウトで点が消えることがあるので、アウトが 2 つ以上になりうる時は言わない
  if ((g.outs || 0) + ((pl && pl.outs) || 0) >= 2 && !(def.batterRunner && def.batterRunner.from >= 1)) return null;
  const bat = g.half === 'top' ? 'them' : 'us', fld = bat === 'us' ? 'them' : 'us';
  const before = g.score[bat] - g.score[fld];
  const after = before + runsSoFar(def);
  if (before < 0 && after === 0) return 'tie';
  if (before <= 0 && after > 0) return g.half === 'bottom' && g.inning >= 9 ? 'sayonara' : 'lead_change';
  return null;
}

// 打球の角度(度)。本塁から見てセンター方向が 0、一塁側(ライト)が +、三塁側(レフト)が -
const spray = (p) => Math.atan2(p.x, -p.z) * 180 / Math.PI;
// 方向の言葉。ゴロ: 遊撃手と二塁手の守る位置の角度を境に、その間(二遊間・投手の横)を抜ければセンター前、遊撃手より三塁側はレフト前、二塁手より一塁側はライト前。
// 外野に落ちた打球: 最初に地面(またはフェンス)に着いた所と、外野手の守る位置で決める。
//   フェンスに当たった → フェンス直撃。一番近い外野手より 4 m 以上手前 → その外野手の前に落ちた。
//   4 m 以上後ろ: 外野手の角度から 8 度以上離れて二人の間 → 左中間/右中間を破った、そうでなければその外野手の頭を越えた(〇〇オーバー)。
//   同じくらいの深さ: 二人の間で 8 度以上離れていれば間を破った、そうでなければその外野手の前に落ちた。
//   (左中間・右中間は、レフトとセンター・センターとライトの守る角度の間)
const OFS = ['LF', 'CF', 'RF'], NAME = { LF: 'left', CF: 'center', RF: 'right' };
function landing(pl) {
  const ev = pl.batted && pl.batted.path && pl.batted.path.events.find((e) => ['bounce', 'roll', 'wall', 'stop'].includes(e.type));
  return ev && ev.p ? ev : null;
}
export function outfieldWord(def, p, wall) {
  if (wall) return 'fence';
  const a = spray(p), d = Math.hypot(p.x, p.z);
  const F = OFS.map((k) => { const h = def.homeOf(k); return { k, a: spray(h), d: Math.hypot(h.x, h.z) }; });
  const near = F.reduce((m, f) => (Math.abs(f.a - a) < Math.abs(m.a - a) ? f : m));
  const off = Math.abs(near.a - a);
  const gap = a < F[1].a ? 'gap_left' : 'gap_right';
  const between = a > F[0].a && a < F[2].a && off >= 8;
  if (d < near.d - 4) return 'front_' + NAME[near.k];
  if (d > near.d + 4) return between ? gap : 'over_' + NAME[near.k];
  return between ? gap : 'front_' + NAME[near.k];
}
export function direction(def, pl, k) {
  const f = pl.opt.fielder, of = OFS.includes(f);
  let p = def.ballPos;
  if (!p) return null;
  let key = null, kind = null;
  if (k === 'through' && !pl.fly) {
    kind = 'ground';
    const a = spray(p);
    const aSS = def.homeOf ? spray(def.homeOf('SS')) : -12, a2B = def.homeOf ? spray(def.homeOf('2B')) : 12;
    key = a < aSS ? 'through_left' : a > a2B ? 'through_right' : 'through_center';
  } else if (pl.fly && of && ['through', 'gap_left', 'gap_right', 'safe'].includes(k)) {
    kind = 'fly';
    const ev = landing(pl);
    if (ev) p = ev.p;
    key = outfieldWord(def, p, ev && ev.type === 'wall');
  } else return null;
  (def._cmDir = def._cmDir || []).push({ kind, a: +spray(p).toFixed(1), d: +Math.hypot(p.x, p.z).toFixed(1), x: p.x, z: p.z, wall: kind === 'fly' && key === 'fence', key, fielder: f });
  if (def._cmDir.length > 200) def._cmDir.shift();
  return key;
}

// 本塁打: 「入った!」→ 方向(レフトスタンドへ・バックスクリーンへ・ライトスタンドへ)→ 点数(ソロ・ツーラン・スリーラン・満塁)、サヨナラならサヨナラホームラン
function homeRunWords(def, pl) {
  const p = def.ballPos;
  const a = p ? spray(p) : 0;
  const dir = a < -12 ? 'hr_dir_left' : a > 12 ? 'hr_dir_right' : 'hr_dir_center';
  const runs = [def.batterRunner, ...(def.runners || [])].filter((r) => r && !r.out && !r.scored).length || 1;
  const g = def.g;
  let type = ['hr_solo', 'hr_solo', 'hr_2run', 'hr_3run', 'hr_grand'][Math.min(4, runs)];
  if (g && g.score && g.half === 'bottom' && g.inning >= 9 && g.score.us + runs > g.score.them && g.score.us <= g.score.them) type = 'hr_sayonara';
  (def._cmHr = def._cmHr || []).push({ a: +a.toFixed(1), dir, runs, type });
  return ['hr_in', dir, type];
}

// 外野手が直接捕った: 「センター捕りました」。フェンスの 6 m 手前より奥なら「フェンス際、捕った!」
function catchWord(def, pl) {
  const who = pl.fieldedBy === 'me' ? def.my : pl.fieldedBy;
  if (!pl.fly || !OFS.includes(who)) return null;
  const p = def.ballPos;
  if (p && def.ctx && def.ctx.fenceDist) {
    const fd = def.ctx.fenceDist(spray(p));
    if (fd && Math.hypot(p.x, p.z) > fd - 6) return 'fence_catch';
  }
  return 'caught_' + who;
}

// 大きく褒める言葉(Shout の段階)は、本当に難しいプレーの時だけ。
// 難しいプレー = 飛び込み・ジャンプで捕った(pl.special)か、ゲームの評価が「ファインプレー」(pl.evalKind === 'fine'。evalPlay が決める。
// フェンス際・背走・逆シングル・ぎりぎりの強烈な当たりはこの判定に入っている)。普通に捕った時は「捕りました」「アウト」だけ。
const PRAISE = new Set(['fine_play', 'nice_catch', 'diving_catch', 'jumping_catch']);
function praiseOk(pl, k) {
  if (k === 'diving_catch' || k === 'jumping_catch') return !!pl.special;
  return !!pl.special || pl.evalKind === 'fine';
}

// 「いい送球!」は、送球で走者をぎりぎり刺した時(走者が塁まであと 0.3 秒未満)・外野から走者を刺した時・併殺の時だけ。
// 普通に捕って普通に投げてアウトの時は「アウト」だけ。アウトの言葉(out・tag_out)が来た時に、その時アウトになった走者の残りの距離で決める。
const RUN = 7.2, BAT = 6.6;   // defense.js の RUN_SPEED・BATTER_SPEED と同じ
const OF = new Set(['LF', 'CF', 'RF']);
function noteOut(def, pl) {
  const rs = [def.batterRunner, ...(def.runners || [])].filter((r) => r && r.out && !r._cmSeen);
  for (const r of rs) {
    r._cmSeen = true;
    const left = Math.max(0, 27.43 - (r.dist || 0)) / (r.isBatter ? BAT : RUN);
    const thrown = pl.lastThrow && !pl.lastThrow.self;
    if (thrown && left < 0.3) pl._cmGoodThrow = 'close';
    if (thrown && OF.has(def.my) && pl.fieldedBy === 'me' && !r.isBatter) pl._cmGoodThrow = 'outfield';
    (def._cmOut = def._cmOut || []).push({ left: +left.toFixed(2), thrown: !!thrown, batter: !!r.isBatter, my: def.my, good: pl._cmGoodThrow || null });
    if (def._cmOut.length > 300) def._cmOut.shift();
  }
  if ((pl.outs || 0) >= 2) pl._cmGoodThrow = pl._cmGoodThrow || 'dp';
}

// 打った瞬間の一声(「打った!」など)は打球音に重なって「ポン」と聞こえるので言わない(11/18 持ち主)。
// 打った時の実況は、打球の方向が分かってから(打って 0.5 秒後)方向の言葉(「三遊間!」「センターへ上がった」など)から始める。
const CONTACT = new Set(['hit', 'pulled', 'opposite', 'long_hit']);
const AFTER_CONTACT = 0.5;

function expand(def, keys, opt = {}) {
  const pl = def.play;
  let ks = [].concat(keys).filter(Boolean);
  if (!pl || !pl.opt) return { keys: ks, opt };
  const out = [];
  const contact = ks.some((k) => CONTACT.has(k)) || (opt.delay != null && opt.delay < 0.2 && opt.cut);
  for (const k of ks) {
    if (CONTACT.has(k)) { (def._cmContact = def._cmContact || []).push(k); continue; }
    if (k === 'hr_carry' && ks.includes('hr')) continue;   // 越えた後の「大きい…」は遅いので言わない
    if (k === 'hr') { if (!(pl.said && pl.said.hrw)) { (pl.said || (pl.said = {})).hrw = true; out.push(...homeRunWords(def, pl)); } continue; }
    if (k === 'caught') { const w = catchWord(def, pl); if (w) { (def._cmCatch = def._cmCatch || []).push(w); out.push(w); continue; } }
    if (k === 'out' || k === 'tag_out' || k === 'double_play' || k.startsWith('dp_')) noteOut(def, pl);
    if (k === 'nice_throw') {
      (def._cmThrow = def._cmThrow || []).push({ ok: !!pl._cmGoodThrow, why: pl._cmGoodThrow || null });
      if (def._cmThrow.length > 300) def._cmThrow.shift();
      if (!pl._cmGoodThrow) continue;
    }
    if (PRAISE.has(k)) {
      const ok = praiseOk(pl, k);
      (def._cmPraise = def._cmPraise || []).push({ key: k, ok, special: pl.special || null, evalKind: pl.evalKind || null });
      if (def._cmPraise.length > 300) def._cmPraise.shift();
      if (!ok) continue;
    }
    // 内野を抜けたゴロ・外野に落ちた打球は、打球の角度で方向を言う(「抜けていった!センター前!」)
    const dir = direction(def, pl, k);
    if (dir) { if (!(pl.said && pl.said.dir)) { (pl.said || (pl.said = {})).dir = true; out.push(dir); } continue; }
    out.push(k);
    if (k === 'home_in') {
      const w = scoreWord(def, pl);
      if (w && !(pl.said && pl.said['score_' + w])) { (pl.said || (pl.said = {}))['score_' + w] = true; out.push(w); }
    }
  }
  // 言葉が続く時は、句と句の間を中継らしく少しだけ空ける
  const o = { ...opt };
  if (contact) { o.delay = Math.max(o.delay || 0, AFTER_CONTACT); if (o.maxWait != null) o.maxWait = Math.max(o.maxWait, 0.8); }
  if (out.length > 1 && o.gap == null) o.gap = 0.08;
  if (out.length > ks.length && o.maxWait != null) o.maxWait = Math.max(o.maxWait, 1.4);
  return { keys: out, opt: o };
}

// 実況を鳴らすのは、自分が操作するプレーの場面だけ(打つ少し前の状況の読み上げから、プレーが終わって評価が出るまで)。
// 早送り(def.dg・def.ffw)・ほかの野手の自動のプレー・攻撃中・攻守交代・スキップした場面では鳴らさない。
// 試合の終わり(ゲームセット・サヨナラ)は結果の画面へ移る所だけ鳴らす。審判のコールと観客の音はここを通らないので今のまま。
const END_KEYS = new Set(['game_set', 'game_set_2', 'sayonara']);
function ownScene(def) { return !!def.play && !def.dg && !def.ffw; }
export function commentate(def, keys, opt = {}) {
  if (def.ffw || def.dg) { def._cmMuted = (def._cmMuted || 0) + 1; return null; }
  const r = expand(def, keys, opt);
  const send = () => { def.ctx.sound.voice(r.keys, r.opt); return r; };
  if (ownScene(def)) return send();
  if (def.g && def.g.over && r.keys.some((k) => END_KEYS.has(k))) return send(r.keys = r.keys.filter((k) => END_KEYS.has(k)));
  // 打つ前の状況の読み上げは、自分のプレーが始まる直前に呼ばれる。同じ流れのうちにプレーが始まった時だけ鳴らす
  queueMicrotask(() => { if (ownScene(def)) send(); else def._cmMuted = (def._cmMuted || 0) + 1; });
  return r;
}
