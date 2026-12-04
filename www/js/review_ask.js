// 11/27 持ち主「レビューお願いしますみたいなのをゲーム内で出したい」
// 11/28 夜 持ち主「楽しんで頂けてますか?これレビューお願いしますみたいなのください」→ 控えめな札を足した(rvcard1128)。
// iOS・Android のアプリだけ、気持ちよく終わった直後(キャリアの昇格・キャリア完了・ファインプレーのあった勝ち・5 試合以上遊んだ後の勝ち/引き分けの結果)に、
// 結果の画面の下に札「楽しんでいただけていたら、App Store(Android は Google Play)のレビューで教えてもらえるとうれしいです。」と
// 「レビューを書く」「あとで」を出す。「レビューを書く」を押した時だけ OS 標準のレビューの窓(iOS SKStoreReviewController / Android Play In-App Review)を頼む。
// ストアの決まり: 札は質問にしない・はい/いいえで振り分けない(好きな人だけをレビューへ送る選別は Google・Apple とも禁止)・星やレビューと引き換えに何も渡さない。
// 不具合・不満の入口(一時停止の画面の「不具合・要望を送る」・Discord)は札に混ぜない。
// 回数: 初めて起動した日は出さない・札を出したら 30 日あける(「レビューを書く」を押したら 60 日)・OS の窓を頼むのは 1 年 3 回まで。ブラウザ版では何もしない(起動も数えない)。
// 殻の部品: @capacitor-community/in-app-review(InAppReview.requestReview)。@capawesome/capacitor-app-review(AppReview.requestReview)でも動く。無ければ何もしない。
// ?norvcard=1 で 11/27 の形(札なしで OS の窓を直に頼む・起動 3 回目から)。
// あわせて、一時停止の画面の「不具合・要望を送る」(index.html の #supportLink)を外のブラウザで開く。
// 12/3 持ち主「ゲームやったら感謝しながらレビュー要求してください」: 札の文をお礼から始める・オンライン対戦の結果でも出す(勝ち・引き分け、または3戦目から)・
//   初めて起動した日でも2試合遊んだら出す・「あとで」の間を30日→7日。ストアの決まり(質問にしない・振り分けない・引き換えなし・OS の窓は1年3回まで)はそのまま。
const KEY = 'r4walk.reviewAsk.v1';
const DAY = 864e5, GAP_WRITE = 60, GAP_LATER = 7, MAX_YEAR = 3, MIN_GAMES = 5, DELAY_MS = 1600;
const OLD = /[?&]norvcard=1/.test(location.search);
export const SUPPORT_URL = 'https://yurustudio.github.io/support/';
const cap = () => window.Capacitor;
const isNative = () => { try { const C = cap(); return !!(C && (C.isNativePlatform ? C.isNativePlatform() : C.getPlatform && C.getPlatform() !== 'web')); } catch (e) { return false; } };
const isIOS = () => { try { return cap().getPlatform() === 'ios'; } catch (e) { return false; } };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { launches: 0, asks: [] }; } catch (e) { return { launches: 0, asks: [] }; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* なし */ } };
const dayStr = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function plugin() {
  const P = (cap() && cap().Plugins) || {};
  if (P.InAppReview && P.InAppReview.requestReview) return P.InAppReview;
  if (P.AppReview && P.AppReview.requestReview) return P.AppReview;
  return null;
}
const now = () => Date.now();
// 起動の回数と初めて起動した日(アプリの時だけ)。11/27 の版から上がった人(launches が既にある)は前から遊んでいる = 'old'
{ const s = load(); if (isNative()) { if (!s.first) s.first = (s.launches || 0) > 0 ? 'old' : dayStr(now()); s.launches = (s.launches || 0) + 1;
  if (!s.shown && (s.asks || []).length) { s.shown = Math.max(...s.asks); s.act = 'write'; } save(s); } }

