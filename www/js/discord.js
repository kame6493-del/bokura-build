// 12/5 持ち主「不具合がある場合はゲーム内ですがディスコードとかにも案内できるようにしてください」(作業 discord1205)
//   1) オプションの「不具合・ご意見」と、一時停止の「不具合・要望を送る」(#supportLink)で、この案内の画面を開く。
//      中身: 控えめな一言・Discord を開くボタン・書いてほしい事のひな形(機種・どのモード・何が起きたか・版)・版の番号(写せる)。
//      Discord を使っていない人のために、前からの窓口の頁(review_ask.js の openSupport)へのつなぎも下に小さく残す。
//   2) 読み込みに失敗した時(main.js が #loadtxt に「読み込みに失敗しました」を出す)と、落ちた次の起動の案内(js/memguard.js の #memAsk)・
//      画面を作り直せなかった時(#memLost)に、小さく「Discord で教えてください」のつなぎを足す(その場の中身はさわらない)。
//   外へのつなぎは js/sns.js と同じ開き方(アプリは location だけ・ブラウザ版は window.open だけ。12/5 ext1205)。Discord のアプリがあればそちらで開く。
//   Discord の部屋: YURU Studio のサーバー・フォーラム「ぼくらのボールパーク」(タグ 不具合・要望・質問・直った)。招待は期限なし・回数無制限。
//   ブラウザ版では「アプリ」の字を出さない。?nobug=1 で入れない。試験は window.__bpBug。
const DISCORD_URL = 'https://discord.gg/KNgwKned4Q';
const SUPPORT_URL = 'https://yurustudio.github.io/support/';
// 版の番号。出すたびにここを合わせる(iOS は MARKETING_VERSION、もう一方の機種は build.gradle の versionName。ブラウザは作った日)
const VER = { ios: '1.2.18', android: '2.1.14', web: '2026-12-08' };   // 1.2.18(12/20 balllayer1219・bgaudio1219・soundbtn1220・silent1220。iOS build 45 / Android vc76)
const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const plat = () => { try { const C = window.Capacitor; if (C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform) return C.getPlatform(); } catch (e) { /* */ } return 'web'; };
const isNative = () => plat() !== 'web';
// 12/5 ext1205 外の URL は 1 つの仕組みだけで開く。アプリ(iOS・Android)は location だけ(Capacitor がページを動かさずに外のブラウザ・アプリへ渡す)。ブラウザ版は新しいタブだけ。
//   前は window.open(…, 'noopener') が開けても null を返すので、アプリでは location も走って 2 回開いていた
function go(url) { if (isNative()) { location.href = url; return; } try { window.open(url, '_blank', 'noopener'); } catch (e) { /* 開けない */ } }
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function verText() {
  const p = plat();
  if (p === 'ios') return `${VER.ios}(iPhone)`;
  if (p === 'web') return `ブラウザ版 ${VER.web}`;
  return `${VER[p] || VER.android}(${cap1(p)})`;
}
function devExample() {
  const p = plat();
  if (p === 'ios') return '例 iPhone 13・iOS 18';
  if (p === 'web') return '例 パソコンの Chrome・iPhone の Safari';
  return '例 Pixel 7・Galaxy A54';
}
const template = () => [
  `機種:(${devExample()})`,
  'どのモード:(例 守備の試合・ノック・キャリア・オンライン対戦)',
  '何が起きたか:(何をしたら、どうなったか)',
  `版:${verText()}`,
].join('\n');

