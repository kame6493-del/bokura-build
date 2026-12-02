// 12/2 夜 持ち主「良くあるソシャゲのニュース画面みたいに更新と説明文みたいなのを出すように」「運営から説明みたいな感じで」(news1202)
// お知らせ: タイトルの左上(公式 SNS の下)の入口・未読の赤い点・新しい「重要」は起動の時に 1 回だけ自動で開く。
// 中身は news/news.json(書き方は下の「news.json の形」)。アプリ版もまず公開中のサイトの news.json を読む(アプリを出し直さずに足せる)。
// 読めない(圏外・遅い・壊れている)時は前に読めた物か同梱の物。読み込みは NET_MS で打ち切り、起動は待たせない(タイトルの描画とは別に後から入る)。
// 既読は端末に(r4walk.news.v1)。試験: ?newsurl=<URL> で読みに行く先を変える・?nonews=1 で入れない・?newsauto=0 で自動で開かない。window.__news。
//
// news.json の形:
//   { "v": 1, "updated": "<ISO 時刻>", "items": [ 上が新しい順 ] }
//   item: { "id": "一意の文字(既読の印に使う。出した後は変えない)", "kind": "info|update|event|bug", "date": "YYYY-MM-DD", "title": "題名",
//           "important": true(起動の時に 1 回だけ自動で開く・省略可), "until": "YYYY-MM-DD"(この日を過ぎたら出さない・省略可),
//           "platform": ["ios","android","web"](出す所をしぼる・省略可), "body": [ 下の部品 ] }
//   部品: { "h": "見出し" } / { "p": "段落" } / { "ul": ["箇条", …] } / { "img": "news/img/x.webp", "alt": "説明" }(1 枚まで。読めなければ隠す)
//         / { "btn": "オンライン対戦へ", "go": "versus" }(go はタイトルのモード: versus・game・career・knock・watch)
//   字はそのまま出す(HTML は書けない)。img の相対パスはゲームの置き場所(play/。読めた news.json の一つ上)から見る。
const REMOTE = 'https://yurustudio.github.io/bokuranoballpark/play/news/news.json';
const LOCAL = 'news/news.json';
const NET_MS = 3500;
const KEY = 'r4walk.news.v1';          // { read: [id…], auto: [id…] }
const CACHE = 'r4walk.news.cache.v1';  // { t, base, d }(外から読めた最後の物)
const KIND = { info: 'お知らせ', update: '更新', event: 'イベント', bug: '不具合' };
const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できない端末でも出す */ } };
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
const platform = () => { try { const p = window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform(); if (p === 'ios' || p === 'android') return p; } catch (e) { /* */ } return 'web'; };
const today = () => { const d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10); };   // 日本の日付

let items = [], base = '', src = '', el = null, btn = null, view = 'list', cur = null, from = '';
const st = lsGet(KEY, { read: [], auto: [] });
if (!Array.isArray(st.read)) st.read = [];
if (!Array.isArray(st.auto)) st.auto = [];
const save = () => { st.read = st.read.slice(-200); st.auto = st.auto.slice(-200); lsSet(KEY, st); };
const isRead = (id) => st.read.includes(id);
const markRead = (id) => { if (id && !isRead(id)) { st.read.push(id); save(); } paintDot(); };

// ---------------------------------------------------------------- 読み込み
async function getJson(url, ms) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = setTimeout(() => { try { ac && ac.abort(); } catch (e) { /* */ } }, ms);
  try {
    const r = await Promise.race([
      fetch(url, { cache: 'no-store', signal: ac ? ac.signal : undefined }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms + 50)),
    ]);
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    if (!d || !Array.isArray(d.items)) throw new Error('bad json');
    return d;
  } finally { clearTimeout(tm); }
}
const stamp = (d) => { const t = Date.parse(d && d.updated); return Number.isFinite(t) ? t : 0; };
async function load() {
  const remote = Q.get('newsurl') || REMOTE;
  const localAbs = new URL(LOCAL, location.href).href;
  const sameSite = remote === localAbs;
  let d = null, b = '', s = '';
  if (!sameSite) {
    try { d = await getJson(remote + (remote.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 60000), NET_MS); b = remote; s = 'remote'; lsSet(CACHE, { t: Date.now(), base: b, d }); } catch (e) { d = null; }
  }
  if (!d) {
    let loc = null; try { loc = await getJson(LOCAL + '?t=' + Math.floor(Date.now() / 60000), NET_MS); } catch (e) { loc = null; }
    const c = sameSite ? null : lsGet(CACHE, null);
    if (c && c.d && Array.isArray(c.d.items) && (!loc || stamp(c.d) > stamp(loc))) { d = c.d; b = c.base; s = 'cache'; }
    else if (loc) { d = loc; b = localAbs; s = sameSite ? 'site' : 'bundled'; }
  }
  if (!d) return false;
  const pf = platform(), td = today();
  items = d.items.filter((it) => it && it.id && it.title
    && (!it.until || String(it.until) >= td)
    && (!Array.isArray(it.platform) || it.platform.includes(pf)));
  base = new URL('../', b).href; src = s;   // 画像は news/ の一つ上(ゲームの play/)から見る
  return true;
}

