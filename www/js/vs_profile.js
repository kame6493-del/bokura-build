// 12/2 オンライン対戦のプロフィールカード(持ち主「オンラインはプロフィールを見に行けるようにしてプロフィールカードとか作れるようにして自己紹介とかありで」
//   「どこのポジションを何回やったかとか通算で出るように」「累計UZRランキングとかオンラインは入れて」「プロフィールを見れるようにするとか 各個人の」
//   「ランキング乗っている人のプロフィールとか良い感じに見れるような感じにして」)。
//  - 開き方: 対戦のランキング(勝ち越し・累計 UZR)の行のどこを押しても・VS の札の相手・結果の画面の相手の名前・対戦の画面の「プロフィール」(自分)。
//  - カードの中で左右に送る(スワイプか「前の人・次の人」)と、ランキングの前後の人へ。通報・隠すは下の小さな「…」の中(js/ugc_report.js)。
//  - 中身: 順位・主な位置・着せ替えの枠と称号(上に大きく)、名前、自己紹介(40 字まで)、通算(勝・敗・分・勝率・今の連勝・一番長い連勝・勝ち越し・累計 UZR・1 試合あたり・順位)、
//    守った位置ごとの通算(試合・勝敗・UZR)、着せ替え。隠した人は名前を「対戦相手」にして、自己紹介と着せ替えを出さない。
// 置き場所(Realtime Database。ルールの案は docs/rtdb_rules_vsprof_1202.json。本番に出るまでは読み書きとも断られ、位置ごとと自己紹介は「準備中」):
//   bokura_vs/v1/p/{uid}/s  位置ごとの通算 { lm: 最後に足した対戦の id, t, kb: 一番長い連勝, ps: { 1B: { g, w, l, d, u }, …7 つ } }(u は UZR の合計 ×100)
//                           足すのは対戦がランキングに入った時(r/{uid} の lm と同じ対戦)だけ、1 試合に 1。初めての時だけ端末の記録から入れる(ランキングの数を超えない範囲)
//   bokura_vs/v1/p/{uid}/b  自己紹介 { s: 40 字まで, t }
// 12/5 rankpos1205: 本番のルール(docs/rtdb_rules_live_after_pv_1205.json)は p/{uid} に hl しか無く、s・b の書き込みは断られていた(読むのは通る)ので、
//   他人の守った位置が「まだ記録がありません」になっていた。s を足すルールの案は docs/rtdb_rules_proposal_rankpos_1205.json。
//   この版から: 自分の s が無ければ対戦の画面を開いた時に端末の記録から作る(seedStats)・他人の s が無い時は分かる範囲(あなたとの対戦・試合数)を出す
//  端末: r4walk.vs.v1 の ps(位置ごと。ボット戦・無効試合は数えない)・psv(前の記録 hist から足し終えた印)・bio・bioS(送れた印)
import * as Ugc from './ugc_report.js?v=1201rp';
import { bioCheck, bioShow, BIO_MAX, BIO_DEFAULT } from './ranking.js?v=1213uzr2';

