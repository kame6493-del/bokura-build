// 12/6 夜 持ち主「球場の見せ方の手直しも進めてください」(1.2.15・作業 stnext1215)。
// 課金の 15 件のうち 11 件が球場(単品 9・全部パック 2)。まだ持っていない球場を見る場面が少ないので、
// 試合の結果の画面に「次はこの球場で」を 1 つだけ置く(絵・名前・その球場の本当の特徴を 1 行)。押すと、その球場を開く画面(shop.js の openSheet)。
// アプリ版(shop/config.js の mode = 'shop')だけ。ブラウザ版はアプリへの今の案内のまま(ここでは何もしない)。
// 出す回数: 結果の画面まで行った 2 試合目から・1 日 1 回まで・× で閉じたら 3 日出さない・ほかの案内(キャリアの .cNudge・レビューのお願いの札)が出る結果には出さない・
//   キャリアの案内と合わせた 1 日 3 回(career_ui.js の r4walk.nudge.v1 の n)を超えない。持っている球場・全部パックの人には出さない。
// 選ぶ球場: 今日のオンライン対戦の球場がまだ開いていなければそれ(対戦なら買わずに守れる、と 1 行添える)。ほかは売れている順に 1 つずつ回す。
// 値段・品・確率・強さには触れない(見せ方だけ)。?nostnext=1 で出さない。?stnext=1 で回数の歯止めを外す(試験・撮影だけ)。
const KEY = 'r4walk.stNext.v1', NKEY = 'r4walk.nudge.v1', DAY = 864e5, X_DAYS = 3, MIN_GAMES = 2, N_MAX = 3;
const OFF = /[?&]nostnext=1/.test(location.search), FORCE = /[?&]stnext=1/.test(location.search);
// その球場の見どころ(js/stadiums.js の desc と同じ中身を短く。作りに無い事は書かない)
const LINE = {
  roof: '昼は屋根が開き、ナイターは閉じる。ガラスの壁の球場。',
  dome: '白い屋根の下。人工芝で、風の無い屋内の球場。',
  railside: '線路ぞいの左右非対称の球場。天然芝の内野。',
  bowl: '5 m の高い壁に囲まれた港の球場。',
  bay: '海辺の丸い屋根。昼は開き、ナイターは閉じる。',
  shore: '海からの強い風がよく吹く、海のそばの円い球場。',
  park: '街なかの野外の球場。ナイターが似合う人工芝。',
  ring: '大きな丸い屋根。広い外野と高いフェンス。',
  north: '観覧車の見える球場。天然芝と低いフェンス。',
  grove: '丸い屋根の横が開いていて、森が見える。',
  canal: '川ぞいの銀色の丸い屋根と 2 層のスタンド。',
};
const ORDER = ['roof', 'dome', 'railside', 'bowl', 'bay', 'shore', 'park', 'ring', 'north', 'grove', 'canal'];   // 12/6 までに売れた順(白樺 3・屋根 3・汽笛ヶ原 2・灯台坂 1)、その後は一覧の順
const NAME = { roof: '白樺ルーフパーク', dome: '屋根の球場', railside: '汽笛ヶ原ボールパーク', bowl: '灯台坂スタジアム', bay: '潮凪ドーム', shore: '海鳴りスタジアム', park: '杜ノ丘ボールパーク', ring: '銀輪ドーム', north: '観覧車の丘スタジアム', grove: '森かげドーム', canal: '舟灯ドーム' };
const dayStr = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shopOn = () => { const C = window.IPPOME_APP; return !!(C && C.mode === 'shop' && window.__ippomeShop && window.__ippomeShop.openSheet && typeof window.__ippomeOpen === 'function'); };
const isOpen = (k) => { try { const o = window.__ippomeShop.owned(); if (o.all || o[k]) return true; } catch (e) { /* 下へ */ } try { return !!window.__ippomeOpen(k); } catch (e) { return true; } };
export function vsToday() { try { return window.__vs && window.__vs.vsParkOf ? window.__vs.vsParkOf(Date.now()).id : ''; } catch (e) { return ''; } }

