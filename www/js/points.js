// 11/30 夜 ボールパークポイント(BP)。持ち主「ゲーム内ポイント要素」「ガチャをドパドパ」「バランスが崩壊しないように」。
// 遊んでたまるだけ。お金では買えない(お金で直接・間接にガチャを引かせない = 全年齢のまま。11/29 持ち主)。→ 12/1 アプリ版だけ有償の BP を売る(下の 12/1 の節)。
//   試合(守備のキャリア): 60 + ファイン 15 + 好プレー 5 + 刺殺・補殺 2 + UZR プラス 40×UZR(上限 40) + 無失策 20、1 試合 200 まで。
//     その日 20 試合を超えた分は半分(ため込みすぎの止め)。イベントの倍率(events.js)を掛ける。
//   ログイン 50 / 日。毎日の課題 3 つ 各 100。
//   目安: 1 日 30 分(6 試合)で 約 1,000 BP = ガチャ 10 回くらい。
// 使い道はガチャ(gear.js: 1 回 100・10 回 900)。表は docs/bp_gacha_events_1130.md。
// 保存は localStorage の r4walk.bp.v1(端末の中だけ)。
// 12/1 10:40 持ち主「課金して追加ポイント買える追加できるようにして」(年齢区分が上がるのを承知で BP を売る。11/29 の「全年齢のまま」はこれで上書き)。
//   有償の BP(アプリ版のショップで買う。shop/shop.js が addPaid で足す)は、遊んでたまる BP(bp)と分けて paid に持つ。
//   paid: [{ n: 残り, n0: 買った数, t: 買った時, exp: 消える時(t + 180 日), tid: 購入の記録, pid: 商品 }]
//   180 日で消える(資金決済法の前払式支払手段。有効期限 6 か月以内は届け出が要らない)。消えた分は log に残す。
//   使う時は 無料の BP から先に、足りない分を有償の BP の 消える日が早い物から。確率・中身・半額・ステップアップは どちらで払っても同じ。
// 12/1 長く楽しめる釣り合い(docs/balance_1201.md): 毎週の課題を足した。ごほうびは BP ではなく 1 回の券(1 つ 1 枚・週 3 枚まで = BP なら 300 相当、無料の人の週の BP の 4% ほど)。
//   毎日の課題は今のまま(1 つ 100 BP。もう 1 日の BP の 3 割なので、これ以上は足さない)。
//   3 つ全部を終えた週を数え(wk.full)、4 週で称号「皆勤の守備職人」(js/cosmetics.js の comp 'wk4'。見た目だけ)。券は gear.js の login が受け取る(takeWeeklyGifts)。
import * as Ev from './events.js?v=1130a';

const KEY = 'r4walk.bp.v1';
export const COST1 = 100, COST10 = 900;
export const LOGIN_BP = 50, MISSION_BP = 100, GAME_MAX = 200, SOFT_GAMES = 20;

