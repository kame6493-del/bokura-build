// アプリ版だけに入る(tools/make_www.py が index.html の main.js より前に差し込む)。ゲーム本体(site)のコードは変えない。
// 起動の前に、まだ開いていない球場が選ばれていたら(前の選択・URL)、浜風の球場に戻す。
// 開いているかは localStorage の ippome.owned({dome,park})。ストアの答えは shop.js が後から書き直す。
(function () {
  var C = window.IPPOME_APP || { mode: 'koshien_only' };
  var owned = {};
  try { owned = JSON.parse(localStorage.getItem('ippome.owned') || '{}') || {}; } catch (e) { owned = {}; }
  var ok = function (k) { return k === 'koshien' || (C.mode === 'shop' && !!owned[k]); };
  window.__ippomeOpen = ok;
  try {
    var u = new URL(location.href), q = u.searchParams.get('stadium');
    if (q && !ok(q)) { u.searchParams.delete('stadium'); history.replaceState(null, '', u.toString()); }
    var s = JSON.parse(localStorage.getItem('r4walk.sel') || '{}');
    if (s && s.stadium && !ok(s.stadium)) { s.stadium = 'koshien'; localStorage.setItem('r4walk.sel', JSON.stringify(s)); }
  } catch (e) { /* なし */ }
})();