// 出す球場(無ければ null)。i は回す番
export function pick(s) {
  const rest = ORDER.filter((k) => !isOpen(k));
  if (!rest.length) return null;
  const v = vsToday();
  if (v && rest.includes(v)) return { id: v, vs: true };
  return { id: rest[(s.i || 0) % rest.length], vs: false };
}
function allowed(s, t) {
  if (FORCE) return true;
  if ((s.g || 0) < MIN_GAMES) return false;
  if (s.day === dayStr(t)) return false;
  if (s.x && t - s.x < X_DAYS * DAY) return false;
  const n = load(NKEY, {}); if (n.day === dayStr(t) && (n.n || 0) >= N_MAX) return false;
  const rv = window.__bpReviewLast; if (window.__bpReviewCard === 'shown' || (rv && rv.can && t - rv.t < 4000)) return false;
  return true;
}

const CSS = `.stNext{position:relative;display:block;grid-column:1 / -1;margin:12px 0 4px;border-radius:12px;border:2px solid #d1eefd;background:#06264a;color:#fff;box-shadow:0 3px 10px rgba(0,0,0,.35);text-align:left;min-width:0}
.stNext .stNextGo{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:6px 40px 6px 6px;border:0;background:none;color:inherit;font:inherit;cursor:pointer;text-align:left;min-height:0}
.stNext img{flex:0 0 auto;width:104px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;display:block;background:#0b3a66}
.stNext .stNextTx{display:flex;flex-direction:column;gap:1px;min-width:0}
.stNext .stNextH{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.stNext .stNextH small{font-size:11.5px;font-weight:800;color:#9fd8ff;letter-spacing:.04em}
.stNext .stNextH b{font-size:15px;font-weight:900;line-height:1.25}
.stNext .stNextL{font-size:12px;font-weight:700;line-height:1.4;color:#e4f0fb}
.stNext .stNextV{font-size:11.5px;font-weight:800;line-height:1.35;color:#ffe04a}
.stNext .stNextX{position:absolute;right:6px;top:50%;margin-top:-15px;width:30px;height:30px;border-radius:50%;border:2px solid rgba(255,255,255,.7);background:transparent;color:#fff;font:900 15px/1 system-ui,sans-serif;cursor:pointer;padding:0}
@media (max-width:420px){.stNext img{width:88px}.stNext .stNextH b{font-size:14px}}
@media (max-height:500px){.stNext{margin:6px 0 0}.stNext .stNextGo{padding:4px 40px 4px 4px}.stNext img{width:76px}.stNext .stNextTx{flex-direction:row;flex-wrap:wrap;column-gap:10px;align-items:baseline}}`;

