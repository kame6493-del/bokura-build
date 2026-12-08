// 12/7 夜 持ち主「ブラウザ版成績を引き継ぎたい人向けにいい感じの案内できませんかね」「これも1.2.16に入れてください」(作業 xfer1216)。
// ブラウザ版(12/7 に終了)の記録を、案内のページ(yurustudio.github.io/bokuranoballpark/play/)で作ったコードから受け取る。
//   コードの形(案内のページと同じ): 'BPX1-' + base64url(zlib(JSON))。JSON = { f: 'bokura-xfer', v: 1, t: 作った時刻, o: 作ったサイト, k: { 鍵: 中身の文字列 } }
//   k の鍵はブラウザ版の頭(bokuraweb.)を外した名前(r4walk.* / bp.*)。
// 入れ方(docs/_xfer1216/notes.md):
//   成績(キャリア・殿堂・ランキングの自分の記録・対戦の記録・匿名ログインの uid)は、ブラウザ版かアプリのどちらか一方を選ぶ。アプリに成績が無ければ聞かずにブラウザ版。
//   持ち物は合わせる: 遊んでためた BP・ガチャの券はコード 1 つの出どころにつき 1 回だけ足す。道具は Lv の高い方。持っている物の一覧は両方の和。
//   設定はアプリに無い物だけ入れる。課金の物(有償の BP・パス・ブースト・球場の鍵)はブラウザ版に無いので触らない(アプリの物はそのまま)。
//   入れた後はページを読み直す(どの仕組みも起動の時に読み込むため)。同じコードを何度入れても、2 回目からは同じ結果になる。
// オプションの「データ」の欄に「ブラウザ版から引き継ぐ」を足す(タイトルから開いた時だけ使える)。?noxfer=1 で入れない。試験は window.__bpXfer。
import { unzlibSync, strFromU8 } from '../vendor/fflate/fflate.module.js';

const Q = new URLSearchParams(location.search);
const OFF = Q.has('noxfer');
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEDGER = 'r4walk.xfer.v1';   // { src: { 出どころ: 入れた時刻 }, last: { t, rec } }
const BP_CAP = 100000, TICKET_CAP = 200;   // ブラウザ版は 11/25〜12/7。これを超える数は形のおかしいコードとして切る

// ---------------------------------------------------------------- 仕分け
// 成績(どちらか一方)
const REC_KEYS = new Set(['r4walk.career.v1', 'r4walk.career.hof.v1', 'r4walk.knockBest', 'r4walk.lapBest', 'r4walk.rank.mine', 'r4walk.rank.pend', 'r4walk.rank.season', 'r4walk.rank.prev', 'r4walk.vs.v1']);
const REC_PRE = ['r4walk.evalHist.', 'r4walk.sc.best.'];
const isRec = (k) => REC_KEYS.has(k) || REC_PRE.some((p) => k.startsWith(p));
const AUTH = 'r4walk.rank.auth';
// 入れない物(端末ごと・一時的・課金・アプリだけの物)
const DENY = new Set(['r4walk.alive', 'r4walk.inPlay', 'r4walk.resumeTry', 'r4walk.reopen', 'r4walk.memSafe', 'r4walk.q2', 'r4walk.q3', 'r4walk.q4', 'r4walk.lite', 'r4walk.liteHintOff',
  'r4walk.rank.cache', 'r4walk.rank.busy', 'r4walk.rank.closed', 'r4walk.rank.lite', 'r4walk.rank.dev', 'r4walk.evcache.v1', 'r4walk.news.cache.v1', 'r4walk.warmed', 'r4walk.vs.live', 'r4walk.vs.fakeuid',
  'r4walk.view2', 'r4walk.viewReset1', 'r4walk.sel', 'r4walk.boost.v1', 'r4walk.monet.v1', 'r4walk.reviewAsk.v1', 'r4walk.nudge.v1', 'bp.age.v1', 'bp.early', 'bp.bppass.v1', LEDGER]);
const DENY_PRE = ['r4walk.vsmon.', 'ippome.'];
const denied = (k) => DENY.has(k) || DENY_PRE.some((p) => k.startsWith(p)) || !/^(r4walk|bp)\./.test(k);