const dayKey = (t) => { const d = t ? new Date(t) : new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const today = () => dayKey();
const fresh = () => ({ v: 1, bp: 0, total: 0, day: '', games: 0, login: '', mis: { day: '', list: [] }, wk: { wk: '', list: [], gift: 0, full: 0 }, evl: {}, log: [], paid: [] });
export const PAID_DAYS = 180;
const DAY = 86400000;
const okLot = (o) => o && typeof o === 'object' && Number.isFinite(+o.n) && Number.isFinite(+o.exp);
export function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') return expire({ ...fresh(), ...j, mis: j.mis || { day: '', list: [] }, wk: j.wk && typeof j.wk === 'object' ? { wk: '', list: [], gift: 0, full: 0, ...j.wk } : { wk: '', list: [], gift: 0, full: 0 }, evl: j.evl || {}, log: Array.isArray(j.log) ? j.log : [], paid: Array.isArray(j.paid) ? j.paid.filter(okLot) : [] }); } catch (e) { /* 新しく */ }
  return fresh();
}
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 残せなくても遊べる */ } try { window.dispatchEvent(new CustomEvent('bp:points')); } catch (e) { /* */ } }
const addLog = (S, n, why) => { S.log.unshift({ n, why, t: Date.now() }); S.log = S.log.slice(0, 40); };
function add(S, n, why) { n = Math.max(0, Math.round(n)); if (!n) return 0; S.bp += n; S.total += n; addLog(S, n, why); return n; }
// 12/1 有償の BP: 期限の過ぎた分を外す(読むたびに。外した時は保存して log に「期限切れ」)
function expire(S) {
  const now = Date.now(), gone = S.paid.filter((o) => +o.exp <= now && +o.n > 0);
  if (!gone.length && S.paid.every((o) => +o.n > 0 && +o.exp > now)) return S;
  for (const o of gone) addLog(S, -Math.round(+o.n), '有償の BP の期限切れ');
  S.paid = S.paid.filter((o) => +o.exp > now && +o.n > 0);
  if (gone.length) save(S);
  return S;
}
const paidSum = (S) => S.paid.reduce((a, o) => a + Math.max(0, Math.round(+o.n)), 0);
export const freeBalance = () => load().bp;
export const paidBalance = () => paidSum(load());
export const balance = () => { const S = load(); return S.bp + paidSum(S); };
// 有償の BP の残りの組(消える日が早い順)。ガチャの画面・ショップの札に出す
export function paidLots() { return load().paid.slice().sort((a, b) => a.exp - b.exp).map((o) => ({ n: Math.round(+o.n), exp: +o.exp, t: +o.t, pid: o.pid || '' })); }
// 無料の BP から先に使い、足りない分を有償の BP の消える日が早い物から
export function spend(n, why) {   // 12/1 夜 why: 使い道の名前(無ければガチャ。第7弾の着せ替えを BP で買う時は「着せ替え」)
  const S = load(); n = Math.round(n);
  if (S.bp + paidSum(S) < n) return false;
  const f = Math.min(S.bp, n); S.bp -= f; let rest = n - f;
  for (const o of S.paid.slice().sort((a, b) => a.exp - b.exp)) { if (rest <= 0) break; const k = Math.min(Math.round(+o.n), rest); o.n = Math.round(+o.n) - k; rest -= k; }
  S.paid = S.paid.filter((o) => o.n > 0);
  const w = why || 'ガチャ';
  addLog(S, -n, f === n ? w : f > 0 ? `${w}(有償${n - f})` : `${w}(有償)`);
  save(S); return true;
}
// 有償の BP を足す(shop/shop.js から。購入の記録 tid ごとに 1 回だけ。同じ tid は足さない)。t は買った時(ストアの purchaseDate)。返り: 足した数
export function addPaid(n, tid, t, pid) {
  const S = load(); n = Math.max(0, Math.round(n)); if (!n) return 0;
  const id = String(tid || 'local-' + Date.now());
  S.paidSeen = S.paidSeen && typeof S.paidSeen === 'object' ? S.paidSeen : {};
  if (S.paidSeen[id]) return 0;
  const t0 = Number.isFinite(+t) && +t > 0 ? Math.min(+t, Date.now()) : Date.now(), exp = t0 + PAID_DAYS * DAY;
  S.paidSeen[id] = t0;
  if (exp <= Date.now()) { save(S); return 0; }   // もう期限の過ぎた購入(古い記録)は足さない
  S.paid.push({ n, n0: n, t: t0, exp, tid: id, pid: pid || '' });
  addLog(S, n, '有償の BP(購入)');
  save(S); return n;
}

// ------------------------------------------------------------ 毎日の課題(日ごとに 3 つ。日付から決める = 誰でも同じ日は同じ課題)
export const MISSIONS = [
  { id: 'g3', name: '試合に3回出る', goal: 3, of: (g) => 1 },
  { id: 'fine', name: 'ファインプレーを1つ', goal: 1, of: (g) => g.fine || 0 },
  { id: 'noerr', name: '失策なしで1試合を終える', goal: 1, of: (g) => (g.e === 0 && (g.po + g.a) > 0 ? 1 : 0) },
  { id: 'uzr', name: 'UZR をプラスで1試合を終える', goal: 1, of: (g) => (g.uzr > 0 ? 1 : 0) },
  { id: 'po6', name: 'アウトを6つ取る(刺殺)', goal: 6, of: (g) => g.po || 0 },
  { id: 'a2', name: '補殺を2つ', goal: 2, of: (g) => g.a || 0 },
  { id: 'dive', name: '飛び込んで捕る', goal: 1, of: (g) => g.dive || 0 },
  { id: 'g5', name: '試合に5回出る', goal: 5, of: (g) => 1 },
];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function rollMissions(S) {
  const d = today(); if (S.mis.day === d && S.mis.list.length) return false;
  const pool = MISSIONS.slice(), out = []; let h = hash('bp' + d);
  while (out.length < 3 && pool.length) { const i = h % pool.length; out.push({ id: pool[i].id, p: 0, done: false }); pool.splice(i, 1); h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; }
  S.mis = { day: d, list: out }; return true;
}
export function missions() { const S = load(); if (rollMissions(S)) save(S); return S.mis.list.map((m) => ({ ...m, ...MISSIONS.find((x) => x.id === m.id) })); }

