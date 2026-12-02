// 12/1 ほかの人が書いた物(ランキングの名前・自己紹介、オンライン対戦の相手の名前)の「通報する」「この人を隠す」「隠した人を戻す」。
// Apple の審査の決まり 1.2(利用者が作った中身には 通報とブロックの手段が要る)。チャット(js/chat.js)の通報・見えなくするのと同じ考え。
//  - 隠す: 端末に覚える。置き場所は球場のオンライン・チャットと同じ r4walk.online.v1 の hide(uid の並び)。
//    隠した人は 球場の選手・チャットの発言・ランキングの名前と自己紹介・対戦の相手の名前のどれにも出ない。
//    戻すのは この画面の「隠した人を戻す」か、一時停止の「ほかの人(オンライン)」の「見えなくした人を戻す」(こちらは全員)。
//    戻す一覧に名前を出すため、隠した時の名前だけ r4walk.ugc.v1 の names に覚える(端末の中だけ。送らない)。
//  - 通報: Realtime Database の bokura_user_reports/v1/{相手の uid}/{通報した uid} = { t, k, r, n, b, x }(誰も読めない。コンソールで見る)
//      t: サーバーの時刻 / k: 'rank'(キャリアのランキング)か 'vs'(オンライン対戦) / r: 理由 name・bio・fake・other
//      n: 相手の名前(10 字まで) / b: 自己紹介(80 字まで。あれば) / x: 記録のキー(ランキングの板・対戦の id など)
//    チャットの通報の bokura_chat_reports はルールが「その球場のチャットの発言がある時だけ」なので使えない。今の本番のルールでは断られる。
//    断られた・つながらない時は端末に残し(r4walk.ugc.v1 の pend。30 件・14 日まで)、次にランキング・対戦の画面を開いた時に送り直す。
//    足すルールの案は docs/rtdb_rules_reports_1201.json(本番には まだ出していない)
//  - 確かめは画面の中のボタン(alert・confirm は使わない)。
// ?reportdb=http://127.0.0.1:<port> で手元の試験のサーバー(ログインは試験用の仮の印)。
const params = new URLSearchParams(location.search);
const PROD_DB = 'https://oekakirace-default-rtdb.asia-southeast1.firebasedatabase.app';
const LOCALDB = (() => { const d = params.get('reportdb'); return d && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(d) ? d : null; })();
const ROOT = 'bokura_user_reports/v1';
const API_KEY = 'AIzaSyC4yXnCeOvQZarFHz-0KKk5_szykky3yJk';   // 公開してよい識別子(js/ranking.js・js/online.js と同じ)
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token?key=' + API_KEY;
const AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + API_KEY;
const K_AUTH = 'r4walk.rank.auth', K_SET = 'r4walk.online.v1', K_UGC = 'r4walk.ugc.v1';
const PEND_MAX = 30, PEND_DAYS = 14;
const UID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const REASONS = [
  { k: 'name', t: '不快な名前' },
  { k: 'bio', t: '不快な自己紹介' },
  { k: 'fake', t: 'なりすまし' },
  { k: 'other', t: 'そのほか' },
];
export const HIDDEN_NAME = '(非表示)';
export const stats = { sent: 0, fail: 0, queued: 0, flushed: 0 };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const ugc = () => Object.assign({ names: {}, pend: [] }, LS.get(K_UGC, {}) || {});
const saveUgc = (u) => LS.set(K_UGC, u);
const O = () => { try { return window.__online || null; } catch (e) { return null; } };
const okUid = (u) => typeof u === 'string' && UID_RE.test(u);
const clip = (s, n) => [...String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '')].slice(0, n).join('');

