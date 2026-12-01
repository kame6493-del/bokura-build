// 11/28 夜 道具ガチャ → 11/30 夜 作り直し(持ち主「ゲーム内ポイント」「ガチャをドパドパ」「スパイクや道具を大量に」「球場は超絶高レア」
//   「球場は課金アイテムなので相応の難易度」「イベントを開いて運用」「バランスが崩壊しないように」)。表は docs/bp_gacha_events_1130.md。
// 引くのは遊んでたまる物だけ: BP(points.js。1 回 100・10 回 900)・無料の券・10 回の券(イベントのログインボーナス)。
//   お金で直接・間接に引く道は作らない(11/29 持ち主「全年齢のまま」)。前のアプリの課金(bp_gacha_*)とシーズンパスの毎日 1 回は外した。
// 道具: 守備の道具 4 種(グラブ・スパイク・リストバンド・アームスリーブ)× N/R/SR/SSR。付けると守備のキャリアの動きが少し良くなる(上限あり)。
//   効き方: 能力(肩・守備)に「その場だけ足す点」。点の帯は 11/30 夜に半分ほどに下げた(N 1〜2・R 2〜3・SR 3〜5・SSR 4〜8。実力のゲーム)
//   = 道具を何個足しても強さの上限は同じ(オンラインの釣り合いを崩さない)。同じ物が出ると Lv が 1 上がる(Lv5 の後は天井の点)。
// 球場(アプリ版だけ): まだ開いていない課金の球場が 0.2%(平均 500 回に 1 回)。1 回引くごとに球場メダル 1 枚、600 枚で好きな球場と交換。
//   毎日 30 分遊ぶ人で 1 つ 50〜60 日(¥300 で今すぐ買える方が早い = 課金の球場と食い合わない)。出てから 30 日の新しい球場は入れない(stadiums.js の since)。
//   当たった球場は localStorage の bp.won に残し、アプリの鍵(shop/gate.js の __ippomeOpen)が見る。
// 確率: N 51.8%・R 33%・SR 12%・SSR 3%・球場 0.2%(球場が無い時・ブラウザ版は N 52%)。10 回の 10 回目は SR 以上(SR 80%・SSR 20%)。
//   ピックアップ(events.js): SSR・SR の中で、その道具が出る割合を上げる(レア度ごとの確率は変えない)。
// 天井: 1 回引くごとに 1 点。100 点で SSR を 1 つ選べる。全部そろえると何かもらえる形(コンプガチャ)は作らない。確率は引く前の画面に全部出す。
// 保存は localStorage の r4walk.gear.v1(端末の中)。?nogear=1 で道具の効き目を 0。
import * as Pt from './points.js?v=1130a';
import * as Ev from './events.js?v=1130a';
import { STADIUMS } from './stadiums.js';

