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
// 12/1 長く楽しめる釣り合い(持ち主 10:55「長く楽しめるようなバランス」。表は docs/balance_1201.md):
//   items: [[id, 部位, レア度, 名前, 絵の元の id, 色を回す角度, 効果]] 2 週ごとに足す新しい道具。from を過ぎたら、そのイベントが終わっても道具は残る(gear.js の syncWaves)。
//     絵は今の道具の絵の色替え。強さはレア度の帯のまま(上限は上がらない)。中身の確かめは gear.js(id の形・部位・レア度・絵の元)。
//   ピックアップが重なる時は 先に並ぶイベントの物だけが効く(pickup)。画面も 効いている物だけを出す(gear.js の eventsHtml)。
const URL_EV = 'https://yurustudio.github.io/bokuranoballpark/events.json';
const KEY = 'r4walk.ev.v1', CACHE = 'r4walk.evcache.v1';
export const STM_EVENT_MAX = 100;

export const BUILTIN = [
  {
    id: 'rel1201', name: 'リリース記念', from: '2026-12-01T00:00', to: '2026-12-14T23:59',
    sub: 'ログインで BP と券・記念メダルを集めて交換・土日は BP 1.5倍',
    bpMul: 1.2, wkMul: 1.5,
    pickup: { ids: ['s_ssr1', 's_ssr2'], share: 0.5 },
    login: [{ bp: 300 }, { tix: 2 }, { bp: 300 }, { stm: 20 }, { bp: 500 }, { tix: 3 }, { ten: 1 }],
    medal: { name: '記念メダル', perGame: 10, perFine: 5, gameMax: 30,
      shop: [{ k: 'stm', n: 10, cost: 50, max: 8 }, { k: 'tix', n: 1, cost: 40, max: 15 }, { k: 'item', id: 's_sr3', n: 1, cost: 300, max: 1 }, { k: 'item', id: 'g_sr3', n: 1, cost: 300, max: 1 }] },
  },
  {
    id: 'win1222', name: '冬のナイター', from: '2026-12-22T00:00', to: '2026-12-31T23:59',
    sub: '雪の道具が出やすい・ログインで券',
    bpMul: 1.2,   // 12/1 ピックアップは「新しい道具 第 1 弾」へ移した(重なると片方しか効かないため)
    login: [{ bp: 200 }, { tix: 2 }, { bp: 300 }, { stm: 10 }, { ten: 1 }],
  },
  {
    id: 'ny0101', name: 'お正月', from: '2027-01-01T00:00', to: '2027-01-07T23:59',
    sub: '紅白の道具・毎日 BP',
    bpMul: 1.5,   // 12/1 紅白のピックアップは「新しい道具 第 2 弾」へ移した
    login: [{ ten: 1 }, { bp: 300 }, { tix: 3 }, { bp: 300 }, { stm: 20 }, { bp: 500 }, { tix: 5 }],
  },
  ...WAVES_DEF(),
  // 12/1 夜 第7弾「ナイターの主役」(着せ替え 24 種。中身は js/cosmetics.js の W7、ガチャへ入れるのは js/gear.js の syncCos)。
  //   cosw: 札に第7弾の着せ替えの行を出す印。ピックアップは付けない(リリース記念のピックアップと重ねない)。日付は cosmetics.js の W7 と同じにする
  { id: 'cw7', name: '新しい着せ替え第7弾「ナイターの主役」', from: '2026-12-02T00:00', to: '2026-12-14T23:59', sub: '動く枠・光る称号・勝ちの演出の色など24種。イベントが終わってもガチャに残ります', cosw: 7 },
];
// 12/1 2 週ごとの新しい道具(3 か月で 6 回・1 回 6 種 = SSR 1・SR 2・R 2・N 1)。絵は今の道具の色替え。
//   id は部位の頭(g グラブ・s スパイク・b リストバンド・a スリーブ)+ レア度 + 番号(今の 92 種の続き)。一度出した id は変えない
function WAVES_DEF() {
  const W = (id, name, from, to, sub, pk, items) => ({ id, name, from, to, sub, pickup: { ids: pk, share: 0.5 }, items });
  return [
    W('nw1215', '新しい道具第1弾「氷晶」', '2026-12-15T00:00', '2026-12-28T23:59', '冬の道具6種が入りました・氷晶のグラブと雪華のグラブが出やすい', ['g_ssr4', 'g_ssr3'], [
      ['g_ssr4', 'glove', 'SSR', '氷晶のグラブ', 'g_ssr1', 170], ['s_sr7', 'spike', 'SR', '雪原スパイク 白', 's_sr2', 0, 'inv'], ['b_sr7', 'band', 'SR', '霜の剛腕バンド', 'b_sr2', 20],
      ['a_r9', 'sleeve', 'R', '制球スリーブ 雪', 'a_r1', 0, 'inv'], ['g_r9', 'glove', 'R', '硬式グラブ 銀鼠', 'g_r2', 0, 'inv'], ['s_n7', 'spike', 'N', '防寒スパイク 灰', 's_n1', 0]]),
    W('nw1229', '新しい道具第2弾「年越し」', '2026-12-29T00:00', '2027-01-11T23:59', '紅白と金の道具6種・初日の出のバンドと紅白の豪腕バンドが出やすい', ['b_ssr4', 'b_ssr2'], [
      ['b_ssr4', 'band', 'SSR', '初日の出の豪腕バンド', 'b_ssr1', -25], ['g_sr7', 'glove', 'SR', '門松グラブ 若竹', 'g_sr1', 90], ['a_sr7', 'sleeve', 'SR', '紅梅のスリーブ', 'a_sr2', 140],
      ['s_r9', 'spike', 'R', '軽量スパイク 朱', 's_r1', 10], ['b_r9', 'band', 'R', '強肩バンド 金茶', 'b_r1', 30], ['g_n7', 'glove', 'N', '書き初めグラブ 墨', 'g_n2', 0, 'inv']]),
    W('nw0112', '新しい道具第3弾「寒稽古」', '2027-01-12T00:00', '2027-01-25T23:59', '寒稽古の道具6種・寒月のスリーブが出やすい', ['a_ssr4', 's_sr8'], [
      ['a_ssr4', 'sleeve', 'SSR', '寒月のスリーブ', 'a_ssr1', 200], ['s_sr8', 'spike', 'SR', '一歩目スパイク 群青', 's_sr2', 200], ['b_sr8', 'band', 'SR', '剛腕バンド 藍', 'b_sr2', 210],
      ['g_r10', 'glove', 'R', '硬式グラブ 藍染', 'g_r2', 10], ['a_r10', 'sleeve', 'R', '制球スリーブ 墨', 'a_r2', 0, 'inv'], ['b_n7', 'band', 'N', '綿のリストバンド 紺', 'b_n2', 0]]),
    W('nw0126', '新しい道具第4弾「梅一輪」', '2027-01-26T00:00', '2027-02-08T23:59', '梅の色の道具6種・梅花のスパイクが出やすい', ['s_ssr4', 'g_sr8'], [
      ['s_ssr4', 'spike', 'SSR', '梅花のスパイク', 's_ssr1', 300], ['g_sr8', 'glove', 'SR', '職人のグラブ 梅紅', 'g_sr1', -40], ['a_sr8', 'sleeve', 'SR', '精密スリーブ 白梅', 'a_sr1', 0, 'inv'],
      ['b_r10', 'band', 'R', '強肩バンド 鶯', 'b_r1', 90], ['s_r10', 'spike', 'R', '軽量スパイク 梅', 's_r1', 320], ['a_n7', 'sleeve', 'N', '練習用スリーブ 鶯', 'a_n1', 0]]),
    W('nw0209', '新しい道具第5弾「ショコラ」', '2027-02-09T00:00', '2027-02-22T23:59', 'チョコレート色の道具6種・ショコラのグラブが出やすい', ['g_ssr5', 'b_sr9'], [
      ['g_ssr5', 'glove', 'SSR', 'ショコラのグラブ', 'g_ssr1', -20], ['b_sr9', 'band', 'SR', '剛腕バンド 苺', 'b_sr1', -30], ['s_sr9', 'spike', 'SR', '俊足スパイク カカオ', 's_sr1', -15],
      ['a_r11', 'sleeve', 'R', '制球スリーブ 苺', 'a_r1', -140], ['g_r11', 'glove', 'R', '硬式グラブ カカオ', 'g_r1', -10], ['s_n8', 'spike', 'N', '白のスパイク 茶線', 's_n2', 0]]),
    W('nw0223', '新しい道具第6弾「春のキャンプ」', '2027-02-23T00:00', '2027-03-08T23:59', '若草と青空の道具6種・若草の豪腕バンドが出やすい', ['b_ssr5', 'a_sr9'], [
      ['b_ssr5', 'band', 'SSR', '若草の豪腕バンド', 'b_ssr1', 70], ['a_sr9', 'sleeve', 'SR', '青空のスリーブ', 'a_sr2', 170], ['g_sr9', 'glove', 'SR', '名手モデル 若草', 'g_sr1', 110],
      ['s_r11', 'spike', 'R', '軽量スパイク 若草', 's_r2', 100], ['b_r11', 'band', 'R', '強肩バンド 空色', 'b_r2', -20], ['g_n8', 'glove', 'N', '少年グラブ 若草', 'g_n1', 80]]),
  ];
}

