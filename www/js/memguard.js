// 11/26 記憶の見張り(iOS 版に「重すぎてアプリ落ちる」の声。iOS の WKWebView は使える記憶が端末で低く、超えると白い画面か落ちる)。
// 1) 描く所(WebGL)が失われた時(webglcontextlost)に白い画面のままにしない: 「画面を作り直しています」を出して戻るのを待ち、
//    戻ったら環境の光などを作り直して、自動の段を 1 つ下げる。6 秒で戻らなければ「軽い画質で開き直す」を出す。
// 2) 前の起動が、遊んでいる途中で(閉じる・裏へ回すをせずに)終わっていたら、落ちたと見て、自動の段の天井を下げる(起動して 6.5 秒で決める)
//    (1 回目 段 3 = 画面の細かさ 1.5 まで・2 回目 段 2 = 1.25・3 回目から 段 1 = 1.0)。20 分落ちずに遊べたら次の起動で 1 つ戻す。
// 3) 球場を替える(ページの読み直し)前に、描く所と音を先に片付ける(前の球場の絵・形・音を持ったまま次を読まない)。
// 11/27 iOS のアプリ(Capacitor の iOS)は「試合に入るとタイトルに戻される」(WKWebView の記憶あふれ)の星 1 が 3 件: 初めての起動から落ちにくい側で始める。
//    記録(r4walk.memSafe)が無い時は 2(段 2 = 画面の細かさ 1.25)から。20 分落ちずに遊べたら 1 つ戻すのは同じだが、1 より下(天井 3 より上)へは戻さない。PC・Android・ブラウザ版は前のまま。
// 11/28 X の声「iPhone で守備に行こうとするとすぐにメニュー画面に戻される」: WebContent が落ちると殻(Capacitor の webViewWebContentProcessDidTerminate)が頭から読み直し、
//    タイトルに戻っていた。守備(試合・ノック・キャリア)の最中に落ちた時は、読み直した後に、1 段軽い画質で同じ物をもう一度始める
//    (10 分の内に 2 回まで。3 回目はタイトルのまま「軽量」を勧める札)。iOS のアプリは前の起動が落ちたかをすぐ決める(別のタブが無いので 6.5 秒待たない)。?noresume=1 で前の形。
// ?nomemguard=1 で 1)2) を入れない。試験は window.__memGuard。
// 12/1 夕 持ち主「自動化じゃなくて 標準 軽量の2つにしてください デフォルトは標準にしてください」(作業 opt1201):
//    勝手に画質を下げるのをやめた(記憶の天井 r4walk.memSafe・iOS のアプリを初めから下げる IOS_SAFE0・「標準」を「自動」へ替える、を外した)。
//    代わりに、落ちた次の起動で「軽量にすると直ることがあります [軽量にする] [このまま]」を出して、人に選んでもらう(iOS のアプリでも出す)。
//    描く所が失われて戻らない時も「軽い画質で開き直す」「このまま開き直す」を選ぶ。押した人だけ軽量にする。守備の最中に落ちた時に同じ物をもう一度始めるのは前のまま(選んだ後に始める)。
//    ?nocrashask=1 で案内を出さない・?crashask=1 で落ちていなくても出す(試験)。前の形は _bak_opt1201/js/memguard.js
const K_ALIVE = 'r4walk.alive', K_PLAY = 'r4walk.inPlay', K_TRY = 'r4walk.resumeTry';
// 12/11 titleback1217: iOS のアプリで守備の最中に裏へ回した印(裏にいる間に iOS が WebContent を閉じると、戻った時に頭から読み直してタイトルになる。
//   裏へ回す時は印 r4walk.alive を消すので、前は「落ちた」と見ず、もう一度始めるも出なかった)。?nobgresume=1 で前の形
const K_BG = 'r4walk.bgPlay', BG_MS = 5 * 60 * 1000;
const DEF_MODES = ['game', 'knock'];
const isIosApp = () => { try { const C = window.Capacitor; return !!(C && C.getPlatform && C.getPlatform() === 'ios'); } catch (e) { return false; } };
const FONT = "'Hiragino Sans','Yu Gothic',system-ui,sans-serif";