// ---------------------------------------------------------------- コードを読む
function b64dec(s) {
  const t = s.replace(/-/g, '+').replace(/_/g, '/'); const pad = t + '='.repeat((4 - (t.length % 4)) % 4);
  const bin = atob(pad), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
}
// 返り { ok: true, d } か { ok: false, why }
export function decode(text) {
  const raw = String(text || '').replace(/\s+/g, '');
  if (!raw) return { ok: false, why: 'コードを貼ってください。' };
  const at = raw.indexOf('BPX');
  if (at < 0) return { ok: false, why: 'ぼくらのボールパークの引き継ぎコードではないようです。「BPX1-」で始まるコードを貼ってください。' };
  const m = /^BPX(\d+)-([A-Za-z0-9_-]+)/.exec(raw.slice(at));
  if (!m) return { ok: false, why: 'コードの形がちがいます。全部コピーし直して貼ってください。' };
  if (m[1] !== '1') return { ok: false, why: 'このコードはアプリより新しい形です。アプリを最新にしてから入れてください。' };
  let d = null;
  try { d = JSON.parse(strFromU8(unzlibSync(b64dec(m[2])))); } catch (e) { d = null; }
  if (!d || d.f !== 'bokura-xfer' || !d.k || typeof d.k !== 'object') return { ok: false, why: 'コードが途中で切れているか、まちがっています。案内のページで全部コピーし直して貼ってください。' };
  if (+d.v !== 1) return { ok: false, why: 'このコードはアプリより新しい形です。アプリを最新にしてから入れてください。' };
  const k = {};
  for (const n of Object.keys(d.k)) if (typeof d.k[n] === 'string' && /^(r4walk|bp)\./.test(n)) k[n] = d.k[n];
  return { ok: true, d: { t: +d.t || 0, o: String(d.o || ''), k } };
}

// ---------------------------------------------------------------- 要約
const J = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const appGet = (n) => { try { return localStorage.getItem(n); } catch (e) { return null; } };
export function summary(get) {
  const C = J(get('r4walk.career.v1')), H = J(get('r4walk.career.hof.v1')), B = J(get('r4walk.bp.v1')), A = J(get(AUTH));
  const games = C && C.tot && +C.tot.games > 0 ? Math.round(+C.tot.games) : 0;
  const uzr = C && C.tot && Number.isFinite(+C.tot.uzr) ? +C.tot.uzr : 0;
  const hof = Array.isArray(H) ? H.length : 0;
  const bp = B && Number.isFinite(+B.bp) ? Math.max(0, Math.round(+B.bp)) : 0;
  return { games, uzr, hof, bp, name: C && typeof C.name === 'string' ? C.name : '', num: C && Number.isFinite(+C.num) ? +C.num : null, stage: C ? +C.stage || 0 : 0, uid: A && A.uid ? String(A.uid) : '', rec: games > 0 || hof > 0 };
}
const uzrText = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);
const STAGE = ['高校', '社会人', 'プロ'];

