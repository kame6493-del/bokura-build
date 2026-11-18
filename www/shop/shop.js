// アプリ版だけに入る球場の鍵と買い切り(RevenueCat)。tools/make_www.py が index.html に差し込む。ゲーム本体のコードは変えない。
// 設定は shop/config.js(window.IPPOME_APP): mode = 'koshien_only'(浜風だけの版。ほかの球場は「近日追加」)か 'shop'(買い切り 3 つ)。
// 売る物(値段はストアの priceString から出す。ここには書かない):
//   bokura_dome … 屋根の球場(権利 bokura_dome)
//   bokura_park … 杜ノ丘ボールパーク(権利 bokura_park)
//   bokura_all  … 全部パック(権利 bokura_dome と bokura_park の両方)。どちらも持っていない人にだけ見せる
// 試験では window.__IPPOME_PURCHASES に RevenueCat の Purchases と同じ形の物を入れて動かす(tools/check_app.py)。
const C = window.IPPOME_APP || { mode: 'koshien_only' };
const NAMES = { dome: '屋根の球場', park: '杜ノ丘ボールパーク' };
const NOTE = { dome: '膜の天井の下、人工芝の屋内球場。天井に当たる高いフライも', park: '外野の広い、人工芝の野外の球場' };
const ENT = { dome: 'bokura_dome', park: 'bokura_park' };
const PROD = { dome: 'bokura_dome', park: 'bokura_park', all: 'bokura_all' };
const KEYS = ['dome', 'park'];
const $ = (s, r = document) => r.querySelector(s);

let owned = (() => { try { return JSON.parse(localStorage.getItem('ippome.owned') || '{}') || {}; } catch (e) { return {}; } })();
let plans = { dome: null, park: null, all: null };
let busy = false, ready = false, msg = '';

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
  return { dome: !!act[ENT.dome], park: !!act[ENT.park] };
}
function setOwned(got, replace) {
  for (const k of KEYS) owned[k] = replace ? !!got[k] : (!!owned[k] || !!got[k]);
  try { localStorage.setItem('ippome.owned', JSON.stringify(owned)); } catch (e) { /* なし */ }
  decorate();
}
function findPlans(off) {
  const pkgs = [];
  const add = (o) => { for (const p of (o && o.availablePackages) || []) if (!pkgs.includes(p)) pkgs.push(p); };
  if (off) { add(off.current); for (const o of Object.values(off.all || {})) add(o); }
  const out = {};
  for (const [k, id] of Object.entries(PROD)) {
    const pk = pkgs.find((p) => (p.product && p.product.identifier) === id);
    out[k] = pk && pk.product && pk.product.priceString ? { price: pk.product.priceString, pkg: pk } : null;
  }
  return out;
}

async function init() {
  decorate();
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
  ready = true; render();
}

// 球場のボタンに鍵の印(data-lock。文字は CSS の ::after で出すので、ゲームが名前を書き直しても消えない)
function decorate() {
  document.querySelectorAll('[data-key="stadium"] button').forEach((b) => {
    const k = b.dataset.v;
    if (k === 'koshien') return;
    const open = C.mode === 'shop' && owned[k];
    if (open) { b.removeAttribute('data-lock'); b.classList.remove('ippome-lock'); return; }
    b.classList.add('ippome-lock');
    b.setAttribute('data-lock', C.mode === 'shop' ? '開く' : '近日追加');
  });
}

function toast(text) {
  let t = $('#ippomeToast');
  if (!t) { t = document.createElement('div'); t.id = 'ippomeToast'; document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600);
}

// 買う画面
let want = null;
function openSheet(k) { want = k; msg = ''; render(true); }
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
  const rest = KEYS.filter((k) => !owned[k]);
  const order = want && rest.includes(want) ? [want, ...rest.filter((k) => k !== want)] : rest;
  const row = (k, title, note) => {
    const p = plans[k];
    return `<div class="ipRow${k === want ? ' want' : ''}"><div class="ipTxt"><b>${title}</b><small>${note}</small></div>`
      + `<button class="ipBuy" data-buy="${k}" ${p && !busy ? '' : 'disabled'}>${p ? p.price : (ready ? '準備中' : '読み込み中')}</button></div>`;
  };
  let rows = order.map((k) => row(k, NAMES[k], NOTE[k])).join('');
  if (rest.length === 2) rows += row('all', '全部パック', '屋根の球場と杜ノ丘ボールパークの両方');
  s.innerHTML = `<div class="ipSheet"><h2>球場を開く</h2>`
    + (rest.length ? `<p class="ipLead">一度買えばずっと遊べます(買い切り)。浜風の球場はそのまま遊べます。</p>${rows}` : '<p class="ipLead">すべての球場が開いています。</p>')
    + `<p class="ipMsg">${msg}</p>`
    + `<div class="ipFoot"><button class="ipRestore" ${busy ? 'disabled' : ''}>購入を復元</button><button class="ipClose">閉じる</button></div></div>`;
  s.classList.remove('hide');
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
    const opened = k === 'all' ? KEYS.every((x) => got[x]) : got[k];
    msg = opened ? '開きました。ありがとうございます' : '購入を確かめられませんでした。「購入を復元」をお試しください';
  } catch (e) {
    msg = e && (e.userCancelled || e.code === '1' || /cancel/i.test(String(e.message || ''))) ? '購入をやめました' : '購入できませんでした。時間をおいてもう一度お試しください';
  }
  busy = false; render();
  if (got && (k === 'all' ? got.dome : got[k])) setTimeout(() => go(k === 'all' ? (want || 'dome') : k), 900);
}
async function restore() {
  const pl = plugin();
  if (!pl || busy) { msg = 'アプリ版で購入を復元できます'; render(); return; }
  busy = true; msg = ''; render();
  try {
    const got = activeOf(await pl.restorePurchases());
    setOwned(got, true);
    msg = KEYS.some((k) => got[k]) ? '購入を復元しました' : 'このアカウントでは購入が見つかりませんでした';
  } catch (e) { msg = '購入を復元できませんでした'; }
  busy = false; render();
}
// 開いた球場へ(ゲームの setStadium と同じく、選択を残して読み直す)
function go(k) {
  try { const s = JSON.parse(localStorage.getItem('r4walk.sel') || '{}'); s.stadium = k; localStorage.setItem('r4walk.sel', JSON.stringify(s)); } catch (e) { /* なし */ }
  const u = new URL(location.href); u.searchParams.set('stadium', k); location.href = u.toString();
}

// 鍵のかかった球場のボタンは、ゲームの処理より先に受け止める(捕まえる段階で止める)
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-key="stadium"] button');
  if (!b || !b.hasAttribute('data-lock')) return;
  e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
  if (C.mode === 'shop') openSheet(b.dataset.v);
  else toast(`${NAMES[b.dataset.v] || 'この球場'}は近日追加します`);
}, true);

// 試験用
window.__ippomeShop = { owned: () => ({ ...owned }), plans: () => plans, ready: () => ready, openSheet, buy, restore };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
