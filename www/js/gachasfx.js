// 12/1 ガチャの演出の音(持ち主 9:35「音も評判の良いガチャの奴を作ってください」)。
// 素材は 効果音ラボ(soundeffect-lab.info。商用無料・アプリへの組み込み可・クレジット任意)の mp3 を audio/gacha/ に置いた物(出典は CREDITS.md)。
//   打球・捕球・歓声だけは前から入っている音(audio/sfx・audio/amb)。自分で作った合成音は使わない。
// 読み込み: audio/manifest.json の "gacha" の組。起動時の sound.init は読まない(記憶を食わない)。ガチャを開いた時に 1 回だけ読む(全部で 約 0.6MB)。
// 鳴らし方: ゲームの音(window.__app.sound)が始まっていれば、その効果音の道(sfxBus → 全体の音量 → リミッター)へ流す。
//   まだ始まっていない時(タイトルからガチャを開いた時)は、ここで小さな AudioContext を作って鳴らす。
//   どちらも 全体の音量(r4walk.vol.all)× 効果音の音量(r4walk.vol.sfx)と「音」の入・切(sound.enabled)に従う。BGM の設定ができたら g() に足す。
const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
const OFF = Q.has('mute') || Q.has('shot');
const app = () => window.__app || null;
const main = () => { const a = app(); return a && a.sound ? a.sound : null; };
let man = null, loading = null, own = null, ownGain = null;
const bufs = new WeakMap();   // ctx → { key: AudioBuffer }
const raw = {};                // key → ArrayBuffer(解く前。ctx ごとに解き直す)
export const log = [];         // 試験用(鳴らした順)

