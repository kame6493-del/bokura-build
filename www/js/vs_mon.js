// 12/2 オンライン対戦の課金の仕組み(持ち主が選んだ 5 つ+追加)。どれも見た目と「見る」だけ。打球・判定・UZR・勝敗・ランキングの数には触らない。
//  1. 上位だけの見た目: その月の勝ち越しランキング上位 TOP_N 人(前の月の最後の順位でも可)だけが BP で買えるグラブの色・名前の枠・登場の見せ方。
//     相手にも見える(q の gl・e、m の cs。古いルールで断られたら外して書き直す: versus.js の putQ・putM)
//  2. 好プレーの書き出し: 自分の目線の記録(vs_pov)から、ファイン・補殺の場面を捕る前後スローの縦の動画(720x1280)に。無料は 1 日 1 本、それ以上は BP、月パスは無制限
//  3. 詳しい成績表: 端末の対戦の記録(1 球ずつ。12/2 から貯める)から、位置ごと・打球の種類ごと・落とした打球・上位との差。全部は月パス、無い人は一部だけ
//  4. シーズン: 日本時間の月ごとのランキング s/{YYYYMM}/{uid}。月が終わった時の順位で称号・枠(1 位・3 位以内は限定グラブ、1 位は専用の登場)を配る。称号はずっと残る
//  5. 指名して対戦: 上位の人のプロフィールから挑戦状(q.x)・友だちと部屋の番号(q.rm)。作る・送るは月パス、受ける・番号で入るのは誰でも
//  追加(19:40 持ち主「ガチ勢ほど課金したくなる」): 相手の目線のリプレイは無料 1 日 1 回・最後の 1 球だけ、月パスで全部(過去の対戦も)、パスが無くても BP でその試合だけ全部。
//    打球の分析(種類・速さ・角度・一歩目・走った道のり・捕った位置・UZR、2 人を並べる)。無料は結果だけ。上位の人の好プレー(本人が公開を入れた物だけ・月パス)。
//    負けた直後・UZR が相手より低い時に「相手はどう動いたか見る」を 1 つだけ(1 日 NUDGE_DAY 回まで)。
//  月パス = BP 月パス(bp_bppass_monthly・権利 bokura_bppass。shop/shop.js の __bpStore.bppassInfo())。シーズンパス(bp_pass_monthly)ではない。
//  データは端末に置く(対戦の記録・1 球ずつの記録・分析の元)。サーバーに足すのは s/{YYYYMM}(月のランキング)・p/{uid}/hl(公開した好プレー 3 つまで)・q の gl/e/x/rm・m の cs だけ。
//  ルールの案は docs/rtdb_rules_live_after_vsmon_1202.json(本番には出していない)。試験は ?vsdb= の時だけ ?vsmonpass=1(パスがある形)。
import * as Points from './points.js?v=1130a';
import * as Pov from './vs_pov.js?v=1213monet';   // 12/5 monet1213(versus.js と同じ ?v=)

