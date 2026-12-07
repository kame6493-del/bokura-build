// アプリ版だけに入る球場の鍵と買い物(RevenueCat)。tools/make_www.py が index.html に差し込む。ゲーム本体のコードは変えない。
// 設定は shop/config.js(window.IPPOME_APP): mode = 'koshien_only'(浜風だけの版。ほかの球場は「近日追加」)か 'shop'(買い物あり)。
// 値段はストアの priceString から出す(ここには書かない)。
// 11/18〜25 球場: <球場の product>(例 bokura_dome)と全部パック bokura_all(買い切り)。権利も同じ名前
// 11/26 持ち主「もっとジャブジャブ課金したくなるようなシステム」(売り物の表 store/iap_1126.md、商品 ID は shop/products.js):
//   着せ替え(買い切り。単品・セット・まとめ)・はじめてパック(1 回だけ)・シーズンパス(月の自動更新)・ボールが飛んでくる券(消耗型 5/15/40 枚)
//   能力・UZR に効く物は無い(見た目・集める・便利だけ)。くじ引きは無い。作り物の締め切りは出さない。
//   ゲームの側(site の js/cosmetics.js・js/locker.js)には window.__bpStore を渡す: owns(着せ替え)・passActive・priceOf・buyItem・openShop
// 球場を選ぶ画面(site の stadium_picker.js)は、決定の時に window.__ippomeOpen(id)(gate.js)を見て、開いていなければ window.__ippomeShop.openSheet(id) を呼ぶ。
// 11/27 持ち主「課金したら良い感じに能力上がりやすいみたいなの付けて」「課金圧そこそこ強めに」(表は store/iap_boost_1127.md): 守備のキャリアの成長
//   成長ブースト(買い切り・権利 bokura_boost)・特訓チケット(消耗)・能力アップの特訓(消耗)。11/26 の「能力・UZR に効く物は無い」は持ち主が取り消した(着せ替え・パス・券は今まで通り見た目と便利だけ)
//   消耗の数は site と同じ localStorage の r4walk.boost.v1 に足す(使うのは site の js/career.js)。くじ引きは無い(決まった数だけ上がる)
// 試験では window.__IPPOME_PURCHASES に RevenueCat の Purchases と同じ形の物を入れて動かす(tools/check_app.py・tools/shop2_test_1126.py)。
import { STADIUMS } from '../js/stadiums.js';
import COS from '../js/cosmetics.js';
import { SINGLE, SETS, ALL as LOCKER_ALL, STARTER, FIRST, PASS, TIX, GROW, GACHA, BPPACK, BPFIRST, BP_N, BPPASS, BPPASS_Y, EVPACK, single, ent, productsFor, ALL_IDS } from './products.js';
// 12/1 11 時 持ち主「長く楽しめるようなバランス」「課金圧も良い感じで」: BP 月パス(grantBpPass・bppassHtml)と期間限定のパック(evpackHtml)。
//   どちらも BP を買う画面(openBpBuy)とショップの BP の棚にだけ出す。ガチャの画面からは「BP を買う」の下の 1 行だけ(site の js/gear.js の passHintHtml)。
//   月パスの BP は有償の BP(180 日で消える)。入った日の 1,000 BP は 入った日の印(権利の latestPurchaseDate)ごとに 1 回、毎日の 300 BP は日付ごとに 1 回。
// 12/1 10:40 持ち主「ガチャ…課金して追加ポイント買える追加できるようにして」→「BP を売る(年齢区分が上がる)」を選んだ(11/29 の「全年齢のまま」を上書き)。
//   BP のパック(消耗型 bp_bp_*)を買うと、site の js/points.js の有償の BP に足す(購入の記録ごとに 1 回だけ・180 日で消える・無料の BP から先に使う)。
//   入口: ガチャの画面の BP の札の「＋」・BP が足りない時の「BP を買う」・ショップの「BP」の棚。どれも openBpBuy の画面(消える日・払い戻しなし・確率の場所・未成年の方へ)を通す。
//   ストアに BP の品が無い時(ブラウザ版・登録の前)は、どこにも出さない(__bpStore.bp が false)。
// 12/1 夜 持ち主「課金圧ですが良い感じになるようにしてください」: 得を数で(BP の段に「10 回あたり ¥」・月パスに「ガチャ 3 回分」「10 回あたり ¥」)。
//   ガチャの画面の案内(site の js/gear.js の offerHtml)へ 月パスの通貨(bppassOffer の cur)と 期間限定のパック(evpackOffer)を渡す。
//   足りない時に開いた BP を買う画面には「あと ○ BP で引けます」(openBpBuy の need)。球場を開く画面にガチャ・球場メダルの道も 1 行(買う前に知れるように)。
//   シーズンパスの「受け取りそびれ」の札は × で 3 日出さない(前は次の日にまた出た)
// 12/1 20:05 持ち主「じゃあこれやって」(4 つの案):
//   1. 未成年の月の上限: はじめて買う時に年齢の区分を 1 回だけ聞く(15 歳以下・16〜19 歳・20 歳以上)。月(日本時間)の合計が 15 歳以下 5,000 円・16〜19 歳 10,000 円を
//      超える買い物は、買う前に止める(ageGate)。区分は上の年齢には変えられない(下げるのはできる。オプションの「データ」から)。localStorage の bp.age.v1 と RevenueCat の属性 age_band。
//   2. 期間限定のパック: 7,000 BP + 着せ替え(products.js)。「いちばんお得」の札は 1 円あたりを比べて本当の時だけ(evpackDeal)。
//   3. BP 月パスの初月の値引き(ストアのはじめての人向けの値引き): RevenueCat の introPrice があれば「初月 ¥160 → 2か月目から ¥480」(bppassHtml)。無ければ前のまま。
//   4. 欲しくなる物: 第7弾の着せ替え(site の js/cosmetics.js の W7・js/gear.js)。ショップに「BP で買える着せ替え」の棚(w7Html)。強さは増やさない。