const jst = (s) => { const t = Date.parse(String(s || '') + ':00+09:00'); return Number.isFinite(t) ? t : NaN; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function sane(E) {
  if (!E || typeof E !== 'object' || !E.id || !E.name) return null;
  const f = jst(E.from), t = jst(E.to); if (!Number.isFinite(f) || !Number.isFinite(t) || t <= f) return null;
  const o = { ...E, f, t, bpMul: clamp(+E.bpMul || 1, 1, 2), wkMul: clamp(+E.wkMul || 0, 0, 2) };
  if (o.pickup) o.pickup = { ids: Array.isArray(o.pickup.ids) ? o.pickup.ids.slice(0, 4) : [], share: clamp(+o.pickup.share || 0, 0, 0.7) };
  o.items = Array.isArray(E.items) ? E.items.slice(0, 12).filter((r) => Array.isArray(r) && r.length >= 5) : [];   // 12/1 新しい道具(中身の確かめは gear.js)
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
export const nowT = () => now();   // 12/1 道具の回の日付(?evnow= で試験)
const now = () => { try { const m = /[?&]evnow=([0-9T:-]+)/.exec(location.search); if (m) { const t = jst(m[1]); if (Number.isFinite(t)) return t; } } catch (e) { /* */ } return Date.now(); };
export const active = () => { const t = now(); return LIST.filter((E) => E.f <= t && t <= E.t); };
export const upcoming = () => { const t = now(); return LIST.filter((E) => E.f > t).sort((a, b) => a.f - b.f).slice(0, 2); };
const weekend = () => { const d = new Date(now() + 9 * 3600000); const w = d.getUTCDay(); return w === 0 || w === 6; };
// BP の倍率(重なっても一番大きい物だけ。2 倍まで)
export function bpMul() { let m = 1; for (const E of active()) { m = Math.max(m, E.bpMul || 1); if (E.wkMul && weekend()) m = Math.max(m, E.wkMul); } return clamp(m, 1, 2); }
export function pickup() { for (const E of active()) if (E.pickup && E.pickup.ids.length && E.pickup.share > 0) return E.pickup; return null; }
// 12/1 新しい道具: 予定表の全部のイベント(終わった物も)の items と、その始まり。gear.js の syncWaves が日付を見て足す
//   置いてある予定表(yurustudio.github.io)がまだ古い時も 道具の回が日付どおりに来るよう、アプリの中の BUILTIN の items も足す(同じ id のイベントは予定表の方)
const BUILT = BUILTIN.map(sane).filter(Boolean);
export const waveItems = () => { const L = LIST.slice(); for (const E of BUILT) if (!L.some((x) => x.id === E.id)) L.push(E); return L.filter((E) => E.items && E.items.length).map((E) => ({ ev: E.id, f: E.f, items: E.items })); };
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

try { window.__bpEvents = { active, upcoming, bpMul, pickup, refresh, medals, buy, BUILTIN, waveItems, nowT }; } catch (e) { /* */ }