export function canAsk(t = now()) {
  if (!isNative() || !plugin()) return false;
  const s = load(), year = (s.asks || []).filter((x) => t - x < 365 * DAY);
  if (year.length >= MAX_YEAR) return false;
  if (OLD) { if ((s.launches || 0) < 3) return false; if (year.length && t - Math.max(...year) < GAP_WRITE * DAY) return false; return true; }
  if (!s.first || (s.first === dayStr(t) && (s.games || 0) < 2)) return false;   // 初めて起動した日は2試合遊ぶまで出さない
  if (s.shown && t - s.shown < (s.act === 'write' ? GAP_WRITE : GAP_LATER) * DAY) return false;
  return true;
}

// ---------------------------------------------------------------- 札
const CSS = `#bpRvCard{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);opacity:0;transition:opacity .25s,transform .25s;
  width:min(92vw,420px);box-sizing:border-box;z-index:9000;padding:14px 14px 12px;border-radius:18px;background:#06264a;border:2px solid #d1eefd;
  box-shadow:0 10px 26px rgba(0,0,0,.45);color:#fff;font-family:var(--v5-head,"Hiragino Sans","Yu Gothic UI","Meiryo",sans-serif)}
#bpRvCard.on{opacity:1;transform:translate(-50%,0)}
#bpRvCard p{margin:0 0 12px;font-size:15px;font-weight:700;line-height:1.55;text-align:center;letter-spacing:.02em}
#bpRvCard .rvBtns{display:flex;gap:10px}
#bpRvCard button{flex:1;min-height:46px;border-radius:999px;font-family:inherit;font-size:15px;font-weight:900;cursor:pointer}
#bpRvCard .rvWrite{border:2px solid #fff;background:linear-gradient(180deg,#2c6fe0,#0b3a9c);color:#fff;box-shadow:0 3px 0 rgba(0,0,0,.35)}
#bpRvCard .rvLater{flex:0 0 34%;border:2px solid rgba(255,255,255,.55);background:transparent;color:#d1eefd}`;
const onResult = () => (window.__vs && window.__vs.state === 'result') || ['result', 'carRes'].some((id) => { const e = document.getElementById(id); return e && !e.classList.contains('hide'); });
let card = null, watch = 0;
export function cardText() { return `遊んでいただき、ありがとうございます!楽しんでいただけていたら、${isIOS() ? 'App Store' : 'Google Play'}のレビューで教えてもらえるとうれしいです。`; }
function closeCard(act) {
  clearInterval(watch); watch = 0;
  if (!card) return; const c = card; card = null; c.classList.remove('on'); setTimeout(() => c.remove(), 300);
  const s = load(); s.act = act; save(s); window.__bpReviewCard = act;
}
async function requestOS(why) {
  const s = load(); s.asks = [...(s.asks || []).filter((x) => now() - x < 365 * DAY), now()]; s.lastWhy = why; save(s);
  try { await plugin().requestReview(); window.__bpReviewAsked = why; } catch (e) { console.warn('review', e); }
}
function showCard(why) {
  if (card) return;
  if (!document.getElementById('bpRvCss')) { const st = document.createElement('style'); st.id = 'bpRvCss'; st.textContent = CSS; document.head.appendChild(st); }
  const s = load(); s.shown = now(); s.act = 'later'; s.lastWhy = why; save(s);   // 出した時点で 30 日あける(押さずに閉じても同じ)
  card = document.createElement('div'); card.id = 'bpRvCard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'レビューのお願い');
  card.innerHTML = `<p>${cardText().replace('ありがとうございます!', 'ありがとうございます!<br>')}</p><div class="rvBtns"><button type="button" class="rvLater">あとで</button><button type="button" class="rvWrite">レビューを書く</button></div>`;
  const stop = (e) => { e.stopPropagation(); };
  card.addEventListener('pointerdown', stop); card.addEventListener('touchstart', stop, { passive: true });
  card.querySelector('.rvLater').addEventListener('click', (e) => { e.stopPropagation(); closeCard('later'); });
  card.querySelector('.rvWrite').addEventListener('click', (e) => { e.stopPropagation(); closeCard('write'); requestOS(why); });
  document.body.appendChild(card); requestAnimationFrame(() => requestAnimationFrame(() => card && card.classList.add('on')));
  window.__bpReviewCard = 'shown';
  // 結果の画面を閉じたら札も消す(「あとで」と同じ 30 日)
  watch = setInterval(() => { if (!onResult()) closeCard('closed'); }, 400);
}