const C = window.IPPOME_APP || { mode: 'koshien_only' };
// 11/25 持ち主「甲子園だけでいい それ以外課金開放」: 無料は浜風(koshien)だけ。屋根の球場を含む 11 球場が 1 つずつ、全部パック
const PAID = STADIUMS.filter((s) => s.paid && s.product);
const KEYS = PAID.map((s) => s.id);
const INFO = Object.fromEntries(PAID.map((s) => [s.id, s]));
const ALL = { product: 'bokura_all', ent: 'bokura_all' };
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LS = {
  get(k, d) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const TERMS = 'https://yurustudio.github.io/bokuranoballpark/terms.html';
const EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY = 'https://yurustudio.github.io/bokuranoballpark/privacy.html';
const NOPRICE = new URLSearchParams(location.search).has('noprice');   // 11/27 ストアの写真を撮る時(成長の棚の値段を出さない)

let owned = window.__ippomeOwned || (() => { try { return JSON.parse(localStorage.getItem('ippome.owned') || '{}') || {}; } catch (e) { return {}; } })();
window.__ippomeOwned = owned;
// 11/26 着せ替え・パス・はじめてパックの答え(ストアの答えを端末にも覚える: ネットが無い時もそのまま使える)
let cos = LS.get('bp.store.v1', { items: {}, pass: 0, starter: false, bought: [], boost: false, first: false });   // 11/29 first: はじめてパックを買った   // pass: パスの期限(ミリ秒)。期限の無い答えは 1 日先まで
let plans = {};   // 球場: k → { price, value, pkg }
let pp = {};      // 11/26 そのほかの商品: 商品 ID → { price, value, pkg, intro }
let busy = false, ready = false, msg = '';
// 11/30 夜 ガチャ(site の js/gear.js)で当たった球場は localStorage の bp.won(遊んで手に入れた物。ストアの答えでは消さない)
const wonSt = () => { try { const a = JSON.parse(localStorage.getItem('bp.won') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const isOpen = (k) => !!(owned.all || owned[k] || wonSt().includes(k));
const passActive = () => (cos.pass || 0) > Date.now();
const bppassActive = () => (cos.bppass || 0) > Date.now();   // 12/1 BP 月パス

// ================================================================ 12/1 夜 未成年の月の上限(日本の業界の指針に合わせた形)
//   区分: u15 = 15 歳以下(月 5,000 円まで)・u19 = 16〜19 歳(月 10,000 円まで)・adult = 20 歳以上(上限なし)
//   数えるのは この端末で このアプリの中から買った物(ストアの値段)。日本時間の月ごと。自動更新の 2 か月目からの請求はストアが行うので数えない(買う画面の文に書く)。
//   円でない通貨は、だいたいの換算(YEN。多めに見積もる)で円にして数える。表に無い通貨は数えない(上限の確かめを外す)。
const AGE_KEY = 'bp.age.v1';
const AGE = { u15: { name: '15歳以下', cap: 5000 }, u19: { name: '16〜19歳', cap: 10000 }, adult: { name: '20歳以上', cap: 0 } };
const AGE_ORDER = ['u15', 'u19', 'adult'];
const YEN = { JPY: 1, USD: 160, EUR: 170, GBP: 200, AUD: 105, CAD: 115, NZD: 95, CHF: 180, KRW: 0.12, TWD: 5, HKD: 21, CNY: 22, SGD: 120, THB: 4.6, PHP: 2.8, IDR: 0.01, INR: 1.9, MYR: 35, VND: 0.0065, MXN: 9, BRL: 29, SEK: 15, NOK: 15, DKK: 23, PLN: 40, TRY: 4.8, ZAR: 9, SAR: 43, AED: 44, ILS: 44, CZK: 7, HUF: 0.45, CLP: 0.17, COP: 0.04, PEN: 43, EGP: 3.3, PKR: 0.58, NGN: 0.11, KZT: 0.32, QAR: 44, RON: 35 };
const ageNow = () => { const a = LS.get(AGE_KEY, null); return a && AGE[a.band] ? a : null; };
const jstMonth = (t) => { const d = new Date((t || Date.now()) + 9 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const ageCap = () => { const a = ageNow(); return a ? AGE[a.band].cap : 0; };
const spentNow = () => { const a = ageNow(); return a && a.spent ? Math.round(+a.spent[jstMonth()] || 0) : 0; };
const yenFmt = (n) => `${Math.round(n).toLocaleString('ja-JP')}円`;
// 1 回の購入の円(p は pp・plans の 1 つ。useIntro はじめての人向けの値段で数える時)
function yenOf(p, useIntro) {
  if (!p) return null;
  const v = useIntro && p.intro && p.intro.value > 0 ? p.intro.value : +p.value; if (!(v > 0)) return null;
  const cur = String(p.cur || (p.pkg && p.pkg.product && p.pkg.product.currencyCode) || 'JPY').toUpperCase(), r = YEN[cur];
  return r ? Math.ceil(v * r) : null;
}
function setBand(band) {
  if (!AGE[band]) return false;
  const a = ageNow();
  if (a && AGE_ORDER.indexOf(band) > AGE_ORDER.indexOf(a.band)) return false;   // 上の年齢には変えられない
  LS.set(AGE_KEY, { band, at: (a && a.at) || Date.now(), ch: a && a.band !== band ? Date.now() : (a && a.ch) || 0, spent: (a && a.spent) || {} });
  try { const pl = plugin(); if (pl && pl.setAttributes) Promise.resolve(pl.setAttributes({ age_band: band })).catch(() => {}); } catch (e) { /* 属性が送れなくても端末には残る */ }
  return true;
}
function addSpent(yen) {
  const a = ageNow(); if (!a || !(yen > 0)) return;
  const m = jstMonth(); a.spent = a.spent || {}; a.spent[m] = Math.round((+a.spent[m] || 0) + yen);
  const ks = Object.keys(a.spent).sort(); for (const k of ks.slice(0, Math.max(0, ks.length - 13))) delete a.spent[k];
  LS.set(AGE_KEY, a);
}
// 年齢を聞く窓・上限の窓(どちらも閉じられる。押した答えを返す)
function ageBox(html, wire) {
  let el = $('#bpAge'); if (!el) { el = document.createElement('div'); el.id = 'bpAge'; el.className = 'hide'; document.body.appendChild(el); guard(el); }
  el.innerHTML = `<div class="agBox">${html}</div>`; el.classList.remove('hide');
  return new Promise((res) => {
    const done = (v) => { el.classList.add('hide'); el.onclick = null; res(v); };
    el.onclick = (e) => { if (e.target === el) { done(null); return; } const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (wire) wire(b, done); else done(b.dataset.v || null); };
  });
}
const ageNote = '<p class="agNote">未成年の方は、保護者の方の同意を得てから購入してください。</p>';
function askAge(only) {
  const cur = ageNow(), lim = cur ? AGE_ORDER.indexOf(cur.band) : AGE_ORDER.length - 1;
  const row = (k, i) => `<button class="agBand${cur && cur.band === k ? ' on' : ''}" data-v="${k}"${only && i > lim ? ' disabled' : ''}><b>${AGE[k].name}</b><small>${AGE[k].cap ? `1か月 ${yenFmt(AGE[k].cap)}まで` : '上限なし'}${only && i > lim ? '・上の年齢には変えられません' : ''}</small></button>`;
  return ageBox(`<b class="agHead">${only ? '購入の年齢の区分を変える' : 'はじめての購入の前に'}</b>
    <p>${only ? '下の年齢へは変えられます。上の年齢へは変えられません。' : '年齢にあわせて、1か月に使える金額の上限を決めます。あてはまる物を選んでください。あとから上の年齢には変えられません。'}</p>
    <div class="agBands">${AGE_ORDER.map(row).join('')}</div>${ageNote}<button class="ofLater" data-v="">やめる</button>`);
}
function capBox(cap, spent, yen) {
  return ageBox(`<b class="agHead">今月の上限(${yenFmt(cap)})に達しました。来月またお使いください</b>
    <p>今月の購入は ${yenFmt(spent)}(${esc(AGE[ageNow().band].name)}の上限 ${yenFmt(cap)})。${yen ? `この品(${yenFmt(yen)})を買うと上限をこえます。` : ''}${spent < cap ? `今月はあと ${yenFmt(cap - spent)}まで使えます。` : ''}</p>
    <p class="agSmall">上限は日本時間の 1 日に元に戻ります。区分はオプションの「データ」で見られます。</p>${ageNote}<button class="ofLater" data-v="">閉じる</button>`);
}
// 買う前に必ず通す。true = 買ってよい。止めた時は msg・hubMsg に同じ文
async function ageGate(p, useIntro) {
  if (!ageNow()) { const b = await askAge(false); if (!b || !setBand(b)) return false; }
  const cap = ageCap(); if (!cap) return true;
  const yen = yenOf(p, useIntro); if (yen == null) return true;
  const spent = spentNow();
  if (spent + yen > cap) { const t = `今月の上限(${yenFmt(cap)})に達しました。来月またお使いください`; hubMsg = t; msg = t; await capBox(cap, spent, yen); return false; }
  return true;
}
// オプションの「データ」の行(site の js/options.js の paint から)
function agePaint(box) {
  if (!box) return;
  let r = box.querySelector('.agRow'); if (!r) { r = document.createElement('div'); r.className = 'oRow agRow'; box.appendChild(r); }
  const a = ageNow(), cap = ageCap();
  const txt = a ? `${AGE[a.band].name}・今月 ${yenFmt(spentNow())}${cap ? ` / ${yenFmt(cap)}` : '(上限なし)'}` : 'まだ決めていません(はじめて買う時に聞きます)';
  const html = `<div class="oLab">購入の年齢の区分<small>${esc(txt)}</small></div>${a && a.band !== 'u15' ? '<button type="button" class="oSmall" data-age="1">下げる</button>' : ''}`;
  if (r.dataset.h !== html) { r.innerHTML = html; r.dataset.h = html; const b = r.querySelector('[data-age]'); if (b) b.addEventListener('click', async (e) => { e.stopPropagation(); const v = await askAge(true); if (v) setBand(v); r.dataset.h = ''; agePaint(box); }); }
}
// サブスクに入ったことがあるか(はじめての人向けの値段で数えるかの見当)
const hadSub = (id) => (id === BPPASS.id || id === BPPASS_Y.id ? !!(cos.bppStart || cos.bppass) : id === PASS.id ? !!cos.pass : false);

function plugin() {
  if (window.__IPPOME_PURCHASES) return window.__IPPOME_PURCHASES;
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases;
  return C.mode === 'shop' && P && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? P : null;
}
const platform = () => { const q = new URLSearchParams(location.search).get('plat'); if (q === 'ios' || q === 'android') return q; try { return window.Capacitor.getPlatform(); } catch (e) { return 'android'; } };   // ?plat= は審査用の画像を撮る時だけ
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const ciOf = (r) => (r && (r.customerInfo || r)) || {};

function activeOf(r) {
  const ci = ciOf(r);
  const act = (ci && ci.entitlements && ci.entitlements.active) || {};
  const got = { all: !!act[ALL.ent] };
  for (const k of KEYS) got[k] = !!act[INFO[k].product];
  return got;
}
function setOwned(got, replace) {
  for (const k of [...KEYS, 'all']) owned[k] = replace ? !!got[k] : (!!owned[k] || !!got[k]);
  try { localStorage.setItem('ippome.owned', JSON.stringify(owned)); } catch (e) { /* なし */ }
  // 選ぶ画面が開いていれば、鍵の印と決定のボタンの文字を今の答えで描き直す
  try { const ui = window.__app && window.__app.ui; if (ui && ui.picker && ui.picker.pick && ui.picker.sel) ui.picker.pick(ui.picker.sel); } catch (e) { /* なし */ }
}
// 11/26 着せ替え・パス・はじめてパック。権利(cos_<id>・bokura_pass)を見る。買った商品の記録(allPurchasedProductIdentifiers)も足す(権利の付け忘れの備え)
function setCos(r, replace) {
  const ci = ciOf(r); if (!ci || !ci.entitlements) return;
  const act = ci.entitlements.active || {};
  const bought = new Set([...(ci.allPurchasedProductIdentifiers || []), ...((ci.nonSubscriptionTransactions || []).map((t) => t.productIdentifier))]);
  const items = replace ? {} : { ...cos.items };
  for (const id of SINGLE) if (act[ent(id)] || productsFor(id).some((p) => bought.has(p))) items[id] = true;
  const pe = act[PASS.ent];
  let pass = replace ? 0 : cos.pass;
  if (pe) { const ex = Date.parse(pe.expirationDate || '') || 0; pass = ex > Date.now() ? ex : Date.now() + 24 * 3600 * 1000; }
  const boost = !!act[GROW.boost.ent] || bought.has(GROW.boost.id) || (!replace && !!cos.boost);   // 11/27 成長ブースト
  // 12/1 BP 月パス(権利 bokura_bppass)。期限と 入った日の印(更新ごとに変わる)
  const be = act[BPPASS.ent]; let bppass = replace ? 0 : (cos.bppass || 0), bppStart = replace ? '' : (cos.bppStart || ''), bppPid = replace ? '' : (cos.bppPid || '');   // 12/5 bppPid: 月パスか年パスか
  if (be) { const ex = Date.parse(be.expirationDate || '') || 0; bppass = ex > Date.now() ? ex : Date.now() + 24 * 3600 * 1000; bppStart = String(be.latestPurchaseDate || be.originalPurchaseDate || bppStart || 'start'); bppPid = String(be.productIdentifier || ''); }
  const boostNew = boost && !cos.boost;
  cos = { items, pass, starter: cos.starter || bought.has(STARTER.id), bought: [...bought].filter((p) => ALL_IDS.includes(p)), boost, first: (!replace && !!cos.first) || bought.has(FIRST.id), bppass, bppStart, bppPid };
  if (boostNew) { try { dispatchEvent(new CustomEvent('bp:boost')); } catch (e) { /* なし */ } }
  LS.set('bp.store.v1', cos);
  // パスの月の季節の着せ替えを受け取る(受け取った物はパスをやめても残る)
  try { const g = COS.claimPassGifts(); if (g.length) toast(`シーズンパス: ${g.map((c) => c.name).join('・')} を受け取りました`); } catch (e) { /* なし */ }
  try { COS.fire(); window.__bpLocker && window.__bpLocker.render(); } catch (e) { /* なし */ }
}
// 11/26 飛んでくる券(消耗型): 購入の記録(transactionIdentifier)ごとに 1 回だけ足す。初めてこの端末で見た時の、前からある記録は足さない(使った券をまた足さない)
function grantTix(r, justBought) {
  const ci = ciOf(r); const txs = (ci && ci.nonSubscriptionTransactions) || [];
  const L = LS.get('bp.tix.ledger', null) || { init: false, ids: {}, owe: {} };
  let add = 0;
  if (!L.init) { for (const t of txs) if (TIX[t.productIdentifier]) L.ids[t.transactionIdentifier] = 'old'; L.init = true; }
  for (const t of txs) {
    const n = TIX[t.productIdentifier]; if (!n || L.ids[t.transactionIdentifier]) continue;
    L.ids[t.transactionIdentifier] = Date.now();
    if (L.owe[t.productIdentifier] > 0) { L.owe[t.productIdentifier]--; continue; }   // 先に足した分(記録がまだ届いていなかった購入)
    add += n;
  }
  // 買ったのに記録が見えない時は先に足し、後で届いた記録で二度足さない
  if (justBought && TIX[justBought.pid] && !justBought.matched) { add += TIX[justBought.pid]; L.owe[justBought.pid] = (L.owe[justBought.pid] || 0) + 1; }
  LS.set('bp.tix.ledger', L);
  if (add > 0) addTix(add);
  return add;
}
function addTix(n) {
  const S = window.__standCatch;
  if (S && S.addPaid) S.addPaid(n);
  else LS.set('r4walk.sc.ptix', Math.max(0, Math.floor(+LS.get('r4walk.sc.ptix', 0) || 0)) + n);
}
// 11/27 成長の消耗品(特訓チケット・能力アップの特訓): 券と同じく、購入の記録(transactionIdentifier)ごとに 1 回だけ足す。
// 初めてこの端末で見た時の、前からある記録は足さない(ほかの端末で使った分をまた足さない)。ただし今買った物(before に無い記録)は足す
const GROW_N = { ...GROW.train, ...GROW.abup };
const growKind = (pid) => (GROW.train[pid] ? 'train' : 'abup');
function grantGrow(r, justBought) {
  const ci = ciOf(r); const txs = (ci && ci.nonSubscriptionTransactions) || [];
  const L = LS.get('bp.grow.ledger', null) || { init: false, ids: {}, owe: {} };
  const add = { train: 0, abup: 0 };
  if (!L.init) { for (const t of txs) if (GROW_N[t.productIdentifier] && !(justBought && justBought.before && !justBought.before.has(t.transactionIdentifier))) L.ids[t.transactionIdentifier] = 'old'; L.init = true; }
  for (const t of txs) {
    const n = GROW_N[t.productIdentifier]; if (!n || L.ids[t.transactionIdentifier]) continue;
    L.ids[t.transactionIdentifier] = Date.now();
    if (L.owe[t.productIdentifier] > 0) { L.owe[t.productIdentifier]--; continue; }
    add[growKind(t.productIdentifier)] += n;
  }
  if (justBought && GROW_N[justBought.pid] && !justBought.matched) { add[growKind(justBought.pid)] += GROW_N[justBought.pid]; L.owe[justBought.pid] = (L.owe[justBought.pid] || 0) + 1; }
  LS.set('bp.grow.ledger', L);
  if (add.train || add.abup) addGrow(add);
  return add;
}
const GKEY = 'r4walk.boost.v1';
const growNow = () => ({ train: 0, abup: 0, useTrain: true, nudge: -99, ...(LS.get(GKEY, null) || {}) });
function addGrow(add) {
  const g = growNow();
  g.train = Math.max(0, Math.floor(+g.train || 0)) + (add.train || 0); g.abup = Math.max(0, Math.floor(+g.abup || 0)) + (add.abup || 0);
  if (add.boostMs > 0) g.tUntil = Math.max(+g.tUntil || 0, Date.now()) + add.boostMs;   // 11/29 はじめてパックの成長ブースト(日数つき。今の残りに足す)
  LS.set(GKEY, g);
  try { dispatchEvent(new CustomEvent('bp:boost')); } catch (e) { /* なし */ }
}
// 11/29 はじめてパック(買い切り bp_first_pack): 特訓チケット 3 枚と成長ブースト 3 日分は、購入の記録ごとに 1 回だけ足す(ユニフォームは権利 cos_uni_pin)。
//   初めてこの端末で見た時の前からの記録は足さない(ほかの端末で受け取った分をもう一度足さない)。今買った物(before に無い記録)は足す
const DAY_MS = 86400000;
// 残りの時間の字(本当の締め切りだけに使う): 「1 日 5 時間」「31 時間」「40 分」
const leftText = (until) => { const ms = Math.max(0, until - Date.now()), h = Math.floor(ms / 3600000); if (h > 48) return `${Math.floor(h / 24)} 日 ${h % 24} 時間`; if (h >= 1) return `${h} 時間`; return `${Math.max(1, Math.ceil(ms / 60000))} 分`; };
function grantFirst(r, justBought) {
  const ci = ciOf(r); const txs = ((ci && ci.nonSubscriptionTransactions) || []).filter((t) => t.productIdentifier === FIRST.id);
  const L = LS.get('bp.first.ledger', null) || { init: false, ids: {}, owe: 0 };
  let n = 0;
  if (!L.init) { for (const t of txs) if (!(justBought && justBought.before && !justBought.before.has(t.transactionIdentifier))) L.ids[t.transactionIdentifier] = 'old'; L.init = true; }
  for (const t of txs) {
    if (L.ids[t.transactionIdentifier]) continue;
    L.ids[t.transactionIdentifier] = Date.now();
    if (L.owe > 0) { L.owe--; continue; }
    n++;
  }
  if (justBought && justBought.pid === FIRST.id && !justBought.matched) { n++; L.owe = (L.owe || 0) + 1; }
  LS.set('bp.first.ledger', L);
  if (n > 0) addGrow({ train: FIRST.train * n, boostMs: FIRST.boostDays * DAY_MS * n });
  return n;
}
// 成長ブーストの日数つき(はじめてパック)の終わり。買い切りのブーストを持つ人と、切れた後は 0
const boostUntil = () => { const u = +growNow().tUntil || 0; return !cos.boost && u > Date.now() ? u : 0; };
const boostOn = () => !!cos.boost || boostUntil() > 0;
// 11/28 夜 道具ガチャ(消耗型 bp_gacha_1・bp_gacha_10): 購入の記録(transactionIdentifier)ごとに 1 回だけ「引く回数」を site の js/gear.js に渡す(owe)。
//   引くのは gear.js(ガチャの画面ですぐ引く。引く前に落ちた時は、次にガチャの画面を開いた時に引く)。有償の券は持ち越さない。
//   初めてこの端末で見た時の前からの記録は足さない(ほかの端末で引いた分をもう一度引かない)。今買った物(before に無い記録)は足す
const gearApi = () => window.__bpGear || null;
// gear.js がまだ読み込まれていない時(起動の直後)も、引く回数を落とさない: 同じ保存(r4walk.gear.v1 の owed)に直に足す
function oweGear(n, tid) {
  const G = gearApi(); if (G) { G.owe(n, tid); return; }
  const S = LS.get('r4walk.gear.v1', null) || { v: 1, own: {}, eq: {}, pt: 0, free: 0, pulls: 0, owed: [], grants: {}, hist: [] };
  if (!Array.isArray(S.owed)) S.owed = [];
  if (!S.owed.some((o) => o.tid === tid)) S.owed.push({ n, tid, t: Date.now() });
  LS.set('r4walk.gear.v1', S);
}
function grantGacha(r, justBought) {
  const ci = ciOf(r); const txs = (ci && ci.nonSubscriptionTransactions) || [];
  const L = LS.get('bp.gacha.ledger', null) || { init: false, ids: {}, owe: {} };
  let n = 0;
  if (!L.init) { for (const t of txs) if (GACHA[t.productIdentifier] && !(justBought && justBought.before && !justBought.before.has(t.transactionIdentifier))) L.ids[t.transactionIdentifier] = 'old'; L.init = true; }
  for (const t of txs) {
    const k = GACHA[t.productIdentifier]; if (!k || L.ids[t.transactionIdentifier]) continue;
    L.ids[t.transactionIdentifier] = Date.now();
    if (L.owe[t.productIdentifier] > 0) { L.owe[t.productIdentifier]--; continue; }
    oweGear(k, t.transactionIdentifier); n += k;
  }
  if (justBought && GACHA[justBought.pid] && !justBought.matched) { const k = GACHA[justBought.pid]; oweGear(k, 'local-' + Date.now()); n += k; L.owe[justBought.pid] = (L.owe[justBought.pid] || 0) + 1; }
  LS.set('bp.gacha.ledger', L);
  return n;
}
// 12/1 BP のパック(消耗型): 購入の記録(transactionIdentifier)ごとに 1 回だけ、有償の BP に足す(買った日 = ストアの purchaseDate から 180 日)。
//   初めてこの端末で見た時の前からの記録は足さない(ほかの端末で使った分をもう一度足さない。券・特訓チケットと同じ)。今買った物(before に無い記録)は足す。
//   買ったのに記録が見えない時は先に足し(owe)、後で届いた記録で二度足さない。points.js の addPaid も tid ごとに 1 回だけ。
function addPaidBp(n, tid, t, pid) {
  const P = window.__bpPoints;
  if (P && P.addPaid) return P.addPaid(n, tid, t, pid);
  // points.js がまだ読み込まれていない時(起動の直後): 同じ保存(r4walk.bp.v1)に同じ形で直に足す
  const S = LS.get('r4walk.bp.v1', null) || { v: 1, bp: 0, total: 0, day: '', games: 0, login: '', mis: { day: '', list: [] }, evl: {}, log: [], paid: [] };
  S.paid = Array.isArray(S.paid) ? S.paid : []; S.paidSeen = S.paidSeen && typeof S.paidSeen === 'object' ? S.paidSeen : {}; S.log = Array.isArray(S.log) ? S.log : [];
  const id = String(tid); if (S.paidSeen[id]) return 0;
  const t0 = Number.isFinite(+t) && +t > 0 ? Math.min(+t, Date.now()) : Date.now(), exp = t0 + 180 * 86400000;
  S.paidSeen[id] = t0; if (exp > Date.now()) { S.paid.push({ n, n0: n, t: t0, exp, tid: id, pid: pid || '' }); S.log.unshift({ n, why: '有償の BP(購入)', t: Date.now() }); S.log = S.log.slice(0, 40); }
  LS.set('r4walk.bp.v1', S);
  try { dispatchEvent(new CustomEvent('bp:points')); } catch (e) { /* なし */ }
  return exp > Date.now() ? n : 0;
}
const txTime = (t) => { const v = Date.parse((t && (t.purchaseDate || t.purchaseDateMillis)) || '') || +(t && t.purchaseDateMillis) || 0; return v > 0 ? v : Date.now(); };
function grantBp(r, justBought) {
  const ci = ciOf(r); const txs = (ci && ci.nonSubscriptionTransactions) || [];
  const L = LS.get('bp.bp.ledger', null) || { init: false, ids: {}, owe: {} };
  let n = 0;
  if (!L.init) { for (const t of txs) if (BP_N[t.productIdentifier] && !(justBought && justBought.before && !justBought.before.has(t.transactionIdentifier))) L.ids[t.transactionIdentifier] = 'old'; L.init = true; }
  for (const t of txs) {
    const k = BP_N[t.productIdentifier]; if (!k || L.ids[t.transactionIdentifier]) continue;
    L.ids[t.transactionIdentifier] = Date.now();
    if (L.owe[t.productIdentifier] > 0) { L.owe[t.productIdentifier]--; continue; }   // 先に足した分(記録がまだ届いていなかった購入)
    n += addPaidBp(k, t.transactionIdentifier, txTime(t), t.productIdentifier);
  }
  if (justBought && BP_N[justBought.pid] && !justBought.matched) { n += addPaidBp(BP_N[justBought.pid], 'local-' + Date.now(), Date.now(), justBought.pid); L.owe[justBought.pid] = (L.owe[justBought.pid] || 0) + 1; }
  if (txs.some((t) => t.productIdentifier === BPFIRST.id) || (justBought && justBought.pid === BPFIRST.id)) L.first = 1;
  L.ev = L.ev || {}; for (const t of txs) if (EVPACK[t.productIdentifier]) L.ev[t.productIdentifier] = 1; if (justBought && EVPACK[justBought.pid]) L.ev[justBought.pid] = 1;   // 12/1 期間限定のパック(1 回だけ)
  LS.set('bp.bp.ledger', L);
  return n;
}
const bpSold = () => Object.keys(BP_N).some((id) => pp[id]);
// 12/1 BP 月パス: 入っている間、入った日の印ごとに 1,000 BP・日付ごとに 300 BP(有償の BP。points.js の addPaid も tid ごとに 1 回だけ)
const bppDay = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function grantBpPass() {
  if (!bppassActive()) return 0;
  const L = LS.get('bp.bppass.v1', null) || { starts: {}, days: {} }; L.starts = L.starts || {}; L.days = L.days || {};
  const got = []; let n = 0;
  // 12/5 annual1205: 年パスは入った日から 30 日ごとに 1 区切り(月パスの「更新の日の 1,000 BP」と同じだけ届く)
  const yr = bppYear(); let sk = cos.bppStart || 'start';
  if (yr) { const t0 = Date.parse(cos.bppStart || '') || 0; if (t0) sk += '#m' + Math.max(0, Math.floor((Date.now() - t0) / (30 * 864e5))); }
  if (!L.starts[sk]) { L.starts[sk] = Date.now(); const a = addPaidBp(BPPASS.start, 'bppass-start-' + sk, Date.now(), BPPASS.id); n += a; if (a) got.push(yr && !sk.endsWith('#m0') ? `30 日ごとの ${a.toLocaleString()} BP` : `入った日の ${a.toLocaleString()} BP`); }   // 12/5 toast1205: 年パスの 2 区切り目からは「30 日ごとの」
  const d = bppDay();
  if (!L.days[d]) { L.days[d] = Date.now(); const a = addPaidBp(BPPASS.daily, 'bppass-day-' + d, Date.now(), BPPASS.id); n += a; if (a) got.push(`今日の ${a} BP`); }
  const ks = Object.keys(L.days).sort(); for (const k of ks.slice(0, Math.max(0, ks.length - 60))) delete L.days[k];
  LS.set('bp.bppass.v1', L);
  if (got.length) toast(`BP ${bppYear() ? '年' : '月'}パス: ${got.join('・')}(有償の BP・180 日で消えます)`);
  return n;
}
const bppYear = () => String(cos.bppPid || '').startsWith(BPPASS_Y.id);   // 12/5 年パス
const bppassInfo = () => { if (!bppassActive()) return null; const L = LS.get('bp.bppass.v1', null) || {}; return { until: cos.bppass, year: bppYear(), daily: BPPASS.daily, start: BPPASS.start, today: !!(L.days && L.days[bppDay()]) }; };
const bppassOffer = () => { const p = pp[BPPASS.id]; return p ? { price: p.price, value: p.value, cur: p.cur || '', start: BPPASS.start, daily: BPPASS.daily, days: BPPASS.days, intro: bppIntro() } : null; };
// 12/1 夜 月パスの初月の値引き(ストアのはじめての人向けの値引き)。RevenueCat の introPrice がある時だけ・この端末で入ったことのある人には出さない
const bppIntro = () => { const p = pp[BPPASS.id]; return p && p.intro && !NOPRICE && !hadSub(BPPASS.id) && p.intro.unit === 'MONTH' && p.intro.n === 1 ? { price: p.intro.price, value: p.intro.value, cycles: p.intro.cycles, after: p.price } : null; };
const bppassMax = () => BPPASS.start + BPPASS.daily * BPPASS.days;
// 12/5 annual1205 BP 年パス(月パスの隣。加入中は月パスの欄が「加入中」を出すので出さない)。値段はストア、読めない時は ¥4,800 の予備
const bppYearCheaper = () => { const y = pp[BPPASS_Y.id], m = pp[BPPASS.id]; return !!(y && y.value && m && m.value && y.value / 12 < m.value && !bppassActive()); };
function bppYearHtml() {
  const y = pp[BPPASS_Y.id]; if (!y || bppassActive()) return '';
  const m = pp[BPPASS.id], price = y.price || `¥${BPPASS_Y.yen.toLocaleString()}`;
  const per = !NOPRICE && y.value && m && m.value ? Math.round(y.value / 12) : null;
  const packs = Object.keys(BPPACK).filter((id) => pp[id] && pp[id].value).map((id) => pp[id].value / BPPACK[id]);
  const best = !NOPRICE && bppYearCheaper() && packs.length && y.value / 12 / bppassMax() < Math.min(...packs);
  return `<div class="bbPass bbYear" id="bbYear"><div><b>BP 年パス${best ? '<em>1 BP あたり いちばん安い</em>' : ''}</b>
    <small>中身は月パスと同じです(入った日と、そのあと 30 日ごとに ${BPPASS_Y.start.toLocaleString()} BP ・ 毎日 アプリを開くと ${BPPASS_Y.daily} BP ・ 対戦の目線のリプレイ)。${per ? `1 か月あたり ${esc(fmt(per, y).replace('￥', '¥'))}(月パスは ${esc(m.price)})。` : '月パスの 10 か月分の値段で 12 か月です。'}</small>
    <small class="bbPassSub">1 年ごとの自動更新です。開かなかった日の分は届きません。やめる時は ${platform() === 'ios' ? 'App Store' : 'Google Play'} の「サブスクリプション」から(次の更新の 24 時間前まで)。BP は有償の BP として 180 日で消えます。</small></div>${btn(BPPASS_Y.id, NOPRICE ? () => '加入する' : () => `${price} / 年`)}</div>`;
}
function bppassHtml() {
  const p = pp[BPPASS.id], I = bppassInfo(); if (!p && !I) return bppYearHtml();
  if (I) return `<div class="bbPass on" id="bbPass"><div><b>BP ${I.year ? '年' : '月'}パス<em>加入中</em></b><small>${I.today ? `今日の ${I.daily} BP は受け取り済み` : `今日の ${I.daily} BP は アプリを開くと届きます`} ・ ${ymd(I.until)} まで(自動更新)</small></div></div>`;   // 加入中は値引きの行を出さない
  const per = p.value ? p.value / bppassMax() : null, packs = Object.keys(BPPACK).filter((id) => pp[id] && pp[id].value).map((id) => pp[id].value / BPPACK[id]);
  const best = per != null && packs.length && per < Math.min(...packs) && !bppYearCheaper();   // 12/5 年パスの方が安い時は年パスに札
  const IN = bppIntro();   // 12/1 夜 初月の値引き
  return `<div class="bbPass" id="bbPass"><div><b>BP 月パス${best ? '<em>1 BP あたり いちばん安い</em>' : ''}</b>${IN ? `<span class="bbIntro">はじめての方は 初月 ${esc(IN.price)} → 2か月目から ${esc(IN.after)}</span>` : ''}
    <small>入った日に ${BPPASS.start.toLocaleString()} BP ・ 30 日のあいだ 毎日 アプリを開くと ${BPPASS.daily} BP(ガチャ ${Math.floor(BPPASS.daily / 100)} 回分。合わせて最大 ${bppassMax().toLocaleString()} BP${per && !NOPRICE ? ` ・ 1,000 BP あたり ${esc(fmt(per * 1000, p).replace('￥', '¥'))} ・ ガチャ 10 回あたり ${esc(yen10(per, p))}` : ''})。対戦の目線のリプレイ(相手・自分)も見られます</small>
    <small class="bbPassSub">1 か月ごとの自動更新です(更新の日にも ${BPPASS.start.toLocaleString()} BP)。${IN ? `初月の値引きは はじめて加入する方だけで(ストアが決めます)、2か月目からは ${esc(IN.after)} / 月 で自動で更新されます。` : ''}開かなかった日の分は届きません。やめる時は ${platform() === 'ios' ? 'App Store' : 'Google Play'} の「サブスクリプション」から(次の更新の 24 時間前まで)。BP は有償の BP として 180 日で消えます。</small></div>${btn(BPPASS.id, NOPRICE ? () => '加入する' : (pr) => (IN ? `初月 ${IN.price}` : `${pr.price} / 月`))}</div>` + bppYearHtml();   // 12/5 年パスを隣に
}
// 12/1 期間限定のパック(その期間だけ・1 回だけ・中身は決まっている)。期間は日本時間。?evnow= の試験は site の js/events.js の nowT を見る
const evNow = () => { try { const E = window.__bpEvents; return E && E.nowT ? E.nowT() : Date.now(); } catch (e) { return Date.now(); } };
const jstT = (s) => Date.parse(s + ':00+09:00');
const evpackDone = (id) => !!(((LS.get('bp.bp.ledger', null) || {}).ev || {})[id] || (cos.bought || []).includes(id));
const evpackLive = () => { const t = evNow(); return Object.keys(EVPACK).filter((id) => pp[id] && jstT(EVPACK[id].from) <= t && t <= jstT(EVPACK[id].to) && !evpackDone(id)); };
// 12/1 夜 「いちばんお得」は本当の時だけ(持ち主 12/1 20:05)。1 円あたりの BP で比べる:
//   期間限定のパックの着せ替えは、同じ着せ替えのセット(無ければ単品の合計)のストアの値段の分として引き、残りの値段を BP の数で割る。
//   ・BP のパック(bp_bp_*)のどれより安く、いま買える はじめての BP パック・月パス(30 日毎日開いた時)よりも安い時だけ「いちばんお得」
//   ・BP のパックより安いが、はじめての BP パックか月パスの方が安い時は「BP のパックの中でいちばんお得」
//   ・どれより安くもない時(着せ替えの値段が分からない時など)は札なし。値段が分からない時(ストアの答えが無い)も札なし
function evpackDeal(id) {
  const P = EVPACK[id], p = pp[id]; if (!P || !p || !(p.value > 0) || NOPRICE) return null;
  const set = Object.keys(SETS).find((k) => SETS[k].items.length === P.items.length && P.items.every((x) => SETS[k].items.includes(x)));
  const cosVal = set && pp[set] && pp[set].value > 0 ? pp[set].value : sumOf(P.items);
  if (!(cosVal > 0) || cosVal >= p.value) return null;
  const per = (p.value - cosVal) / P.bp;
  const tiers = Object.keys(BPPACK).filter((k) => pp[k] && pp[k].value > 0 && (pp[k].cur || '') === (p.cur || '')).map((k) => ({ k, per: pp[k].value / BPPACK[k] }));
  if (!tiers.length) return null;
  const tMin = tiers.reduce((a, b) => (b.per < a.per ? b : a));
  if (!(per < tMin.per)) return null;
  const others = [];
  if (pp[BPFIRST.id] && pp[BPFIRST.id].value > 0 && !bpFirstDone()) others.push({ name: 'はじめての BP パック', per: pp[BPFIRST.id].value / BPFIRST.bp });
  if (pp[BPPASS.id] && pp[BPPASS.id].value > 0 && !bppassActive()) others.push({ name: 'BP 月パス', per: pp[BPPASS.id].value / bppassMax() });
  const cheaper = others.filter((o) => o.per <= per);
  const k1000 = (v) => esc(fmt(v * 1000, p).replace('￥', '¥'));
  return { best: !cheaper.length, label: cheaper.length ? 'BP のパックの中でいちばんお得' : 'いちばんお得', per, cosVal, tier: tMin,
    why: `着せ替え ${P.items.length} つ(単品の値段で ${esc(fmt(cosVal, p).replace('￥', '¥'))})の分を引くと 1,000 BP あたり ${k1000(per)}。BP のパックでいちばん安い ${BPPACK[tMin.k].toLocaleString()} BP は ${k1000(tMin.per)}${cheaper.length ? `(${cheaper.map((o) => `${o.name}は ${k1000(o.per)}`).join('・')}でもっと安い)` : ''}` };
}
function evpackHtml() {
  return evpackLive().map((id) => { const P = EVPACK[id], end = new Date(jstT(P.to)), set = Object.keys(SETS).find((k) => SETS[k].items.length === P.items.length && P.items.every((x) => SETS[k].items.includes(x)));
    const D = evpackDeal(id), w7 = w7Note(P.bp);
    return `<div class="bbEv${D ? ' deal' : ''}">${D ? `<i class="bbBest">${esc(D.label)}</i>` : ''}<div><b>${esc(P.name)}<em>期間限定・1 回だけ</em></b><small>${P.bp.toLocaleString()} BP(有償の BP)と 着せ替え ${P.items.map((x) => `「${esc(nameOf(x))}」`).join('')}</small>${D ? `<small class="bbDeal">${D.why}</small>` : ''}${w7 ? `<small class="bbDeal">${esc(w7)}</small>` : ''}
      <small class="bbPassSub">${end.getMonth() + 1}/${end.getDate()} まで ・ 中身は決まっています${set && pp[set] && !NOPRICE ? `(着せ替えのセットは単品で ${esc(pp[set].price)})` : ''}${P.items.every(ownsItem) ? ' ・ 着せ替えは持っています' : ''}</small></div>${btn(id)}</div>`; }).join('');
}
// 12/1 夜 ガチャの画面の 1 行の案内に渡す(本当の期間の中・まだ買っていない物だけ)
const evpackOffer = () => evpackLive().map((id) => { const P = EVPACK[id], end = new Date(jstT(P.to)); return { id, name: P.name, bp: P.bp, items: P.items.map(nameOf), end: `${end.getMonth() + 1}/${end.getDate()}`, price: NOPRICE ? '' : (pp[id] && pp[id].price) || '' }; });
// 12/1 夜 ガチャ 10 回(900 BP)あたりの値段。per は 1 BP あたり
const yen10 = (per, ref) => fmt(per * 900, ref).replace('￥', '¥');
const bpFirstDone = () => !!((LS.get('bp.bp.ledger', null) || {}).first || (cos.bought || []).includes(BPFIRST.id));
const P0 = () => window.__bpPoints || null;
const bpNow = () => { const P = P0(); if (P) return { free: P.freeBalance(), paid: P.paidBalance(), lots: P.paidLots() }; const S = LS.get('r4walk.bp.v1', {}) || {}; const lots = (Array.isArray(S.paid) ? S.paid : []).filter((o) => o.exp > Date.now() && o.n > 0).sort((a, b) => a.exp - b.exp); return { free: +S.bp || 0, paid: lots.reduce((a, o) => a + o.n, 0), lots }; };
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
// 有償の BP の残りと消える日(一番早い物)。無ければ ''
function paidLine(B) {
  if (!B.paid) return '';
  const L = B.lots, first = L[0], more = L.length > 1 ? `(ほか ${L.length - 1} 回分は もっと後)` : '';
  return `${first.n.toLocaleString()} BP が ${ymd(first.exp)} に消えます${more}`;
}
// 買う前に必ず見せる決まり(ショップの棚と、ガチャから開く画面の両方)
function bpRulesHtml() {
  return `<ul class="bbRules"><li>有償の BP は 購入から 180 日で消えます(消える日は BP の札・ガチャの画面・ここに出ます)。</li>
    <li>払い戻しはできません。</li>
    <li>ガチャの出る物と確率は、ガチャの画面の「出る物と確率」で見られます。有償の BP で引いても、確率・中身・天井・半額・ステップアップは同じです。</li>
    <li>引く時は、遊んでたまった BP から先に使います。</li>
    <li>未成年の方は 保護者の同意を得てから購入してください。1か月に使える金額は 15歳以下 5,000円・16〜19歳 10,000円までです(はじめて買う時に年齢をうかがいます)。</li></ul>
    <div class="shLinks"><a href="${platform() === 'ios' ? EULA : TERMS}" target="_blank" rel="noopener">利用規約</a>|<a href="${PRIVACY}" target="_blank" rel="noopener">プライバシーポリシー</a>|<button data-act="restore">購入を復元</button></div>`;
}
function bpTiers() {
  const ids = Object.keys(BPPACK).filter((id) => pp[id]);
  const T = ids.map((id) => ({ key: id, name: `${BPPACK[id].toLocaleString()} BP`, glyph: 'BP', per: pp[id].value ? pp[id].value / BPPACK[id] : null, note: `ガチャ ${Math.floor(BPPACK[id] / 100)} 回分${pp[id].value && !NOPRICE ? `<br>10 回あたり ${esc(yen10(pp[id].value / BPPACK[id], pp[id]))}` : ''}`, btn: btn(id, NOPRICE ? () => '買う' : null) }));
  const evBest = evpackLive().some((id) => evpackDeal(id));   // 12/1 夜
  return `<div class="shShelf bpN${T.length}">${T.map((t) => tierHtml(t, evBest ? null : bestOf(T))).join('')}</div>`;
}
function bpFirstHtml() {
  const p = pp[BPFIRST.id]; if (!p || bpFirstDone()) return '';
  return `<div class="bbFirst"><div><b>はじめての BP パック<em>1回だけ</em></b><small>${BPFIRST.bp.toLocaleString()} BP(ガチャ ${Math.floor(BPFIRST.bp / 100)} 回分${p.value && !NOPRICE ? ` ・ 10 回あたり ${esc(yen10(p.value / BPFIRST.bp, p))}` : ''})・ 一度買うと棚から消えます</small></div>${btn(BPFIRST.id, NOPRICE ? () => '買う' : null)}</div>`;
}
function bpBodyHtml() {
  const B = bpNow(), pl = paidLine(B);
  return `<div class="bbBal"><span><i>BP</i>${(B.free + B.paid).toLocaleString()}</span><small>遊んでためた BP ${B.free.toLocaleString()} ・ 有償の BP ${B.paid.toLocaleString()}</small>${pl ? `<small class="bbExp">${esc(pl)}</small>` : ''}</div>
    ${bpFirstHtml()}${bppassHtml()}${evpackHtml()}${bpTiers()}${bpRulesHtml()}`;   // 12/1 月パス・期間限定のパック
}
// ショップの「BP」の棚
function bpHtml() {
  if (!bpSold()) return '';
  return secShelf('bp', H().shelf('BP', '', '', `<p class="shGrowCap">ガチャに使う BP を買えます(1 回 100 BP・10 回 900 BP)。</p>${bpBodyHtml()}
    <p class="shSmall"><button class="lkLink" data-act="gacha">ガチャの画面と「出る物と確率」を見る</button></p>`));
}
// ガチャの画面から開く「BP を買う」(opt.onDone: 閉じた時)
let bbDone = null;
function openBpBuy(opt) {
  if (!bpSold()) return false;
  let el = $('#bpBuy'); if (!el) { el = document.createElement('div'); el.id = 'bpBuy'; el.className = 'hide'; document.body.appendChild(el); guard(el); }
  bbDone = (opt && opt.onDone) || bbDone;
  const keep = ($('.bbBox', el) || {}).scrollTop || 0;
  const need = opt && +opt.need > 0 ? Math.round(+opt.need) : 0;   // 12/1 夜 ガチャで足りなかった BP
  el.innerHTML = `<div class="bbBox"><div class="ofTitle"><b>BP を買う</b></div><button class="ofX" data-x="1" aria-label="閉じる">×</button>${need ? `<p class="bbNeed">あと <b>${need.toLocaleString()} BP</b> で引けます</p>` : ''}${bpBodyHtml()}<p class="bbMsg">${esc(hubMsg)}</p><button class="ofLater" data-x="1">閉じる</button></div>`;
  el.classList.remove('hide');
  const bx = $('.bbBox', el); if (bx && opt && opt.keep) bx.scrollTop = keep;
  if (bx && opt && opt.focus === 'pass') { const pc = $('#bbPass', el); if (pc) bx.scrollTop = Math.max(0, pc.offsetTop - 60); }
  if (bx && opt && opt.focus === 'ev') { const ec = $('.bbEv', el); if (ec) bx.scrollTop = Math.max(0, ec.offsetTop - 60); }   // 12/1 夜 ガチャの「期間限定」から   // 12/1 ガチャの「BP 月パス」から
  el.onclick = async (e) => {
    if (e.target === el) { closeBpBuy(); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { closeBpBuy(); return; }
    if (b.dataset.act === 'restore') { await restore(); hubMsg = msg; openBpBuy({ keep: 1 }); return; }
    if (b.dataset.p) { await buyProduct(b.dataset.p); openBpBuy({ keep: 1 }); }
  };
  return true;
}
function closeBpBuy() { const el = $('#bpBuy'); if (el) el.classList.add('hide'); hubMsg = ''; const f = bbDone; bbDone = null; if (f) try { f(); } catch (e) { /* なし */ } }
// 11/28 夜 年齢区分: 有償のガチャ(お金で引くランダムな品)は Apple で 9+(オーストラリア 16+)・Play の IARC でオーストラリア M などに上がる。
//   持ち主の決まり「4+ のまま」なので、持ち主が区分を変えると決めるまで、課金で引く道は閉じておく(config の gachaPaid: true で開く)。無料の券で引くのは今のまま
//   11/28 夜(2) 持ち主「年齢区分を上げて、お金でも引けるように」: tools/make_www.py の config に gachaPaid: true を足して開けた(Play の IARC・Apple の Loot Boxes を「あり」)
//   11/29 0 時 持ち主「年齢区分を上げるのはダメ(全年齢 = Apple 4+・IARC の一番下のまま、海外にも出す)」: gachaPaid を外して閉じた。シーズンパスの「道具ガチャ 毎日 1 回」も
//   お金で得るランダムな品になるので外し、代わりに 毎日 特訓チケット 1 枚(中身の決まった品)にした(dailyTix)。
const GACHA_PAID = !!C.gachaPaid;
const gachaSold = () => GACHA_PAID && !!Object.keys(GACHA).some((id) => pp[id]);
// ガチャの画面の「1 回・10 回」から: 買って、引く回数を渡す({ ok, msg })。引くのは gear.js
async function buyGacha(id) {
  const pl = plugin(), p = pp[id];
  if (!pl || !p || busy || !GACHA[id]) return { ok: false, msg: '' };
  if (!(await ageGate(p))) return { ok: false, msg: hubMsg || '' };   // 12/1 夜 未成年の月の上限
  busy = true;
  try {
    let before = new Set();
    try { before = new Set(((ciOf(await pl.getCustomerInfo()).nonSubscriptionTransactions) || []).map((t) => t.transactionIdentifier)); } catch (e) { /* なし */ }
    const r = await pl.purchasePackage({ aPackage: p.pkg });
    addSpent(yenOf(p));   // 12/1 夜 今月の合計
    const txs = (ciOf(r).nonSubscriptionTransactions) || [];
    const tid = r && r.transaction && r.transaction.transactionIdentifier;
    const seen = txs.some((t) => t.productIdentifier === id && !before.has(t.transactionIdentifier)) || !!(tid && txs.some((t) => t.transactionIdentifier === tid));
    const n = grantGacha(r, { pid: id, matched: seen, before });
    busy = false;
    return { ok: n > 0, msg: n > 0 ? '' : '購入を確かめられませんでした。「購入を復元」をお試しください' };
  } catch (e) { busy = false; return { ok: false, msg: cancelled(e) ? '購入をやめました' : '購入できませんでした。時間をおいてもう一度お試しください' }; }
}
// ショップの棚(ガチャの画面へ。確率はガチャの画面の「出る物と確率」に全部)
function gachaHtml() {
  if (!gachaSold() || !gearApi()) return '';
  const G = gearApi(), S = G.load(), lb = (id) => (NOPRICE ? '' : pp[id] ? ` ${esc(pp[id].price)}` : '');
  return secShelf('gacha', H().shelf('道具ガチャ', '', `天井 ${Math.min(S.pt, G.PITY)} / ${G.PITY}`, `
    <div class="shGacha"><i class="shGachaArt"></i><div><b>守備の道具</b><small>グラブ・スパイク・リストバンド・アームスリーブ。付けると守備のキャリアの動きが少し良くなります。SSR 3%・SR 12%・R 33%・N 52%。10 回目は SR 以上。${G.PITY} 回で SSR を選べます。</small></div></div>
    <div class="shGachaBtns"><button class="shBuy sub" data-act="gacha">1 回${lb('bp_gacha_1')}</button><button class="shBuy" data-act="gacha">10 回${lb('bp_gacha_10')}</button></div>
    <p class="shSmall">押すとガチャの画面が開きます。出る物と確率は そこで全部見られます。</p>`));
}
const tixNow = () => { const S = window.__standCatch; const a = LS.get('r4walk.sc.tix', { n: 0 }); return S ? S.tixAll() : (+a.n || 0) + (+LS.get('r4walk.sc.ptix', 0) || 0); };

// 11/29 シーズンパスの初月の値引き(ストアの導入価格。App Store の introductory offer・Play の基本プランの特典)。ストアの答えに在る時だけ出す
//   RevenueCat の product.introPrice(Android は既定の特典の最初の段)。値段が本来より安い時だけ(無料のお試しは作っていない)
function introOf(pr) {
  const ip = pr && pr.introPrice;
  if (!ip || !ip.priceString || !(+ip.price > 0) || !(+pr.price > +ip.price)) return null;
  return { price: ip.priceString, value: +ip.price, cycles: +ip.cycles || 1, unit: String(ip.periodUnit || 'MONTH').toUpperCase(), n: +ip.periodNumberOfUnits || 1 };
}
function findPlans(off) {
  const pkgs = [];
  const add = (o) => { for (const p of (o && o.availablePackages) || []) if (!pkgs.includes(p)) pkgs.push(p); };
  if (off) { add(off.current); for (const o of Object.values(off.all || {})) add(o); }
  const out = {};
  const want = [...KEYS.map((k) => [k, INFO[k].product]), ['all', ALL.product]];
  const pid = (p) => String((p.product && p.product.identifier) || '');
  for (const [k, id] of want) {
    const pk = pkgs.find((p) => pid(p) === id);
    out[k] = pk && pk.product && pk.product.priceString ? { price: pk.product.priceString, value: +pk.product.price || null, pkg: pk } : null;
  }
  // 11/26 そのほかの商品(Play の定期購入は「商品:基本プラン」の形で来る)
  const o2 = {};
  for (const id of ALL_IDS) {
    const pk = pkgs.find((p) => pid(p) === id || pid(p).startsWith(id + ':'));
    if (pk && pk.product && pk.product.priceString) o2[id] = { price: pk.product.priceString, value: +pk.product.price || null, pkg: pk, cur: pk.product.currencyCode || '', intro: introOf(pk.product) };
  }
  pp = o2;
  return out;
}

async function init() {
  const pl = plugin();
  const key = (C.rcKeys || {})[platform()] || '';
  if (!pl || (!window.__IPPOME_PURCHASES && !/^(goog|appl)_/.test(key))) { ready = true; return; }
  try {
    await timeout((async () => {
      await pl.configure({ apiKey: key || 'test' });
      plans = findPlans(await pl.getOfferings());
      const ci = await pl.getCustomerInfo();
      setOwned(activeOf(ci), true);   // ストアの答えをそのまま(払い戻しも反映)
      setCos(ci, true); grantTix(ci); grantGrow(ci); grantGacha(ci); grantFirst(ci); grantBp(ci); grantBpPass();   // 12/1 BP 月パス
    })(), 10000);
  } catch (e) { /* 前の記録のまま */ }
  ready = true; render(); try { decorate(); } catch (e) { /* なし */ } renderHub(); dailyTix();
}

function toast(text) {
  let t = $('#ippomeToast');
  if (!t) { t = document.createElement('div'); t.id = 'ippomeToast'; document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600);
}

// 全部パックを見せるか: 全部パックを持っておらず、まだ開いていない球場が 2 つ以上あり、
// 値段が分かる時は「残りを 1 つずつ買うより安い」時だけ(損になる人には見せない)
// 11/28 単品がストアから取れない球場(iOS で単品が未審査など)が残りにあれば、全部パックしか道が無いので 1 つでも見せる
function showAll(rest) {
  if (owned.all || !rest.length) return false;
  const a = plans.all; if (!a) return rest.length >= 2;
  if (ready && rest.some((k) => !plans[k])) return true;
  if (rest.length < 2) return false;
  const sum = rest.reduce((t, k) => t + ((plans[k] && plans[k].value) || 0), 0);
  return !a.value || !sum || a.value < sum;
}
// 11/28 持ち主「球場のパックを押して出すような感じにして」: 球場のまとめ買いの得の計算(値段はストアの値段だけで出す)
//   keys の球場を単品で買う合計(単品が取れない球場は足さず miss に)。extra は足す値段(お得パックの着せ替えの分)
function packSum(keys, extra) {
  const sold = keys.filter((k) => plans[k] && plans[k].value), miss = keys.filter((k) => !(plans[k] && plans[k].value));
  return { sum: sold.reduce((t, k) => t + plans[k].value, 0) + (extra || 0), sold, miss };
}
// 「ひとつずつ買うと ¥3,300 → ¥1,300 お得」。単品が取れない球場がある時は、取れる分だけの合計で「〜以上お得」(大きく見せない)
function saveHtml(keys, extra, pk, cls) {
  if (NOPRICE || !pk || !pk.value) return '';
  const s = packSum(keys, extra); if (!(s.sum > pk.value)) return '';
  const lead = s.miss.length ? '単品で買える分だけでも' : 'ひとつずつ買うと';
  const yen = (v) => esc(fmt(v, pk).replace('￥', '¥'));   // ストアの値段(¥2,000)と同じ半角の円に
  return `<p class="${cls}">${lead} <s>${yen(s.sum)}</s> → <b>${yen(s.sum - pk.value)} ${s.miss.length ? '以上' : ''}お得</b></p>`;
}
// 11/29 全部パックの値札に並べる「ひとつずつ ¥3,300 → ¥2,000」(まだ開いていない球場の単品の合計。単品が取れない球場がある時は「以上」)
function allAnchor(pre) {
  const a = plans.all; if (NOPRICE || owned.all || !a || !a.value) return '';
  const s = packSum(KEYS.filter((k) => !isOpen(k))); if (!(s.sum > a.value)) return '';
  const yen = (v) => esc(fmt(v, a).replace('￥', '¥'));
  return `${pre || ''}<span class="ipAnchor">ひとつずつ <s>${yen(s.sum)}${s.miss.length ? ' 以上' : ''}</s> → <b>${esc(a.price)}</b></span>`;
}
const nameList = (ks) => ks.map((k) => (INFO[k] ? INFO[k].name : k)).join('・');

// 球場を買う画面
let want = null;
function openSheet(k) {
  if (C.mode !== 'shop') { toast(`${(INFO[k] && INFO[k].name) || 'この球場'}は近日追加します`); return; }
  want = k; msg = ''; render(true);
}
function closeSheet() { const s = $('#ippomeShop'); if (s) s.classList.add('hide'); want = null; }
function guard(s) {
  s.addEventListener('click', (e) => { e.stopPropagation(); });
  ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown', 'keydown', 'wheel'].forEach((ev) => s.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
}
function render(show) {
  let s = $('#ippomeShop');
  if (!s) {
    s = document.createElement('section'); s.id = 'ippomeShop'; s.className = 'hide';
    s.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === s) closeSheet(); });
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown', 'keydown'].forEach((ev) => s.addEventListener(ev, (e) => e.stopPropagation()));
    document.body.appendChild(s);
  }
  if (!show && s.classList.contains('hide')) return;
  const rest = KEYS.filter((k) => !isOpen(k));
  const others = rest.filter((k) => k !== want);
  // 11/25 持ち主: 中身が見えないまま買わずに済むよう、球場の絵を出す(選んだ球場は大きく、ほかは小さく)
  const thumb = (k) => (INFO[k] ? `<img class="ipThumb" src="img/stadium_thumbs/${k}.jpg" alt="" loading="lazy">` : '');
  // 11/28 単品がストアから取れない球場(読み込みが終わって plans に無い)は、単品のボタンを出さず「全部パックで開きます」
  const onlyAll = (k) => k !== 'all' && ready && !plans[k] && !!plans.all;
  const row = (k, title, note, cls) => {
    const p = plans[k];
    const b = onlyAll(k) ? `<span class="ipOnlyAll">全部パックで<br>開きます</span>`
      : `<button class="ipBuy" data-buy="${k}" ${p && !busy ? '' : 'disabled'}>${p ? (NOPRICE ? '買う' : p.price) : (ready ? '準備中' : '読み込み中')}</button>`;
    return `<div class="ipRow${cls ? ' ' + cls : ''}">${cls === 'want' ? '' : thumb(k)}<div class="ipTxt"><b>${title}</b><small>${note}</small></div>${b}</div>`;
  };
  let rows = '';
  if (want && rest.includes(want)) rows += `<img class="ipHero" src="img/stadium_thumbs/${want}.jpg" alt="${INFO[want].name}">` + row(want, INFO[want].name, onlyAll(want) ? `${INFO[want].desc}<br>この球場は、いまは全部パックで開けます。` : INFO[want].desc, 'want') + gachaStLine(want) + vsTryHtml(want, 'ipVsTry');
  // 11/28 選んだ球場の単品のすぐ下に「全部パックなら全球場」(球場の写真を並べる・得の額はストアの値段から)。閉じるは下の「閉じる」・外を押す
  if (showAll(rest)) {
    const a = plans.all;
    rows += `<div class="ipPack"><div class="ipRow all"><div class="ipTxt"><b>全部パックなら 全 ${KEYS.length} 球場</b><small>${want && rest.includes(want) ? `${esc(INFO[want].name)}も入ります。` : ''}これから増える球場も入る買い切り</small></div>`
      + `<button class="ipBuy" data-buy="all" ${a && !busy ? '' : 'disabled'}>${a ? (NOPRICE ? '買う' : a.price) : (ready ? '準備中' : '読み込み中')}</button></div>`
      + `<div class="ipStrip">${KEYS.map((k) => `<i class="${isOpen(k) ? 'own' : ''}${k === want ? ' on' : ''}"><img src="img/stadium_thumbs/${k}.jpg" alt="" loading="lazy"></i>`).join('')}</div>`
      + saveHtml(rest, 0, a, 'ipSave') + '</div>';
  }
  // 11/26 はじめてパック(球場 3 つを含む)を、まだ買っていなければ球場の画面にも 1 行だけ
  if (!cos.starter && pp[STARTER.id] && STARTER.stadiums.some((k) => rest.includes(k))) rows += `<div class="ipRow all"><div class="ipTxt"><b>お得パック(1 回だけ)</b><small>${STARTER.stadiums.map((k) => INFO[k] && INFO[k].name).filter(Boolean).join('・')} と グラブ・カードの枠</small></div><button class="ipBuy" data-hub="starter">見る</button></div>`;
  if (others.length) rows += `<p class="ipSub">ほかの球場</p>` + others.map((k) => row(k, INFO[k].name, INFO[k].desc)).join('');
  const keep = show ? 0 : (($('.ipSheet', s) || {}).scrollTop || 0);   // 11/25 復元・購入の後も読んでいた所のまま(下の知らせが見えるように)
  s.innerHTML = `<div class="ipSheet"><h2>球場を開く</h2>`
    + (rest.length ? `<p class="ipLead">一度買えばずっと遊べます(買い切り)。浜風の球場はそのまま遊べます。</p>${rows}` : '<p class="ipLead">すべての球場が開いています。</p>')
    + `<p class="ipMsg">${msg}</p>`
    + `<div class="ipFoot"><button class="ipRestore" ${busy ? 'disabled' : ''}>購入を復元</button><button class="ipClose">閉じる</button></div></div>`;
  s.classList.remove('hide');
  if (keep) { const sh = $('.ipSheet', s); if (sh) sh.scrollTop = keep; }
  s.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); buy(b.dataset.buy); }));
  s.querySelectorAll('[data-hub]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); openHub(b.dataset.hub); }));
  s.querySelectorAll('[data-vstry]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); vsTry(); }));   // 12/6 stnext1215
  $('.ipRestore', s).addEventListener('click', (e) => { e.stopPropagation(); restore(); });
  $('.ipClose', s).addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); });
}

