// 12/1 持ち主「ホーム画面ですが雰囲気に合うようなBGMをsunoとかで作って良い感じにして入れて」
// タイトル(と、タイトルから続くモード・球場を選ぶ画面)にいる間だけ BGM を流す。遊び始めたら(メニューが閉じたら)なめらかに消す。
// 曲は audio/bgm/title_ballpark.mp3(Suno の Premier プランで作った歌なしの曲。出典は CREDITS.md)。
// ブラウザは画面を一度押すまで音が鳴らないので、最初に押した時に鳴らし始める。
// 音量: 全体の音量(r4walk.vol.all・設定の「全体」)× BGM の音量(r4walk.vol.bgm・設定の「BGM」)と「音」「BGM」の入・切(sound.enabled・r4walk.bgm.off)に従う。?mute=1・?nobgm=1・?shot で鳴らさない。
// つなぎ目: 曲は頭と終わりを合わせてあるので、AudioBufferSourceNode の loop で切れ目なく回す(<audio> の loop は mp3 の頭の無音で途切れるため使わない)。
// スマホ(タッチ)は 22.05kHz で解いて持ち(約 9MB)、タイトルを離れて消し終えたら手放す。戻ったらもう一度読む。
const Q = new URLSearchParams(location.search);
const OFF = Q.has('mute') || Q.has('nobgm') || Q.has('shot');
const URL_BGM = 'audio/bgm/title_ballpark.mp3?v=1201';
const BASE = 0.40;          // 控えめ(曲は -18 LUFS。全体の音量 80 の時に 0.32 倍 ≒ 約 -28 LUFS。試合の球場の音より少し大きい程度)
const FADE_IN = 1.6, FADE_OUT = 1.1;
const MENUS = ['title', 'posScreen', 'setScreen', 'stadiumScreen', 'credits'];
const LOWMEM = (() => { try { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; } catch (e) { return false; } })();
const $ = (id) => document.getElementById(id);
const vis = (id) => { const e = $(id); return !!e && !e.classList.contains('hide'); };

let ctx = null, gain = null, src = null, buf = null, loading = null;
let starting = false, unlocked = false, inFlow = true, playing = false, hidden = document.visibilityState === 'hidden', releaseT = 0;

