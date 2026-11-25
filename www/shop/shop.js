// アプリ版だけに入る球場の鍵と買い切り(RevenueCat)。tools/make_www.py が index.html に差し込む。ゲーム本体のコードは変えない。
// 設定は shop/config.js(window.IPPOME_APP): mode = 'koshien_only'(浜風だけの版。ほかの球場は「近日追加」)か 'shop'(買い切り)。
// 売る物は site の js/stadiums.js の一覧から作る(paid の球場 1 つずつ + 全部パック)。値段はストアの priceString から出す(ここには書かない)。
//   <球場の product>(例 bokura_dome) … その球場だけ。RevenueCat の権利も同じ名前(例 bokura_dome)
//   bokura_all                         … 全部パック。権利 bokura_all。持っていれば、後から足した球場も含めてすべて開く
// 球場を選ぶ画面(site の stadium_picker.js)は、決定の時に window.__ippomeOpen(id)(gate.js)を見て、開いていなければ
// window.__ippomeShop.openSheet(id) を呼ぶ。ここではその買う画面と、買った後にその球場で始める所を受け持つ。
// 試験では window.__IPPOME_PURCHASES に RevenueCat の Purchases と同じ形の物を入れて動かす(tools/check_app.py)。
import { STADIUMS } from '../js/stadiums.js';

const C = window.IPPOME_APP || { mode: 'koshien_only' };
// 11/25 持ち主「甲子園だけでいい それ以外課金開放」: 無料は浜風(koshien)だけ。屋根の球場を含む 11 球場が 1 つ ¥500、全部パック ¥2,000
const PAID = STADIUMS.filter((s) => s.paid && s.product);
const KEYS = PAID.map((s) => s.id);
const INFO = Object.fromEntries(PAID.map((s) => [s.id, s]));
const ALL = { product: 'bokura_all', ent: 'bokura_all' };
const $ = (s, r = document) => r.querySelector(s);

let owned = window.__ippomeOwned || (() => { try { return JSON.parse(localStorage.getItem('ippome.owned') || '{}') || {}; } catch (e) { return {}; } })();
window.__ippomeOwned = owned;
let plans = {};
let busy = false, ready = false, msg = '';
const isOpen = (k) => !!(owned.all || owned[k]);

function plugin() {
  if (window.__IPPOME_PURCHASES) return window.__IPPOME_PURCHASES;
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases;
  return C.mode === 'shop' && P && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? P : null;
}
const platform = () => { try { return window.Capacitor.getPlatform(); } catch (e) { return 'android'; } };
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

function activeOf(r) {
  const ci = r && (r.customerInfo || r);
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
function findPlans(off) {
  const pkgs = [];
  const add = (o) => { for (const p of (o && o.availablePackages) || []) if (!pkgs.includes(p)) pkgs.push(p); };
  if (off) { add(off.current); for (const o of Object.values(off.all || {})) add(o); }
  const out = {};
  const want = [...KEYS.map((k) => [k, INFO[k].product]), ['all', ALL.product]];
  for (const [k, id] of want) {
    const pk = pkgs.find((p) => (p.product && p.product.identifier) === id);
    out[k] = pk && pk.product && pk.product.priceString ? { price: pk.product.priceString, value: +pk.product.price || null, pkg: pk } : null;
  }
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
      setOwned(activeOf(await pl.getCustomerInfo()), true);   // ストアの答えをそのまま(払い戻しも反映)
    })(), 10000);
  } catch (e) { /* 前の記録のまま */ }
  ready = true; render(); try { decorate(); } catch (e) { /* なし */ }
}

function toast(text) {
  let t = $('#ippomeToast');
  if (!t) { t = document.createElement('div'); t.id = 'ippomeToast'; document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600);
}

// 全部パックを見せるか: 全部パックを持っておらず、まだ開いていない球場が 2 つ以上あり、
// 値段が分かる時は「残りを 1 つずつ買うより安い」時だけ(損になる人には見せない)
function showAll(rest) {
  if (owned.all || rest.length < 2) return false;
  const a = plans.all; if (!a) return true;
  const sum = rest.reduce((t, k) => t + ((plans[k] && plans[k].value) || 0), 0);
  return !a.value || !sum || a.value < sum;
}