function enabled() { const s = main(); return !OFF && !(s && s.enabled === false); }
function lv(k, d) {
  const s = main(); if (s && s.levels && typeof s.levels[k] === 'number') return s.levels[k];
  try { const v = JSON.parse(localStorage.getItem('r4walk.vol.' + k)); if (typeof v === 'number') return v / 100; } catch (e) { /* 既定 */ }
  return d;
}
// 鳴らす先: ゲームの音が始まっていればそれ、無ければ自前
function out() {
  const s = main();
  if (s && s.ctx && s.sfxBus && s.ctx.state !== 'closed') return { ctx: s.ctx, dest: s.sfxBus, gain: 1 };   // 音量はゲームの側の道で掛かる
  if (!own) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { own = new AC(); ownGain = own.createGain(); ownGain.connect(own.destination); } catch (e) { own = null; return null; }
  }
  ownGain.gain.value = lv('all', 0.8) * lv('sfx', 1);
  return { ctx: own, dest: ownGain, gain: 1 };
}
// 押した時(ユーザーの操作の中)に呼ぶ: 止まっている AudioContext を起こす
export function unlock() {
  const o = out(); if (!o) return;
  try { if (o.ctx.state !== 'running' && o.ctx.state !== 'closed') o.ctx.resume(); } catch (e) { /* */ }   // 12/5 audioresume1205 iOS の 'interrupted' も起こす
  decodeAll(o.ctx);
}
// 12/6 audiofix1214 割り込み(通知・電話・Siri)の後に、自前の音の台が止まったままなら起こす(押していない時。window.__bpAudioKick から)。
//   「音」が切りの時・画面が隠れている時は起こさない。ゲームの音の台は audio.js の kick が起こす
export function wake() {
  if (!own || !enabled() || own.state === 'running' || own.state === 'closed') return;
  try { if (document.visibilityState === 'hidden') return; } catch (e) { /* */ }
  try { const p = own.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ }
}
export function preload() {
  if (loading || OFF) return loading;
  loading = (async () => {
    try { man = (await (await fetch('audio/manifest.json', { cache: 'no-cache' })).json()).gacha || null; } catch (e) { man = null; }
    if (!man) return;
    await Promise.all(Object.entries(man).filter(([k, u]) => k[0] !== '_' && typeof u === 'string').map(async ([k, u]) => {
      try { const r = await fetch(u); if (r.ok) raw[k] = await r.arrayBuffer(); } catch (e) { /* 無くても演出は進む */ }
    }));
    const s = main(); if (s && s.ctx) decodeAll(s.ctx);
    const o = out(); if (o) decodeAll(o.ctx);   // まだ押していなくても解いておく(1 回目の音が抜けないように)
  })();
  return loading;
}
function decodeAll(ctx) {
  if (!ctx) return;
  const B = bufs.get(ctx) || {}; bufs.set(ctx, B);
  for (const k of Object.keys(raw)) {
    if (B[k] || B['_' + k]) continue; B['_' + k] = 1;
    try {
      const p = ctx.decodeAudioData(raw[k].slice(0), (b) => { B[k] = b; }, () => { /* 解けない */ });
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* */ }
  }
}
// key を鳴らす。{ gain, rate, at(秒後) }
export function play(key, o = {}) {
  log.push({ key, t: Math.round(performance.now()) });
  if (log.length > 200) log.shift();
  if (!enabled()) return null;
  let O = out(); if (!O) return null;
  let B = bufs.get(O.ctx);
  if (!B || !B[key]) {   // ゲームの音が後から始まった時: その道ではまだ解けていない → 解きながら、今回は自前の道で鳴らす
    decodeAll(O.ctx);
    const ob = own && bufs.get(own); if (!ob || !ob[key]) return null;
    ownGain.gain.value = lv('all', 0.8) * lv('sfx', 1); O = { ctx: own, dest: ownGain, gain: 1 }; B = ob;
    try { if (own.state !== 'running' && own.state !== 'closed') own.resume(); } catch (e) { /* */ }   // 12/5 audioresume1205
  }
  try {
    const c = O.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = B[key]; s.playbackRate.value = o.rate || 1; g.gain.value = (o.gain ?? 1) * O.gain;
    s.connect(g); g.connect(O.dest); s.start(c.currentTime + (o.at || 0));
    return s;
  } catch (e) { return null; }
}
const ORD = ['N', 'R', 'SR', 'SSR', 'ST'];
// 場面ごとの組み合わせ(gear.js・gacha3d.js から)
export const fx = {
  lights: () => play('lights', { gain: 0.8 }),
  charge: (many) => { play('charge', { gain: 0.75 }); if (many) play('roll', { gain: 0.55, at: 0.1 }); },
  launch: () => play('bat', { gain: 1.0 }),
  promo: (i) => play('promo', { gain: 0.8, rate: 1 + 0.06 * (i || 0) }),   // 上がるたびに少しずつ高く
  catchBall: () => play('catch', { gain: 1.1 }),
  burst: (t) => {
    const i = ORD.indexOf(t);
    if (i <= 1) { play('burst_n', { gain: i ? 0.85 : 0.7 }); return; }
    if (i === 2) { play('burst_sr', { gain: 0.9 }); play('sparkle', { gain: 0.7, at: 0.12 }); return; }
    // SSR・球場: きらびやかなファンファーレ(ジャジャーン + ラッパ + しゃらーん + 歓声)
    if (i === 4) play('jajan', { gain: 0.9 });
    play('fanfare', { gain: 1.0, at: i === 4 ? 0.35 : 0 }); play('shine', { gain: 0.75, at: 0.05 }); play('cheer', { gain: 0.6, at: 0.15 });
    if (i === 4) play('cymbal', { gain: 0.5, at: 0.3 });
  },
  flip: (t) => { const i = ORD.indexOf(t); play('flip', { gain: 0.8 }); if (i >= 2) play(i >= 3 ? 'sparkle' : 'flip_hi', { gain: i >= 3 ? 0.9 : 0.6, at: 0.06 }); },
  newItem: () => play('new', { gain: 0.55, at: 0.18 }),
  jingle: (top) => play(ORD.indexOf(top) >= 2 ? 'jingle_hi' : 'jingle', { gain: 0.75 }),
  stadium: () => { play('jajan', { gain: 0.9 }); play('fanfare', { gain: 1.0, at: 0.4 }); play('shine', { gain: 0.7, at: 0.2 }); play('cheer', { gain: 0.7, at: 0.3 }); },
};
export const ready = () => { const O = out(); const B = O && bufs.get(O.ctx); return !!B && Object.keys(raw).every((k) => B[k]); };
try { window.__gachaSfx = { preload, unlock, play, fx, log, ready, wake }; } catch (e) { /* */ }