// ---------------------------------------------------------------- 画面
function build() {
  if (el) return;
  el = document.createElement('div'); el.id = 'newsLay'; el.className = 'hide';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'お知らせ');
  document.body.appendChild(el);
  el.addEventListener('click', onClick);
  for (const ev of ['touchstart', 'mousedown', 'pointerdown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    e.stopPropagation();
    if (e.code === 'Escape') { e.preventDefault(); if (view === 'item' && from !== 'auto') showList(); else close(); }
  }, true);
}
const isOpen = () => !!(el && !el.classList.contains('hide'));
const kindTag = (k) => `<span class="nwTag k-${esc(KIND[k] ? k : 'info')}">${esc(KIND[k] || KIND.info)}</span>`;
const dateTxt = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${m[1]}.${m[2]}.${m[3]}` : ''; };
function frame(inner, sub) {
  return `<div class="nwBox"><div class="nwHead">${sub ? '<button type="button" class="nwBack" data-n="list" aria-label="一覧へ戻る">‹ 一覧</button>' : ''}<h2>お知らせ</h2><button type="button" class="nwX" data-n="close" aria-label="閉じる"><i></i></button></div><div class="nwScroll">${inner}</div></div>`;
}
function showList() {
  view = 'list'; cur = null;
  const rows = items.map((it) => `<li><button type="button" class="nwRow${isRead(it.id) ? '' : ' unread'}" data-id="${esc(it.id)}">`
    + `<span class="nwMeta">${kindTag(it.kind)}<time>${esc(dateTxt(it.date))}</time>${isRead(it.id) ? '' : '<em class="nwNew">新着</em>'}</span>`
    + `<span class="nwTtl">${esc(it.title)}</span><span class="nwGo" aria-hidden="true">›</span></button></li>`).join('');
  el.innerHTML = frame(items.length ? `<ul class="nwList">${rows}</ul>` : '<p class="nwEmpty">いまお知らせはありません。</p>', false);
}
function bodyHtml(it) {
  let img = 0;
  return (Array.isArray(it.body) ? it.body : []).map((b) => {
    if (!b || typeof b !== 'object') return '';
    if (b.h != null) return `<h4>${esc(b.h)}</h4>`;
    if (b.p != null) return `<p>${esc(b.p)}</p>`;
    if (Array.isArray(b.ul)) return `<ul>${b.ul.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (b.img != null && !img++) { let u = ''; try { u = new URL(String(b.img), base || location.href).href; } catch (e) { return ''; } if (!/^https?:|^capacitor:/.test(u)) return ''; return `<figure class="nwImg"><img src="${esc(u)}" alt="${esc(b.alt || '')}" loading="lazy" decoding="async"></figure>`; }
    if (b.btn != null && b.go) return `<div class="nwAct"><button type="button" class="nwBtn" data-go="${esc(b.go)}">${esc(b.btn)}</button></div>`;
    return '';
  }).join('');
}
function showItem(id) {
  const it = items.find((x) => x.id === id); if (!it) { showList(); return; }
  view = 'item'; cur = it.id;
  el.innerHTML = frame(`<article class="nwArt"><div class="nwMeta">${kindTag(it.kind)}<time>${esc(dateTxt(it.date))}</time></div><h3>${esc(it.title)}</h3><div class="nwBody">${bodyHtml(it)}</div>`
    + `<p class="nwSign">ぼくらのボールパーク 運営</p></article>`, true);
  el.querySelectorAll('.nwImg img').forEach((im) => im.addEventListener('error', () => { const f = im.closest('figure'); if (f) f.remove(); }));
  const sc = el.querySelector('.nwScroll'); if (sc) sc.scrollTop = 0;
  markRead(it.id);
}
function open(id, how) {
  build(); from = how || 'user';
  if (id) showItem(id); else showList();
  el.classList.remove('hide'); document.body.classList.add('newsOn');
  requestAnimationFrame(() => el.classList.add('show'));
}
function close() {
  if (!el) return;
  if (cur) markRead(cur);
  el.classList.remove('show'); el.classList.add('hide'); document.body.classList.remove('newsOn');
  view = 'list'; cur = null; paintDot();
}
function go(where) {
  close();
  const b = document.querySelector(`#modes .mode[data-mode="${CSS && CSS.escape ? CSS.escape(where) : where}"]`);
  if (b && !b.classList.contains('hide')) { b.click(); return; }
  if (where === 'versus' && window.__vs && window.__vs.open) { try { window.__vs.open(); } catch (e) { /* */ } }
}
function onClick(e) {
  const t = e.target.closest('button');
  if (!t) { if (e.target === el && view === 'list') close(); return; }
  e.stopPropagation();
  if (t.dataset.n === 'close') { close(); return; }
  if (t.dataset.n === 'list') { showList(); return; }
  if (t.dataset.id) { showItem(t.dataset.id); return; }
  if (t.dataset.go) { go(t.dataset.go); }
}