// ------------------------------------------------------------ 隠す(球場のオンライン・チャットと同じ一覧)
export function hiddenSet() {
  const o = O();
  try { if (o && o.inst && o.hidden) return o.hidden(); } catch (e) { /* 下へ */ }
  const S = LS.get(K_SET, {}) || {};
  return new Set(Array.isArray(S.hide) ? S.hide : []);
}
export const isHidden = (uid) => !!uid && hiddenSet().has(uid);
function writeHide(fn) {
  const o = O(), I = o && o.inst;
  if (I && I.S) { I.S.hide = fn([...(I.S.hide || [])]).slice(-200); LS.set(K_SET, I.S); return; }   // online.js の saveSetting と同じ書き方
  const S = Object.assign({ on: true, name: '', hide: [] }, LS.get(K_SET, {}) || {});
  S.hide = fn([...(S.hide || [])]).slice(-200); LS.set(K_SET, S);
}
export function hide(uid, name) {
  if (!okUid(uid) || uid === myUid()) return false;
  writeHide((h) => (h.includes(uid) ? h : [...h, uid]));
  const u = ugc(); u.names[uid] = { n: clip(name || '', 10), t: Date.now() };
  const ks = Object.keys(u.names); if (ks.length > 200) for (const k of ks.slice(0, ks.length - 200)) delete u.names[k];
  saveUgc(u); changed();
  return true;
}
export function unhide(uid) {
  writeHide((h) => h.filter((x) => x !== uid));
  const u = ugc(); delete u.names[uid]; saveUgc(u); changed();
}
export function unhideAll() {
  writeHide(() => []);
  const u = ugc(); u.names = {}; saveUgc(u); changed();
}
export function hiddenList() {
  const u = ugc();
  return [...hiddenSet()].map((uid) => ({ uid, n: (u.names[uid] && u.names[uid].n) || '' }));
}
const subs = new Set();
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
function changed() { for (const f of subs) { try { f(); } catch (e) { /* 画面の描き直しだけ */ } } }

// ------------------------------------------------------------ ログイン(js/ranking.js・js/online.js と同じ匿名ログイン。1 端末 1 つの uid)
export function myUid() { const a = LS.get(K_AUTH, null); return (a && a.uid) || null; }
async function post(url, body, json) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': json ? 'application/json' : 'application/x-www-form-urlencoded' }, body });
  if (!r.ok) throw new Error('auth ' + r.status);
  return r.json();
}
async function token() {
  if (LOCALDB) {   // 手元の試験のサーバー: 仮の印(署名なし。サーバーは中の user_id だけ読む)
    let a = LS.get(K_AUTH, null);
    if (!a || !a.uid) { a = { uid: 'T' + Math.random().toString(36).slice(2, 12) }; LS.set(K_AUTH, a); }
    const b = btoa(JSON.stringify({ user_id: a.uid })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    return { uid: a.uid, idToken: `x.${b}.y` };
  }
  const o = O(); if (o && o.token) return o.token();
  let a = LS.get(K_AUTH, null);
  if (a && a.idToken && a.exp > Date.now() + 120000) return a;
  if (a && a.refreshToken) {
    try {
      const j = await post(TOKEN_URL, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refreshToken));
      a = { uid: j.user_id || a.uid, idToken: j.id_token, refreshToken: j.refresh_token || a.refreshToken, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
      LS.set(K_AUTH, a); return a;
    } catch (e) { /* 作り直す */ }
  }
  const j = await post(AUTH_URL, JSON.stringify({ returnSecureToken: true }), true);
  a = { uid: j.localId, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 };
  LS.set(K_AUTH, a);
  return a;
}

// ------------------------------------------------------------ 通報を送る
// rep: { a: 相手の uid, k: 'rank'|'vs', r: 理由, n: 名前, b: 自己紹介(無くてよい), x: 記録のキー }。opt.db・opt.auth は対戦の手元の試験のサーバー用
function body(rep) {
  const o = { t: { '.sv': 'timestamp' }, k: rep.k === 'vs' ? 'vs' : 'rank', r: REASONS.some((x) => x.k === rep.r) ? rep.r : 'other', n: clip(rep.n, 10) || '-', x: clip(rep.x, 100) || '-' };
  const b = clip(rep.b || '', 80); if (b) o.b = b;
  return o;
}
async function put(rep, opt = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw Object.assign(new Error('offline'), { code: 'offline' });
  const a = await (opt.auth ? opt.auth() : token());
  if (!a || !okUid(a.uid)) throw Object.assign(new Error('auth'), { code: 'auth' });
  if (a.uid === rep.a) throw Object.assign(new Error('self'), { code: 'self' });
  const db = opt.db || LOCALDB || (O() && O().DB) || PROD_DB;
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), 8000);
  let r;
  try { r = await fetch(`${db}/${ROOT}/${rep.a}/${a.uid}.json?auth=${encodeURIComponent(a.idToken)}`, { method: 'PUT', body: JSON.stringify(body(rep)), signal: ac && ac.signal }); }
  catch (e) { throw Object.assign(new Error('offline'), { code: 'offline' }); } finally { clearTimeout(tm); }
  if (!r.ok) throw Object.assign(new Error('http ' + r.status), { code: r.status === 401 || r.status === 403 ? 'denied' : 'http' });
  return true;
}
function queue(rep, opt) {
  const u = ugc(), keep = Date.now() - PEND_DAYS * 86400000;
  u.pend = (u.pend || []).filter((p) => p && p.at > keep && !(p.a === rep.a && p.k === rep.k));
  u.pend.push({ ...rep, at: Date.now(), ...(opt && opt.db ? { db: opt.db } : {}) });
  u.pend = u.pend.slice(-PEND_MAX); saveUgc(u); stats.queued++;
}
export async function send(rep, opt = {}) {
  if (!rep || !okUid(rep.a)) return { ok: false, why: 'bad' };
  try { await put(rep, opt); stats.sent++; return { ok: true }; }
  catch (e) {
    stats.fail++;
    if (e.code === 'self') return { ok: false, why: 'self' };
    queue(rep, opt);
    return { ok: false, why: e.code || 'error', queued: true };
  }
}
// 残っている通報を送り直す(1 回の起動で 1 度。opt は対戦の試験のサーバー用)
let flushing = null, flushedOnce = false;
export function pending() { return (ugc().pend || []).length; }
export function flush(opt = {}) {
  if (flushedOnce && !opt.force) return Promise.resolve(pending());
  if (flushing) return flushing;
  flushedOnce = true;
  flushing = (async () => {
    const keep = Date.now() - PEND_DAYS * 86400000;
    const list = (ugc().pend || []).filter((p) => p && p.at > keep);
    for (const p of list) {
      const o = p.db ? { ...opt, db: p.db } : opt;
      let ok = false; try { await put(p, o); ok = true; } catch (e) { if (e.code === 'offline') break; }
      const u = ugc(); u.pend = (u.pend || []).filter((x) => x.at > keep && !(ok && x.a === p.a && x.k === p.k && x.at === p.at)); saveUgc(u);
      if (ok) stats.flushed++;
    }
    return pending();
  })().finally(() => { flushing = null; });
  return flushing;
}