const KEY = 'r4walk.gear.v1';
export const SLOTS = {
  glove: { name: 'グラブ', ab: 'field', eff: 'reach', what: 'グラブの届く幅・飛び込み' },
  spike: { name: 'スパイク', ab: 'field', eff: 'start', what: '一歩目・走る速さ' },
  band: { name: 'リストバンド', ab: 'arm', eff: 'arm', what: '送球の速さ' },
  sleeve: { name: 'アームスリーブ', ab: 'arm', eff: 'aim', what: '送球の正確さ' },
};
export const SLOT_KEYS = Object.keys(SLOTS);
export const RAR = {
  // 11/30 夜 持ち主「あくまでもプレイヤーの実力で戦うゲーム」: 点の帯を半分ほどに下げた(前は N 1〜3・R 3〜6・SR 5〜10・SSR 8〜18)。
  //   SSR 一式 Lv5 でも能力 +8 まで = 動きの差は小さく、打球の読みと捕り方が一番効く。
  N: { p: 0.52, base: 1, max: 2, dupPt: 1, col: '#9aa7b8' },
  R: { p: 0.33, base: 2, max: 3, dupPt: 2, col: '#3f8cff' },
  SR: { p: 0.12, base: 3, max: 5, dupPt: 5, col: '#b45cff' },
  SSR: { p: 0.03, base: 4, max: 8, dupPt: 20, col: '#ffc21a' },
};
export const RAR_KEYS = ['SSR', 'SR', 'R', 'N'];
export const LV_MAX = 5, PITY = 100;
export const ST_P = 0.002, ST_MEDALS = 600;
export const TEN_SR = { SR: 0.8, SSR: 0.2 };
// 道具の一覧。[id, slot, rar, name, 色, 絵の元(無ければ自分の id), 絵の色を回す角度]
// 11/30 夜 足した物は、同じ道具・同じレア度の絵の色を回して使う(ChatGPT の絵ができたら img/gear/items/<id>.webp に置き、絵の元を外す)
const RAW = [
  ['g_n1', 'glove', 'N', '練習用グラブ', '#8a5a2b'], ['g_n2', 'glove', 'N', '草野球グラブ', '#a0703a'],
  ['g_r1', 'glove', 'R', '硬式グラブ 赤土', '#b0402a'], ['g_r2', 'glove', 'R', '硬式グラブ 紺', '#24408a'],
  ['g_sr1', 'glove', 'SR', '職人のグラブ 金糸', '#6a3a1a'], ['g_sr2', 'glove', 'SR', '名手モデル 漆黒', '#222222'],
  ['g_ssr1', 'glove', 'SSR', '黄金のグラブ', '#e0a81a'],
  ['s_n1', 'spike', 'N', '練習用スパイク', '#333333'], ['s_n2', 'spike', 'N', '白のスパイク', '#e8e8e8'],
  ['s_r1', 'spike', 'R', '軽量スパイク 赤', '#c0282a'], ['s_r2', 'spike', 'R', '軽量スパイク 青', '#1f5fd0'],
  ['s_sr1', 'spike', 'SR', '俊足スパイク 稲妻', '#f0c020'], ['s_sr2', 'spike', 'SR', '一歩目スパイク 翠', '#1fa060'],
  ['s_ssr1', 'spike', 'SSR', '疾風のスパイク', '#ffd23a'],
  ['b_n1', 'band', 'N', '綿のリストバンド', '#e8e8e8'], ['b_n2', 'band', 'N', '二重リストバンド', '#2a3a6a'],
  ['b_r1', 'band', 'R', '強肩バンド 赤', '#c8323a'], ['b_r2', 'band', 'R', '強肩バンド 紺', '#1b2a6e'],
  ['b_sr1', 'band', 'SR', '剛腕バンド 炎', '#ff6a1a'], ['b_sr2', 'band', 'SR', '剛腕バンド 氷', '#5ac8ff'],
  ['b_ssr1', 'band', 'SSR', '豪腕の金バンド', '#ffcf3a'],
  ['a_n1', 'sleeve', 'N', '練習用スリーブ', '#e8e8e8'], ['a_n2', 'sleeve', 'N', '黒のスリーブ', '#222222'],
  ['a_r1', 'sleeve', 'R', '制球スリーブ 緑', '#2f8a4a'], ['a_r2', 'sleeve', 'R', '制球スリーブ 紺', '#1f3570'],
  ['a_sr1', 'sleeve', 'SR', '精密スリーブ 銀', '#c0c8d4'], ['a_sr2', 'sleeve', 'SR', '星のスリーブ', '#2a2a6a'],
  ['a_ssr1', 'sleeve', 'SSR', '必中のスリーブ', '#ffd23a'],
];
// 11/30 夜 足した道具(色の名前 × 道具。絵は元の絵の色を回す)
const MORE = {
  glove: { pre: 'g', N: [['少年グラブ 黄', 'g_n1', 40], ['合皮グラブ 灰', 'g_n2', 180], ['軟式グラブ 橙', 'g_n1', 20], ['軟式グラブ 青', 'g_n2', 200]],
    R: [['硬式グラブ 若草', 'g_r1', 110], ['硬式グラブ 桜', 'g_r1', 320], ['硬式グラブ 空', 'g_r2', -30], ['硬式グラブ 橙', 'g_r1', 20], ['硬式グラブ 紫', 'g_r2', 60], ['硬式グラブ 深緑', 'g_r2', -100]],
    SR: [['職人のグラブ 紅蓮', 'g_sr1', -30], ['名手モデル 白銀', 'g_sr2', 0, 'inv'], ['職人のグラブ 群青', 'g_sr1', 200], ['名手モデル 翡翠', 'g_sr1', 120]],
    SSR: [['白金のグラブ', 'g_ssr1', 180], ['雪華のグラブ', 'g_ssr1', 160]] },
  spike: { pre: 's', N: [['練習用スパイク 紺', 's_n1', 0], ['白のスパイク 赤線', 's_n2', 0], ['ジュニアスパイク', 's_n1', 0], ['草野球スパイク', 's_n2', 0]],
    R: [['軽量スパイク 緑', 's_r1', 120], ['軽量スパイク 橙', 's_r1', 25], ['軽量スパイク 紫', 's_r2', 60], ['軽量スパイク 桃', 's_r1', 330], ['軽量スパイク 空', 's_r2', -20], ['軽量スパイク 黒金', 's_r1', 40]],
    SR: [['俊足スパイク 紅', 's_sr1', -50], ['一歩目スパイク 蒼', 's_sr2', 90], ['俊足スパイク 桜', 's_sr1', 290], ['一歩目スパイク 紫電', 's_sr2', 150]],
    SSR: [['迅雷のスパイク', 's_ssr1', 190], ['流星のスパイク', 's_ssr1', 250]] },
  band: { pre: 'b', N: [['綿のリストバンド 黄', 'b_n1', 0], ['二重リストバンド 赤', 'b_n2', 150], ['綿のリストバンド 緑', 'b_n1', 0], ['二重リストバンド 緑', 'b_n2', -100]],
    R: [['強肩バンド 緑', 'b_r1', 120], ['強肩バンド 橙', 'b_r1', 25], ['強肩バンド 紫', 'b_r2', 60], ['強肩バンド 空', 'b_r2', -30], ['強肩バンド 桃', 'b_r1', 330], ['強肩バンド 黒', 'b_r2', 0]],
    SR: [['剛腕バンド 雷', 'b_sr1', 40], ['剛腕バンド 翠', 'b_sr2', -70], ['剛腕バンド 紫苑', 'b_sr2', 80], ['剛腕バンド 紅白', 'b_sr1', -20]],
    SSR: [['紅白の豪腕バンド', 'b_ssr1', -40], ['白銀の豪腕バンド', 'b_ssr1', 180]] },
  sleeve: { pre: 'a', N: [['練習用スリーブ 紺', 'a_n1', 0], ['黒のスリーブ 白線', 'a_n2', 0], ['練習用スリーブ 灰', 'a_n1', 0], ['黒のスリーブ 赤線', 'a_n2', 0]],
    R: [['制球スリーブ 赤', 'a_r1', -120], ['制球スリーブ 橙', 'a_r1', -90], ['制球スリーブ 紫', 'a_r2', 60], ['制球スリーブ 空', 'a_r2', -30], ['制球スリーブ 桃', 'a_r1', 200], ['制球スリーブ 黄', 'a_r1', -60]],
    SR: [['精密スリーブ 金', 'a_sr1', 0, 'gold'], ['星のスリーブ 紅', 'a_sr2', 120], ['精密スリーブ 青', 'a_sr1', 0, 'blue'], ['雪のスリーブ', 'a_sr2', -60]],
    SSR: [['百発のスリーブ', 'a_ssr1', 180], ['極光のスリーブ', 'a_ssr1', 120]] },
};
const ITEMS0 = RAW.map(([id, slot, rar, name, col]) => ({ id, slot, rar, name, col, art: id, dh: 0 }));
for (const [slot, M] of Object.entries(MORE)) {
  for (const r of RAR_KEYS) {
    const have = ITEMS0.filter((x) => x.slot === slot && x.rar === r).length;
    (M[r] || []).forEach(([name, art, dh, fx], i) => {
      const id = `${M.pre}_${r.toLowerCase()}${have + i + 1}`;
      ITEMS0.push({ id, slot, rar: r, name, col: (ITEMS0.find((x) => x.id === art) || {}).col || '#888', art, dh: dh || 0, fx: fx || '' });
    });
  }
}
export const ITEMS = ITEMS0;
export const BY_ID = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
const inRar = (r) => ITEMS.filter((x) => x.rar === r);
export const bonusOf = (id, lv) => { const x = BY_ID[id]; if (!x) return 0; const R = RAR[x.rar], l = Math.max(1, Math.min(LV_MAX, lv || 1)); return Math.round((R.base + (R.max - R.base) * (l - 1) / (LV_MAX - 1)) * 2) / 2; };

