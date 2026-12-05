// 11/29 ほかの人とのやり取り(持ち主「無限にコミュニケーション取れる感じで 殴ったりしたら警備員が来て追っかけまわされて 捕まったら裏口に移動みたいな感じで罰金とか」
//   「入れなくなるのはちょっとだけにして 1分くらいとか」「オンラインの人が試合に干渉しても…」(グラウンドに入った人を警備員が追う。試合は止めない))。
// docs/アプリ化の引き継ぎ.md の「11/29 球場ごとのチャット・身ぶり・警備員」
//  - 身ぶりの輪: ほかの人の選手を押す(PC はクリック・R キー・画面の 🤝)と、相手の上に小さな輪のメニュー。ハイタッチ・肩を組む・拍手・指さし・お辞儀・ガッツポーズ・一緒に応援・殴る・手を振る。
//    送るのは online.js の行の e(身ぶりの番号)・eq(送った印)・o(相手の uid)。相手の画面でも同じ動き(online.js の poseEmote)。自分に向けられた身ぶりには「返す」の札。
//  - 殴る: 両手で突き飛ばす形(血や痛い表現は無い)。押された人は少しよろけるだけで罰は無い。殴った人の所へ警備員(紺の制服・帽子)が笛を鳴らして駆けつけ、追いかける。
//    警備員は人より少し速い(見えている間 9.4 m/s、走る人は 9.0)が、10 秒走ると 3 秒息が切れる。壁・段の陰で見えなくなって 7 秒たつと見失う。
//    捕まると暗転して、その球場の関係者入口(仕事の受付の前)へ。罰金はゲームの中のお金(1 回目 1,000 円・2 回目 3,000 円・3 回目 5,000 円・4 回目から 10,000 円。持っている分まで)。
//    入場できない時間は 1 回目 0 秒・2 回目 30 秒・3 回目から 60 秒(持ち主「1分くらい」)。回数は 24 時間で戻る。
//  - グラウンドへの立ち入り: 11/29 夜から警備員は出さない(持ち主「殴った時だけでいい」。?fieldguard=1 で前の形)。乱入して打球を捕るのは前からのまま。
//  - 追われている間は online.js の行に j: 1。ほかの人の画面では、その人の後ろに警備員を描く(各端末で)。
//  - 客席でファウルボールを捕った時(freeplay.js の試合のファウル)、ボール袋に 球場・回・飛んだ距離を足して残し、周りへ「ボールを掲げる」身ぶり(e=9)で知らせる。
//  ?nosocial=1 で入れない。試験は window.__social。
import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const K_G = 'r4walk.guard.v1';
// 11/29 夜 持ち主「警備員が速すぎすぐつかまります」「無茶苦茶弱くしてください」「罰金と、締め出しが最大15秒くらいにして」:
//   罰金は 500・1,000・2,000・3,000 円(3,000 円で頭打ち)、締め出しは 0・5・10・15 秒(15 秒で頭打ち)。盗んだ時は品の代金を足す。
//   警備員は見えている間 6.2 m/s(走る人 9.0 m/s より遅い。歩く 4.3 m/s よりは速い)、6 秒走ると 3 秒 4.2 m/s(歩く人より遅い)。
//   見えない 3.5 秒で見失う・25 秒追っても捕まらなければあきらめる。1 m の中に合わせて 1 秒いないと捕まらない(つかまれそうになったら逃げられる)。
//   ブラウザ版はバットで叩く・ボールを当てる・殴るで 2.5 秒(ボールは 1.8 秒)よろけて止まり、3 回でのびて帰る(js/mischief.js)。アプリ版(noPunch)は反撃なし。
const FINES = [500, 1000, 2000, 3000], BANS = [0, 5, 10, 15];
const ROLE = {
  guard: { run: 6.2, tired: 4.2, search: 3.8, sprint: 6, rest: 3, lose: 3.5, giveup: 25, ko: 3 },
  clerk: { run: 5.4, tired: 4.0, search: 3.5, sprint: 5, rest: 3, lose: 3.0, giveup: 9, ko: 3 },   // 11/29 夜 持ち主「3回警備員は叩いたら逃げ切れるように」: 警備員も店員も 3 回で のびる
};
const CATCH_R = 1.0, GRAB_S = 1.0;
const FIELD_GUARD = params.has('fieldguard');   // 11/29 夜 グラウンドに入っただけでは警備員を出さない(?fieldguard=1 で前の形)
const NOPUNCH = (() => { try { return /[?&]nopunch=1/.test(location.search) || !!(window.IPPOME_APP && window.IPPOME_APP.noPunch); } catch (e) { return false; } })();
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const O = () => window.__online || null;
const app = () => window.__app || null;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const yen = (n) => `${Math.round(n).toLocaleString('ja-JP')}円`;
const GUARD_LOOK = { glove: 0xe0ac84, stitch: 0xe0ac84, pat: null, patId: 0, frame: 'basic', title: '', gearRar: '',
  uni: { jersey: 0x1c2a52, pants: 0x18213f, under: 0x111a33, sock: 0x111111, belt: 0x0a0a0a, pipe: 0xd9b84a } };   // 紺の制服・帽子・金の縁取り
const CLERK_LOOK = { ...GUARD_LOOK, uni: { jersey: 0xf4f4f0, pants: 0x2a2a2a, under: 0xe8c4a0, sock: 0x222222, belt: 0x222222, pipe: 0xd2462e } };   // 売店の店員(白い上着・赤い縁)
// のびた・よろけた時に頭の上で回る星(血・けがの表現は無い)
let STAR_TEX = null;
function starTex() {
  if (STAR_TEX) return STAR_TEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  g.translate(32, 32); g.fillStyle = '#ffd23a'; g.strokeStyle = '#7a5200'; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 26, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  STAR_TEX = new THREE.CanvasTexture(cv); STAR_TEX.colorSpace = THREE.SRGBColorSpace; return STAR_TEX;
}

// ---------------------------------------------------------------- 音(笛と無線は手元で作る。客のざわめきは前からの音)
function ctx() { const S = app() && app().sound; return S && S.ctx && S.enabled !== false ? S : null; }
function whistle(gain = 0.25) {
  const S = ctx(); if (!S) return; const c = S.ctx, t0 = c.currentTime;
  for (const [st, len] of [[0, 0.32], [0.42, 0.55]]) {   // ピッ、ピーッ(震える笛)
    const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = 2950; lfo.frequency.value = 28; lg.gain.value = 160; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0, t0 + st); g.gain.linearRampToValueAtTime(gain, t0 + st + 0.02); g.gain.setValueAtTime(gain, t0 + st + len - 0.05); g.gain.linearRampToValueAtTime(0, t0 + st + len);
    o.connect(g); g.connect(S.sfxBus || c.destination); o.start(t0 + st); lfo.start(t0 + st); o.stop(t0 + st + len + 0.05); lfo.stop(t0 + st + len + 0.05);
  }
}
function radio(gain = 0.12) {   // 無線の「ザッ」(短い雑音を 2 回)
  const S = ctx(); if (!S) return; const c = S.ctx, t0 = c.currentTime;
  const n = c.createBuffer(1, Math.floor(c.sampleRate * 0.18), c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  for (const st of [0, 1.6]) { const s = c.createBufferSource(); s.buffer = n; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; const g = c.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(S.sfxBus || c.destination); s.start(t0 + st); }
}
// 11/29 夜 持ち主「殴った時にポンって音無くして ボコって音はあっていい」: 前は高さの下がる正弦波(140→55 Hz)で「ポン」と鳴っていた。
//   低く濁った雑音の一撃(400 Hz より下だけ・0.09 秒)+ ごく短い低い胴鳴り(70→40 Hz・0.07 秒)で「ボコッ」に
let _bokoBuf = null;
function thud(gain = 0.35) {
  const S = ctx(); if (!S) return; const c = S.ctx, t0 = c.currentTime, out = S.sfxBus || c.destination;
  if (!_bokoBuf || _bokoBuf.sampleRate !== c.sampleRate) { const n = Math.floor(c.sampleRate * 0.12); _bokoBuf = c.createBuffer(1, n, c.sampleRate); const d = _bokoBuf.getChannelData(0); for (let i = 0; i < n; i++) { const k = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3); } }
  const s = c.createBufferSource(); s.buffer = _bokoBuf; s.playbackRate.value = 0.85 + Math.random() * 0.2;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 1.2;
  const g = c.createGain(); g.gain.setValueAtTime(gain * 2.2, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
  s.connect(f); f.connect(g); g.connect(out); s.start(t0); s.stop(t0 + 0.13);
  const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(70, t0); o.frequency.exponentialRampToValueAtTime(40, t0 + 0.07);
  og.gain.setValueAtTime(gain * 0.5, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07); o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 0.08);
}
function amb(key, gain = 0.8) { const S = ctx(); if (!S || !S.pick) return; const u = S.pick('amb', key); if (u) S.play(u, { gain, bus: S.ambBus, always: true }); }