// ---------------------------------------------------------------- 合わせ方
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const unionArr = (a, b) => { const seen = new Set(a.map((x) => JSON.stringify(x))), out = a.slice(); for (const x of b) { const s = JSON.stringify(x); if (!seen.has(s)) { seen.add(s); out.push(x); } } return out; };
const flatMap = (o) => isObj(o) && Object.values(o).every((v) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || v === 1);
// 持っている物の一覧(配列・{ id: true|数 })は和、ほかはアプリの物を残す。アプリに無ければブラウザ版の物
function mergeGeneric(appS, webS) {
  if (appS == null) return webS;
  const a = J(appS), b = J(webS);
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(unionArr(a, b));
  if (flatMap(a) && flatMap(b)) { const o = { ...a }; for (const k in b) { const x = o[k], y = b[k]; o[k] = typeof x === 'number' && typeof y === 'number' ? Math.max(x, y) : x == null ? y : x || y; } return JSON.stringify(o); }
  return appS;
}
// 道具: 持っている物は Lv の高い方・付けていない場所は付ける。無料の券は出どころにつき 1 回だけ足す
function mergeGear(appS, webS, first) {
  const a = J(appS), b = J(webS); if (!isObj(b)) return appS;
  if (!isObj(a)) return webS;
  const o = { ...a, own: { ...(a.own || {}) }, eq: { ...(a.eq || {}) } };
  for (const id in (b.own || {})) { const x = o.own[id], y = b.own[id]; o.own[id] = typeof x === 'number' && typeof y === 'number' ? Math.max(x, y) : x == null ? y : x; }
  for (const s in (b.eq || {})) if (o.eq[s] == null && b.eq[s] != null && o.own[b.eq[s]] != null) o.eq[s] = b.eq[s];
  if (first) for (const f of ['free', 'ten']) { const y = Math.min(TICKET_CAP, Math.max(0, Math.round(+b[f] || 0))); if (y) o[f] = Math.max(0, Math.round(+o[f] || 0)) + y; }
  return JSON.stringify(o);
}
// BP: 遊んでためた BP(bp)だけを、出どころにつき 1 回だけ足す。有償の BP(paid)はアプリの物のまま
function mergeBp(appS, webS, first) {
  const b = J(webS); if (!isObj(b)) return appS;
  const add = Math.min(BP_CAP, Math.max(0, Math.round(+b.bp || 0)));
  const a = J(appS);
  if (!isObj(a)) { const o = { ...b, bp: add, total: Math.max(add, Math.round(+b.total || 0)), paid: [], log: [{ n: add, why: 'ブラウザ版から', t: Date.now() }] }; return JSON.stringify(o); }
  if (!first || !add) return appS;
  const o = { ...a, bp: Math.max(0, Math.round(+a.bp || 0)) + add, total: Math.max(0, Math.round(+a.total || 0)) + add, log: [{ n: add, why: 'ブラウザ版から', t: Date.now() }, ...(Array.isArray(a.log) ? a.log : [])].slice(0, 40) };
  return JSON.stringify(o);
}

// 出どころ(同じブラウザから作ったコードは、作り直しても同じ印)
function srcId(k) {
  const dev = J(k['r4walk.rank.dev']), C = J(k['r4walk.career.v1']), A = J(k[AUTH]);
  if (typeof dev === 'string' && dev) return 'd:' + dev;
  if (A && A.uid) return 'u:' + A.uid;
  return 'c:' + (C && C.made ? C.made : 0);
}

// 何を書くかを決める(書かない)。useWeb: 成績をブラウザ版にする
export function plan(d, useWeb) {
  const k = d.k, L = J(appGet(LEDGER)) || {}, src = srcId(k), first = !(L.src && L.src[src]);
  const set = {}, del = [];
  if (useWeb) {
    // 成績: ブラウザ版の物にそろえる(ブラウザ版に無い鍵はアプリからも外す)
    const appKeys = []; try { for (let i = 0; i < localStorage.length; i++) appKeys.push(localStorage.key(i)); } catch (e) { /* */ }
    for (const n of appKeys) if (isRec(n) && !(n in k)) del.push(n);
    for (const n in k) if (isRec(n)) set[n] = k[n];
    // ランキング・対戦の名義(uid)。ブラウザ版で一度もネットに出ていなければアプリの物のまま
    const A = J(k[AUTH]);
    if (A && A.uid && A.refreshToken) { set[AUTH] = JSON.stringify({ uid: String(A.uid), refreshToken: String(A.refreshToken), idToken: '', exp: 0 }); del.push('r4walk.rank.cache', 'r4walk.rank.closed', 'r4walk.rank.busy'); }
  }
  for (const n in k) {
    if (isRec(n) || n === AUTH || denied(n)) continue;
    const cur = appGet(n);
    let v;
    if (n === 'r4walk.bp.v1') v = mergeBp(cur, k[n], first);
    else if (n === 'r4walk.gear.v1') v = mergeGear(cur, k[n], first);
    else v = mergeGeneric(cur, k[n]);
    if (v != null && v !== cur) set[n] = v;
  }
  return { set, del, src, first };
}

