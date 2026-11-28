// 試験の回だけ(ios-simgame.yml が www/index.html の shop/config.js より前に差し込む。配る版には入らない)。
// 11/28 X の声「iPhone で守備に行こうとするとすぐにメニュー画面に戻される」の再現: タイトル → 守備の試合(人と同じくボタンを押す)/ キャリア / ノック / 今日の守備チャレンジ
// に何回も入って、自動の選手で PLAY 秒守り、タイトルへ戻る、をくり返す。
// 守っている間に勝手にタイトルが出た(TITLE_BACK)・ページが頭から読み直された(RELOAD_DURING_PLAY = WebContent が落ちて殻が読み直した)・入れなかった(ENTER_FAIL)を数える。
// 5 秒ごとに [SIMGAME] の 1 行(記憶の見積もり・段・画面)を console に出す。
(function () {
  var CFG = window.__SIMGAME || {};
  var RUN = String(CFG.run || 'r');
  var MODES = String(CFG.modes || 'game,game,career,game,knock,game,challenge,game,game,game').split(',').filter(Boolean);
  var STADS = String(CFG.stadiums || '').split(',').filter(Boolean);
  var PLAY = +(CFG.play || 40) * 1000;
  var K = 'simgame.state';
  if (STADS.length) {
    try { if (!localStorage.getItem('ippome.owned') || localStorage.getItem('simgame.seedall') !== RUN) { localStorage.setItem('ippome.owned', JSON.stringify({ all: true })); localStorage.setItem('simgame.seedall', RUN); } } catch (e) {}
    var ci = function () { return { customerInfo: { entitlements: { active: { bokura_all: { identifier: 'bokura_all' } } }, allPurchasedProductIdentifiers: ['bokura_all'], nonSubscriptionTransactions: [{ productIdentifier: 'bokura_all', transactionIdentifier: 'T1', purchaseDate: '2026-11-27T00:00:00Z' }] } }; };
    window.__IPPOME_PURCHASES = { configure: function () { return Promise.resolve({}); }, getOfferings: function () { return Promise.resolve({ current: { availablePackages: [] }, all: {} }); }, getCustomerInfo: function () { return Promise.resolve(ci()); }, purchasePackage: function () { return Promise.resolve(ci()); }, restorePurchases: function () { return Promise.resolve(ci()); } };
  }
  var st; try { st = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { st = null; }
  if (!st || st.run !== RUN) st = { run: RUN, i: 0, phase: 'title', boots: 0, ok: 0, titleBack: [], reloads: [], enterFail: [], errs: 0, expectReload: false, log: [] };
  st.boots++;
  var save = function () { try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {} };
  var t0 = Date.now(), errs = [];
  function log(m) { try { console.log('[SIMGAME] ' + m); } catch (e) {} }
  window.addEventListener('error', function (e) { st.errs++; save(); errs.push(String(e.message || e).slice(0, 120)); log('JSERROR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno); });
  window.addEventListener('unhandledrejection', function (e) { log('REJECTION ' + String(e.reason && (e.reason.stack || e.reason.message) || e.reason).slice(0, 240)); });
  var navType = ''; try { navType = (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) {}
  if (st.phase === 'playing' || st.phase === 'entering') {
    if (st.expectReload) { log('expected reload (stadium switch) boot=' + st.boots); }
    else {
      var rec = { round: st.i, mode: MODES[st.i], phase: st.phase, afterS: Math.round((Date.now() - (st.start || st.enterAt || Date.now())) / 1000), boot: st.boots };
      st.reloads.push(rec);
      log('RELOAD_DURING_PLAY ' + JSON.stringify(rec) + ' nav=' + navType);
      st.phase = 'title'; st.i++;
    }
  }
  st.expectReload = false;
  save();
  log('boot ' + st.boots + ' run=' + RUN + ' i=' + st.i + '/' + MODES.length + ' phase=' + st.phase + ' nav=' + navType + ' url=' + location.search + ' ua=' + navigator.userAgent.slice(0, 140));
  window.addEventListener('pageshow', function (e) { if (e.persisted) log('PAGESHOW persisted (bfcache)'); });
  document.addEventListener('visibilitychange', function () { log('visibility ' + document.visibilityState); });
  function vis(id) { var el = document.getElementById(id); if (!el || el.classList.contains('hide')) return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; }
  function screens() { return ['title', 'posScreen', 'setScreen', 'stadiumScreen', 'loadScreen', 'panel', 'result', 'carHub', 'carRes', 'chalRes', 'memLost'].filter(vis).join(','); }
  function sample(tag) {
    var a = window.__app, r = a && a.renderer, s = {}; try { s = window.__mem ? window.__mem.sum() : {}; } catch (e) {}
    var m = r ? r.info.memory : {}, inf = {}; try { inf = a.info(); } catch (e) {}
    var w = r ? r.domElement.width : 0, h = r ? r.domElement.height : 0;
    var est = (s.texMB || 0) + (s.bufMB || 0) + (s.rbMB || 0) + (s.canvasMB || 0) + (s.bitmapMB || 0) + (s.audioMB || 0) + Math.round(w * h * 12 / 1048576);
    var d = a && a.defense, mg = window.__memGuard;
    return tag + ' ' + JSON.stringify({ i: st.i, mode: MODES[st.i], st: a && a.ui && a.ui.app && a.ui.app.stadium, t: Math.round((Date.now() - t0) / 1000), play: st.start ? Math.round((Date.now() - st.start) / 1000) : 0, gpuEstMB: Math.round(est),
      tex: s.texMB, buf: s.bufMB, cv: s.canvasMB, bmp: s.bitmapMB, aud: s.audioMB, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geo: m.geometries, txs: m.textures, calls: inf.calls, tris: inf.triangles,
      fb: w + 'x' + h, pr: r ? r.getPixelRatio() : 0, lv: a && a.gfx && a.gfx.lv, ceil: a && a.gfx && a.gfx.ceil, mg: mg && mg.info ? mg.info() : null, ios: !!(mg && mg.ios), fps: a && a.fps,
      def: !!(d && d.active), kind: d && d.kind, tut: !!(d && d.tut), scr: screens(), lost: s.lost, errs: errs.length });
  }
  var botOn = false, lastS = 0, wasTitle = false, readyAt = 0;
  function loadBot(cb) { if (window.__bot) return cb(); var sc = document.createElement('script'); sc.src = './simbot.js'; sc.onload = cb; sc.onerror = function () { log('bot load failed'); cb(); }; document.head.appendChild(sc); }
  function startBot() {
    if (botOn) return; botOn = true;
    loadBot(function () {
      if (!window.__bot) return;
      window.__bot.acts = true;
      var f = function () { try { var A = window.__app; if (window.__bot && st.phase === 'playing' && A.defense.active) window.__bot.step(1 / 60); } catch (e) {} requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
  }
  function skipTut() { document.querySelectorAll('button').forEach(function (b) { if (b.textContent === 'とばす' && b.getClientRects().length) { log('skip tutorial'); b.click(); } }); }
  function click(sel) { var b = document.querySelector(sel); if (b && b.getClientRects().length) { b.click(); return true; } return false; }
  function enter(mode) {
    var a = window.__app, u = a.ui;
    st.phase = 'entering'; st.enterAt = Date.now(); st.start = 0; save();
    var tgt = STADS.length ? STADS[st.i % STADS.length] : '';
    if (tgt && a.ui.app.stadium !== tgt && (mode === 'game' || mode === 'knock')) {
      log('switch stadium ' + a.ui.app.stadium + ' -> ' + tgt + ' (reload)');
      st.expectReload = true; save();
      u.sel.mode = mode; u.decideStadium(tgt, 'day'); return;
    }
    log('ENTER ' + mode + ' round=' + st.i + ' ' + sample('pre'));
    if (mode === 'game' || mode === 'knock') {
      // 人と同じ: タイトルのボタン → 守備位置 → 設定 → 始める
      if (!click('#title .mode[data-mode="' + mode + '"]')) { log('title button not clickable'); u.sel.mode = mode; u.show('posScreen'); }
      setTimeout(function () { if (!click('#posNext')) log('posNext not clickable'); setTimeout(function () { if (!click('#setGo')) { log('setGo not clickable, ui.go()'); u.go(); } }, 700); }, 900);
    } else if (mode === 'career') {
      var C = window.__career; if (!C) { log('no __career'); return; }
      try { if (C.data && !C.data.name) C.setName('テスト'); } catch (e) {}
      var ok = C.start(); log('career.start=' + ok);
    } else if (mode === 'challenge') {
      var ch = window.__chal; if (!ch || !ch.start) { log('no __chal (this build has no challenge) -> game'); MODES[st.i] = 'game'; st.phase = 'title'; save(); return; }
      try { ch.start(); } catch (e) { log('chal.start failed ' + e); }
    }
  }
  function leave() {
    var a = window.__app;
    log('LEAVE ' + MODES[st.i] + ' round=' + st.i + ' ' + sample('end'));
    st.ok++; st.phase = 'leaving'; save();
    try { a.defense.stop(true); } catch (e) {}
    try { a.toTitle(); } catch (e) {}
    try { a.ui.show('title', true); } catch (e) {}
    ['carHub', 'carRes', 'chalRes', 'result'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.add('hide'); });
    setTimeout(function () { st.i++; st.phase = 'title'; readyAt = 0; save(); }, 2500);
  }
  function done() { st.phase = 'done'; save(); log('DONE ' + JSON.stringify({ rounds: MODES.length, ok: st.ok, boots: st.boots, titleBack: st.titleBack, reloads: st.reloads, enterFail: st.enterFail, jsErrors: st.errs })); }
  function tick() {
    var a = window.__app, now = Date.now();
    if (!a || !a.ready || !document.body.classList.contains('ready')) return;
    if (st.phase === 'done') return;
    if (st.i >= MODES.length) { if (st.phase !== 'done') done(); return; }
    var mode = MODES[st.i], d = a.defense;
    if (now - lastS > 5000) { lastS = now; log(sample('S')); }
    if (st.phase === 'title') {
      if (!vis('title') && !vis('loadScreen')) { try { a.ui.show('title', true); } catch (e) {} }
      if (vis('title') && !vis('loadScreen')) { if (!readyAt) readyAt = now; if (now - readyAt > 3000) enter(mode); }
      return;
    }
    if (st.phase === 'entering') {
      skipTut();
      if (d && d.active && !d.tut && !vis('title') && !vis('loadScreen')) { st.phase = 'playing'; st.start = now; save(); wasTitle = false; log('PLAYING ' + mode + ' kind=' + d.kind + ' after=' + ((now - st.enterAt) / 1000).toFixed(1) + 's ' + sample('in')); startBot(); return; }
      if (now - st.enterAt > 45000) { var r = { round: st.i, mode: mode, scr: screens(), def: !!(d && d.active), tut: !!(d && d.tut) }; st.enterFail.push(r); log('ENTER_FAIL ' + JSON.stringify(r)); st.i++; st.phase = 'title'; readyAt = 0; save(); }
      return;
    }
    if (st.phase === 'playing') {
      skipTut();
      var t = vis('title');
      if (t && !wasTitle) { var rec = { round: st.i, mode: mode, afterS: Math.round((now - st.start) / 1000), scr: screens(), def: !!(d && d.active) }; st.titleBack.push(rec); save(); log('TITLE_BACK ' + JSON.stringify(rec)); }
      wasTitle = t;
      if (now - st.start > PLAY || !d.active) leave();
    }
  }
  setInterval(tick, 500);
})();