// 観戦の試合の最中に、その位置がグラウンド(フェンスの中)か(watch.js の intrOnField と同じ決まり)
function onField(p) {
  const A = app(); if (!A || p.y > 1.6 || p.y < -1) return false;
  const r = Math.hypot(p.x, p.z), ang = Math.atan2(p.x, -p.z) * 180 / Math.PI;
  if (Math.abs(ang) <= 45) { const f = A.fenceDist ? A.fenceDist(ang) : 100; return r <= f + 0.5; }
  return Math.abs(ang) < 135 ? r < 42 : r < 20;
}
const gameOn = () => { const A = app(), W = A && A.watch; return !!(W && W.on && W.d && W.d.g && !W.d.g.over); };

class Social {
  constructor() {
    this.G = null;            // 自分を追う警備員
    this.others = new Map();  // ほかの人を追う警備員(見た目だけ) uid → { F, pos, yaw, t, gone }
    this.ring = null; this.fieldT = 0; this.paT = {}; this.myBub = null; this.ban = 0; this.push = null;
    this.rec = Object.assign({ n: 0, last: 0, paid: 0 }, LS.get(K_G, {}));
    if (Date.now() - (this.rec.last || 0) > 86400000) this.rec.n = 0;
    this.css(); this.ui();
    addEventListener('keydown', (e) => this.onKey(e), true);
    addEventListener('pointerdown', (e) => { this.pd = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
    addEventListener('pointerup', (e) => this.onTap(e), true);
    let lastT = performance.now();
    const loop = () => { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { this.tick(dt); } catch (er) { if (!this._warned) { this._warned = true; console.warn('social', er); } } };
    requestAnimationFrame(loop);
  }
  get chased() { return !!(this.G && this.G.state !== 'leave' && this.G.state !== 'ko'); }
  chaseText() {
    const G = this.G; if (!G) return '';
    const who = G.role === 'clerk' ? '店員' : '警備員';
    if (G.grab > 0.05) return `${who}につかまれそう! 走って振りほどけ`;
    if (G.stun > 0) return `${who}がよろけている! いまのうちに逃げよう`;
    return NOPUNCH ? `${who}に追われ中 ・ 走って逃げよう` : `${who}に追われ中 ・ 走って逃げる / ${IS_TOUCH ? '「反撃」' : 'F'}で反撃(${G.hits || 0}/${ROLE[G.role].ko})`;
  }
  active() { const o = O(); return !!(o && o.inst && o.inst.active); }
  // ---------------------------------------------------------- 画面
  css() {
    const st = document.createElement('style'); st.id = 'socCss';
    st.textContent = `
#socRing{position:fixed;z-index:40;width:0;height:0;pointer-events:none}
#socRing.hide{display:none}
#socRing .c{position:absolute;left:0;top:0;transform:translate(-50%,-50%);background:rgba(8,20,44,.88);color:#fff;border:2px solid rgba(255,255,255,.7);border-radius:16px;padding:4px 10px;font:800 12px/16px "Hiragino Sans","Yu Gothic",sans-serif;white-space:nowrap;pointer-events:auto}
#socRing button{position:absolute;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;border:2px solid rgba(255,255,255,.85);background:rgba(10,22,48,.86);color:#fff;font:22px/1 sans-serif;cursor:pointer;pointer-events:auto;box-shadow:0 3px 10px rgba(0,0,0,.4);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0}
#socRing button small{font:800 8.5px/1 "Hiragino Sans","Yu Gothic",sans-serif;white-space:nowrap}
#socRing button.pu{background:rgba(110,22,22,.9)}
#socRing button:disabled{opacity:.35;cursor:default}
#socToast{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:39;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
#socToast div{background:rgba(8,20,44,.86);color:#fff;border-radius:12px;padding:6px 12px;font:700 13.5px/1.4 "Hiragino Sans","Yu Gothic",sans-serif;display:flex;gap:10px;align-items:center;pointer-events:auto;border:1.5px solid rgba(255,255,255,.4)}
#socToast div.r{background:rgba(20,30,40,.82);border-color:#7fd4ff;font-size:12.5px}
#socToast div.r b{color:#7fd4ff}
#socToast div.w{background:rgba(110,22,22,.9);border-color:#ffb3b3}
#socToast button{height:30px;padding:0 12px;border-radius:15px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 12.5px sans-serif;cursor:pointer}
#socFade{position:fixed;inset:0;z-index:60;background:#000;opacity:0;pointer-events:none;transition:opacity .6s}
#socFade.on{opacity:1;pointer-events:auto}
#socCard{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:61;width:min(360px,calc(100vw - 32px));background:#0d1a33;color:#fff;border:2px solid #d9b84a;border-radius:16px;padding:16px;font:600 14px/1.6 "Hiragino Sans","Yu Gothic",sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#socCard.hide{display:none}
#socCard h3{margin:0 0 6px;font:900 18px/1.4 "Hiragino Sans","Yu Gothic",sans-serif;color:#ffd65a}
#socCard .fine{font:900 22px/1.5 sans-serif;color:#ff8a8a}
#socCard small{display:block;color:#b9c8e6;font-size:11.5px;margin-top:6px}
#socCard button{margin-top:10px;height:40px;width:100%;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 15px sans-serif;cursor:pointer}
#socCard button:disabled{background:#56627a;color:#c8d0dc}
#socChase{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:38;background:rgba(110,22,22,.9);color:#fff;border-radius:14px;padding:4px 14px;font:900 13px/20px "Hiragino Sans","Yu Gothic",sans-serif;border:1.5px solid #ffb3b3;pointer-events:none}
#socChase.hide{display:none}
#socChase.w{background:rgba(200,40,20,.95);animation:socBlink .35s infinite alternate}
@keyframes socBlink{to{transform:translateX(-50%) scale(1.06)}}
body.replayOn #socRing,body.photo #socRing,body.replayOn #socChase{display:none!important}
`;
    document.head.appendChild(st);
  }
  ui() {
    const mk = (id, cls, html) => { const e = document.createElement('div'); e.id = id; if (cls) e.className = cls; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
    this.elRing = mk('socRing', 'hide'); this.elToast = mk('socToast'); this.elFade = mk('socFade');
    this.elCard = mk('socCard', 'hide', '<h3></h3><div class="b"></div><div class="fine"></div><small></small><button type="button">わかった</button>');
    this.elChase = mk('socChase', 'hide', '警備員に追われ中');
    for (const el of [this.elRing, this.elToast, this.elCard]) { el.addEventListener('pointerdown', (e) => e.stopPropagation()); el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('mousedown', (e) => e.stopPropagation()); }
    this.elCard.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); if (this.ban <= 0) this.elCard.classList.add('hide'); });
    this.elRing.addEventListener('click', (e) => {
      e.stopPropagation(); const b = e.target.closest('button'); if (!b || b.disabled) return;
      const R = this.ring; this.closeRing();
      if (b.dataset.e === 'wave') { if (O().inst.waveHand()) this.selfBub('👋'); return; }
      this.doEmote(+b.dataset.e, R && R.uid);
    });
    // 画面の右の「近くに n 人」の並びに 🤝 を足す
    const addBtn = () => {
      const onl = document.getElementById('onl'); if (!onl) { setTimeout(addBtn, 500); return; }
      const b = document.createElement('button'); b.className = 'ob'; b.type = 'button'; b.dataset.o = 'soc'; b.setAttribute('aria-label', '身ぶり'); b.innerHTML = '🤝' + (IS_TOUCH ? '' : '<small>R</small>');
      b.addEventListener('click', (e) => { e.stopPropagation(); this.openRing(this.nearest(8)); });
      const msg = onl.querySelector('.msg'); onl.insertBefore(b, msg);
    };
    addBtn();
  }
  toast(html, cls, ms = 3200, btn) {
    const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html;
    if (btn) { const b = document.createElement('button'); b.type = 'button'; b.textContent = btn.t; b.addEventListener('click', (e) => { e.stopPropagation(); btn.run(); d.remove(); }); d.appendChild(b); }
    this.elToast.appendChild(d); while (this.elToast.children.length > 3) this.elToast.firstChild.remove();
    setTimeout(() => d.remove(), ms); return d;
  }
  esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // ---------------------------------------------------------- 身ぶりの輪
  shown() { const o = O(); return o && o.inst ? o.inst.shown.filter((p) => p.F && p.F.root.visible) : []; }
  nearest(maxD) { let best = null; for (const p of this.shown()) if (p.dist <= maxD && (!best || p.dist < best.dist)) best = p; return best; }
  screenOf(p) {
    const A = app(), cam = A.camera || (A.scene && A.scene.userData.camera); if (!cam) return null;
    const v = V(p.pos.x, p.pos.y + 1.9, p.pos.z).project(cam); if (v.z > 1) return null;
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  onTap(e) {
    const pd = this.pd; this.pd = null;
    if (!pd || !this.active() || (app() && app().overlay)) return;
    if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 12 || performance.now() - pd.t > 400) return;
    if (e.target && e.target.closest && e.target.closest('button,input,#chat,#onl,#socRing,#socToast,#socCard,.opt,#panel')) return;
    if (document.pointerLockElement) return;   // PC で見回し中(マウスを捕まえている)は R キーで
    let best = null, bd = 56;
    for (const p of this.shown()) { const s = this.screenOf(p); if (!s) continue; const d = Math.hypot(s.x - e.clientX, (s.y + 30) - e.clientY); if (d < bd) { bd = d; best = p; } }
    if (best) this.openRing(best);
  }
  openRing(p) {
    const o = O(); if (!o || !this.active()) return;
    const E = o.EMOTES, el = this.elRing; el.innerHTML = '';
    let c = p ? this.screenOf(p) : null; if (!c) c = { x: innerWidth / 2, y: innerHeight * 0.45 };
    const R = IS_TOUCH ? 86 : 96; c.x = Math.max(R + 32, Math.min(innerWidth - R - 32, c.x)); c.y = Math.max(R + 32, Math.min(innerHeight - R - 32, c.y));
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    const lab = document.createElement('div'); lab.className = 'c'; lab.textContent = p ? `${o.cleanName(p.d.n)} に` : '身ぶり'; el.appendChild(lab);
    const items = [...E.map((x, idx) => (x && !x.hidden ? { idx, icon: x.i, t: x.t, k: x.k, tgt: x.tgt, near: x.near } : null)).filter(Boolean), { idx: 'wave', icon: '👋', t: '手を振る' }];
    items.forEach((it, k) => {
      const a = -Math.PI / 2 + k * Math.PI * 2 / items.length, b = document.createElement('button'); b.type = 'button'; b.dataset.e = it.idx;
      b.style.left = Math.cos(a) * R + 'px'; b.style.top = Math.sin(a) * R + 'px';
      b.innerHTML = `${it.icon}<small>${it.t}</small>`;
      if (it.k === 'punch') b.classList.add('pu');
      if (it.tgt && (!p || p.dist > it.near)) { b.disabled = true; b.title = p ? 'もっと近づいて' : '相手を選んで'; }
      el.appendChild(b);
    });
    el.classList.remove('hide'); this.ring = { uid: p ? p.uid : null, t: performance.now() };
  }
  closeRing() { this.elRing.classList.add('hide'); this.ring = null; }
  doEmote(e, uid) {
    const o = O(); if (!o) return false; const E = o.EMOTES[e]; if (!E) return false;
    const p = uid ? o.inst.peers.get(uid) : null;
    if (E.tgt && (!p || !(p.dist <= E.near))) { this.toast(p ? 'もっと近づいてから' : '相手を選んでから'); return false; }
    if (!o.emote(e, E.tgt || (p && p.dist < 30) ? uid : '')) return false;
    this.selfBub(E.i);
    const nm = p ? o.cleanName(p.d.n) : '';
    if (E.k === 'punch') {
      thud(); amb('oo', 0.9); this.toast('<b>ざわざわ…</b> 周りの客が振り向いた', 'r', 2500);
      if (p) p.hit = 0.7;
      this.incident('punch', 1.4);
    } else this.toast(`${E.i} ${E.t}${nm ? `(${this.esc(nm)} に)` : ''}`, null, 1800);
    return true;
  }
  // 自分の頭の上の絵文字(自分の選手は動かせないので、印で見せる)
  selfBub(ch) {
    const A = app(); if (!A || !A.scene) return;
    if (this.myBub) { A.scene.remove(this.myBub.sp); this.myBub.sp.material.map.dispose(); this.myBub.sp.material.dispose(); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); g.font = '72px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 70);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, depthWrite: false, transparent: true })); sp.renderOrder = 8; sp.scale.setScalar(0.6);
    A.scene.add(sp); this.myBub = { sp, t: 0 };
  }
  // ---------------------------------------------------------- 受けた身ぶり(online.js から)
  onEmote(p, e, o) {
    const On = O(); if (!On) return; const E = On.EMOTES[e]; if (!E) return;
    if (On.hidden().has(p.uid)) return;
    const nm = this.esc(On.cleanName(p.d.n)), me = o && o === On.uid;
    if (E.k === 'punch') {
      if (me) { this.pushed(p); return; }
      if (p.dist < 30) { amb('oo', 0.6); this.toast(`<b>ざわざわ…</b> ${nm} が人を突き飛ばした`, 'r', 2500); }
      return;
    }
    if (E.k === 'catch') { if (p.dist < 60) { amb('cheer', 0.6); this.toast(`⚾ ${nm} さんがボールをキャッチ!`, null, 2800); } return; }
    // 11/29 夜 js/interfere.js: グラウンドで打球を捕った(本人の試合ではアウト)・客席でホームランボールを捕った(記念ボール)
    if (E.k === 'fcatch') { if (p.dist < 120) { amb('oo', 0.7); this.toast(`⚾ ${nm} さんがグラウンドで打球を捕った`, 'r', 2800); } return; }
    if (E.k === 'ticket') { this.toast(`<b>場内放送</b>「${nm || 'お客'}さんがボールを取る権利を使いました」`, 'r', 3600); try { const S = ctx(); if (S && S.crowd) S.crowd('chime'); } catch (er) { /* 音なし */ } return; }   // 11/29 夜 ほかの人が券を使った
    if (E.k === 'hrcatch') { if (p.dist < 150) { amb('cheer', 0.8); this.toast(`⚾ ${nm} さんがホームランボールをキャッチ!`, null, 3000); } return; }
    if (me) this.toast(`${E.i} ${nm} さんから ${E.t}`, null, 4200, { t: `${E.i} 返す`, run: () => this.doEmote(e, p.uid) });
  }
  pushed(p) {   // 押された: 少しよろける(罰は無い)
    const A = app(); if (!A || !A.player) return;
    const me = A.player.pos, dx = me.x - p.pos.x, dz = me.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    this.push = { x: dx / d, z: dz / d, t: 0 };
    thud(0.45); amb('oo', 0.7);
    this.toast(`${this.esc(O().cleanName(p.d.n))} に押された!`, 'w', 2600);
  }
  // ---------------------------------------------------------- 警備員(自分を追う)
  // 11/29 夜 持ち主「各球場に限られた警備員を配置して、殴っているところを見られたら追ってくる 見られてないなら無反応」:
  //   殴った・奪った その時に、巡回の警備員の目(向き ±65 度・28 m・柱やスタンドで遮られない。4 m の中は向きに関係なく気づく)に入っていたら、その警備員だけが追う。
  //   見られていなければ何も起きない(罰金も無い)。why = 'theft' の時は店員の「泥棒!」を聞いた警備員(35 m の中)が来る
  incident(why, delay = 0) {
    if (this.G && this.G.state !== 'leave' && this.G.state !== 'ko') { this.G.boost = Math.min(0.6, (this.G.boost || 0) + 0.3); this.G.seenT = 0; return; }
    if (this._incT) return;   // 呼ぶ途中(同じ時に 2 人来ない)
    if (why === 'field' && !FIELD_GUARD) return;
    const P = this.whoSees(why === 'theft' ? 35 : 0);
    this.lastIncident = { why, seen: !!P, t: Date.now(), by: P ? P.i : -1 };
    if (!P) return;   // 見られていない: 無反応
    P.alert = 1.6; this.bang(P);
    this._incT = setTimeout(() => { this._incT = null; if (this.G && this.G.state !== 'leave' && this.G.state !== 'ko') return; this.chaseFrom(P, why); }, Math.max(0.5, delay) * 1000);
  }
  // ---------------------------------------------------------- 巡回の警備員(球場ごとに決まった数・持ち場を歩く)
  patrolCount() { const A = app(), s = A && A.ui && A.ui.app ? A.ui.app.stadium : 'koshien'; return params.has('patroln') ? +params.get('patroln') : ({ koshien: 6, dome: 5, park: 5, ring: 5, railside: 5, bowl: 4, north: 4, roof: 5, bay: 5, shore: 4, grove: 4, canal: 5 }[s] || 5); }
  buildPatrol() {
    const A = app(); if (!A || !A.scene || !A.WARPS || params.has('nopatrol')) return;
    const m = A.ui && A.ui.app ? A.ui.app.mode : null; if (!/^(walk|sit|fprest)$/.test(m || '') || !document.body.classList.contains('playing')) return;
    const st = A.ui.app.stadium || 'koshien'; if (this.patrolFor === st && this.patrol && this.patrol.length) return;
    for (const p of this.patrol || []) this.dropFigure(p.F); this.patrol = []; this.patrolFor = st;
    const cand = [];
    for (const w of A.WARPS) { if (!/^(concourse|gate|infield|alps|outfield|upper)/.test(w.k || '')) continue; const y = A.groundAt(w.at[0], w.at[1], w.fromY || 60); if (y != null) cand.push(V(w.at[0], y, w.at[1])); }
    if (!cand.length) return;
    const N = Math.min(this.patrolCount(), cand.length), posts = [cand[0]];
    while (posts.length < N) { let best = null, bd = -1; for (const c of cand) { const d = Math.min(...posts.map((q) => q.distanceTo(c))); if (d > bd) { bd = d; best = c; } } if (!best || bd < 4) break; posts.push(best); }
    posts.forEach((post, i) => { const F = this.makeFigure(); if (!F) return; A.scene.add(F.root); const pos = post.clone(); F.root.position.copy(pos);
      this.patrol.push({ i, F, post: post.clone(), pos, yaw: Math.random() * 6.28, tgt: null, wait: Math.random() * 2, state: 'patrol', ph: 0, alert: 0, busy: false }); });
  }
  spots(P, me, hear = 0) {   // 巡回の警備員の目(追う時の sees とは別)
    const d = P.pos.distanceTo(me); if (hear && d <= hear) return true;
    if (d > 28 || Math.abs(me.y - P.pos.y) > 8) return false;
    if (d > 4) { const a = Math.atan2(-(me.x - P.pos.x), -(me.z - P.pos.z)); if (Math.abs(angDiff(a, P.yaw)) > 1.13) return false; }
    return this.clear(P.pos, me);
  }
  whoSees(hear = 0) {
    const A = app(); if (!A || !A.player) return null; const me = A.player.pos; let best = null, bd = 1e9;
    for (const P of this.patrol || []) { if (P.busy || P.state === 'ko') continue; if (!(this.allSee || this.spots(P, me, hear))) continue; const d = P.pos.distanceTo(me); if (d < bd) { bd = d; best = P; } }
    return best;
  }
  bang(P) {   // 見られた合図: 頭の上に「!」
    const A = app(); if (!A || !A.scene) return;
    if (P.bang) { A.scene.remove(P.bang); P.bang.material.map.dispose(); P.bang.material.dispose(); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(32, 32, 28, 0, 6.29); g.fill(); g.fillStyle = '#8a1a00'; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 32, 35);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.renderOrder = 8; sp.scale.setScalar(0.42);
    A.scene.add(sp); P.bang = sp; P.bangT = 2.2;
  }
  chaseFrom(P, why) {   // 巡回の警備員が追いかける(spawnGuard の形に合わせる)
    const A = app(); if (!A || !A.player) return;
    if (this.G) { if (this.G.state !== 'leave' && this.G.state !== 'ko') return; this.releaseG(this.G); }
    P.busy = true; P.state = 'chase'; P.F.root.visible = true; P.alert = 0;
    this.G = { F: P.F, pos: P.pos, yaw: P.yaw, state: 'run', t: 0, seenT: 0, lastSeen: A.player.pos.clone(), sprint: 0, rest: 0, why, role: 'guard', phase: 0, stuck: 0, boost: 0, sightT: 0, seen: true, grab: 0, stun: 0, hits: 0, kb: null, delay: 0, patrol: P };
    whistle(0.18); this.elChase.textContent = this.chaseText(); this.elChase.classList.remove('hide');
  }
  // 追い終わった警備員: 巡回の警備員なら持ち場へ歩いて戻る(のびた後・捕まえた後も)。その場で作った警備員(店員・試験)は片付ける
  releaseG(G, warp) {
    if (!G) return; this.dropStars(G);
    if (G.patrol) { const P = G.patrol; P.busy = false; P.state = 'return'; P.tgt = null; P.wait = 0; G.F.root.rotation.set(0, G.yaw, 0); P.yaw = G.yaw; if (warp) P.pos.copy(P.post); }
    else this.dropFigure(G.F);
    if (this.G === G) this.G = null;
  }
  stepPatrol(dt) {
    const A = app(); if (!A || !A.player) return;
    this.buildPatrol();
    const m = A.ui && A.ui.app ? A.ui.app.mode : null, show = /^(walk|sit|fprest|drive)$/.test(m || '') && document.body.classList.contains('playing');
    for (const P of this.patrol || []) {
      if (P.bang) { P.bangT -= dt; P.bang.position.set(P.pos.x, P.pos.y + 2.35, P.pos.z); if (P.bangT <= 0) { A.scene.remove(P.bang); P.bang.material.map.dispose(); P.bang.material.dispose(); P.bang = null; } }
      if (P.busy) continue;
      { const dP = P.pos.distanceTo(A.player.pos); P.F.root.visible = show && (!IS_TOUCH || dP < 55); if (!show) continue; if (!P.F.root.visible && !(P.alert > 0) && (P.skip = ((P.skip || 0) + 1) % 4)) continue; }   // 11/29 夜 軽く: スマホは 55 m より遠い警備員は描かず、歩く計算も 4 こまに 1 回
      if (P.alert > 0) { P.alert -= dt; const me = A.player.pos; P.yaw += angDiff(Math.atan2(-(me.x - P.pos.x), -(me.z - P.pos.z)), P.yaw) * Math.min(1, dt * 6); this.poseRun(P.F, 0, 0, P.pos, P.yaw); continue; }
      if (P.state === 'return') P.tgt = P.post;
      if (!P.tgt) { P.wait -= dt; if (P.wait > 0) { this.poseRun(P.F, 0, 0, P.pos, P.yaw); continue; }
        for (let k = 0; k < 6 && !P.tgt; k++) { const a = Math.random() * 6.28, r = 2 + Math.random() * 6, x = P.post.x + Math.sin(a) * r, z = P.post.z + Math.cos(a) * r, y = A.groundAt(x, z, P.post.y + 1.5); if (y == null || Math.abs(y - P.post.y) > 0.8) continue; const c = V(x, y, z); if (this.clear(P.pos, c)) P.tgt = c; }
        if (!P.tgt) { P.wait = 1; continue; } }
      const dx = P.tgt.x - P.pos.x, dz = P.tgt.z - P.pos.z, d = Math.hypot(dx, dz), sp = P.state === 'return' ? 1.8 : 1.2;
      if (d < 0.25) { if (P.state === 'return') P.state = 'patrol'; P.tgt = null; P.wait = 1.5 + Math.random() * 3; continue; }
      const step = Math.min(d, sp * dt), nx = P.pos.x + dx / d * step, nz = P.pos.z + dz / d * step, ny = A.groundAt(nx, nz, P.pos.y + 1.2);
      if (ny == null || Math.abs(ny - P.pos.y) > 0.9) { if (P.state === 'return') { P.pos.copy(P.post); P.state = 'patrol'; } P.tgt = null; P.wait = 1; continue; }
      P.pos.set(nx, ny, nz); P.yaw += angDiff(Math.atan2(-dx, -dz), P.yaw) * Math.min(1, dt * 5); P.ph += dt * 4.5;
      this.poseRun(P.F, P.ph, 0.35, P.pos, P.yaw);
    }
  }
  makeFigure(look) {
    const o = O(); if (!o || !o.buildFigure) return null;
    const F = o.buildFigure(look || GUARD_LOOK);
    // 名札の代わりに「警備」の腕章(黄色の帯)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23a })); band.position.y = -0.1; F.armL.add(band);
    return F;
  }
  spawnGuard(why, role = 'guard', from = null) {
    const A = app(); if (!A || !A.scene) return;
    if (this.G) { if (this.G.state !== 'leave' && this.G.state !== 'ko') return; this.releaseG(this.G, true); }   // 帰る途中・のびている人は片付けて新しい人
    const me = A.player.pos, fwd = A.player.yaw;
    let at = from ? V(from.x, from.y, from.z) : null, alt = null;
    if (at && role === 'clerk') {   // 店員は自分から 3 m より近くに出さない(店の側へ下げる。床が無ければそのまま)
      const dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz);
      if (d < 3) { const k = d > 0.2 ? 3 / d : 0; const nx = d > 0.2 ? me.x + dx * k : me.x + Math.sin(fwd) * 3, nz = d > 0.2 ? me.z + dz * k : me.z + Math.cos(fwd) * 3, ny = A.groundAt(nx, nz, me.y + 2); if (ny != null && Math.abs(ny - me.y) < 1.2 && this.clear(V(nx, ny, nz), me)) at = V(nx, ny, nz); }
    }
    for (const r of from ? [] : [26, 20, 30, 15]) {   // 後ろの方から。人の所まで見通せる(柵・網・壁の向こうでない)所を選ぶ
      for (let k = 0; k < 14 && !at; k++) {
        const a = fwd + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42;
        const x = me.x - Math.sin(a) * r, z = me.z - Math.cos(a) * r, y = A.groundAt(x, z, me.y + 3);
        if (y == null || Math.abs(y - me.y) > 1.5) continue;
        const c = V(x, y, z); if (!alt) alt = c;
        if (this.clear(c, me)) at = c;
      }
      if (at) break;
    }
    at = at || alt;
    if (!at) at = V(me.x + 15, me.y, me.z);
    const F = this.makeFigure(role === 'clerk' ? CLERK_LOOK : GUARD_LOOK); if (!F) return;
    A.scene.add(F.root); F.root.position.copy(at);
    this.G = { F, pos: at, yaw: 0, state: 'run', t: 0, seenT: 0, lastSeen: me.clone(), sprint: 0, rest: 0, why, role, phase: 0, stuck: 0, boost: 0, sightT: 0, seen: true, grab: 0, stun: 0, hits: 0, kb: null, delay: role === 'clerk' ? 1.2 : 0 };   // 店員は「泥棒!」と叫んで 1.2 秒してから追う(逃げる間)
    // 11/29 夜 持ち主「アナウンスがくどいので無くしてください」: 無線の字幕・雑音、場内放送の字幕・チャイムはやめた。来た合図は笛 1 回だけ(店員は「泥棒!」の声の札)
    if (role === 'clerk') { thud(0.2); this.toast('<b>店員</b>「泥棒ーっ!」', 'w', 2200); } else whistle(0.18);
    this.elChase.textContent = this.chaseText(); this.elChase.classList.remove('hide');
  }
  // 11/29 夜 反撃(js/mischief.js から): kind = 'bat' | 'ball' | 'punch'。当たったら true
  hitChaser(kind, from) {
    const G = this.G; if (NOPUNCH || !G || G.state === 'leave' || G.state === 'ko') return false;
    const R = ROLE[G.role] || ROLE.guard;
    G.hits = (G.hits || 0) + 1; G.stun = kind === 'ball' ? 1.8 : 2.5; G.grab = 0; G.sprint = 0; G.rest = 0;
    const A = app(), f = from || A.player.pos, dx = G.pos.x - f.x, dz = G.pos.z - f.z, d = Math.hypot(dx, dz) || 1;
    G.kb = { x: dx / d, z: dz / d, t: 0, len: kind === 'ball' ? 0.5 : 1.1 };
    thud(0.4); if (kind === 'bat') { const S = ctx(); if (S && S.hit) S.hit('solid', 0.5); }
    this.stars(G, 3);
    if (G.hits >= R.ko) {
      G.state = 'ko'; G.koT = 0; this.elChase.classList.add('hide');
      amb('oo', 0.8); this.toast(`${G.role === 'clerk' ? '店員' : '警備員'}がのびた! ・ もう追ってこない`, null, 2600);
      this.lastKO = { role: G.role, t: Date.now() };
      this.owed = 0; if (this._incT) { clearTimeout(this._incT); this._incT = null; }   // のしたら その件はおしまい(後から警備員は来ない・罰金なし)
    } else this.toast(kind === 'ball' ? 'ボールが当たった! よろけている' : kind === 'bat' ? 'ポコッ! よろけている' : 'ドンッ! よろけている', 'r', 1500);
    this.elChase.textContent = this.chaseText();
    return true;
  }
  stars(G, n) {
    this.dropStars(G); const A = app(); if (!A || !A.scene) return;
    const g = new THREE.Group(); for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), depthTest: true, transparent: true })); sp.scale.setScalar(0.34); g.add(sp); }
    A.scene.add(g); G.starG = g;
  }
  dropStars(G) { if (G && G.starG) { const A = app(); if (A && A.scene) A.scene.remove(G.starG); for (const s of G.starG.children) s.material.dispose(); G.starG = null; } }
  stepStars(G, dt) {
    const g = G.starG; if (!g) return;
    G.starA = (G.starA || 0) + dt * 5; const y = G.state === 'ko' ? 0.5 : 2.0;
    g.position.set(G.pos.x, G.pos.y + y, G.pos.z);
    g.children.forEach((s, i) => { const a = G.starA + i * Math.PI * 2 / g.children.length; s.position.set(Math.cos(a) * 0.4, Math.sin(G.starA * 2 + i) * 0.05, Math.sin(a) * 0.4); });
  }
  clear(from, me) {   // 腰と目の高さの 2 本で見通せるか(網や柵の向こうでないか)
    const A = app(); if (!A.bvh) return true;
    for (const [hy, ty] of [[1.6, 1.4], [0.9, 0.9]]) {
      const o = V(from.x, from.y + hy, from.z), t = V(me.x, me.y + ty, me.z), dir = t.clone().sub(o), len = dir.length(); if (len < 0.5) continue; dir.divideScalar(len);
      if (A.bvh.raycastFirst(new THREE.Ray(o, dir), THREE.DoubleSide, 0, len - 0.3)) return false;
    }
    return true;
  }
  sees(G, me) {
    const d = G.pos.distanceTo(me); if (d > 45) return false;
    if (d < 6) return true;   // すぐ近くは物の陰でも気づく
    return this.clear(G.pos, me);
  }
  stepGuard(dt) {
    const G = this.G, A = app(); if (!G) return;
    if (!A || !A.player) return;
    const me = A.player.pos, m = A.ui && A.ui.app ? A.ui.app.mode : null;
    if (G.state !== 'leave' && (!/^(walk|sit|drive|fprest)$/.test(m || '') || !document.body.classList.contains('playing'))) { this.endGuard(false, true); return; }   // 守備・タイトルへ行ったら追うのをやめる(罰なし)
    const R = ROLE[G.role] || ROLE.guard;
    G.t += dt; G.sightT -= dt; this.stepStars(G, dt);
    // のびた: 3.5 秒あおむけで星が回り、起き上がって帰る
    if (G.state === 'ko') {
      G.koT += dt; if (G.kb) this.knock(G, dt);
      G.F.root.position.copy(G.pos); G.F.root.rotation.set(-1.45, G.yaw, 0);
      if (G.koT > 3.5) { G.F.root.rotation.set(0, G.yaw, 0); this.dropStars(G); const a = G.yaw + Math.PI; G.away = V(G.pos.x - Math.sin(a) * 12, G.pos.y, G.pos.z - Math.cos(a) * 12); G.state = 'leave'; G.t = 0; }
      return;
    }
    if (G.delay > 0) { G.delay -= dt; G.yaw = Math.atan2(-(me.x - G.pos.x), -(me.z - G.pos.z)); this.poseRun(G.F, 0, 0, G.pos, G.yaw); return; }
    // よろけている間は止まる(叩かれた向きへ少し下がって、左右に揺れる)
    if (G.stun > 0) {
      G.stun -= dt; if (G.kb) this.knock(G, dt);
      G.F.root.position.copy(G.pos); G.F.root.rotation.set(0, G.yaw, Math.sin(G.t * 13) * 0.16);
      if (G.stun <= 0) { G.stun = 0; G.F.root.rotation.z = 0; this.dropStars(G); this.elChase.textContent = this.chaseText(); }
      return;
    }
    if (G.state === 'run' && G.t > R.giveup) { this.endGuard(false); return; }   // 長く追っても捕まらなければあきらめる
    if (G.sightT <= 0) { G.sightT = 0.2; G.seen = G.state !== 'leave' && this.sees(G, me); if (G.seen) G.lastSeen.copy(me); }
    if (G.state === 'run') { if (G.seen) G.seenT = 0; else G.seenT += dt; if (G.seenT > R.lose) { this.endGuard(false); return; } }
    // 速さ: 見えている間は走る(6 秒で 3 秒息切れ)。見えない間は探す
    let sp = G.state === 'leave' ? 2.2 : !G.seen ? R.search : G.rest > 0 ? R.tired : R.run + G.boost;
    if (G.state === 'run' && G.seen) { if (G.rest > 0) G.rest -= dt; else { G.sprint += dt; if (G.sprint > R.sprint) { G.sprint = 0; G.rest = R.rest; } } }
    const tgt = G.state === 'leave' ? G.away : G.lastSeen;
    let dx = tgt.x - G.pos.x, dz = tgt.z - G.pos.z; const dist = Math.hypot(dx, dz);
    // 捕まる: 1 m の中に合わせて 1 秒(離れると戻る)。すぐには捕まらない
    if (G.state === 'run') {
      const meD = Math.hypot(me.x - G.pos.x, me.z - G.pos.z), was = G.grab > 0.05;
      if (meD < CATCH_R && Math.abs(me.y - G.pos.y) < 1.6 && G.seen) { G.grab += dt; if (G.grab >= GRAB_S) { this.caught(); return; } }
      else if (meD > 1.6) G.grab = Math.max(0, G.grab - dt * 1.5);
      if (was !== (G.grab > 0.05)) this.elChase.textContent = this.chaseText();
      this.elChase.classList.toggle('w', G.grab > 0.05);
    }
    if (G.state === 'leave' && (dist < 0.5 || G.t > 6 || G.patrol)) { this.releaseG(G); return; }   // 巡回の警備員は そのまま持ち場へ歩いて戻る
    if (dist > 0.3) {
      let yaw = Math.atan2(-dx, -dz), moved = false;
      const step = Math.min(dist, sp * dt);
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
        const a = yaw + off, nx = G.pos.x - Math.sin(a) * step, nz = G.pos.z - Math.cos(a) * step;
        const ny = A.groundAt(nx, nz, G.pos.y + 1.6); if (ny == null || ny - G.pos.y > 0.9 || G.pos.y - ny > 3) continue;
        if (A.bvh) { const o = V(G.pos.x, G.pos.y + 0.9, G.pos.z), dir = V(-Math.sin(a), 0, -Math.cos(a)); if (A.bvh.raycastFirst(new THREE.Ray(o, dir), THREE.DoubleSide, 0, step + 0.35)) continue; }
        G.pos.set(nx, ny, nz); yaw = a; moved = true; break;
      }
      // 近づけていない(網・柵・段で回れない)まま 2.5 秒たったら、人から 10 m の見通せる所へ回り込む
      if (G.state === 'run') { if (G.best == null || dist < G.best - 1) { G.best = dist; G.stuck = 0; } else { G.stuck += dt; if (G.stuck > 5) { G.stuck = 0; G.best = null; this.reposition(G, me); } } }   // 11/29 夜 回り込みは 5 秒・14 m(前は 2.5 秒・10 m で、すぐ近くへ現れた)
      G.yaw += angDiff(yaw, G.yaw) * Math.min(1, dt * 10);
      G.phase += dt * (2.2 + sp * 1.4);
    }
    this.poseRun(G.F, G.phase, Math.min(1, sp / 6), G.pos, G.yaw);
  }
  reposition(G, me) {   // 段や柵で進めない時は、少し回り込んだ所(人から 10 m)へ
    const A = app();
    let alt = null;
    for (let k = 0; k < 16; k++) {
      const a = Math.random() * Math.PI * 2, x = me.x + Math.sin(a) * 14, z = me.z + Math.cos(a) * 14, y = A.groundAt(x, z, me.y + 3);
      if (y == null || Math.abs(y - me.y) > 1.5) continue;
      const c = V(x, y, z); if (!alt) alt = c;
      if (this.clear(c, me)) { G.pos.copy(c); return; }
    }
    if (alt) G.pos.copy(alt);
  }
  knock(G, dt) {   // 叩かれた向きへ 0.25 秒で下がる(壁の中へは入れない)
    const K = G.kb, A = app(); K.t += dt; const k = Math.min(dt, Math.max(0, 0.25 - (K.t - dt))) / 0.25 * K.len;
    if (k > 0) { const nx = G.pos.x + K.x * k, nz = G.pos.z + K.z * k, ny = A.groundAt(nx, nz, G.pos.y + 1.2); let ok = ny != null && Math.abs(ny - G.pos.y) < 0.9;
      if (ok && A.bvh) { const o = V(G.pos.x, G.pos.y + 0.9, G.pos.z), d = V(K.x, 0, K.z); if (A.bvh.raycastFirst(new THREE.Ray(o, d), THREE.DoubleSide, 0, k + 0.3)) ok = false; }
      if (ok) G.pos.set(nx, ny, nz); }
    if (K.t > 0.25) G.kb = null;
  }
  poseRun(F, ph, k, pos, yaw) {
    F.root.position.copy(pos); F.root.rotation.y = yaw; F.near.visible = true; F.far.visible = false;
    const sw = 0.75 * k;
    F.legL.rotation.x = Math.sin(ph) * sw; F.legR.rotation.x = -Math.sin(ph) * sw;
    F.armL.rotation.x = -Math.sin(ph) * sw * 0.8; F.armR.rotation.x = Math.sin(ph) * sw * 0.8;
    F.near.rotation.x = -0.12 * k;
  }
  dropFigure(F) { const A = app(); if (!F) return; if (A && A.scene) A.scene.remove(F.root); F.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material && o.material.type === 'MeshBasicMaterial') o.material.dispose(); } }); }
  endGuard(lost, quiet) {
    const G = this.G; if (!G) return;
    this.elChase.classList.add('hide'); this.elChase.classList.remove('w');
    if (quiet) { this.releaseG(G, true); return; }
    if (lost !== true) { this.toast('逃げ切った!', null, 1600); this.escaped = (this.escaped || 0) + 1; }   // 11/29 夜 無線の「見失いました」の字幕と雑音はやめた
    G.F.root.rotation.set(0, G.yaw, 0); this.dropStars(G);
    const a = G.yaw + Math.PI; G.away = V(G.pos.x - Math.sin(a) * 12, G.pos.y, G.pos.z - Math.cos(a) * 12); G.state = 'leave'; G.t = 0;
    if (G.role === 'clerk' && !NOPUNCH) this.incident('theft', 1.5);   // 店員を振り切ると、警備員が呼ばれる
  }
  caught() {
    const G = this.G, A = app(); this.elChase.classList.add('hide'); this.elChase.classList.remove('w');
    whistle(0.2);
    this.rec.n = (this.rec.n || 0) + 1; this.rec.last = Date.now();
    const owe = this.owed || 0; this.owed = 0;   // 盗んだ品の代金(js/mischief.js が足す)
    const n = this.rec.n, fine = FINES[Math.min(n - 1, FINES.length - 1)] + owe, ban = BANS[Math.min(n - 1, BANS.length - 1)];
    const fp = A.freeplay; let paid = 0;
    if (fp && fp.yen != null) { paid = Math.min(fine, Math.max(0, fp.yen)); if (paid > 0) fp.spend(paid); }
    this.rec.paid = (this.rec.paid || 0) + paid; LS.set(K_G, this.rec);
    this.elFade.classList.add('on');
    if (G) this.releaseG(G, true);
    setTimeout(() => {
      try { if (fp && fp.jobDesk) fp.goDesk(); else if (A.warp) A.warp(0, true); } catch (e) { /* 移せなくても続ける */ }
      this.banPos = A.player.pos.clone(); this.ban = ban;
      const c = this.elCard;
      c.querySelector('h3').textContent = G && G.role === 'clerk' ? '店員に捕まりました' : '警備員に捕まりました';
      c.querySelector('.b').textContent = '球場の裏口(関係者入口)に連れて行かれました。';
      c.querySelector('.fine').textContent = `罰金 ${yen(paid)}`;
      c.querySelector('small').textContent = `${n} 回目(ゲームの中のお金です。${owe ? `盗んだ品の代金 ${yen(owe)} を含みます。` : ''}${paid < fine ? `本当は ${yen(fine)}、持っている分だけ引きました。` : ''}くり返すと罰金が上がります(3,000 円まで)。24 時間で数は戻ります)`;
      c.classList.remove('hide'); this.paintBan();
      setTimeout(() => this.elFade.classList.remove('on'), 300);
    }, 700);
    this.lastCaught = { n, fine, paid, ban, owe, role: G ? G.role : 'guard', why: G ? G.why : '' };
  }
  paintBan() {
    const b = this.elCard.querySelector('button');
    if (this.ban > 0) { b.disabled = true; b.textContent = `入場できるまで あと ${Math.ceil(this.ban)} 秒`; }
    else { b.disabled = false; b.textContent = 'わかった'; }
  }
  // ---------------------------------------------------------- ほかの人を追う警備員(見た目だけ)
  stepOthers(dt) {
    const o = O(); if (!o || !o.inst) return;
    const want = new Set();
    if (this.active()) for (const p of o.inst.shown) if (p.d.j === 1 && p.F && p.F.root.visible && want.size < 3) want.add(p.uid);
    for (const uid of want) {
      const p = o.inst.peers.get(uid); let g = this.others.get(uid);
      if (!g) { const F = this.makeFigure(); if (!F) continue; app().scene.add(F.root); const a = p.yaw; g = { F, pos: V(p.pos.x + Math.sin(a) * 14, p.pos.y, p.pos.z + Math.cos(a) * 14), yaw: 0, ph: 0, gone: 0 }; this.others.set(uid, g); }
      g.gone = 0;
      const dx = p.pos.x - g.pos.x, dz = p.pos.z - g.pos.z, d = Math.hypot(dx, dz), sp = d > 2.5 ? Math.min(11, 6 + d * 0.4) : 0;
      if (d > 30) g.pos.set(p.pos.x - dx / d * 20, p.pos.y, p.pos.z - dz / d * 20);
      if (sp > 0) { g.pos.x += dx / d * sp * dt; g.pos.z += dz / d * sp * dt; const y = app().groundAt(g.pos.x, g.pos.z, g.pos.y + 1.6); if (y != null) g.pos.y = y; g.yaw += angDiff(Math.atan2(-dx, -dz), g.yaw) * Math.min(1, dt * 10); g.ph += dt * (2.2 + sp * 1.4); }
      this.poseRun(g.F, g.ph, Math.min(1, sp / 6), g.pos, g.yaw);
    }
    for (const [uid, g] of this.others) if (!want.has(uid)) { g.gone += dt; if (g.gone > 2.5) { this.dropFigure(g.F); this.others.delete(uid); } }
  }
  // ---------------------------------------------------------- 毎こま
  tick(dt) {
    const A = app(); if (!A || !A.player) return;
    if (this.ring && (!this.active() || A.overlay)) this.closeRing();
    // 押されてよろける(0.3 秒で 0.8 m)
    if (this.push) { const P = this.push; P.t += dt; const k = Math.min(dt, Math.max(0, 0.3 - (P.t - dt))) / 0.3 * 0.8; A.player.pos.x += P.x * k; A.player.pos.z += P.z * k; if (P.t > 0.3) this.push = null; }
    if (this.myBub) { const b = this.myBub; b.t += dt; b.sp.position.set(A.player.pos.x, A.player.pos.y + 2.25, A.player.pos.z); b.sp.material.opacity = b.t > 1.8 ? Math.max(0, 1 - (b.t - 1.8) / 0.4) : 1; if (b.t > 2.2) { A.scene.remove(b.sp); b.sp.material.map.dispose(); b.sp.material.dispose(); this.myBub = null; } }
    // 退場の時間: 関係者入口から動けない
    if (this.ban > 0) { this.ban -= dt; if (this.banPos) { A.player.pos.copy(this.banPos); if (A.player.vel) A.player.vel.set(0, 0, 0); } this.paintBan(); if (this.ban <= 0) { this.ban = 0; this.paintBan(); } }
    this.stepGuard(dt); this.stepOthers(dt); this.stepPatrol(dt);
    // グラウンドへの立ち入り(観戦の試合の最中。試合は止めない)
    const m = A.ui && A.ui.app ? A.ui.app.mode : null;
    // 11/29 夜 持ち主「ボールパーソン、アルバイトしていたら警備員につかまりましたと出てきました これ無くして」:
    //   ゲームが許してグラウンドにいる時(アルバイト中・リリーフの呼び出し・乗り物・ワープやグラウンド見学で入った時)は立ち入りにしない。
    //   アルバイトの後・ワープで入った後は、いったんグラウンドの外へ出るまで許す(fieldPass)。許された間に追っていた「立ち入り」の警備員は帰す
    const FP = A.freeplay, legit = this.legitField(FP, m), onF = gameOn() && m === 'walk' && onField(A.player.pos);
    if (legit) this.fieldPass = true; else if (m === 'walk' && !onField(A.player.pos)) this.fieldPass = false;
    this.wrapPass(A);
    if ((legit || this.fieldPass) && this.G && this.G.why === 'field' && this.G.state === 'run') this.endGuard(false, true);
    // 11/29 夜 持ち主「そもそもグラウンド内に降りても警備員出てこないようにして 殴った時だけでいい」: グラウンドに入るだけでは警備員を出さない(札・罰金・締め出しも無し)。
    //   警備員が来るのは人を殴った時と、売店で奪った時(店員が呼ぶ)だけ。?fieldguard=1 で前の形(1.5 秒いると来る)。乱入して捕ったらアウト・ぶつかりはそのまま
    if (FIELD_GUARD && onF && !this.fieldPass) { this.fieldT += dt; if (this.fieldT > 1.5 && !this.G && !params.has('nofieldguard')) this.incident('field'); } else this.fieldT = 0;
    // 11/29 夜 持ち主「アナウンスがくどい」: ほかの人がグラウンドに入った時の場内放送の字幕・チャイム・ざわめき(1 人 40 秒に 1 回)はやめた
    this.watchCatch();
  }
  wrapPass(A) {   // ワープ・グラウンド見学・名所・特別な席(ゲームの側で連れて行く所)で入った時も許す
    if (this._passWrapped || !A.freeplay) return; this._passWrapped = true;
    const FP = A.freeplay, mark = () => { this.fieldPass = true; this.fieldT = 0; };
    for (const k of ['goSpot', 'goSight', 'goSeat', 'warpToPoint', 'goDesk']) if (typeof FP[k] === 'function') { const f = FP[k].bind(FP); FP[k] = (...x) => { const r = f(...x); mark(); return r; }; }
    if (typeof A.warp === 'function') { const w = A.warp; A.warp = (...x) => { const r = w(...x); mark(); return r; }; }
  }
  legitField(FP, m) { return !!(FP && (FP.job || FP.reliefCall || FP.drive || FP.gmove)) || m === 'drive'; }
  // 客席で試合のファウルを捕った(freeplay.js の realFoul が caughtPlay を替える)→ ボール袋に 飛んだ距離 も残す・周りへ知らせる
  watchCatch() {
    const A = app(), fp = A.freeplay; if (!fp) return;
    const pl = fp.caughtPlay; if (!pl || pl === this._seenPlay) return;
    this._seenPlay = pl;
    const SC = window.__standCatch, p = A.player.pos;   // standcatch.js が試合のファウルをボール袋に入れる(bagAdd 'game')。その行に距離を足す
    const dist = Math.round(Math.hypot(p.x, p.z));
    if (SC && SC.bag && SC.bag.length) { const b = SC.bag[SC.bag.length - 1]; if (Date.now() - b.t < 5000 && b.dist == null) { b.dist = dist; LS.set('r4walk.ballbag', SC.bag); } }
    const o = O(); if (o && o.inst && o.inst.active) o.emote(9, '');
    this.selfBub('⚾');
  }
  onKey(e) {
    if (e.repeat || !this.active()) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const A = app(); if (A && A.overlay) return;
    if (e.code === 'Escape' && this.ring) { e.preventDefault(); e.stopImmediatePropagation(); this.closeRing(); return; }
    if (e.code === 'KeyR') { if (this.ring) this.closeRing(); else this.openRing(this.nearest(8)); e.preventDefault(); return; }
    if (this.ring && /^Digit[1-9]$/.test(e.code)) {
      e.preventDefault(); e.stopImmediatePropagation();
      const bs = [...this.elRing.querySelectorAll('button')], b = bs[+e.code.slice(5) - 1]; if (b && !b.disabled) b.click();
    }
  }
}