let lock = null;
export function apply(d, useWeb) {
  const P = plan(d, useWeb);
  try { for (const n of P.del) localStorage.removeItem(n); for (const n in P.set) localStorage.setItem(n, P.set[n]); } catch (e) { return { ok: false, why: '端末に書けませんでした。空きを作ってからもう一度ためしてください。' }; }
  const L = J(appGet(LEDGER)) || {}; L.src = { ...(L.src || {}), [P.src]: L.src && L.src[P.src] ? L.src[P.src] : Date.now() }; L.last = { t: Date.now(), rec: useWeb ? 'web' : 'app', made: d.t };
  try { localStorage.setItem(LEDGER, JSON.stringify(L)); } catch (e) { /* */ }
  // 読み直すまで、ほかの仕組みが古い中身で書き戻さないように止める
  const keys = new Set([...Object.keys(P.set), ...P.del]);
  if (!lock) { const S = Storage.prototype, s0 = S.setItem, r0 = S.removeItem; lock = keys; S.setItem = function (n, v) { if (this === localStorage && lock && lock.has(String(n))) return; return s0.call(this, n, v); }; S.removeItem = function (n) { if (this === localStorage && lock && lock.has(String(n))) return; return r0.call(this, n); }; }
  return { ok: true, n: keys.size, first: P.first };
}

// ---------------------------------------------------------------- 画面
let el = null, cur = null;
function build() {
  if (el) return el;
  el = document.createElement('section'); el.id = 'xferScreen'; el.className = 'screen hide'; el.setAttribute('aria-label', 'ブラウザ版から引き継ぐ');
  el.innerHTML = `<div class="bgArt"></div><div class="sheet xSheet">
    <div class="head"><button class="back" type="button" data-x="back" aria-label="戻る">戻る</button><h2>ブラウザ版から引き継ぐ</h2></div>
    <div class="xBody"></div></div>`;
  document.body.appendChild(el);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('keydown', (e) => e.stopPropagation());
  el.addEventListener('click', onClick);
  return el;
}
const body = () => el.querySelector('.xBody');
const sumLine = (s) => s.rec ? `${s.name ? esc(s.name) + '・' : ''}${s.games}試合・UZR ${uzrText(s.uzr)}${s.hof ? `・殿堂 ${s.hof}人` : ''}` : '成績なし';
function viewInput(err) {
  body().innerHTML = `<div class="xBox">
      <p class="xTxt">ブラウザ版の案内のページで作った引き継ぎコードを貼ってください。</p>
      <textarea class="xCode" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="BPX1-…" aria-label="引き継ぎコード"></textarea>
      <p class="xErr"${err ? '' : ' hidden'}>${esc(err || '')}</p>
      <button type="button" class="xBtn xMain" data-x="read">コードを読む</button>
      <small class="xHint">コードは、ブラウザ版で遊んでいた端末で yurustudio.github.io/bokuranoballpark/play/ を開くと作れます。</small>
    </div>`;
}
function viewConfirm(d) {
  const W = summary((n) => d.k[n] ?? null), A = summary(appGet);
  const web = J(d.k['r4walk.bp.v1']), wbp = Math.min(BP_CAP, Math.max(0, Math.round(+(web && web.bp) || 0)));
  const L = J(appGet(LEDGER)) || {}, again = !!(L.src && L.src[srcId(d.k)]);
  const made = d.t ? new Date(d.t) : null, when = made ? `${made.getMonth() + 1}/${made.getDate()} ${String(made.getHours()).padStart(2, '0')}:${String(made.getMinutes()).padStart(2, '0')} に作ったコード` : '';
  const items = again ? '持ち物と BP は、前にこのコードの記録から入れた分があるので、足しません。' : `持ち物は今のアプリの物に足します${wbp ? `(BP +${wbp.toLocaleString()})` : ''}。`;
  const same = W.rec && appGet('r4walk.career.v1') === (d.k['r4walk.career.v1'] ?? null);
  const both = A.rec && W.rec && !same;
  body().innerHTML = `<div class="xBox">
      <div class="xRow"><span class="xTag">ブラウザ版</span><b>${sumLine(W)}</b>${W.rec ? `<small>${STAGE[W.stage] || ''}${W.num != null ? `・背番号 ${W.num}` : ''}</small>` : ''}</div>
      <div class="xRow"><span class="xTag xApp">今のアプリ</span><b>${sumLine(A)}</b>${A.rec ? `<small>${STAGE[A.stage] || ''}${A.num != null ? `・背番号 ${A.num}` : ''}</small>` : ''}</div>
      ${when ? `<small class="xHint">${esc(when)}</small>` : ''}
      <p class="xTxt">${items}設定は、アプリで変えていない物だけ入れます。</p>
      ${both ? `<p class="xTxt xQ">成績はどちらを使いますか。選ばなかった方の成績は消えます。</p>
        <button type="button" class="xBtn xMain" data-x="web">ブラウザ版の成績を使う</button>
        <button type="button" class="xBtn" data-x="app">今のアプリの成績を残す</button>`
      : same ? `<p class="xTxt">この成績は、もう引き継いであります。</p><button type="button" class="xBtn xMain" data-x="web">もう一度入れる</button>`
      : W.rec ? `<button type="button" class="xBtn xMain" data-x="web">引き継ぐ</button>`
      : `<p class="xTxt">このコードには試合の成績がありません。</p><button type="button" class="xBtn xMain" data-x="app">持ち物と設定だけ引き継ぐ</button>`}
      ${W.uid && both ? '<small class="xHint">ブラウザ版の成績を使うと、ランキングと対戦の名義もブラウザ版の物になります。</small>' : ''}
      <button type="button" class="xBtn xSub" data-x="input">やめる</button>
    </div>`;
}
function viewDone(r) {
  body().innerHTML = `<div class="xBox"><p class="xTxt xOk">引き継ぎました。読み込み直します。</p></div>`;
  setTimeout(() => { try { sessionStorage.setItem('r4walk.go', '1'); } catch (e) { /* 落ちた扱いにしない(memguard) */ } location.reload(); }, 1200);
  return r;
}
function onClick(e) {
  e.stopPropagation();
  const b = e.target.closest && e.target.closest('button'); if (!b || !el.contains(b)) return;
  const k = b.dataset.x;
  if (k === 'back') { close(); return; }
  if (k === 'input') { cur = null; viewInput(); return; }
  if (k === 'read') { const r = decode(el.querySelector('.xCode').value); if (!r.ok) { viewInput(r.why); const t = el.querySelector('.xCode'); if (t) t.value = ''; return; } cur = r.d; viewConfirm(cur); return; }
  if ((k === 'web' || k === 'app') && cur) { const r = apply(cur, k === 'web'); if (!r.ok) { viewInput(r.why); return; } viewDone(r); }
}
export function open() {
  if (OFF) return;
  build(); cur = null; viewInput();
  el.classList.remove('hide'); document.body.classList.add('optOn');
  const sh = el.querySelector('.sheet'); if (sh) sh.scrollTop = 0; el.scrollTop = 0;
}
export function close() { if (!el) return; el.classList.add('hide'); if (!(window.__bpOpt && window.__bpOpt.el && !window.__bpOpt.el.classList.contains('hide'))) document.body.classList.remove('optOn'); }
document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && el && !el.classList.contains('hide')) { e.stopImmediatePropagation(); e.preventDefault(); close(); } }, true);