let pending = null;
// why: 'promote' | 'careerDone' | 'finewin' | 'played5'。結果の画面が出てから少し待って札を出す。守備の最中(結果の画面が閉じている)なら出さない
export function maybeAsk(why) {
  window.__bpReviewLast = { why, can: canAsk(), t: now() };
  if (!canAsk() || pending || card) return false;
  pending = setTimeout(async () => {
    pending = null;
    if (!onResult() || !canAsk()) return;
    if (OLD) { const s = load(); s.shown = now(); s.act = 'write'; save(s); return requestOS(why); }
    showCard(why);
  }, DELAY_MS);
  return true;
}
// 遊んだ試合の数(結果の画面まで行った試合。キャリアと自由の試合の両方の包みを同じ時に通るので 1 秒以内は 1 回)
let lastCount = 0;
function countGame() { if (!isNative()) return 0; if (now() - lastCount < 1000) return load().games || 0; lastCount = now(); const s = load(); s.games = (s.games || 0) + 1; save(s); return s.games; }

// ---------------------------------------------------------------- きっかけ(ファイルは触らず、結果を出す関数を外から包む)
function hookCareer() {
  const C = window.__career; if (!C || !C.ui || C.ui.__rvHooked) return !!(C && C.ui && C.ui.__rvHooked);
  const or = C.ui.result.bind(C.ui);
  C.ui.result = function (r) {
    const x = or(r);
    try {
      const n = countGame();
      if (r && r.done) maybeAsk('careerDone'); else if (r && r.promoted) maybeAsk('promote');
      else if (!OLD && r && n >= MIN_GAMES && r.score2 && r.score2.us >= r.score2.them) maybeAsk('played5');
    } catch (e) { /* なし */ }
    return x;
  };
  C.ui.__rvHooked = true; return true;
}
function hookGame() {
  const a = window.__app, ui = a && a.ui; if (!ui || ui.__rvHooked) return !!(ui && ui.__rvHooked);
  const or = ui.result.bind(ui);
  ui.result = function (r) {
    const x = or(r);
    try {
      const g = r && r.g, fine = r && r.stats && r.stats.ev && r.stats.ev.fine;
      if (r && r.kind === 'game' && !r.stopped && g && g.score) {
        const n = countGame(), win = g.score.us > g.score.them;
        if (win && fine > 0) maybeAsk('finewin');
        else if (!OLD && n >= MIN_GAMES && g.score.us >= g.score.them) maybeAsk('played5');
      }
    } catch (e) { /* なし */ }
    return x;
  };
  ui.__rvHooked = true; return true;
}
// 12/3 オンライン対戦の結果(versus.js が結果の画面を出した直後に bp:versus を出す)。無効試合(x)は数えない
window.addEventListener('bp:versus', (e) => {
  try { const r = e.detail || {}; if (!r.o || r.o === 'x' || r.void) return; const n = countGame();
    if (r.o === 'w' || r.o === 'd' || n >= 3) maybeAsk('vs'); } catch (er) { /* なし */ }
});
{ let n = 0; const t = setInterval(() => { const a = hookCareer(), b = hookGame(); if ((a && b) || ++n > 240) clearInterval(t); }, 500); }

// ---------------------------------------------------------------- 不具合・要望を送る
export function openSupport() {
  try { const B = cap() && cap().Plugins && cap().Plugins.Browser; if (isNative() && B && B.open) { B.open({ url: SUPPORT_URL }); return 'browser'; } } catch (e) { /* 下へ */ }
  const w = window.open(SUPPORT_URL, '_blank', 'noopener'); if (!w && isNative()) location.href = SUPPORT_URL;
  return 'open';
}
{ const l = document.getElementById('supportLink'); if (l) l.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); openSupport(); }); }

window.__bpReview = { maybeAsk, canAsk, openSupport, cardText, KEY, SUPPORT_URL, _reset: () => localStorage.removeItem(KEY) };