// 買う画面
let want = null;
function openSheet(k) {
  if (C.mode !== 'shop') { toast(`${(INFO[k] && INFO[k].name) || 'この球場'}は近日追加します`); return; }
  want = k; msg = ''; render(true);
}
function closeSheet() { const s = $('#ippomeShop'); if (s) s.classList.add('hide'); want = null; }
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
  const row = (k, title, note, cls) => {
    const p = plans[k];
    return `<div class="ipRow${cls ? ' ' + cls : ''}">${cls === 'want' ? '' : thumb(k)}<div class="ipTxt"><b>${title}</b><small>${note}</small></div>`
      + `<button class="ipBuy" data-buy="${k}" ${p && !busy ? '' : 'disabled'}>${p ? p.price : (ready ? '準備中' : '読み込み中')}</button></div>`;
  };
  let rows = '';
  if (want && rest.includes(want)) rows += `<img class="ipHero" src="img/stadium_thumbs/${want}.jpg" alt="${INFO[want].name}">` + row(want, INFO[want].name, INFO[want].desc, 'want');
  if (showAll(rest)) rows += row('all', '全部パック', `${KEYS.length} の球場すべて。これから増える球場も入ります`, 'all');
  if (others.length) rows += `<p class="ipSub">ほかの球場</p>` + others.map((k) => row(k, INFO[k].name, INFO[k].desc)).join('');
  const keep = show ? 0 : (($('.ipSheet', s) || {}).scrollTop || 0);   // 11/25 復元・購入の後も読んでいた所のまま(下の知らせが見えるように)
  s.innerHTML = `<div class="ipSheet"><h2>球場を開く</h2>`
    + (rest.length ? `<p class="ipLead">一度買えばずっと遊べます(買い切り)。浜風の球場はそのまま遊べます。</p>${rows}` : '<p class="ipLead">すべての球場が開いています。</p>')
    + `<p class="ipMsg">${msg}</p>`
    + `<div class="ipFoot"><button class="ipRestore" ${busy ? 'disabled' : ''}>購入を復元</button><button class="ipClose">閉じる</button></div></div>`;
  s.classList.remove('hide');
  if (keep) { const sh = $('.ipSheet', s); if (sh) sh.scrollTop = keep; }
  s.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); buy(b.dataset.buy); }));
  $('.ipRestore', s).addEventListener('click', (e) => { e.stopPropagation(); restore(); });
  $('.ipClose', s).addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); });
}

async function buy(k) {
  const pl = plugin(), p = plans[k];
  if (!pl || !p || busy) return;
  busy = true; msg = ''; render();
  let got = null;
  try {
    got = activeOf(await pl.purchasePackage({ aPackage: p.pkg }));
    setOwned(got, false);
    const opened = k === 'all' ? got.all : (got[k] || got.all);
    msg = opened ? '開きました。ありがとうございます' : '購入を確かめられませんでした。「購入を復元」をお試しください';
  } catch (e) {
    msg = e && (e.userCancelled || e.code === '1' || /cancel/i.test(String(e.message || ''))) ? '購入をやめました' : '購入できませんでした。時間をおいてもう一度お試しください';
  }
  busy = false; render();
  const to = k === 'all' ? (want || KEYS[0]) : k;
  if (got && isOpen(to)) setTimeout(() => go(to), 900);
}
async function restore() {
  const pl = plugin();
  if (!pl || busy) { msg = 'アプリ版で購入を復元できます'; render(); return; }
  busy = true; msg = ''; render();
  try {
    const got = activeOf(await pl.restorePurchases());
    setOwned(got, true);
    msg = got.all || KEYS.some((k) => got[k]) ? '購入を復元しました' : 'このアカウントでは購入が見つかりませんでした';
  } catch (e) { msg = '購入を復元できませんでした'; }
  busy = false; render();
}
// 開いた球場で始める(ゲームの決定と同じく、選択を残して読み直し、読み終わったらそのまま始める: main.js が r4walk.go を見る)
function go(k) {
  try { const s = JSON.parse(localStorage.getItem('r4walk.sel') || '{}'); s.stadium = k; localStorage.setItem('r4walk.sel', JSON.stringify(s)); } catch (e) { /* なし */ }
  try { sessionStorage.setItem('r4walk.go', '1'); } catch (e) { /* なし */ }
  const u = new URL(location.href); u.searchParams.set('stadium', k); location.href = u.toString();
}

// 11/25 選ぶ画面(site の stadium_picker.js)の、まだ開いていない球場のカードに値段の札を足す(鍵の印の横)。値段が分からない時は足さない
function decorate() {
  const scr = $('#stadiumScreen'); if (!scr) return;
  const tag = (k) => (C.mode === 'shop' && !isOpen(k) && plans[k] ? `<i class="ipPrice">${plans[k].price}</i>` : '');
  scr.querySelectorAll('.stCard').forEach((b) => {
    const t = $('.stTags', b); if (!t) return;
    const old = $('.ipPrice', t); if (old) old.remove();
    const h = tag(b.dataset.id); if (h) t.insertAdjacentHTML('beforeend', h);
  });
  const big = $('.stBigTags', scr), pk = window.__app && window.__app.ui && window.__app.ui.picker;
  if (big && pk && pk.sel) { const old = $('.ipPrice', big); if (old) old.remove(); const h = tag(pk.sel); if (h) big.insertAdjacentHTML('beforeend', h); }
}
(function hookPicker(n) {
  const pk = window.__app && window.__app.ui && window.__app.ui.picker;
  if (pk && pk.pick && !pk.__ipHooked) {
    const orig = pk.pick.bind(pk); pk.pick = (id) => { const r = orig(id); try { decorate(); } catch (e) { /* なし */ } return r; }; pk.__ipHooked = true; decorate(); return;
  }
  if (n < 120) setTimeout(() => hookPicker(n + 1), 500);
})(0);

// 試験用・選ぶ画面から呼ぶ所
window.__ippomeShop = { owned: () => ({ ...owned }), plans: () => plans, ready: () => ready, openSheet, buy, restore, keys: () => KEYS.slice() };
init();