// オプションの「データ」に入口を足す(js/options.js は変えない)
function entrance() {
  const O = window.__bpOpt, box = O && O.el && O.el.querySelector('#oData'); if (!box) return;
  let row = box.querySelector('.xferRow');
  if (!row) {
    row = document.createElement('div'); row.className = 'oRow xferRow';
    row.innerHTML = '<div class="oLab">ブラウザ版から引き継ぐ<small>ブラウザ版の成績・持ち物をコードで入れる</small></div><button type="button" class="oSmall" data-xfer="1">開く</button>';
    row.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); if ((O.from || 'title') !== 'title') return; open(); });
    const hint = box.querySelector('[data-o="nameHint"]'); (hint || box.lastElementChild).after(row);
    const h2 = document.createElement('small'); h2.className = 'oHint xferHint'; row.after(h2);
  }
  const t = (O.from || 'title') === 'title', btn = row.querySelector('button'), h = box.querySelector('.xferHint');
  btn.disabled = !t; if (h) { h.textContent = t ? '' : 'タイトルに戻ってから開けます'; h.hidden = t; }
}
if (!OFF) setInterval(() => { try { entrance(); } catch (e) { /* 飾り */ } }, 500);

window.__bpXfer = { decode, summary, plan, apply, open, close, get el() { return el; } };