// ------------------------------------------------------------ 画面(画面の中の窓。alert・confirm は使わない)
const CSS = `
#ugcBox{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(3,8,20,.62);padding:16px;box-sizing:border-box;-webkit-tap-highlight-color:transparent}
#ugcBox .ub{width:340px;max-width:100%;max-height:calc(100% - 8px);overflow:auto;background:#0f2148;border:2px solid rgba(255,255,255,.6);border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.5);color:#fff;padding:16px 16px 14px;box-sizing:border-box;font:600 14px/1.5 "Hiragino Sans","Yu Gothic",sans-serif}
#ugcBox h3{margin:0 0 4px;font:900 17px/1.4 "Hiragino Sans","Yu Gothic",sans-serif;color:#ffd65a;text-align:center}
#ugcBox .who{margin:0 0 10px;text-align:center;color:#cfd8ea;font-size:13px;word-break:break-all}
#ugcBox .who b{color:#fff}
#ugcBox p{margin:0 0 10px;color:#dfe6f5;font-size:13px}
#ugcBox .rs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}
#ugcBox button{font:800 14px/1.2 "Hiragino Sans","Yu Gothic",sans-serif;border-radius:11px;padding:11px 8px;cursor:pointer;border:2px solid rgba(255,255,255,.35);background:#1d3a75;color:#fff;min-height:44px}
#ugcBox .rs button.on{background:#ffd65a;color:#1a2440;border-color:#ffd65a}
#ugcBox .row{display:flex;gap:8px}
#ugcBox .row button{flex:1}
#ugcBox button.go{background:#e0453a;border-color:#ff8a80}
#ugcBox button.go:disabled{opacity:.45;cursor:default}
#ugcBox button.ok{background:#2f7de0;border-color:#8cc0ff}
#ugcBox button.gray{background:#33415e;border-color:rgba(255,255,255,.25)}
#ugcBox .col{display:flex;flex-direction:column;gap:8px}
#ugcBox .msg{min-height:20px;margin:8px 0 0;text-align:center;font-size:13px;color:#9fe39f}
#ugcBox .msg.bad{color:#ffb4a8}
#ugcBox .ls{display:flex;flex-direction:column;gap:6px;margin:0 0 12px}
#ugcBox .ls div{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.08);border-radius:10px;padding:6px 6px 6px 10px}
#ugcBox .ls span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ugcBox .ls button{padding:7px 12px;min-height:36px;font-size:13px}
#ugcBox small{display:block;margin-top:10px;color:#9fb2d4;font-size:11.5px;line-height:1.5}
.ugcAct{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:10px auto 4px;max-width:440px}
.ugcAct button{flex:1;min-width:130px;font:800 13.5px/1.2 "Hiragino Sans","Yu Gothic",sans-serif;padding:10px 10px;border-radius:11px;cursor:pointer;border:2px solid rgba(255,255,255,.5);background:rgba(10,24,54,.82);color:#fff;min-height:42px}
.ugcAct button.rp{border-color:#ff8a80;color:#ffd0ca}
.ugcUnhide{display:block;margin:10px auto 2px;background:none;border:0;color:#cfe0ff;font:700 12px/1.4 sans-serif;text-decoration:underline;cursor:pointer;padding:6px 10px;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.ugcHid{opacity:.65;font-weight:700}
.ugcName{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:2px;max-width:100%;min-height:28px;color:inherit;font:inherit;border-bottom:1px dotted rgba(255,255,255,.55)}
.ugcName::after{content:"⋯";margin-left:3px;font-size:.85em;opacity:.7}
.ugcName:focus-visible{outline:2px solid #ffd65a;outline-offset:2px}
`;
function css() { if (document.getElementById('ugcCss')) return; const s = document.createElement('style'); s.id = 'ugcCss'; s.textContent = CSS; document.head.appendChild(s); }
let box = null, escH = null;
export function isOpen() { return !!(box && box.isConnected); }
export function close() {
  if (box) box.remove(); box = null;
  if (escH) { removeEventListener('keydown', escH, true); escH = null; }
}
function open(html, onClick) {
  css(); close();
  box = document.createElement('div'); box.id = 'ugcBox';
  box.innerHTML = `<div class="ub" role="dialog" aria-modal="true">${html}</div>`;
  const stop = (e) => e.stopPropagation();
  for (const ev of ['touchstart', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, stop, { passive: true });
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === box) { close(); return; }   // 外を押したら閉じる
    const b = e.target.closest('button'); if (b) onClick(b);
  });
  escH = (e) => { if (e.code === 'Escape' && isOpen()) { e.stopPropagation(); e.preventDefault(); close(); } else if (isOpen()) e.stopPropagation(); };
  addEventListener('keydown', escH, true);
  document.body.appendChild(box);
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ }
  return box;
}
const whoLine = (t) => `<div class="who">${t}</div>`;

