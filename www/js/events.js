// 11/30 夜 運用イベント(持ち主「イベントとか良い感じに入るようにして運用する」「リリース記念とか」「バランスが崩壊しないように」)。
// 予定表は https://yurustudio.github.io/bokuranoballpark/events.json(中身だけ。プログラムは入れない)。読めない時は下の BUILTIN で動く。
// アプリを出し直さずに、予定表のファイルを置き換えるだけでイベントを入れ替えられる。
// 1 つのイベント: { id, name, from, to(日本時間の 'YYYY-MM-DDTHH:mm'), sub(1 行の説明), bpMul(BP の倍率 1〜2), wkMul(土日だけの倍率),
//   pickup: { ids: [道具の id], share: 0〜0.7 }(SSR か SR の中で、その道具が出る割合),
//   login: [{ bp, tix, ten, stm }](n 日目にもらえる物。tix = 1 回の券、ten = 10 回の券(10 回目は SR 以上)、stm = 球場メダル),
//   medal: { name, perGame, perFine, gameMax, shop: [{ k: 'stm'|'tix'|'item', id?, n, cost, max }] } }
// 釣り合いの止め(予定表に何を書いても、ここで丸める): BP の倍率は 2 まで、ピックアップは 0.7 まで、
//   1 つのイベントで手に入る球場メダルは 100 枚まで(球場 1 つ = 600 枚。¥300 の球場の価値を崩さない)。
// イベントのメダルは お金では買えない。お金で引く・メダルを売る形は作らない(全年齢のまま)。
const URL_EV = 'https://yurustudio.github.io/bokuranoballpark/events.json';
const KEY = 'r4walk.ev.v1', CACHE = 'r4walk.evcache.v1';
export const STM_EVENT_MAX = 100;

export const BUILTIN = [
  {
    id: 'rel1201', name: 'リリース記念', from: '2026-12-01T00:00', to: '2026-12-14T23:59',
    sub: 'ログインで BP と券・記念メダルを集めて交換・土日は BP 1.5 倍',
    bpMul: 1.2, wkMul: 1.5,
    pickup: { ids: ['s_ssr1', 's_ssr2'], share: 0.5 },
    login: [{ bp: 300 }, { tix: 2 }, { bp: 300 }, { stm: 20 }, { bp: 500 }, { tix: 3 }, { ten: 1 }],
    medal: { name: '記念メダル', perGame: 10, perFine: 5, gameMax: 30,
      shop: [{ k: 'stm', n: 10, cost: 50, max: 8 }, { k: 'tix', n: 1, cost: 40, max: 15 }, { k: 'item', id: 's_sr3', n: 1, cost: 300, max: 1 }, { k: 'item', id: 'g_sr3', n: 1, cost: 300, max: 1 }] },
  },
  {
    id: 'win1222', name: '冬のナイター', from: '2026-12-22T00:00', to: '2026-12-31T23:59',
    sub: '雪の道具が出やすい・ログインで券',
    bpMul: 1.2, pickup: { ids: ['g_ssr3', 'a_sr6'], share: 0.5 },
    login: [{ bp: 200 }, { tix: 2 }, { bp: 300 }, { stm: 10 }, { ten: 1 }],
  },
  {
    id: 'ny0101', name: 'お正月', from: '2027-01-01T00:00', to: '2027-01-07T23:59',
    sub: '紅白の道具・毎日 BP',
    bpMul: 1.5, pickup: { ids: ['b_ssr2', 'b_sr6'], share: 0.5 },
    login: [{ ten: 1 }, { bp: 300 }, { tix: 3 }, { bp: 300 }, { stm: 20 }, { bp: 500 }, { tix: 5 }],
  },
];

