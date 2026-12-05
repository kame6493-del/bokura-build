// 11/26 守備のキャリアのランキング(持ち主「プロ全試合消化時の通算 UZR でランキング」)。docs/ranking_plan_1126.md
// Firebase(らくがき運動会と同じプロジェクト oekakirace)の Firestore を、SDK を読まずに REST で使う(ブラウザ・iOS・Android で同じ)。
//   置き場所: bokura/{板}/entries/{匿名ログインの uid}。1 端末 1 件、良くなった時だけ書きかえる。
//   板: pro5(プロ 5 試合を終えた時の通算 UZR・位置の補正あり)/ season_hs・season_corp・season_pro(1 シーズンの最高)/ pos_<位置>(守備位置ごと)
//   送る物: 選手カードの名前(8 字まで・汚い言葉は弾く)・背番号・守備位置・値・試合数・日付。個人を特定する物は送らない(uid は匿名ログインの乱数)。
// 読みの節約: 上位 20 件を板ごとに 30 分覚える。1 回の遊び(ページを開いている間)でサーバーへ読みに行くのは 8 回まで。
//   混み合い(429)の時は 5 分サーバーへ行かず古い覚えを出す。ルールが無い・権限が無い(403)時は 6 時間行かず、自分の記録だけ出す。
// ページを開いただけではネットに出ない(ランキングを開いた時・キャリアを終えた時だけ)。
// 11/27 持ち主「ランキングは最速でプロでスコアを競うみたいな感じで」: pro5 と pos_<位置> の値(val)は「早さ+守備」の点(rankPts)。
//   早さ = 100 − 5 ×(プロに上がるまでの試合数 − 11)(11 は高校 5 + 社会人 6 の最短。31 試合以上で 0)
//   守備 = 50 + 20 × プロ 5 試合の UZR(位置の補正あり)(0 より下は 0)
//   送る物に toPro(プロまでの試合数)・uzr(位置の補正ありの UZR)を足した(v: 2)。1 シーズンの板(season_*)は今まで通り UZR(v: 1)
//   前の形(UZR だけ)の自分の記録・送り待ちは、読み込んだ時に消す(ルールは公開前なので、サーバーには前の形の記録は無い)
// 11/30 夜 持ち主「ランキングは UZR だけ」「高校生、社会人、プロでわけて」「ポジション別 UZR は残して」「総得点とかはわかりにくいのでなくていい」:
//   見せるのは 1 シーズンの板 season_hs・season_corp・season_pro(値 val = その段の UZR(位置の補正あり))と、守備位置の板 pos_<位置>(プロ 5 試合の UZR = uzr の欄で並べる)。
//   pro5(点)は見せず、送りもしない。pos_* の val は今のルールが点を求めるので点のまま送る(並べるのは uzr)。
//   「選手名を押すと 能力・カード・道具・自己紹介」: 送る物に 小さな欄を足した(PROF。全部で 200 字ほど)。
//     ab「肩:守備」・st「高校,社会人,プロ」の「位置:UZR」・eq 付けている道具 4 つ「id:Lv」・cos「ユニフォーム|枠|称号」・bio 自己紹介(40 字まで)
//   今の本番のルールは この欄を通さない(断られる)。断られたら欄を外して今の形で送り直し、6 時間は欄なしで送る(表は今まで通り出る)。足すルールの案は docs/firestore_rules_bokura_1130rank.rules
const API_KEY = 'AIzaSyC4yXnCeOvQZarFHz-0KKk5_szykky3yJk';   // 公開してよい識別子(らくがき運動会の online.js と同じ)
const PROJECT = 'oekakirace';
const AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + API_KEY;
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token?key=' + API_KEY;
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const ROOT = 'bokura';
export const LIMIT = 20;
const CACHE_MS = 30 * 60 * 1000, SESSION_READS = 8, BUSY_MS = 5 * 60 * 1000, CLOSED_MS = 6 * 3600 * 1000, TIMEOUT_MS = 9000;
const POSS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
export const BOARDS = ['pro5', 'season_hs', 'season_corp', 'season_pro', ...POSS.map((p) => 'pos_' + p)];
// 板ごとの試合数の範囲(ありえない物は送らない。ルールでも同じ範囲を確かめる)
const GAMES = { pro5: [5, 5], season_hs: [5, 60], season_corp: [6, 60], season_pro: [5, 5] };
const gamesRange = (b) => GAMES[b] || [5, 5];
export const MAX_PER_GAME = 3;   // 1 試合あたり ±3 を超える平均は送らない
export const TO_PRO_MIN = 11, TO_PRO_MAX = 120;   // プロまでの試合数(career.js の STAGES の min の和 = 11。高校・社会人は 60 試合まで)
const ptsBoard = (b) => b === 'pro5' || b.startsWith('pos_');
export const STAGE_BOARDS = ['season_hs', 'season_corp', 'season_pro'];
export const posBoard = (b) => String(b || '').startsWith('pos_');
// 11/30 夜 並べる値: 1 シーズンの板は val(UZR)、守備位置の板は uzr(プロ 5 試合の UZR)。無い・壊れた物は NaN(表に出さない)
export function sortVal(board, r) {
  if (!r) return NaN;
  if (posBoard(board)) return r.uzr == null || r.uzr === '' ? NaN : +r.uzr;
  return r.val == null || r.val === '' ? NaN : +r.val;
}
export function rankPts(toPro, uzr) {
  const speed = Math.max(0, 100 - 5 * Math.max(0, Math.round(toPro) - TO_PRO_MIN));
  const def = Math.max(0, Math.round(50 + 20 * uzr));
  return { speed, def, total: speed + def };
}
// 12/5 21時 持ち主「ランキングはシーズンで区切る」: 1.2.13 で UZR の数え方を本物に合わせたので、ここから新しいシーズン(サーバーの決まりは変えない)。
//   板の場所はそのまま。SEASON.start より前の日付(day)の記録は表に出さない。自分の前のシーズンの記録は、初めて開いた時にサーバーから消して(自分の記録は消してよい決まり)端末の最高も 0 から。
//   前のシーズンの記録は端末の prev に残す(画面には出さない)。start は 1.2.13 を出す日に合わせる
export const SEASON = { id: 's1213', start: '2026-12-06', name: '12月から' };
const inSeason = (e) => !!(e && typeof e.day === 'string' && e.day >= SEASON.start);
const K = { auth: 'r4walk.rank.auth', cache: 'r4walk.rank.cache', mine: 'r4walk.rank.mine', pend: 'r4walk.rank.pend', busy: 'r4walk.rank.busy', closed: 'r4walk.rank.closed', dev: 'r4walk.rank.dev', lite: 'r4walk.rank.lite', season: 'r4walk.rank.season', prev: 'r4walk.rank.prev' };
const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
export const stats = { reads: 0, docs: 0, writes: 0, session: 0 };

