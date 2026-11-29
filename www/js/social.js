// 11/29 ほかの人とのやり取り(持ち主「無限にコミュニケーション取れる感じで 殴ったりしたら警備員が来て追っかけまわされて 捕まったら裏口に移動みたいな感じで罰金とか」
//   「入れなくなるのはちょっとだけにして 1分くらいとか」「オンラインの人が試合に干渉しても…」(グラウンドに入った人を警備員が追う。試合は止めない))。
// docs/アプリ化の引き継ぎ.md の「11/29 球場ごとのチャット・身ぶり・警備員」
//  - 身ぶりの輪: ほかの人の選手を押す(PC はクリック・R キー・画面の 🤝)と、相手の上に小さな輪のメニュー。ハイタッチ・肩を組む・拍手・指さし・お辞儀・ガッツポーズ・一緒に応援・殴る・手を振る。
//    送るのは online.js の行の e(身ぶりの番号)・eq(送った印)・o(相手の uid)。相手の画面でも同じ動き(online.js の poseEmote)。自分に向けられた身ぶりには「返す」の札。
//  - 殴る: 両手で突き飛ばす形(血や痛い表現は無い)。押された人は少しよろけるだけで罰は無い。殴った人の所へ警備員(紺の制服・帽子)が笛を鳴らして駆けつけ、追いかける。
//    警備員は人より少し速い(見えている間 9.4 m/s、走る人は 9.0)が、10 秒走ると 3 秒息が切れる。壁・段の陰で見えなくなって 7 秒たつと見失う。
//    捕まると暗転して、その球場の関係者入口(仕事の受付の前)へ。罰金はゲームの中のお金(1 回目 1,000 円・2 回目 3,000 円・3 回目 5,000 円・4 回目から 10,000 円。持っている分まで)。
//    入場できない時間は 1 回目 0 秒・2 回目 30 秒・3 回目から 60 秒(持ち主「1分くらい」)。回数は 24 時間で戻る。
//  - グラウンドへの立ち入り: 観戦の試合の最中にフェンスの中(グラウンド)へ 1.5 秒いると、場内の放送・客のざわめき・警備員が追う(試合は止めない。打球を捕るのは前からの乱入のまま)。
//  - 追われている間は online.js の行に j: 1。ほかの人の画面では、その人の後ろに警備員を描く(各端末で)。
//  - 客席でファウルボールを捕った時(freeplay.js の試合のファウル)、ボール袋に 球場・回・飛んだ距離を足して残し、周りへ「ボールを掲げる」身ぶり(e=9)で知らせる。
//  ?nosocial=1 で入れない。試験は window.__social。
import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const K_G = 'r4walk.guard.v1';
const FINES = [1000, 3000, 5000, 10000], BANS = [0, 30, 60];
const G_RUN = 9.4, G_TIRED = 7.0, G_SEARCH = 6.0, G_SPRINT = 10, G_REST = 3, LOSE_S = 7, CATCH_R = 1.0;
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
function thud(gain = 0.35) {
  const S = ctx(); if (!S) return; const c = S.ctx, t0 = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.15); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
  o.connect(g); g.connect(S.sfxBus || c.destination); o.start(t0); o.stop(t0 + 0.22);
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
  get chased() { return !!(this.G && this.G.state !== 'leave'); }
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
body.replayOn #socRing,body.photo #socRing,body.replayOn #socChase{display:none!important}
`;
    document.head.appendChild(st);
  }
  ui() {
    const mk = (id, cls, html) => { const e = document.createElement('div'); e.id = id; if (cls) e.className = cls; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
    this.elRing = mk('socRing', 'hide'); this.elToast = mk('socToast'); this.elFade = mk('socFade');
    this.elCard = mk('socCard', 'hide', '<h3></h3><div class="b"></div><div class="fine"></div><small></small><button type="button">わかった</button>');
    this.elChase = mk('socChase', 'hide', '警備員が追いかけてきます。逃げて隠れよう');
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
    if (E.k === 'hrcatch') { if (p.dist < 150) { amb('cheer', 0.8); this.toast(`⚾ ${nm} さんがホームランボールをキャッチ!`, null, 3000); } return; }
    if (me) this.toast(`${E.i} ${nm} さんから ${E.t}`, null, 4200, { t: `${E.i} 返す`, run: () => this.doEmote(e, p.uid) });
  }
  pushed(p) {   // 押された: 少しよろける(罰は無い)
    const A = app(); if (!A || !A.player) return;
    const me = A.player.pos, dx = me.x - p.pos.x, dz = me.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    this.push = { x: dx / d, z: dz / d, t: 0 };
    thud(0.45); amb('oo', 0.7);
    this.toast(`${this.esc(O().cleanName(p.d.n))} に押された!`, 'w', 2600);
    setTimeout(() => this.toast('警備員が向かっています', 'r', 2200), 900);
  }
  // ---------------------------------------------------------- 警備員(自分を追う)
  incident(why, delay = 0) {
    if (this.G && this.G.state !== 'leave') { this.G.boost = Math.min(0.8, (this.G.boost || 0) + 0.4); this.G.seenT = 0; return; }
    setTimeout(() => { if (this.active() || why === 'field') this.spawnGuard(why); }, delay * 1000);
  }
  makeFigure() {
    const o = O(); if (!o || !o.buildFigure) return null;
    const F = o.buildFigure(GUARD_LOOK);
    // 名札の代わりに「警備」の腕章(黄色の帯)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23a })); band.position.y = -0.1; F.armL.add(band);
    return F;
  }
  spawnGuard(why) {
    const A = app(); if (!A || !A.scene || this.G) return;
    const me = A.player.pos, fwd = A.player.yaw;
    let at = null, alt = null;
    for (const r of [22, 16, 28, 12]) {   // 後ろの方から。人の所まで見通せる(柵・網・壁の向こうでない)所を選ぶ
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
    const F = this.makeFigure(); if (!F) return;
    A.scene.add(F.root); F.root.position.copy(at);
    this.G = { F, pos: at, yaw: 0, state: 'run', t: 0, seenT: 0, lastSeen: me.clone(), sprint: 0, rest: 0, why, phase: 0, stuck: 0, boost: 0, sightT: 0, seen: true };
    whistle(); radio();
    const what = why === 'field' ? 'グラウンドに人が入りました' : '観客どうしのもめごとです';
    setTimeout(() => this.toast(`<b>無線</b>「警備より各位、${what}。向かいます」`, 'r', 3200), 300);
    if (why === 'field') { amb('pa_chime', 0.9); setTimeout(() => this.toast('<b>場内放送</b>「グラウンド内への立ち入りは ご遠慮ください」', 'r', 3500), 900); }
    this.elChase.classList.remove('hide');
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
    G.t += dt; G.sightT -= dt;
    if (G.sightT <= 0) { G.sightT = 0.2; G.seen = G.state !== 'leave' && this.sees(G, me); if (G.seen) G.lastSeen.copy(me); }
    if (G.state === 'run') { if (G.seen) G.seenT = 0; else G.seenT += dt; if (G.seenT > LOSE_S) { this.endGuard(false); return; } }
    // 速さ: 見えている間は走る(10 秒で 3 秒息切れ)。見えない間は探す
    let sp = G.state === 'leave' ? 2.2 : !G.seen ? G_SEARCH : G.rest > 0 ? G_TIRED : G_RUN + G.boost;
    if (G.state === 'run' && G.seen) { if (G.rest > 0) G.rest -= dt; else { G.sprint += dt; if (G.sprint > G_SPRINT) { G.sprint = 0; G.rest = G_REST; } } }
    const tgt = G.state === 'leave' ? G.away : G.lastSeen;
    let dx = tgt.x - G.pos.x, dz = tgt.z - G.pos.z; const dist = Math.hypot(dx, dz);
    if (G.state === 'run' && dist < CATCH_R && Math.abs(me.y - G.pos.y) < 1.6 && G.seen) { this.caught(); return; }
    if (G.state === 'leave' && (dist < 0.5 || G.t > 6)) { this.dropFigure(G.F); this.G = null; return; }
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
      if (G.state === 'run') { if (G.best == null || dist < G.best - 1) { G.best = dist; G.stuck = 0; } else { G.stuck += dt; if (G.stuck > 2.5) { G.stuck = 0; G.best = null; this.reposition(G, me); } } }
      G.yaw += angDiff(yaw, G.yaw) * Math.min(1, dt * 10);
      G.phase += dt * (2.2 + sp * 1.4);
    }
    this.poseRun(G.F, G.phase, Math.min(1, sp / 6), G.pos, G.yaw);
  }
  reposition(G, me) {   // 段や柵で進めない時は、少し回り込んだ所(人から 10 m)へ
    const A = app();
    let alt = null;
    for (let k = 0; k < 16; k++) {
      const a = Math.random() * Math.PI * 2, x = me.x + Math.sin(a) * 10, z = me.z + Math.cos(a) * 10, y = A.groundAt(x, z, me.y + 3);
      if (y == null || Math.abs(y - me.y) > 1.5) continue;
      const c = V(x, y, z); if (!alt) alt = c;
      if (this.clear(c, me)) { G.pos.copy(c); return; }
    }
    if (alt) G.pos.copy(alt);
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
    this.elChase.classList.add('hide');
    if (quiet) { this.dropFigure(G.F); this.G = null; return; }
    if (lost !== true) { radio(); this.toast('<b>無線</b>「対象を見失いました。引き続き警戒します」', 'r', 3000); }
    const a = G.yaw + Math.PI; G.away = V(G.pos.x - Math.sin(a) * 12, G.pos.y, G.pos.z - Math.cos(a) * 12); G.state = 'leave'; G.t = 0;
  }
  caught() {
    const G = this.G, A = app(); this.elChase.classList.add('hide');
    whistle(0.3);
    this.rec.n = (this.rec.n || 0) + 1; this.rec.last = Date.now();
    const n = this.rec.n, fine = FINES[Math.min(n - 1, FINES.length - 1)], ban = BANS[Math.min(n - 1, BANS.length - 1)];
    const fp = A.freeplay; let paid = 0;
    if (fp && fp.yen != null) { paid = Math.min(fine, Math.max(0, fp.yen)); if (paid > 0) fp.spend(paid); }
    this.rec.paid = (this.rec.paid || 0) + paid; LS.set(K_G, this.rec);
    this.elFade.classList.add('on');
    if (G) { this.dropFigure(G.F); this.G = null; }
    setTimeout(() => {
      try { if (fp && fp.jobDesk) fp.goDesk(); else if (A.warp) A.warp(0, true); } catch (e) { /* 移せなくても続ける */ }
      this.banPos = A.player.pos.clone(); this.ban = ban;
      const c = this.elCard;
      c.querySelector('h3').textContent = '警備員に捕まりました';
      c.querySelector('.b').textContent = '球場の裏口(関係者入口)に連れて行かれました。';
      c.querySelector('.fine').textContent = `罰金 ${yen(paid)}`;
      c.querySelector('small').textContent = `${n} 回目(ゲームの中のお金です。${paid < fine ? `本当は ${yen(fine)}、持っている分だけ引きました。` : ''}くり返すと罰金が上がります。24 時間で数は戻ります)`;
      c.classList.remove('hide'); this.paintBan();
      setTimeout(() => this.elFade.classList.remove('on'), 300);
    }, 700);
    this.lastCaught = { n, fine, paid, ban };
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
    this.stepGuard(dt); this.stepOthers(dt);
    // グラウンドへの立ち入り(観戦の試合の最中。試合は止めない)
    const m = A.ui && A.ui.app ? A.ui.app.mode : null;
    if (gameOn() && m === 'walk' && onField(A.player.pos)) { this.fieldT += dt; if (this.fieldT > 1.5 && !this.G && !params.has('nofieldguard')) this.incident('field'); } else this.fieldT = 0;
    if (gameOn() && this.active()) {   // ほかの人がグラウンドに入った: 場内放送とざわめき(1 人 40 秒に 1 回)
      const now = performance.now();
      for (const p of O().inst.shown) if (p.F && p.F.root.visible && onField(p.pos) && now - (this.paT[p.uid] || -1e9) > 40000) { this.paT[p.uid] = now; amb('pa_chime', 0.7); amb('stir', 0.7); this.toast('<b>場内放送</b>「グラウンド内への立ち入りは ご遠慮ください」', 'r', 3200); }
    }
    this.watchCatch();
  }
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

let inst = null;
const boot = () => {
  if (params.has('nosocial') || params.has('noonline')) return;
  if (!window.__online || !window.__online.inst || !window.__online.EMOTES) { setTimeout(boot, 300); return; }
  inst = new Social();
  window.__social = {
    get inst() { return inst; }, get chased() { return inst.chased; }, onEmote: (p, e, o) => inst.onEmote(p, e, o),
    openRing: (uid) => inst.openRing(uid ? window.__online.inst.peers.get(uid) : inst.nearest(8)), closeRing: () => inst.closeRing(),
    emote: (e, uid) => inst.doEmote(e, uid), incident: (w) => inst.spawnGuard(w || 'punch'),
    guard: () => inst.G && { state: inst.G.state, x: inst.G.pos.x, z: inst.G.pos.z, seen: inst.G.seen, dist: inst.G.pos.distanceTo(window.__app.player.pos) },
    others: () => [...inst.others.keys()], get ban() { return inst.ban; }, rec: () => ({ ...inst.rec }), lastCaught: () => inst.lastCaught,
    resetRec: () => { inst.rec = { n: 0, last: 0, paid: 0 }; LS.set(K_G, inst.rec); }, onField,
  };
};
boot();
export default null;
