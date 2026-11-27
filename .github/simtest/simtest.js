// シミュレーターの試験だけで使う(ios-simtest.yml が www/index.html に差し込む。配る版には入らない)。
// タイトル → 守備の試合 → 次へ → プレイボール を自動で押し、状態を画面の右下の小さな札に出す。
(function () {
  var boots = 0;
  try { boots = (+localStorage.getItem('simtest.boots') || 0) + 1; localStorage.setItem('simtest.boots', String(boots)); } catch (e) {}
  var readyLogged = false, readyAt = 0, clickAt = 0, t0 = Date.now(), phase = 'wait-title', goAt = 0, titleBack = 0, titleWasHidden = false, errs = [];
  function log(m) { try { console.log('[SIMTEST] ' + m); } catch (e) {} }
  window.addEventListener('error', function (e) { errs.push(String(e.message || e).slice(0, 80)); log('error ' + e.message); });
  window.addEventListener('unhandledrejection', function (e) { errs.push('rej ' + String(e.reason).slice(0, 70)); log('rejection ' + e.reason); });
  function vis(id) { var el = document.getElementById(id); if (!el || el.classList.contains('hide')) return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; }
  function box() {
    var b = document.getElementById('simtestBox');
    if (!b && document.body) {
      b = document.createElement('div'); b.id = 'simtestBox';
      b.style.cssText = 'position:fixed;right:2px;bottom:2px;z-index:99999;font:10px/1.25 monospace;color:#ff0;background:rgba(0,0,0,.65);padding:2px 4px;pointer-events:none;max-width:60vw;white-space:pre-wrap';
      document.body.appendChild(b);
    }
    return b;
  }
  function tick() {
    var now = Date.now(), el = ((now - t0) / 1000).toFixed(0);
    var screens = ['title', 'posScreen', 'setScreen', 'stadiumScreen', 'loadScreen', 'panel', 'result'].filter(vis).join(',');
    if (boots === 1) {
      var modeBtn = document.querySelector('#title .mode[data-mode="game"]');
      if (phase === 'wait-title' && vis('title') && modeBtn && !modeBtn.disabled && modeBtn.getClientRects().length > 0 && !modeBtn.classList.contains('hide') && document.body.classList.contains('ready') && window.__app && window.__app.ready && (readyAt = readyAt || now) && now - readyAt > 2000) { modeBtn.click(); phase = 'pos'; clickAt = now; log('click game'); }
      else if (phase === 'pos' && !vis('posScreen') && now - clickAt > 3000) { phase = 'wait-title'; log('posScreen did not open, retry'); }
      else if (phase === 'pos' && vis('posScreen')) { document.getElementById('posNext').click(); phase = 'set'; log('click posNext'); }
      else if (phase === 'set' && vis('setScreen')) { document.getElementById('setGo').click(); phase = 'playing'; goAt = now; log('click setGo'); }
    }
    if (phase === 'playing') {
      if (!vis('title')) titleWasHidden = true;
      else if (titleWasHidden) { titleBack++; titleWasHidden = false; log('TITLE CAME BACK ' + titleBack); }
    }
    if (!readyLogged && document.body && document.body.classList.contains('ready')) { readyLogged = true; log('app ready at t=' + el); }
    var b = box();
    if (b) b.textContent = 'SIMTEST boot#' + boots + ' t=' + el + 's ' + phase + (goAt ? ' game+' + ((now - goAt) / 1000).toFixed(0) + 's' : '') +
      '\nscreens=' + (screens || '-') + ' backToTitle=' + titleBack + (errs.length ? '\nerr:' + errs.slice(-2).join(' | ') : '');
    if ((now - t0) % 5000 < 500) log('t=' + el + ' phase=' + phase + ' screens=' + screens + ' back=' + titleBack + ' boot=' + boots);
  }
  setInterval(tick, 500);
  log('boot ' + boots);
})();
