// 12/1 毎回引きたくなる仕組み(持ち主 9:30「毎回引きたくなるような感じの仕組み作ってください」)。引くのは今までどおり BP と券だけ(お金では引けない)。
//   1. 毎日最初の 1 回は半額(50 BP)。日付が変わると戻る(端末の日付。points.js の today と同じ)。
//   2. ステップアップ 10 回: 5 段。段が進むごとに確定の中身が良くなる。5 段目のあとは 1 段目へ。
//        1 段 900 BP: 10 回目 SR 以上(SR 80%・SSR 20% = 今の 10 回と同じ)
//        2 段 900 BP: 10 回目 SR 以上(SR 70%・SSR 30%)
//        3 段 1,000 BP: 9・10 回目 SR 以上(SR 80%・SSR 20%)
//        4 段 1,000 BP: 9 回目 SR 以上(80%・20%)・10 回目 SR 以上(70%・30%)
//        5 段 1,400 BP: 10 回目 SSR 確定
//      5 段で 50 回 5,200 BP(今の 10 回 ×5 は 4,500 BP)。確定の枠のほかは 今の 1 回ずつと同じ表(球場 0.2% も同じ)。天井の点・球場メダルは 1 回 1 つで同じ。
//      SSR の数の見込み: 今の 10 回 ×5 = 2.35 個(4,500 BP)/ ステップ 5 段 = 3.69 個(5,200 BP)。天井の分を入れて BP あたり 約 1.27 倍。
//   3. 今日のピックアップ: 日替わりで SSR の道具 1 つ。SSR の中で その道具が出る割合を 25% に上げる(SSR の確率そのものは変えない)。
//      イベントのピックアップ(events.js)と重なる時は、イベントの道具を先に取り、残りの中から選ぶ。
//   4. 図鑑: 道具ごと・レア度ごとの集め具合と「あと何個で一式」。そろうと称号(名前だけ。品は付けない = コンプガチャではない)。
//   5. 10 回の結果をシェア(X): 札 10 枚の絵(1200×630)と文。share_x.js の確かめの画面を使う。
// 確率・中身は全部「出る物と確率」に出す(ratesExtra)。見せかけの残り時間・期待だけさせる札は出さない。
// 12/1 アプリ版は BP を買える(有償の BP)。半額・ステップアップは points.js の spend を通るので、有償の BP で引いても同じ扱い(無料の BP から先に使う)。
// 保存は localStorage の r4walk.gacha.plus.v1(端末の中)。
// 12/1 長く楽しめる釣り合い(docs/balance_1201.md): 図鑑に「節目」(集めた種類 10・25・50・75・100)。ごほうびは称号とカードの枠(js/cosmetics.js の comp zkN)だけ。
//   ガチャの品・BP・券は付けない。☆(gear.js の限界突破の星)を図鑑の札に出す。次の新しい道具の回(日付と数)も出す。
import COS, { ZK_STEPS, ZK_REWARD, CAT as COS_CAT } from './cosmetics.js';
const KEY = 'r4walk.gacha.plus.v1';
export const HALF = 50, DAILY_SHARE = 0.25;
export const STEPS = [
  { cost: 900, sure: { 9: { SR: 0.8, SSR: 0.2 } }, txt: '10回目 SR 以上' },
  { cost: 900, sure: { 9: { SR: 0.7, SSR: 0.3 } }, txt: '10回目 SR 以上(SSR 30%)' },
  { cost: 1000, sure: { 8: { SR: 0.8, SSR: 0.2 }, 9: { SR: 0.8, SSR: 0.2 } }, txt: 'SR 以上2枚' },
  { cost: 1000, sure: { 8: { SR: 0.8, SSR: 0.2 }, 9: { SR: 0.7, SSR: 0.3 } }, txt: 'SR 以上2枚(1枚は SSR 30%)' },
  { cost: 1400, sure: { 9: { SSR: 1 } }, txt: 'SSR 確定' },
];
export const TITLES = { glove: 'グラブ通', spike: 'スパイク通', band: 'リストバンド通', sleeve: 'スリーブ通', SSR: '金の収集家', all: '道具博士' };
let G = null;   // gear.js から渡される物(bind)
export function bind(o) { G = o; }

