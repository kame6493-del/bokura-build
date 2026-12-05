// 12/1 持ち主「X とかインスタとか SNS に誘導できるようにアプリ入れてください」: 公式 SNS への入口。
//   タイトル画面の左上に小さな丸いボタン(X・Instagram・TikTok)と、設定の「クレジット」の下に「公式 SNS」の行。
//   押すと外のブラウザ/アプリで開く(アプリ版は window.open が使えない時に location で開く。review_ask.js と同じ形)。
//   アカウントはここだけで決める。?nosns=1 で出さない。
const SNS_ALL = [
  { k: 'x', name: 'X', url: 'https://x.com/apkderete', bg: '#000', fg: '#fff', t: '𝕏' },
  { k: 'ig', name: 'Instagram', url: 'https://www.instagram.com/yurugames/', bg: 'linear-gradient(45deg,#f9ce34,#ee2a7b 55%,#6228d7)', fg: '#fff', t: 'IG' },
  // TikTok @ure12352 はプロフィールがまだゲーム向けでないので、変わるまで出さない(off を外せば出る)
  { k: 'tt', off: true, name: 'TikTok', url: 'https://www.tiktok.com/@ure12352', bg: '#111', fg: '#fff', t: '♪', ring: '#25f4ee' },
];
const SNS = SNS_ALL.filter((s) => !s.off);
// 12/2 持ち主「びーとぽんとかのurlを関連アプリとしてみんなのボールパークに入れてください」「リンクに飛べる感じ」: 設定の公式 SNS の下に「関連アプリ」のボタン。
//   iPhone のアプリ版は App Store、それ以外(Android・ブラウザ)はブラウザ版へ(Android 版のビートぽん!はまだ Play で公開していない)
const isIOSApp = () => { try { const C = window.Capacitor; return !!(C && C.getPlatform && C.getPlatform() === 'ios'); } catch (e) { return false; } };
const RELATED = [
  { k: 'beatpon', name: 'ビートぽん!', sub: 'リズムゲーム', t: '🥁', bg: 'linear-gradient(135deg,#ff8a3d,#ffd23a)', ios: 'https://apps.apple.com/jp/app/id6835766594', web: 'https://yurustudio.github.io/beatpon/play/?v=2' },
];
const relUrl = (r) => (isIOSApp() ? r.ios : r.web);
const params = new URLSearchParams(location.search);
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
// 12/5 ext1205 外の URL は 1 つの仕組みだけで開く。アプリ(iOS・Android)は location だけ(Capacitor がページを動かさずに外のブラウザ・アプリへ渡す)。ブラウザ版は新しいタブだけ。
//   前は window.open(…, 'noopener') が開けても null を返すので、アプリでは location も走って 2 回開いていた
function go(url) { if (isNative()) { location.href = url; return; } try { window.open(url, '_blank', 'noopener'); } catch (e) { /* 開けない */ } }
function css() {
  if (document.getElementById('snsCss')) return;
  const st = document.createElement('style'); st.id = 'snsCss';
  st.textContent = `#snsBar{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));z-index:6;display:flex;align-items:center;gap:6px}
#snsBar small{font:800 10px/1.1 "Hiragino Sans","Yu Gothic",sans-serif;color:#fff;text-shadow:0 1px 2px #000;margin-right:2px;max-width:3.5em}
.snsB{width:36px;height:36px;border-radius:50%;border:2px solid rgba(255,255,255,.9);display:flex;align-items:center;justify-content:center;font:900 15px/1 "Segoe UI",sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.45);padding:0}
.snsRow{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}
.snsRow .snsW{display:flex;align-items:center;gap:6px;min-height:40px;padding:0 12px 0 4px;border-radius:999px;border:2px solid rgba(255,255,255,.7);background:rgba(0,0,0,.35);color:#fff;font:800 13px/1 "Hiragino Sans","Yu Gothic",sans-serif;cursor:pointer}
.snsRow .snsB{width:30px;height:30px;font-size:13px;border-width:1px}
.snsRow .relW small{font:700 10.5px/1 "Hiragino Sans","Yu Gothic",sans-serif;opacity:.8;margin-left:4px}`;
  document.head.appendChild(st);
}
const btn = (s) => `<i class="snsB" style="background:${s.bg};color:${s.fg}${s.ring ? `;box-shadow:-2px 0 0 ${s.ring},0 2px 6px rgba(0,0,0,.45)` : ''}" aria-hidden="true">${s.t}</i>`;
function mount() {
  if (params.has('nosns')) return;
  css();
  const title = document.getElementById('title');
  if (title && !document.getElementById('snsBar')) {
    const bar = document.createElement('div'); bar.id = 'snsBar';
    bar.innerHTML = `<small>公式<br>SNS</small>` + SNS.map((s) => `<button type="button" class="snsB" data-sns="${s.k}" aria-label="${s.name}を開く" title="${s.name}" style="background:${s.bg};color:${s.fg}${s.ring ? `;box-shadow:-2px 0 0 ${s.ring},0 2px 6px rgba(0,0,0,.45)` : ''}">${s.t}</button>`).join('');
    title.appendChild(bar);
  }
  const cred = document.getElementById('credBtn');
  if (cred && !document.getElementById('snsRow')) {
    const row = document.createElement('div'); row.id = 'snsRow'; row.className = 'snsRow';
    row.innerHTML = SNS.map((s) => `<button type="button" class="snsW" data-sns="${s.k}">${btn(s)}${s.name}</button>`).join('');
    const lab = document.createElement('div'); lab.className = 'lab'; lab.textContent = '公式 SNS(最新の動画・お知らせ)';
    cred.parentNode.insertBefore(lab, cred); cred.parentNode.insertBefore(row, cred);
  }
  if (cred && !document.getElementById('relRow')) {
    const row = document.createElement('div'); row.id = 'relRow'; row.className = 'snsRow';
    row.innerHTML = RELATED.map((r) => `<button type="button" class="snsW relW" data-rel="${r.k}"><i class="snsB" style="background:${r.bg};color:#fff" aria-hidden="true">${r.t}</i>${r.name}<small>${r.sub}・${isIOSApp() ? 'App Store' : 'ブラウザで遊べる'}</small></button>`).join('');
    const lab = document.createElement('div'); lab.className = 'lab'; lab.textContent = '関連アプリ(同じ作者のゲーム)';
    cred.parentNode.insertBefore(lab, cred); cred.parentNode.insertBefore(row, cred);
  }
}
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-sns]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const s = SNS.find((x) => x.k === b.dataset.sns); if (s) go(s.url);
}, true);
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-rel]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const r = RELATED.find((x) => x.k === b.dataset.rel); if (r) go(relUrl(r));
}, true);
for (const ev of ['pointerdown', 'mousedown', 'touchstart']) document.addEventListener(ev, (e) => { if (e.target && e.target.closest && (e.target.closest('[data-sns]') || e.target.closest('[data-rel]'))) e.stopPropagation(); }, { capture: true, passive: true });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
setTimeout(mount, 1500);
try { window.__bpSns = { SNS, RELATED, mount }; } catch (e) { /* */ }