function cardHtml(p) {
  return `<button type="button" class="stNextGo"><img src="img/stadium_thumbs/${p.id}.jpg" alt="">`
    + `<span class="stNextTx"><span class="stNextH"><small>次はこの球場で</small><b>${esc(NAME[p.id] || p.id)}</b></span><span class="stNextL">${esc(LINE[p.id] || '')}</span>`
    + `${p.vs ? '<span class="stNextV">今日のオンライン対戦の球場。対戦なら買わずに守れます</span>' : ''}</span></button>`
    + '<button type="button" class="stNextX" aria-label="閉じる">×</button>';
}
// 結果の画面の一番下に差し込む。where: 'game'(#result)か 'career'(#carRes)
export function place(where, opts) {
  if (OFF || !shopOn()) return false;
  const t = Date.now(), s = load(KEY, {});
  if (!(opts && opts.counted)) { s.g = (s.g || 0) + 1; save(KEY, s); }
  if (!allowed(s, t)) return false;
  // 12/6 夜 持ち主「カードは結果の一番下に移してください」: 守備の評価が最初から見える広さのまま、スクロールの中の最後に置く
  let box, host;
  if (where === 'career') {
    box = document.querySelector('#carRes:not(.hide) .carSheet.res:not(.done)');
    if (!box || box.querySelector('.cNudge')) return false;   // キャリアの案内が出ている結果には重ねない
    host = box;   // キャリアの結果は板ごとスクロールする: 一番下(X でシェアの下)
  } else {
    box = document.querySelector('#result:not(.hide) .sheet.res');
    host = box && box.querySelector('#resBody');   // 試合の結果はこの中だけがスクロールする: タイルの下
  }
  if (!box || !host || box.querySelector('.stNext')) return false;
  const p = pick(s); if (!p) return false;
  if (!document.getElementById('stNextCss')) { const st = document.createElement('style'); st.id = 'stNextCss'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.className = 'stNext'; el.setAttribute('role', 'note'); el.dataset.id = p.id; el.innerHTML = cardHtml(p);
  const stop = (e) => e.stopPropagation();
  ['pointerdown', 'mousedown'].forEach((ev) => el.addEventListener(ev, stop));
  el.addEventListener('touchstart', stop, { passive: true });
  el.querySelector('.stNextGo').addEventListener('click', (e) => {
    e.stopPropagation(); const q = load(KEY, {}); q.go = Date.now(); q.goId = p.id; save(KEY, q);
    try { window.__ippomeShop.openSheet(p.id); } catch (er) { /* なし */ }
  });
  el.querySelector('.stNextX').addEventListener('click', (e) => { e.stopPropagation(); const q = load(KEY, {}); q.x = Date.now(); save(KEY, q); el.remove(); });
  host.appendChild(el);
  // 出した印: 1 日 1 回・次の球場へ回す・キャリアの案内と合わせた 1 日の数
  s.day = dayStr(t); s.i = (s.i || 0) + (p.vs ? 0 : 1); s.last = p.id; s.n = (s.n || 0) + 1; save(KEY, s);
  const n = load(NKEY, {}); if (n.day === dayStr(t)) { n.n = (n.n || 0) + 1; save(NKEY, n); }
  window.__bpStNext = { id: p.id, vs: p.vs, where, t };
  return true;
}

// ---------------------------------------------------------------- きっかけ(結果を出す関数を外から包む。review_ask.js と同じ形)
let lastT = 0;
// 結果の画面の枠(#result の .sheet)は試合ごとに作り直されないので、前の試合の札を先に外す
const clearOld = () => { document.querySelectorAll('.stNext').forEach((e) => e.remove()); };
function after(where, ok) {
  clearOld();
  if (!ok) return;
  const t = Date.now(); if (t - lastT < 1500) return; lastT = t;   // キャリアの試合は両方の包みを通るので 1 回だけ数える
  setTimeout(() => { try { place(where); } catch (e) { console.warn('stnext', e); } }, 60);
}
function hookCareer() {
  const C = window.__career; if (!C || !C.ui || !C.ui.result) return false; if (C.ui.__stnHooked) return true;
  const or = C.ui.result.bind(C.ui);
  C.ui.result = function (r) { clearOld(); const x = or(r); try { lastT = 0; after('career', r && !r.done); } catch (e) { /* なし */ } return x; };
  C.ui.__stnHooked = true; return true;
}
function hookGame() {
  const a = window.__app, ui = a && a.ui; if (!ui || !ui.result) return false; if (ui.__stnHooked) return true;
  const or = ui.result.bind(ui);
  ui.result = function (r) {
    clearOld(); const x = or(r);
    try { if (r && r.kind === 'game' && !r.stopped && document.querySelector('#result:not(.hide)')) after('game', true); } catch (e) { /* なし */ }
    return x;
  };
  ui.__stnHooked = true; return true;
}
if (!OFF) { let n = 0; const t = setInterval(() => { const a = hookCareer(), b = hookGame(); if ((a && b) || ++n > 240) clearInterval(t); }, 500); }
window.__bpStNextApi = { place, pick, vsToday, LINE, ORDER };