const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fresh = () => ({ v: 1, half: '', step: 0, cyc: 0 });
function load() { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') return { ...fresh(), ...j }; } catch (e) { /* */ } return fresh(); }
function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 残せなくても遊べる */ } }
// ---------------------------------------------------------------- 1. 毎日最初の 1 回は半額
export const halfOk = () => load().half !== dayKey();
export function useHalf() { const S = load(); S.half = dayKey(); save(S); }
// ---------------------------------------------------------------- 2. ステップアップ
export function stepNow() { const S = load(); const i = ((S.step % STEPS.length) + STEPS.length) % STEPS.length; return { i, ...STEPS[i] }; }
export function stepAdvance() { const S = load(); S.step = (S.step + 1) % STEPS.length; if (S.step === 0) S.cyc++; save(S); }
// 10 回のうち i 回目(0 始まり)の確定の表。無ければ null(ふつうの 1 回)
export const stepSure = (st, i) => (st.sure && st.sure[i]) || null;
// ---------------------------------------------------------------- 3. 今日のピックアップ
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// 返り: [{ ids, share, why }](イベント → 今日 の順)。gear.js の within が使う
export function pickups(evPk) {
  const out = [];
  if (evPk && evPk.ids && evPk.ids.length && evPk.share > 0) out.push({ ids: evPk.ids.slice(), share: evPk.share, why: 'event' });
  const d = daily(evPk); if (d) out.push({ ids: [d], share: DAILY_SHARE, why: 'daily' });
  return out;
}
export function daily(evPk) {
  if (!G) return null;
  const taken = new Set((evPk && evPk.ids) || []);
  const L = G.ITEMS.filter((x) => x.rar === 'SSR' && !taken.has(x.id));
  if (!L.length) return null;
  return L[hash('pk' + dayKey()) % L.length].id;
}
// ---------------------------------------------------------------- 4. 図鑑
export function zukan(S0) {
  const S = S0 || G.load(), own = (id) => !!S.own[id];
  // 12/1 夜 第7弾の着せ替え(slot 'cos')も図鑑の段に(一式の称号は無い)
  const keys = G.ITEMS.some((x) => x.slot === 'cos') ? [...G.SLOT_KEYS, 'cos'] : G.SLOT_KEYS;
  const bySlot = keys.map((k) => { const L = G.ITEMS.filter((x) => x.slot === k); const got = L.filter((x) => own(x.id)).length; return { k, name: k === 'cos' ? '着せ替え(第7弾)' : G.SLOTS[k].name, got, n: L.length, title: TITLES[k], done: got === L.length,
    rar: G.RAR_KEYS.map((r) => { const R = L.filter((x) => x.rar === r); return { r, got: R.filter((x) => own(x.id)).length, n: R.length }; }) }; });
  const ssr = G.ITEMS.filter((x) => x.rar === 'SSR'), ssrGot = ssr.filter((x) => own(x.id)).length;
  const all = G.ITEMS.length, allGot = G.ITEMS.filter((x) => own(x.id)).length;
  const titles = bySlot.filter((b) => b.done && b.title).map((b) => b.title).concat(ssrGot === ssr.length ? [TITLES.SSR] : [], allGot === all ? [TITLES.all] : []);
  // 12/1 節目: 集めた種類の数(cosmetics.js の compDone と同じ数え方 = 持っている道具の数)
  const kinds = Object.keys(S.own || {}).length;
  const ms = ZK_REWARD ? ZK_STEPS.map((n) => ({ n, done: kinds >= n, rw: COS_CAT.filter((c) => c.comp === 'zk' + n) })) : [];
  const stars = Object.values(S.own || {}).reduce((a, o) => a + (G.starOf ? G.starOf(o) : 0), 0);
  return { bySlot, ssr: { got: ssrGot, n: ssr.length }, all: { got: allGot, n: all }, titles, kinds, ms, stars };
}
// ---------------------------------------------------------------- 画面(gear.js の render の後に足す)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => (v * 100 >= 10 ? (v * 100).toFixed(1) : (v * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) + '%';
function panelHtml() {
  const bp = G.Pt.balance(), st = stepNow(), half = halfOk(), Z = zukan(), dk = daily(G.Ev.pickup()), dx = dk && G.BY_ID[dk];
  const busy = G.isBusy();
  return `<div class="gpPanel">
    ${half ? `<div class="gpHalf"><b>今日の1回目は半額</b><small>「1回」が${HALF} BP。日付が変わるとまた半額になります</small></div>` : ''}
    <div class="gpStep"><div class="gpStepH"><b>ステップアップ10回</b><small>段${st.i + 1} / ${STEPS.length}</small></div>
      <ol class="gpDots">${STEPS.map((s, i) => `<li class="${i < st.i ? 'gone' : i === st.i ? 'now' : ''}${i === STEPS.length - 1 ? ' last' : ''}"><i>${i + 1}</i><small>${esc(s.txt)}</small></li>`).join('')}</ol>
      <button class="gcPull gpStepBtn" data-pull="step"${G.lack ? G.lack(st.cost, bp) : busy || bp < st.cost ? ' disabled' : ''}>段${st.i + 1}を引く<small>${st.cost.toLocaleString()} BP・${esc(st.txt)}</small></button></div>
    ${dx ? `<div class="gpPk">${G.iconHtml(dk, 0, 'sm')}<span><b>今日のピックアップ</b><small>${esc(dx.name)}・SSR の中で${Math.round(DAILY_SHARE * 100)}%(日替わり)</small></span></div>` : ''}
    <button class="gpZkBtn" data-gp="zukan"><b>図鑑</b><small>${Z.all.got} / ${Z.all.n}${Z.titles.length ? `・称号${Z.titles.length}` : ''}</small><em>${esc(nextHint(Z))}</em></button>
  </div>`;
}
function nextHint(Z) {
  const nm = Z.ms && Z.ms.find((m) => !m.done);   // 12/1 次の節目(枠・称号)
  if (nm) return `次の節目${nm.n}種まであと${nm.n - Z.kinds}(${nm.rw.map((c) => (c.kind === 'frame' ? '枠' : '称号') + '「' + c.name + '」').join('・')})`;
  const near = Z.bySlot.filter((b) => !b.done && b.k !== 'cos').sort((a, b) => (a.n - a.got) - (b.n - b.got))[0];
  return near ? `${near.name}一式まであと${near.n - near.got}` : (Z.all.got === Z.all.n ? '全部そろいました' : '');
}
export function afterRender(el, view) {
  if (!G || !el) return;
  try {
    if (view === 'main') {
      const sheet = el.querySelector('.gcSheet'); if (!sheet || sheet.querySelector('.gpPanel')) return;
      const at = sheet.querySelector('.gcPulls');
      const w = document.createElement('div'); w.innerHTML = panelHtml(); const p = w.firstElementChild;
      if (at && at.parentNode) at.parentNode.insertBefore(p, at.nextSibling); else sheet.appendChild(p);
      // 「1 回」のボタン: 今日の 1 回目は 50 BP と書き、50 BP あれば押せる
      const b1 = sheet.querySelector('[data-pull="bp1"]');
      if (b1 && halfOk()) { const s = b1.querySelector('small'); if (s) s.innerHTML = `<s>${G.Pt.COST1}</s> ${HALF} BP`; b1.classList.add('gpHalfOn'); const bp1 = G.Pt.balance(); if (!G.isBusy() && bp1 >= HALF) { b1.disabled = false; b1.removeAttribute('data-short'); } else if (b1.dataset.short) b1.dataset.short = String(HALF - bp1); }   // 12/1 夜 足りない時の「あと ○ BP」も半額で数える
    } else if (view === 'rates') {
      const sheet = el.querySelector('.gcSheet'); if (!sheet || sheet.querySelector('.gpRates')) return;
      const w = document.createElement('div'); w.innerHTML = ratesExtra(); sheet.appendChild(w.firstElementChild);
    }
  } catch (e) { console.warn('gachaplus', e); }
}
// 「出る物と確率」に足す: ステップアップの確定の表(道具ごと)・今日のピックアップ・半額
function ratesExtra() {
  const tbls = []; const seen = {};
  STEPS.forEach((s, i) => { for (const [k, t] of Object.entries(s.sure)) { const key = JSON.stringify(t); (seen[key] || (seen[key] = { t, where: [] })).where.push(`${i + 1}段の${+k + 1}回目`); } });
  const one = (t) => { const rows = []; for (const r of ['SSR', 'SR']) { if (!t[r]) continue; const w = G.withinRar(r); rows.push(`<tr class="h"><th colspan="3">${r}合計${pct(t[r])}</th></tr>`); for (const x of G.ITEMS.filter((y) => y.rar === r)) rows.push(`<tr><td>${G.iconHtml(x.id, 0, 'sm')}</td><td>${esc(x.name)}</td><td class="p">${pct(t[r] * w[x.id])}</td></tr>`); } return rows.join(''); };
  const dk = daily(G.Ev.pickup()), dx = dk && G.BY_ID[dk];
  return `<div class="gpRates">
    <h2 class="gcH">ステップアップ10回</h2>
    <p class="gcNote">5段で1周します(引くと次の段へ。5段目の次は1段目)。確定の回のほかは上の「1回ごと」の表で決まります。天井の点・球場メダルは1回ごとに1つです。</p>
    <table class="gcT"><tr><th>段</th><th>BP</th><th>確定</th></tr>${STEPS.map((s, i) => `<tr><td>${i + 1}</td><td>${s.cost.toLocaleString()}</td><td>${esc(s.txt)}</td></tr>`).join('')}</table>
    ${Object.values(seen).map((o) => `<details class="gpDet"><summary>${esc(o.where.join('・'))}の表</summary><table class="gcT">${one(o.t)}</table></details>`).join('')}
    <h2 class="gcH">今日のピックアップ・半額</h2>
    <p class="gcNote">${dx ? `今日は「${esc(dx.name)}」。SSR が出た時、その中でこの道具になる割合が${Math.round(DAILY_SHARE * 100)}%です(上の表の数に入っています)。日付が変わると別の SSR に替わります。` : ''}
    毎日最初の1回(「1回」のボタン)は${HALF} BP です。中身と確率はふだんの1回と同じです。</p>
    <p class="gcNote">図鑑の称号は名前だけです。図鑑の節目(集めた種類の数)でもらえるのは称号とカードの枠(見た目)だけです。道具・BP・券はもらえません。</p>
    <p class="gcNote">☆(限界突破の星): Lv5の道具が被ると☆1〜☆5が付き、札の縁が光ります。見た目だけで、能力は上がりません。</p></div>`;
}
// ---------------------------------------------------------------- 図鑑の画面(ガチャの画面の上に重ねる)
function zukanHtml() {
  const S = G.load(), Z = zukan(S);
  return `<div class="gpZk"><div class="gcSheet">
    <div class="gcTop"><button class="gcBack" data-gp="zclose">戻る</button><h1>図鑑</h1><span class="gpZkN">${Z.all.got} / ${Z.all.n}</span></div>
    ${msHtml(Z)}
    <div class="gpTitles">${Object.entries(TITLES).map(([k, n]) => { const on = Z.titles.includes(n); const b = Z.bySlot.find((x) => x.k === k);
      const left = b ? b.n - b.got : k === 'SSR' ? Z.ssr.n - Z.ssr.got : Z.all.n - Z.all.got;
      return `<span class="${on ? 'on' : ''}"><b>${esc(n)}</b><small>${on ? '手に入れた' : `${b ? esc(b.name) + ' 一式' : k === 'SSR' ? 'SSR 全部' : '全部'}まであと${left}`}</small></span>`; }).join('')}</div>
    ${Z.bySlot.map((b) => `<h2 class="gcH">${esc(b.name)} <small>${b.got} / ${b.n}${b.done ? '・そろった' : `・あと${b.n - b.got}`}</small></h2>
      <div class="gpZkRar">${b.rar.map((r) => `<span class="r${r.r}">${r.r} ${r.got}/${r.n}</span>`).join('')}</div>
      <div class="gpZkGrid">${G.ITEMS.filter((x) => x.slot === b.k).map((x) => S.own[x.id] ? `<i class="gpZkI" title="${esc(x.name)}">${G.iconHtml(x.id, S.own[x.id].lv, 'sm', G.starOf ? G.starOf(S.own[x.id]) : 0)}</i>` : `<i class="gpZkI no r${x.rar}"><em>${x.rar}</em></i>`).join('')}</div>`).join('')}
    <p class="gcNote">一式の称号は名前だけです。節目の称号と枠は選手カードで使えます(見た目だけ。道具・BP・券は付きません)。まだ持っていない道具は形を伏せています。</p></div></div>`;
}
// 12/1 図鑑の節目(集めた種類の数 → 称号・カードの枠)と ☆ の合計・次の新しい道具
function msHtml(Z) {
  const nw = G.nextWave ? G.nextWave() : null, d = nw ? new Date(nw.f) : null;
  const rw = (m) => m.rw.map((c) => `<span class="gpRw ${c.kind}">${c.kind === 'frame' ? `<i class="lkSw frame ${COS.frameClass(c.id)}"></i>枠` : '称号'}「${esc(c.name)}」</span>`).join('');
  return `${Z.ms.length ? `<div class="gpMs"><b>図鑑の節目 <small>集めた${Z.kinds}種</small></b>${Z.ms.map((m) => `<div class="gpMsR${m.done ? ' on' : ''}"><em>${m.n}</em><span>${rw(m)}</span><small>${m.done ? '手に入れた' : `あと${m.n - Z.kinds}`}</small></div>`).join('')}
    <small class="gpMsN">見た目だけのごほうびです(選手カードの枠と称号)。道具・BP・券はもらえません。</small></div>` : ''}
    <div class="gpZkSub">${Z.stars ? `<span>☆の合計${Z.stars}</span>` : ''}${d ? `<span>次の新しい道具: ${d.getMonth() + 1}/${d.getDate()}から${nw.n}種</span>` : ''}</div>`;
}
let hooked = null;
export function hook(el) {
  if (!el || hooked === el) return; hooked = el;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gp]'); if (!b) return;
    const a = b.dataset.gp;
    if (a === 'zukan') { const w = document.createElement('div'); w.innerHTML = zukanHtml(); el.appendChild(w.firstElementChild); }
    else if (a === 'zclose') { const z = el.querySelector('.gpZk'); if (z) z.remove(); }
  });
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-act="gpshare"]'); if (b) { e.preventDefault(); shareTen(b); } });
}
// ---------------------------------------------------------------- 5. 10 回の結果をシェア
let lastRes = null;
export function onDone(box, res) {
  if (!box || !res || res.length < 10) return;
  lastRes = res.slice();
  const btns = box.querySelector('.gxBtns'); if (!btns || btns.querySelector('.gpShare')) return;
  const b = document.createElement('button'); b.className = 'gpShare'; b.dataset.act = 'gpshare'; b.type = 'button'; b.textContent = 'X でシェア';
  btns.appendChild(b);
}
const RCOL = { N: '#9aa7b8', R: '#3f8cff', SR: '#b45cff', SSR: '#ffc21a', ST: '#ffffff' };
function loadImg(u) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; }); }
export async function shareCanvas(res) {
  const W = 1200, H = 630, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const bg = g.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H * 0.45, 760); bg.addColorStop(0, '#1d2f7a'); bg.addColorStop(0.6, '#0a1440'); bg.addColorStop(1, '#03061a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.6})`; g.fillRect(Math.random() * W, Math.random() * H * 0.5, 2, 2); }
  const n = {}; for (const r of res) { const t = r.st ? 'ST' : r.rar; n[t] = (n[t] || 0) + 1; }
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 46px "Dela Gothic One",sans-serif'; g.fillText('ぼくらのボールパーク ガチャ 10 回', W / 2, 76);
  const sum = ['ST', 'SSR', 'SR', 'R', 'N'].filter((t) => n[t]).map((t) => `${t === 'ST' ? '球場' : t} ×${n[t]}`).join('  ');
  g.font = '900 30px "Dela Gothic One",sans-serif'; g.fillStyle = '#ffe58a'; g.fillText(sum, W / 2, 124);
  const cw = 196, ch = 196, gap = 20, x0 = (W - (cw * 5 + gap * 4)) / 2, y0 = 160;
  const imgs = await Promise.all(res.map((r) => r.st ? loadImg(`img/stadium_thumbs/${r.st}.jpg`) : loadImg(`img/gear/items/${(G.BY_ID[r.id] || {}).art}.webp`)));
  res.forEach((r, i) => {
    const t = r.st ? 'ST' : r.rar, x = x0 + (i % 5) * (cw + gap), y = y0 + Math.floor(i / 5) * (ch + gap), it = r.st ? null : G.BY_ID[r.id];
    g.save(); g.shadowColor = RCOL[t]; g.shadowBlur = t === 'SSR' || t === 'ST' ? 30 : t === 'SR' ? 18 : 0;
    const cg = g.createLinearGradient(x, y, x, y + ch);
    if (t === 'ST') { cg.addColorStop(0, '#ff4d6d'); cg.addColorStop(0.5, '#3fa9ff'); cg.addColorStop(1, '#b45cff'); }
    else { cg.addColorStop(0, t === 'SSR' ? '#c98a00' : t === 'SR' ? '#6a2cc0' : t === 'R' ? '#1b4fb0' : '#4a5568'); cg.addColorStop(1, t === 'SSR' ? '#5a3200' : t === 'SR' ? '#2a0c66' : t === 'R' ? '#0a2260' : '#1a2030'); }
    g.fillStyle = cg; g.beginPath(); g.roundRect ? g.roundRect(x, y, cw, ch, 16) : g.rect(x, y, cw, ch); g.fill(); g.restore();
    g.lineWidth = 4; g.strokeStyle = RCOL[t]; g.beginPath(); g.roundRect ? g.roundRect(x, y, cw, ch, 16) : g.rect(x, y, cw, ch); g.stroke();
    const im = imgs[i];
    if (im) { g.save(); if (it && 'filter' in g) g.filter = it.fx === 'inv' ? 'grayscale(1) brightness(1.6)' : it.fx === 'gold' ? 'sepia(1) saturate(3) hue-rotate(5deg) brightness(1.1)' : it.fx === 'blue' ? 'sepia(1) saturate(3) hue-rotate(180deg)' : it.dh ? `hue-rotate(${it.dh}deg) saturate(1.15)` : 'none';
      if (r.st) g.drawImage(im, x + 10, y + 46, cw - 20, (cw - 20) * 9 / 16); else g.drawImage(im, x + 43, y + 40, 110, 110); g.restore(); }
    g.fillStyle = '#fff'; g.font = '900 22px "Dela Gothic One",sans-serif'; g.fillText(t === 'ST' ? '球場' : t, x + cw / 2, y + 30);
    g.font = '700 17px sans-serif'; const nm = r.st ? (G.stName(r.st)) : it ? it.name : ''; g.fillText(nm.length > 10 ? nm.slice(0, 10) + '…' : nm, x + cw / 2, y + ch - 16);
  });
  g.font = '700 22px sans-serif'; g.fillStyle = '#cfe0ff'; g.fillText('BP は試合・課題・ログインでたまるポイント', W / 2, H - 22);   // 12/1 アプリ版は BP も買えるので「お金では買えません」を外した
  return { cv, n };
}
async function shareTen(btn) {
  if (!lastRes) return;
  if (btn) btn.disabled = true;
  try {
    const { cv, n } = await shareCanvas(lastRes);
    const M = await import('./share_x.js?v=1128n');
    const top = ['ST', 'SSR', 'SR'].filter((t) => n[t]).map((t) => `${t === 'ST' ? '球場' : t} ×${n[t]}`).join('・');
    const body = top ? `ガチャ 10 回で ${top} が出た!` : 'ガチャ 10 回を引いた!';
    const text = M.withTags(`${body}\n守備の道具を集めて外野を守る`, false);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    window.__bpShareLast = { kind: 'gacha10', text, image: cv.toDataURL('image/jpeg', 0.85) };
    M.sheet({ blob, name: 'gacha10.png', text, alt: 'ガチャ 10 回の結果' });
  } catch (e) { console.warn('share gacha', e); }
  finally { if (btn) btn.disabled = false; }
}
try { window.__gachaPlus = { STEPS, HALF, halfOk, stepNow, pickups, daily, zukan, shareCanvas, get state() { return load(); } }; } catch (e) { /* */ }
