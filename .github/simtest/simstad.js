// 試験の回だけ(ios-simstad.yml / android-emutest.yml が www/index.html の shop/config.js より前に差し込む。配る版には入らない)。
// 全部パックを買った状態(偽の Purchases・ippome.owned)にして、LIST の球場を順に、球場を選ぶ画面と同じ ui.decideStadium で選び、
// 守備の試合に入って自動の選手で PLAY 秒進める。5 秒ごとに [SIMSTAD] の 1 行(記憶の見積もり・three の数・fps・段)を console に出す。
// 試合の途中でページが頭から読み直された(WebContent が落ちて殻が読み直した = タイトルに戻される)ら RELOAD_DURING_PLAY を出す。
(function () {
  var LIST = String(window.__SIMSTAD_LIST || 'koshien,dome,park,koshien').split(',').filter(Boolean);
  var PLAY = +(window.__SIMSTAD_PLAY || 150) * 1000;
  var K = 'simstad.state';
  // ---- 仮の購入(全部パック)
  var ENTS = { bokura_all: ['bokura_all'] };
  try {
    if (!localStorage.getItem('simstad.seeded')) {
      localStorage.setItem('simstad.seeded', '1');
      localStorage.setItem('ippome.owned', JSON.stringify({ all: true }));
      localStorage.setItem('r4walk.defTut', 'true'); localStorage.setItem('r4walk.catchHelp', '9'); localStorage.setItem('r4walk.carTut', '1');
      localStorage.setItem('r4walk.reviewAsk.v1', JSON.stringify({ n: -999, last: Date.now(), y: [Date.now(), Date.now(), Date.now()] }));
    }
  } catch (e) {}
  var ci = function () { return { customerInfo: { entitlements: { active: { bokura_all: { identifier: 'bokura_all' } } }, allPurchasedProductIdentifiers: ['bokura_all'], nonSubscriptionTransactions: [{ productIdentifier: 'bokura_all', transactionIdentifier: 'T1', purchaseDate: '2026-11-27T00:00:00Z' }] } }; };
  window.__IPPOME_PURCHASES = {
    configure: function () { return Promise.resolve({}); },
    getOfferings: function () { return Promise.resolve({ current: { availablePackages: [] }, all: {} }); },
    getCustomerInfo: function () { return Promise.resolve(ci()); },
    purchasePackage: function () { return Promise.resolve(ci()); },
    restorePurchases: function () { return Promise.resolve(ci()); },
  };
  void ENTS;
  // ---- 進め方
  var st; try { st = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { st = null; }
  if (!st) st = { i: 0, phase: 'go', crashes: [], boots: 0, done: [] };
  st.boots++;
  var save = function () { try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {} };
  var t0 = Date.now(), errs = [];
  function log(m) { try { console.log('[SIMSTAD] ' + m); } catch (e) {} }
  window.addEventListener('error', function (e) { errs.push(String(e.message || e).slice(0, 100)); log('error ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { log('rejection ' + String(e.reason).slice(0, 160)); });
  if (st.phase === 'playing') {
    st.crashes.push({ stadium: st.cur, afterS: Math.round((Date.now() - st.start) / 1000), boot: st.boots });
    log('RELOAD_DURING_PLAY stadium=' + st.cur + ' after=' + Math.round((Date.now() - st.start) / 1000) + 's boot=' + st.boots);
    st.phase = 'go'; st.i++;
  }
  save();
  var navType = ''; try { navType = (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) {}
  log('boot ' + st.boots + ' i=' + st.i + '/' + LIST.length + ' phase=' + st.phase + ' nav=' + navType + ' url=' + location.search + ' ua=' + navigator.userAgent.slice(0, 120));
  window.addEventListener('pageshow', function (e) { if (e.persisted) log('PAGESHOW persisted (bfcache) ' + location.search); });
  function vis(id) { var el = document.getElementById(id); if (!el || el.classList.contains('hide')) return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; }
  function sample(tag) {
    var a = window.__app, r = a && a.renderer, s = {}; try { s = window.__mem ? window.__mem.sum() : {}; } catch (e) {}
    var m = r ? r.info.memory : {}, inf = {}; try { inf = a.info(); } catch (e) {}
    var w = r ? r.domElement.width : 0, h = r ? r.domElement.height : 0;
    var est = (s.texMB || 0) + (s.bufMB || 0) + (s.rbMB || 0) + (s.canvasMB || 0) + (s.bitmapMB || 0) + (s.audioMB || 0) + Math.round(w * h * 12 / 1048576);
    var d = a && a.defense;
    return tag + ' ' + JSON.stringify({ st: a && (a.ui && a.ui.app && a.ui.app.stadium), t: Math.round((Date.now() - t0) / 1000), play: st.start ? Math.round((Date.now() - st.start) / 1000) : 0, gpuEstMB: Math.round(est),
      tex: s.texMB, texN: s.texN, buf: s.bufMB, cv: s.canvasMB, bmp: s.bitmapMB, aud: s.audioMB, geo: m.geometries, txs: m.textures, calls: inf.calls, tris: inf.triangles,
      fb: w + 'x' + h, pr: r ? r.getPixelRatio() : 0, lv: a && a.gfx && a.gfx.lv, ceil: a && a.gfx && a.gfx.ceil, ios: !!(window.__memGuard && window.__memGuard.ios), fps: a && a.fps,
      def: !!(d && d.active), pa: (d && d.g && d.g.pa) || 0, title: vis('title'), lost: s.lost, errs: errs.length });
  }
  var waitSince = 0, botOn = false, loopT = 0;
  function loadBot(cb) {
    if (window.__bot) return cb();
    var sc = document.createElement('script'); sc.src = './simbot.js'; sc.onload = cb; sc.onerror = function () { log('bot load failed'); cb(); }; document.head.appendChild(sc);
  }
  function startBot() {
    if (botOn) return; botOn = true;
    loadBot(function () {
      if (!window.__bot) return;
      window.__app.noKeys = true;
      var f = function () { try { if (window.__bot && window.__app.defense.active) window.__bot.step(1 / 60); } catch (e) {} requestAnimationFrame(f); };
      requestAnimationFrame(f);
      setInterval(function () { try { var d = window.__app.defense; if (d.active) window.__bot.run(2.5); else document.querySelectorAll('#resClose').forEach(function (b) { b.click(); }); } catch (e) {} }, 3000);
    });
  }
  function next() {
    st.phase = 'go'; st.i++; save();
    if (st.i >= LIST.length) { log('DONE crashes=' + JSON.stringify(st.crashes) + ' boots=' + st.boots); st.phase = 'done'; save(); return; }
    var a = window.__app; var tgt = LIST[st.i];
    if ((a.ui && a.ui.app && a.ui.app.stadium) === tgt) { try { a.defense.stop(true); } catch (e) {} try { a.toTitle(); } catch (e) {} setTimeout(function () { var u = a.ui; u.sel.mode = 'game'; u.go(); }, 1500); waitSince = Date.now(); return; }
    choose(tgt);
  }
  function choose(tgt) {
    var a = window.__app, u = a.ui;
    st.phase = 'switch'; st.cur = tgt; save();
    log('choose ' + tgt + ' open=' + (window.__ippomeOpen ? window.__ippomeOpen(tgt) : '?'));
    try { if (u.hideAll) u.hideAll(); } catch (e) {}
    u.sel.mode = 'game'; u.decideStadium(tgt, 'day');
  }
  function tick() {
    var a = window.__app;
    if (!a || !a.ready || !document.body.classList.contains('ready')) return;
    if (st.phase === 'done') return;
    if (st.i >= LIST.length) { st.phase = 'done'; save(); log('DONE crashes=' + JSON.stringify(st.crashes) + ' boots=' + st.boots); return; }
    var tgt = LIST[st.i];
    if (st.phase === 'go' || st.phase === 'switch') {
      if ((a.ui && a.ui.app && a.ui.app.stadium) !== tgt) { if (Date.now() - (window.__simChooseAt || 0) > 30000) { window.__simChooseAt = Date.now(); choose(tgt); } return; }
      if (a.defense && a.defense.active) {
        st.phase = 'playing'; st.cur = tgt; st.start = Date.now(); save();
        log('PLAYING ' + tgt + ' readyAfter=' + Math.round((Date.now() - t0) / 1000) + 's');
        startBot(); return;
      }
      if (!waitSince) waitSince = Date.now();
      if (Date.now() - waitSince > 15000) { waitSince = Date.now(); log('game did not start, press go'); try { a.ui.sel.mode = 'game'; a.ui.go(); } catch (e) { log('go failed ' + e); } }
      return;
    }
    if (st.phase === 'playing') {
      if (Date.now() - loopT > 5000) { loopT = Date.now(); log(sample('S')); }
      if (Date.now() - st.start > PLAY) { log(sample('END')); st.done.push(tgt); next(); }
    }
  }
  setInterval(tick, 500);
})();