// 通報の窓。t: { uid, name, bio, k: 'rank'|'vs', x: 記録のキー, reasons: 出す理由(無ければ全部), db, auth, onHide }
export function openReport(t) {
  if (!t || !okUid(t.uid)) return;
  const rs = REASONS.filter((r) => !t.reasons || t.reasons.includes(r.k));
  let pick = null, sent = false;
  const shownName = isHidden(t.uid) ? (t.hiddenName || HIDDEN_NAME) : (t.name || '');
  const el = open(`<h3>通報する</h3>${whoLine(`<b>${esc(shownName)}</b>`)}<p>理由を選んでください。運営が確かめて、決まりを破っていれば名前や記録を消します。</p>`
    + `<div class="rs">${rs.map((r) => `<button type="button" data-r="${r.k}" aria-pressed="false">${esc(r.t)}</button>`).join('')}</div>`
    + `<div class="row"><button type="button" class="gray" data-a="cancel">やめる</button><button type="button" class="go" data-a="send" disabled>通報する</button></div><div class="msg" aria-live="polite"></div>`
    + `<small>送るのは相手の番号(乱数)・名前・${t.bio ? '自己紹介・' : ''}理由・時刻だけです。</small>`, async (b) => {
    if (b.dataset.r) {
      if (sent) return;
      pick = b.dataset.r;
      for (const x of el.querySelectorAll('.rs button')) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      el.querySelector('[data-a=send]').disabled = false; return;
    }
    const a = b.dataset.a;
    if (a === 'cancel' || a === 'close') { close(); return; }
    if (a === 'hide') { hide(t.uid, t.name); close(); if (t.onHide) t.onHide(); return; }
    if (a === 'send' && pick && !sent) {
      sent = true; b.disabled = true; b.textContent = '送っています…';
      const r = await send({ a: t.uid, k: t.k, r: pick, n: t.name, b: t.bio, x: t.x }, { db: t.db, auth: t.auth });
      if (!isOpen() || box !== el) return;
      const msg = r.ok ? '通報しました' : r.queued ? '通報を受け付けました(いまは送れないので、つながった時に送ります)' : '通報できませんでした';
      const already = isHidden(t.uid);
      el.querySelector('.ub').innerHTML = `<h3>${r.ok ? '通報しました' : r.queued ? '通報を受け付けました' : '通報できませんでした'}</h3>${whoLine(`<b>${esc(shownName)}</b>`)}`
        + `<p>${esc(msg)}。ありがとうございます。</p><div class="col">${already ? '' : '<button type="button" class="ok" data-a="hide">この人も隠す</button>'}<button type="button" class="gray" data-a="close">閉じる</button></div>`;
      if (t.onSent) { try { t.onSent(r); } catch (e) { /* */ } }
    }
  });
  el.querySelector('.ub').classList.add('rep');
}
// 隠す前の確かめ(画面の中)。t: { uid, name, what: 何が見えなくなるか, onHide }
export function confirmHide(t) {
  if (!t || !okUid(t.uid)) return;
  open(`<h3>この人を隠す</h3>${whoLine(`<b>${esc(t.name || '')}</b>`)}<p>${esc(t.what || 'この人の名前と自己紹介を出さなくします。')}この端末だけの設定で、相手には伝わりません。</p>`
    + `<div class="row"><button type="button" class="gray" data-a="cancel">やめる</button><button type="button" class="ok" data-a="yes">隠す</button></div>`
    + '<small>戻すのはランキングの下の「隠した人を戻す」か、一時停止の「ほかの人」からできます。</small>', (b) => {
    if (b.dataset.a === 'cancel') { close(); return; }
    if (b.dataset.a === 'yes') { hide(t.uid, t.name); close(); if (t.onHide) t.onHide(); }
  });
}
// 名前を押した時の小さな窓(対戦のランキング・結果の相手)。t: { uid, name, hiddenName, k, x, reasons, db, auth, what, onChange, onProfile }
// 12/2 onProfile があれば「プロフィールを見る」を先頭に出す(オンライン対戦のプロフィールカード js/vs_profile.js)
export function openActions(t) {
  if (!t || !okUid(t.uid)) return;
  const hid = isHidden(t.uid);
  open(`<h3>${hid ? esc(t.hiddenName || HIDDEN_NAME) : esc(t.name || '')}</h3>${hid ? '<p>この人は隠しています。</p>' : ''}<div class="col">`
    + (t.onProfile ? '<button type="button" class="ok" data-a="prof">プロフィールを見る</button>' : '')
    + `<button type="button" class="go" data-a="report">通報する</button>`
    + (hid ? '<button type="button" class="ok" data-a="unhide">この人を戻す</button>' : '<button type="button" class="ok" data-a="hide">この人を隠す</button>')
    + '<button type="button" class="gray" data-a="close">閉じる</button></div>', (b) => {
    const a = b.dataset.a;
    if (a === 'close') { close(); return; }
    if (a === 'prof') { close(); try { t.onProfile(); } catch (e) { /* */ } return; }
    if (a === 'report') { openReport({ ...t, onHide: t.onChange }); return; }
    if (a === 'unhide') { unhide(t.uid); close(); if (t.onChange) t.onChange(); return; }
    if (a === 'hide') confirmHide({ uid: t.uid, name: t.name, what: t.what, onHide: t.onChange });
  });
}
// 隠した人の一覧と「戻す」
export function openUnhide(onChange) {
  const draw = () => {
    const L = hiddenList();
    const rows = L.map((h) => `<div><span>${esc(h.n || '名前を覚えていない人')}</span><button type="button" class="ok" data-u="${esc(h.uid)}">戻す</button></div>`).join('');
    return `<h3>隠した人</h3>${L.length ? `<div class="ls">${rows}</div>` : '<p>隠している人はいません。</p>'}`
      + `<div class="col">${L.length > 1 ? '<button type="button" class="ok" data-a="all">全員戻す</button>' : ''}<button type="button" class="gray" data-a="close">閉じる</button></div>`
      + '<small>球場の選手・チャット・ランキング・オンライン対戦で隠した人です(同じ一覧)。</small>';
  };
  const el = open(draw(), (b) => {
    if (b.dataset.a === 'close') { close(); return; }
    if (b.dataset.u) unhide(b.dataset.u); else if (b.dataset.a === 'all') unhideAll(); else return;
    el.querySelector('.ub').innerHTML = draw();
    if (onChange) onChange();
  });
}
// ランキングの画面の下に置く小さな「隠した人を戻す(n 人)」(隠した人がいる時だけ)
export function unhideLinkHtml() {
  const n = hiddenSet().size;
  return n ? `<button type="button" class="ugcUnhide" data-ugc="unhide">隠した人を戻す(${n}人)</button>` : '';
}
css();
if (typeof window !== 'undefined') window.__ugc = { hiddenSet, isHidden, hide, unhide, unhideAll, hiddenList, send, flush, pending, openReport, openActions, openUnhide, confirmHide, close, isOpen, stats, REASONS, get box() { return box; } };