const CSS = `#bugScreen{z-index:32;align-items:flex-start}
#bugScreen .bSheet{width:min(440px,100%);display:flex;flex-direction:column;gap:12px;padding-bottom:calc(env(safe-area-inset-bottom) + 20px);text-align:left}
#bugScreen .head{position:relative;display:flex;justify-content:center;padding-top:56px!important;margin:0 0 14px}
#bugScreen .head .back{top:4px!important;transform:none!important;translate:none!important;margin:0!important}
#bugScreen p{margin:0;color:#fff;font:700 14.5px/1.65 var(--u-body,sans-serif);text-shadow:0 1px 0 #000}
#bugScreen .bSub{font:700 12px/1.55 var(--u-body,sans-serif);color:#cfe0ff}
#bugScreen .opt{display:flex;flex-direction:column;gap:10px;align-items:stretch;text-align:left;margin-top:0;flex-wrap:nowrap}
#bugScreen .opt>.lab{font-size:15px;color:var(--u-gold,#ffd34a);text-align:left;margin:0;justify-content:flex-start;align-self:stretch}
#bugScreen button:not(.back):not(.go):not(.bWeb){cursor:pointer;border:2px solid rgba(255,211,74,.55);border-radius:10px;background:linear-gradient(180deg,#22428f,#0c1d52);color:#fff;
  font:800 14.5px/1.2 var(--u-body,sans-serif);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 3px 0 rgba(3,8,28,.7)}
#bugScreen button:not(.back):not(.go):not(.bWeb):active{translate:0 2px}
#bugScreen .bOpen{min-height:50px;width:100%;font-size:16px}
#bugScreen .bTpl{margin:0;padding:10px 12px;border-radius:8px;background:rgba(5,12,38,.6);box-shadow:inset 0 0 0 1px rgba(255,211,74,.3);color:#e8eefc;
  font:700 13px/1.7 var(--u-body,sans-serif);white-space:pre-wrap;user-select:text;-webkit-user-select:text}
#bugScreen .bRow{display:flex;align-items:center;justify-content:space-between;gap:10px}
#bugScreen .bVer{color:#fff;font:800 14px/1.3 var(--u-body,sans-serif);user-select:text;-webkit-user-select:text}
#bugScreen .bSmall{flex:0 0 auto;min-height:38px;min-width:72px;padding:0 12px;font-size:13.5px}
#bugScreen .bDone{color:#fff3b0;font:700 12px/1.4 var(--u-body,sans-serif)}
#bugScreen .bDone:empty{display:none}
#bugScreen .bWeb{align-self:flex-start;border:0;background:none;box-shadow:none;padding:4px 0;cursor:pointer;color:#cfe0ff;font:700 12.5px/1.4 var(--u-body,sans-serif);text-decoration:underline;min-height:0;min-width:0;width:auto}
#bugScreen .bBack{margin-top:4px}
.bpBugTip{display:block;margin-top:10px;font:700 12.5px/1.5 "Hiragino Sans","Yu Gothic",system-ui,sans-serif;color:#cfe0ff}
.bpBugTip a{color:#fff3b0;text-decoration:underline;cursor:pointer}`;
function css() { if ($('bpBugCss')) return; const st = document.createElement('style'); st.id = 'bpBugCss'; st.textContent = CSS; document.head.appendChild(st); }

let el = null, fromPause = false;
function build() {
  if (el) return el;
  css();
  el = document.createElement('section'); el.id = 'bugScreen'; el.className = 'screen hide'; el.setAttribute('aria-label', '不具合・ご意見');
  el.innerHTML = `<div class="bgArt"></div>
  <div class="sheet bSheet">
    <div class="head"><button class="back" type="button" data-b="back" aria-label="戻る">戻る</button><h2>不具合・ご意見</h2></div>
    <div class="opt"><p>うまく動かない所や、こうしてほしい所があったら、Discord で教えてください。確かめて直し、次の版でお届けします。</p>
      <button type="button" class="bOpen" data-b="discord">Discord を開く</button>
      <div class="bSub">YURU Studio のサーバーの「ぼくらのボールパーク」の部屋で「新しい投稿」を押し、タグ「不具合」(ご意見は「要望」)を付けて書いてください。</div></div>
    <div class="opt"><div class="lab">書いてほしいこと</div>
      <pre class="bTpl" data-b="tpl"></pre>
      <div class="bRow"><div class="bSub">分かる所だけで大丈夫です。画面の写真や動画があると助かります。</div><button type="button" class="bSmall" data-b="copyTpl">写す</button></div></div>
    <div class="opt"><div class="lab">このゲームの版</div>
      <div class="bRow"><div class="bVer" data-b="ver"></div><button type="button" class="bSmall" data-b="copyVer">写す</button></div>
      <div class="bDone" data-b="done" aria-live="polite"></div></div>
    <div class="bSub">パスワードや支払いの情報は書かないでください。</div>
    <button type="button" class="bWeb" data-b="web">Discord を使っていない時は、窓口の頁から</button>
    <button type="button" class="go bBack" data-b="back">もどる</button>
  </div>`;
  document.body.appendChild(el);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('keydown', (e) => e.stopPropagation());
  el.addEventListener('click', onClick);
  return el;
}
async function copy(s) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(s); return true; } } catch (e) { /* 下へ */ }
  try { const t = document.createElement('textarea'); t.value = s; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; }
}
function done(s) { const d = el && el.querySelector('[data-b="done"]'); if (!d) return; d.textContent = s; clearTimeout(done.t); done.t = setTimeout(() => { d.textContent = ''; }, 2500); }
function onClick(e) {
  e.stopPropagation();
  const b = e.target.closest && e.target.closest('button'); if (!b || !el.contains(b)) return;
  const k = b.dataset.b;
  if (k === 'back') { close(); return; }
  if (k === 'discord') { go(DISCORD_URL); return; }
  if (k === 'web') { const R = window.__bpReview; if (R && R.openSupport) R.openSupport(); else go(SUPPORT_URL); return; }
  if (k === 'copyTpl') { copy(template()).then((ok) => done(ok ? '書いてほしいことを写しました。Discord の投稿に貼れます' : '写せませんでした。長押しで選んでください')); return; }
  if (k === 'copyVer') { copy(verText()).then((ok) => done(ok ? `版(${verText()})を写しました` : '写せませんでした。長押しで選んでください')); }
}
function open() {
  if (Q.has('nobug')) return false;
  build();
  el.querySelector('[data-b="tpl"]').textContent = template();
  el.querySelector('[data-b="ver"]').textContent = verText();
  done('');
  const p = $('panel'); fromPause = !!(p && !p.classList.contains('hide'));
  if (fromPause) p.classList.add('hide');
  el.classList.remove('hide');
  el.scrollTop = 0; { const sh = el.querySelector('.sheet'); if (sh) sh.scrollTop = 0; }
  return true;
}
function close() {
  if (!el || el.classList.contains('hide')) return;
  el.classList.add('hide');
  if (fromPause) { const p = $('panel'); const o = $('optScreen'); if (p && !(o && !o.classList.contains('hide'))) p.classList.remove('hide'); }
  fromPause = false;
}
window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && el && !el.classList.contains('hide')) { e.stopImmediatePropagation(); e.preventDefault(); close(); } }, true);