function snd() { return window.__crowd && window.__crowd.sound; }
function soundOn() { const s = snd(); return !(s && s.enabled === false); }
function allLevel() {
  const s = snd(); if (s && s.levels && typeof s.levels.all === 'number') return s.levels.all;
  try { const v = JSON.parse(localStorage.getItem('r4walk.vol.all')); if (typeof v === 'number') return v / 100; } catch (e) { /* 無ければ既定 */ }
  return 0.8;
}
// 12/1 持ち主「球場のBGM切る感じにも設定できますかね」: 設定の「BGM」の棒(r4walk.vol.bgm・既定 100)と入・切(r4walk.bgm.off)も掛ける
function bgmLevel() {
  const s = snd(); if (s && s.levels && typeof s.levels.bgm === 'number') return s.levels.bgm;
  try { const v = JSON.parse(localStorage.getItem('r4walk.vol.bgm')); if (typeof v === 'number') return v / 100; } catch (e) { /* 無ければ既定 */ }
  return 1;
}
function bgmOn() { try { return localStorage.getItem('r4walk.bgm.off') !== '1'; } catch (e) { return true; } }
function paintBtn() { const b = $('bgmBtn'); if (b) b.classList.toggle('on', bgmOn()); }
function target() { return soundOn() && bgmOn() ? BASE * allLevel() * bgmLevel() : 0; }
{
  const b = $('bgmBtn');
  if (b) b.addEventListener('click', (e) => { e.stopPropagation(); try { localStorage.setItem('r4walk.bgm.off', bgmOn() ? '1' : '0'); } catch (er) { /* */ } paintBtn(); lastVol = -1; });
  paintBtn();
}

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { ctx = new AC(); } catch (e) { ctx = null; return null; }
  gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
  return ctx;
}
async function load() {
  if (buf) return buf;
  if (loading) return loading;
  loading = (async () => {
    try {
      const ab = await (await fetch(URL_BGM)).arrayBuffer();
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      let dc = ctx;
      try { if (LOWMEM && OAC) dc = new OAC(2, 1, 22050); } catch (e) { dc = ctx; }
      buf = await new Promise((res, rej) => { const r = dc.decodeAudioData(ab, res, rej); if (r && r.catch) r.catch(rej); });
    } catch (e) { buf = null; }
    loading = null; return buf;
  })();
  return loading;
}
// mp3 の頭と終わりに付く数十 ms の無音を、ループの範囲から外す
function loopRange(b) {
  const d = b.getChannelData(0), sr = b.sampleRate, lim = Math.min(d.length, Math.floor(sr * 0.15)), th = 1e-4;
  let s = 0; while (s < lim && Math.abs(d[s]) < th) s++;
  let e = d.length - 1; const stop = d.length - lim; while (e > stop && Math.abs(d[e]) < th) e--;
  return [s / sr, (e + 1) / sr];
}
// 12/2 持ち主「起動しても流れないことがある」: iOS は押した中でない resume() が答えを返さないまま止まることがあり、
//   前は startPlay がそこで待ち続けて playing のまま二度と鳴らなかった。待つのは 0.6 秒までにし、起きていなければ見張り(tick)と次に押した時に起こし直す。
function resumeSoon() {
  if (!ctx || ctx.state === 'running') return Promise.resolve();
  let p; try { p = ctx.resume(); } catch (e) { p = null; }
  return Promise.race([p || Promise.resolve(), new Promise((r) => setTimeout(r, 600))]).catch(() => {});
}
async function startPlay() {
  if (playing || OFF || !unlocked || hidden) return;
  if (!ensureCtx()) return;
  playing = true; starting = true; clearTimeout(releaseT);
  try {
    await resumeSoon();
    await load();
  } finally { starting = false; }
  if (!playing || !buf) { playing = false; return; }
  if (!src) {
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const [ls, le] = loopRange(buf); src.loopStart = ls; src.loopEnd = le;
    src.connect(gain); src.start(0, ls);
  }
  const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(target(), t + FADE_IN);
}
function stopPlay(release) {
  if (!playing) return;
  playing = false;
  if (!ctx) return;
  const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + FADE_OUT);
  clearTimeout(releaseT);
  releaseT = setTimeout(() => {
    if (playing) return;
    try { if (src) { src.stop(); src.disconnect(); } } catch (e) { /* */ }
    src = null;
    if (release && LOWMEM) buf = null;   // スマホは遊んでいる間は持たない
    try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch (e) { /* */ }
  }, FADE_OUT * 1000 + 150);
}

// 押した時: その押した中で音の台を作って起こす(iOS は押した中でないと起きない)。
// 12/2 前は最初の1回で聞くのをやめていたので、裏から戻った・電話などで音の台が止まった後は二度と起きなかった。押すたびに、止まっていれば起こす。
function unlock() {
  if (OFF) return;
  unlocked = true;
  if (ensureCtx() && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* */ } }
  tick();
}
if (!OFF) for (const ev of ['pointerdown', 'touchend', 'mousedown', 'keydown', 'click']) document.addEventListener(ev, unlock, true);
// 12/2 起動したらすぐ鳴らしてみる: アプリ版(押さなくても鳴らせる作り)ではここで鳴り始める。ブラウザで止められていれば、最初に押した時に鳴る。
//   曲も先に読んでおく(前は押してから読み始めたので、スマホでは解くのに数秒かかり、その間にタイトルを離れると鳴らなかった)。
function tryAutoStart() {
  if (OFF || unlocked) return;
  if (!ensureCtx()) return;
  load();
  resumeSoon().then(() => { if (!unlocked && ctx && ctx.state === 'running') { unlocked = true; tick(); } });
}
if (!OFF) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tryAutoStart); else tryAutoStart(); }