// 12/6 夜 stnext1215 持ち主「球場の見せ方の手直しも進めてください」: 今日のオンライン対戦の球場(site の js/versus.js の vsParkOf)がまだ開いていない球場なら、
//   「対戦なら買わずに守れます」を 1 行(gate.js の r4walk.vsGo の道で、対戦の間だけ開く今の作り)。押すと対戦の画面へ。それ以外の日は何も出さない
function vsTryId() { try { const V = window.__vs; return V && V.vsParkOf && V.open ? V.vsParkOf(Date.now()).id : ''; } catch (e) { return ''; } }
function vsTryHtml(k, cls) {
  if (C.mode !== 'shop' || !k || isOpen(k) || vsTryId() !== k) return '';
  return `<button type="button" class="${cls}" data-vstry="${esc(k)}"><b>今日のオンライン対戦はこの球場</b><small>対戦なら買わずにこの球場で守れます ›</small></button>`;
}
function vsTry() {
  try { const a = window.__app; if (a && a.ui && a.ui.hideAll) a.ui.hideAll(); } catch (e) { /* なし */ }
  try { window.__vs.open(); } catch (e) { /* なし */ }
}
// 12/1 夜 欲しい球場を見た時: ガチャでも当たる・メダルでも開ける(site の js/gear.js の ST_P・ST_MEDALS・stPool。ガチャに入る球場だけ)
function gachaStLine(k) {
  try {
    const G = window.__bpGear; if (!G || !G.stPool || !G.stPool().some((s) => s.id === k)) return '';
    const m = Math.min(+G.load().stm || 0, G.ST_MEDALS), pct = +(G.ST_P * 100).toFixed(2);
    return `<p class="ipMedal">ガチャでも ${pct}% で当たります。球場メダル ${m} / ${G.ST_MEDALS} 枚でも開けます(ガチャ 1 回で 1 枚)</p>`;
  } catch (e) { return ''; }
}
async function buy(k) {
  const pl = plugin(), p = plans[k];
  if (!pl || !p || busy) return;
  if (!(await ageGate(p))) { render(); renderHub(); return; }   // 12/1 夜 未成年の月の上限
  busy = true; msg = ''; render();
  let got = null;
  try {
    const r = await pl.purchasePackage({ aPackage: p.pkg });
    addSpent(yenOf(p));
    got = activeOf(r); setOwned(got, false); setCos(r, false);
    const opened = k === 'all' ? got.all : (got[k] || got.all);
    msg = opened ? '開きました。ありがとうございます' : '購入を確かめられませんでした。「購入を復元」をお試しください';
  } catch (e) {
    msg = cancelled(e) ? '購入をやめました' : '購入できませんでした。時間をおいてもう一度お試しください';
  }
  busy = false; render();
  const to = k === 'all' ? (want || KEYS[0]) : k;
  if (got && isOpen(to)) setTimeout(() => go(to), 900);
}
const cancelled = (e) => !!(e && (e.userCancelled || e.code === '1' || /cancel/i.test(String(e.message || ''))));
async function restore() {
  const pl = plugin();
  if (!pl || busy) { msg = 'アプリ版で購入を復元できます'; render(); renderHub(); return; }
  busy = true; msg = ''; render(); renderHub();
  try {
    const r = await pl.restorePurchases();
    const got = activeOf(r);
    setOwned(got, true); setCos(r, true); grantTix(r); grantGrow(r); grantGacha(r); grantFirst(r); grantBp(r); grantBpPass();
    msg = got.all || KEYS.some((k) => got[k]) || Object.keys(cos.items).length || passActive() || bppassActive() || cos.boost ? '購入を復元しました' : 'このアカウントでは購入が見つかりませんでした';
  } catch (e) { msg = '購入を復元できませんでした'; }
  busy = false; render(); renderHub();
}
// 開いた球場で始める(ゲームの決定と同じく、選択を残して読み直し、読み終わったらそのまま始める: main.js が r4walk.go を見る)
function go(k) {
  try { const s = JSON.parse(localStorage.getItem('r4walk.sel') || '{}'); s.stadium = k; localStorage.setItem('r4walk.sel', JSON.stringify(s)); } catch (e) { /* なし */ }
  try { sessionStorage.setItem('r4walk.go', '1'); } catch (e) { /* なし */ }
  // 11/27 買ってすぐ遊ぶ時も、ゲームの球場替えと同じく描く所と音を先に片付け、読み直しで移る(location.href への移動だと iOS の WKWebView が
  // 前の球場のページを丸ごと残し、記憶が積み上がって落ちる。main.js の setStadium の注)。ゲームの道が無い時は自分で読み直す
  try { const a = window.__app, ap = a && a.ui && a.ui.app; if (ap && typeof ap.setStadium === 'function' && ap.stadium !== k) { ap.setStadium(k); return; } } catch (e) { /* 下へ */ }
  const u = new URL(location.href); u.searchParams.set('stadium', k);
  try { history.replaceState(history.state, '', u.toString()); location.reload(); } catch (e) { location.replace(u.toString()); }
}