// getQuality(): 今の画質('std' | 'lite')/ chooseQuality(q): 人が選んだ画質にして覚える(main.js の setQualPref)/ restoreGfx(): 描く所が戻った時に作り直す
// 12/6 webglfix1214 safeGfx(): 描く所が 1 回目に失われて戻った時に、この起動の間だけ軽くする(覚えない)
export function memGuard({ renderer, touch, getSound, getQuality, chooseQuality, restoreGfx, safeGfx }) {
  const off = /[?&]nomemguard=1/.test(location.search);
  const canvas = renderer.domElement;
  const ios = isIosApp();
  const api = { ios, safe: 0, halted: false, crashed: false, lost: 0, restored: 0, leaving: false, resumed: null, asked: null, release, playing, resume, ask: (after) => askLite(after), info: () => ({ crashed: api.crashed, lost: api.lost, restored: api.restored, halted: api.halted, failKind: api.failKind, safe: api.safe, resumed: api.resumed, asked: api.asked, q: getQuality() }) };
  window.__memGuard = api;
  try { localStorage.removeItem('r4walk.memSafe'); } catch (e) { /* 前の記憶の天井はもう使わない */ }
  if (off) return api;

  // ---------------------------------------------------------------- 2) 前の起動が落ちていたか
  const now = () => Date.now();
  // 印(r4walk.alive)が残っている = 閉じる・裏へ回す・読み直すをせずに終わった(落ちた)。
  // ただし PC で別のタブが遊んでいると、その印かもしれないので、6.5 秒待って印が書き変わらなければ落ちたと見る(その間は自分の印を書かない)
  // 12/2 オンライン対戦・球場を選んだ時は、わざとページを読み直す(r4walk.vsGo・r4walk.go)。その読み直しを「落ちた」と見て「途中で止まったので、もう一度始めます」を出していたので、3 分以内の読み直しは落ちたと見ない
  const planned = (() => { try { const g = JSON.parse(sessionStorage.getItem('r4walk.vsGo') || 'null'); if (g && Date.now() - (g.t || 0) < 180000) return true; return sessionStorage.getItem('r4walk.go') === '1'; } catch (e) { return false; } })();
  const raw0 = planned ? null : (() => { try { return localStorage.getItem(K_ALIVE); } catch (e) { return null; } })();
  const play0 = planned ? null : (() => { try { return JSON.parse(localStorage.getItem(K_PLAY) || 'null'); } catch (e) { return null; } })();
  try { localStorage.removeItem(K_PLAY); } catch (e) { }
  const bg0 = planned || /[?&]nobgresume=1/.test(location.search) ? null : (() => { try { return JSON.parse(localStorage.getItem(K_BG) || 'null'); } catch (e) { return null; } })();
  try { localStorage.removeItem(K_BG); } catch (e) { }
  // 裏にいる間に閉じられた: 印 alive は無いが、守備の最中に裏へ回した印が 5 分の内に残っている(iOS のアプリだけ)
  api.bgEvicted = !!(ios && !raw0 && bg0 && play0 && now() - (bg0.t || 0) <= BG_MS);
  let checking = !!raw0 && !ios;   // 11/28 iOS のアプリは別のタブが無いので、印が残っていれば落ちたとすぐ決める
  let onCrash = null;
  const markCrash = () => { api.crashed = true; if (onCrash) { const f = onCrash; onCrash = null; f(); } };
  if (raw0 && ios) markCrash();
  let beat = null;
  const alive = () => { try { localStorage.setItem(K_ALIVE, JSON.stringify({ t: now() })); } catch (e) { /* 使えない環境 */ } refreshPlay(); };
  const bye = () => { try { localStorage.removeItem(K_ALIVE); } catch (e) { } };
  const startBeat = () => { if (beat || api.leaving || checking) return; alive(); beat = setInterval(alive, 5000); };
  const stopBeat = () => { if (beat) { clearInterval(beat); beat = null; } if (!checking) bye(); };
  if (raw0) setTimeout(() => {
    let raw1 = null; try { raw1 = localStorage.getItem(K_ALIVE); } catch (e) { }
    checking = false;
    if (raw1 === raw0) markCrash();
    if (!document.hidden) startBeat();
  }, 6500);
  addEventListener('pagehide', stopBeat);
  // 11/27 片付けた(release)後のページが「戻る」の cache から戻ってきたら(描く所も音も止めてあるので黒い画面になる)、読み直す
  addEventListener('pageshow', (e) => { if (e.persisted && api.leaving) { try { location.reload(); } catch (err) { } } });
  addEventListener('beforeunload', stopBeat);
  const bgMark = (on) => { if (!ios) return; try { if (!on) { localStorage.removeItem(K_BG); return; } const d = window.__app && window.__app.defense; if (d && d.active && localStorage.getItem(K_PLAY)) localStorage.setItem(K_BG, JSON.stringify({ t: now() })); } catch (e) { } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { refreshPlay(); bgMark(true); stopBeat(); } else { bgMark(false); startBeat(); } });
  if (!document.hidden) startBeat();

  // ---------------------------------------------------------------- 落ちた後の案内(12/1 夕): 軽量にするかを人が選ぶ
  function askLite(after) {
    const old = document.getElementById('memAsk'); if (old) old.remove();
    const hi = getQuality() === 'high';   // 12/1 16:30 高画質の人には「標準」も選べるように
    const el = document.createElement('div'); el.id = 'memAsk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const done = (v) => { api.asked = v; try { el.remove(); } catch (e) { } if (after) try { after(v); } catch (e) { console.warn(e); } };
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483599;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,8,28,.62)';
    el.innerHTML = `<div style="width:min(360px,100%);box-sizing:border-box;padding:20px 18px 16px;border-radius:18px;background:linear-gradient(180deg,rgba(20,42,108,.98),rgba(5,12,38,.98));box-shadow:0 0 0 2px #ffd34a,0 0 0 5px rgba(5,12,38,.9),0 12px 30px rgba(0,0,0,.5);color:#fff;text-align:center;font:600 15px/1.65 ${FONT}">`
      + `<div style="font:800 17px/1.4 ${FONT};color:#ffd34a;margin-bottom:8px">前回、途中で止まったようです</div>`
      + (hi ? '<div>動きが重い・落ちる時は<br>画質を「標準」か「軽量」にすると直ることがあります。</div>' : '<div>動きが重い・落ちる時は<br>画質を「軽量」にすると直ることがあります。</div>')
      + '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">'
      + (hi ? `<button type="button" data-a="std" style="flex:1 1 40%;min-height:48px;border:0;border-radius:12px;background:linear-gradient(180deg,#fff0a0,#ffd34a 45%,#e0a420);color:#3a2200;font:800 16px/1 ${FONT};box-shadow:0 3px 0 #8a5a00;cursor:pointer">標準にする</button>` : '')
      + `<button type="button" data-a="lite" style="flex:1 1 40%;min-height:48px;border:0;border-radius:12px;background:linear-gradient(180deg,#fff0a0,#ffd34a 45%,#e0a420);color:#3a2200;font:800 16px/1 ${FONT};box-shadow:0 3px 0 #8a5a00;cursor:pointer">軽量にする</button>`
      + `<button type="button" data-a="keep" style="flex:1 1 ${hi ? '100%' : '40%'};min-height:48px;border:2px solid rgba(255,211,74,.7);border-radius:12px;background:rgba(5,12,38,.6);color:#fff;font:800 16px/1 ${FONT};cursor:pointer">このまま</button></div>`
      + '<div style="margin-top:10px;font-size:12px;opacity:.8">あとからオプションの「画質」で変えられます</div></div>';
    for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest && e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'lite' || b.dataset.a === 'std') { try { chooseQuality(b.dataset.a); } catch (er) { console.warn(er); } done(b.dataset.a); }
      else done('keep');
    });
    document.body.appendChild(el);
    return el;
  }

  // ---------------------------------------------------------------- 1) 描く所が失われた時
  // 12/5 夜 loadfix1205(ブラウザ版の声(アプリにも同じ作り)「開くと 軽い画質で開き直す/このまま開き直す が出て、押すと文字がバグってロードが永遠に終わらない」Pixel 9a・Android 17):
  //   ・幕(#memLost)と案内(#memAsk)を、チュートリアル・お知らせ・対戦の札(z-index 2147482000〜)より上に出す(前は 99999 で下に隠れて押せないことがあった)
  //   ・失う→戻る→失う をくり返す時(GPU が落ち続ける)も「作り直しています」のまま止まらないよう、最初に失ってから 8 秒で必ず選べる形にする(前は失うたびに 6 秒を数え直した)
  //   ・「開き直す」を押した時は、失った描く所で画質の作り直し(setQuality)をせず、覚える値だけ書いて読み直す(前は失った描く所で模型の読み替えも始めていた)
  //   ・開き直して 3 分の内にまた失った時は、アプリを一度終わらせる・ほかのアプリを閉じる案内を出す(同じ開き直しのくり返しにしない)
  //   前の形は docs\_bak_play_1205web8\js\memguard.js
  const Z_TOP = 2147483600;
  const K_REOPEN = 'r4walk.reopen';
  const reopened = (() => { try { const r = JSON.parse(sessionStorage.getItem(K_REOPEN) || 'null'); return r && now() - (r.t || 0) < 180000 ? r : null; } catch (e) { return null; } })();
  api.reopened = reopened ? reopened.n : 0;
  // 12/6 webglfix1214(同じ方の続きの声。1.2.13 で「読み込みが終わる → 画面を作り直しています → うまくいきませんでした → 開き直す →
  //   3D の画面が作れなくなっています」がくり返す。Pixel 9a・Android 17 の Chrome と Google アプリ。X の中のブラウザでは動く):
  //   Chrome は GPU が落ちた(描く所が失われた)サイトに、ブラウザを終わらせるまで 3D の画面を作らせないことがある。そうなると開き直しても直らない。
  //   ・1 回目に失った時: すぐには作り直さず、戻るのを待つ。戻ったら軽い画質(この起動の間だけ。覚えない)・画面の細かさ 1.0 で 1 回だけ作り直す(main.js の safeGfx)
  //   ・10 分の内の 2 回目・8 秒で戻らない時: もう作り直さない(描くのを止める api.halted。落ちる→作り直す→また落ちる、の輪を作らない)。
  //     新しい描く所が作れるかを試し、作れない(ブラウザが止めている)時と、開き直した後の時は「ブラウザを完全に閉じて開き直す」の案内だけを出す(開き直すのボタンは出さない)。
  //     作れる時だけ「軽い画質で開き直す」を 1 回出す。案内の字は index.html の window.__glGuide と同じ。?nowebglfix=1 で前の形(loadfix1205)
  //   前の形は docs\_bak_webglfix1214\js\memguard.js
  const OLDFIX = /[?&]nowebglfix=1/.test(location.search);
  let box = null, waitT = 0, lostAt = 0, lostTimes = [], failed = false;
  api.halted = false; api.failKind = null;
  const flapping = () => lostTimes.filter((t) => now() - t < 60000).length >= 2;   // 1 分の内に 2 回失った
  const BTN1 = 'font:700 18px system-ui,sans-serif;padding:14px 26px;border-radius:14px;border:0;background:#f5c84a;color:#222;min-width:240px';
  const BTN2 = 'font:700 16px system-ui,sans-serif;padding:12px 22px;border-radius:14px;border:2px solid rgba(255,255,255,.6);background:transparent;color:#fff;min-width:240px';
  // 新しい描く所が作れるか(ブラウザが 3D を止めていると作れない)。作った物はすぐ手放す
  function canMakeGL() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('webgl2') || c.getContext('webgl');
      if (!g || g.isContextLost()) return false;
      try { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { }
      return true;
    } catch (e) { return false; }
  }
  const guideHtml = () => {
    try { if (window.__glGuide) return window.__glGuide(); } catch (e) { }
    return 'この端末で、3D の画面が作れなくなっています。<br>ブラウザ(アプリの時はこのアプリ)を一度完全に終わらせてから開いてください。<br>それでも直らない時は端末を再起動してください。';
  };
  function overlay(kind) {
    if (!box) {
      box = document.createElement('div'); box.id = 'memLost'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      box.style.cssText = `position:fixed;inset:0;z-index:${Z_TOP};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(6,14,40,.96);color:#fff;font:600 16px/1.65 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box;overflow:auto`;
      for (const ev of ['pointerdown', 'mousedown', 'touchstart']) box.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
      document.body.appendChild(box);
    }
    if (kind === 'hide') { box.style.display = 'none'; return; }
    box.style.display = 'flex';
    if (kind === 'wait') { box.innerHTML = '<div>画面を作り直しています…</div>'; return; }
    const lite = getQuality() === 'lite';
    if (!OLDFIX) {
      // 12/6 webglfix1214 案内だけ(guide)か、1 回だけ開き直せる形(fail)
      if (kind === 'guide') {
        box.innerHTML = '<div id="memGuide" style="max-width:360px">' + guideHtml() + '</div>'
          + '<div style="font-size:12.5px;color:#cfe0ff">直らない時は <a href="https://discord.gg/KNgwKned4Q" target="_blank" rel="noopener" style="color:#fff3b0">Discord で教えてください</a></div>';
        return;
      }
      // 覚えている画質で決める(作り直しで軽くした画質は覚えていないので、ここで軽量を覚える)
      const savedLite = (() => { try { return JSON.parse(localStorage.getItem('r4walk.q4') || 'null') === 'lite'; } catch (e) { return false; } })();
      box.innerHTML = '<div style="max-width:340px">画面の準備がうまくいきませんでした。<br>軽い画質で開き直してください。<br>(画質はあとからオプションで戻せます)</div>';
      const b = document.createElement('button'); b.type = 'button'; b.id = 'memReopen'; b.textContent = savedLite ? '開き直す' : '軽い画質で開き直す';
      b.style.cssText = BTN1;
      b.addEventListener('click', (e) => { e.stopPropagation(); reopen(!savedLite); });
      box.appendChild(b);
      return;
    }
    const again = api.reopened > 0;
    box.innerHTML = again
      ? '<div style="max-width:340px">開き直しても、画面の準備がうまくいきませんでした。<br>ほかのアプリを閉じるか、このアプリを一度終わらせてから開いてください。<br>' + (lite ? '' : '軽い画質にすると直ることがあります。') + '</div>'
      : '<div style="max-width:340px">画面の準備がうまくいきませんでした。<br>開き直してください。<br>動きが重い時は軽い画質がおすすめです。</div>';   // 12/1 夕 押した人だけ軽量にする
    if (!lite) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'memReopen'; b.textContent = '軽い画質で開き直す';
      b.style.cssText = BTN1;
      b.addEventListener('click', (e) => { e.stopPropagation(); reopen(true); });
      box.appendChild(b);
    }
    const b2 = document.createElement('button'); b2.type = 'button'; b2.id = 'memReopenKeep'; b2.textContent = lite ? '開き直す' : 'このまま開き直す';
    b2.style.cssText = lite ? BTN1 : BTN2;
    b2.addEventListener('click', (e) => { e.stopPropagation(); reopen(false); });
    box.appendChild(b2);
  }
  // 12/6 webglfix1214 もう作り直さない: 描くのを止め(main.js の frameBody が api.halted を見る)、案内を出す
  function giveUp() {
    if (failed) return;
    failed = true; api.halted = true; clearTimeout(waitT);
    const blocked = !canMakeGL();
    api.failKind = blocked ? 'blocked' : api.reopened > 0 ? 'again' : 'fail';
    overlay(api.failKind === 'fail' ? 'fail' : 'guide');
  }
  function reopen(lite) {
    // 12/5 loadfix1205 覚える値だけ書く(main.js の setQualPref と同じ置き場 r4walk.q4。失った描く所で画質を作り直さない)。?q= ?lite= は外して読み直す
    if (lite) {
      try { localStorage.setItem('r4walk.q4', JSON.stringify('lite')); } catch (e) { }
      try { const u = new URL(location.href); u.searchParams.delete('q'); u.searchParams.delete('lite'); history.replaceState(history.state, '', u.toString()); } catch (e) { }
    }
    try { sessionStorage.setItem(K_REOPEN, JSON.stringify({ n: (api.reopened || 0) + 1, t: now() })); } catch (e) { }
    stopBeat(); api.leaving = true;
    location.reload();
  }
  // 3 分落ちずに遊べたら、開き直しの数を忘れる
  if (reopened) setTimeout(() => { if (!api.lost) try { sessionStorage.removeItem(K_REOPEN); } catch (e) { } }, 180000);
  if (!OLDFIX) {
    canvas.addEventListener('webglcontextlost', (e) => {
      if (api.leaving) return;
      api.lost++; lostTimes.push(now());
      if (failed) return;
      // 10 分の内の 2 回目(軽くして作り直した後にまた失った): もう作り直さない
      if (lostTimes.filter((t) => now() - t < 600000).length >= 2) { giveUp(); return; }
      e.preventDefault();   // 戻せるようにする(しないと二度と描けない)
      overlay('wait');
      lostAt = now();
      clearTimeout(waitT); waitT = setTimeout(() => { let gone = true; try { gone = renderer.getContext().isContextLost(); } catch (er) { } if (gone) giveUp(); }, 8000);
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      if (api.leaving) return;
      api.restored++;
      if (failed) return;   // 案内を出した後は作り直さない(描くのも止めたまま)
      clearTimeout(waitT); lostAt = 0;
      // 1 回だけ、軽い画質(覚えない)と細かさ 1.0 で作り直す。three が絵・形を送り直すのは次に描く時。描いて作る絵(環境の光・後処理)はここで作り直す
      setTimeout(() => {
        try {
          if (safeGfx) safeGfx();
          if (restoreGfx) restoreGfx();
          api.safe = 1; overlay('hide');
          toast('画面を軽くして続けています。<br>画質はオプションで戻せます。', 4500);
        } catch (err) { console.warn(err); giveUp(); }
      }, 0);
    }, false);
    return api;
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    if (api.leaving) return;
    e.preventDefault();   // 戻せるようにする(しないと二度と描けない)
    api.lost++; lostTimes.push(now());
    if (box && box.style.display !== 'none' && box.querySelector('button')) return;   // もう選べる形を出している
    overlay('wait');
    // 12/5 loadfix1205 数えるのは最初に失った時から(失う・戻るをくり返しても 8 秒で選べる形にする)
    if (!lostAt) lostAt = now();
    clearTimeout(waitT); waitT = setTimeout(() => { let gone = true; try { gone = renderer.getContext().isContextLost(); } catch (er) { } if (gone || flapping()) overlay('fail'); else { overlay('hide'); lostAt = 0; } }, Math.max(500, 8000 - (now() - lostAt)));
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    if (api.leaving) return;
    if (box && box.style.display !== 'none' && box.querySelector('button')) { api.restored++; return; }   // 選べる形を出した後は、人が選ぶまでそのまま
    api.restored++;
    if (flapping()) return;   // 1 分の内の 2 回目からは 8 秒の見張りが決める(戻ってもすぐまた失うことが多い)
    clearTimeout(waitT); lostAt = 0;
    // 12/1 夕 ここで勝手に画質を下げない(前は記憶が足りないと見て 1 段下げ、「標準」を「自動」へ替えていた)
    // three が絵・形を送り直すのは次に描く時。描いて作る絵(環境の光・後処理)はここで作り直す
    setTimeout(() => { try { if (restoreGfx) restoreGfx(); overlay('hide'); } catch (err) { overlay('fail'); } }, 0);
  }, false);
  return api;

  // ---------------------------------------------------------------- 4) 守備の最中に落ちたら、読み直した後にもう一度始める(11/28)
  // main.js の startMode が playing(sel)、toTitle が playing(null) を呼ぶ。印を書く時(5 秒ごと)にキャリア・チャレンジかと、守備が続いているかを書き直す
  function playing(sel) {
    if (!sel || !DEF_MODES.includes(sel.mode)) { try { localStorage.removeItem(K_PLAY); } catch (e) { } return; }
    const rec = { mode: sel.mode, pos: sel.pos, count: sel.count, view: sel.view, time: sel.time, mark: sel.mark, cheer: sel.cheer, stadium: (window.__app && window.__app.ui && window.__app.ui.app && window.__app.ui.app.stadium) || sel.stadium, t: now() };
    try { const C = window.__career; rec.career = !!(C && C.active); } catch (e) { }
    try { localStorage.setItem(K_PLAY, JSON.stringify(rec)); } catch (e) { }
  }
  function refreshPlay() {
    let rec = null; try { rec = JSON.parse(localStorage.getItem(K_PLAY) || 'null'); } catch (e) { }
    if (!rec) return;
    const A = window.__app, d = A && A.defense;
    if (!d || !d.active) { if (now() - rec.t > 20000) try { localStorage.removeItem(K_PLAY); } catch (e) { } return; }   // 守り終わった(結果の画面など)。始めて 20 秒の内は読み込みの途中なので残す
    try { const C = window.__career; rec.career = !!(C && C.active); } catch (e) { }
    rec.t = now();
    try { localStorage.setItem(K_PLAY, JSON.stringify(rec)); } catch (e) { }
  }
  function toast(html, ms) {
    const el = document.createElement('div'); el.id = 'memResume';
    el.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:99998;max-width:86vw;background:rgba(10,24,16,.94);color:#fff;font:600 15px/1.55 system-ui,sans-serif;text-align:center;padding:12px 18px;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.4);pointer-events:none';
    el.innerHTML = html; document.body.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 600); }, ms || 4200);
  }
  // main.js が読み終わった後に呼ぶ(ui = メニューの画面)。落ちていなければ何もしない。
  // 12/1 夕: 落ちていたら、まず「軽量にするか」を聞く(もう軽量なら聞かない)。守備の最中に落ちていた時(スマホ・iOS のアプリ)は、選んだ後にもう一度始める
  function resume(ui) {
    if (off) return;
    const force = /[?&]crashask=1/.test(location.search), noAsk = /[?&]nocrashask=1/.test(location.search);
    const canResume = () => !/[?&]noresume=1/.test(location.search) && play0 && (touch || ios) && now() - play0.t <= 10 * 60 * 1000
      && !(play0.stadium && ui.app && ui.app.stadium && play0.stadium !== ui.app.stadium);
    const go = () => {
      if (!canResume()) return;
      let tr = null; try { tr = JSON.parse(localStorage.getItem(K_TRY) || 'null'); } catch (e) { }
      if (!tr || now() - tr.t > 10 * 60 * 1000) tr = { n: 0, t: now() };
      if (tr.n >= 2) {
        api.resumed = 'gave_up';
        toast(getQuality() === 'lite' ? '端末の記憶が足りず、守備の途中で止まってしまいました。<br>ほかのアプリを閉じてから遊んでみてください。' : '端末の記憶が足りず、守備の途中で止まってしまいました。<br>オプションの画質を「軽量」にすると遊びやすくなります。', 7000);
        return;
      }
      tr.n++; try { localStorage.setItem(K_TRY, JSON.stringify(tr)); } catch (e) { }
      api.resumed = play0.career ? 'career' : play0.mode;
      toast('途中で止まったので、もう一度始めます。');
      setTimeout(() => {
        try {
          const C = window.__career;
          if (play0.career && C && C.start && C.start()) return;
          const s = ui.sel;
          for (const k of ['mode', 'pos', 'count', 'view', 'time', 'mark', 'cheer']) if (play0[k] != null) s[k] = play0[k];
          ui.go();
        } catch (e) { console.warn('もう一度始める', e); }
      }, 900);
    };
    const onCrashed = () => {
      if (noAsk || getQuality() === 'lite') { go(); return; }
      askLite(() => go());
    };
    if (force) { askLite(null); return; }
    if (api.bgEvicted && !api.crashed) { go(); return; }   // titleback1217 裏で閉じられただけ(重くて落ちたとは限らない)なので、画質は聞かずにもう一度始める
    if (api.crashed) onCrashed(); else if (checking) onCrash = onCrashed;
  }

  // ---------------------------------------------------------------- 3) 球場を替える前の片付け
  function release() {
    api.leaving = true; stopBeat();
    try { const s = getSound && getSound(); if (s && s.ctx && s.ctx.close) s.ctx.close(); } catch (e) { /* 片付けられなくても進む */ }
    try { renderer.dispose(); } catch (e) { }
    try { renderer.forceContextLoss(); } catch (e) { }
  }
}