// 端末の ID(乱数。サーバーには送らない。自分の記録の印)
export function deviceId() {
  let d = LS.get(K.dev);
  if (!d) { const a = new Uint8Array(12); (self.crypto || window.crypto).getRandomValues(a); d = [...a].map((x) => x.toString(16).padStart(2, '0')).join(''); LS.set(K.dev, d); }
  return d;
}

// 名前: 8 字まで。記号を落とし、汚い言葉なら出さない
const BAD = /(死ね|しね|氏ね|殺す|ころす|ちんこ|ちんぽ|まんこ|セックス|せっくす|うんこ|きちがい|キチガイ|ガイジ|がいじ|fuck|shit|nigger|sex|porn|bitch)/i;
export function cleanName(n) {
  let s = String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} ー・-]/gu, '').replace(/\s+/g, ' ').trim();
  s = [...s].slice(0, 8).join('');
  if (!s || BAD.test(s.replace(/\s/g, ''))) return '名無しの選手';
  return s;
}
// ------------------------------------------------------------ 11/30 夜 自己紹介(40 字まで。人に見せる文)
// 言葉の見張りは js/chat.js(球場のチャット)の checkOut・cleanIn を使う(window.__chat。チャットを入れない ?nochat=1 などで無い時だけ、下の短い見張り)。
// URL・メール・@ はどちらでも書けない。<> は消す。画面に出す時は必ず HTML のエスケープ(career_ui.js の esc)
export const BIO_MAX = 40;
export const BIO_DEFAULT = 'よろしくお願いします!';
const ctl = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '');
const nrm = (s) => String(s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const sq = (s) => s.replace(/[\s　._\-ー―‐・,、。!?!?~〜*＊'"`^|/\\()（）[\]「」『』【】<>:;=+]/g, '');
const URL_RE = /(https?|www|:\/\/|\.(com|net|org|jp|io|me|ly|tv|gg|app|xyz|info|co|link|page|site)\b|[@＠]|どっと|ドット)/i;
const urlish = (s) => { const n = nrm(s); return URL_RE.test(n) || URL_RE.test(sq(n)) || /(https?|www)/.test(sq(n)); };
const chatF = () => { try { const c = window.__chat; return c && typeof c.checkOut === 'function' && typeof c.cleanIn === 'function' ? c : null; } catch (e) { return null; } };
const badLocal = (s) => { const n = nrm(s); return BAD.test(n) || BAD.test(sq(n)); };
const bioTidy = (s) => [...ctl(s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, BIO_MAX).join('');
// 書く時: { ok, text } か { ok: false, why: 'long'|'url'|'personal'|'bad' }。空は ok(消す = 決まった文を出す)
export function bioCheck(s) {
  const raw = ctl(s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!raw) return { ok: true, text: '' };
  if ([...raw].length > BIO_MAX) return { ok: false, why: 'long' };
  if (urlish(raw)) return { ok: false, why: 'url' };
  const c = chatF();
  if (c) { const r = c.checkOut(raw); if (!r.ok) return { ok: false, why: r.why === 'personal' ? 'personal' : r.why === 'bad' ? 'bad' : 'bad' }; }
  else if (badLocal(raw)) return { ok: false, why: 'bad' };
  return { ok: true, text: raw };
}
// 出す時(ほかの人の文も): 出せない物は null(呼ぶ側が決まった文を出す)。悪い言葉は伏せ字
export function bioShow(s) {
  const t = bioTidy(s);
  if (!t || urlish(t)) return null;
  const c = chatF();
  if (c) { const r = c.cleanIn(t); return r && r.trim() ? r : null; }
  return badLocal(t) ? '＊＊＊' : t;
}
// ------------------------------------------------------------ 11/30 夜 選手の詳しい画面に出す小さな欄(送る物)
const POS_RE = '(P|C|1B|2B|3B|SS|LF|CF|RF)';
const PROF_RE = {
  ab: /^[0-9]{2}:[0-9]{2}$/,
  st: new RegExp(`^(${POS_RE}:-?[0-9]{1,3}\\.[0-9]{2})?,(${POS_RE}:-?[0-9]{1,3}\\.[0-9]{2})?,(${POS_RE}:-?[0-9]{1,3}\\.[0-9]{2})?$`),
  eq: /^([a-z0-9_]{1,12}:[1-5])?,([a-z0-9_]{1,12}:[1-5])?,([a-z0-9_]{1,12}:[1-5])?,([a-z0-9_]{1,12}:[1-5])?$/,
  cos: /^uni_[a-z0-9]{1,12}\|frame_[a-z0-9]{1,12}\|title_[a-z0-9]{1,12}$/,
};
export const PROF_KEYS = ['ab', 'st', 'eq', 'cos', 'bio'];
// 形の合う欄だけを残す(送る前・読んだ後の両方)
export function profOk(e) {
  const o = {};
  if (!e) return o;
  for (const k of ['ab', 'st', 'eq', 'cos']) if (typeof e[k] === 'string' && PROF_RE[k].test(e[k])) o[k] = e[k];
  if (typeof e.bio === 'string') { const b = bioCheck(e.bio); if (b.ok && b.text) o.bio = b.text; }
  return o;
}
// 欄をほどく(画面用): { ab: {arm, field}|null, st: [{pos, uzr}|null ×3], eq: [{id, lv}|null ×4], cos: {uni, frame, title}|null, bio }
export function profParse(r) {
  const out = { ab: null, st: null, eq: null, cos: null, bio: null };
  if (!r) return out;
  if (typeof r.ab === 'string' && PROF_RE.ab.test(r.ab)) { const [a, f] = r.ab.split(':').map(Number); out.ab = { arm: a, field: f }; }
  if (typeof r.st === 'string' && PROF_RE.st.test(r.st)) out.st = r.st.split(',').map((x) => { if (!x) return null; const i = x.lastIndexOf(':'); return { pos: x.slice(0, i), uzr: +x.slice(i + 1) }; });
  if (typeof r.eq === 'string' && PROF_RE.eq.test(r.eq)) out.eq = r.eq.split(',').map((x) => { if (!x) return null; const [id, lv] = x.split(':'); return { id, lv: +lv }; });
  if (typeof r.cos === 'string' && PROF_RE.cos.test(r.cos)) { const [uni, frame, title] = r.cos.split('|'); out.cos = { uni, frame, title }; }
  if (typeof r.bio === 'string') out.bio = bioShow(r.bio);
  return out;
}
const day = (t) => { const d = new Date(t || Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// 送る前の確かめ(ありえない値は送らない)
export function plausible(board, e) {
  if (!BOARDS.includes(board) || !e) return false;
  const [g0, g1] = gamesRange(board.startsWith('pos_') ? 'pro5' : board);
  if (!Number.isInteger(e.games) || e.games < g0 || e.games > g1) return false;
  if (!Number.isFinite(e.val) || (!ptsBoard(board) && Math.abs(e.val) > MAX_PER_GAME * e.games)) return false;   // 点の板は下で式と比べる
  if (!POSS.includes(e.pos)) return false;
  if (board.startsWith('pos_') && board !== 'pos_' + e.pos) return false;
  if (!Number.isInteger(e.num) || e.num < 0 || e.num > 99) return false;
  if (ptsBoard(board)) {
    if (!Number.isInteger(e.toPro) || e.toPro < TO_PRO_MIN || e.toPro > TO_PRO_MAX) return false;
    if (!Number.isFinite(e.uzr) || Math.abs(e.uzr) > MAX_PER_GAME * e.games) return false;
    if (Math.abs(e.val - rankPts(e.toPro, e.uzr).total) > 1) return false;
  }
  return true;
}

const isBusy = () => (LS.get(K.busy) || 0) > Date.now();
const isClosed = () => (LS.get(K.closed) || 0) > Date.now();
function err(code, msg) { const e = new Error(msg || code); e.code = code; return e; }
async function http(url, opt, write) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw err('offline');
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = setTimeout(() => ac && ac.abort(), TIMEOUT_MS);
  let r;
  try { r = await fetch(url, { ...opt, signal: ac && ac.signal }); } catch (e) { throw err('offline', String(e && e.message)); } finally { clearTimeout(tm); }
  if (r.status === 429) { LS.set(K.busy, Date.now() + BUSY_MS); throw err('busy'); }
  if (r.status === 403 || r.status === 401) { const t = await r.text().catch(() => ''); if (/PERMISSION_DENIED|permission/i.test(t) || r.status === 403) { if (!write) LS.set(K.closed, Date.now() + CLOSED_MS); throw err(write ? 'denied' : 'closed', t.slice(0, 120)); } throw err('auth'); }
  if (r.status === 400 && /FAILED_PRECONDITION|RESOURCE_EXHAUSTED/.test(await r.clone().text().catch(() => ''))) { LS.set(K.busy, Date.now() + BUSY_MS); throw err('busy'); }
  if (!r.ok) throw err('http' + r.status);
  return r.json();
}

// 匿名ログイン(Firestore の読み取りは数えない)。1 時間で切れるので、切れる前に作り直す
// 同時に何本も送る時も、ログインは 1 回にまとめる
let tokP = null;
function token() { if (!tokP) tokP = token0().finally(() => { tokP = null; }); return tokP; }
async function token0() {
  let a = LS.get(K.auth);
  if (a && a.idToken && a.exp > Date.now() + 60000) return a;
  if (a && a.refreshToken) {
    try {
      const j = await http(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refreshToken) });
      a = { uid: j.user_id || a.uid, idToken: j.id_token, refreshToken: j.refresh_token || a.refreshToken, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
      LS.set(K.auth, a); return a;
    } catch (e) { if (e.code === 'offline' || e.code === 'busy') throw e; }
  }
  const j = await http(AUTH_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
  a = { uid: j.localId, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 };
  LS.set(K.auth, a);
  return a;
}
export const myUid = () => (LS.get(K.auth) || {}).uid || null;

const fv = (f) => (!f ? null : 'stringValue' in f ? f.stringValue : 'integerValue' in f ? +f.integerValue : 'doubleValue' in f ? +f.doubleValue : 'timestampValue' in f ? f.timestampValue : null);
function rowOf(doc) {
  const F = doc.fields || {}, uid = String(doc.name || '').split('/').pop();
  const r = { uid, name: cleanName(fv(F.name)), num: fv(F.num), pos: fv(F.pos), val: +fv(F.val), games: fv(F.games), day: fv(F.day), toPro: fv(F.toPro), uzr: F.uzr ? +fv(F.uzr) : null, gear: gearOk(fv(F.gear)) };
  // 11/30 夜 選手の詳しい画面の欄(無い = 前の形の記録。画面は名前・値・道具だけで出す)
  for (const k of PROF_KEYS) { const v = fv(F[k]); if (typeof v === 'string' && v.length <= 80) r[k] = v; }
  return r;
}

// 11/28 夜 道具ガチャ: 付けていた一番いい道具(「id:Lv」の 1 語。js/gear.js の bestTag)。形の合わない物は出さない・送らない
export const gearOk = (g) => (typeof g === 'string' && /^[a-z0-9_]{1,12}:[1-5]$/.test(g) ? g : null);
// 自分の記録(この端末で終えたキャリアの最高。ネットが無くても出せる)
export function mine() { return LS.get(K.mine) || {}; }
// 11/30 夜 良くなったか: 守備位置の板は uzr(プロ 5 試合の UZR)、ほかは val で比べる
function better(board, e) { const m = mine()[board], a = sortVal(board, e), b = sortVal(board, m); return !m || !Number.isFinite(b) || a > b + 1e-9; }
function keepMine(board, e) { const m = mine(); if (better(board, e)) { m[board] = { ...e, own: true }; LS.set(K.mine, m); } }
// 端末の中だけに残す(送らない。殿堂のカードから作り直す時)
export function keepLocal(board, e0) {
  const e = { name: cleanName(e0.name), num: Math.round(+e0.num) || 0, pos: e0.pos, val: e0.val, games: e0.games, day: e0.day || day(e0.t), toPro: e0.toPro, uzr: e0.uzr, ...(gearOk(e0.gear) ? { gear: e0.gear } : {}), ...profOk(e0) };
  if (plausible(board, e)) keepMine(board, e);
}
// 11/27 前の形(pro5・pos_* の値が UZR だけ)の自分の記録・送り待ち・覚えた表を消す
(function migrate() {
  const old = (x) => x && typeof x === 'object' && !Number.isInteger(x.toPro);
  for (const key of [K.mine, K.pend]) { const m = LS.get(key); if (!m) continue; let ch = false; for (const b of Object.keys(m)) if (ptsBoard(b) && old(m[b])) { delete m[b]; ch = true; } if (ch) LS.set(key, m); }
  const C = LS.get(K.cache); if (C) { let ch = false; for (const b of Object.keys(C)) if (ptsBoard(b) && (C[b].rows || []).some(old)) { delete C[b]; ch = true; } if (ch) LS.set(K.cache, C); }
})();

// 上位 20 件を読む。{rows, from: 'net'|'cache'|'stale'|'mine', why}
export async function top(board, opt = {}) {
  const C = LS.get(K.cache) || {};
  // 11/30 夜 守備位置の板は uzr の順で読み直す(前に点の順で覚えた表は使わない)
  const c = C[board] && (!posBoard(board) || C[board].o === 'uzr') ? C[board] : null;
  const own = () => { const m = mine()[board]; return m ? [m] : []; };
  if (c && Date.now() - c.t < CACHE_MS && !opt.force) return { rows: merge(c.rows, board), from: 'cache', at: c.t };
  const fallback = (why) => (c ? { rows: merge(c.rows, board), from: 'stale', why, at: c.t } : { rows: own(), from: 'mine', why });
  if (isClosed()) return fallback('closed');
  if (isBusy()) return fallback('busy');
  if (stats.session >= SESSION_READS) return fallback('limit');
  try {
    const a = await token();
    await seasonStart(a);
    // 12/5 21時 シーズン: 前のシーズンの記録を飛ばして、今のシーズンの上位 20 件になるまで 20 件ずつ読む(3 回まで。決まりは 1 回 20 件まで)
    const fp = posBoard(board) ? 'uzr' : 'val', rows = [];
    let after = null;
    for (let pg = 0; pg < 3 && rows.length < LIMIT && (pg === 0 || stats.session < SESSION_READS); pg++) {
      stats.session++;
      const q = { from: [{ collectionId: 'entries' }], orderBy: [{ field: { fieldPath: fp }, direction: 'DESCENDING' }, { field: { fieldPath: '__name__' }, direction: 'DESCENDING' }], limit: LIMIT };
      if (after) q.startAt = { values: [{ doubleValue: after.v }, { referenceValue: after.name }], before: false };
      const j = await http(`${DOCS}/${ROOT}/${board}:runQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.idToken }, body: JSON.stringify({ structuredQuery: q }) });
      const docs = (Array.isArray(j) ? j : []).filter((x) => x && x.document).map((x) => x.document);
      stats.reads += Math.max(1, docs.length); stats.docs += docs.length;
      for (const d of docs) { const r = rowOf(d); if (Number.isFinite(r.val) && Number.isFinite(sortVal(board, r)) && inSeason(r)) rows.push(r); }
      if (docs.length < LIMIT) break;
      const last = docs[docs.length - 1], lv = fv((last.fields || {})[fp]); if (!Number.isFinite(+lv)) break;
      after = { v: +lv, name: last.name };
    }
    rows.splice(LIMIT);
    C[board] = { t: Date.now(), rows, ...(posBoard(board) ? { o: 'uzr' } : {}) }; LS.set(K.cache, C);
    return { rows: merge(rows, board), from: 'net', at: C[board].t };
  } catch (e) { return fallback(e.code || 'error'); }
}
// 自分の記録を、表に無ければ足して並べ直す(自分の行に印)
function merge(rows, board) {
  const u = myUid(), m0 = mine()[board], m = inSeason(m0) ? m0 : null;
  const R = rows.filter((r) => r && Number.isFinite(sortVal(board, r)) && inSeason(r)).map((r) => ({ ...r, own: !!(u && r.uid === u) }));
  if (m && Number.isFinite(sortVal(board, m)) && !R.some((r) => r.own)) R.push({ ...m, own: true, local: true });
  return R.sort((a, b) => sortVal(board, b) - sortVal(board, a)).slice(0, LIMIT + 1);
}

// 送る。良くなった時だけ。送れない時は端末に残して、次にランキングを開いた時に送る
export async function submit(board, e0) {
  const pts = ptsBoard(board);
  const e = { name: cleanName(e0.name), num: Math.round(+e0.num) || 0, pos: e0.pos, val: Math.round(e0.val * 100) / 100, games: e0.games, day: e0.day || day(e0.t),
    ...(pts ? { toPro: e0.toPro, uzr: Math.round(+e0.uzr * 100) / 100 } : {}), ...(gearOk(e0.gear) ? { gear: e0.gear } : {}), ...profOk(e0) };
  if (!plausible(board, e)) return { ok: false, why: 'implausible' };
  const isBetter = better(board, e);
  keepMine(board, e);
  if (!isBetter && !e0.retry) return { ok: true, why: 'notbetter' };
  const P = LS.get(K.pend) || {};
  if (isClosed() || isBusy()) { P[board] = { ...e, tries: (P[board] && P[board].tries) || 0 }; LS.set(K.pend, P); return { ok: false, why: isClosed() ? 'closed' : 'busy', pending: true }; }
  try {
    const a = await token();
    await seasonStart(a);
    const name = `projects/${PROJECT}/databases/(default)/documents/${ROOT}/${board}/entries/${a.uid}`;
    const fields = { name: { stringValue: e.name }, num: { integerValue: String(e.num) }, pos: { stringValue: e.pos }, val: { doubleValue: e.val }, games: { integerValue: String(e.games) }, day: { stringValue: e.day }, v: { integerValue: pts ? '2' : '1' } };
    if (pts) { fields.toPro = { integerValue: String(e.toPro) }; fields.uzr = { doubleValue: e.uzr }; }
    const send = (f) => http(`${DOCS}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.idToken },
      body: JSON.stringify({ writes: [{ update: { name, fields: f }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }] }) }, true);
    // 11/28 夜 道具(gear)を足して送る。サーバーのルールがまだ gear を通さない時(断られた時)は、gear を外してもう一度だけ送る(記録は今まで通り載る)
    // 11/30 夜 選手の詳しい画面の欄(PROF_KEYS)も同じ: 断られたら欄を外して送り直し、6 時間は欄なしで送る(今のルールのまま表に載る)
    const prof = {}; for (const k of PROF_KEYS) if (e[k]) prof[k] = { stringValue: e[k] };
    const tries = [];
    if (Object.keys(prof).length && !((LS.get(K.lite) || 0) > Date.now())) tries.push({ ...fields, ...(e.gear ? { gear: { stringValue: e.gear } } : {}), ...prof });
    if (e.gear) tries.push({ ...fields, gear: { stringValue: e.gear } });
    tries.push(fields);
    for (let i = 0; i < tries.length; i++) {
      try { await send(tries[i]); if (i > 0 && Object.keys(prof).length && !tries[i].ab) LS.set(K.lite, Date.now() + CLOSED_MS); break; }
      catch (er) { if (er.code !== 'denied' || i === tries.length - 1) throw er; }
    }
    stats.writes++;
    delete P[board]; LS.set(K.pend, P);
    // 覚えている表にも自分を入れておく(すぐ読み直さない)
    const C = LS.get(K.cache) || {};
    if (C[board]) { C[board].rows = C[board].rows.filter((r) => r.uid !== a.uid).concat([{ uid: a.uid, ...e }]).sort((x, y) => sortVal(board, y) - sortVal(board, x)).slice(0, LIMIT); LS.set(K.cache, C); }
    return { ok: true };
  } catch (err2) {
    // 送れなかった物は残して、次の遊びで送り直す(断られた物は 3 回まで)
    const tries = ((P[board] && P[board].tries) || 0) + (err2.code === 'denied' ? 1 : 0);
    if (tries < 3) P[board] = { ...e, tries }; else delete P[board];
    LS.set(K.pend, P);
    return { ok: false, why: err2.code || 'error', pending: true };
  }
}
// 12/5 21時 シーズンの始まり(この端末で 1 回): 自分の前のシーズンの記録をサーバーから消す(決まりは「良くなった時だけ書きかえ」なので、残すと新しいシーズンの数が書けない)。
//   端末の最高(mine)・送り待ち・覚えた表は前のシーズンの物を外し、prev に残す。消せなかった板は次の時にもう一度
let seasonP = null;
function seasonStart(a) { if (!seasonP) seasonP = seasonStart0(a).finally(() => { seasonP = null; }); return seasonP; }
async function seasonStart0(a) {
  const st = LS.get(K.season) || {};
  if (st.id === SEASON.id && !(st.left || []).length) return;
  if (st.id !== SEASON.id) {
    const m = mine(), prev = LS.get(K.prev) || {};
    prev[SEASON.id] = { ...(prev[SEASON.id] || {}) }; for (const b of Object.keys(m)) if (!inSeason(m[b])) { prev[SEASON.id][b] = m[b]; delete m[b]; }
    LS.set(K.prev, prev); LS.set(K.mine, m);
    const P = LS.get(K.pend) || {}; for (const b of Object.keys(P)) if (!inSeason(P[b])) { prev[SEASON.id]['pend_' + b] = P[b]; delete P[b]; } LS.set(K.prev, prev); LS.set(K.pend, P);
    LS.set(K.cache, {});
    st.id = SEASON.id; st.left = BOARDS.slice();   // どの板に前の記録があるか分からないので、全部の板で自分の行を確かめる
  }
  const left = [];
  for (const b of st.left || []) {
    const url = `${DOCS}/${ROOT}/${b}/entries/${a.uid}`;
    try {
      const d = await http(url, { headers: { Authorization: 'Bearer ' + a.idToken } }).catch((e) => { if (e.code === 'http404') return null; throw e; });
      if (d && d.fields && !inSeason(rowOf(d))) {
        // 消す前に、サーバーの行そのものを端末に控える(控えが読み返せなければ消さない)。消すのは自分の uid の行だけ
        if (String(d.name || '').split('/').pop() !== a.uid) continue;
        const pv = LS.get(K.prev) || {}; pv[SEASON.id] = { ...(pv[SEASON.id] || {}), ['srv_' + b]: rowOf(d) }; LS.set(K.prev, pv);
        const ck = LS.get(K.prev); if (!ck || !ck[SEASON.id] || !ck[SEASON.id]['srv_' + b]) { left.push(b); continue; }
        await http(url, { method: 'DELETE', headers: { Authorization: 'Bearer ' + a.idToken } }, true); stats.writes++;
      }
    } catch (e) { left.push(b); }
  }
  st.left = left; LS.set(K.season, st);
}
// 送れていない物をもう一度(ランキングを開いた時に 1 回)
let flushed = false;
export async function flush() {
  if (flushed) return; flushed = true;
  const P = LS.get(K.pend) || {};
  for (const b of Object.keys(P)) { if (isClosed() || isBusy()) break; await submit(b, { ...P[b], retry: true }); }
  return status();
}
export function status() { return { busy: isBusy(), closed: isClosed(), pending: Object.keys(LS.get(K.pend) || {}).length, session: stats.session }; }
// 試験用
export function _reset() { for (const k of Object.values(K)) { try { localStorage.removeItem(k); } catch (e) { /* */ } } stats.session = 0; stats.reads = 0; stats.writes = 0; flushed = false; }
