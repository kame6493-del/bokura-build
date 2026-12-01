// 11/30 夜 ボールパークポイント(BP)。持ち主「ゲーム内ポイント要素」「ガチャをドパドパ」「バランスが崩壊しないように」。
// 遊んでたまるだけ。お金では買えない(お金で直接・間接にガチャを引かせない = 全年齢のまま。11/29 持ち主)。
//   試合(守備のキャリア): 60 + ファイン 15 + 好プレー 5 + 刺殺・補殺 2 + UZR プラス 40×UZR(上限 40) + 無失策 20、1 試合 200 まで。
//     その日 20 試合を超えた分は半分(ため込みすぎの止め)。イベントの倍率(events.js)を掛ける。
//   ログイン 50 / 日。毎日の課題 3 つ 各 100。
//   目安: 1 日 30 分(6 試合)で 約 1,000 BP = ガチャ 10 回くらい。
// 使い道はガチャ(gear.js: 1 回 100・10 回 900)。表は docs/bp_gacha_events_1130.md。
// 保存は localStorage の r4walk.bp.v1(端末の中だけ)。
import * as Ev from './events.js?v=1130a';

const KEY = 'r4walk.bp.v1';
export const COST1 = 100, COST10 = 900;
export const LOGIN_BP = 50, MISSION_BP = 100, GAME_MAX = 200, SOFT_GAMES = 20;

const dayKey = (t) => { const d = t ? new Date(t) : new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const today = () => dayKey();
const fresh = () => ({ v: 1, bp: 0, total: 0, day: '', games: 0, login: '', mis: { day: '', list: [] }, evl: {}, log: [] });
export function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') return { ...fresh(), ...j, mis: j.mis || { day: '', list: [] }, evl: j.evl || {}, log: Array.isArray(j.log) ? j.log : [] }; } catch (e) { /* 新しく */ }
  return fresh();
}
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 残せなくても遊べる */ } try { window.dispatchEvent(new CustomEvent('bp:points')); } catch (e) { /* */ } }
const addLog = (S, n, why) => { S.log.unshift({ n, why, t: Date.now() }); S.log = S.log.slice(0, 40); };
function add(S, n, why) { n = Math.max(0, Math.round(n)); if (!n) return 0; S.bp += n; S.total += n; addLog(S, n, why); return n; }
export const balance = () => load().bp;
export function spend(n) { const S = load(); if (S.bp < n) return false; S.bp -= n; addLog(S, -n, 'ガチャ'); save(S); return true; }

// ------------------------------------------------------------ 毎日の課題(日ごとに 3 つ。日付から決める = 誰でも同じ日は同じ課題)
export const MISSIONS = [
  { id: 'g3', name: '試合に 3 回出る', goal: 3, of: (g) => 1 },
  { id: 'fine', name: 'ファインプレーを 1 つ', goal: 1, of: (g) => g.fine || 0 },
  { id: 'noerr', name: '失策なしで 1 試合を終える', goal: 1, of: (g) => (g.e === 0 && (g.po + g.a) > 0 ? 1 : 0) },
  { id: 'uzr', name: 'UZR をプラスで 1 試合を終える', goal: 1, of: (g) => (g.uzr > 0 ? 1 : 0) },
  { id: 'po6', name: 'アウトを 6 つ取る(刺殺)', goal: 6, of: (g) => g.po || 0 },
  { id: 'a2', name: '補殺を 2 つ', goal: 2, of: (g) => g.a || 0 },
  { id: 'dive', name: '飛び込んで捕る', goal: 1, of: (g) => g.dive || 0 },
  { id: 'g5', name: '試合に 5 回出る', goal: 5, of: (g) => 1 },
];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function rollMissions(S) {
  const d = today(); if (S.mis.day === d && S.mis.list.length) return false;
  const pool = MISSIONS.slice(), out = []; let h = hash('bp' + d);
  while (out.length < 3 && pool.length) { const i = h % pool.length; out.push({ id: pool[i].id, p: 0, done: false }); pool.splice(i, 1); h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; }
  S.mis = { day: d, list: out }; return true;
}
export function missions() { const S = load(); if (rollMissions(S)) save(S); return S.mis.list.map((m) => ({ ...m, ...MISSIONS.find((x) => x.id === m.id) })); }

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
  save(S);
  return { bp: n, parts, soft, mul, mis: done };
}

try { window.__bpPoints = { load, balance, spend, missions, dailyLogin, earnGame, COST1, COST10 }; } catch (e) { /* */ }