// 一時停止の「不具合・要望を送る」もこの画面へ(review_ask.js の窓口の頁は、この画面の下のつなぎから)
document.addEventListener('click', (e) => {
  const l = e.target && e.target.closest && e.target.closest('#supportLink'); if (!l || Q.has('nobug')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  open();
}, true);

// ---------------------------------------------------------------- 困った時の表示に小さく足す
function tip(cls) {
  const d = document.createElement('div'); d.className = 'bpBugTip ' + (cls || '');
  d.innerHTML = '直らない時は <a role="link" tabindex="0" data-bugdc="1">Discord で教えてください</a>';
  return d;
}
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('[data-bugdc]'); if (!a) return;
  e.stopPropagation(); e.preventDefault(); go(DISCORD_URL);
}, true);
for (const ev of ['pointerdown', 'mousedown', 'touchstart']) document.addEventListener(ev, (e) => { if (e.target && e.target.closest && e.target.closest('[data-bugdc]')) e.stopPropagation(); }, { capture: true, passive: true });
const FAIL = '読み込みに失敗しました';
function watchErrors() {
  if (Q.has('nobug')) return;
  css();
  // 読み込みに失敗: タイトルの #loadtxt の下と、出ていれば読み込みの幕(#loadScreen)にも
  const lt = $('loadtxt');
  if (lt && lt.textContent.indexOf(FAIL) === 0) {
    if (!$('bpBugLoad')) { const d = tip(); d.id = 'bpBugLoad'; lt.after(d); }
    const ls = $('loadScreen');
    if (ls && !ls.classList.contains('hide')) {
      const tx = ls.querySelector('.lsTxt'); if (tx && tx.textContent !== lt.textContent) tx.textContent = lt.textContent;
      if (!$('bpBugLs')) { const d = tip(); d.id = 'bpBugLs'; d.style.textAlign = 'center'; ls.appendChild(d); }
    }
  }
  // 落ちた次の起動の案内(#memAsk)・画面を作り直せなかった時(#memLost の「開き直す」が出た時)
  const ma = $('memAsk'); if (ma && !ma.querySelector('.bpBugTip')) { const box = ma.firstElementChild || ma; const d = tip(); d.style.textAlign = 'center'; box.appendChild(d); }
  const ml = $('memLost'); if (ml && $('memReopen') && !ml.querySelector('.bpBugTip')) { const d = tip(); d.style.textAlign = 'center'; ml.appendChild(d); }
}
function startWatch() {
  watchErrors();
  // 試合中の表示は毎こま変わるので body の中までは見張らない: #loadtxt の中・body の直下に足された物だけ見て、ほかは 1.5 秒おきに見る
  const run = () => { try { watchErrors(); } catch (e) { /* 飾り */ } };
  try {
    const mo = new MutationObserver(run); mo.observe(document.body, { childList: true });
    const lt = $('loadtxt'); if (lt) mo.observe(lt, { childList: true, characterData: true, subtree: true });
  } catch (e) { /* 下の見回りだけ */ }
  setInterval(run, 1500);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch); else startWatch();

window.__bpBug = { open, close, template, verText, DISCORD_URL, VER, get el() { return el; } };