// ---------------------------------------------------------------- タイトルの入口と赤い点
function paintDot() {
  if (!btn) return;
  const n = items.filter((x) => !isRead(x.id)).length;
  btn.classList.toggle('unread', n > 0);
  btn.setAttribute('aria-label', n ? `お知らせ(未読 ${n} 件)` : 'お知らせ');
}
function addEntrance() {
  const t = $('title'); if (!t || $('newsBtn')) return;
  btn = document.createElement('button'); btn.type = 'button'; btn.id = 'newsBtn';
  btn.innerHTML = '<i aria-hidden="true"></i><span>お知らせ</span><b class="nwDot" aria-hidden="true"></b>';
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(null, 'user'); });
  for (const ev of ['touchstart', 'mousedown']) btn.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  t.appendChild(btn);
  paintDot();
}

// ---------------------------------------------------------------- 起動の時に 1 回だけ(新しい「重要」)
function autoOpen() {
  if (Q.get('newsauto') === '0' || Q.has('shot') || Q.has('autostart')) return;
  const it = items.find((x) => x.important && !isRead(x.id) && !st.auto.includes(x.id));
  if (!it) return;
  let calm = 0, tries = 0;
  const tick = () => {
    if (++tries > 600) return;   // 4 分たっても落ち着かなければ今回は出さない(入口の赤い点は残る)
    const A = window.__app, t = $('title'), ls = $('loadScreen'), T = window.__tut && window.__tut.state;
    const tutFirst = !Q.has('notut') && (T ? T.key == null && !T.veteran : tries < 40);   // 初めての人はチュートリアルの「やりますか?」が先(js/tutorial.js がまだ読めていなければ 16 秒まで待つ)
    const ok = A && A.ready && t && !t.classList.contains('hide') && t.classList.contains('uiSet') && (!ls || ls.classList.contains('hide'))
      && document.visibilityState === 'visible' && !isOpen() && !(T && T.open) && !tutFirst
      && !document.querySelector('#carHub:not(.hide),#carTut:not(.hide),#vsScreen:not(.hide),#optScreen:not(.hide),#credits:not(.hide)');
    calm = ok ? calm + 1 : 0;
    if (calm >= 4) { st.auto.push(it.id); save(); open(it.id, 'auto'); return; }   // ボタンの出る演出の後
    setTimeout(tick, 400);
  };
  setTimeout(tick, 800);
}

async function boot() {
  if (Q.has('nonews')) return;
  const tryAdd = () => { addEntrance(); if (!btn) setTimeout(tryAdd, 300); };
  tryAdd();
  const ok = await load();
  if (!ok) { if (btn) btn.classList.add('none'); return; }
  build(); paintDot(); autoOpen();
}
boot();

window.__news = {
  open: (id) => open(id || null, 'user'), close, isOpen, reload: async () => { const ok = await load(); paintDot(); return ok; },
  get state() { return { src, base, n: items.length, unread: items.filter((x) => !isRead(x.id)).map((x) => x.id), read: st.read.slice(), auto: st.auto.slice(), view, cur }; },
  reset: () => { st.read = []; st.auto = []; save(); paintDot(); },
};