// タイトルにいるかを見る: タイトルが出たら「タイトルの流れ」に入り、遊び始めたら(メニューが全部閉じた・読み込みの画面が出た)抜ける
let lastVol = -1, lastWake = 0;
function tick() {
  if (OFF) return;
  if (vis('title')) inFlow = true;
  const app = window.__app;
  const gameOn = vis('loadScreen') || (app && app.overlay === false) || vis('panel') || vis('result');
  if (gameOn) inFlow = false;
  const want = unlocked && !hidden && inFlow && MENUS.some(vis);
  if (want && !playing) startPlay();
  else if (!want && playing) stopPlay(true);
  // 12/2 鳴らしているはずなのに音の台が止まっている(裏から戻った・iOS の割り込み)時は、1 秒おきに起こし直す
  else if (want && playing && ctx && ctx.state !== 'running' && Date.now() - lastWake > 1000) { lastWake = Date.now(); resumeSoon(); }
  // 12/2 鳴らしているのに音の元が無い(読み込みの途中で止まった等)時は作り直す
  if (want && playing && !starting && buf && !src) { playing = false; startPlay(); }
  // 音量・「音」の切り替えの変更に合わせる
  if (playing && ctx && src) { const v = target(); if (Math.abs(v - lastVol) > 0.005) { lastVol = v; const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(v, t + 0.25); } }
  else lastVol = -1;
  // アプリが裏へ回った知らせ(main.js の __bgAudio。Android の MainActivity からも呼ばれる)に乗る
  if (typeof window.__bgAudio === 'function' && !window.__bgAudio.__bgm) {
    const prev = window.__bgAudio;
    const w = (h) => { try { prev(h); } finally { onHide(!!h); } }; w.__bgm = true; window.__bgAudio = w;
  }
}
function onHide(h) {
  hidden = h;
  if (!ctx) return;
  if (h) { try { ctx.suspend(); } catch (e) { /* */ } }
  else if (playing) { try { ctx.resume(); } catch (e) { /* */ } }
  tick();
}
document.addEventListener('visibilitychange', () => onHide(document.visibilityState === 'hidden'));
addEventListener('pagehide', () => onHide(true));
addEventListener('pageshow', () => { if (document.visibilityState !== 'hidden') onHide(false); });   // 12/2 戻る/進むで戻った時に「裏にいる」のまま残らないように
document.addEventListener('resume', () => { if (document.visibilityState !== 'hidden') onHide(false); });   // Capacitor の表に戻った知らせ
if (!OFF) setInterval(tick, 250);
// 12/6 audiofix1214 割り込み(通知・電話・Siri)の後に、鳴らしているはずの BGM の音の台が止まっていれば起こす(iOS の AppDelegate → window.__bpAudioKick から)。
//   「音」「BGM」が切り・タイトルの外・裏にいる時は playing でないか hidden なので何もしない
function wake() {
  if (OFF || !ctx || !playing || hidden || ctx.state === 'running' || ctx.state === 'closed') return;
  lastWake = Date.now(); resumeSoon();
}
window.__titleBgm = { get playing() { return playing; }, get loaded() { return !!buf; }, get ctxState() { return ctx ? ctx.state : null; }, get gain() { return gain ? gain.gain.value : 0; }, tick, wake };
// 12/6 audiofix1214 まだ試合を始めていない(audio.js の音の台が無い)間は、ここで __bpAudioKick を用意する(audio.js が後で上書きし、その中からも wake を呼ぶ)
if (!OFF && typeof window.__bpAudioKick !== 'function') {
  window.__bpAudioKick = () => { wake(); try { const g = window.__gachaSfx; if (g && g.wake) g.wake(); } catch (e) { /* */ } };
}