const params = new URLSearchParams(location.search);
export const TOP_N = 100;                 // 上位の人数(12/2 持ち主「おすすめで」で確定)
export const MIN_G = 10;                  // 月のランキングに入る試合数(その月に人と 10 試合以上。12/2 持ち主)
const QOFF = 1000000;                     // s の行の q(並べる数) = 10 試合以上は勝ち越し、未満は 勝ち越し − QOFF(サーバーで q の順に読めば、入っている人が上に来る)
export const MATCH_BP = 300;              // この試合を詳しく見る(全部の球のリプレイと分析)
export const CLIP_BP = 200;               // 2 本目からの書き出し
export const FREE_POV_DAY = 1, FREE_CLIP_DAY = 1, NUDGE_DAY = 3;
const PAIR_WAIT_MS = 120000, KEEP_MATCHES = 15, BALL_MAX = 800, HL_SLOTS = 3, CACHE_MS = 30000, DAY = 86400000;
const K = 'r4walk.vsmon.v1', K_MT = 'r4walk.vsmon.mt', K_BL = 'r4walk.vsmon.balls';
const K_PR = 'r4walk.vsmon.promo', FREE_EYE_WEEK = 1;   // 12/5 monet1213 案内の数(端末だけ)・目線のリプレイの週の無料
// 12/8 roomfix1217 X の声「部屋を作って番号を入れてもらっても全くマッチングしない」: 「対戦する」は今日の対戦の球場にいない時、ページを読み直して移る
//   (versus.js の go → setStadium → bootGo → search)。部屋の番号・挑戦状の相手(this.pair)はメモリだけにあったので読み直しで消え、
//   ふつうのランダムの相手探しになっていた(部屋の人は部屋の行としか組まず、ランダムの人は部屋の行と組まないので、2 人は会えない)。
//   pair を sessionStorage にも置き、今日の球場へ移る読み直し(r4walk.vsGo がある時)の後、3 分以内なら戻す。?noroomfix=1 で前の形
const ROOMFIX = !params.has('noroomfix'), K_PAIR = 'r4walk.vsmon.pair', K_GO = 'r4walk.vsGo', PAIR_KEEP_MS = 180000;
const IMGS = ['frame_top', 'glove_top', 'ent_top', 'frame_rw1', 'frame_rw3', 'frame_rw10', 'frame_rw100', 'badge_1', 'badge_3', 'badge_10', 'badge_100', 'season_crest', 'frame_season', 'challenge_card', 'clip_mark', 'crown', 'ent_r1', 'glove_r1', 'glove_r3'];
const TY = { grounder: 'ゴロ', liner: 'ライナー', fly: 'フライ', popup: '小飛球', pop: '小飛球', bunt: 'バント' };
const TYK = ['grounder', 'liner', 'fly', 'popup', 'bunt'];
const POS7 = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const POS_S = { '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '左', CF: '中', RF: '右' };
const POS_L = { '1B': '一塁手', '2B': '二塁手', '3B': '三塁手', SS: '遊撃手', LF: '左翼手', CF: '中堅手', RF: '右翼手' };
const CODE_T = { F: 'ファイン', O: 'アウト', D: 'ゲッツー', E: 'エラー', H: 'ヒット', T: '味方', N: '見送り' };
const OFS = ['LF', 'CF', 'RF'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uz = (n) => (n >= 0 ? '+' : '−') + (Math.abs(n) / 100).toFixed(2);
const cl = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const codeT = (c, pos) => (c === 'D' && OFS.includes(pos) ? '補殺' : CODE_T[c] || '-');

// ---------------------------------------------------------------- 日本時間の月
const J = (t) => new Date(t + 9 * 3600000);
export const ymOf = (t) => { const d = J(t); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
export const ymStart = (ym) => Date.UTC(+ym.slice(0, 4), +ym.slice(4) - 1, 1) - 9 * 3600000;
export const ymNext = (ym) => { let y = +ym.slice(0, 4), m = +ym.slice(4) + 1; if (m > 12) { m = 1; y++; } return `${y}${String(m).padStart(2, '0')}`; };
export const ymPrev = (ym) => { let y = +ym.slice(0, 4), m = +ym.slice(4) - 1; if (m < 1) { m = 12; y--; } return `${y}${String(m).padStart(2, '0')}`; };
const ymM = (ym) => +ym.slice(4);
const dayOf = (t) => { const d = J(t); return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`; };
export const daysLeft = (t) => Math.max(1, Math.ceil((ymStart(ymNext(ymOf(t))) - t) / DAY));
// 並べ方は versus の勝ち越しと同じ(勝ち越し → 勝ち → 負けの少なさ)
const sortS = (L) => L.sort((a, b) => (+b.s || 0) - (+a.s || 0) || (+b.w || 0) - (+a.w || 0) || (+a.l || 0) - (+b.l || 0) || (a.uid < b.uid ? -1 : 1));

// ---------------------------------------------------------------- 打球の道筋を短い文字に(0.05 秒ごと・cm の 1/5。vs_pov と同じ 32 進の可変長)
export function encPath(path) {
  if (!path || !path.pts || !path.n) return '';
  const a = [], dur = Math.min((path.n - 1) * path.dt, 8), st = 0.05, v = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  let p = null; const N = Math.floor(dur / st) + 1; Pov.putN(a, N);
  for (let i = 0; i < N; i++) {
    const t = i * st, f = t / path.dt; let j = Math.min(path.n - 2, Math.floor(f)); if (j < 0) j = 0;
    const u = Math.min(1, f - j), A = j * 4, B = A + 4, P = path.pts;
    v.set(P[A] + (P[B] - P[A]) * u, P[A + 1] + (P[B + 1] - P[A + 1]) * u, P[A + 2] + (P[B + 2] - P[A + 2]) * u);
    const q = [Math.round(v.x * 20), Math.round(v.y * 20), Math.round(v.z * 20)];
    for (let k = 0; k < 3; k++) Pov.putN(a, p ? q[k] - p[k] : q[k]);
    p = q;
  }
  return a.join('');
}
export function decPath(s) {
  if (typeof s !== 'string' || !s || s.length > 3000 || !/^[0-9A-Za-z_.]*$/.test(s)) return null;
  try {
    const R = Pov.reader(s), N = R.get(); if (!(N >= 2 && N < 400)) return null;
    const pts = [], q = [0, 0, 0];
    for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) q[k] = i ? q[k] + R.get() : R.get(); pts.push(q[0] / 20, q[1] / 20, q[2] / 20, i * 0.05); }
    return { dt: 0.05, n: N, pts };
  } catch (e) { return null; }
}
// 打球の速さ(km/h)・角度(度)・地面に着いた所 / 捕った所までの地面の上の線
export function ballInfo(path) {
  if (!path || path.n < 3) return null;
  const P = path.pts, dt = path.dt, k = Math.min(2, path.n - 1);
  const vx = (P[k * 4] - P[0]) / (k * dt), vy = (P[k * 4 + 1] - P[1]) / (k * dt), vz = (P[k * 4 + 2] - P[2]) / (k * dt);
  const sp = Math.hypot(vx, vy, vz) * 3.6, ang = (Math.atan2(vy, Math.hypot(vx, vz)) * 180) / Math.PI;
  return { sp, ang };
}
// 目線の記録(Pov.dec の形)から: 一歩目(打ってから 0.3 m 動いた時刻)・走った道のり・捕った所・上から見た線
export function moveInfo(rec, ballPath) {
  if (!rec || !rec.s || rec.n < 2) return null;
  const s = rec.s, at = (i) => [s[i * 5], s[i * 5 + 2]];
  let i0 = 0; while (i0 < rec.n - 1 && rec.t0 + i0 * rec.step < 0) i0++;
  const ct = (rec.ev.find((e) => e[0] === 'c') || [])[1];
  const iEnd = ct != null ? Math.min(rec.n - 1, Math.max(i0, Math.round((ct - rec.t0) / rec.step))) : rec.n - 1;
  const [bx, bz] = at(i0);
  let react = null, dist = 0; const line = [[bx, bz]];
  for (let i = i0 + 1; i <= iEnd; i++) {
    const [x, z] = at(i), [px, pz] = at(i - 1);
    if (react == null && Math.hypot(x - bx, z - bz) > 0.3) react = Math.max(0, rec.t0 + i * rec.step);
    dist += Math.hypot(x - px, z - pz); line.push([x, z]);
  }
  const ev = rec.ev.map((e) => e[0]);
  return { react, dist, line, catchAt: ct != null ? at(iEnd) : null, ct, dive: ev.includes('d'), jump: ev.includes('j'), threw: ev.includes('t') };
}

// ---------------------------------------------------------------- 絵(img/vsmon/。ChatGPT で作る物。無い間は vsmon.css の色だけ)
function loadImgs() {
  const root = document.documentElement;
  for (const n of IMGS) {
    const tryOne = (ext, next) => { const im = new Image(); im.onload = () => { root.style.setProperty(`--vsm-${n}`, `url("img/vsmon/${n}.${ext}")`); root.classList.add(`vsmI-${n}`); if (n.startsWith('frame_')) root.classList.add('vsmI-frame'); IMG[n] = im; }; im.onerror = next; im.src = `img/vsmon/${n}.${ext}`; };
    tryOne('webp', () => tryOne('png', () => {}));
  }
}
const IMG = {};

// ---------------------------------------------------------------- 本体
export class VsMon {
  constructor(V, H) {
    this.V = V; this.H = H;
    this.st = this.load();
    const kept = this.keptPair();   // 12/8 roomfix1217 読み直しの前の部屋・挑戦状
    this.boards = {}; this.cnts = {}; this.pair = null; this.extS = null; this.extHl = null; this.hlCache = new Map(); this.invite = null;
    if (kept) this.pair = kept;
    this.css();
    setTimeout(() => this.checkSeasonEnd(), 10000);
  }
  css() { if (document.querySelector('link[href*="vsmon.css"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = './vsmon.css?v=1213monet'; document.head.append(l); }
  load() { const d = { own: {}, day: '', cnt: { pov: 0, clip: 0, nudge: 0 }, unl: {}, set: '', fin: {}, hl: false, hlk: 0, nud: [] }; const j = LS.get(K, null); return j && typeof j === 'object' ? { ...d, ...j, cnt: { ...d.cnt, ...(j.cnt || {}) }, own: j.own || {}, unl: j.unl || {}, fin: j.fin || {}, nud: Array.isArray(j.nud) ? j.nud : [] } : d; }
  save() { LS.set(K, this.st); try { window.__bpCos && window.__bpCos.fire && window.__bpCos.fire(); } catch (e) { /* */ } }
  get net() { return this.V.net; }
  now() { return this.net.now(); }
  note(s) { try { this.V.note('mon ' + s); } catch (e) { /* */ } }
  C() { return window.__bpCos || null; }
  // 1 日の数(日本時間の日付)
  cnt(k) { const d = dayOf(this.now()); if (this.st.day !== d) { this.st.day = d; this.st.cnt = { pov: 0, clip: 0, nudge: 0 }; this.st.nud = []; } return this.st.cnt[k] || 0; }
  use(k) { this.cnt(k); this.st.cnt[k] = (this.st.cnt[k] || 0) + 1; LS.set(K, this.st); }
  // 月パス(BP 月パス)。試験は手元の試験のサーバーの時だけ ?vsmonpass=1
  pass() {
    if (this._passT != null) return !!this._passT;
    if (this.net.local && params.get('vsmonpass') === '1') return true;
    try { const B = window.__bpStore; return !!(B && B.bppassInfo && B.bppassInfo()); } catch (e) { return false; }
  }
  passOffer() { try { const B = window.__bpStore; return !!(B && B.bppass && B.openBp); } catch (e) { return false; } }
  openPass() { try { window.__bpStore.openBp({ focus: 'pass', onDone: () => this.refresh() }); } catch (e) { /* */ } }
  bp() { try { return Points.balance(); } catch (e) { return 0; } }
  refresh() { try { if (this.V.state === 'menu') this.V.renderMenu(); } catch (e) { /* */ } }
  owned(id) { return !!this.st.own[id]; }
  give(ids) { const got = []; for (const id of ids) if (id && !this.st.own[id] && this.C() && this.C().get(id)) { this.st.own[id] = Date.now(); got.push(id); } if (got.length) this.save(); return got; }

  // ================================================================ シーズン(s/{YYYYMM})
  ym() { return ymOf(this.now()); }
  games(e) { return (+e.w || 0) + (+e.l || 0) + (+e.d || 0); }
  ranked(e) { return this.games(e) >= MIN_G; }
  rowOk(e, ym) { const a = ymStart(ym), b = ymStart(ymNext(ym)); return e && typeof e === 'object' && Number.isFinite(+e.s) && (+e.ft || 0) >= a - 60000 && (+e.ft || 0) < b + 600000; }   // ft(初めて書いた時刻)がその月の物だけ(先の月の行を前もって作る手を数えない)
  async board(ym, force) {
    const c = this.boards[ym]; if (c && !force && Date.now() - c.at < CACHE_MS) return c;
    let rows = null, why = '', raw = 0;
    try {
      const j = await this.net.req(`s/${ym}`, 'GET', undefined, `&orderBy="q"&limitToLast=${TOP_N}`);
      raw = Object.values(j || {}).filter((e) => e && +e.q > -QOFF / 2).length;   // 10 試合以上の行の数(並べる数 q で上から TOP_N 行)
      rows = sortS(Object.entries(j || {}).map(([uid, e]) => ({ ...(e && typeof e === 'object' ? e : {}), uid })).filter((e) => this.rowOk(e, ym) && this.ranked(e)));
    } catch (e) { why = e.code === 'denied' || e.status === 400 ? 'prep' : 'net'; }
    const out = { rows, why, raw, at: Date.now() };
    if (rows) this.boards[ym] = out;
    return out;
  }
  async count(ym) {
    const c = this.cnts[ym]; if (c && Date.now() - c.at < CACHE_MS) return c.n;
    try { const j = await this.net.req(`s/${ym}`, 'GET', undefined, '&shallow=true'); const n = j && typeof j === 'object' ? Object.keys(j).length : 0; this.cnts[ym] = { n, at: Date.now() }; return n; } catch (e) { return null; }
  }
  // その人の今月の順位: { rank, n, row, rows(上位), gap(100 位まであと勝ち越し), why }
  async rankInfo(uid, ym = this.ym()) {
    const out = { ym, rank: null, n: null, row: null, rows: null, gap: null, need: null, why: '' };
    if (!uid) return out;
    const [B, n, r] = await Promise.all([this.board(ym), this.count(ym), this.net.req(`s/${ym}/${uid}`, 'GET').catch(() => undefined)]);
    out.n = n; out.rows = B.rows; out.why = B.why;
    if (r && typeof r === 'object' && this.rowOk(r, ym)) out.row = r;
    if (!B.rows) return out;
    if (out.row && !this.ranked(out.row)) { out.need = MIN_G - this.games(out.row); return out; }   // 10 試合に届かない人は順位なし
    const k = B.rows.findIndex((e) => e.uid === uid);
    if (k >= 0) { out.rank = k + 1; return out; }
    if (!out.row) return out;
    if ((B.raw || B.rows.length) < TOP_N) { out.rank = null; return out; }   // サーバーの上位 TOP_N 行に入っていない(外した変な行があっても TOP_N 行読めていれば外)
    const last = B.rows[B.rows.length - 1]; out.gap = last ? Math.max(1, (+last.s || 0) - (+out.row.s || 0) + 1) : null;
    try {   // 100 位の外の順位(その人の数より上の人を数える)
      const j = await this.net.req(`s/${ym}`, 'GET', undefined, `&orderBy="q"&startAt=${+out.row.s || 0}`);
      const L = sortS(Object.entries(j || {}).map(([u, e]) => ({ ...(e && typeof e === 'object' ? e : {}), uid: u })).filter((e) => this.rowOk(e, ym) && this.ranked(e)));
      const i = L.findIndex((e) => e.uid === uid); if (i >= 0) out.rank = i + 1;
    } catch (e) { /* 順位は出さない */ }
    return out;
  }
  // 上位の品を買えるか: 今月 TOP_N 位以内、または前の月の最後の順位が TOP_N 位以内
  topOk() {
    const r = this._my; if (r && r.rank && r.rank <= TOP_N && r.row) return true;
    const f = this.st.fin[ymPrev(this.ym())]; return !!(f && f.rank && f.rank <= TOP_N);
  }
  // ランキングに足した直後(versus.js の _sendRank が r を書けた後)に、今月の行に 1 つ足す。ルールは r の lm と同じ対戦・m の z を見る
  async seasonPush(M, k) {
    if (!M || !M.mid || !k || this.extS === false) return 'skip';
    const uid = this.net.uid(); if (!uid) return 'skip';
    const ym = this.ym(), path = `s/${ym}/${uid}`;
    try {
      const cur = await this.net.req(path, 'GET').catch(() => null);
      const o = cur && typeof cur === 'object' && cur.lm !== M.mid ? cur : cur && cur.lm === M.mid ? null : null;
      if (cur && cur.lm === M.mid) return 'same';
      const w = (+(o && o.w) || 0) + (k === 'w' ? 1 : 0), l = (+(o && o.l) || 0) + (k === 'l' ? 1 : 0), d = (+(o && o.d) || 0) + (k === 'd' ? 1 : 0);
      const body = { n: this.V.name(), w, l, d, s: w - l, q: w + l + d >= MIN_G ? w - l : w - l - QOFF, t: { '.sv': 'timestamp' }, ft: o && Number.isFinite(+o.ft) ? +o.ft : { '.sv': 'timestamp' }, lm: M.mid };
      const c = this.H.myCos(); if (c.f) body.f = c.f; if (c.h) body.h = c.h;
      await this.net.req(path, 'PUT', body);
      this.extS = true; delete this.boards[ym]; this._my = null;
      this.note(`season ${ym} ${k} ${w}-${l}-${d}`);
      return 'ok';
    } catch (e) { if (e.code === 'denied' && this.extS !== true) { this.extS = false; this.note('season off'); } else this.note('season ' + (e.code || e.message)); return e.code || 'err'; }
  }
  // 月が変わったら、終わった月の最後の順位で配る(1 回だけ)。読めない時は次に開いた時にもう一度
  async checkSeasonEnd() {
    if (this._ending) return; this._ending = true;
    try {
      const cur = this.ym();
      if (!this.st.set) { this.st.set = cur; LS.set(K, this.st); return; }
      if (this.st.set >= cur) return;
      const uid = this.net.uid() || (await this.net.auth().catch(() => ({}))).uid; if (!uid) return;
      const shown = [];
      for (let ym = this.st.set, n = 0; ym < cur && n < 3; ym = ymNext(ym), n++) {
        const me = await this.net.req(`s/${ym}/${uid}`, 'GET').catch(() => undefined);
        if (me === undefined) return;   // つながらない: 次に開いた時
        let rank = null;
        if (me && this.rowOk(me, ym)) {
          const B = await this.board(ym, true); if (!B.rows) return;
          const k = B.rows.findIndex((e) => e.uid === uid); rank = k >= 0 ? k + 1 : null;
        }
        const got = rank ? this.give(this.rewardIds(ym, rank)) : [];
        this.st.fin[ym] = { rank, at: Date.now(), got }; this.st.set = ymNext(ym); LS.set(K, this.st);
        if (rank) shown.push({ ym, rank, got });
        this.note(`season end ${ym} rank=${rank}`);
      }
      if (this.st.set < cur) { this.st.set = cur; LS.set(K, this.st); }
      if (shown.length) this._endPend = shown[shown.length - 1];   // 知らせは対戦の画面を開いた時に(タイトルの上には出さない)
      this.showEnd();
    } finally { this._ending = false; }
  }
  showEnd() { if (this._endPend && this.V.state === 'menu' && !this.sheetEl) { const x = this._endPend; this._endPend = null; this.endSheet(x); } }
  rewardIds(ym, rank) {
    const out = [];
    const t = this.tierOf(rank);   // いちばん良い段だけ(1 位に 3 位以内の称号まで配らない)
    out.push(`title_s${ym}${t}`, `frame_vs${t}`);
    if (t === 'r1') out.push(`gc_vs${ym}r1`, 'entr_vsr1');
    if (t === 'r3') out.push(`gc_vs${ym}r3`);
    return out;
  }
  tierOf(rank) { return rank <= 1 ? 'r1' : rank <= 3 ? 'r3' : rank <= 10 ? 'r10' : 'r100'; }
  // 称号の格(良い順に並べる・選ぶ)
  titleRank(id) { const m = /^title_s(\d{6})(r1|r3|r10|r100)$/.exec(id || ''); if (!m) return null; return { ym: m[1], t: m[2], k: { r1: 0, r3: 1, r10: 2, r100: 3 }[m[2]] }; }
  myTitles() { return Object.keys(this.st.own).filter((id) => this.titleRank(id)).sort((a, b) => { const A = this.titleRank(a), B = this.titleRank(b); return A.k - B.k || (A.ym < B.ym ? 1 : -1); }); }

  // ================================================================ 対戦の画面(versus.js の renderMenu から)
  menuHtml() {
    if (!this._img) { this._img = true; try { loadImgs(); } catch (e) { /* */ } }   // 絵は対戦の画面を初めて開いた時に読む(起動のたびに無い絵を探さない)
    const ym = this.ym(), left = daysLeft(this.now());
    const inv = this.invite ? `<div class="vsmInv"><span><b>${esc(this.invite.n)}</b>さんから挑戦状が届いています</span><button type="button" class="vsmB gold" data-mon="accept">受ける</button><button type="button" class="vsmB" data-mon="ignore">今はやめる</button></div>` : '';
    return `${inv}<div class="cPanel cDark vsmSea"><div class="vsmSeaH"><i class="vsmCrest" aria-hidden="true"></i><b>今月のシーズン(${ymM(ym)}月)</b><span>残り${left}日</span></div>
      <div class="vsmMy"><span class="vsNote">読み込み中…</span></div>
      <div class="vsmBtns"><button type="button" class="vsmB" data-mon="shop">シーズンの品</button><button type="button" class="vsmB" data-mon="stats">成績表</button><button type="button" class="vsmB" data-mon="room">友だちと対戦</button></div></div>`;
  }
  async afterMenu() {
    this.showEnd(); this.checkSeasonEnd();
    this.checkInvite();
    const uid = this.net.uid() || (await this.net.auth().catch(() => ({}))).uid;
    const r = await this.rankInfo(uid).catch(() => null);
    this._my = r;
    const el = this.V.el && this.V.state === 'menu' ? this.V.el.querySelector('.vsmMy') : null; if (!el) return;
    el.innerHTML = this.myRankHtml(r, uid, true);
  }
  myRankHtml(r, uid, near) {
    if (!r) return '<span class="vsNote">つながりませんでした</span>';
    if (r.why === 'prep') return '<span class="vsNote">月のランキングは準備中です</span>';
    if (!r.row) return `<span class="vsmRk0">まだ今月の対戦がありません${r.n ? `<small>参加${r.n}人</small>` : ''}</span>`;
    const s = +r.row.s || 0, line = `${+r.row.w || 0}勝${+r.row.l || 0}敗${+r.row.d || 0}分・勝ち越し${s > 0 ? '+' : ''}${s}`;
    if (r.need != null) return `<div class="vsmRk out need"><b>-</b><span>今月${r.n != null ? ` / 参加${r.n}人` : ''}</span><em>あと${r.need}試合でランキングに入ります</em></div><small class="vsmSub">${esc(line)}・人との対戦${MIN_G}試合から順位が付きます</small>`;
    if (r.rank && r.rank <= TOP_N) {
      let nb = '';
      if (near && r.rows) {
        const k = r.rank - 1, L = r.rows.slice(Math.max(0, k - 2), k + 3);
        nb = `<ol class="vsmNear" start="${Math.max(1, k - 1)}">${L.map((e) => `<li class="${e.uid === uid ? 'me' : ''}"><span class="n">${r.rows.indexOf(e) + 1}</span><span class="nm">${esc(this.V.cleanOpp ? (e.uid === uid ? this.V.name() : this.V.oppShown(e.uid, this.V.cleanOpp(e.n))) : e.n)}</span><span class="s ${cl(+e.s)}">${+e.s > 0 ? '+' : ''}${+e.s || 0}</span></li>`).join('')}</ol>`;
      }
      return `<div class="vsmRk t-${this.tierOf(r.rank)}"><b>${r.rank}<small>位</small></b><span>今月 / 参加${r.n != null ? r.n : '-'}人</span><em>${esc(line)}</em></div>${nb}`;
    }
    return `<div class="vsmRk out"><b>${r.rank ? `${r.rank}<small>位</small>` : '-'}</b><span>今月${r.n != null ? ` / 参加${r.n}人` : ''}</span><em>${r.gap != null ? `${TOP_N}位まであと勝ち越し${r.gap}` : esc(line)}</em></div>`;
  }
  // 挑戦状: 待ち行列で自分を指名している人(15 秒以内に心拍のある行)
  async checkInvite() {
    clearTimeout(this._invT);
    if (this.V.state !== 'menu') return;
    try {
      const me = this.net.uid(); if (!me) return;
      const now = this.now(), Q = (await this.net.req('q', 'GET', undefined, `&orderBy="t"&startAt=${Math.floor(now - 15000)}`).catch(() => null)) || {};
      let inv = null;
      for (const [u, e] of Object.entries(Q)) if (e && e.x === me && u !== me && now - (+e.t || 0) < 15000 && !(this._ign || {})[u] && !(window.__ugcHidden && window.__ugcHidden(u))) inv = { uid: u, n: this.V.oppShown(u, this.V.cleanOpp(e.n)) };
      const had = this.invite && this.invite.uid; this.invite = inv;
      if ((inv && inv.uid) !== had && this.V.state === 'menu') {
        const box = this.V.el.querySelector('.vsmInv'); const html = this.menuHtml().split('<div class="cPanel cDark vsmSea">')[0];
        if (box) box.outerHTML = html || ''; else if (html) { const s = this.V.el.querySelector('.vsmSea'); if (s) s.insertAdjacentHTML('beforebegin', html); }
      }
    } catch (e) { /* */ }
    this._invT = setTimeout(() => this.checkInvite(), 5000);
  }
  // versus.js の onClick から(data-mon)
  click(b) {
    const a = b.dataset.mon;
    if (a === 'shop') return this.shopSheet();
    if (a === 'stats') return this.statsSheet();
    if (a === 'room') return this.roomSheet();
    if (a === 'accept' && this.invite) { this.pair = { x: this.invite.uid, xn: this.invite.n, recv: true }; this.invite = null; this.V.go(); return; }
    if (a === 'ignore' && this.invite) { (this._ign || (this._ign = {}))[this.invite.uid] = 1; this.invite = null; const x = this.V.el.querySelector('.vsmInv'); if (x) x.remove(); return; }
    if (a === 'clip') return this.clipStart(this.curRec(), +b.dataset.k);
    if (a === 'ana') return this.anaSheet(this.curRec(), b.dataset.k != null ? +b.dataset.k : null);
    if (a === 'nudge') return this.anaSheet(this.curRec(), +b.dataset.k, true);
    if (a === 'daypass') { this.stat('tap', 'day'); return this.openPassFrom('day'); }   // 12/5 monet1213 「パスなら今日 +300 BP」
  }

  // ================================================================ 指名・部屋(q.x・q.rm)
  // 12/8 roomfix1217 pair を入れる・消すたびに sessionStorage にも書く(この起動のタブの中だけ。アプリを閉じれば消える)
  get pair() { return this._pair || null; }
  set pair(v) {
    this._pair = v || null;
    if (!ROOMFIX) return;
    try { if (v) sessionStorage.setItem(K_PAIR, JSON.stringify({ t: Date.now(), p: v })); else sessionStorage.removeItem(K_PAIR); } catch (e) { /* 使えない時は前の形 */ }
  }
  keptPair() {
    if (!ROOMFIX) return null;
    try {
      const j = JSON.parse(sessionStorage.getItem(K_PAIR) || 'null'); if (!j || !j.p) return null;
      if (!sessionStorage.getItem(K_GO) || !(Date.now() - (j.t || 0) < PAIR_KEEP_MS)) return null;   // 今日の球場へ移る読み直しの直後だけ
      const p = j.p, o = {};
      if (typeof p.rm === 'string' && /^[0-9]{4}$/.test(p.rm)) { o.rm = p.rm; if (p.own) o.own = true; }
      else if (typeof p.x === 'string' && /^[A-Za-z0-9]{1,40}$/.test(p.x)) { o.x = p.x; if (p.xn) o.xn = String(p.xn).slice(0, 12); if (p.recv) o.recv = true; }
      else return null;
      return o;
    } catch (e) { return null; }
  }
  pairOn() { return !!this.pair; }
  waitMs(def) { return this.pair ? PAIR_WAIT_MS : def; }
  qExtra() { const o = {}; if (this.pair && this.pair.x) o.x = this.pair.x; if (this.pair && this.pair.rm) o.rm = this.pair.rm; return o; }
  searchLine() { const p = this.pair; if (!p) return ''; return p.x ? `${p.xn || '相手'}さん${p.recv ? 'との対戦を始めています' : 'を待っています(2分まで)'}` : `部屋 ${p.rm} で相手を待っています(2分まで)`; }
  // 組む相手の候補を絞る。挑戦状・部屋の人は決まった相手とだけ、ほかの人は指名・部屋の行と組まない(自分あての挑戦状は先に組む)
  filterQ(L, me) {
    const p = this.pair;
    if (p && p.x) return L.filter((e) => e.uid === p.x && !e.rm && (!e.x || e.x === me));
    if (p && p.rm) return L.filter((e) => e.rm === p.rm && !e.x);
    return L.filter((e) => !e.rm && (!e.x || e.x === me));
  }
  priority(L, me) { if (this.pair) return null; return L.find((e) => e.x === me && (!e.m || e.m.split('_').slice(0, 2).includes(me))) || null; }
  pairEnd(why) { const p = this.pair; this.pair = null; return p && why === 'timeout' ? (p.x ? `${p.xn || '相手'}さんが来なかったので、やめました` : `部屋 ${p.rm} に相手が来なかったので、やめました`) : ''; }
  challenge(uid, n) {
    if (!this.pass()) { this.offerPass('挑戦状を送るのは月パスの特典です。受ける側にはパスが無くてもなれます。'); return; }
    this.pair = { x: uid, xn: n }; try { this.V.prof.close(true); } catch (e) { /* */ }
    if (this.V.state !== 'menu') this.V.open();
    this.V.go();
  }
  roomSheet() {
    const p = this.pass();
    this.sheet('友だちと対戦', `<p class="vsmP">同じ部屋の番号を入れた2人で対戦します。番号を入れて入るのは誰でもできます。部屋を作るのは月パスの特典です。</p>
      <div class="vsmRoom"><input type="text" inputmode="numeric" maxlength="4" placeholder="4けたの番号" aria-label="部屋の番号"><button type="button" class="vsmB gold" data-s="rmjoin">入る</button></div>
      <small class="vsmErr"></small>
      <button type="button" class="vsmB wide${p ? ' gold' : ''}" data-s="rmnew">${p ? '部屋を作る' : '部屋を作る(月パス)'}</button>`, (a, box) => {
      if (a === 'rmjoin') { let v = String(box.querySelector('input').value || ''); if (ROOMFIX) try { v = v.normalize('NFKC'); } catch (e) { /* */ } /* 12/8 roomfix1217 全角の数字(１２３４)も入れられるように */ v = v.replace(/[^0-9]/g, ''); if (v.length !== 4) { box.querySelector('.vsmErr').textContent = '4けたの数字を入れてください'; return; } this.pair = { rm: v }; this.closeSheet(); this.V.go(); }
      if (a === 'rmnew') { if (!p) { this.closeSheet(); this.offerPass('部屋を作るのは月パスの特典です。友だちが作った部屋には、番号を入れて入れます。'); return; } const v = String(1000 + Math.floor(Math.random() * 9000)); this.pair = { rm: v, own: true }; this.closeSheet(); this.V.go(); }
    });
    const i = this.sheetEl && this.sheetEl.querySelector('input'); if (i) for (const ev of ['keydown', 'keyup', 'keypress']) i.addEventListener(ev, (e) => e.stopPropagation());
  }

  // ================================================================ 見た目の欄(q の gl・e、m の cs)
  csOf(s) { if (typeof s !== 'string' || s.length > 120) return {}; const [f, c, h, gl, e] = s.split('|'); return this.H.cosOf({ f, c, h, gl, e }); }
  csStr(o) { return [o.f || '', o.c || '', o.h || '', o.gl || '', o.e || ''].join('|'); }
  gloveHex(id) { const C = this.C(), it = id && C ? C.get(id) : null; return it && it.c != null ? '#' + (it.c >>> 0).toString(16).padStart(6, '0') : ''; }
  glChip(o) { const h = this.gloveHex(o && o.gl); if (!h) return ''; const it = this.C().get(o.gl); return `<i class="vsmGl${it && it.vsm ? ' lim' : ''}" style="--gl:${h};--st:#${((it && it.st) >>> 0).toString(16).padStart(6, '0')}" title="${esc(it ? it.name : '')}"></i>`; }
  entOf(o) { return o && o.e && o.e !== 'entr_basic' ? (o.e === 'entr_vsr1' ? 'r1' : 'top') : ''; }
  // VS の札に登場の見せ方(相手か自分が持っていれば)。1 位の登場は照明が点いて短い歓声
  introFx(el, mine, opp) {
    if (!this._img) { this._img = true; try { loadImgs(); } catch (e) { /* */ } }
    const a = this.entOf(opp), b = this.entOf(mine), k = a === 'r1' || b === 'r1' ? 'r1' : a || b;
    el.classList.remove('vsmEnt', 'vsmEnt-top', 'vsmEnt-r1');
    if (!k) return;
    el.classList.add('vsmEnt', 'vsmEnt-' + k);
    const op = el.querySelector('.vsCard.op'), me = el.querySelector('.vsCard.me');
    if (op && a) op.classList.add('vsmEntC', 'vsmEntC-' + a); if (me && b) me.classList.add('vsmEntC', 'vsmEntC-' + b);
    if (k === 'r1') { try { const s = this.V.app && this.V.app.sound; const u = s && s.pick && s.pick('amb', 'cheer_big'); if (u) s.play(u, { bus: s.ambBus, gain: 0.55, at: 0.5, dur: 2.6 }); } catch (e) { /* 音が無くても */ } }
  }

  // ================================================================ シーズンの品(買う・使う・過去の称号)
  shopSheet(focus) {   // 12/5 monet1213 focus: その品の所へ(VS の札の「上位100人のグラブ」から)
    const C = this.C(); if (!C) return;
    const ym = this.ym(), top = this.topOk(), bp = this.bp(), eq = C.eq();
    const item = (id, how) => {
      const it = C.get(id); if (!it) return '';
      const own = C.owned(id), on = eq[it.kind] === id;
      let btn;
      if (own) btn = on ? '<button type="button" class="vsmB on" disabled>使っています</button>' : `<button type="button" class="vsmB gold" data-s="eq" data-id="${id}">使う</button>`;
      else if (how === 'top' && !top) btn = `<span class="vsmLock">上位${TOP_N}人になると買えます</span>`;
      else btn = `<button type="button" class="vsmB gold" data-s="buy" data-id="${id}"${bp < it.bp ? ' disabled' : ''}>${it.bp.toLocaleString()} BP</button>`;
      return `<li class="vsmIt k-${it.kind}${focus === id ? ' focus' : ''}" data-id="${id}">${this.prevHtml(it)}<div><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></div>${btn}</li>`;
    };
    const mine = this.myTitles(), rw = ['frame_vsr1', 'frame_vsr3', 'frame_vsr10', 'frame_vsr100', 'entr_vsr1', ...Object.keys(this.st.own).filter((x) => /^gc_vs\d{6}r(1|3)$/.test(x))].filter((x) => C.owned(x));
    const r = this._my;
    const status = top ? (r && r.rank && r.rank <= TOP_N ? `今月 ${r.rank}位なので、上位の品を買えます` : `${ymM(ymPrev(ym))}月の順位で、上位の品を買えます`) : `今月のランキング(人と${MIN_G}試合以上)、または前の月の最後の順位で${TOP_N}位以内の人だけが買えます${r && r.need != null ? `。ランキングまであと${r.need}試合` : r && r.gap != null ? `。${TOP_N}位まであと勝ち越し${r.gap}` : ''}`;
    this.sheet('シーズンの品', `<p class="vsmP">見た目だけの品です。打球・捕りやすさ・UZR・勝ち負けには効きません。BP は遊んでためた BP から先に使います。<span class="vsmBal">持っている BP ${bp.toLocaleString()}</span></p>
      <h3 class="vsmH">上位${TOP_N}人の品</h3><p class="vsmSub">${esc(status)}</p><ul class="vsmList">${item('gc_vtop', 'top')}${item('frame_vtop', 'top')}${item('entr_vtop', 'top')}</ul>
      <h3 class="vsmH">${ymM(ym)}月の品<small>今月の間だけ</small></h3><ul class="vsmList">${item(`frame_vss${ym}`, 'sea')}</ul>
      <h3 class="vsmH">シーズンの記録<small>月の最後の順位で配られます(その月に人と${MIN_G}試合以上)。ずっと残ります</small></h3>
      ${mine.length || rw.length ? `<ul class="vsmList">${[...mine, ...rw].map((id) => item(id, 'own')).join('')}</ul>` : `<p class="vsmSub">まだありません。月の最後に1位・3位以内・10位以内・${TOP_N}位以内だと、称号と枠が届きます(1位・3位以内はその月だけのグラブも)</p>`}`, (a, box, btn) => {
      const id = btn && btn.dataset.id; if (!id) return;
      if (a === 'eq') { C.equip(id); this.shopSheet(); return; }
      if (a === 'buy') {
        const it = C.get(id); if (!it || C.owned(id)) return;
        if (it.vsm.top && !this.topOk()) return;
        if (it.vsm.sea && it.vsm.sea !== this.ym()) return;
        if (!Points.spend(it.bp, '対戦の見た目')) { this.shopSheet(); return; }
        this.give([id]); C.equip(id); this.shopSheet();
      }
    });
    if (focus && this.sheetEl) { const f = this.sheetEl.querySelector(`.vsmIt[data-id="${focus}"]`); if (f) setTimeout(() => f.scrollIntoView({ block: 'center' }), 50); }   // 12/5 monet1213
  }
  prevHtml(it) {
    if (it.kind === 'gcolor') return `<i class="vsmPv gl${it.img ? ' im-' + it.img : ''}" style="--gl:${this.gloveHex(it.id)}"></i>`;
    if (it.kind === 'frame') return `<i class="vsmPv fr bpFr bpFr-${it.id.replace(/^frame_/, '')}"><span>名前</span></i>`;
    if (it.kind === 'title') return `<i class="vsmPv tt bpTtl-${it.glow || ''}"></i>`;
    if (it.kind === 'entr') return `<i class="vsmPv en en-${it.id === 'entr_vsr1' ? 'r1' : 'top'}"></i>`;
    return '<i class="vsmPv"></i>';
  }
  endSheet(x) {
    const C = this.C(), names = (x.got || []).map((id) => (C && C.get(id) ? C.get(id).name : '')).filter(Boolean);
    this.sheet(`${ymM(x.ym)}月のシーズンが終わりました`, `<div class="vsmEnd t-${this.tierOf(x.rank)}"><i class="vsmBadge b-${this.tierOf(x.rank)}" aria-hidden="true"></i><b>${x.rank}<small>位</small></b></div>
      ${names.length ? `<p class="vsmP">受け取った物: ${names.map(esc).join('・')}</p><p class="vsmSub">ロッカーか「シーズンの品」で使えます</p>` : ''}`, null);
  }

  // ================================================================ 端末の記録(対戦ごと・1 球ずつ)
  // versus.js の finish から(人との対戦だけ。無効試合も記録は残す)
  onFinish(M, res) {
    if (!M || M.bot) return;
    try {
      const sc = (M.scenes || []).map((s) => { try { return this.H.sceneText(s); } catch (e) { return ''; } });
      const rec = { mid: M.mid, t: Date.now(), pos: M.pos, on: M.opp.n, ou: M.opp.uid, o: res.o, my: res.myC, op: res.opC, mu: M.myU.map((x) => x || 0), oz: Array.from({ length: 5 }, (_, k) => this.V.oppU(k)), ty: (M.balls || []).map((b) => (b && b.type) || ''), p: (M.balls || []).map((b) => (b && Math.round(b.p * 1000)) || 0), sc, bp: (M.bp || []).map((p) => encPath(p)), mv: (M.pv || []).slice(0, 5), ov: (M.opp.pv || []).slice(0, 5) };
      const L = LS.get(K_MT, []).filter((x) => x && x.mid !== M.mid); L.unshift(rec); LS.set(K_MT, L.slice(0, KEEP_MATCHES));
      if (res.o !== 'x') {
        const B = LS.get(K_BL, []);
        for (let k = 0; k < 5; k++) { const c = res.myC[k]; if (!c || c === 'N') continue; B.push({ t: Date.now(), mid: M.mid, pos: M.pos, ty: rec.ty[k], p: rec.p[k], c, u: rec.mu[k] }); }
        LS.set(K_BL, B.slice(-BALL_MAX));
      }
      this.hlPush(M, res);
    } catch (e) { this.note('finish ' + e.message); }
  }
  // 相手の目線が後から届いたら記録に足す
  syncRec(M) {
    if (!M || M.bot) return null;
    const L = LS.get(K_MT, []), r = L.find((x) => x && x.mid === M.mid); if (!r) return null;
    const ov = (M.opp.pv || []).slice(0, 5); if (ov.filter(Boolean).length > (r.ov || []).filter(Boolean).length) { r.ov = ov; LS.set(K_MT, L); }
    r.oz = Array.from({ length: 5 }, (_, k) => this.V.oppU(k)); r.op = (M.opp.r || '').padEnd(5, 'N');
    return r;
  }
  curRec() { const M = this.V.m; return (M && this.syncRec(M)) || LS.get(K_MT, [])[0] || null; }
  matches() { return LS.get(K_MT, []); }
  unlocked(rec) { return this.pass() || !!(rec && this.st.unl[rec.mid]); }
  // 12/5 持ち主「相手目線の記録もリプレイも見れるようにして … これは月パス契約とかで見れるようにして」「プレイヤー目線のリプレイも年パス課金に」(povpass1205):
  //   目線のリプレイ(相手の目線・自分の目線)は BP 月パスか BP 年パス(どちらも権利 bokura_bppass。shop.js の bppassInfo)の人だけ。上から見た「プレーを見る」はだれでも。
  //   この版より前に BP で買った試合(st.unl にあって st.unp に無い)は買った時の約束どおり見られる。この版から BP で買った試合は打球の分析だけ(st.unp に印)
  povOk(rec) { return this.pass() || !!(rec && this.st.unl[rec.mid] && !(this.st.unp || {})[rec.mid]); }
  povNote() { const f = this.eyeFreeLine('vsmFreeEye in');   // 12/5 monet1213 今週の無料の残り
    return this.passOffer() ? `<p class="vsmCmp vsmPovLock">目線のリプレイは月パス・年パスで見られます <button type="button" class="vsmB" data-s="pass">パスを見る</button>${f}</p>` : `<p class="vsmCmp vsmPovLock">目線のリプレイは月パス・年パスの人が見られます${f}</p>`; }

  // ================================================================ 相手の目線のリプレイ(vs_pov)の入口。true なら開いてよい
  //   無料は 1 日 FREE_POV_DAY 回で最後の 1 球だけ。月パス・BP で買った試合は全部
  //   12/5 povpass1205: 相手の目線は月パス(と、この版より前に BP で買った試合)だけ。1 日 1 回の無料・この版からの BP の 1 試合買いでは見られない
  povGate(k) { return this.povGateRec(this.curRec(), k); }
  povGateRec(rec, k) {
    if (!rec) return true;
    if (this.povOk(rec)) return true;
    if (k != null && this.eyeTry(`${rec.mid}:${k}`)) return true;   // 12/5 monet1213 週に 1 回の無料(同じ球の見直し・目線の切り替えは数えない)
    // 12/5 webpass1205: 買えない所(ブラウザ版)は「月パス・年パスの人が見られます」とだけ出す(「アプリで」の案内は出さない。12/5 0 時の決まり)
    const used = this.eyeFreeLeft() === 0 && !this.monetOff() ? '今週の無料の1回は使いました(月曜にまた1回見られます)。' : '';   // 12/5 monet1213
    if (!this.passOffer()) { this.sheet('目線のリプレイ', `<p class="vsmP">目線のリプレイ(相手の目線・自分の目線)は、月パス・年パスの人が見られます。</p>${used ? `<p class="vsmSub">${used}</p>` : ''}`, () => {}); return false; }
    this.offerPass(`目線のリプレイ(相手の目線・自分の目線)は月パス・年パスの特典です。${used}`);
    return false;
  }
  // 過去の対戦の目線(月パス・BP)
  playPast(rec, k, who) {
    const mv = rec.mv && rec.mv[k] ? Pov.dec(rec.mv[k]) : null, ov = rec.ov && rec.ov[k] ? Pov.dec(rec.ov[k]) : null;
    // 12/5 povpass1205: 相手の目線も自分の目線も、月パス・年パスの人だけ(povOk)
    const ok = this.povOk(rec) || this.eyeOkKey(`${rec.mid}:${k}`);   // 12/5 monet1213 今週の無料で開いた球
    const views = {}; if (ov && ok) views.opp = { rec: ov, name: rec.on, res: codeT(rec.op[k], rec.pos) }; if (mv && ok) views.me = { rec: mv, name: '自分', res: codeT(rec.my[k], rec.pos) };
    if (!views.opp && !views.me) return false;
    const note = !this.pass() && !this.povOk(rec) ? '今週の無料の1回で見ています' : '';
    this.closeSheet(true);
    const back = () => this.anaSheet(rec, k);
    return Pov.player.open({ views, who: who && views[who] ? who : views.opp ? 'opp' : 'me', path: decPath(rec.bp && rec.bp[k]), k, scene: rec.sc && rec.sc[k], note, onClose: back });
  }

  // ================================================================ 打球の分析(2 人を並べる)。無料は結果だけ
  anaSheet(rec, focus, nudge) {
    if (!rec) { this.sheet('打球の分析', '<p class="vsmP">まだ対戦の記録がありません</p>', null); return; }
    const open = this.unlocked(rec), povOk = this.povOk(rec);
    if (nudge && !open) { this.offerMatch(rec, '', () => this.anaSheet(rec, focus)); return; }
    const rows = [];
    for (let k = 0; k < 5; k++) {
      const a = rec.my[k] || 'N', b = (rec.op || '')[k] || 'N', ua = rec.mu[k] || 0, ub = (rec.oz || [])[k] || 0;
      let det = '';
      if (open) {
        const bpth = decPath(rec.bp && rec.bp[k]), bi = ballInfo(bpth);
        const mi = moveInfo(rec.mv && rec.mv[k] ? Pov.dec(rec.mv[k]) : null), oi = moveInfo(rec.ov && rec.ov[k] ? Pov.dec(rec.ov[k]) : null);
        const f = (v, d, u) => (v == null ? '-' : v.toFixed(d) + u);
        const cmp = [];
        if (mi && oi && mi.react != null && oi.react != null && Math.abs(mi.react - oi.react) >= 0.1) cmp.push(oi.react < mi.react ? `相手は${(mi.react - oi.react).toFixed(1)}秒早く動き出した` : `あなたは${(oi.react - mi.react).toFixed(1)}秒早く動き出した`);
        if (mi && oi && Math.abs(mi.dist - oi.dist) >= 1) cmp.push(oi.dist < mi.dist ? `相手は${(mi.dist - oi.dist).toFixed(1)}m短い道のりで行った` : `あなたは${(oi.dist - mi.dist).toFixed(1)}m短い道のりで行った`);
        if (mi && oi && mi.catchAt && oi.catchAt) cmp.push(`捕った所の差 ${Math.hypot(mi.catchAt[0] - oi.catchAt[0], mi.catchAt[1] - oi.catchAt[1]).toFixed(1)}m`);
        const act = (x) => (x ? [x.dive ? '飛び込み' : '', x.jump ? 'ジャンプ' : '', x.threw ? '送球' : ''].filter(Boolean).join('・') || '-' : '-');
        det = `<div class="vsmDet">${this.fieldSvg(bpth, mi, oi)}<dl class="vsmDl">
          <dt>打球</dt><dd>${esc(TY[rec.ty[k]] || rec.ty[k] || '-')}・${bi ? `${Math.round(bi.sp)}km/h・${Math.round(bi.ang)}度` : '-'}</dd>
          <dt>普通の野手がアウトにする割合</dt><dd>${rec.p[k] ? Math.round(rec.p[k] / 10) + '%' : '-'}</dd>
          <dt>一歩目</dt><dd><span class="me">${f(mi && mi.react, 1, '秒')}</span><span class="op">${f(oi && oi.react, 1, '秒')}</span></dd>
          <dt>走った道のり</dt><dd><span class="me">${f(mi && mi.dist, 1, 'm')}</span><span class="op">${f(oi && oi.dist, 1, 'm')}</span></dd>
          <dt>動き</dt><dd><span class="me">${act(mi)}</span><span class="op">${act(oi)}</span></dd></dl>
          ${cmp.length ? `<p class="vsmCmp">${cmp.map(esc).join('。')}</p>` : !oi ? '<p class="vsmCmp">相手の目線の記録が届いていません</p>' : ''}
          ${(oi || mi) && !povOk ? this.povNote() : ''}
          <div class="vsmBtns">${oi ? `<button type="button" class="vsmB" data-s="pv" data-k="${k}" data-w="opp">相手の目線</button>` : ''}${mi ? `<button type="button" class="vsmB" data-s="pv" data-k="${k}" data-w="me">自分の目線</button>` : ''}</div></div>`;
      }
      rows.push(`<li class="vsmBall${focus === k ? ' focus' : ''}"><div class="vsmBh"><b>${k + 1}球目</b><small>${esc((rec.sc && rec.sc[k]) || '')}</small></div>
        <div class="vsmRes"><span class="me"><small>あなた</small>${esc(codeT(a, rec.pos))}<em class="${cl(ua)}">${uz(ua)}</em></span><span class="op"><small>${esc(rec.on || '相手')}</small>${esc(codeT(b, rec.pos))}<em class="${cl(ub)}">${uz(ub)}</em></span></div>${det}</li>`);
    }
    const foot = open ? '' : `<div class="vsmOff"><p>打球の速さ・角度、一歩目、走った道のり、捕った所は、月パス・年パスか、この試合だけ ${MATCH_BP} BP で見られます。相手と自分の目線のリプレイは月パス・年パスで見られます。</p><button type="button" class="vsmB gold" data-s="unlock">詳しく見る</button></div>`;
    this.sheet('打球の分析', `<p class="vsSub vsmSub">${esc(POS_L[rec.pos] || '')}・${esc(rec.on || '')}さんとの対戦</p><ul class="vsmBalls">${rows.join('')}</ul>${foot}`, (a, box, btn) => {
      if (a === 'pv') { if (!this.povOk(rec) && !this.eyeTry(`${rec.mid}:${+btn.dataset.k}`)) { this.closeSheet(true); this.povGateRec(rec); return; } this.playPast(rec, +btn.dataset.k, btn.dataset.w); }   // 12/5 monet1213 週の無料   // 12/5 webpass1205: ボタンは出して、押した時に門
      if (a === 'unlock') this.offerMatch(rec, '', () => this.anaSheet(rec, focus));
      if (a === 'pass') { this.closeSheet(true); this.openPass(); }
    });
    if (focus != null && this.sheetEl) { const f = this.sheetEl.querySelector('.vsmBall.focus'); if (f) setTimeout(() => f.scrollIntoView({ block: 'center' }), 50); }
  }
  // 上から見た図: 打球(灰の点線)・自分(黄)・相手(水色)の動いた線と捕った所
  fieldSvg(path, me, op) {
    const pts = [];
    const ball = []; if (path) for (let i = 0; i < path.n; i++) { const x = path.pts[i * 4], y = path.pts[i * 4 + 1], z = path.pts[i * 4 + 2]; ball.push([x, z]); if (y < 0.05 && i > 3) break; }
    for (const L of [ball, me ? me.line : [], op ? op.line : []]) pts.push(...L);
    if (pts.length < 2) return '';
    let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]));
    const pad = 3, w = Math.max(12, x1 - x0 + pad * 2), h = Math.max(12, z1 - z0 + pad * 2), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, S = Math.max(w, h * 1.5);
    const vb = `${(cx - S / 2).toFixed(1)} ${(cz - S / 3).toFixed(1)} ${S.toFixed(1)} ${(S / 1.5).toFixed(1)}`;
    const pl = (L, c) => (L.length > 1 ? `<polyline class="${c}" points="${L.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')}" />` : '');
    const dot = (p, c) => (p ? `<circle class="${c}" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${(S / 60).toFixed(2)}" />` : '');
    const sw = (S / 150).toFixed(2);
    return `<svg class="vsmFld" viewBox="${vb}" style="--sw:${sw}" aria-label="上から見た動き"><path class="inf" d="M0 0 L19.4 -19.4 L0 -38.8 L-19.4 -19.4 Z" />${pl(ball, 'b')}${pl(op ? op.line : [], 'op')}${pl(me ? me.line : [], 'me')}${dot(op && op.catchAt, 'op')}${dot(me && me.catchAt, 'me')}${dot(me && me.line[0], 'me0')}${dot(op && op.line[0], 'op0')}</svg>
      <div class="vsmLeg"><span class="me">あなた</span><span class="op">相手</span><span class="b">打球</span></div>`;
  }
  // 「この試合を詳しく見る」の案内(あおらない。パスか BP。BP が足りない時は押せない)
  offerMatch(rec, lead, after) {
    const bp = this.bp(), p = this.passOffer();
    this.sheet('この試合を詳しく見る', `<p class="vsmP">${esc(lead)}この試合の5球ぜんぶの、打球の分析(速さ・角度・一歩目・走った道のり・捕った所)を見られます。相手と自分の目線のリプレイは月パス・年パスで見られます。見るだけで、勝ち負けやランキングには関係ありません。</p>
      <ul class="vsmOpts"><li><b>この試合だけ</b><span>${MATCH_BP} BP<small>持っている BP ${bp.toLocaleString()}</small></span><button type="button" class="vsmB gold" data-s="buy"${bp < MATCH_BP ? ' disabled' : ''}>${MATCH_BP} BP で見る</button></li>
      <li><b>月パス・年パス</b><span>どの試合も全部(端末に残っている過去の対戦も)・相手と自分の目線のリプレイ・書き出し・成績表・挑戦状</span>${p ? '<button type="button" class="vsmB" data-s="pass">パスを見る</button>' : '<small class="vsmLock">月パス・年パスの人が見られます</small>'}</li></ul>`, (a) => {
      // 12/5 povpass1205: この版からの BP の 1 試合買いは打球の分析だけ(目線のリプレイは月パス・年パス。st.unp に印)
      if (a === 'buy') { if (!Points.spend(MATCH_BP, '対戦の詳しい見方')) return; this.st.unl[rec.mid] = Date.now(); (this.st.unp || (this.st.unp = {}))[rec.mid] = 1; for (const x of Object.keys(this.st.unp)) if (!this.st.unl[x] && x !== rec.mid) delete this.st.unp[x]; const ks = Object.keys(this.st.unl); if (ks.length > 60) delete this.st.unl[ks[0]]; LS.set(K, this.st); this.closeSheet(true); if (after) after(); }
      if (a === 'pass') { this.closeSheet(true); this.openPass(); }
    });
  }
  offerPass(lead) {
    const p = this.passOffer();
    this.sheet('月パス・年パスの特典', `<p class="vsmP">${esc(lead)}</p><p class="vsmSub">月パス・年パスでできること: 対戦の全部の球の分析・相手と自分の目線のリプレイ・過去の対戦・好プレーの書き出し(何本でも)・詳しい成績表・挑戦状と部屋・上位の人の好プレーを見る。どれも見た目と見るだけで、強さには効きません。</p>
      ${p ? '<button type="button" class="vsmB gold wide" data-s="pass">月パス・年パスを見る</button>' : ''}`, (a) => { if (a === 'pass') { this.closeSheet(true); this.openPassFrom('gate'); } });   // 12/5 monet1213 数える
  }

  // ================================================================ 結果の画面(versus.js の renderResult から)
  resultHtml(r) {
    if (!r || r.bot) return '';
    const rec = this.curRec(); if (!rec || rec.mid !== r.mid) return '';
    const out = [];
    const ck = this.clipK(rec); if (ck != null && this.clipOk()) out.push(`<button type="button" class="cBtn vsmClipB" data-mon="clip" data-k="${ck}">好プレーを動画にする<small>${ck + 1}球目</small></button>`);
    // 負けた・UZR が相手より低い時は「相手はどう動いたか見る」を 1 つだけ(1 日 NUDGE_DAY 回まで・同じ試合は 1 回と数える)
    const lost = r.o === 'l' || (r.T && r.T.a < r.T.b);
    let nk = null; if (lost) { let best = 0; for (let k = 0; k < 5; k++) { const d = ((rec.oz || [])[k] || 0) - (rec.mu[k] || 0); if (d > best) { best = d; nk = k; } } }
    this.cnt('nudge');
    const seen = this.st.nud.includes(r.mid);
    if (lost && nk != null && (seen || this.st.cnt.nudge < NUDGE_DAY)) {
      if (!seen) { this.st.nud.push(r.mid); this.use('nudge'); }
      out.push(`<button type="button" class="cBtn vsmNudge" data-mon="nudge" data-k="${nk}">相手はどう動いたか見る<small>${nk + 1}球目</small></button>`);
    } else out.push('<button type="button" class="cBtn vsmAnaB" data-mon="ana">打球の分析</button>');
    return `<div class="vsmRes2">${out.join('')}</div>`;
  }

  // ================================================================ 好プレーの書き出し(縦 720x1280・捕る前後スロー・隅にゲーム名)
  clipOk() { try { return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream && !!this.mime(); } catch (e) { return false; } }
  mime() { if (typeof MediaRecorder === 'undefined') return ''; for (const m of ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* */ } } return ''; }
  clipK(rec) { let k = null, best = -1e9; for (let i = 0; i < 5; i++) { const c = rec.my[i]; if ((c === 'F' || (c === 'D' && OFS.includes(rec.pos))) && rec.mv && rec.mv[i] && rec.bp && rec.bp[i] && (rec.mu[i] || 0) > best) { best = rec.mu[i] || 0; k = i; } } return k; }
  clipStart(rec, k) {
    if (!rec || k == null) return;
    if (this.pass()) return this.clipRun(rec, k);
    if (this.cnt('clip') < FREE_CLIP_DAY) { this.use('clip'); return this.clipRun(rec, k); }
    const bp = this.bp();
    this.sheet('好プレーを動画にする', `<p class="vsmP">今日の無料の1本は使いました。${CLIP_BP} BP で書き出せます(月パスは何本でも)。持っている BP ${bp.toLocaleString()}</p>
      <div class="vsmBtns"><button type="button" class="vsmB gold" data-s="buy"${bp < CLIP_BP ? ' disabled' : ''}>${CLIP_BP} BP で書き出す</button>${this.passOffer() ? '<button type="button" class="vsmB" data-s="pass">月パスを見る</button>' : ''}</div>`, (a) => {
      if (a === 'buy') { if (!Points.spend(CLIP_BP, '好プレーの書き出し')) return; this.closeSheet(true); this.clipRun(rec, k); }
      if (a === 'pass') { this.closeSheet(true); this.openPass(); }
    });
  }
  async clipRun(rec, k) {
    const A = this.V.app, src = A && A.renderer && A.renderer.domElement; if (!src) return;
    const mine = Pov.dec(rec.mv[k]); if (!mine) return;
    const M = this.V.m, path = M && M.mid === rec.mid && M.bp && M.bp[k] ? M.bp[k] : decPath(rec.bp[k]);
    const W = 720, H = 1280, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const ct = (mine.ev.find((e) => e[0] === 'c') || mine.ev.find((e) => e[0] === 'd') || [])[1];
    const slow = (t) => ct != null && t > ct - 0.7 && t < ct + 0.5;
    const label = `${codeT(rec.my[k], rec.pos)}・${POS_L[rec.pos] || ''}`;
    let done = false, chunks = [], recd = null, endAt = 0;
    const draw = (P) => {
      const sw = src.width, sh = src.height; if (!sw || !sh) return;
      let cw = sh * (W / H), chh = sh, x = (sw - cw) / 2, y = 0; if (cw > sw) { cw = sw; chh = sw * (H / W); x = 0; y = (sh - chh) / 2; }
      g.drawImage(src, x, y, cw, chh, 0, 0, W, H);
      // 下の帯(主役のいない下端に小さく)
      g.fillStyle = 'rgba(6,20,58,.72)'; g.fillRect(0, H - 92, W, 92);
      g.fillStyle = '#ffd23a'; g.font = '900 34px "M PLUS Rounded 1c","Hiragino Sans",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(label, 28, H - 46);
      if (slow(P.t)) { g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = '800 26px "M PLUS Rounded 1c",sans-serif'; g.fillText('スロー', W - 28, H - 46); }
      // 隅にゲーム名(絵があればそれ)
      const mk = IMG.clip_mark;
      if (mk) g.drawImage(mk, W - 24 - 216, 18, 216, 216 * mk.naturalHeight / Math.max(1, mk.naturalWidth));   // clip_mark.png 600x200
      else { g.textAlign = 'right'; g.font = '900 26px "Dela Gothic One","M PLUS Rounded 1c",sans-serif'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText('ぼくらのボールパーク', W - 24, 50); g.fillStyle = '#fff'; g.fillText('ぼくらのボールパーク', W - 24, 50); }
      if (!P.playing && !endAt) endAt = performance.now() + 700;
      if (endAt && performance.now() > endAt && !done) { done = true; try { recd.stop(); } catch (e) { /* */ } }
    };
    const ok = Pov.player.open({ views: { me: { rec: mine, name: '自分', res: codeT(rec.my[k], rec.pos) } }, who: 'me', path, k, scene: (rec.sc && rec.sc[k]) || '', speedAt: (t) => (slow(t) ? 0.35 : 1), onFrame: draw });
    if (!ok) { this.sheet('好プレーを動画にする', '<p class="vsmP">いまは書き出せません。対戦の画面に戻ってからもう一度押してください</p>', null); return; }
    const pe = Pov.player.el; if (pe) { pe.classList.add('vsmRec'); const b = pe.querySelector('.vpvTop b'); if (b) b.textContent = '動画にしています…'; }
    const stream = cv.captureStream(30), mime = this.mime();
    recd = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
    recd.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const fin = new Promise((res) => { recd.onstop = res; });
    recd.start(250);
    const t0 = Date.now();
    while (!done && Date.now() - t0 < 30000 && Pov.player.on) await sleep(100);
    if (!done) { done = true; try { recd.stop(); } catch (e) { /* */ } }
    await fin;
    try { Pov.player.close(); } catch (e) { /* */ }
    const type = (mime.split(';')[0]) || 'video/webm', blob = new Blob(chunks, { type });
    this.lastClip = blob; this.note(`clip ${blob.size} ${type}`);
    this.clipSheet(blob, type);
  }
  clipSheet(blob, type) {
    const ext = type.includes('mp4') ? 'mp4' : 'webm', name = `bokura_fineplay_${Date.now().toString(36)}.${ext}`, url = URL.createObjectURL(blob);
    const file = (() => { try { return new File([blob], name, { type }); } catch (e) { return null; } })();
    const canShare = !!(file && navigator.canShare && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })());
    this.sheet('好プレーの動画', `<video class="vsmVid" src="${url}" controls playsinline loop muted></video>
      <div class="vsmBtns">${canShare ? '<button type="button" class="vsmB gold" data-s="share">共有する</button>' : ''}<a class="vsmB${canShare ? '' : ' gold'}" href="${url}" download="${name}" data-s="dl">保存する</a></div>`, (a) => {
      if (a === 'share' && file) navigator.share({ files: [file], text: '#ぼくらのボールパーク' }).catch(() => {});
    });
  }

  // ================================================================ 詳しい成績表(端末の 1 球ずつの記録)。全部は月パス
  async statsSheet() {
    const B = LS.get(K_BL, []), full = this.pass();
    const agg = (f) => { const o = {}; for (const b of B) { const k = f(b); if (!k) continue; const x = o[k] || (o[k] = { n: 0, u: 0, g: new Set(), e: 0, h: 0 }); x.n++; x.u += +b.u || 0; x.g.add(b.mid); if (b.c === 'E') x.e++; } return o; };
    const byP = agg((b) => b.pos), byT = agg((b) => b.ty);
    const tot = B.reduce((s, b) => s + (+b.u || 0), 0), games = new Set(B.map((b) => b.mid)).size;
    const mainP = POS7.slice().sort((a, b) => ((byP[b] || {}).n || 0) - ((byP[a] || {}).n || 0))[0];
    const row = (lab, x, sub) => `<tr><th>${esc(lab)}${sub ? `<small>${esc(sub)}</small>` : ''}</th><td>${x ? x.g.size : 0}</td><td>${x ? x.n : 0}</td><td class="${cl(x ? x.u : 0)}">${x ? uz(x.u) : '-'}</td><td class="${cl(x ? x.u : 0)}">${x && x.n ? uz(Math.round(x.u / x.n)) : '-'}</td><td>${x ? x.e : 0}</td></tr>`;
    const head = '<thead><tr><th></th><th>試合</th><th>球</th><th>UZR</th><th>1球</th><th>失策</th></tr></thead>';
    const pRows = POS7.filter((p) => byP[p]).map((p) => row(POS_L[p], byP[p], p));
    const tRows = TYK.filter((t) => byT[t]).map((t) => row(TY[t], byT[t]));
    const lock = (html, n) => (full ? html : `<div class="vsmLocked">${html}<div class="vsmLockMsg"><span>月パスで全部見られます${n ? `(あと${n}行)` : ''}</span><button type="button" class="vsmB" data-s="pass">月パスについて</button></div></div>`);
    let body;
    if (!B.length) body = '<p class="vsmP">記録は12月2日からの人との対戦で貯まります。対戦するとここに出ます。</p>';
    else {
      const posT = full ? pRows.join('') : (byP[mainP] ? row(POS_L[mainP], byP[mainP], mainP) : '');
      const drop = B.filter((b) => b.c === 'E' || (b.c === 'H' && (+b.p || 0) >= 600)).slice(-12).reverse();
      const dropH = drop.length ? `<ul class="vsmDrop">${drop.map((b) => `<li><b>${esc(codeT(b.c, b.pos))}</b><span>${esc(POS_S[b.pos] || '')}・${esc(TY[b.ty] || b.ty || '')}・普通なら${Math.round((+b.p || 0) / 10)}%アウト</span><em class="${cl(+b.u)}">${uz(+b.u || 0)}</em></li>`).join('')}</ul>` : '<p class="vsmSub">ありません</p>';
      body = `<div class="vsmTot"><span><b>${games}</b>試合</span><span><b>${B.length}</b>球</span><span class="${cl(tot)}"><b>${uz(tot)}</b>UZR</span><span class="${cl(tot)}"><b>${games ? uz(Math.round(tot / games)) : '-'}</b>1試合</span></div>
        <h3 class="vsmH">位置ごと</h3><table class="vsmT">${head}<tbody>${posT}</tbody></table>${full ? '' : lock('', Math.max(0, pRows.length - 1))}
        <h3 class="vsmH">打球の種類ごと</h3>${lock(`<table class="vsmT">${head}<tbody>${tRows.join('')}</tbody></table>`, tRows.length)}
        <h3 class="vsmH">落とした打球<small>失策と、普通なら6割以上アウトの安打</small></h3>${lock(dropH, drop.length)}
        <h3 class="vsmH">ランキング上位との差</h3><div class="vsmGap">${full ? '<span class="vsNote">読み込み中…</span>' : ''}</div>${full ? '' : lock('', 0)}
        <h3 class="vsmH">過去の対戦<small>端末に残っている${KEEP_MATCHES}試合まで</small></h3>${this.pastHtml(full)}`;
    }
    this.sheet('成績表', body + '<small class="vsmFoot">この端末の、人との対戦の記録から作っています(ボット戦・無効試合は数えません)</small>', (a, box, btn) => {
      if (a === 'pass') { this.closeSheet(true); this.offerPass('詳しい成績表は月パスの特典です。'); }
      if (a === 'past') { const r = this.matches().find((x) => x.mid === btn.dataset.mid); if (r) { if (this.unlocked(r)) this.anaSheet(r); else this.offerMatch(r, '', () => this.anaSheet(r)); } }
    });
    if (full && B.length) {
      const el = this.sheetEl && this.sheetEl.querySelector('.vsmGap'); if (!el) return;
      try {
        const Bd = await this.V.prof.board('s'); const top = (Bd.rows || []).filter((e) => +e.g > 0).slice(0, 10);
        const myG = this.V.rec.ug || 0, myU = this.V.rec.uz || 0;
        if (!top.length || !myG) { el.innerHTML = '<span class="vsNote">比べる数がまだありません</span>'; return; }
        const avg = Math.round(top.reduce((s, e) => s + (+e.uz || 0) / (+e.g || 1), 0) / top.length), me = Math.round(myU / myG), d = me - avg;
        el.innerHTML = `<div class="vsmGapR"><span>あなた<b class="${cl(me)}">${uz(me)}</b><small>1試合</small></span><span>上位10人の平均<b class="${cl(avg)}">${uz(avg)}</b><small>1試合</small></span><span>差<b class="${cl(d)}">${uz(d)}</b></span></div>`;
      } catch (e) { el.innerHTML = '<span class="vsNote">つながりませんでした</span>'; }
    }
  }
  pastHtml(full) {
    const L = this.matches(); if (!L.length) return '<p class="vsmSub">ありません</p>';
    return `<ul class="vsmPast">${L.map((r) => { const a = r.mu.reduce((s, x) => s + x, 0), b = (r.oz || []).reduce((s, x) => s + x, 0), d = new Date(r.t); return `<li><span class="o o-${r.o}">${{ w: '勝', l: '負', d: '分', x: '無' }[r.o] || '-'}</span><span class="nm">${esc(r.on || '')}<small>${d.getMonth() + 1}/${d.getDate()} ${esc(POS_S[r.pos] || '')}</small></span><span class="u">${uz(a)}-${uz(b)}</span><button type="button" class="vsmB sm" data-s="past" data-mid="${esc(r.mid)}">${full || this.st.unl[r.mid] ? '分析' : '分析 ›'}</button></li>`; }).join('')}</ul>`;
  }

  // ================================================================ 上位の人の好プレー(p/{uid}/hl。本人が公開を入れた物だけ・見るのは月パス)
  hlOn() { return !!this.st.hl; }
  async hlSet(on) {
    this.st.hl = !!on; LS.set(K, this.st);
    const uid = this.net.uid(); if (!on && uid) { try { await this.net.req(`p/${uid}/hl`, 'DELETE'); } catch (e) { /* */ } }
    return true;
  }
  async hlPush(M, res) {
    if (!this.st.hl || this.extHl === false || !M || M.bot || res.o === 'x') return;
    const uid = this.net.uid(); if (!uid) return;
    let k = null, best = -1e9; for (let i = 0; i < 5; i++) if (res.myC[i] === 'F' && M.pv && M.pv[i] && M.bp && M.bp[i] && (M.myU[i] || 0) > best) { best = M.myU[i] || 0; k = i; }
    if (k == null) return;
    const b = encPath(M.bp[k]); if (!b || b.length > 3000) return;
    const slot = (this.st.hlk || 0) % HL_SLOTS;
    const body = { v: M.pv[k], b, m: `${M.pos},${res.myC[k]},${M.myU[k] || 0},${this.ym()},${TYK.indexOf(M.balls[k] && M.balls[k].type)}`, t: { '.sv': 'timestamp' } };
    try { await sleep(400); await this.net.req(`p/${uid}/hl/${slot}`, 'PUT', body); this.st.hlk = slot + 1; LS.set(K, this.st); this.extHl = true; this.note('hl ' + slot); }
    catch (e) { if (e.code === 'denied' && this.extHl !== true) this.extHl = false; this.note('hl ' + (e.code || e.message)); }
  }
  async hlLoad(uid) {
    const c = this.hlCache.get(uid); if (c && Date.now() - c.at < CACHE_MS) return c;
    const o = { at: Date.now(), list: [], why: '' };
    try {
      const j = await this.net.req(`p/${uid}/hl`, 'GET');
      for (const [k, e] of Object.entries(j || {})) { if (!e || typeof e.v !== 'string' || typeof e.b !== 'string' || typeof e.m !== 'string') continue; const [pos, c2, u, ym, ti] = e.m.split(','); o.list.push({ k, v: e.v, b: e.b, pos, c: c2, u: +u || 0, ym, ty: TYK[+ti] || '', t: +e.t || 0 }); }
      o.list.sort((a, b) => b.t - a.t);
    } catch (e) { o.why = e.code === 'denied' ? 'prep' : 'net'; }
    this.hlCache.set(uid, o); return o;
  }
  hlPlay(h, name) {
    const rec = Pov.dec(h.v); if (!rec) return;
    try { this.V.prof.close(true); } catch (e) { /* */ }
    Pov.player.open({ views: { opp: { rec, name, res: codeT(h.c, h.pos) } }, who: 'opp', path: decPath(h.b), k: 0, scene: `${ymM(h.ym || '000001')}月・${POS_L[h.pos] || ''}・${TY[h.ty] || ''}・UZR ${uz(h.u)}` });
  }

  // ================================================================ プロフィールの中(vs_profile.js の cardHtml・act から)
  profHtml(it, c) {
    if (!it || !it.uid || it.uid === 'bot') return '';
    const me = !!it.me, R = this._prof && this._prof.uid === (me ? this.net.uid() : it.uid) ? this._prof.r : null;
    if (!R && !(this._prof && this._prof.loading === it.uid)) this.profLoad(it);
    const rk = R ? this.myRankHtml(R, me ? this.net.uid() : it.uid, me) : '<span class="vsNote">読み込み中…</span>';
    let btns = '';
    if (me) {
      const ts = this.myTitles();
      btns = `${ts.length ? `<div class="vsmTtls">${ts.slice(0, 8).map((id) => { const t = this.titleRank(id); return `<span class="vsmT1 t-${t.t}"><i class="vsmBadge b-${t.t}"></i>${esc(this.C().get(id).name)}<small>${t.ym.slice(0, 4)}</small></span>`; }).join('')}</div>` : ''}
        <div class="vsmBtns"><button type="button" class="vsmB${this.hlOn() ? ' on' : ''}" data-p="m_hl">好プレーの公開: ${this.hlOn() ? '入' : '切'}</button></div>
        <small class="vsmSub">入にすると、人との対戦のファインプレー(3つまで)を月パスの人が見られます</small>`;
    } else {
      const H = this.hlCache.get(it.uid), n = H ? H.list.length : null;
      if (!H) this.hlLoad(it.uid).then(() => { try { if (this.V.prof.isOpen() && this.V.prof.cur() === it) this.V.prof.paint(0); } catch (e) { /* */ } });
      btns = `<div class="vsmBtns"><button type="button" class="vsmB gold" data-p="m_ch">挑戦状を送る</button>${n ? `<button type="button" class="vsmB" data-p="m_hlv">好プレーを見る(${n})</button>` : ''}</div>
        ${this._hlOpen === it.uid && H && n ? `<ul class="vsmHl">${H.list.map((h, i) => `<li><span>${ymM(h.ym || '000001')}月・${esc(POS_S[h.pos] || '')}・${esc(TY[h.ty] || '')}・${esc(codeT(h.c, h.pos))}</span><em class="${cl(h.u)}">${uz(h.u)}</em><button type="button" class="vsmB sm" data-p="m_hlp" data-i="${i}">見る</button></li>`).join('')}</ul>` : ''}`;
    }
    return `<div class="vpSec vsmProf"><div class="vpH">今月のシーズン</div><div class="vsmMy">${rk}</div>${btns}</div>`;
  }
  async profLoad(it) {
    const uid = it.me ? this.net.uid() : it.uid; if (!uid) return;
    this._prof = { uid, loading: it.uid, r: null };
    const r = await this.rankInfo(uid).catch(() => null);
    if (!this._prof || this._prof.uid !== uid) return;
    this._prof = { uid, r: r || { why: 'net' } };
    if (it.me) this._my = r;
    try { if (this.V.prof.isOpen() && this.V.prof.cur() === it) this.V.prof.paint(0); } catch (e) { /* */ }
  }
  profAct(a, it, btn) {
    const P = this.V.prof;
    if (a === 'm_hl') { this.hlSet(!this.hlOn()).then(() => P.paint(0)); return true; }
    if (a === 'm_ch') { this.challenge(it.uid, P.nameOf(it, P.cache.get(it.uid), false)); return true; }
    if (a === 'm_hlv') { if (!this.pass()) { P.close(true); this.offerPass('上位の人の好プレーを見るのは月パスの特典です。'); return true; } this._hlOpen = this._hlOpen === it.uid ? null : it.uid; P.paint(0); return true; }
    if (a === 'm_hlp') { const H = this.hlCache.get(it.uid); const h = H && H.list[+btn.dataset.i]; if (h && this.pass()) this.hlPlay(h, P.nameOf(it, P.cache.get(it.uid), false)); return true; }
    return false;
  }

  // ================================================================ 12/5 monet1213 オンライン対戦の人への案内(持ち主「全部1.2.13で入れてください」)
  //   1. 結果の「相手はこう見えていた」(取れなかった・相手が取った打球の行)。パスが無く今週の無料も無い時は、相手の目線を最初の 1 秒だけ流して止め「続きは月パス・年パスで」
  //   2. 目線のリプレイ(相手・自分、対戦・試合・キャリア・ノック)は、パスが無くても週に 1 回だけ無料(この端末で数える・週は日本時間の月曜 0 時から)
  //   3. 月パスの初月(ストアの値段)の案内を、対戦の 3 試合目が終わった後に 1 回だけ(出したら二度と出さない・パスの人・初月の値引きが無い人には出さない)
  //   4. 結果の画面に「パスなら今日 +300 BP」の 1 行(パスの人・今日の分をもう受け取った人には出さない)
  //   5. VS の札で、相手が上位 100 人のグラブを付けていたら「上位100人のグラブ」と小さく(押すと試合の後にシーズンの品のその品を開く)
  //   自分から出す案内(3・4・5)は 1 回のプレイ(対戦 1 つ = 対戦の id)で 1 つだけ(promoSlot)。試合中は出さない。押した時の答え(1 の続き・パスの説明)は数に入れない。
  //   ブラウザ版(パスを買えない所 = passOffer が false)は 3・4 を出さず、1・2 の文は「月パス・年パスの人が見られます」だけ(「アプリ」の字は出さない)。
  //   数は端末だけに残す(r4walk.vsmon.promo: 出した数・押した数・パスの画面へ行った数。サーバーには送らない。試験は window.__vs.mon.promoStats())。?nomonet=1 で前の形
  monetOff() { return params.has('nomonet'); }
  // 日本時間の週(月曜 0 時から)の印
  weekKey(t = this.now()) { const d = J(t), dow = (d.getUTCDay() + 6) % 7; const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)); return `${m.getUTCFullYear()}-${m.getUTCMonth() + 1}-${m.getUTCDate()}`; }
  eyeWeekUsed() { const w = this.st.ew; return w && w.w === this.weekKey() ? +w.n || 0 : 0; }
  // 今週の無料の残り(パスの人は null)
  eyeFreeLeft() { if (this.pass()) return null; if (this.monetOff()) return 0; return Math.max(0, FREE_EYE_WEEK - this.eyeWeekUsed()); }
  // 目線のリプレイを開いてよいか(key = 何を見ているか。同じ物を見直す・相手と自分の目線を切り替えるのは 1 回と数える)。'pass' | 'free' | 'again' | false
  eyeTry(key) {
    if (this.pass()) return 'pass';
    if (key && this._eyeKey === key) return 'again';
    if (!this.eyeFreeLeft()) return false;
    this.st.ew = { w: this.weekKey(), n: this.eyeWeekUsed() + 1 }; this._eyeKey = key || 'x'; LS.set(K, this.st);
    this.stat('free', key && key.startsWith('rp:') ? 'self' : 'vs'); this.note('eye free ' + key);
    return 'free';
  }
  eyeOkKey(key) { return this.pass() || (!!key && this._eyeKey === key); }
  // 残りの回数の控えめな 1 行(パスの人は出さない)
  eyeFreeLine(cls = 'vsmFreeEye') {
    const n = this.eyeFreeLeft(); if (n == null || this.monetOff()) return '';
    return `<small class="${cls}">${n > 0 ? `目線のリプレイ: 今週の無料 あと${n}回` : '目線のリプレイ: 今週の無料は使いました(月曜にまた1回)'}</small>`;
  }
  // 1 回のプレイで自分から出す案内は 1 つ(同じ案内を同じプレイで出し直すのは良い = 結果の画面の描き直し)
  promoSlot(mid, kind) {
    if (!mid) return false;
    const P = this._promo && this._promo.mid === mid ? this._promo : (this._promo = { mid, kind: null });
    if (P.kind && P.kind !== kind) return false;
    if (!P.kind) { P.kind = kind; if (kind !== 'intro') this.stat('shown', kind); this.note(`promo ${kind} ${mid}`); }   // intro は札を出せた時に数える(introSheet)
    return true;
  }
  promoKind(mid) { return this._promo && this._promo.mid === mid ? this._promo.kind : null; }
  stat(what, kind) {
    try { const S = LS.get(K_PR, {}); const o = S[what] || (S[what] = {}); o[kind] = (+o[kind] || 0) + 1; LS.set(K_PR, S); } catch (e) { /* */ }
  }
  promoStats() { return LS.get(K_PR, {}); }
  openPassFrom(kind) { this.stat('pass', kind); this.openPass(); }
  // ---- 1. 結果の行の「相手はこう見えていた」: 取れなかった(ヒット・エラー)か、相手が取った(ファイン・アウト・ゲッツー)打球
  seenRow(r, k) { if (this.monetOff() || !r || r.bot || r.o === 'x') return false; const a = (r.myC || '')[k], b = (r.opC || '')[k]; return a === 'H' || a === 'E' || b === 'F' || b === 'O' || b === 'D'; }
  // 押した時: パス → 全部・今週の無料 → 全部(使う)・どちらも無い → 最初の 1 秒だけ(止めて続きの案内)
  seenOpen(k, btn, h) {
    const M = this.V.m; if (!M || M.bot) return;
    this.stat('tap', 'seen');
    const key = `${M.mid}:${k}`, ok = this.eyeTry(key);
    const note = ok === 'free' || (ok === 'again' && !this.pass()) ? '今週の無料の1回で見ています' : '';
    if (ok) { Pov.openFor(this.V, k, btn, { ...h, note }); return; }
    Pov.openFor(this.V, k, btn, { ...h, preview: 1, gate: (P) => this.previewGate(P), gateAct: (g) => this.previewAct(g) });
  }
  // 1 秒で止めた後の札(プレーヤーの中)。閉じるは大きいまま
  previewGate(P) {
    const offer = this.passOffer();
    this.stat('shown', 'preview');
    return `<p>続きは月パス・年パスで${offer ? '' : 'の人が見られます'}</p><small>${esc(this.eyeFreeLeft() === 0 ? '今週の無料の1回は使いました(月曜にまた1回見られます)' : '')}</small>`
      + `<div>${offer ? '<button type="button" data-g="pass">パスを見る</button>' : ''}<button type="button" data-g="close">閉じる</button></div>`;
  }
  previewAct(a) { if (a === 'pass') { this.stat('tap', 'preview'); try { Pov.player.close(); } catch (e) { /* */ } this.openPassFrom('preview'); } }
  // ---- 3. 月パスの初月の案内(対戦 3 試合目の後に 1 回だけ)
  introInfo() { try { const B = window.__bpStore, o = B && B.bppassOffer && B.bppassOffer(); return o && o.intro ? { ...o.intro, daily: o.daily, start: o.start } : null; } catch (e) { return null; } }
  gamesDone() { const R = this.V.rec || {}; return ['w', 'l', 'd', 'bw', 'bl', 'bd'].reduce((s, k) => s + (+R[k] || 0), 0); }
  introDue(r) { return !this.monetOff() && !!r && r.o !== 'x' && !this.st.i3 && this.passOffer() && !this.pass() && this.gamesDone() >= 3 && !!this.introInfo(); }
  // ---- 4. 「パスなら今日 +300 BP」
  todayGot() { try { const L = LS.get('bp.bppass.v1', null), d = new Date(); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return !!(L && L.days && L.days[k]); } catch (e) { return false; } }
  dayDue(r) { if (this.monetOff() || !r || r.o === 'x' || !this.passOffer() || this.pass() || this.todayGot()) return 0; try { const o = window.__bpStore.bppassOffer(); return o && +o.daily > 0 ? +o.daily : 0; } catch (e) { return 0; } }
  // 結果の画面で、この対戦に出す案内を決める(3 と 4 は同じプレイに 1 つ。5 を VS の札で出した対戦は出さない)
  resPromo(r) {
    if (!r || !r.mid) return null;
    const had = this.promoKind(r.mid); if (had && had !== 'intro' && had !== 'day') return null;
    if (had === 'intro' || (!had && this.introDue(r))) { if (this.promoSlot(r.mid, 'intro')) { this.introLater(r); return 'intro'; } }
    const n = this.dayDue(r); if (n && this.promoSlot(r.mid, 'day')) return { day: n };
    return null;
  }
  introLater(r) {
    if (this._i3T || this.st.i3) return;
    this._i3T = setTimeout(() => {
      this._i3T = null;
      const V = this.V;
      // 結果の画面のまま・ほかの札やリプレイが開いていない時だけ(出せなければ印は付けず、次の対戦の後に)
      if (V.state !== 'result' || !V.lastRes || V.lastRes.mid !== r.mid || this.sheetEl || Pov.player.on || (window.__app && window.__app.replay && window.__app.replay.on) || (V.rpBusy && V.rpBusy()) || !this.introDue(r)) { this.note('intro later skip'); return; }   // 12/7 rpfix1216 「プレーを見る」の図を開いている間も出さない
      this.st.i3 = Date.now(); LS.set(K, this.st);
      this.introSheet();
    }, 2900);   // 勝ちの演出(2.6 秒)の後
  }
  introSheet() {
    const I = this.introInfo(); if (!I) return;
    this.stat('shown', 'intro'); this.note('promo intro shown');
    this.sheet('BP 月パス', `<p class="vsmP">はじめての方は 初月 ${esc(I.price)}(2か月目から ${esc(I.after)} / 月)</p>
      <p class="vsmSub">入った日に ${(+I.start || 0).toLocaleString()} BP・毎日 ${+I.daily || 0} BP・対戦と試合の目線のリプレイ・打球の分析など。見た目と見るだけで、強さには効きません。1 か月ごとの自動更新です。初月の値引きは、はじめて加入する方だけです(ストアが決めます)。</p>
      <div class="vsmBtns vsmI3"><button type="button" class="vsmB gold" data-s="pass">月パスを見る</button><button type="button" class="vsmB" data-s="close">閉じる</button></div>`, (a) => {
      if (a === 'pass') { this.stat('tap', 'intro'); this.closeSheet(true); this.openPassFrom('intro'); }
    });
  }
  // 結果の画面の BP の下の 1 行(4)。3 を出す対戦・5 を出した対戦は何も出さない
  resultPromoHtml(r) {
    const p = this.resPromo(r); if (!p || !p.day) return '';
    return `<div class="vsmDay"><span>パスなら今日 +${p.day} BP</span><button type="button" data-mon="daypass">パスを見る</button></div>`;
  }
  // ---- 5. VS の札の「上位100人のグラブ」(相手の見た目が取れた時だけ・自分が持っていない時だけ)
  topGlHtml(M) {
    if (this.monetOff() || !M || M.bot || !M.opp || !M.opp.cos || M.opp.cos.gl !== 'gc_vtop') return '';
    const C = this.C(); if (!C || !C.get('gc_vtop') || C.owned('gc_vtop')) return '';
    if (!this.promoSlot(M.mid, 'top')) return '';
    return `<button type="button" class="vsmTopGl" data-topgl="1">上位100人のグラブ</button>`;
  }
  // 相手の見た目が後から届いた時(対戦中の読み)。札がまだ出ていれば足す
  topGlLate(M, el) {
    if (!el || !el.classList.contains('show') || el.querySelector('.vsmTopGl')) return;
    const h = this.topGlHtml(M); if (!h) return;
    const b = el.querySelector('.vsCard.op > b'); if (b) b.insertAdjacentHTML('afterend', h);
  }
  // 押した時: VS の札の間は試合が始まるので、試合の後(結果の画面)にシーズンの品のその品を開く
  topGlTap(btn) {
    this.stat('tap', 'top'); this._topGlGo = (this.V.m && this.V.m.mid) || '';
    if (btn) { btn.textContent = '試合のあとで品を開きます'; btn.disabled = true; }
  }
  topGlAfter() {
    const mid = this._topGlGo; if (!mid) return; this._topGlGo = '';
    if (!this.V.lastRes || this.V.lastRes.mid !== mid) return;   // その対戦の結果の時だけ(抜けた時は開かない)
    setTimeout(() => { if (this.V.state === 'result' && !this.sheetEl && !Pov.player.on && !(this.V.rpBusy && this.V.rpBusy())) this.shopSheet('gc_vtop'); }, 900);   // 12/7 rpfix1216
  }

  // ================================================================ 小さな札(シート)
  sheet(title, html, onAct) {
    this.closeSheet(true);
    const el = document.createElement('div'); el.className = 'vsmWrap';
    el.innerHTML = `<div class="vsmBox" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="vsmTop"><h2>${esc(title)}</h2><button type="button" class="vsmX" data-s="close" aria-label="閉じる">閉じる</button></div><div class="vsmIn">${html}</div></div>`;
    for (const ev of ['touchstart', 'mousedown', 'pointerdown', 'wheel', 'keyup', 'keypress']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.closeSheet(); });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === el) { this.closeSheet(); return; }
      const b = e.target.closest('[data-s]'); if (!b) return;
      if (b.dataset.s === 'close') { this.closeSheet(); return; }
      if (b.dataset.s === 'dl') return;   // 保存は a の download のまま
      if (onAct) onAct(b.dataset.s, el, b);
    });
    document.body.append(el); this.sheetEl = el;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ }
  }
  closeSheet(now) { const el = this.sheetEl; if (!el) return; this.sheetEl = null; const v = el.querySelector('video'); if (v) { try { v.pause(); } catch (e) { /* */ } } if (now) el.remove(); else { el.classList.add('out'); setTimeout(() => el.remove(), 200); } }
  isOpen() { return !!this.sheetEl; }
}