// 11/25 選ぶ画面(site の stadium_picker.js)の、まだ開いていない球場のカードに値段の札を足す(鍵の印の横)。値段が分からない時は足さない
function decorate() {
  const scr = $('#stadiumScreen'); if (!scr) return;
  const tag = (k) => (C.mode === 'shop' && !isOpen(k) && plans[k] ? `<i class="ipPrice">${plans[k].price}</i>`
    : C.mode === 'shop' && !isOpen(k) && INFO[k] && ready && plans.all ? '<i class="ipPrice ipPk">パック</i>' : '');   // 11/28 単品がストアに無い球場は「パック」
  scr.querySelectorAll('.stCard').forEach((b) => {
    const t = $('.stTags', b); if (!t) return;
    const old = $('.ipPrice', t); if (old) old.remove();
    const h = tag(b.dataset.id); if (h) t.insertAdjacentHTML('beforeend', h);
  });
  const big = $('.stBigTags', scr), pk = window.__app && window.__app.ui && window.__app.ui.picker;
  if (big && pk && pk.sel) { const old = $('.ipPrice', big); if (old) old.remove(); const h = tag(pk.sel); if (h) big.insertAdjacentHTML('beforeend', h); }
  // 11/28 鍵の球場を選んだ時: 見本の下に「全部パックなら全 11 球場」を 1 行(押すと買う画面。単品と並べて見せる)。閉じる物ではなく、選ぶ画面の中の 1 行だけ
  const info = $('.stInfo', scr), oldA = $('.ipAllHint', scr); if (oldA) oldA.remove();
  if (info && pk && pk.sel && C.mode === 'shop' && !isOpen(pk.sel) && INFO[pk.sel] && plans.all && showAll(KEYS.filter((k) => !isOpen(k)))) {
    const only = ready && !plans[pk.sel];
    info.insertAdjacentHTML('beforeend', `<button class="ipAllHint" type="button"><b>${only ? 'この球場は 全部パックで' : `全部パックなら ${KEYS.length} 球場すべて`}</b>`
      + `<small>${only ? `${KEYS.length} 球場すべてが開きます` : 'この球場も入ります'}${NOPRICE ? '' : (allAnchor('・') || `・${esc(plans.all.price)}`)}</small></button>`);
    const hb = $('.ipAllHint', info);
    hb.addEventListener('click', (e) => { e.stopPropagation(); openSheet(pk.sel); });
    ['touchstart', 'pointerdown', 'mousedown'].forEach((ev) => hb.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
  }
  // 12/6 stnext1215 今日のオンライン対戦の球場なら、買わずに守れる道を 1 行(その日の 1 球場だけ)
  const oldV = $('.ipVsTryP', scr); if (oldV) oldV.remove();
  const vh = info && pk && pk.sel ? vsTryHtml(pk.sel, 'ipVsTryP') : '';
  if (vh) {
    info.insertAdjacentHTML('beforeend', vh);
    const vb = $('.ipVsTryP', info);
    vb.addEventListener('click', (e) => { e.stopPropagation(); vsTry(); });
    ['touchstart', 'pointerdown', 'mousedown'].forEach((ev) => vb.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
  }
}
(function hookPicker(n) {
  const pk = window.__app && window.__app.ui && window.__app.ui.picker;
  if (pk && pk.pick && !pk.__ipHooked) {
    const orig = pk.pick.bind(pk); pk.pick = (id) => { const r = orig(id); try { decorate(); } catch (e) { /* なし */ } return r; }; pk.__ipHooked = true; decorate(); return;
  }
  if (n < 120) setTimeout(() => hookPicker(n + 1), 500);
})(0);

// ================================================================ 11/26 ショップ(パック・パス・券・着せ替え)
// 見た目は ChatGPT イメージの案(site の _chatgpt_shop_1126/1_shop.png・1_shop_alt_orange.png・4_pass.png・5_pack.png)。値段のボタンは緑。字は HTML、飾りの絵は img/shop2_*.webp
const nameOf = (id) => (COS.get(id) || {}).name || id;
const ownsItem = (id) => !!cos.items[id];
const sumOf = (ids) => ids.reduce((t, id) => t + ((pp[single(id)] && pp[single(id)].value) || 0), 0);
const fmt = (v, ref) => { if (!v) return ''; try { const cur = (ref && ref.cur) || 'JPY'; return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'JPY' ? 0 : 2 }).format(v); } catch (e) { return String(v); } };
const H = () => window.__bpLocker || { head: (t) => `<h1>${t}</h1>`, shelf: (t, i, r, b) => b };
const img = (k) => `img/shop2_${k}.webp`;
const secShelf = (sec, html) => html.replace('<section class="bpShelf ', `<section data-sec="${sec}" class="bpShelf `);
let hubFocus = '', hubMsg = '', hubPage = 'top';
function hubEl() {
  let s = $('#bpShop');
  if (!s) {
    s = document.createElement('section'); s.id = 'bpShop'; s.className = 'bpScreen hide'; document.body.appendChild(s); guard(s);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      const a = b.dataset.act;
      if (b.dataset.p) buyProduct(b.dataset.p);
      else if (a === 'close') { if (hubPage !== 'top' && hubFocus !== 'pass') { hubPage = 'top'; renderHub(); } else closeHub(); }
      else if (a === 'restore') restore();
      else if (a === 'locker') { closeHub(); if (window.__bpLocker) window.__bpLocker.open(b.dataset.tab || 'glove'); }
      else if (a === 'stadiums') { closeHub(); openSheet(KEYS.find((k) => !isOpen(k)) || KEYS[0]); }
      else if (b.dataset.wkst) { closeHub(); openSheet(b.dataset.wkst); }
      else if (a === 'pass') { hubPage = 'pass'; hubFocus = ''; renderHub(); }
      else if (a === 'sets') { hubPage = 'sets'; renderHub(); }
      else if (a === 'pack') openPack();
      else if (a === 'gacha') { const G = gearApi(); if (G) G.open({ onClose: () => renderHub() }); }
      else if (b.dataset.cosbuy) {   // 12/1 夜 第7弾を BP で買う(足りない時は BP を買う画面へ)
        const G = gearApi(); if (!G || !G.buyCos) return;
        const r = G.buyCos(b.dataset.cosbuy); hubMsg = r.msg;
        if (!r.ok && r.need > 0 && bpSold()) openBpBuy({ need: r.need, onDone: () => renderHub() });
        renderHub();
      }
      else if (a === 'claim') { const g = COS.claimPassGifts(); hubMsg = g.length ? `${g.map((c) => c.name).join('・')} を受け取りました` : '今月の分は受け取り済みです'; renderHub(); }
    });
  }
  return s;
}
function openHub(focus) {
  hubFocus = focus || ''; hubMsg = '';
  hubPage = hubFocus === 'pass' ? 'pass' : (hubFocus === 'cos' || hubFocus.startsWith('item:')) ? 'sets' : 'top';
  const s = hubEl(); s.classList.remove('hide'); s.dataset.page = ''; renderHub();
  try { const a = window.__app; if (a && a.ui) a.ui.app.setOverlay(true); } catch (e) { /* なし */ }
  if (hubFocus === 'starter' && !cos.starter) openPack();
  if (hubPage === 'top' && hubFocus) setTimeout(() => { const t = $(`[data-sec="${hubFocus}"]`, s); if (t) t.scrollIntoView({ block: 'start' }); }, 30);
}
function closeHub() { const s = $('#bpShop'); if (s) s.classList.add('hide'); if (passView) { passView.dispose(); passView = null; } }
function btn(id, label, cls) {
  const p = pp[id];
  return `<button class="shBuy${cls ? ' ' + cls : ''}" data-p="${id}" ${p && !busy ? '' : 'disabled'}>${p ? esc(label ? label(p) : p.price) : (ready ? '準備中' : '読み込み中')}</button>`;
}
// 1 つあたりが一番安い段に「いちばんお得」(値段が分からない時は付けない)
const bestOf = (tiers) => { let b = null, bv = Infinity; for (const t of tiers) { const v = t.per; if (v != null && v < bv) { bv = v; b = t.key; } } return b; };
function tierHtml(t, best) {
  const art = t.glyph ? `<i class="shTi shGlyph">${esc(t.glyph)}</i>` : `<i class="shTi" style="background-image:url('${t.img}')"></i>`;   // 11/27 成長の棚は絵の代わりに字(×2・+3)
  return `<div class="shTier${t.key === best ? ' best' : ''}">${t.key === best ? '<i class="shBest">いちばんお得</i>' : ''}<b>${esc(t.name)}</b>${art}${t.note ? `<small>${t.note}</small>` : ''}${t.btn}</div>`;
}
// 11/27 成長の棚(守備のキャリア): 成長ブースト(買い切り)・特訓チケット 1/5/15 枚・能力アップの特訓 1/3 回
// ストアに成長の品がまだ無い時(登録の前の版など)は、棚も案内も出さない(「準備中」だらけにしない)
const growSold = () => !!(pp[GROW.boost.id] || Object.keys(GROW.train).some((id) => pp[id]) || Object.keys(GROW.abup).some((id) => pp[id]));
function growHtml() {
  if (!growSold()) return '';
  const g = growNow(), lb = NOPRICE ? () => '買う' : null;
  const per = (id, n) => (pp[id] && pp[id].value ? pp[id].value / n : null);
  const perTx = (id, n, u) => (n > 1 && pp[id] && pp[id].value && !NOPRICE ? `1 ${u} ${esc(fmt(pp[id].value / n, pp[id]))}` : '');
  const trT = Object.keys(GROW.train).map((id) => ({ key: id, name: `${GROW.train[id]} 枚`, glyph: '×2', per: per(id, GROW.train[id]), note: perTx(id, GROW.train[id], '枚') || '次の 1 試合', btn: btn(id, lb) }));
  const abT = Object.keys(GROW.abup).map((id) => ({ key: id, name: `${GROW.abup[id]} 回`, glyph: '+3', per: per(id, GROW.abup[id]), note: perTx(id, GROW.abup[id], '回') || '選んだ能力', btn: btn(id, lb) }));
  return secShelf('grow', H().shelf('成長', '', `特訓チケット ${g.train} 枚 ・ 能力アップ ${g.abup} 回`, `
    <div class="shGrowTop"><i class="shGlyph big">×1.5</i><div><b>成長ブースト</b><small>守備のキャリアの経験値が ずっと 1.5 倍(買い切り)。能力が早く伸びて、評価と UZR が上がりやすく、早くプロへ上がれます。${boostUntil() ? `<br>いまは はじめてパックの分が あと ${esc(leftText(boostUntil()))} 有効です。` : ''}</small></div>${cos.boost ? '<span class="shOn">有効</span>' : btn(GROW.boost.id, lb)}</div>
    <p class="shGrowCap">特訓チケット: 1 枚で 次の 1 試合の経験値 2 倍(ブーストと重ねて 3 倍)</p>
    <div class="shShelf grow3">${trT.map((t) => tierHtml(t, bestOf(trT))).join('')}</div>
    <p class="shGrowCap">能力アップの特訓: 肩・守備から選んで すぐ +3(70 から +2・99 まで)</p>
    <div class="shShelf grow2">${abT.map((t) => tierHtml(t, bestOf(abT))).join('')}</div>
    <p class="shSmall">使うのは 守備のキャリアの画面の「成長」から。くじ引きではなく、決まった数だけ上がります。</p>`));
}
// 11/28 持ち主「球場のパックを押して出すような感じにして」: ショップを開いた最初の段に球場のパック(全部パック・お得パック)を大きく。
// 全部パックは全球場の写真を並べ、お得パックは球場 3 つの写真と着せ替え。得の額はストアの値段から(saveHtml)。持っている物は出さない。
// 「いちばんお得」は今の仕組み(bestOf: 1 つあたりが一番安い段)と同じく、1 球場あたりの値段で単品・お得パック・全部パックを比べて付ける
function packHtml() {
  const rest = KEYS.filter((k) => !isOpen(k)), a = plans.all, st = pp[STARTER.id];
  const showA = showAll(rest), showS = !cos.starter && !!st;
  if (!showA && !showS) return '';
  const lb = (p) => (p ? (NOPRICE ? '買う' : esc(p.price)) : (ready ? '準備中' : '読み込み中'));
  const singles = KEYS.map((k) => plans[k]).filter((p) => p && p.value);
  const tiers = [{ key: 'one', per: singles.length ? Math.min(...singles.map((p) => p.value)) : null }];
  if (showS) tiers.push({ key: 'starter', per: st.value ? st.value / STARTER.stadiums.length : null });
  if (showA) tiers.push({ key: 'all', per: a && a.value ? a.value / KEYS.length : null });
  const best = bestOf(tiers);
  const badge = (k) => (best === k ? '<i class="shBest">いちばんお得</i>' : '');
  const th = (k, big) => `<i class="spTh${isOpen(k) ? ' own' : ''}${big ? ' big' : ''}"><img src="img/stadium_thumbs/${k}.jpg" alt="" loading="lazy"><em>${esc(INFO[k] ? INFO[k].name : k)}</em></i>`;
  let h = `<section class="spPack" data-sec="stpack"><h2 class="spHead">球場パック</h2>`;
  // 11/28 夜 球場を 1 つも持っていない人にだけ 1 行: 持つと守備のキャリア(社会人・プロ)の試合の球場が替わる(site の js/career.js の pickPark)
  if (rest.length === KEYS.length) h += `<p class="spNote spCar">球場を持つと、守備のキャリアの社会人・プロの試合が持っている球場から選ばれます(高校は浜風の球場)。</p>`;
  if (showA) {
    const miss = packSum(rest).miss;
    h += `<div class="spCard all${best === 'all' ? ' best' : ''}" data-sec="allpack">${badge('all')}
      <div class="spTop"><div><b>全部パック</b><small>${KEYS.length} 球場すべて ・ これから増える球場も入る買い切り</small></div>
      <button class="shBuy" data-p="bokura_all_st" ${a && !busy ? '' : 'disabled'}>${lb(a)}</button></div>
      <div class="spGrid">${KEYS.map((k) => th(k)).join('')}</div>
      ${saveHtml(rest, 0, a, 'spSave')}${ready && miss.length && a ? `<p class="spNote">${esc(nameList(miss))}は、いまは全部パックで開けます。</p>` : ''}
      ${rest.length < KEYS.length ? `<p class="spNote">持っている ${KEYS.length - rest.length} 球場には印。残り ${rest.length} 球場が開きます。</p>` : ''}</div>`;
  }
  if (showS) {
    const extra = sumOf(STARTER.items);
    h += `<div class="spCard starter${best === 'starter' ? ' best' : ''}" data-sec="starter">${badge('starter')}
      <div class="spTop"><div><b>お得パック<em>1回だけ</em></b><small>球場 3 つ と グラブの色・柄・カードの枠</small></div>
      <button class="shBuy" data-act="pack" ${st ? '' : 'disabled'}>${lb(st)}</button></div>
      <div class="spGrid three">${STARTER.stadiums.map((k) => th(k, true)).join('')}</div>
      <div class="shChips spChips">${STARTER.items.map((x) => `<span class="${ownsItem(x) ? 'own' : ''}">${esc(nameOf(x))}</span>`).join('')}</div>
      ${saveHtml(STARTER.stadiums, extra, st, 'spSave')}</div>`;
  }
  return h + '</section>';
}
const nextSeasonMonth = () => [0, 1, 2, 3].map((d) => ((COS.nowMonth() - 1 + d) % 12) + 1).find((m) => COS.CAT.some((c) => c.season && c.season.m === m));
function topHtml() {
  let h = H().head('ショップ', 'ぼくらのボールパーク');
  h += firstHtml();
  h += packHtml();
  h += weekendHtml();
  h += growHtml();
  h += bpHtml();   // 12/1 BP の棚
  h += w7Html();   // 12/1 夜 第7弾の着せ替え(BP で直接買える物・ガチャの目玉)
  h += gachaHtml();
  // シーズンパス(押すとパスの画面: 中身・更新と解約の説明・規約のリンクを見てから加入)
  const ps = pp[PASS.id];
  h += `<div class="shBanner pass" data-sec="pass"><i class="shArt" style="background-image:url('${img('passcard')}')"></i><div><h2>シーズンパス</h2>
    <p>${passActive() ? '加入しています。今月の特典はパスの画面で。' : '毎月の季節のグラブの柄とカードの枠、毎日の券と特訓チケット 1 枚。'}</p>
    ${!passActive() && ps && ps.intro && !NOPRICE ? `<p class="shIntro">はじめて加入する方は 初月 ${esc(ps.intro.price)}(2か月目から ${esc(ps.price)} / 月)</p>` : ''}
    <button class="shBuy" data-act="pass" ${ps || passActive() ? '' : 'disabled'}>${passActive() ? '特典を見る' : ps ? `${esc(ps.price)} / 月` : (ready ? '準備中' : '読み込み中')}</button></div></div>`;
  // 着せ替え: 単品(ロッカーで)・セット・まとめ
  const singles = SINGLE.filter((id) => !COS.get(id).season).map((id) => pp[single(id)]).filter(Boolean);
  const minS = singles.length ? singles.reduce((a, b) => (a.value <= b.value ? a : b)) : null;
  const setIds = Object.keys(SETS).filter((id) => !SETS[id].season);
  const setPer = setIds.map((id) => (pp[id] && pp[id].value ? pp[id].value / SETS[id].items.length : null)).filter((v) => v != null);
  const allP = pp[LOCKER_ALL.id];
  const cosT = [
    { key: 's', name: '単品', img: img('cos1'), per: minS ? minS.value : null, note: minS ? `${esc(minS.price)} から` : '', btn: '<button class="shBuy sub" data-act="locker">選ぶ</button>' },
    { key: 'set', name: 'セット', img: img('cos2'), per: setPer.length ? Math.min(...setPer) : null, note: `${setIds.length} 種のセット`, btn: '<button class="shBuy sub" data-act="sets">見る</button>' },
    { key: 'all', name: 'まとめ', img: img('cos3'), per: allP && allP.value ? allP.value / LOCKER_ALL.items.length : null, note: `今ある ${LOCKER_ALL.items.length} 種すべて`, btn: LOCKER_ALL.items.every(ownsItem) ? '<span class="shOn">そろっています</span>' : btn(LOCKER_ALL.id) },
  ];
  h += secShelf('cos', H().shelf('着せ替え', '', '', `<div class="shShelf"><i class="shBig" style="background-image:url('${img('cosbig')}')"></i>${cosT.map((t) => tierHtml(t, bestOf(cosT))).join('')}</div>
    ${allP && sumOf(LOCKER_ALL.items) > allP.value ? `<p class="shSmall">まとめは、単品で全部買うと ${esc(fmt(sumOf(LOCKER_ALL.items), allP))} の分です。</p>` : ''}`));
  // 券: 5・15・40 枚
  const tixIds = Object.keys(TIX);
  const tixT = tixIds.map((id, i) => ({ key: id, name: ['単品', 'セット', 'まとめ'][i], img: img('tix' + (i + 1)), per: pp[id] && pp[id].value ? pp[id].value / TIX[id] : null, note: `${TIX[id]} 枚${pp[id] && pp[id].value ? `・1 枚 ${esc(fmt(pp[id].value / TIX[id], pp[id]))}` : ''}`, btn: btn(id) }));
  h += secShelf('tix', H().shelf('券', '', `持っている ${tixNow()} 枚`, `<div class="shShelf"><i class="shBig" style="background-image:url('${img('tixbig')}')"></i>${tixT.map((t) => tierHtml(t, bestOf(tixT))).join('')}</div>
    <p class="shSmall">ボールが飛んでくる券: ボールパークで過ごす中で、客席で使うと次の打球が自分の方へ。買った券は 1 日の枚数の決まりの外で、何枚でも持てます。</p>`));
  // 球場: 単品・まとめ(全部パック)
  const rest = KEYS.filter((k) => !isOpen(k));
  const one = KEYS.map((k) => plans[k]).find(Boolean);
  const stT = [
    { key: 'one', name: '単品', img: img('st1'), per: one ? one.value : null, note: rest.length ? `まだ ${rest.length} 球場` : 'すべて開いています', btn: rest.length ? `<button class="shBuy" data-act="stadiums">${one ? esc(one.price) : '見る'}</button>` : '<span class="shOn">開いています</span>' },
    { key: 'all', name: 'まとめ', img: img('st3'), per: plans.all && plans.all.value ? plans.all.value / KEYS.length : null, note: `${KEYS.length} 球場すべて・これから増える球場も${owned.all ? '' : allAnchor('<br>')}`, btn: owned.all ? '<span class="shOn">持っています</span>' : `<button class="shBuy" data-p="bokura_all_st" ${plans.all && !busy ? '' : 'disabled'}>${plans.all ? esc(plans.all.price) : '準備中'}</button>` },
  ];
  h += secShelf('stadiums', H().shelf('球場', '', '', `<div class="shShelf two"><i class="shBig" style="background-image:url('${img('stbig')}')"></i>${stT.map((t) => tierHtml(t, bestOf(stT))).join('')}</div>`));
  // 季節(その月だけ並ぶ。毎年同じ月にまた並ぶ)
  const sea = Object.keys(SETS).filter((id) => SETS[id].season === COS.nowMonth());
  if (sea.length) h += H().shelf(`${COS.nowMonth()}月の着せ替え`, '', '', `<div class="shSets">${sea.map(setCard).join('')}</div><p class="shSmall">この月に並び、毎年 ${COS.nowMonth()}月にまた並びます。シーズンパスの間は、この月の分を受け取れます。</p>`);
  return h;
}
// 12/1 夜 第7弾「ナイターの主役」(site の js/cosmetics.js の W7・js/gear.js)。始まりの日から。BP で買う所は gear.js の buyCos(アプリ版もブラウザ版も同じ)
const w7List = () => { try { const G = gearApi(); if (!G || !COS.w7Open || !COS.w7Open()) return []; G.syncWaves(); return G.ITEMS.filter((x) => x.cos); } catch (e) { return []; } };
// 期間限定のパックの BP で買える分(SR 2 つと R 1 つなど)。第7弾が無い時は ''
function w7Note(bp) {
  const L = w7List().filter((x) => x.bp > 0); if (!L.length) return '';
  const sr = (L.find((x) => x.rar === 'SR') || {}).bp || 0, r = (L.find((x) => x.rar === 'R') || {}).bp || 0;
  if (sr && r && sr * 2 + r === bp) return `${bp.toLocaleString()} BP で 第7弾の着せ替え SR 2 つと R 1 つがちょうど買えます`;
  return sr ? `${bp.toLocaleString()} BP で 第7弾の着せ替え SR が ${Math.floor(bp / sr)} つ買えます` : '';
}
function w7Html() {
  const L = w7List(); if (!L.length) return '';
  const G = gearApi(), S = G.load(), bpNowN = (() => { try { return window.__bpPoints.balance(); } catch (e) { return 0; } })();
  const buyL = L.filter((x) => x.bp > 0).sort((a, b) => b.bp - a.bp), top = L.filter((x) => x.rar === 'SSR');
  return secShelf('w7', H().shelf('第7弾 ナイターの主役', '', `集めた ${L.filter((x) => S.own[x.id]).length} / ${L.length}`, `
    <p class="shGrowCap">着せ替え ${L.length} 種(見た目だけ・能力は変わりません)。ガチャで出るほか、${buyL.length} 種は BP で直接買えます。</p>
    <div class="w7Top">${top.map((x) => `<div>${G.iconHtml(x.id, 0)}<b>${esc(x.name)}</b><small>SSR・ガチャ</small></div>`).join('')}</div>
    <p class="shSmall">SSR の枠「${esc((top.find((x) => x.cos === 'frame') || {}).name || '')}」などと称号は、オンライン対戦の札・ランキングでほかの人にも見えます。</p>
    <div class="w7Buy">${buyL.map((x) => `<div class="${S.own[x.id] ? 'own' : ''}">${G.iconHtml(x.id, 0, 'sm')}<span><b>${esc(x.name)}</b><small>${x.rar}・${x.bp.toLocaleString()} BP</small></span>${S.own[x.id] ? '<span class="shOn">持っています</span>' : `<button class="shBuy sub" data-cosbuy="${x.id}" ${busy ? 'disabled' : ''}>${x.bp.toLocaleString()} BP${bpNowN < x.bp ? '<br><small>BP が足りません</small>' : ''}</button>`}</div>`).join('')}</div>
    <p class="shSmall"><button class="lkLink" data-act="gacha">ガチャの画面と「出る物と確率」を見る</button> ・ <button class="lkLink" data-act="locker" data-tab="frame">ロッカーで見る</button></p>`));
}
function setCard(id) {
  const S = SETS[id] || { name: LOCKER_ALL.name, items: LOCKER_ALL.items }, p = pp[id], sum = sumOf(S.items), done = S.items.every(ownsItem);
  return `<div class="shSet"><b>${esc(S.name)}</b><div class="shChips">${S.items.map((x) => `<span class="${ownsItem(x) ? 'own' : ''}">${esc(nameOf(x))}</span>`).join('')}</div>
    ${p && sum > p.value ? `<span class="shWas">単品で買うと ${esc(fmt(sum, p))}</span>` : ''}${done ? '<span class="shOn">そろっています</span>' : btn(id)}</div>`;
}
function setsHtml() {
  const reg = Object.keys(SETS).filter((id) => !SETS[id].season), sea = Object.keys(SETS).filter((id) => SETS[id].season === COS.nowMonth());
  return H().head('セット', 'ショップ') + H().shelf('着せ替えのセット', '', '', `<div class="shSets">${[...reg, ...sea, LOCKER_ALL.id].map(setCard).join('')}</div>
    <p class="shSmall">1 つずつ選ぶ時は <button class="lkLink" data-act="locker">ロッカー</button> で、グラブを回して見たり、カードの枠をためしてから買えます。</p>`);
}
let passView = null;
function passFeature() {
  const gifts = COS.passGifts(), m = gifts.length ? COS.nowMonth() : nextSeasonMonth();
  const feat = gifts.length ? gifts : COS.CAT.filter((c) => c.season && c.season.m === m);
  return { gifts, m, feat, pat: (feat.find((c) => c.kind === 'gpat') || {}).id || 'gp_star' };
}
function passHtml() {
  const on = passActive(), ps = pp[PASS.id], F = passFeature();
  const ios = platform() === 'ios';
  return H().head('シーズンパス', '')
    + `<div class="psHero"><div class="psRib">${F.gifts.length ? '今月の目玉' : `${F.m}月の目玉`}</div><div class="psStage"><i class="lkRays"></i><i class="lkPed"></i><canvas class="psGl"></canvas></div>
       <div class="psGift">${F.feat.map((c) => esc(c.name)).join('・')}${F.gifts.length ? '' : `(${F.m}月 1 日から受け取れます)`}</div></div>`
    + H().shelf('毎月の特典', '', '', `<ul class="psList">
      <li><i style="background-image:url('${img('b_glove')}')"></i><div><b>季節のグラブの柄</b><small>毎月、その季節のグラブの柄を受け取れます。受け取った物は、パスをやめても残ります。パスの間は、前の季節の柄も使えます。</small></div></li>
      <li><i style="background-image:url('${img('b_frame')}')"></i><div><b>限定カードの枠</b><small>季節のカードの枠と、パスの間だけ使える枠「シーズンパス」。殿堂に残せる選手も 50 人から 300 人に。</small></div></li>
      <li><i style="background-image:url('${img('b_tix')}')"></i><div><b>毎日の券と特訓チケット</b><small>毎日、ボールが飛んでくる券を 1 枚と、特訓チケット(守備のキャリアの次の 1 試合の経験値が 2 倍)を 1 枚 受け取れます(アプリを開いた時)。</small></div></li>
      <li><i style="background-image:url('${img('b_stad')}')"></i><div><b>新しい球場を先に遊べる</b><small>これから足す球場を、発売の約 2 週間前から遊べます(全部パックを持っている人も同じ)。今ある球場は、これまで通り 1 つずつ・全部パックで開きます。</small></div></li></ul>
      <p class="shSmall">季節の着せ替え・枠・券は見た目と遊びの便利です。特訓チケットは守備のキャリアの経験値が増えるだけで、くじではありません(中身はすべて決まっています)。</p>
      ${on ? `<div class="shLinks"><span class="shOn">加入しています</span>${F.gifts.length ? '<button class="shBuy" data-act="claim">今月の分を受け取る</button>' : ''}</div>` : `${ps && ps.intro && !NOPRICE ? `<p class="psIntro">はじめて加入する方は 初月 ${esc(ps.intro.price)}、2か月目からは ${esc(ps.price)} / 月 です。</p>` : ''}<button class="lkBuy psJoin" data-p="${PASS.id}" ${ps && !busy ? '' : 'disabled'}>${ps ? `加入する ${esc(ps.price)} / 月` : (ready ? '準備中' : '読み込み中')}</button>`}
      <p class="shLegal">1 か月ごとの自動更新です。お支払いは購入の確定の時に${ios ? ' Apple ID' : 'ストアのアカウント'}に請求され、期間の終わりの 24 時間前までに解約しないかぎり、${ps && ps.intro ? '2か月目からは通常の値段で' : '同じ値段で'}自動で更新されます。${ps && ps.intro ? '初月の値引きは、はじめて加入する方だけです(ストアが決めます)。' : ''}解約と更新の確かめは${ios ? ' iPhone の「設定」→ 名前 →「サブスクリプション」' : ' Play ストアの「お支払いと定期購入」→「定期購入」'}からできます。</p>
      <div class="shLinks"><a href="${ios ? EULA : TERMS}" target="_blank" rel="noopener">利用規約</a>|<a href="${PRIVACY}" target="_blank" rel="noopener">プライバシーポリシー</a>|<button data-act="restore">購入を復元</button>|<a href="${ios ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions'}" target="_blank" rel="noopener">定期購入の管理</a></div>`);
}
function renderHub() {
  const s = $('#bpShop'); if (!s || s.classList.contains('hide')) return;
  const sh0 = $('.bpSheet', s), keep = sh0 ? sh0.scrollTop : 0, samePage = s.dataset.page === hubPage;
  if (passView && hubPage !== 'pass') { passView.dispose(); passView = null; }
  const body = hubPage === 'pass' ? passHtml() : hubPage === 'sets' ? setsHtml() : topHtml();
  const keepCv = hubPage === 'pass' && passView && samePage ? passView.c : null;
  if (keepCv) keepCv.remove();
  s.innerHTML = `<div class="bpSheet sh">${body}<p class="shMsg">${esc(hubMsg || msg)}</p>
    ${hubPage === 'pass' ? '' : '<div class="shLinks"><button data-act="restore">購入を復元</button></div>'}
    <p class="shSmall" style="text-align:center">${bpSold() ? 'BP のほかの品は、中身がすべて見えている物です。BP で引くガチャの出る物と確率は、ガチャの画面の「出る物と確率」で見られます。' : 'お金で引くくじはありません。売っている品は中身がすべて見えている物です。'}</p></div>`;   // 12/1 BP を売る時は文を替える
  s.dataset.page = hubPage;
  try { paintUni(s); } catch (e) { /* なし */ }
  const sh = $('.bpSheet', s); if (sh && samePage) sh.scrollTop = keep;
  if (hubPage === 'pass') {
    const cv = $('.psGl', s);
    if (keepCv) cv.replaceWith(keepCv);
    else if (cv && window.__bpLocker && window.__bpLocker.GloveView) { if (passView) passView.dispose(); passView = new window.__bpLocker.GloveView(cv, {}); passView.set('gc_blue', passFeature().pat); }
  }
}
// お得パックの窓(案 5_pack.png: 暗くした画面に金縁の窓・×・「1回だけ」・中身の絵・「買う」と「あとで」)
function openPack(auto) {
  let el = $('#bpOffer'); if (!el) { el = document.createElement('div'); el.id = 'bpOffer'; document.body.appendChild(el); guard(el); }
  const st = pp[STARTER.id];
  const sum = STARTER.stadiums.reduce((t, k) => t + ((plans[k] && plans[k].value) || 0), 0) + sumOf(STARTER.items);
  // 11/28 球場の写真で見せる(前は絵の札 3 つ)。値段はストアの値段だけ
  const th = (k) => `<div><i class="ofTh"><img src="img/stadium_thumbs/${k}.jpg" alt="" loading="lazy"></i><span>${esc(INFO[k] ? INFO[k].name : k)}</span></div>`;
  el.innerHTML = `<div class="ofBox"><div class="ofTitle"><b>お得パック</b><em>1回だけ</em></div><button class="ofX" data-x="1" aria-label="閉じる">×</button>
    <p class="ofLead">ほかの球場でも守ってみませんか</p>
    <div class="ofItems ofSt">${STARTER.stadiums.map(th).join('')}</div>
    <p>グラブの色「${esc(nameOf(STARTER.items[0]))}」と柄「${esc(nameOf(STARTER.items[1]))}」・カードの枠「${esc(nameOf(STARTER.items[2]))}」も入ります${st && sum > st.value && !NOPRICE ? `<br>ひとつずつ買うと ${esc(fmt(sum, st).replace('￥', '¥'))}` : ''}</p>
    <button class="lkBuy" data-p="${STARTER.id}" ${st && !busy ? '' : 'disabled'}>${st ? (NOPRICE ? '買う' : `買う ${esc(st.price)}`) : '準備中'}</button><button class="ofLater" data-x="1">あとで</button>
    <button class="ofShop" data-shop="1">ショップでほかのパックも見る ›</button></div>`;
  el.classList.remove('hide');
  const close = () => { el.classList.add('hide'); if (auto) nClosed(); auto = false; };
  el.onclick = async (e) => {
    if (e.target === el) { close(); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { close(); return; }
    if (b.dataset.shop) { el.classList.add('hide'); if (auto) nReset(); auto = false; if ($('#bpShop') && !$('#bpShop').classList.contains('hide')) { hubFocus = ''; renderHub(); } else openHub(''); return; }
    if (b.dataset.p) { if (auto) nReset(); auto = false; await buyProduct(b.dataset.p); if (cos.starter) { el.classList.add('hide'); toast(hubMsg || 'ありがとうございます'); } else openPack(); }
  };
}
async function buyProduct(id) {
  if (id === 'bokura_all_st') { await buy('all'); renderHub(); return; }
  const pl = plugin(), p = pp[id];
  if (!pl || !p || busy) return;
  if (id === BPFIRST.id && bpFirstDone()) { hubMsg = 'はじめての BP パックは受け取り済みです'; renderHub(); return; }   // 12/1 1 回だけ
  if (EVPACK[id] && (evpackDone(id) || !evpackLive().includes(id))) { hubMsg = evpackDone(id) ? `${EVPACK[id].name}は受け取り済みです` : `${EVPACK[id].name}の期間は終わりました`; renderHub(); return; }   // 12/1 期間限定のパック
  if ((id === BPPASS.id || id === BPPASS_Y.id) && bppassActive()) { hubMsg = `BP ${bppYear() ? '年' : '月'}パスに入っています`; renderHub(); return; }   // 12/5 年パス
  if (id === FIRST.id && (cos.first || !firstLive())) { hubMsg = cos.first ? 'はじめてパックは受け取り済みです' : 'はじめてパックの期間は終わりました'; renderHub(); return; }   // 11/29 48 時間を過ぎたら買えない
  const useIntro = !!(p.intro && !hadSub(id));   // 12/1 夜 はじめての人向けの値段で数える(サブスク)
  if (!(await ageGate(p, useIntro))) { renderHub(); render(); return; }   // 12/1 夜 未成年の月の上限(買う前に止める)
  busy = true; hubMsg = ''; renderHub();
  try {
    let before = new Set();
    try { before = new Set(((ciOf(await pl.getCustomerInfo()).nonSubscriptionTransactions) || []).map((t) => t.transactionIdentifier)); } catch (e) { /* なし */ }
    const r = await pl.purchasePackage({ aPackage: p.pkg });
    addSpent(yenOf(p, useIntro));   // 12/1 夜 今月の合計(キャンセルは上の await で投げられて、ここに来ない)
    setOwned(activeOf(r), false); setCos(r, false);
    if (TIX[id]) {
      const txs = (ciOf(r).nonSubscriptionTransactions) || [];
      const tid = r && r.transaction && r.transaction.transactionIdentifier;
      const seen = txs.some((t) => t.productIdentifier === id && !before.has(t.transactionIdentifier)) || !!(tid && txs.some((t) => t.transactionIdentifier === tid));
      const n = grantTix(r, { pid: id, matched: seen });
      hubMsg = `券を ${n || TIX[id]} 枚足しました(持っている券 ${tixNow()} 枚)`;
    } else if (BP_N[id]) {   // 12/1 BP のパック
      const txs = (ciOf(r).nonSubscriptionTransactions) || [];
      const tid = r && r.transaction && r.transaction.transactionIdentifier;
      const seen = txs.some((t) => t.productIdentifier === id && !before.has(t.transactionIdentifier)) || !!(tid && txs.some((t) => t.transactionIdentifier === tid));
      const n = grantBp(r, { pid: id, matched: seen, before }), B = bpNow();
      hubMsg = n > 0 ? `${n.toLocaleString()} BP を足しました${EVPACK[id] ? `(着せ替え ${EVPACK[id].items.map((x) => '「' + nameOf(x) + '」').join('')} も ロッカーで使えます)` : ''}(有償の BP ${B.paid.toLocaleString()}・購入から 180 日で消えます)` : '購入を確かめられませんでした。「購入を復元」をお試しください';
    } else if (GROW_N[id]) {
      const txs = (ciOf(r).nonSubscriptionTransactions) || [];
      const tid = r && r.transaction && r.transaction.transactionIdentifier;
      const seen = txs.some((t) => t.productIdentifier === id && !before.has(t.transactionIdentifier)) || !!(tid && txs.some((t) => t.transactionIdentifier === tid));
      const a = grantGrow(r, { pid: id, matched: seen, before }), g = growNow();
      hubMsg = GROW.train[id] ? `特訓チケットを ${a.train || GROW.train[id]} 枚足しました(持っている ${g.train} 枚)` : `能力アップの特訓を ${a.abup || GROW.abup[id]} 回分足しました(キャリアの画面で使えます)`;
    } else if (id === FIRST.id) {
      const txs = (ciOf(r).nonSubscriptionTransactions) || [];
      const tid = r && r.transaction && r.transaction.transactionIdentifier;
      const seen = txs.some((t) => t.productIdentifier === id && !before.has(t.transactionIdentifier)) || !!(tid && txs.some((t) => t.transactionIdentifier === tid));
      const n = cos.first ? grantFirst(r, { pid: id, matched: seen, before }) : 0;
      hubMsg = cos.first ? `はじめてパックを開きました。特訓チケット +${FIRST.train * (n || 1)}・成長ブースト ${FIRST.boostDays} 日・ユニフォーム「${nameOf(FIRST.items[0])}」` : '購入を確かめられませんでした。「購入を復元」をお試しください';
    } else if (id === GROW.boost.id) {
      hubMsg = cos.boost ? '成長ブーストが有効になりました。キャリアの経験値がずっと 1.5 倍です' : '購入を確かめられませんでした。「購入を復元」をお試しください';
    } else if (id === PASS.id) { hubMsg = passActive() ? 'シーズンパスが始まりました。ありがとうございます' : '購入を確かめられませんでした。「購入を復元」をお試しください'; dailyTix(); }
    else if (id === BPPASS.id || id === BPPASS_Y.id) { const n = grantBpPass(); hubMsg = bppassActive() ? `BP ${id === BPPASS_Y.id ? '年' : '月'}パスが始まりました。${n > 0 ? `${n.toLocaleString()} BP を足しました(有償の BP)。` : ''}${id === BPPASS_Y.id ? '入っているあいだ' : '30 日のあいだ'} 毎日 ${BPPASS.daily} BP が届きます` : '購入を確かめられませんでした。「購入を復元」をお試しください'; }   // 12/1
    else hubMsg = 'ありがとうございます。ロッカーで使えます';
    if (id === STARTER.id) { cos.starter = true; LS.set('bp.store.v1', cos); hubMsg = 'お得パックを開きました。ありがとうございます'; }
  } catch (e) { hubMsg = cancelled(e) ? '購入をやめました' : '購入できませんでした。時間をおいてもう一度お試しください'; }
  busy = false; renderHub(); render();
  try { if (window.__bpLocker) window.__bpLocker.render(); } catch (e) { /* なし */ }
}
// ロッカーから: 着せ替え(色と柄の両方のこともある)を単品で買う。終わったら done()
async function buyItems(ids, done) {
  for (const id of ids) {
    const pid = single(id);
    if (!pp[pid]) { openHub('item:' + id); return; }
    await buyProduct(pid);
    if (!ownsItem(id)) { if (hubMsg) toast(hubMsg); return; }
  }
  if (hubMsg) toast(hubMsg);
  if (done) done();
}
// シーズンパスの「毎日の券」(1 日 1 枚。アプリを開いた時・パスに入った時)
function dailyTix() {
  if (!passActive()) return;
  const d = new Date(), k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (LS.get('bp.pass.daily', '') === k) return;
  LS.set('bp.pass.daily', k); addTix(1); addGrow({ train: 1 }); toast('シーズンパス: 今日の券 +1・特訓チケット +1');   // 11/29 ガチャ 1 回の代わり
}
// 新しい球場を先に遊べる(これから足す球場だけ。site の js/stadiums.js に early: 'YYYY-MM-DD'(発売日)を書いた球場を、発売の 14 日前から、パスか全部パックの人に開く。
// gate.js は起動の前に bp.early(今先に遊べる球場)を見る)
function earlyOpen(k) {
  const s = INFO[k]; if (!s || !s.early) return false;
  const rel = Date.parse(s.early), now = Date.now();
  return now >= rel - 14 * 86400000 && now < rel && (passActive() || !!owned.all);
}
window.__bpEarly = earlyOpen;
setInterval(() => { try { LS.set('bp.early', KEYS.filter(earlyOpen)); } catch (e) { /* なし */ } }, 5000);

// 11/26 お得パックの案内: キャリアを初めて終えた時か、初めて飛び込んで捕った時に、閉じられる形で 1 回だけ(その場ではなく、次にタイトルへ戻った時)。締め切りは出さない
// 11/28 持ち主「課金が全くされてないのでされるようにして」(docs/アプリ化の引き継ぎ.md の 11/28 夕の節):
//   ・お得パックの案内を、遊んで 2 回目にタイトルへ戻った時にも出す(前はキャリアを終えるか飛び込みだけで、ほとんどの人に出ていなかった)。1 回だけ・閉じられる
//   ・ファインプレー(飛び込み・ジャンプを含む)の後、次にタイトルへ戻った時に「記念に」グラブの柄を 1 つ小さく見せる(1 日 1 回・× を 2 回で二度と出さない)
//   ・どちらも守備の最中・結果の画面には出さない(タイトルが見えていて、ほかの画面が開いていない時だけ)。1 回の戻りで案内は 1 つ
//   ・career_ui.js の歯止めと同じ数え(r4walk.nudge.v1): どの案内も合わせて 1 日 3 回まで、× を続けて 2 回で控える(買う・ショップへ進むと戻る)。?nudgecap=0 で外す(試験だけ)
//   ・くじ引き・締め切り・作り物の残り時間は無い。値段はストアの値段だけ(?noprice=1 で消える)
const NKEY = 'r4walk.nudge.v1';
const nDay = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const capsOn = () => new URLSearchParams(location.search).get('nudgecap') !== '0';
function nst() {
  let s = LS.get(NKEY, {}) || {};
  s = { n: 0, xs: 0, cool: false, open: false, web: -99, webOff: false, ...s };
  if (s.day !== nDay()) { s.day = nDay(); s.n = 0; s.webOff = false; }
  return s;
}
const nOk = () => { if (!capsOn()) return true; const s = nst(); return s.n < 3 && !s.cool; };
const nShown = () => { const s = nst(); if (s.open) s.xs = 0; s.open = true; s.n++; LS.set(NKEY, s); };
const nClosed = () => { const s = nst(); s.open = false; s.xs++; if (s.xs >= 2) s.cool = true; LS.set(NKEY, s); };
const nReset = () => { const s = nst(); s.xs = 0; s.cool = false; s.open = false; LS.set(NKEY, s); };
const FINE_PICK = ['gp_flame', 'gp_bolt', 'gp_star', 'gp_sakura'];   // 記念に見せるグラブの柄(上から、持っていない物の最初)
function finePick() {
  for (const id of FINE_PICK) if (!ownsItem(id) && pp[single(id)]) return id;
  return null;
}
const fineNo = () => { el0('#bpFine'); nClosed(); LS.set('bp.fine.no', (LS.get('bp.fine.no', 0) || 0) + 1); };
const el0 = (q) => { const e = $(q); if (e) e.classList.add('hide'); };
function openFine(id, what) {
  let el = $('#bpFine'); if (!el) { el = document.createElement('div'); el.id = 'bpFine'; document.body.appendChild(el); guard(el); }
  const p = pp[single(id)];
  let sw = '';
  try { const col = (COS.eq && COS.eq().gcolor) || 'gc_brown'; sw = window.__bpLocker && window.__bpLocker.patSwatch ? window.__bpLocker.patSwatch(col, id, 240, 160) : ''; } catch (e) { sw = ''; }
  el.innerHTML = `<div class="fnBox"><button class="ofX" data-x="1" aria-label="閉じる">×</button>
    <b class="fnHead">${esc(what || 'ナイスプレー!')}</b><small>記念に グラブの柄はいかがですか</small>
    <div class="fnRow"><i class="fnSw" style="background-image:url('${sw || img('k_gl')}')"></i>
    <div><b>${esc(nameOf(id))}</b><span>ロッカーで付けてみられます</span></div></div>
    <div class="fnBtns"><button class="lkTry" data-a="try">ロッカーで見る</button><button class="lkBuy" data-a="buy" ${p && !busy ? '' : 'disabled'}>${NOPRICE || !p ? '買う' : `買う ${esc(p.price)}`}</button></div></div>`;
  el.classList.remove('hide');
  el.onclick = async (e) => {
    if (e.target === el) { fineNo(); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { fineNo(); return; }
    nReset();
    if (b.dataset.a === 'try') { el.classList.add('hide'); if (window.__bpLocker) window.__bpLocker.open('glove'); return; }
    if (b.dataset.a === 'buy') { await buyProduct(single(id)); el.classList.add('hide'); if (hubMsg) toast(hubMsg); }
  };
}
// ================================================================ 11/29 課金圧の見直し(docs/課金圧_1129.md の 1・4・5・6)
// 守る線: お金でランダムな品を得る作りなし・昇格を売らない・守る間(試合中)に窓を出さない・どの窓も × と「あとで」で閉じる・
//   1 回の起動で窓は 1 つまで(下の winUsed。お得パック・記念の柄も同じ数え)・締め切りの字は本当の締め切り(はじめてパックの 48 時間)だけ
let winUsed = false;   // この起動で、タイトルの窓(お得パック・はじめてパック・全部パック・記念の柄・パスの 1 枚)を出したか
const winOk = () => !capsOn() || !winUsed;
const careerGames = () => { try { const D = window.__career && window.__career.data; if (D && D.tot) return +D.tot.games || 0; } catch (e) { /* 下へ */ } const d = LS.get('r4walk.career.v1', null); return (d && d.tot && +d.tot.games) || 0; };
// 何か 1 つでも買った人(球場・全部パック・着せ替え・パス・成長・券・お得パック)
const anyBought = () => !!(owned.all || KEYS.some((k) => owned[k]) || (cos.bought || []).length || Object.keys(cos.items || {}).length || cos.boost || passActive() || cos.starter || cos.first);

// ---- 1. はじめてパック(1 回だけ・始めてから 48 時間)
//   始まり = 窓を初めて出した時(bp.first.start)。48 時間を過ぎたらショップの棚からも消え、買えない(本当に消える)
const firstStart = () => +LS.get('bp.first.start', 0) || 0;
const firstEnd = () => (firstStart() ? firstStart() + FIRST.hours * 3600000 : 0);
const firstLive = () => !!(pp[FIRST.id] && !cos.first && firstStart() && Date.now() < firstEnd());
// 窓を出せる人: まだ始まっていない・キャリアを 1 試合以上・何も買っていない
const firstEligible = () => !!(pp[FIRST.id] && !cos.first && !firstStart() && careerGames() >= 1 && !anyBought());
function firstSum() {
  const t = pp['bp_train_1'], u = pp[single(FIRST.items[0])];
  return (t && t.value ? t.value * FIRST.train : 0) + (u && u.value ? u.value : 0);
}
function firstTiles() {
  const uni = nameOf(FIRST.items[0]);
  return `<div class="ofItems fpItems"><div><i class="fpGl">×2</i><span>特訓チケット ${FIRST.train} 枚</span></div>`
    + `<div><i class="fpGl b">×1.5</i><span>成長ブースト ${FIRST.boostDays} 日</span></div>`
    + `<div><i class="fpUni" data-uni="${esc(FIRST.items[0])}"></i><span>${esc(uni)}</span></div></div>`;
}
function paintUni(root) {
  root.querySelectorAll('.fpUni[data-uni]').forEach((e) => { try { COS.uniArt(e.dataset.uni).then((u) => { if (u) e.style.backgroundImage = `url('${u}')`; }); } catch (er) { /* 絵なしでも名前は出る */ } });
}
function firstHtml() {
  if (!firstLive()) return '';
  const p = pp[FIRST.id], sum = firstSum();
  return `<section class="spPack" data-sec="first"><div class="spCard first" data-sec="firstpack"><div class="spTop"><div><b>はじめてパック<em>1回だけ</em></b><small>守備のキャリアを 早く伸ばすセット ・ あと ${esc(leftText(firstEnd()))}で消えます</small></div>
    ${btn(FIRST.id, NOPRICE ? () => '買う' : null)}</div>${firstTiles()}
    ${sum > (p.value || 0) && !NOPRICE ? `<p class="spSave">ひとつずつ <s>${esc(fmt(sum, p).replace('￥', '¥'))} 以上</s> → <b>${esc(p.price)}</b></p>` : ''}</div></section>`;
}
function openFirst(auto) {
  let el = $('#bpOffer'); if (!el) { el = document.createElement('div'); el.id = 'bpOffer'; document.body.appendChild(el); guard(el); }
  const p = pp[FIRST.id], sum = firstSum();
  el.dataset.kind = 'first';
  el.innerHTML = `<div class="ofBox fp"><div class="ofTitle"><b>はじめてパック</b><em>1回だけ</em></div><button class="ofX" data-x="1" aria-label="閉じる">×</button>
    <p class="ofLead">守備のキャリアを 早く伸ばすセット</p>${firstTiles()}
    <p>特訓チケットは 1 枚で 次の 1 試合の経験値 2 倍。成長ブーストは 経験値 1.5 倍が ${FIRST.boostDays} 日(重ねて 3 倍)。ユニフォームはずっと使えます。${sum > ((p && p.value) || 0) && !NOPRICE ? `<br>ひとつずつ買うと ${esc(fmt(sum, p).replace('￥', '¥'))} 以上` : ''}</p>
    <p class="fpLeft">このパックは あと ${esc(leftText(firstEnd()))}で消えます(買えるのは 1 回だけ)</p>
    <button class="lkBuy" data-p="${FIRST.id}" ${p && !busy ? '' : 'disabled'}>${p ? (NOPRICE ? '買う' : `買う ${esc(p.price)}`) : '準備中'}</button><button class="ofLater" data-x="1">あとで</button></div>`;
  paintUni(el);
  el.classList.remove('hide');
  const close = () => { el.classList.add('hide'); if (auto) nClosed(); auto = false; };
  el.onclick = async (e) => {
    if (e.target === el) { close(); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { close(); return; }
    if (b.dataset.p) { if (auto) nReset(); auto = false; await buyProduct(b.dataset.p); if (cos.first) { el.classList.add('hide'); toast(hubMsg || 'ありがとうございます'); } else if (firstLive()) openFirst(); else el.classList.add('hide'); }
  };
}

// ---- 5. 鍵の球場を 3 回押した人に、1 回だけ全部パックの窓(次にタイトルへ戻った時)
function lockTapWatch() {
  document.addEventListener('click', (e) => {
    const c = e.target && e.target.closest && e.target.closest('#stadiumScreen .stCard'); if (!c) return;
    const k = c.dataset.id; if (!INFO[k] || isOpen(k)) return;
    LS.set('bp.lock.taps', (+LS.get('bp.lock.taps', 0) || 0) + 1);
  }, true);
}
const allWinEligible = () => !!(C.mode === 'shop' && (+LS.get('bp.lock.taps', 0) || 0) >= 3 && !LS.get('bp.allwin', 0) && !owned.all && plans.all && showAll(KEYS.filter((k) => !isOpen(k))));
function openAllWin(auto) {
  let el = $('#bpOffer'); if (!el) { el = document.createElement('div'); el.id = 'bpOffer'; document.body.appendChild(el); guard(el); }
  const a = plans.all, rest = KEYS.filter((k) => !isOpen(k)), anc = allAnchor('');
  el.dataset.kind = 'all';
  el.innerHTML = `<div class="ofBox aw"><div class="ofTitle"><b>全部パック</b><em>${KEYS.length}球場</em></div><button class="ofX" data-x="1" aria-label="閉じる">×</button>
    <p class="ofLead">気になる球場を まとめて開きませんか</p>
    <div class="awGrid">${KEYS.map((k) => `<i class="${isOpen(k) ? 'own' : ''}"><img src="img/stadium_thumbs/${k}.jpg" alt="" loading="lazy"><em>${esc(INFO[k].name)}</em></i>`).join('')}</div>
    <p>これから増える球場も入る買い切りです。守備のキャリアの社会人・プロの試合も、持っている球場から選ばれます。</p>
    ${anc ? `<p class="awAnchor">${anc}</p>` : ''}
    <button class="lkBuy" data-p="bokura_all_st" ${a && !busy ? '' : 'disabled'}>${a ? (NOPRICE ? '買う' : `買う ${esc(a.price)}`) : '準備中'}</button><button class="ofLater" data-x="1">あとで</button></div>`;
  el.classList.remove('hide');
  const close = () => { el.classList.add('hide'); if (auto) nClosed(); auto = false; };
  el.onclick = async (e) => {
    if (e.target === el) { close(); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { close(); return; }
    if (b.dataset.p) { if (auto) nReset(); auto = false; el.classList.add('hide'); want = rest[0] || null; await buy('all'); if (owned.all) toast('全部パックを開きました。ありがとうございます'); else if (msg) toast(msg); }
  };
}

// ---- 4. シーズンパスの「受け取りそびれ」(パスでない人に、タイトルで 1 日 1 回の小さな札。× を 7 日続けた人には出さない)
const PM_MAX = 7;
const passMissEligible = () => !!(C.mode === 'shop' && !passActive() && pp[PASS.id] && careerGames() >= 1 && LS.get('bp.pmiss.day', '') !== nDay() && (+LS.get('bp.pmiss.xs', 0) || 0) < PM_MAX && Date.now() > (+LS.get('bp.pmiss.snz', 0) || 0));   // 12/1 夜 × で 3 日出さない
function openPassMiss() {
  let el = $('#bpPassMiss'); if (!el) { el = document.createElement('div'); el.id = 'bpPassMiss'; el.className = 'hide'; document.body.appendChild(el); guard(el); }
  const ps = pp[PASS.id], t1 = pp['bp_train_1'];
  el.innerHTML = `<button class="pmX" data-x="1" aria-label="閉じる">×</button><b>シーズンパスなら 今日も 特訓チケット 1 枚${t1 && !NOPRICE ? `(${esc(t1.price)} 相当)` : ''}</b>
    <small>毎日 特訓チケットと券を 1 枚ずつ・毎月の季節のグラブの柄と枠${ps && ps.intro && !NOPRICE ? `。はじめての方は 初月 ${esc(ps.intro.price)}` : ''}</small>
    <button class="pmGo" data-go="1">パスを見る</button>`;
  el.classList.remove('hide');
  el.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.x) { el.classList.add('hide'); LS.set('bp.pmiss.xs', (+LS.get('bp.pmiss.xs', 0) || 0) + 1); LS.set('bp.pmiss.snz', Date.now() + 3 * DAY_MS); nClosed(); return; }
    if (b.dataset.go) { el.classList.add('hide'); LS.set('bp.pmiss.xs', 0); nReset(); openHub('pass'); }
  };
}

// ---- 6. 週末のおすすめ(金・土・日だけ。着せ替え 1 品と球場 1 つ。値段はストアの値段のまま = 値引きはしていない)
//   週ごとに替わる(その週の金曜の日付で決める)。持っている物・ストアに無い物は出さない
const WK_COS = ['gp_flame', 'uni_red', 'gp_sakura', 'uni_sky', 'gp_bolt', 'uni_blackgold', 'gp_star', 'gp_camo', 'uni_pin', 'gp_stripe', 'gp_check'];
function weekendPick(now) {
  const d = new Date(now || Date.now()), wd = d.getDay();
  if (!(wd === 5 || wd === 6 || wd === 0)) return null;
  const fri = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((wd + 2) % 7));   // その週の金曜
  const wk = Math.floor(Date.UTC(fri.getFullYear(), fri.getMonth(), fri.getDate()) / (7 * DAY_MS));
  const cosL = WK_COS.filter((id) => !ownsItem(id) && pp[single(id)]), stL = KEYS.filter((k) => !isOpen(k) && plans[k]);
  return { cos: cosL.length ? cosL[wk % cosL.length] : null, st: stL.length ? stL[wk % stL.length] : null, wk };
}
const weekendAt = () => { const q = new URLSearchParams(location.search).get('wkday'); return q ? Date.parse(q + 'T12:00:00') : Date.now(); };   // ?wkday=2026-12-04 は試験と絵を撮る時だけ
function weekendHtml() {
  const W = weekendPick(weekendAt()); if (!W || (!W.cos && !W.st)) return '';
  let cards = '';
  if (W.st) cards += `<div class="wkCard"><i class="wkTh"><img src="img/stadium_thumbs/${W.st}.jpg" alt="" loading="lazy"></i><div><b>${esc(INFO[W.st].name)}</b><small>${esc(INFO[W.st].desc || '球場')}</small></div><button class="shBuy" data-wkst="${W.st}">${plans[W.st] ? (NOPRICE ? '見る' : esc(plans[W.st].price)) : '見る'}</button></div>`;
  if (W.cos) {
    const c = COS.get(W.cos) || {};
    let sw = ''; try { sw = c.kind === 'gpat' && window.__bpLocker && window.__bpLocker.patSwatch ? window.__bpLocker.patSwatch((COS.eq && COS.eq().gcolor) || 'gc_brown', W.cos, 160, 106) : ''; } catch (e) { sw = ''; }
    cards += `<div class="wkCard"><i class="wkTh${c.kind === 'uni' ? ' fpUni' : ''}"${c.kind === 'uni' ? ` data-uni="${esc(W.cos)}"` : ''}${sw ? ` style="background-image:url('${sw}')"` : ''}></i><div><b>${esc(c.name || W.cos)}</b><small>${esc(c.desc || '')}</small></div>${btn(single(W.cos), NOPRICE ? () => '買う' : null)}</div>`;
  }
  return `<section class="spPack wk" data-sec="weekend"><h2 class="spHead">週末のおすすめ</h2><p class="spNote">金・土・日だけ並ぶ棚です(毎週替わります)。</p>${cards}</section>`;
}

function offerWatch() {
  const arm = () => { if (!LS.get('bp.offer.starter', 0) && !LS.get('bp.offer.armed', 0)) LS.set('bp.offer.armed', Date.now()); };
  addEventListener('bp:careerdone', arm);
  addEventListener('defense-eval', (e) => {
    const d = e.detail || {};
    LS.set('bp.played', 1);   // この戻りまでに守った(タイトルへ戻った時に「遊んだ回」を 1 つ数える)
    if (d.special === 'dive') arm();
    if (d.kind === 'fine' || d.special === 'dive' || d.special === 'jump') LS.set('bp.fine.pend', d.special === 'dive' ? 'ダイビングキャッチ!' : d.special === 'jump' ? 'ジャンピングキャッチ!' : 'ファインプレー!');
  });
  lockTapWatch();
  let titleWas = false, backAt = 0, used = true, playedBack = false;   // used: この戻りで案内を出した(出さないと決めた)
  setInterval(() => {
    const t = $('#title'), on = !!(t && !t.classList.contains('hide'));
    const back = on && !titleWas; titleWas = on;
    if (!on) { const pm = $('#bpPassMiss'); if (pm && !pm.classList.contains('hide')) { pm.classList.add('hide'); const s = nst(); s.open = false; LS.set(NKEY, s); } return; }   // タイトルを離れたら札は消す(× の数えには入れない)
    if (back) { backAt = Date.now(); used = false; playedBack = false; }
    if (back && LS.get('bp.played', 0)) {   // 遊んでタイトルへ戻った
      LS.set('bp.played', 0); playedBack = true;
      const n = (LS.get('bp.sessions', 0) || 0) + 1; LS.set('bp.sessions', n);
      if (n >= 2) arm();
    }
    if (document.querySelector('.bpScreen:not(.hide),#ippomeShop:not(.hide),.carScreen:not(.hide),#bpOffer:not(.hide),#bpFine:not(.hide),#chalRes:not(.hide),#bpShare:not(.hide),#bpPassMiss:not(.hide)')) return;
    if (used || Date.now() - backAt > 8000) return;   // タイトルへ戻った直後だけ・1 回の戻りで 1 つ(タイトルで待っている間に後から出さない)
    if (!winOk()) { used = true; return; }   // 11/29 1 回の起動で窓は 1 つまで
    const show = (fn) => { nShown(); used = true; winUsed = true; fn(); };
    // はじめてパック(キャリアの試合のあとに戻った時・1 回だけ・何か買った人には出さない)
    if (playedBack && firstEligible()) {
      if (!nOk()) return;
      LS.set('bp.first.start', Date.now()); show(() => openFirst(true)); return;
    }
    // お得パック(1 回だけ。全部パックを持つ人には出さない)
    if (!LS.get('bp.offer.starter', 0) && LS.get('bp.offer.armed', 0) && !cos.starter && pp[STARTER.id] && !owned.all) {
      if (!nOk()) return;
      LS.set('bp.offer.starter', Date.now()); show(() => openPack(true)); return;
    }
    // 全部パック(鍵の球場を 3 回押した人に 1 回だけ。遊んでタイトルへ戻った時 = 起動した直後には出さない)
    if (playedBack && allWinEligible() && nOk()) { LS.set('bp.allwin', Date.now()); show(() => openAllWin(true)); return; }
    // ファインプレーの記念(1 日 1 回・× 2 回で二度と出さない)
    const fine = LS.get('bp.fine.pend', '');
    if (fine) {
      LS.set('bp.fine.pend', '');
      if (!(LS.get('bp.fine.day', '') === nDay() || (LS.get('bp.fine.no', 0) || 0) >= 2 || !nOk())) {
        const id = finePick();
        if (id) { LS.set('bp.fine.day', nDay()); show(() => openFine(id, fine)); return; }
      }
    }
    // シーズンパスの受け取りそびれ(1 日 1 回。遊んでタイトルへ戻った時だけ = 起動した直後には出さない)
    if (playedBack && passMissEligible() && nOk()) { LS.set('bp.pmiss.day', nDay()); show(openPassMiss); }
  }, 1500);
}

// ゲームの側へ渡す(js/cosmetics.js・js/locker.js・js/standcatch.js が見る)
if (C.mode === 'shop') {
  window.__bpStore = {
    owns: (id) => ownsItem(id), passActive, priceOf: (id) => (pp[single(id)] && pp[single(id)].price) || null,
    buyItems, openShop: (f) => openHub(f), tix: tixNow,
    // 11/27 成長(site の js/career.js・career_ui.js が見る)
    get grow() { return growSold(); }, boostOn, boostUntil, price: (pid) => (pp[pid] && pp[pid].price) || null, growNow,   // 11/29 boostOn は はじめてパックの日数つきも含む
    get gacha() { return gachaSold(); }, buyGacha,   // 11/28 夜 道具ガチャ(site の js/gear.js が見る)
    get bp() { return bpSold(); }, openBp: openBpBuy, closeBp: closeBpBuy,   // 12/1 BP を買う(site の js/gear.js の「＋」・「BP を買う」が見る)
    get bppass() { return !!(pp[BPPASS.id] || pp[BPPASS_Y.id]); }, bppassActive, bppassInfo, bppassOffer, evpackOffer,
    agePaint, ageNow,   // 12/1 夜 オプションの「データ」の行(site の js/options.js)   // 12/1 夜 evpackOffer: ガチャの画面の期間限定の 1 行   // 12/1 BP 月パス(js/gear.js の 1 行の案内・入っている時の行)
  };
  offerWatch();
  setInterval(dailyTix, 60000);
  setInterval(() => { try { grantBpPass(); } catch (e) { /* なし */ } }, 60000);   // 12/1 BP 月パスの毎日の分(日付が変わった時)
}

// 試験用・選ぶ画面から呼ぶ所
window.__ippomeShop = { owned: () => ({ ...owned }), plans: () => plans, ready: () => ready, openSheet, buy, restore, keys: () => KEYS.slice(),
  pp: () => pp, cos: () => JSON.parse(JSON.stringify(cos)), openHub, closeHub, buyProduct, buyItems, tixNow, openPack, growNow,
  openFirst, openAllWin, openPassMiss, weekendPick, firstLive, boostUntil, winUsed: () => winUsed, openBpBuy, closeBpBuy, bpSold, bpNow, grantBp, grantBpPass, bppassInfo, bppassActive, evpackLive,
  ageNow, setBand, spentNow, ageCap, ageGate, yenOf, evpackDeal, bppIntro, w7List, jstMonth };   // 12/1 夜 試験用
init();