const WEBLIM = (() => { try { const C = window.Capacitor; if ((window.IPPOME_APP && !window.IPPOME_APP.web) || (C && C.isNativePlatform && C.isNativePlatform())) return false; } catch (e) { /* */ } return !new URLSearchParams(location.search).has('webfull'); })();   // 12/4 持ち主「ブラウザ版は機能を限定」: アプリでない時はオンラインの機能を止める(?webfull=1 で試験)
let inst = null;
const boot = () => {
  if (params.has('nosocial') || params.has('noonline') || WEBLIM) return;   // 1204weblim
  if (!window.__online || !window.__online.inst || !window.__online.EMOTES) { setTimeout(boot, 300); return; }
  inst = new Social();
  window.__social = {
    get inst() { return inst; }, get chased() { return inst.chased; }, pass: () => { inst.fieldPass = true; }, get fieldPass() { return !!inst.fieldPass; }, get fieldT() { return inst.fieldT; }, onEmote: (p, e, o) => inst.onEmote(p, e, o),
    openRing: (uid) => inst.openRing(uid ? window.__online.inst.peers.get(uid) : inst.nearest(8)), closeRing: () => inst.closeRing(),
    emote: (e, uid) => inst.doEmote(e, uid), incident: (w, role, from) => inst.spawnGuard(w || 'punch', role || 'guard', from || null), callGuard: (w, d) => inst.incident(w, d),
    guard: () => inst.G && { state: inst.G.state, role: inst.G.role, x: inst.G.pos.x, z: inst.G.pos.z, seen: inst.G.seen, dist: inst.G.pos.distanceTo(window.__app.player.pos), stun: inst.G.stun, hits: inst.G.hits, grab: inst.G.grab, t: inst.G.t },
    hit: (k, from) => inst.hitChaser(k, from),
    patrol: () => (inst.patrol || []).map((P) => ({ i: P.i, x: +P.pos.x.toFixed(1), y: +P.pos.y.toFixed(1), z: +P.pos.z.toFixed(1), yaw: +P.yaw.toFixed(2), state: P.state, busy: P.busy, vis: P.F.root.visible, bang: !!P.bang })),
    placePatrol: (i, x, z, yaw) => { const P = inst.patrol[i]; if (!P) return false; const y = window.__app.groundAt(x, z, 5); P.pos.set(x, y ?? 0, z); P.post.copy(P.pos); P.yaw = yaw; P.tgt = null; P.wait = 999; P.state = 'patrol'; P.F.root.position.copy(P.pos); P.F.root.rotation.set(0, yaw, 0); return true; },
    holdPatrol: (on) => { for (const P of inst.patrol || []) { P.wait = on ? 1e9 : 0; P.tgt = null; } }, lastIncident: () => inst.lastIncident, set allSee(v) { inst.allSee = !!v; }, get pos() { return inst.G ? inst.G.pos : null; }, NOPUNCH, ROLE, FINES, BANS, addOwed: (n) => { inst.owed = (inst.owed || 0) + n; }, get escaped() { return inst.escaped || 0; }, lastKO: () => inst.lastKO,
    toast: (h, c, ms) => inst.toast(h, c, ms), thud: (g) => thud(g), selfBub: (ch) => inst.selfBub(ch), get chaseEl() { return inst.elChase; },
    others: () => [...inst.others.keys()], get ban() { return inst.ban; }, rec: () => ({ ...inst.rec }), lastCaught: () => inst.lastCaught,
    resetRec: () => { inst.rec = { n: 0, last: 0, paid: 0 }; LS.set(K_G, inst.rec); }, onField,
  };
};
boot();
export default null;