// ------------------------------------------------------------ 球場(アプリ版だけ)
const appShop = () => { try { return !!(window.IPPOME_APP && window.IPPOME_APP.mode === 'shop') || /[?&]gcst=1/.test(location.search); } catch (e) { return false; } };
export function wonStadiums() { try { const a = JSON.parse(localStorage.getItem('bp.won') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function addWon(id) { const a = wonStadiums(); if (!a.includes(id)) a.push(id); try { localStorage.setItem('bp.won', JSON.stringify(a)); } catch (e) { /* */ } }
const isOpenSt = (id) => { try { if (wonStadiums().includes(id)) return true; return window.__ippomeOpen ? !!window.__ippomeOpen(id) : false; } catch (e) { return false; } };
// ガチャに入る球場: 課金の球場で、まだ開いていない・出てから 30 日たった物
export function stPool() {
  if (!appShop()) return [];
  const t = Date.now();
  return STADIUMS.filter((s) => s.paid && !isOpenSt(s.id) && !(s.since && Date.parse(s.since) + 30 * 86400000 > t));
}
const stName = (id) => (STADIUMS.find((s) => s.id === id) || {}).name || id;

// ------------------------------------------------------------ 確率の表
function rarTable() {
  const st = stPool().length > 0;
  return { ST: st ? ST_P : 0, SSR: RAR.SSR.p, SR: RAR.SR.p, R: RAR.R.p, N: RAR.N.p - (st ? ST_P : 0) };
}
// レア度の中の 1 つずつ(ピックアップの分を先に取る)
function within(r) {
  const L = inRar(r), pk = Ev.pickup(), out = {};
  const ids = pk ? pk.ids.filter((id) => BY_ID[id] && BY_ID[id].rar === r) : [];
  const share = ids.length ? pk.share : 0;
  for (const x of L) out[x.id] = ids.includes(x.id) ? share / ids.length : (1 - share) / (L.length - ids.length);
  return out;
}
export function rateTable() {
  const T = rarTable(), one = {}, ten = {};
  for (const r of RAR_KEYS) { const w = within(r); for (const id in w) { one[id] = T[r] * w[id]; ten[id] = (TEN_SR[r] || 0) * w[id]; } }
  const pool = stPool(); for (const s of pool) one['st:' + s.id] = T.ST / pool.length;
  return { one, ten, T };
}

// ------------------------------------------------------------ 保存
const fresh = () => ({ v: 2, own: {}, eq: { glove: null, spike: null, band: null, sleeve: null }, pt: 0, free: 0, ten: 0, stm: 0, pulls: 0, owed: [], grants: {}, hist: [], seen: 0 });
export function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') { const d = fresh(); return { ...d, ...j, eq: { ...d.eq, ...(j.eq || {}) }, own: j.own || {}, grants: j.grants || {}, owed: Array.isArray(j.owed) ? j.owed : [] }; } } catch (e) { /* 新しく */ }
  return fresh();
}
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 残せなくても遊べる */ } try { window.dispatchEvent(new CustomEvent('bp:gear')); } catch (e) { /* */ } }
const off = () => { try { return /[?&]nogear=1/.test(location.search); } catch (e) { return false; } };
export function bonus(S0) {
  const S = S0 || load(), out = { reach: 0, start: 0, arm: 0, aim: 0 };
  if (off()) return out;
  for (const k of SLOT_KEYS) { const id = S.eq[k], o = id && S.own[id]; if (o && BY_ID[id]) out[SLOTS[k].eff] = bonusOf(id, o.lv); }
  return out;
}
export function bestTag(S0) {
  const S = S0 || load(); let best = null, bv = -1;
  for (const k of SLOT_KEYS) { const id = S.eq[k], o = id && S.own[id]; if (!o || !BY_ID[id]) continue; const v = RAR_KEYS.length - RAR_KEYS.indexOf(BY_ID[id].rar) + o.lv / 10; if (v > bv) { bv = v; best = `${id}:${o.lv}`; } }
  return best;
}
export const parseTag = (t) => { const m = /^([a-z0-9_]{1,12}):([1-5])$/.exec(String(t || '')); return m && BY_ID[m[1]] ? { id: m[1], lv: +m[2], item: BY_ID[m[1]] } : null; };

// ------------------------------------------------------------ 引く
function rnd() { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); } }
function pickKey(tbl) { let u = rnd(), acc = 0; const ks = Object.keys(tbl); for (const k of ks) { acc += tbl[k] || 0; if (u < acc) return k; } return ks[ks.length - 1]; }
// 試験だけ(127.0.0.1 で ?gcdemo=st の時、次の 1 回目を球場に。録画用)
let demoSt = (() => { try { return /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /[?&]gcdemo=st/.test(location.search); } catch (e) { return false; } })();
function draw1(sure) {
  if (demoSt && !sure) { demoSt = false; const P = stPool(); if (P.length) return { st: P[0].id }; }
  const T = rarTable();
  const r = sure ? pickKey(TEN_SR) : pickKey({ ST: T.ST, SSR: T.SSR, SR: T.SR, R: T.R, N: T.N });
  if (r === 'ST') { const P = stPool(); if (P.length) return { st: P[Math.floor(rnd() * P.length) % P.length].id }; }
  const rr = r === 'ST' ? 'N' : r;
  return BY_ID[pickKey(within(rr))];
}
function gain(S, x) {
  const o = S.own[x.id]; let kind = 'new', pt = 0;
  if (!o) S.own[x.id] = { lv: 1, n: 1, t: Date.now() };
  else { o.n++; if (o.lv < LV_MAX) { o.lv++; kind = 'lvup'; } else { pt = RAR[x.rar].dupPt; S.pt += pt; kind = 'max'; } }
  const cur = S.eq[x.slot], cb = cur && S.own[cur] && BY_ID[cur] ? bonusOf(cur, S.own[cur].lv) : -1;
  let eq = false;
  if (bonusOf(x.id, S.own[x.id].lv) > cb) { S.eq[x.slot] = x.id; eq = true; }
  return { id: x.id, rar: x.rar, kind, lv: S.own[x.id].lv, pt, eq };
}
function gainSt(S, id) { addWon(id); return { st: id, rar: 'ST', kind: 'new' }; }
// n 回引く。src: 'bp'(BP を使う) | 'free'(1 回の券) | 'ten'(10 回の券)
export function pull(n, src) {
  const S = load(), out = [];
  if (src === 'free') { if (S.free < n) return null; S.free -= n; }
  else if (src === 'ten') { if (S.ten < 1) return null; S.ten -= 1; n = 10; }
  else if (src === 'bp') { if (!Pt.spend(n >= 10 ? Pt.COST10 : Pt.COST1 * n)) return null; }
  else return null;
  const medal = stPool().length > 0;
  for (let i = 0; i < n; i++) {
    const x = draw1(n >= 10 && i === n - 1);
    out.push(x && x.st ? gainSt(S, x.st) : gain(S, x));
    S.pt += 1; S.pulls++; if (medal) S.stm += 1;
  }
  S.hist = out.map((r) => ({ id: r.id || 'st:' + r.st, t: Date.now() })).concat(S.hist).slice(0, 30);
  save(S);
  return out;
}
export function exchange(id) {
  const S = load(), x = BY_ID[id]; if (!x || x.rar !== 'SSR' || S.pt < PITY) return null;
  S.pt -= PITY; const r = gain(S, x); r.pity = true; save(S); return r;
}
export function exchangeSt(id) {
  const S = load(); if (S.stm < ST_MEDALS || !stPool().some((s) => s.id === id)) return null;
  S.stm -= ST_MEDALS; save(S); return gainSt(S, id);
}
export function equip(slot, id) { const S = load(); if (!SLOTS[slot]) return; if (id && (!S.own[id] || BY_ID[id].slot !== slot)) return; S.eq[slot] = id || null; save(S); }
export function grant(key, n) {
  const S = load(); if (S.grants[key]) return 0;
  S.grants[key] = Date.now(); S.free += n; save(S);
  return n;
}
// イベントのログインボーナス・交換所の品を受け取る(points.js・events.js から)
export function applyGift(g) {
  if (!g) return [];
  const S = load(), got = [];
  if (g.tix) { S.free += g.tix; got.push(`1 回の券 ${g.tix} 枚`); }
  if (g.ten) { S.ten += g.ten; got.push(`10 回の券(10 回目は SR 以上)${g.ten} 枚`); }
  if (g.stm && stPool().length) { S.stm += g.stm; got.push(`球場メダル ${g.stm} 枚`); }
  if (g.bp) got.push(`${g.bp} BP`);
  save(S);
  if (g.item && BY_ID[g.item]) { const S2 = load(); gain(S2, BY_ID[g.item]); save(S2); got.push(BY_ID[g.item].name); }
  return got;
}
// 前のアプリの課金で引けていなかった分(11/30 夜 からは売っていない。残っていた時だけ)
export function settleOwed() {
  const S = load(); if (!S.owed.length) return [];
  const all = []; const n = S.owed.reduce((a, o) => a + (o.n || 0), 0); S.owed = []; save(S);
  if (n > 0) { const S2 = load(); S2.free += n; save(S2); const r = pull(n, 'free'); if (r) all.push(...r); }
  return all;
}