const jst = (s) => { const t = Date.parse(String(s || '') + ':00+09:00'); return Number.isFinite(t) ? t : NaN; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function sane(E) {
  if (!E || typeof E !== 'object' || !E.id || !E.name) return null;
  const f = jst(E.from), t = jst(E.to); if (!Number.isFinite(f) || !Number.isFinite(t) || t <= f) return null;
  const o = { ...E, f, t, bpMul: clamp(+E.bpMul || 1, 1, 2), wkMul: clamp(+E.wkMul || 0, 0, 2) };
  if (o.pickup) o.pickup = { ids: Array.isArray(o.pickup.ids) ? o.pickup.ids.slice(0, 4) : [], share: clamp(+o.pickup.share || 0, 0, 0.7) };
  // 球場メダルの合計を 100 枚までに丸める(ログイン + 交換所)
  let stm = 0;
  if (Array.isArray(o.login)) o.login = o.login.slice(0, 14).map((r) => { const x = { ...r }; if (x.stm) { x.stm = clamp(+x.stm, 0, STM_EVENT_MAX - stm); stm += x.stm; } return x; });
  if (o.medal && Array.isArray(o.medal.shop)) o.medal = { ...o.medal, shop: o.medal.shop.map((s) => { const x = { ...s }; if (x.k === 'stm') { const room = STM_EVENT_MAX - stm; x.max = clamp(Math.floor(room / Math.max(1, x.n)), 0, x.max || 0); stm += x.max * x.n; } return x; }) };
  return o;
}
let LIST = BUILTIN.map(sane).filter(Boolean);
try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && Array.isArray(c.list)) { const L = c.list.map(sane).filter(Boolean); if (L.length) LIST = L; } } catch (e) { /* 前の写し無し */ }
export async function refresh() {
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const tm = ctl ? setTimeout(() => ctl.abort(), 6000) : 0;
    const r = await fetch(URL_EV + '?t=' + Math.floor(Date.now() / 600000), { cache: 'no-store', signal: ctl ? ctl.signal : undefined }); clearTimeout(tm);
    if (!r.ok) return false;
    const j = await r.json(); const raw = Array.isArray(j) ? j : j && j.events;
    if (!Array.isArray(raw)) return false;
    const L = raw.map(sane).filter(Boolean); if (!L.length) return false;
    LIST = L; try { localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), list: raw })); } catch (e) { /* */ }
    try { window.dispatchEvent(new CustomEvent('bp:events')); } catch (e) { /* */ }
    return true;
  } catch (e) { return false; }
}
const now = () => { try { const m = /[?&]evnow=([0-9T:-]+)/.exec(location.search); if (m) { const t = jst(m[1]); if (Number.isFinite(t)) return t; } } catch (e) { /* */ } return Date.now(); };
export const active = () => { const t = now(); return LIST.filter((E) => E.f <= t && t <= E.t); };
export const upcoming = () => { const t = now(); return LIST.filter((E) => E.f > t).sort((a, b) => a.f - b.f).slice(0, 2); };
const weekend = () => { const d = new Date(now() + 9 * 3600000); const w = d.getUTCDay(); return w === 0 || w === 6; };
// BP の倍率(重なっても一番大きい物だけ。2 倍まで)
export function bpMul() { let m = 1; for (const E of active()) { m = Math.max(m, E.bpMul || 1); if (E.wkMul && weekend()) m = Math.max(m, E.wkMul); } return clamp(m, 1, 2); }
export function pickup() { for (const E of active()) if (E.pickup && E.pickup.ids.length && E.pickup.share > 0) return E.pickup; return null; }
export const daysLeft = (E) => Math.max(0, Math.ceil((E.t - now()) / 86400000));

// ------------------------------------------------------------ イベントのメダル(試合でたまる。交換所で使う)
const ld = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const sv = (S) => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* */ } };
export function medals(id) { const S = ld(); return S[id] || { m: 0, got: {} }; }
export function earnMedals(g) {
  const out = []; const S = ld();
  for (const E of active()) {
    if (!E.medal) continue; const M = E.medal, R = S[E.id] || (S[E.id] = { m: 0, got: {} });
    const n = Math.min(M.gameMax || 30, (M.perGame || 0) + (M.perFine || 0) * (g.fine || 0));
    if (n > 0) { R.m += n; out.push({ id: E.id, name: M.name, n }); }
  }
  sv(S); return out;
}
// 交換。返り: 受け取る物 { k, id, n } か null。gear.js が品を渡す
export function buy(evId, idx) {
  const E = active().find((x) => x.id === evId); if (!E || !E.medal) return null;
  const it = E.medal.shop[idx]; if (!it) return null;
  const S = ld(), R = S[evId] || (S[evId] = { m: 0, got: {} });
  if ((R.got[idx] || 0) >= it.max || R.m < it.cost) return null;
  R.m -= it.cost; R.got[idx] = (R.got[idx] || 0) + 1; sv(S);
  return { k: it.k, id: it.id, n: it.n };
}

try { window.__bpEvents = { active, upcoming, bpMul, pickup, refresh, medals, buy, BUILTIN }; } catch (e) { /* */ }