export const POS7 = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const POS_S = { '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '左', CF: '中', RF: '右' };
const POS_L = { '1B': '一塁手', '2B': '二塁手', '3B': '三塁手', SS: '遊撃手', LF: '左翼手', CF: '中堅手', RF: '右翼手' };
const FXY = { '1B': [90, 58], '2B': [73, 41], SS: [47, 41], '3B': [30, 58], LF: [22, 21], CF: [60, 11], RF: [98, 21] };   // 小さな守備の図の位置
const TOP_N = 20, READ_N = 100, CACHE_MS = 30000, BIO_GAP_MS = 10500;
const IMPERSONATE = /(運営|公式|管理人|管理者|スタッフ|ゆるすたじお|ユルスタジオ|yuru|official|admin|staff|モデレーター|サポート)/i;   // online.js の nameOk と同じ考え
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uzTxt = (n) => (n >= 0 ? '+' : '−') + (Math.abs(n) / 100).toFixed(2);
const num = (v) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ 位置ごとの数
export function emptyPs() { const o = {}; for (const p of POS7) o[p] = { g: 0, w: 0, l: 0, d: 0, u: 0 }; return o; }
export function normPs(j) {
  const o = emptyPs();
  if (j && typeof j === 'object') for (const p of POS7) { const x = j[p]; if (x && typeof x === 'object') for (const k of ['g', 'w', 'l', 'd', 'u']) { const v = num(x[k]); if (v != null) o[p][k] = Math.round(v); } }
  return o;
}
export function addPs(ps, pos, o, a) {
  if (!ps || !POS7.includes(pos)) return false;
  const k = o === 'w' ? 'w' : o === 'd' ? 'd' : 'l', x = ps[pos] || (ps[pos] = { g: 0, w: 0, l: 0, d: 0, u: 0 });
  x.g++; x[k]++; x.u += Math.round(+a || 0);
  return true;
}
export const psSum = (ps, k) => POS7.reduce((s, p) => s + ((ps && ps[p] && +ps[p][k]) || 0), 0);
export function mainPos(ps) {
  let best = null;
  for (const p of POS7) { const x = ps && ps[p]; if (x && x.g > 0 && (!best || x.g > ps[best].g || (x.g === ps[best].g && x.u > ps[best].u))) best = p; }
  return best;
}
// これまでの対戦(端末の rec.hist。新しい順に 30 件まで)のうち、位置が残っている人との対戦を足す(1 回だけ)。
//   確定待ちの対戦は足さない(ランキングに入った時に足す)。勝ち・負け・分けの数はランキングの数(rec.rk)を超えない
export function backfill(R) {
  if (!R || R.psv) return false;
  // 12/2 夜 対戦を一度も遊んでいない人は書かない(起動しただけで r4walk.vs.v1 ができると、tutorial.js が「遊んだことがある人」と見てチュートリアルを出さなかった)
  if (!(R.hist || []).length && !R.w && !R.l && !R.d && !(R.pend || []).length) { R.ps = R.ps || emptyPs(); R.psv = 1; return false; }
  const ps = emptyPs(), pendT = (R.pend || []).map((p) => +p.t || 0);
  const cap = { w: (R.rk && R.rk.w) || 0, l: (R.rk && R.rk.l) || 0, d: (R.rk && R.rk.d) || 0 }, got = { w: 0, l: 0, d: 0 };
  for (const h of R.hist || []) {
    if (!h || h.bot || !POS7.includes(h.pos) || !(h.o in got)) continue;
    if (pendT.some((t) => Math.abs(t - (+h.t || 0)) < 120000)) continue;
    if (got[h.o] >= cap[h.o]) continue;
    got[h.o]++; addPs(ps, h.pos, h.o, h.drop ? 0 : h.a);
  }
  R.ps = ps; R.psv = 1;
  return true;
}
// 12/5 rankpos1205 端末の位置ごとの数を、ランキングの行(r)の数に収まるまで削る(ルールの「初めて作る時」の決まりに合わせる)。
//   試合・勝・負・分の合計が r を超えない・UZR の合計が r の uz と「残りの試合 × 15.00」の幅の中。削るのは試合の多い位置から 1 試合ずつ(UZR はその位置の 1 試合あたりで引く)
export function fitPs(src, row) {
  const ps = normPs(src);
  if (!row || num(row.g) == null || num(row.uz) == null) return ps;
  const G = +row.g, cap = { w: +row.w || 0, l: +row.l || 0, d: +row.d || 0 }, UZ = +row.uz;
  for (let n = 0; n < 100000; n++) {
    const g = psSum(ps, 'g'); if (g <= 0) break;
    const over = ['w', 'l', 'd'].find((k) => psSum(ps, k) > cap[k]);
    const uOk = Math.abs(psSum(ps, 'u') - UZ) <= 1500 * (G - g);
    if (g <= G && !over && uOk) break;
    const k = over || ['w', 'l', 'd'].reduce((b, x) => (psSum(ps, x) > psSum(ps, b) ? x : b), 'w');
    let p = null; for (const q of POS7) if (ps[q][k] > 0 && (!p || ps[q].g > ps[p].g)) p = q;
    if (!p) break;
    const x = ps[p], du = Math.round(x.u / x.g);
    x.g--; x[k]--; x.u -= du; if (!x.g) x.u = 0;
  }
  return ps;
}
// 12/5 rankpos1205 その人の位置ごとの通算がまだサーバーに無い時、この端末の対戦の記録(js/vs_mon.js の r4walk.vsmon.mt。新しい 15 試合)から、
//   その人と自分の対戦だけを数える(人どうしの対戦は 2 人とも同じ位置を守る。勝ち負けは相手の側から見て逆。無効試合は数えない)
export function psFromMatches(list, uid) {
  const ps = emptyPs(); let n = 0;
  for (const r of list || []) {
    if (!r || !uid || r.ou !== uid || !POS7.includes(r.pos) || !['w', 'l', 'd'].includes(r.o)) continue;
    const u = (r.oz || []).reduce((s, x) => s + (+x || 0), 0);
    addPs(ps, r.pos, r.o === 'w' ? 'l' : r.o === 'l' ? 'w' : 'd', u); n++;
  }
  return n ? ps : null;
}
// 自己紹介を書く時の確かめ(ranking.js の bioCheck + 名前と同じ「なりすまし・数字の並び」)。{ ok, text } か { ok: false, why }
export function bioOk(v) {
  const r = bioCheck(v);
  if (!r.ok) return { ok: false, why: { long: `${BIO_MAX}字までです`, url: 'URL・メール・@ は書けません', personal: '電話番号・SNS の ID・住所などは書けません', bad: 'その言葉は使えません' }[r.why] || '書けない言葉があります' };
  const t = r.text, n = t.normalize('NFKC');
  if (t.length > BIO_MAX) return { ok: false, why: `${BIO_MAX}字までです` };
  if (/\d{4,}/.test(n.replace(/[\s-]/g, ''))) return { ok: false, why: '数字の並び(電話番号など)は書けません' };
  if (IMPERSONATE.test(n.replace(/\s/g, ''))) return { ok: false, why: '運営・公式などと まぎらわしい言葉は書けません' };
  return { ok: true, text: t };
}

// ランキングの並べ方(勝ち越し: 勝ち越し → 勝ち → 負けの少ない順 / 累計 UZR: UZR → 試合数)
export function sortRows(list, kind) {
  const L = list.filter((e) => e && e.uid && (kind === 'uz' ? num(e.uz) != null && +e.g > 0 : num(e.s) != null));
  return kind === 'uz' ? L.sort((a, b) => b.uz - a.uz || b.g - a.g || String(a.uid).localeCompare(String(b.uid)))
    : L.sort((a, b) => b.s - a.s || b.w - a.w || a.l - b.l || String(a.uid).localeCompare(String(b.uid)));
}

// ------------------------------------------------------------ 本体(versus.js の Versus が 1 つ持つ)
// H: { cosOf, cosLook, myCos, OPP_HIDDEN, save() }
export class VsProfile {
  constructor(V, H) {
    this.V = V; this.H = H;
    this.cache = new Map(); this.boards = {}; this.full = null;
    this.el = null; this.list = []; this.i = 0; this.ctx = ''; this.edit = false; this.msg = ''; this.stats = { p: 0, pDenied: 0, s: 0, sDenied: 0, b: 0, bDenied: 0 };
    if (backfill(V.rec)) H.save();
  }
  get net() { return this.V.net; }
  get rec() { return this.V.rec; }
  note(s) { try { this.V.note('prof ' + s); } catch (e) { /* */ } }

  // ---------------------------------------------- ランキング(勝ち越し 's' ・累計 UZR 'uz')
  // 上位 100 を読んで覚える(30 秒)。累計 UZR の並べ替え(orderBy uz)はルールに uz の索引が無いと断られる(400)ので、その時は全員を読んで手元で並べる
  async allRows() {
    if (this.full && Date.now() - this.full.at < CACHE_MS) return this.full.j;
    const j = await this.net.req('r', 'GET');
    this.full = { j: j || {}, at: Date.now() };
    return this.full.j;
  }
  async board(kind, force) {
    const c = this.boards[kind]; if (c && !force && Date.now() - c.at < CACHE_MS) return c;
    let all = null, why = '';
    try {
      let j;
      try { j = await this.net.req('r', 'GET', undefined, `&orderBy="${kind}"&limitToLast=${READ_N}`); }
      catch (e) { if (kind !== 'uz' || e.status !== 400) throw e; j = await this.allRows(); this.noIdx = true; this.note('uz index none'); }
      all = sortRows(Object.entries(j || {}).map(([uid, e]) => ({ ...(e && typeof e === 'object' ? e : {}), uid })), kind).slice(0, READ_N);
    } catch (e) { why = e.code === 'denied' || e.status === 400 ? 'ランキングは準備中です' : 'つながりませんでした'; }
    const out = { kind, all, rows: all ? all.slice(0, TOP_N) : null, why, at: Date.now() };
    if (all) this.boards[kind] = out;
    return out;
  }
  // その人の順位(上位 100 に無ければ、その人の数より上の人を数える)。数えられなければ null
  async rankOf(uid, kind, row) {
    if (!uid) return null;
    const B = await this.board(kind);
    if (B.all) { const k = B.all.findIndex((e) => e.uid === uid); if (k >= 0) return k + 1; if (B.all.length < READ_N) return null; }
    const v = row ? num(row[kind]) : null; if (v == null || (kind === 'uz' && !(+row.g > 0))) return null;
    try {
      let j;
      try { j = await this.net.req('r', 'GET', undefined, `&orderBy="${kind}"&startAt=${v}`); }
      catch (e) { if (e.status !== 400) throw e; j = await this.allRows(); }
      const L = sortRows(Object.entries(j || {}).map(([u, e]) => ({ ...(e && typeof e === 'object' ? e : {}), uid: u })), kind);
      const k = L.findIndex((e) => e.uid === uid); return k >= 0 ? k + 1 : null;
    } catch (e) { return null; }
  }
  // 自分の順位(ランキングの画面の下の 1 行)
  async myRank(kind) {
    const me = this.net.uid(); if (!me) return null;
    let row = null; try { row = await this.net.req(`r/${me}`, 'GET'); } catch (e) { return null; }
    if (!row || typeof row !== 'object') return null;
    return { rank: await this.rankOf(me, kind, row), row };
  }

  // ---------------------------------------------- 数える(versus.js の _sendRank から。ランキングに入った対戦だけ)
  countLocal(pos, o, a) {
    const R = this.rec; if (!R.ps) R.ps = emptyPs(); R.psv = 1;
    return addPs(R.ps, pos, o, a);
  }
  // サーバーの p/{自分}/s に 1 つ足す。row: 書いたばかりのランキングの行 { w, l, d, uz, g, k }(k はルールに無い時 null)
  async pushStats(mid, pos, o, a, row) {
    if (!POS7.includes(pos) || !mid) return 'skip';
    const uid = this.net.uid(); if (!uid) return 'skip';
    let cur;
    try { cur = await this.net.req(`p/${uid}/s`, 'GET'); }
    catch (e) { if (e.code === 'denied') { this.stats.sDenied++; this.note('s denied (rules)'); return 'prep'; } return 'offline'; }
    let body;
    if (cur && typeof cur === 'object' && cur.ps) {
      if (cur.lm === mid) return 'ok';
      const ps = normPs(cur.ps); addPs(ps, pos, o, a);
      const kb0 = Math.max(0, +cur.kb || 0), rk = row && num(row.k) != null ? +row.k : null;
      body = { lm: mid, t: { '.sv': 'timestamp' }, kb: rk != null ? Math.max(rk, kb0) : Math.min(Math.max(kb0, +this.rec.kb || 0), Math.max(kb0, +row.w || 0)), ps };   // 連勝の k がルールに無い時は端末の一番長い連勝(勝ちの数まで)
    } else {
      // 初めて: 端末の記録(この対戦も入っている)から。ランキングの数を超える時はこの対戦だけ
      if (!row || num(row.g) == null) return 'skip';
      let ps = normPs(this.rec.ps);
      const G = +row.g, okSeed = (q) => { const g = psSum(q, 'g'), u = psSum(q, 'u'); return g >= 1 && g <= G && psSum(q, 'w') <= row.w && psSum(q, 'l') <= row.l && psSum(q, 'd') <= row.d && Math.abs(u - (+row.uz || 0)) <= 1500 * (G - g); };
      if (!okSeed(ps)) ps = fitPs(ps, row);   // 12/5 rankpos1205 収まるまで削る(前はこの対戦だけにしていた)
      if (!okSeed(ps)) { ps = emptyPs(); addPs(ps, pos, o, a); }
      const rk = num(row.k) != null ? +row.k : 0;
      body = { lm: mid, t: { '.sv': 'timestamp' }, kb: Math.min(+row.w || 0, Math.max(rk, +this.rec.kb || 0)), ps };
    }
    try { await this.net.req(`p/${uid}/s`, 'PUT', body); this.stats.s++; this.cache.delete(uid); return 'ok'; }
    catch (e) { if (e.code === 'denied') this.stats.sDenied++; this.note('s put ' + (e.code || e.message)); return e.code || 'err'; }
  }
  resetStats() {
    const R = this.rec; R.ps = emptyPs(); R.psv = 1;
    const uid = this.net.uid(); if (uid) this.net.req(`p/${uid}/s`, 'DELETE').catch(() => {});
    this.cache.delete(uid);
  }
  // 自己紹介を送る(空なら消す)。ルールが出る前は断られるので、端末に残して次に対戦の画面を開いた時に送り直す
  async pushBio() {
    const R = this.rec; if (R.bio == null || R.bioS) return 'none';
    const uid = this.net.uid() || await this.net.auth().then((a) => a && a.uid).catch(() => null); if (!uid) return 'offline';
    const gap = BIO_GAP_MS - (Date.now() - (this._bioT || 0)); if (gap > 0) await sleep(gap);
    this._bioT = Date.now();
    try {
      if (R.bio) await this.net.req(`p/${uid}/b`, 'PUT', { s: R.bio, t: { '.sv': 'timestamp' } }); else await this.net.req(`p/${uid}/b`, 'DELETE');
      R.bioS = 1; this.H.save(); this.stats.b++; this.cache.delete(uid); return 'ok';
    } catch (e) { if (e.code === 'denied') this.stats.bDenied++; this.note('bio ' + (e.code || e.message)); return e.code === 'denied' ? 'prep' : 'offline'; }
  }
  sync() {
    if (this.rec.bio != null && !this.rec.bioS && !this._syncing) { this._syncing = true; this.pushBio().finally(() => { this._syncing = false; }); }
    // 断られた・つながらなかった時は 10 分あけて次に対戦の画面を開いた時にもう一度(ルールが後から出ても起動し直さずに届く)
    if (!this._seedDone && Date.now() - (this._seedT || 0) > 600000) { this._seedT = Date.now(); setTimeout(() => this.seedStats().then((x) => { this.note('seed ' + x); if (['ok', 'have', 'none', 'norow'].includes(x)) this._seedDone = true; }).catch(() => {}), 1500); }
  }
  // 12/5 rankpos1205 持ち主「ランキングで守った位置がまだ記録がありませんと言った感じで他人の見れない」:
  //   サーバーに自分の位置ごとの通算(p/{自分}/s)がまだ無ければ、次の対戦を待たずに端末の記録から作る(起動して対戦の画面を開いた時に 1 回)。
  //   lm は今のランキングの行 r/{自分} の lm、数はその行に収まるように削る(ルールの「初めて作る時」と同じ決まり)。ルールが出ていない間は断られるだけ
  async seedStats() {
    const uid = this.net.uid(); if (!uid) return 'skip';
    const R = this.rec; if (!R.ps || psSum(R.ps, 'g') < 1) return 'none';
    let cur, row;
    try { [cur, row] = await Promise.all([this.net.req(`p/${uid}/s`, 'GET'), this.net.req(`r/${uid}`, 'GET')]); }
    catch (e) { if (e.code === 'denied') { this.stats.sDenied++; return 'prep'; } return 'offline'; }
    if (cur && typeof cur === 'object' && cur.ps) return 'have';
    if (!row || typeof row !== 'object' || typeof row.lm !== 'string' || num(row.g) == null || num(row.uz) == null) return 'norow';
    const ps = fitPs(R.ps, row); if (psSum(ps, 'g') < 1) return 'none';
    const rk = num(row.k) != null ? +row.k : 0;
    const body = { lm: row.lm, t: { '.sv': 'timestamp' }, kb: Math.min(+row.w || 0, Math.max(rk, +R.kb || 0)), ps };
    try { await this.net.req(`p/${uid}/s`, 'PUT', body); this.stats.s++; this.cache.delete(uid); return 'ok'; }
    catch (e) { if (e.code === 'denied') this.stats.sDenied++; return e.code || 'err'; }
  }

  // ---------------------------------------------- カード
  isOpen() { return !!(this.el && this.el.isConnected && !this.el.classList.contains('out')); }
  // list: [{ uid, n, row, cos, me }]、i: 最初に出す人、o: { ctx: 's' | 'uz' | 'opp' | 'me' }
  open(list, i = 0, o = {}) {
    if (!list || !list.length) return;
    this.list = list; this.i = Math.max(0, Math.min(list.length - 1, i)); this.ctx = o.ctx || ''; this.edit = false; this.msg = '';
    this.mount();
    this.paint(0);
    this.load(this.cur());
  }
  cur() { return this.list[this.i]; }
  close(now) {
    const el = this.el; if (!el) return;
    if (this._escH) { removeEventListener('keydown', this._escH, true); this._escH = null; }
    this.el = null;
    if (now) { el.remove(); return; }
    el.classList.add('out'); setTimeout(() => el.remove(), 240);
  }
  closeIf(ctx) { if (this.el && this.ctx === ctx) this.close(true); }
  mount() {
    if (this.el && this.el.isConnected) return;
    const el = document.createElement('div'); el.id = 'vsProf'; el.className = 'vpWrap';
    el.innerHTML = '<div class="vpBox" role="dialog" aria-modal="true" aria-label="プロフィール"><div class="vpIn"></div><div class="vpBar"></div></div>';
    const stop = (e) => e.stopPropagation();
    for (const ev of ['touchstart', 'mousedown', 'wheel', 'keyup', 'keypress']) el.addEventListener(ev, stop, { passive: true });
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.target && e.target.tagName === 'TEXTAREA' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.saveBio(); } });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === el) { this.close(); return; }   // 外を押したら閉じる
      const b = e.target.closest('button'); if (b && b.dataset.p) this.act(b.dataset.p, b);
    });
    // 左右に送る(スワイプ)
    let sx = 0, sy = 0, st = 0, on = false;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('textarea,button')) return; on = true; sx = e.clientX; sy = e.clientY; st = Date.now(); }, { passive: true });
    el.addEventListener('pointerup', (e) => {
      if (!on) return; on = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (this.list.length > 1 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - st < 900 && !this.edit) this.go(dx < 0 ? 1 : -1);
    }, { passive: true });
    el.addEventListener('pointercancel', () => { on = false; }, { passive: true });
    this._escH = (e) => {
      if (!this.isOpen() || Ugc.isOpen()) return;
      if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); if (this.edit) { this.edit = false; this.paint(0); } else this.close(); }
      else if (!this.edit && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) { e.stopPropagation(); e.preventDefault(); this.go(e.code === 'ArrowRight' ? 1 : -1); }
    };
    addEventListener('keydown', this._escH, true);
    document.body.appendChild(el);
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ }
    this.el = el;
  }
  go(d) {
    const j = this.i + d; if (j < 0 || j >= this.list.length) return;
    this.i = j; this.edit = false; this.msg = '';
    this.paint(d);
    this.load(this.cur());
    const n = this.list[j + d]; if (n) setTimeout(() => this.load(n), 300);   // 次の人も先に読んでおく
  }
  act(a, btn) {
    const it = this.cur();
    if (a.startsWith('m_') && this.V.mon) { this.V.mon.profAct(a, it, btn); return; }   // 12/2 夜 今月のシーズン・挑戦状・好プレー(js/vs_mon.js)
    if (a === 'close') { this.close(); return; }
    if (a === 'prev') { this.go(-1); return; }
    if (a === 'next') { this.go(1); return; }
    if (a === 'bio') { this.edit = true; this.msg = ''; this.paint(0); const t = this.el && this.el.querySelector('textarea'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } return; }
    if (a === 'biocancel') { this.edit = false; this.msg = ''; this.paint(0); return; }
    if (a === 'biosave') { this.saveBio(); return; }
    if (a === 'more' && it && !it.me) {
      const c = this.cache.get(it.uid) || {}, bio = c.p && c.p.b && typeof c.p.b.s === 'string' ? c.p.b.s : '';
      Ugc.openActions({ uid: it.uid, name: this.nameOf(it, c, false), hiddenName: this.H.OPP_HIDDEN, k: 'vs', x: this.ctx === 'opp' ? 'm' : 'r', bio, reasons: ['name', 'bio', 'fake', 'other'],
        what: '対戦のランキング・結果・プロフィールでこの人の名前を「対戦相手」と出し、自己紹介を出しません(球場の選手・チャットも隠します)。', onChange: () => { this.paint(0); try { this.V.ugcAfter(); } catch (e) { /* */ } }, ...this.V.ugcOpt() });
    }
  }
  saveBio() {
    const t = this.el && this.el.querySelector('textarea'); if (!t) return;
    const r = bioOk(t.value);
    if (!r.ok) { this.msg = r.why; const m = this.el.querySelector('.vpEdMsg'); if (m) { m.textContent = r.why; m.className = 'vpEdMsg bad'; } t.focus(); return; }
    const R = this.rec; R.bio = r.text; R.bioS = 0; this.H.save();
    this.edit = false; this.msg = '自己紹介を保存しました'; this.paint(0);
    this.pushBio().then((x) => { if (!this.isOpen() || !this.cur() || !this.cur().me) return; this.msg = x === 'ok' ? '自己紹介を保存しました' : x === 'prep' ? '保存しました。ほかの人に見えるのは準備ができてからです' : '保存しました。つながった時に送ります'; this.paint(0); });
  }
  // サーバーから読む(r・p・順位)。読んでいる間は形だけの札
  async load(it) {
    if (!it || !it.uid) return;
    const old = this.cache.get(it.uid); if (old && (old.loading || Date.now() - old.at < CACHE_MS)) return;
    const c = { at: Date.now(), loading: true, r: it.row || (old && old.r) || null, p: null, pWhy: '', rk: { s: null, uz: null } };
    this.cache.set(it.uid, c);
    if (this.cur() === it) this.paint(0);
    const meUid = this.net.uid();
    const [r1, r2] = await Promise.allSettled([this.net.req(`r/${it.uid}`, 'GET'), it.me ? Promise.resolve(null) : this.net.req(`p/${it.uid}`, 'GET')]);
    if (r1.status === 'fulfilled' && r1.value && typeof r1.value === 'object') c.r = r1.value;
    if (!it.me) {
      this.stats.p++;
      if (r2.status === 'fulfilled') c.p = r2.value && typeof r2.value === 'object' ? r2.value : {};
      else { c.pWhy = r2.reason && r2.reason.code === 'denied' ? 'prep' : 'net'; if (c.pWhy === 'prep') this.stats.pDenied++; }
    }
    const [k1, k2] = await Promise.all([this.rankOf(it.uid, 's', c.r), this.rankOf(it.uid, 'uz', c.r)]);
    c.rk = { s: k1, uz: k2 }; c.loading = false; c.at = Date.now();
    if (it.me && meUid) this.V._myRank = k1 || this.V._myRank;
    if (this.isOpen() && this.cur() === it) this.paint(0);
  }
  nameOf(it, c, hid) {
    if (hid) return this.H.OPP_HIDDEN;
    if (it.me) return this.V.name();
    const n = (c && c.r && c.r.n) || it.n || '';
    try { return this.V.cleanOpp(n); } catch (e) { return String(n).slice(0, 8); }
  }
  paint(dir) {
    const el = this.el; if (!el) return;
    const it = this.cur(); if (!it) return;
    const inn = el.querySelector('.vpIn'), bar = el.querySelector('.vpBar');
    inn.innerHTML = this.cardHtml(it);
    if (dir) { inn.classList.remove('vpL', 'vpR'); void inn.offsetWidth; inn.classList.add(dir > 0 ? 'vpR' : 'vpL'); }
    const n = this.list.length;
    bar.innerHTML = (n > 1 ? `<div class="vpNav"><button type="button" data-p="prev"${this.i > 0 ? '' : ' disabled'} aria-label="前の人">‹ 前の人</button><span>${this.i + 1} / ${n}</span><button type="button" data-p="next"${this.i < n - 1 ? '' : ' disabled'} aria-label="次の人">次の人 ›</button></div>` : '')
      + `<div class="vpFoot">${it.me ? '<span></span>' : '<button type="button" class="vpMore" data-p="more" aria-label="通報する・隠す">…</button>'}<button type="button" class="vpClose" data-p="close">閉じる</button></div>`;
    if (this.edit) {
      const t = inn.querySelector('textarea'), cnt = inn.querySelector('.vpEdN');
      if (t && cnt) { const upd = () => { const k = t.value.length; cnt.textContent = `${k} / ${BIO_MAX}`; cnt.classList.toggle('over', k > BIO_MAX); }; t.addEventListener('input', upd); upd(); }
    }
  }
  myRow(c) {
    const R = this.rec, K = R.rk || { w: 0, l: 0, d: 0 };
    return { w: K.w, l: K.l, d: K.d, s: K.w - K.l, uz: R.uz || 0, g: R.ug || 0, k: R.ks || 0, ...(c && c.r ? { n: c.r.n } : {}) };
  }
  cardHtml(it) {
    const H = this.H, me = !!it.me, c = this.cache.get(it.uid) || {}, hid = !me && Ugc.isHidden(it.uid);
    const loading = !c.at || !!c.loading;
    const r = me ? this.myRow(c) : (c.r || it.row || null);
    const cos = hid ? {} : me ? H.myCos() : (() => { const a = H.cosOf(r || {}); return Object.keys(a).length ? a : H.cosOf(it.cos || {}); })();
    const L = H.cosLook(cos), u = L.uni ? L.uni.split(',') : null;
    const name = this.nameOf(it, c, hid);
    // 位置ごと・一番長い連勝・自己紹介
    const sObj = !me && c.p && c.p.s && typeof c.p.s === 'object' ? c.p.s : null;
    const ps = me ? normPs(this.rec.ps) : sObj ? normPs(sObj.ps) : null;
    const psState = me ? 'ok' : c.pWhy === 'prep' ? 'prep' : sObj ? 'ok' : loading ? 'load' : c.pWhy ? 'net' : 'none';
    const kb = me ? (+this.rec.kb || 0) : sObj ? Math.max(+sObj.kb || 0, (r && +r.k) || 0) : null;
    const mp = ps ? mainPos(ps) : null;
    const sk = (w, h = 14) => `<i class="vpSk" style="width:${w};height:${h}px"></i>`;
    // ---- 上: 順位・主な位置・枠・称号
    const rk = me ? { s: c.rk ? c.rk.s : null, uz: c.rk ? c.rk.uz : null } : (c.rk || { s: null, uz: null });
    if (!me && this.ctx === 's' && rk.s == null && it.k != null) rk.s = it.k + 1;
    if (!me && this.ctx === 'uz' && rk.uz == null && it.k != null) rk.uz = it.k + 1;
    const first = this.ctx === 'uz' ? 'uz' : 's', second = first === 's' ? 'uz' : 's', lab = { s: '勝ち越し', uz: '累計UZR' };
    const rkBig = (k) => (rk[k] ? `<b>${rk[k]}</b><small>位</small>` : loading ? sk('2.6em', 30) : '<b class="na">-</b>');
    const medal = rk[first] && rk[first] <= 3 ? ` m${rk[first]}` : '';
    const top = `<div class="vpTop">
      <div class="vpRk${medal}"><span class="lab">${lab[first]}</span><div class="big">${rkBig(first)}</div><span class="sub">${lab[second]} ${rk[second] ? `${rk[second]}位` : loading ? '…' : '-'}</span></div>
      <div class="vpMp">${this.fieldSvg(ps, mp)}<div class="mpT"><span class="lab">主な位置</span>${mp ? `<b>${POS_S[mp]}</b><small>${POS_L[mp]}・${ps[mp].g}試合</small>` : psState === 'prep' ? '<b class="na">?</b><small>準備中</small>' : psState === 'load' ? sk('3em', 26) : `<b class="na">-</b><small>${me ? 'まだありません' : '記録待ち'}</small>`}</div></div>
    </div>`;
    const ttl = L.ttl ? `<div class="vpTtl ${L.tc}">${esc(L.ttl)}</div>` : '';
    const nm = `<div class="vpNm"><small>${me ? 'あなた' : this.ctx === 'opp' ? '対戦相手' : 'プレイヤー'}</small><b>${u ? `<span class="vsUni" style="--uni:${u[0]};--uni2:${u[1] || u[0]}"></span>` : ''}${L.crown && !hid ? '<i class="vsmCrown" aria-label="1位"></i>' : ''}${esc(name)}</b></div>`;
    // ---- 自己紹介
    let bio;
    if (me && this.edit) {
      bio = `<div class="vpBio ed"><span class="lab">自己紹介</span><textarea maxlength="${BIO_MAX + 10}" rows="2" placeholder="${esc(BIO_DEFAULT)}" aria-label="自己紹介">${esc(this.rec.bio || '')}</textarea>
        <div class="vpEdRow"><span class="vpEdMsg${this.msg ? ' bad' : ''}">${esc(this.msg)}</span><small class="vpEdN">0 / ${BIO_MAX}</small></div>
        <small class="vpRule">${BIO_MAX}字まで。URL・電話番号・なりすまし・汚い言葉は書けません。空にすると「${esc(BIO_DEFAULT)}」</small>
        <div class="vpEdBtns"><button type="button" class="vpB gray" data-p="biocancel">やめる</button><button type="button" class="vpB gold" data-p="biosave">決める</button></div></div>`;
    } else if (me) {
      const t = this.rec.bio ? (bioShow(this.rec.bio) || BIO_DEFAULT) : BIO_DEFAULT;
      bio = `<div class="vpBio me"><span class="lab">自己紹介</span><p class="${this.rec.bio ? '' : 'def'}">${esc(t)}</p><button type="button" class="vpB gold sm" data-p="bio">${this.rec.bio ? '直す' : '書く'}</button>`
        + (this.msg ? `<small class="vpOk">${esc(this.msg)}</small>` : this.rec.bio != null && !this.rec.bioS ? '<small class="vpWait">ほかの人に見えるのは準備ができてからです</small>' : '') + '</div>';
    } else if (hid) bio = '<div class="vpBio"><span class="lab">自己紹介</span><p class="def">隠している人の自己紹介は出しません</p></div>';
    else if (psState === 'prep') bio = '<div class="vpBio"><span class="lab">自己紹介</span><p class="def">自己紹介は準備中です</p></div>';
    else if (loading && !c.p) bio = `<div class="vpBio"><span class="lab">自己紹介</span><p>${sk('90%')}${sk('60%')}</p></div>`;
    else { const b = c.p && c.p.b && typeof c.p.b.s === 'string' ? bioShow(c.p.b.s) : null; bio = `<div class="vpBio"><span class="lab">自己紹介</span><p class="${b ? '' : 'def'}">${esc(b || BIO_DEFAULT)}</p></div>`; }
    // ---- 通算
    let st;
    if (!r && loading) st = `<div class="vpSt">${sk('100%', 44)}${sk('100%', 80)}</div>`;
    else if (!r || (+r.w || 0) + (+r.l || 0) + (+r.d || 0) === 0) st = '<div class="vpSt"><p class="vpNone">まだランキングに入った対戦がありません</p></div>';
    else {
      const w = +r.w || 0, l = +r.l || 0, d = +r.d || 0, s = w - l, uz = num(r.uz), g = +r.g || 0, k = num(r.k);
      const pct = w + l ? Math.round((w / (w + l)) * 1000) : null;
      const pctT = pct == null ? '-' : pct >= 1000 ? '1.000' : '.' + String(pct).padStart(3, '0');
      const cl = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
      st = `<div class="vpSt"><div class="vpBig"><span><b>${w}</b>勝</span><span><b>${l}</b>敗</span><span><b>${d}</b>分</span></div><dl>`
        + `<div><dt>勝率</dt><dd>${pctT}</dd></div>`
        + `<div><dt>勝ち越し</dt><dd class="${cl(s)}">${s > 0 ? '+' : ''}${s}</dd></div>`
        + `<div><dt>今の連勝</dt><dd class="${k >= 2 ? 'hot' : ''}">${k != null ? k : '-'}</dd></div>`
        + `<div><dt>一番長い連勝</dt><dd>${kb != null ? kb : psState === 'prep' ? '<small>準備中</small>' : loading ? sk('2em') : '-'}</dd></div>`
        + `<div><dt>累計UZR</dt><dd class="${cl(uz)}">${uz != null && g ? uzTxt(uz) : '-'}</dd></div>`
        + `<div><dt>1試合あたり</dt><dd class="${cl(uz)}">${uz != null && g ? uzTxt(Math.round(uz / g)) : '-'}</dd></div>`
        + `<div><dt>勝ち越し順位</dt><dd>${rk.s ? rk.s + '位' : loading ? sk('2em') : '-'}</dd></div>`
        + `<div><dt>累計UZR順位</dt><dd>${rk.uz ? rk.uz + '位' : loading ? sk('2em') : '-'}</dd></div></dl></div>`;
    }
    // ---- 守った位置ごと
    let pt;
    if (psState === 'ok' && ps && psSum(ps, 'g') > 0) {
      const mx = Math.max(...POS7.map((p) => ps[p].g), 1);
      pt = `<table class="vpPsT"><thead><tr><th>位置</th><th>試合</th><th>勝-敗-分</th><th>UZR</th></tr></thead><tbody>${POS7.map((p) => { const x = ps[p]; return `<tr class="${p === mp ? 'mp' : ''}${x.g ? '' : ' zero'}"><th>${POS_S[p]}<small>${p}</small></th><td class="g"><i style="--f:${(x.g / mx).toFixed(3)}"></i><b>${x.g}</b></td><td>${x.w}-${x.l}-${x.d}</td><td class="${x.u > 0 ? 'pos' : x.u < 0 ? 'neg' : ''}">${x.g ? `${uzTxt(x.u)}<small>${uzTxt(Math.round(x.u / x.g))}/試合</small>` : '-'}</td></tr>`; }).join('')}</tbody></table>`;
    } else if (psState === 'prep') pt = '<p class="vpNone">位置ごとの記録は準備中です</p>';
    else if (psState === 'load') pt = `<div>${sk('100%', 22)}${sk('100%', 22)}${sk('100%', 22)}</div>`;
    else if (psState === 'net') pt = '<p class="vpNone">つながりませんでした</p>';
    else if (me) pt = '<p class="vpNone">ランキングに入った対戦から数えます</p>';
    else {
      // 12/5 rankpos1205 その人の通算がまだサーバーに無い(前の版で遊んだ・書き込みが通らなかった)時は、分かる範囲を出す:
      //   あなたとの対戦(この端末に残っている分)で守った位置と、ランキングの試合数。「まだ記録がありません」とは出さない
      const mine = !hid && this.V.mon && typeof this.V.mon.matches === 'function' ? psFromMatches(this.V.mon.matches(), it.uid) : null;
      const games = r ? (+r.w || 0) + (+r.l || 0) + (+r.d || 0) : 0;
      const head = games ? `<p class="vpNone">この人の位置ごとの通算はまだ届いていません(ランキングの対戦 ${games} 試合)。この人が次に対戦すると出ます</p>` : '<p class="vpNone">ランキングに入った対戦はまだありません</p>';
      if (mine) {
        const n = psSum(mine, 'g');
        pt = `${head}<div class="vpPart" style="margin-top:8px"><span class="lab" style="margin-bottom:4px">あなたとの対戦で守った位置(${n} 試合)</span><table class="vpPsT"><thead><tr><th>位置</th><th>試合</th><th>勝-敗-分</th><th>UZR</th></tr></thead><tbody>${POS7.filter((p) => mine[p].g).map((p) => { const x = mine[p]; return `<tr><th>${POS_S[p]}<small>${p}</small></th><td class="g"><i style="--f:${(x.g / n).toFixed(3)}"></i><b>${x.g}</b></td><td>${x.w}-${x.l}-${x.d}</td><td class="${x.u > 0 ? 'pos' : x.u < 0 ? 'neg' : ''}">${uzTxt(x.u)}<small>${uzTxt(Math.round(x.u / x.g))}/試合</small></td></tr>`; }).join('')}</tbody></table></div>`;
      } else pt = head;
    }
    // ---- 着せ替え
    const C = (() => { try { return window.__bpCos || null; } catch (e) { return null; } })();
    const cn = (id, d) => { try { const x = id && C && C.get(id); return x && x.name ? x.name : d; } catch (e) { return d; } };
    const cosRow = hid ? '<p class="vpNone">隠している人の着せ替えは出しません</p>'
      : `<div class="vpCos"><span><small>枠</small>${esc(cn(cos.f, '標準'))}</span><span><small>ユニフォーム</small>${esc(cn(cos.c, 'チームのまま'))}</span><span><small>称号</small>${esc(cos.h ? (L.ttl || cn(cos.h, 'なし')) : 'なし')}</span></div>`;
    return `<div class="vpCard ${L.cls || 'plain'}${hid ? ' hid' : ''}"${u ? ` style="--uni:${u[0]};--uni2:${u[1] || u[0]}"` : ''}>${ttl}${top}${nm}${bio}
      ${hid || !this.V.mon ? '' : this.V.mon.profHtml(it, c)}
      <div class="vpSec"><div class="vpH">オンライン対戦の通算</div>${st}${me ? this.partsMine() : ''}</div>
      <div class="vpSec"><div class="vpH">守った位置</div>${pt}</div>
      <div class="vpSec"><div class="vpH">着せ替え</div>${cosRow}</div>
      <small class="vpFoot2">ランキングに入った対戦だけを数えます(ボット戦・無効試合は数えません)</small></div>`;
  }
  // 12/5 uzrreal1213 自分の UZR の内訳(この端末の戦績 rec.uzp。現実の数え方になった版からの対戦だけ。ほかの人の分はサーバーに無いので出さない)
  partsMine() {
    const P = this.V && this.V.rec && this.V.rec.uzp; if (!P || !P.g) return '';
    const f = (v) => `<b class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${uzTxt(v)}</b>`;
    return `<div class="vsUzP"><div><span>内訳</span>範囲 ${f(P.r)}・失策 ${f(P.e)}・併殺 ${f(P.d)}・肩 ${f(P.a)}</div><div><span></span><small>12月の数え方になってからの ${P.g} 試合(この端末)</small></div></div>`;
  }
  fieldSvg(ps, mp) {
    const mx = ps ? Math.max(...POS7.map((p) => ps[p].g), 1) : 1;
    const dots = POS7.map((p) => {
      const [x, y] = FXY[p], g = ps ? ps[p].g : 0, f = g / mx;
      return `<g class="${p === mp ? 'mp' : g ? 'on' : 'off'}"><circle cx="${x}" cy="${y}" r="${(7 + f * 3).toFixed(1)}" style="--f:${f.toFixed(2)}"></circle><text x="${x}" y="${y + 3.6}">${POS_S[p]}</text></g>`;
    }).join('');
    return `<svg class="vpField" viewBox="0 0 120 96" aria-hidden="true"><path class="of" d="M60 92 L6 38 Q60 -14 114 38 Z"></path><path class="inf" d="M60 90 L86 64 L60 38 L34 64 Z"></path>${dots}</svg>`;
  }
}