// ------------------------------------------------------------ 12/1 毎週の課題(月曜から日曜。週ごとに 3 つ。ごほうびは 1 回の券 1 枚ずつ)
export const WEEKLY = [
  { id: 'wg15', name: '今週試合に15回出る', goal: 15, of: (g) => 1 },
  { id: 'wfine5', name: '今週ファインプレーを5つ', goal: 5, of: (g) => g.fine || 0 },
  { id: 'wnoerr5', name: '今週失策なしの試合を5つ', goal: 5, of: (g) => (g.e === 0 && (g.po + g.a) > 0 ? 1 : 0) },
  { id: 'wuzr5', name: '今週 UZR プラスの試合を5つ', goal: 5, of: (g) => (g.uzr > 0 ? 1 : 0) },
  { id: 'wdive3', name: '今週飛び込んで3回捕る', goal: 3, of: (g) => g.dive || 0 },
];
export const WEEKLY_TIX = 1, WEEKLY_FULL_TITLE = 4;
export const weekKey = (t) => { const d = t ? new Date(t) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d.getTime()); };
function rollWeekly(S) {
  const w = weekKey(); if (S.wk.wk === w && S.wk.list.length) return false;
  const pool = WEEKLY.slice(), out = []; let h = hash('wk' + w);
  while (out.length < 3 && pool.length) { const i = h % pool.length; out.push({ id: pool[i].id, p: 0, done: false }); pool.splice(i, 1); h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; }
  S.wk = { ...S.wk, wk: w, list: out, fullDone: false }; return true;
}
export function weekly() { const S = load(); if (rollWeekly(S)) save(S); return { list: S.wk.list.map((m) => ({ ...m, ...WEEKLY.find((x) => x.id === m.id) })), full: S.wk.full || 0, gift: S.wk.gift || 0 }; }
export const weeklyFull = () => load().wk.full || 0;
// 受け取っていない券の数を返して 0 にする(gear.js の login が券を足す)
export function takeWeeklyGifts() { const S = load(); const n = Math.max(0, Math.round(+S.wk.gift || 0)); if (!n) return 0; S.wk.gift = 0; save(S); return n; }

// ------------------------------------------------------------ ログイン(1 日 1 回)。イベントのログインボーナスもここで配る
// 返り: [{ bp, why, gift? }]。gift は gear.js が受け取る物(券・かけら・メダル)
export function dailyLogin() {
  const S = load(), d = today(), got = [];
  if (S.login !== d) { S.login = d; got.push({ bp: add(S, LOGIN_BP * Ev.bpMul(), 'ログイン'), why: '今日のログイン' }); }
  rollMissions(S);
  // イベントのログインボーナス(イベントの間に入った日を数える。1 日 1 つ)
  for (const E of Ev.active()) {
    if (!E.login || !Array.isArray(E.login)) continue;
    const L = S.evl[E.id] || (S.evl[E.id] = { n: 0, last: '' });
    if (L.last === d || L.n >= E.login.length) continue;
    const r = E.login[L.n]; L.n++; L.last = d;
    const g = { why: `${E.name} ログイン ${L.n} 日目`, gift: r };
    if (r.bp) g.bp = add(S, r.bp, g.why);
    got.push(g);
  }
  save(S);
  return got;
}
export const eventLoginState = (id) => { const S = load(); return S.evl[id] || { n: 0, last: '' }; };

// ------------------------------------------------------------ 試合の BP(career.js の onResult から)。返り { bp, parts, mis: [終わった課題] }
export function earnGame(g) {
  const S = load(), d = today();
  if (S.day !== d) { S.day = d; S.games = 0; }
  S.games++;
  const uz = Number.isFinite(g.uzr) ? g.uzr : 0;
  const parts = { base: 60, fine: 15 * (g.fine || 0), nice: 5 * (g.nice || 0), out: 2 * ((g.po || 0) + (g.a || 0)), uzr: uz > 0 ? Math.min(40, Math.round(40 * uz)) : 0, noerr: g.e === 0 && (g.po + g.a) > 0 ? 20 : 0 };
  let n = Math.min(GAME_MAX, Object.values(parts).reduce((a, b) => a + b, 0));
  const soft = S.games > SOFT_GAMES; if (soft) n = Math.round(n / 2);
  const mul = Ev.bpMul(); n = Math.round(n * mul);
  add(S, n, '試合');
  // 課題
  rollMissions(S); const done = [];
  for (const m of S.mis.list) {
    if (m.done) continue; const M = MISSIONS.find((x) => x.id === m.id); if (!M) continue;
    m.p = Math.min(M.goal, m.p + M.of(g));
    if (m.p >= M.goal) { m.done = true; add(S, MISSION_BP * mul, '課題'); done.push({ name: M.name, bp: Math.round(MISSION_BP * mul) }); }
  }
  // 12/1 毎週の課題(倍率は掛けない。券 1 枚)
  rollWeekly(S);
  for (const m of S.wk.list) {
    if (m.done) continue; const M = WEEKLY.find((x) => x.id === m.id); if (!M) continue;
    m.p = Math.min(M.goal, m.p + M.of(g));
    if (m.p >= M.goal) { m.done = true; S.wk.gift = (S.wk.gift || 0) + WEEKLY_TIX; done.push({ name: M.name, bp: 0, tix: WEEKLY_TIX }); }
  }
  if (!S.wk.fullDone && S.wk.list.length && S.wk.list.every((m) => m.done)) { S.wk.fullDone = true; S.wk.full = (S.wk.full || 0) + 1; }
  save(S);
  return { bp: n, parts, soft, mul, mis: done };
}

try { window.__bpPoints = { load, balance, freeBalance, paidBalance, paidLots, addPaid, spend, missions, weekly, weeklyFull, takeWeeklyGifts, weekKey, dailyLogin, earnGame, COST1, COST10, PAID_DAYS }; } catch (e) { /* */ }