// ------------------------------------------------------------ 画面
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => (v * 100 >= 10 ? (v * 100).toFixed(1) : (v * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) + '%';
export function iconHtml(id, lv, cls) {
  const x = BY_ID[id]; if (!x) return '';
  const f = x.fx === 'inv' ? 'grayscale(1) brightness(1.6)' : x.fx === 'gold' ? 'sepia(1) saturate(3) hue-rotate(5deg) brightness(1.1)' : x.fx === 'blue' ? 'sepia(1) saturate(3) hue-rotate(180deg)' : x.dh ? `hue-rotate(${x.dh}deg) saturate(1.15)` : '';
  return `<i class="gcIc r${x.rar} s-${x.slot}${cls ? ' ' + cls : ''}" style="--gc:${x.col}"><i class="gcArt" style="background-image:url('img/gear/items/${x.art}.webp')${f ? `;filter:${f}` : ''}"></i><em>${x.rar}</em>${lv ? `<b>Lv${lv}</b>` : ''}</i>`;
}
const stIcon = (id, cls) => `<i class="gcIc rST${cls ? ' ' + cls : ''}"><i class="gcArt st" style="background-image:url('img/stadium_thumbs/${id}.jpg')"></i><em>球場</em></i>`;
let el = null, busy = false, onClose = null, view = 'main', toast = '';
function root() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'gcScreen'; el.className = 'gcScreen hide';
  document.body.appendChild(el);
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation());
  el.addEventListener('click', onClick);
  return el;
}
// その日のログイン(BP・イベントのボーナス)。キャリアの画面とガチャの画面を開いた時に呼ぶ。返り: 受け取った物の文
export function login() {
  const out = [];
  try { for (const g of Pt.dailyLogin()) { const t = g.gift ? applyGift(g.gift) : (g.bp ? [`${g.bp} BP`] : []); if (t.length) out.push(`${g.why}: ${t.join('・')}`); } } catch (e) { /* なし */ }
  return out;
}
export function open(opt = {}) {
  root(); onClose = opt.onClose || null; view = 'main';
  try { Ev.refresh().then((ok) => { if (ok && isOpen() && !gx) render(); });   /* 11/30 深夜 演出の途中は描き直さない */ } catch (e) { /* */ }
  const lg = login(); toast = lg.join('\n');
  const got = settleOwed();
  el.classList.remove('hide'); render();
  if (got.length) showResults(got, '前の購入の分を引きました');
  try { window.__app && window.__app.setOverlay && window.__app.setOverlay(true); } catch (e) { /* */ }
}
export function close() { if (!el) return; gxClear(); el.classList.add('hide'); el.innerHTML = ''; const f = onClose; onClose = null; if (f) try { f(); } catch (e) { /* */ } }
export const isOpen = () => !!el && !el.classList.contains('hide');
function slotsHtml(S) {
  const B = bonus(S);
  return `<div class="gcSlots">${SLOT_KEYS.map((k) => { const id = S.eq[k], o = id && S.own[id];
    return `<button class="gcSlot" data-slot="${k}">${id && BY_ID[id] ? iconHtml(id, o.lv) : '<i class="gcIc empty"><i class="gcArt"></i></i>'}<span><b>${esc(SLOTS[k].name)}</b><small>${id && BY_ID[id] ? esc(BY_ID[id].name) : 'なし'}</small><small class="gcEff">${esc(SLOTS[k].what)} ${B[SLOTS[k].eff] ? '+' + B[SLOTS[k].eff] : '±0'}</small></span></button>`; }).join('')}</div>`;
}
function eventsHtml() {
  const A = Ev.active(), U = Ev.upcoming();
  if (!A.length && !U.length) return '';
  const card = (E) => {
    const L = E.login ? Pt.eventLoginState(E.id) : null, M = E.medal ? Ev.medals(E.id) : null, pk = E.pickup && E.pickup.ids.filter((id) => BY_ID[id]);
    return `<div class="gcEv"><div class="gcEvH"><b>${esc(E.name)}</b><small>あと ${Ev.daysLeft(E)} 日</small></div>
      ${E.sub ? `<p>${esc(E.sub)}</p>` : ''}
      ${pk && pk.length ? `<div class="gcEvPk">${pk.map((id) => iconHtml(id, 0, 'sm')).join('')}<small>ピックアップ: ${pk.map((id) => esc(BY_ID[id].name)).join('・')}(${BY_ID[pk[0]].rar} の中で ${Math.round(E.pickup.share * 100)}%)</small></div>` : ''}
      ${L ? `<div class="gcEvLg">${E.login.map((r, i) => `<i class="${i < L.n ? 'on' : ''}">${i + 1}<small>${r.bp ? r.bp + 'BP' : r.ten ? '10回券' : r.tix ? '券' + r.tix : r.stm ? (stPool().length ? 'メダル' + r.stm : '-') : ''}</small></i>`).join('')}</div>` : ''}
      ${M ? `<button class="gcLink" data-act="evshop:${esc(E.id)}">${esc(E.medal.name)} ${M.m} 枚 ・ 交換所 ›</button>` : ''}</div>`;
  };
  return `<div class="gcEvs">${A.map(card).join('')}${U.map((E) => `<div class="gcEv next"><b>次のイベント: ${esc(E.name)}</b><small>${new Date(E.f).getMonth() + 1}/${new Date(E.f).getDate()} から</small></div>`).join('')}</div>`;
}
function missionsHtml() {
  const L = Pt.missions();
  return `<div class="gcMis"><b>今日の課題 <small>1 つ ${Pt.MISSION_BP} BP</small></b>${L.map((m) => `<div class="${m.done ? 'done' : ''}"><span>${esc(m.name)}</span><small>${m.done ? '達成' : `${m.p} / ${m.goal}`}</small></div>`).join('')}</div>`;
}
function render() {
  if (!el) return;
  if (view === 'rates') { el.innerHTML = ratesHtml(); return; }
  if (view.startsWith('slot:')) { el.innerHTML = slotPick(view.slice(5), load()); return; }
  if (view === 'pity') { el.innerHTML = pityHtml(load()); return; }
  if (view === 'stx') { el.innerHTML = stxHtml(load()); return; }
  if (view.startsWith('evshop:')) { el.innerHTML = evShopHtml(view.slice(7)); return; }
  const S = load(), bp = Pt.balance(), T = rarTable(), pool = stPool(), owned = Object.keys(S.own).filter((id) => BY_ID[id]).length, mul = Ev.bpMul();
  el.innerHTML = `<div class="gcSheet">
    <div class="gcTop"><button class="gcBack" data-act="close">戻る</button><h1>ガチャ</h1><span class="gcBp"><i>BP</i>${bp.toLocaleString()}</span></div>
    ${toast ? `<div class="gcToast">${esc(toast).replace(/\n/g, '<br>')}</div>` : ''}
    ${eventsHtml()}
    <div class="gcHero"><div class="gcHeroArt"></div><div class="gcHeroTx"><b>守備の道具${pool.length ? ' と 球場' : ''}</b><small>グラブ・スパイク・リストバンド・アームスリーブ ${ITEMS.length} 種${pool.length ? ` ・ まだ開いていない球場 ${pool.length} つ` : ''}</small><small>BP は試合・課題・ログインでたまります${mul > 1 ? ` ・ いまイベントで ${mul} 倍` : ''}</small></div></div>
    <div class="gcRates">${T.ST ? `<span class="rST">球場 ${pct(T.ST)}</span>` : ''}<span class="rSSR">SSR ${pct(T.SSR)}</span><span class="rSR">SR ${pct(T.SR)}</span><span class="rR">R ${pct(T.R)}</span><span class="rN">N ${pct(T.N)}</span><button class="gcLink" data-act="rates">出る物と確率 ›</button></div>
    <div class="gcPulls">
      <button class="gcPull" data-pull="bp1"${busy || bp < Pt.COST1 ? ' disabled' : ''}>1 回<small>${Pt.COST1} BP</small></button>
      <button class="gcPull ten" data-pull="bp10"${busy || bp < Pt.COST10 ? ' disabled' : ''}>10 回<small>${Pt.COST10} BP</small><em>10 回目は SR 以上</em></button>
      ${S.ten > 0 ? `<button class="gcPull free" data-pull="ten"${busy ? ' disabled' : ''}>10 回の券で引く<small>${S.ten} 枚</small></button>` : ''}
      ${S.free > 0 ? `<button class="gcPull free" data-pull="free1"${busy ? ' disabled' : ''}>券で 1 回<small>${S.free} 枚</small></button>` : ''}
      ${S.free >= 10 ? `<button class="gcPull free" data-pull="free10"${busy ? ' disabled' : ''}>券で 10 回<small>10 回目は SR 以上</small></button>` : ''}
    </div>
    <div class="gcPity"><div class="gcBar"><i style="width:${Math.min(100, S.pt)}%"></i></div><span>道具の天井 ${Math.min(S.pt, PITY)} / ${PITY}</span>${S.pt >= PITY ? '<button class="gcPull sm" data-act="pity">SSR を選ぶ</button>' : `<small>あと ${PITY - S.pt} 回で SSR を 1 つ選べます</small>`}</div>
    ${pool.length ? `<div class="gcPity st"><div class="gcBar"><i style="width:${Math.min(100, S.stm / ST_MEDALS * 100)}%"></i></div><span>球場メダル ${Math.min(S.stm, ST_MEDALS)} / ${ST_MEDALS}</span>${S.stm >= ST_MEDALS ? '<button class="gcPull sm" data-act="stx">球場を選ぶ</button>' : '<small>1 回引くごとに 1 枚</small>'}</div>` : ''}
    ${missionsHtml()}
    <h2 class="gcH">付けている道具 <small>集めた ${owned} / ${ITEMS.length}</small></h2>
    ${slotsHtml(S)}
    <p class="gcNote">同じ道具が出ると Lv が上がります(Lv${LV_MAX} まで。その後は天井の点に)。道具の点は 能力に足して効き、上限は 1 つあたり +${RAR.SSR.max} です。道具の差は小さく、打球の読みと捕り方(腕前)が一番効きます。</p>
    <p class="gcNote">BP・券・メダルは遊んでたまる物だけです(お金では買えません)。全部そろえても特別な物はもらえません。</p>
    <div class="gcRes hide"></div>
  </div>`;
  toast = '';
}
function ratesHtml() {
  const { one, ten, T } = rateTable(), pool = stPool();
  const rows = (tbl, keys) => keys.map((r) => `<tr class="h"><th colspan="3">${r} 合計 ${pct(inRar(r).reduce((s, x) => s + tbl[x.id], 0))}</th></tr>${inRar(r).map((x) => `<tr><td>${iconHtml(x.id, 0, 'sm')}</td><td>${esc(x.name)}<small>${esc(SLOTS[x.slot].name)} ・ ${esc(SLOTS[x.slot].what)} +${bonusOf(x.id, 1)}〜+${bonusOf(x.id, LV_MAX)}</small></td><td class="p">${pct(tbl[x.id])}</td></tr>`).join('')}`).join('');
  const stRows = pool.length ? `<tr class="h"><th colspan="3">球場 合計 ${pct(T.ST)}</th></tr>${pool.map((s) => `<tr><td>${stIcon(s.id, 'sm')}</td><td>${esc(s.name)}<small>球場が開きます</small></td><td class="p">${pct(one['st:' + s.id])}</td></tr>`).join('')}` : '';
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>出る物と確率</h1></div>
    <p class="gcNote">1 回ずつ・10 回の 1〜9 回目は 左の表、10 回の 10 回目は 右の表(SR 以上)で決まります。${pool.length ? '球場は まだ開いていない物だけが出ます。' : ''}</p>
    <div class="gcTbls"><table class="gcT"><caption>1 回ごと</caption>${stRows}${rows(one, RAR_KEYS)}</table><table class="gcT"><caption>10 回目(SR 以上)</caption>${rows(ten, ['SSR', 'SR'])}</table></div>
    <p class="gcNote">道具の天井: 1 回引くごとに 1 点。${PITY} 点で SSR を 1 つ選べます。同じ道具は Lv${LV_MAX} まで上がり、その後は天井の点(N 1・R 2・SR 5・SSR 20)になります。${pool.length ? `球場メダル: 1 回引くごとに 1 枚。${ST_MEDALS} 枚で まだ開いていない球場を 1 つ選べます。` : ''}</p></div>`;
}
function pityHtml(S) {
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>SSR を選ぶ</h1></div><p class="gcNote">天井 ${S.pt} 点のうち ${PITY} 点を使います。</p>
    <div class="gcPick">${inRar('SSR').map((x) => `<button class="gcPickB" data-pity="${x.id}">${iconHtml(x.id, S.own[x.id] ? S.own[x.id].lv : 0)}<span><b>${esc(x.name)}</b><small>${esc(SLOTS[x.slot].name)} ・ ${esc(SLOTS[x.slot].what)}</small></span></button>`).join('')}</div></div>`;
}
function stxHtml(S) {
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>球場を選ぶ</h1></div><p class="gcNote">球場メダル ${S.stm} 枚のうち ${ST_MEDALS} 枚を使います。</p>
    <div class="gcPick">${stPool().map((s) => `<button class="gcPickB" data-stx="${s.id}">${stIcon(s.id)}<span><b>${esc(s.name)}</b><small>${esc(s.desc || '')}</small></span></button>`).join('')}</div></div>`;
}
function evShopHtml(id) {
  const E = Ev.active().find((x) => x.id === id); if (!E || !E.medal) { view = 'main'; return ''; }
  const M = Ev.medals(id), pool = stPool();
  const nm = (it) => it.k === 'stm' ? `球場メダル ${it.n} 枚` : it.k === 'tix' ? `1 回の券 ${it.n} 枚` : it.k === 'item' && BY_ID[it.id] ? BY_ID[it.id].name : '?';
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>${esc(E.medal.name)}の交換所</h1></div>
    <p class="gcNote">${esc(E.medal.name)} ${M.m} 枚。試合 1 つで ${E.medal.perGame} 枚(ファインプレー 1 つで +${E.medal.perFine})。あと ${Ev.daysLeft(E)} 日。</p>
    <div class="gcPick">${E.medal.shop.map((it, i) => { if (it.k === 'stm' && !pool.length) return ''; const got = M.got[i] || 0, left = it.max - got;
      return `<button class="gcPickB" data-evbuy="${esc(id)}:${i}"${left <= 0 || M.m < it.cost ? ' disabled' : ''}>${it.k === 'item' ? iconHtml(it.id, 0) : '<i class="gcIc rR"><i class="gcArt"></i><em>' + (it.k === 'stm' ? 'メダル' : '券') + '</em></i>'}<span><b>${esc(nm(it))}</b><small>${it.cost} 枚 ・ あと ${Math.max(0, left)} 回</small></span></button>`; }).join('')}</div></div>`;
}
function slotPick(slot, S) {
  const L = ITEMS.filter((x) => x.slot === slot && S.own[x.id]).sort((a, b) => bonusOf(b.id, S.own[b.id].lv) - bonusOf(a.id, S.own[a.id].lv));
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>${esc(SLOTS[slot].name)}</h1></div>
    <p class="gcNote">${esc(SLOTS[slot].what)} に効きます。</p>
    <div class="gcPick">${L.map((x) => `<button class="gcPickB${S.eq[slot] === x.id ? ' on' : ''}" data-eq="${slot}:${x.id}">${iconHtml(x.id, S.own[x.id].lv)}<span><b>${esc(x.name)}</b><small>+${bonusOf(x.id, S.own[x.id].lv)}</small></span></button>`).join('')}
    <button class="gcPickB${S.eq[slot] ? '' : ' on'}" data-eq="${slot}:">${'<i class="gcIc empty"><i class="gcArt"></i></i>'}<span><b>付けない</b><small>±0</small></span></button></div>
    ${L.length ? '' : '<p class="gcNote">まだ持っていません。</p>'}</div>`;
}
// 11/30 深夜 演出の作り直し(持ち主「もっとガチャっぽく」「ドパれる感じで」)。中身と確率は pull で決まった後で、ここは見せ方だけ。
//   ため: 画面が暗くなり、光が真ん中に集まる(押すとすぐ次へ)。
//   色の予告: 白 N・青 R・紫 SR・金 SSR・虹 球場 = 出た物のうち一番高いレア度の色。時々 低い色から本当の色へ上がる(昇格)。本当の色より上は出さない。
//   はじける: 光の筋・放射の光・揺れ・紙吹雪(高いレア度ほど多く)。SR 以上は「○○確定」の札(出た物の一番高いレア度と同じ)。
//   札: 裏向きで一気に並ぶ(SR 以上は めくる前から縁が光る)。1 枚ずつ押す / 全部めくる。SSR は金色にはじける・球場は虹の場面(球場の絵を大きく)。
//   最後に NEW・Lv UP の印と「SSR ×1・SR ×2」の数え。「飛ばす」で すぐ一覧へ。
//   差し替えられる絵: gear.css の --gx-stage-art(後ろの絵)・--gx-back(札の裏)。置き場所は img/gear/gx_*.webp(gear.css の 11/30 深夜 の節)。
const GX_ORD = ['N', 'R', 'SR', 'SSR', 'ST'];
const GX_PROMO = { N: 0, R: 0.15, SR: 0.25, SSR: 0.35, ST: 0.55 };   // 昇格の演出が起きる割合(見せ方だけ。結果は変わらない)
const GX_BAN = { SR: 'SR 確定!', SSR: 'SSR 確定!!', ST: '球場 確定!!!' };
let gx = null;
const gxTierOf = (r) => (r.st ? 'ST' : r.rar);
const gxSound = (f) => { try { const s = window.__app && window.__app.sound; if (s) f(s); } catch (e) { /* 音なし */ } };
const gxBox = () => el && el.querySelector('.gcRes');
function gxLater(ms, f) { if (!gx) return; const g = gx; g.tm.push(setTimeout(() => { if (gx === g) f(); }, ms)); }
function gxClear() { if (gx) for (const t of gx.tm) clearTimeout(t); gx = null; }
const gxBits = (n, cls, f) => { let h = ''; for (let i = 0; i < n; i++) h += `<i class="${cls}" style="${f(i)}"></i>`; return h; };
const GX_CF = { SR: ['#b45cff', '#e7c8ff', '#ffffff', '#7a3cff'], SSR: ['#ffd23a', '#fff3b0', '#ffae00', '#ffffff', '#ff8a1a'], ST: ['#ff4d6d', '#ffb21a', '#3ddc84', '#3fa9ff', '#b45cff', '#ffffff'] };
function gxConfetti(n, t) {
  const C = GX_CF[t] || GX_CF.SR, R = Math.random;
  return gxBits(n, 'gxCf', (i) => `--x:${(R() * 100).toFixed(1)}vw;--c:${C[i % C.length]};--d:${(R() * 0.6).toFixed(2)}s;--t:${(1.6 + R() * 1.4).toFixed(2)}s;--rt:${Math.round(360 + R() * 720)}deg;--dx:${Math.round(R() * 80 - 40)}px;--w:${(6 + R() * 6).toFixed(0)}px`);
}
function gxSparks(n, t) {
  const C = GX_CF[t] || GX_CF.SR, R = Math.random;
  return gxBits(n, 'gxSp', (i) => `--a:${(i * 360 / n + R() * 8).toFixed(1)}deg;--c:${C[i % C.length]};--d:${(R() * 0.12).toFixed(2)}s;--l:${Math.round(40 + R() * 50)}vmax`);
}
function gxSumHtml(res) {
  const n = {}; for (const r of res) { const t = gxTierOf(r); n[t] = (n[t] || 0) + 1; }
  const nm = { ST: '球場', SSR: 'SSR', SR: 'SR', R: 'R', N: 'N' };
  const nw = res.filter((r) => !r.st && r.kind === 'new').length, lv = res.filter((r) => r.kind === 'lvup').length;
  return ['ST', 'SSR', 'SR', 'R', 'N'].filter((t) => n[t]).map((t) => `<span class="s${t}">${nm[t]} ×${n[t]}</span>`).join('') + (nw ? `<span class="sNew">NEW ×${nw}</span>` : '') + (lv ? `<span class="sLv">Lv UP ×${lv}</span>` : '');
}
function showResults(res, head) {
  const box = gxBox(); if (!box || !res || !res.length) return;
  gxClear();
  const top = res.reduce((b, r) => (GX_ORD.indexOf(gxTierOf(r)) > GX_ORD.indexOf(b) ? gxTierOf(r) : b), 'N'), ti = GX_ORD.indexOf(top);
  let start = ti;
  const fp = /[?&]gxpromo=1/.test(location.search);   // 試験用: 昇格を必ず見せる(白から本当の色まで)
  if (ti > 0 && (fp || Math.random() < GX_PROMO[top])) start = fp ? 0 : Math.max(0, ti - 1 - (Math.random() < 0.4 ? 1 : 0));   // 昇格: 低い色から本当の色へ(上へだけ)
  const steps = GX_ORD.slice(start, ti + 1), many = res.length > 1;
  gx = { res, top, tm: [], phase: 'charge', open: res.map(() => false), q: null, scene: false };
  const card = (r, i) => {
    const t = gxTierOf(r);
    const face = r.st ? `${stIcon(r.st)}<b>${esc(stName(r.st))}</b><small class="gxTag nw">球場が開いた</small>`
      : `${iconHtml(r.id, r.lv)}<b>${esc(BY_ID[r.id].name)}</b><small class="gxTag${r.kind === 'new' ? ' nw' : r.kind === 'lvup' ? ' lv' : ''}">${r.kind === 'new' ? 'NEW' : r.kind === 'lvup' ? `Lv${r.lv} に UP` : `天井 +${r.pt}`}</small>${r.eq ? '<small class="gxEq">付けた</small>' : ''}`;
    return `<button class="gxCard b${t}" data-gx="${i}" style="--i:${i}"><i class="gxAura"></i><span class="gxIn"><i class="gxBack"><i class="gxEmb">BP</i></i><span class="gxFace r${t}">${face}</span></span><i class="gxPop"></i></button>`;
  };
  const dots = gxBits(22, 'gxDot', (i) => `--a:${(i * 360 / 22 + Math.random() * 10).toFixed(0)}deg;--r:${(34 + Math.random() * 26).toFixed(0)}vmax;--d:${(Math.random() * 0.8).toFixed(2)}s`);
  box.className = `gcRes gx g${steps[0]}${many ? ' many' : ''}`;
  box.innerHTML = `<div class="gxStage"><i class="gxDark"></i><i class="gxRays"></i><i class="gxGlow"></i>${dots}<i class="gxOrb"></i><i class="gxRing"></i><i class="gxFlash"></i><div class="gxFx"></div>${GX_BAN[top] ? `<b class="gxBan">${GX_BAN[top]}</b>` : ''}</div>
    <div class="gxBoard"><h2>${esc(head || (many ? `${res.length} 回の結果` : '結果'))}</h2>
      <div class="gxCards n${res.length}">${res.map(card).join('')}</div>
      <div class="gxSum"></div>
      <div class="gxBtns">${many ? '<button class="gxAll" data-act="flipall">全部めくる</button>' : ''}<button class="gxOk" data-act="resok">OK</button></div>
      <p class="gxHint">${many ? '札を押すと めくれます' : ''}</p></div>
    <div class="gxScene hide"></div>
    <button class="gcSkip" data-act="skip">飛ばす</button>`;
  gxSound((s) => s.crowdEvent && s.crowdEvent('prepitch'));   // 客席が静まる
  const base = 850, step = 430;
  steps.slice(1).forEach((t, k) => gxLater(base + k * step, () => gxTier(t, true)));
  gxLater(base + (steps.length - 1) * step + 300, gxBurst);
}
function gxTier(t, up) {
  const box = gxBox(); if (!box) return;
  box.className = box.className.replace(/\bg(N|R|SR|SSR|ST)\b/, 'g' + t);
  if (up) { box.classList.remove('up'); void box.offsetWidth; box.classList.add('up'); gxSound((s) => s.sfx && s.sfx('mitt', { gain: 0.9 })); }
}
function gxBurst() {
  const box = gxBox(); if (!box || !gx || gx.phase !== 'charge') return;
  for (const t of gx.tm) clearTimeout(t); gx.tm = [];
  gx.phase = 'deal'; gxTier(gx.top, false);
  const t = gx.top, ti = GX_ORD.indexOf(t);
  box.classList.remove('up'); box.classList.add('burst'); if (ti >= 3) box.classList.add('shk');
  const fx = box.querySelector('.gxFx');
  if (fx) fx.innerHTML = ti >= 2 ? gxConfetti([0, 0, 24, 48, 72][ti], t) + gxSparks([0, 0, 12, 22, 30][ti], t) : '';
  gxSound((s) => {
    if (s.sfx) s.sfx(ti >= 2 ? 'bat_barrel' : 'bat_solid', { gain: 0.9 });
    if (t === 'ST' && s.celebrate) s.celebrate(1, true);
    else if (s.crowdEvent) s.crowdEvent(ti >= 3 ? 'fine' : ti === 2 ? 'out' : 'contact', ti >= 3 ? 1 : 0.7);
  });
  gxLater(ti >= 2 ? 900 : 380, gxDeal);
}
function gxDeal() {
  const box = gxBox(); if (!box || !gx || gx.phase === 'pick') return;
  for (const t of gx.tm) clearTimeout(t); gx.tm = [];
  box.classList.add('deal'); gx.phase = 'pick';
  if (gx.res.length === 1) gxLater(650, () => gxFlip(0));
}
function gxFlip(i) {
  const box = gxBox(); if (!box || !gx || gx.open[i] || gx.scene) return false;
  const c = box.querySelector(`.gxCard[data-gx="${i}"]`); if (!c) return false;
  gx.open[i] = true; c.classList.add('open');
  const r = gx.res[i], t = gxTierOf(r);
  if (t === 'SSR' || t === 'ST') { box.classList.remove('shk2'); void box.offsetWidth; box.classList.add('shk2'); }
  gxSound((s) => { if (!s.sfx) return; if (t === 'SSR') { s.sfx('bat_barrel', { gain: 0.9 }); if (s.crowdEvent) s.crowdEvent('fine', 0.7); } else s.sfx(t === 'SR' ? 'mitt' : 'glove', { gain: t === 'SR' ? 0.9 : 0.5 }); });
  if (t === 'ST') gxLater(500, () => gxScene(r));
  gxDone();
  return true;
}
function gxScene(r) {
  const box = gxBox(); if (!box || !gx) return;
  const sc = box.querySelector('.gxScene'); if (!sc) return;
  gx.scene = true;
  sc.innerHTML = `<i class="gxSRays"></i><div class="gxSFx">${gxConfetti(70, 'ST')}${gxSparks(30, 'ST')}</div>
    <h3>球場が当たった!</h3><div class="gxSFrame"><i class="gxSImg" style="background-image:url('img/stadium_thumbs/${esc(r.st)}.jpg')"></i></div>
    <b class="gxSName">${esc(stName(r.st))}</b><small>この球場で遊べるようになりました ・ 押して次へ</small>`;
  sc.classList.remove('hide');
  gxSound((s) => s.celebrate && s.celebrate(1, true));
  gxLater(4200, gxSceneEnd);
}
function gxSceneEnd() {
  const box = gxBox(); if (!box || !gx || !gx.scene) return;
  const sc = box.querySelector('.gxScene'); if (sc) { sc.classList.add('hide'); sc.innerHTML = ''; }
  gx.scene = false;
  if (gx.q) gxLater(200, gxNext);
}
function gxNext() {
  if (!gx || !gx.q || gx.scene) return;
  const i = gx.q.shift(); if (i == null) { gx.q = null; return; }
  gxFlip(i);
  const t = gxTierOf(gx.res[i]);
  if (t !== 'ST') gxLater(t === 'SSR' ? 650 : t === 'SR' ? 260 : 140, gxNext);
}
function gxFlipAll() {
  if (!gx || gx.phase !== 'pick' || gx.q) return;
  gx.q = gx.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  gxNext();
}
function gxDone() {
  const box = gxBox(); if (!box || !gx || gx.open.some((o) => !o)) return;
  const s = box.querySelector('.gxSum'); if (s && !s.innerHTML) s.innerHTML = gxSumHtml(gx.res);
  box.classList.add('done');
}
function gxSkip() {
  const box = gxBox(); if (!box) return;
  if (!gx) { box.classList.add('skip'); return; }
  for (const t of gx.tm) clearTimeout(t); gx.tm = []; gx.q = null;
  gx.phase = 'pick'; gx.scene = false; gxTier(gx.top, false);
  box.classList.remove('up', 'shk', 'shk2'); box.classList.add('burst', 'deal', 'skip');
  const sc = box.querySelector('.gxScene'); if (sc) { sc.classList.add('hide'); sc.innerHTML = ''; }
  const fx = box.querySelector('.gxFx'); if (fx) fx.innerHTML = '';
  box.querySelectorAll('.gxCard').forEach((c) => c.classList.add('open'));
  gx.open = gx.open.map(() => true); gxDone();
}
// 札・場面・ための間を押した時(ボタンの data-act 以外)。true = ここで使った
function gxTap(e) {
  if (!gx) return false;
  const box = gxBox(); if (!box || !box.contains(e.target)) return false;
  if (gx.scene) { gxSceneEnd(); return true; }
  if (e.target.closest('[data-act]')) return false;
  if (gx.phase === 'charge') { gxBurst(); return true; }
  if (gx.phase === 'deal') { gxDeal(); return true; }
  const c = e.target.closest('.gxCard');
  if (c && gx.phase === 'pick') { gxFlip(+c.dataset.gx); return true; }
  return false;
}
function doPull(kind) {
  if (busy) return;
  const r = kind === 'bp1' ? pull(1, 'bp') : kind === 'bp10' ? pull(10, 'bp') : kind === 'ten' ? pull(10, 'ten') : kind === 'free10' ? pull(10, 'free') : pull(1, 'free');
  render(); if (r && r.length) showResults(r);
}
function onClick(e) {
  if (gxTap(e)) return;   // 11/30 深夜 演出の中(ため・札・球場の場面)
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act || '';
  if (a === 'close') return close();
  if (a === 'main') { view = 'main'; return render(); }
  if (a === 'rates') { view = 'rates'; return render(); }
  if (a === 'pity') { view = 'pity'; return render(); }
  if (a === 'stx') { view = 'stx'; return render(); }
  if (a.startsWith('evshop:')) { view = a; return render(); }
  if (a === 'skip') return gxSkip();
  if (a === 'flipall') return gxFlipAll();
  if (a === 'resok') { gxClear(); const box = el.querySelector('.gcRes'); if (box) { box.className = 'gcRes hide'; box.innerHTML = ''; } return; }
  if (b.dataset.pull) return doPull(b.dataset.pull);
  if (b.dataset.slot) { view = 'slot:' + b.dataset.slot; return render(); }
  if (b.dataset.eq != null) { const [s, id] = b.dataset.eq.split(':'); equip(s, id); view = 'main'; return render(); }
  if (b.dataset.pity) { const r = exchange(b.dataset.pity); view = 'main'; render(); if (r) showResults([r], '天井で選びました'); return; }
  if (b.dataset.stx) { const r = exchangeSt(b.dataset.stx); view = 'main'; render(); if (r) showResults([r], 'メダルで球場を開きました'); return; }
  if (b.dataset.evbuy) { const [id, i] = b.dataset.evbuy.split(':'); const g = Ev.buy(id, +i); if (g) { const t = applyGift(g.k === 'stm' ? { stm: g.n } : g.k === 'tix' ? { tix: g.n } : { item: g.id }); toast = '交換しました: ' + t.join('・'); } render(); }
}
window.addEventListener('keydown', (e) => { if (isOpen() && e.key === 'Escape' && gx && gx.open.some((x) => !x)) { e.stopPropagation(); gxSkip(); return; } if (isOpen() && e.key === 'Escape') { e.stopPropagation(); close(); } }, true);
try { Ev.refresh(); } catch (e) { /* */ }
try { window.__bpGear = { open, close, isOpen, load, save, pull, exchange, exchangeSt, equip, grant, applyGift, login, settleOwed, bonus, bestTag, parseTag, rateTable, stPool, wonStadiums, ITEMS, BY_ID, SLOTS, RAR, iconHtml, bonusOf, PITY }; } catch (e) { /* */ }
// 11/30 深夜 BP がどこからでも見える札(持ち主「所持ポイントがどこからでも見れるように」)と、タイトルのガチャのボタン(「ガチャボタン一つ足して」)。
//   1 つの札で両方: タイトルが一番上に出ている時は「ガチャ BP 1,234」のボタン、ほかの画面(キャリア・ランキング・対戦・一時停止)では右上の小さな「BP 1,234」。
//   守っている最中(画面の札が出ていない時 = __app.overlay が false)は出さない(プレーの邪魔をしない。一時停止の画面では出る)。ガチャの画面の中は見出しの BP を使う。
//   押すとガチャが開き、閉じると元の画面へ戻る。数は 'bp:points'(points.js)ですぐ変わる。
let chipEl = null;
function chipNum() { try { return Pt.balance().toLocaleString(); } catch (e) { return '0'; } }
function chipPaint() {
  if (chipEl) { const b = chipEl.querySelector('.bcN b'); if (b) b.textContent = chipNum(); }
  if (isOpen()) { const g = el.querySelector('.gcBp'); if (g) g.innerHTML = `<i>BP</i>${chipNum()}`; }
}
function chipSync() {
  if (!document.body) return;
  if (!chipEl) {
    chipEl = document.createElement('button'); chipEl.id = 'bpChip'; chipEl.type = 'button'; chipEl.setAttribute('aria-label', 'ガチャ(BP)');
    chipEl.innerHTML = '<span class="bcG">ガチャ</span><span class="bcN"><i>BP</i><b>0</b></span>';
    document.body.appendChild(chipEl);
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) chipEl.addEventListener(ev, (e) => e.stopPropagation());
    chipEl.addEventListener('click', (e) => {
      e.stopPropagation(); if (isOpen()) return;
      open({ onClose: () => { chipSync(); try { const C = window.__career && window.__career.ui; if (C && C.hub && !C.hub.classList.contains('hide') && C.renderHub) C.renderHub(); } catch (er) { /* */ } } });
      chipSync();
    });
    chipPaint();
  }
  const app = window.__app, t = document.getElementById('title');
  const ttl = !!(t && !t.classList.contains('hide') && t.classList.contains('uiSet') && t.classList.contains('fxSet'));
  const ls = document.getElementById('loadScreen');
  let on = (ttl || !!(app && app.overlay)) && !isOpen() && !(ls && !ls.classList.contains('hide'));
  let onTitle = false;
  if (on) {
    // 一番上に出ている物を見る(タイトルの上にロッカーなどが重なっている時は 小さい札)
    let hit = null; try { hit = document.elementsFromPoint(innerWidth / 2, innerHeight * 0.3).find((x) => { if (x === chipEl || chipEl.contains(x)) return false; const r = x.getBoundingClientRect(); return r.width >= innerWidth * 0.8 && r.height >= innerHeight * 0.8; });   /* 画面いっぱいの物(紙吹雪などの小さな飾りは見ない) */ } catch (e) { /* */ }
    onTitle = ttl && !!hit && t.contains(hit);
    if (!onTitle && hit && hit.id === 'view') on = false;   // 球場の絵だけ = 守っている・歩いている最中
  }
  chipEl.classList.toggle('on', on); chipEl.classList.toggle('ttl', onTitle);
}
window.addEventListener('bp:points', () => { try { chipPaint(); } catch (e) { /* */ } });
window.addEventListener('storage', (e) => { if (e.key === 'r4walk.bp.v1') try { chipPaint(); } catch (er) { /* */ } });
setInterval(() => { try { chipSync(); } catch (e) { /* */ } }, 400);
