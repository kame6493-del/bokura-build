// 12/2 持ち主「オンライン対戦ですが、マッチング後に相手の目線が見えるリプレイを入れるようにしてください。新しい機能で追加してください」
// 対戦が終わった後、同じ打球を相手がどう守ったかを、相手の一人称の目線(カメラ)で見る。今の「プレーを見る」(上から見た 2D の図・versus.js の showReplay)とは別の物。
//  - 記録: 守っている間、打つ 0.5 秒前から 1 秒 10 回、目の位置(x・z・高さ)と向き(左右・上下)を間引いて覚える。捕った・投げた(先)・飛び込み・ジャンプの合図と時刻も。
//    数は整数にして前との差を短い文字(32 進の可変長)で詰める。1 球で数百字(2,000 字を超えたら間引きを倍にする)。
//  - 送る: versus.js の pushMine の本体に pv: { 球の番号: 文字 } を足す(m/{mid}/{uid}/pv/{0〜4})。m の書き込みは毎回まるごと置き換え(PUT)で、
//    ルールは親で t === now・0.15 秒あけを見るので、子の道だけへ書くことはできない。同じ列・同じ 0.3 秒あけに乗る。
//    ※ v は前からの 2D のリプレイ(5 球を / でつないだ文字)が使っているので、別の欄 pv にした。
//  - ルールが出る前は pv を付けた書き込みが断られる。その時は pv を外して書き直し(対戦は止めない)、この起動の間は付けない。ボタンは「準備中」。
//  - 見る: 打球は自分の画面で同じ種(ballSeed)から作った道筋(2 人でまったく同じ)をそのまま使い、相手の記録に合わせてカメラを動かす。
//    捕った後は手の中、投げたら投げた先まで飛ばす。走者・ほかの野手は相手の画面と同じには動かせないので出さない(打球と相手のカメラだけ)。
//  - ボット戦は記録を見せない(ボタンも出さない)。?vsnopov=1 で記録しない(重さの比べ)。
import * as THREE from 'three';
import { samplePath } from './ballsim.js';
import { ballVisScale } from './ball.js';

export const POV_VER = 1;
const params = new URLSearchParams(location.search);
const OFF = params.has('vsnopov');
const STEP = 0.1, PRE = 0.5, MAXT = 12.5, MAXLEN = 2000, MAXEV = 8;
const BASE_XZ = { 0: [0, 0], 1: [19.4, -19.4], 2: [0, -38.8], 3: [-19.4, -19.4] };   // versus.js の BASE_XZ と同じ
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- 詰め方(符号つき整数 → 32 進の可変長。最後の桁と続きの桁で文字を分けるので区切りが要らない)
const FA = '0123456789abcdefghijklmnopqrstuv', CA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZwxyz_.';
export const POV_RE = /^[0-9A-Za-z_.|,]*$/;
function putN(a, n) {
  n = Math.round(n) || 0; let u = n < 0 ? -2 * n - 1 : 2 * n;
  while (u >= 32) { a.push(CA[u % 32]); u = Math.floor(u / 32); }
  a.push(FA[u]);
}
function reader(s) {
  let i = 0;
  return {
    get() {
      let u = 0, m = 1;
      for (;;) {
        if (i >= s.length) throw new Error('short');
        const ch = s[i++]; let k = FA.indexOf(ch);
        if (k >= 0) { u += k * m; break; }
        k = CA.indexOf(ch); if (k < 0 || m > 1e9) throw new Error('bad');
        u += k * m; m *= 32;
      }
      return u % 2 ? -(u + 1) / 2 : u / 2;
    },
    get end() { return i >= s.length; },
  };
}

// ---------------------------------------------------------------- 記録(defense.js の update の後に versus.js から毎こま呼ぶ。中は数を比べるだけで、10 回/秒の時だけ数を 5 つ足す)
export const stats = { n: 0, ms: 0, samples: 0 };
let lastFov = 70;
export function tick(d, pl) {
  if (OFF || !pl || !d || !d.ctx) return;
  const t = pl.t - pl.contactT; if (!(t >= -PRE) || t > MAXT) return;
  const t0 = performance.now();
  let r = pl._vsPov;
  if (!r) r = pl._vsPov = { t0: null, s: [], ev: [], nx: 0, yaw: null, act: null, th: null, c: false };
  if (r.t0 == null) { r.t0 = t; r.nx = t; }
  if (t >= r.nx) {
    const c = d.ctx, cam = c.camera, pp = c.player;
    let x, y, z, yaw, pitch;
    if (c.view === '1p' && cam) { x = cam.position.x; y = cam.position.y; z = cam.position.z; yaw = cam.rotation.y; pitch = cam.rotation.x; lastFov = cam.fov || lastFov; }
    else if (pp) { x = pp.pos.x; y = pp.pos.y + ((c.P && c.P.eye) || 1.6); z = pp.pos.z; yaw = pp.yaw; pitch = pp.pitch; }
    if (x != null) {
      yaw = r.yaw == null ? yaw : r.yaw + wrap(yaw - r.yaw); r.yaw = yaw;   // 左右の向きはつないで覚える(±π をまたいでも跳ばない)
      for (let k = 0; t >= r.nx && k < 6; k++) { r.s.push(x, y, z, yaw, pitch); r.nx += STEP; stats.samples++; }   // こまが飛んだ時は同じ形で埋める(時刻をずらさない)
      if (t >= r.nx) r.nx = t + STEP;
    }
  }
  if (r.ev.length < MAXEV) {
    if (!r.c && (pl.holder === 'me' || pl.fieldedBy === 'me')) { r.c = true; r.ev.push(['c', t]); }
    const th = pl.thrown;
    if (th && th.from === 'me' && th !== r.th) {
      r.th = th;
      let q = BASE_XZ[th.base] || null;
      if (!q) { const f = d.fig && d.fig[th.to]; if (f && f.root) q = [f.root.position.x, f.root.position.z]; }
      if (q) r.ev.push(['t', t, q[0], q[1]]);
    }
    const a = d.meAct;
    if (a && a !== r.act && (a.kind === 'dive' || a.kind === 'jump')) { r.act = a; r.ev.push([a.kind === 'dive' ? 'd' : 'j', t]); }
  }
  stats.n++; stats.ms += performance.now() - t0;
}

// 1 球の記録を文字に。'1|' + 始めの時刻・間隔 + '|' + 位置と向き(最初は数そのもの、後は差) + '|' + 合図(c 捕る・t 投げる(先)・d 飛び込み・j ジャンプ)
export function enc(pl) {
  const r = pl && pl._vsPov; if (!r || !r.s.length) return '';
  for (let every = 1; every <= 8; every *= 2) {
    const a = ['1|']; putN(a, r.t0 * 20); putN(a, STEP * every * 100); a.push('|');
    let p = null;
    for (let i = 0; i < r.s.length / 5; i += every) {
      const s = r.s, j = i * 5, q = [Math.round(s[j] * 20), Math.round(s[j + 1] * 50), Math.round(s[j + 2] * 20), Math.round(s[j + 3] * 100), Math.round(s[j + 4] * 100)];
      for (let k = 0; k < 5; k++) putN(a, p ? q[k] - p[k] : q[k]);
      p = q;
    }
    a.push('|');
    a.push(r.ev.map((e) => { const b = [e[0]]; putN(b, e[1] * 20); if (e[0] === 't') { putN(b, e[2] * 10); putN(b, e[3] * 10); } return b.join(''); }).join(','));
    const str = a.join('');
    if (str.length <= MAXLEN) return str;
  }
  return '';
}
export function dec(str) {
  if (typeof str !== 'string' || str.length > MAXLEN || !POV_RE.test(str)) return null;
  const P = str.split('|'); if (P.length !== 4 || P[0] !== '1') return null;
  try {
    const h = reader(P[1]), t0 = h.get() / 20, step = h.get() / 100;
    if (!(step > 0.01 && step <= 1)) return null;
    const R = reader(P[2]), s = [], q = [0, 0, 0, 0, 0];
    let first = true;
    while (!R.end) {
      for (let k = 0; k < 5; k++) q[k] = first ? R.get() : q[k] + R.get();
      first = false;
      s.push(q[0] / 20, q[1] / 50, q[2] / 20, q[3] / 100, q[4] / 100);
    }
    if (s.length < 10) return null;
    const ev = [];
    for (const it of (P[3] ? P[3].split(',') : [])) {
      const k = it[0], E = reader(it.slice(1));
      if (!'ctdj'.includes(k)) continue;
      const e = [k, E.get() / 20]; if (k === 't') e.push(E.get() / 10, E.get() / 10);
      ev.push(e);
    }
    return { t0, step, s, n: s.length / 5, ev };
  } catch (e) { return null; }
}
// 自分の打球の道筋を残す(結果の画面で見る時に使う。2 人で同じ)
export function keepPath(pl) {
  const p = pl && pl.batted && pl.batted.path; if (!p || !p.pts) return null;
  return { dt: p.dt, n: p.n, pts: p.pts.slice(0, p.n * 4) };
}
// サーバーの pv(配列か {番号: 文字})を [5] の文字に
export function fromDb(v) {
  const out = [];
  if (v && typeof v === 'object') for (const k of Object.keys(v)) { const i = +k; if (i >= 0 && i <= 4 && i % 1 === 0 && typeof v[k] === 'string' && v[k].length <= MAXLEN) out[i] = v[k]; }
  return out;
}

// ---------------------------------------------------------------- 再生
const CSS = `
body.vsPovOn>*:not(#vsPov):not(#view):not(script):not(style):not(link){visibility:hidden!important;transition:none!important}
#vsPov{position:fixed;inset:0;z-index:9000;pointer-events:none;font-family:var(--v5-body,"Hiragino Sans","Yu Gothic UI",sans-serif);color:#fff}
#vsPov .vpvTop{position:absolute;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);width:min(560px,calc(100vw - 32px));box-sizing:border-box;padding:8px 12px;border-radius:12px;background:rgba(6,20,58,.86);border:2px solid #fff;text-align:center}
#vsPov .vpvTop b{display:block;font:900 17px/1.25 var(--v5-head,sans-serif);color:#ffd23a}
#vsPov .vpvTop small{display:block;font-size:12px;font-weight:700;opacity:.9;margin-top:2px}
#vsPov .vpvPop{position:absolute;left:50%;top:32%;transform:translate(-50%,-50%);font:900 26px/1 var(--v5-head,sans-serif);color:#ffd23a;text-shadow:0 2px 0 #06143a,0 0 10px rgba(0,0,0,.6);opacity:0;transition:opacity .15s}
#vsPov .vpvPop.on{opacity:1}
#vsPov .vpvBot{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(560px,calc(100vw - 32px));box-sizing:border-box;padding:8px;border-radius:14px;background:rgba(6,20,58,.86);border:2px solid #fff;pointer-events:auto}
#vsPov .vpvBar{height:6px;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden;margin:0 2px 8px}
#vsPov .vpvBar i{display:block;height:100%;width:0;background:#ffd23a}
#vsPov .vpvBtns{display:flex;flex-wrap:wrap;gap:6px}
#vsPov button{flex:1 1 auto;min-width:64px;height:38px;border:0;border-radius:10px;background:#cfd8ea;color:#0d1a33;font:900 13px/1 var(--v5-body,sans-serif);cursor:pointer;padding:0 8px}
#vsPov button.on{background:#ffd23a;color:#3a2300}
#vsPov button[data-p=close]{background:#fff}
#vsPov button[data-p=who]{flex-basis:100%}
@media (min-width:600px){#vsPov button[data-p=who]{flex-basis:auto}}
#vsPov .vpvGate{text-align:center}
#vsPov .vpvGate p{margin:2px 0 4px;font:900 15px/1.4 var(--v5-body,sans-serif);color:#ffd23a}
#vsPov .vpvGate small{display:block;margin:0 0 6px;font-size:12px;font-weight:700;opacity:.9}
#vsPov .vpvGate small:empty{display:none}
#vsPov .vpvGate div{display:flex;gap:6px}
#vsPov .vpvGate button[data-g=pass]{background:#ffd23a;color:#3a2300}
#vsPov .vpvGate button[data-g=close]{background:#fff}
`;
let cssOn = false;
const EVT = { c: '捕った!', t: '送球', d: '飛び込み', j: 'ジャンプ' };

class PovPlayer {
  constructor() { this.on = false; this._v = new THREE.Vector3(); this._q = new THREE.Vector3(); }
  get A() { return window.__app || null; }
  // o: { views: { opp: { rec, name }, me: { rec, name } }, who: 'opp'|'me', path, k, scene: 文字, res: { opp, me } }
  open(o) {
    const A = this.A, R = A && A.replay, d = A && A.defense;
    if (!A || !R || !d || !d.ctx || !d.ctx.camera) return false;
    if (R.on) return false;
    if (!cssOn) { const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); cssOn = true; }
    this.o = o; this.who = o.who || 'opp'; this.speed = 1; this.playing = true; this.gated = false;
    const cam = this.cam = d.ctx.camera;
    this.saved = { pos: cam.position.clone(), rot: cam.rotation.clone(), fov: cam.fov, near: cam.near };
    // 世界の時計を止めて、こちらの tick で描く(main.js はリプレイ(js/replay.js)の on の間、世界を進めずに replay.tick だけ呼ぶ。その口を借りる)
    this.R = R; R.on = true; R.tick = (dt) => this.tick(dt); R.close = () => this.close();
    try { R.h.hide(true); } catch (e) { /* */ }
    document.body.classList.remove('replayOn'); document.body.classList.add('vsPovOn');
    this.hid = [];
    const hideObj = (x) => { if (x && x.visible) { this.hid.push(x); x.visible = false; } };
    try { hideObj(d.ballView && d.ballView.mesh); hideObj(A.fpGlove); hideObj(d.ring); hideObj(d.group); hideObj(d.ctx.meFig && d.ctx.meFig() && d.ctx.meFig().root); } catch (e) { /* */ }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.0366, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.ball.frustumCulled = false; this.ball.renderOrder = 5; this.ball.visible = false;
    A.scene.add(this.ball);
    this.el = document.createElement('div'); this.el.id = 'vsPov';
    this.el.innerHTML = `<div class="vpvTop"><b></b><small></small></div><div class="vpvPop"></div>
      <div class="vpvBot"><div class="vpvBar"><i></i></div><div class="vpvGate" hidden></div><div class="vpvBtns">
        <button type="button" data-p="play">一時停止</button><button type="button" data-p="slow">0.5倍</button><button type="button" data-p="again">もう一度</button>
        <button type="button" data-p="close">閉じる</button><button type="button" data-p="who"></button></div></div>`;
    for (const t of ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'wheel']) this.el.addEventListener(t, (e) => e.stopPropagation(), t === 'touchstart' || t === 'wheel' ? { passive: true } : undefined);
    this.el.addEventListener('click', (e) => this.onClick(e));
    document.body.append(this.el);
    this.onKey = (e) => { if (e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') this.close(); else this.toggle(); } };
    addEventListener('keydown', this.onKey, true);
    this.on = true;
    this.load(this.who);
    return true;
  }
  load(who) {
    const V = this.o.views[who] ? who : 'opp';
    this.who = V; const v = this.o.views[V];
    this.rec = v.rec;
    this.ev = (v.rec.ev || []).slice().sort((a, b) => a[1] - b[1]);
    this.ct = (this.ev.find((e) => e[0] === 'c') || [])[1];
    this.th = this.ev.find((e) => e[0] === 't') || null;
    this.tA = v.rec.t0; this.tB = v.rec.t0 + (v.rec.n - 1) * v.rec.step + 0.4;
    this.t = this.tA; this.popT = -1; this.shown = new Set();
    const q = this.el.querySelector('.vpvTop');
    q.querySelector('b').textContent = `${v.name}${V === 'me' ? '' : 'さん'}の目線・${this.o.k + 1}球目`;
    q.querySelector('small').textContent = [this.o.scene, v.res ? `結果: ${v.res}` : '', this.o.note || ''].filter(Boolean).join('・');   // 12/5 monet1213 note: 今週の無料で見ている時
    const w = this.el.querySelector('[data-p=who]'), other = V === 'opp' ? 'me' : 'opp';
    w.textContent = this.o.views[other] ? (other === 'me' ? '自分の目線に切り替える' : `${this.o.views.opp.name}さんの目線に切り替える`) : '';
    w.classList.toggle('hide', !this.o.views[other]); w.style.display = this.o.views[other] ? '' : 'none';
    this.playing = true; this.paint();
  }
  onClick(e) {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.g) { const o = this.o; if (b.dataset.g === 'close') this.close(); else if (o && o.gateAct) o.gateAct(b.dataset.g); return; }   // 12/5 monet1213 1 秒で止めた後の札
    if (this.gated) return;
    const p = b.dataset.p;
    if (p === 'play') this.toggle();
    else if (p === 'slow') { this.speed = this.speed === 1 ? 0.5 : 1; }
    else if (p === 'again') { this.t = this.tA; this.shown = new Set(); this.playing = true; }
    else if (p === 'who') { this.load(this.who === 'opp' ? 'me' : 'opp'); }
    else if (p === 'close') { this.close(); return; }
    this.paint();
  }
  // 12/5 monet1213: 止めて、下の板のボタンを「続きは月パス・年パスで」の札に替える(閉じるは同じ大きさのまま)
  gate() {
    this.gated = true; this.playing = false; this.t = Math.min(this.t, this.tA + this.o.preview);
    const g = this.el && this.el.querySelector('.vpvGate'), bs = this.el && this.el.querySelector('.vpvBtns'); if (!g) return;
    g.innerHTML = this.o.gate ? this.o.gate(this) : '<div><button type="button" data-g="close">閉じる</button></div>';
    g.hidden = false; if (bs) bs.style.display = 'none';
    this.paint();
  }
  toggle() { if (this.gated) return; if (!this.playing && this.t >= this.tB - 0.01) { this.t = this.tA; this.shown = new Set(); } this.playing = !this.playing; this.paint(); }
  paint() {
    if (!this.el) return;
    const pb = this.el.querySelector('[data-p=play]'); pb.textContent = this.playing ? '一時停止' : '再生';
    this.el.querySelector('[data-p=slow]').classList.toggle('on', this.speed !== 1);
  }
  // t 秒(打った時から)の目の位置と向き。10 回/秒の点をなめらかにつなぐ(Catmull-Rom)
  pose(t, out) {
    const r = this.rec, f = Math.max(0, Math.min(r.n - 1, (t - r.t0) / r.step)), i = Math.min(r.n - 2, Math.floor(f)), u = f - i, s = r.s;
    const at = (j, k) => s[Math.max(0, Math.min(r.n - 1, j)) * 5 + k];
    for (let k = 0; k < 5; k++) {
      const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k);
      out[k] = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
    }
    return out;
  }
  tick(dt) {
    if (!this.on) return;
    if (this.playing) { this.t += dt * (this.o && this.o.speedAt ? this.o.speedAt(this.t, this) : this.speed); /* 12/2 vsmon: 書き出しは捕る前後をゆっくり(speedAt) */ if (this.t >= this.tB) { this.t = this.tB; this.playing = false; this.paint(); } }
    if (this.o && this.o.preview && !this.gated && this.t >= this.tA + this.o.preview) this.gate();   // 12/5 monet1213 最初の o.preview 秒だけ
    const cam = this.cam, P = this.pose(this.t, this._p || (this._p = [0, 0, 0, 0, 0]));
    cam.position.set(P[0], P[1], P[2]); cam.rotation.set(P[4], P[3], 0);
    if (Math.abs(cam.fov - lastFov) > 0.01) { cam.fov = lastFov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.ballAt(this.t);
    // 合図の字(捕った!・送球・飛び込み・ジャンプ)
    const pop = this.el.querySelector('.vpvPop');
    for (let k = 0; k < this.ev.length; k++) { const e = this.ev[k]; if (!this.shown.has(k) && this.t >= e[1] && this.t < e[1] + 0.6) { this.shown.add(k); pop.textContent = EVT[e[0]] || ''; pop.classList.add('on'); this.popT = this.t; } }
    if (this.popT >= 0 && (this.t - this.popT > 0.9 || this.t < this.popT)) { pop.classList.remove('on'); this.popT = -1; }
    const bar = this.el.querySelector('.vpvBar i'); bar.style.width = `${Math.round(((this.t - this.tA) / Math.max(0.1, this.tB - this.tA)) * 1000) / 10}%`;
    try { this.R.h.render(dt); } catch (e) { /* */ }
    if (this.o && this.o.onFrame) { try { this.o.onFrame(this); } catch (e) { /* */ } }   // 12/2 vsmon: 描いた直後に縦の動画へ写す
  }
  ballAt(t) {
    const b = this.ball, path = this.o.path, cam = this.cam, v = this._v;
    let vis = false;
    if (path && t >= 0 && (this.ct == null || t < this.ct)) { samplePath(path, t, v); vis = true; }
    else if (this.ct != null && t >= this.ct && (!this.th || t < this.th[1])) {   // 手の中(グラブの辺り)
      v.set(0.2, -0.24, -0.6).applyQuaternion(cam.quaternion).add(cam.position); vis = true;
    } else if (this.th && t >= this.th[1]) {
      const P0 = this.pose(this.th[1], this._p0 || (this._p0 = [0, 0, 0, 0, 0])), x0 = P0[0], y0 = P0[1] - 0.2, z0 = P0[2], x1 = this.th[2], z1 = this.th[3], y1 = 1.3;
      const L = Math.hypot(x1 - x0, z1 - z0), T = Math.max(0.25, L / 30), u = (t - this.th[1]) / T;
      if (u <= 1.05) { const w = Math.min(1, u); v.set(x0 + (x1 - x0) * w, y0 + (y1 - y0) * w + 4 * L * 0.025 * w * (1 - w), z0 + (z1 - z0) * w); vis = true; }
    }
    b.visible = vis;
    if (vis) { b.position.copy(v); b.scale.setScalar(ballVisScale(v.distanceTo(cam.position), cam)); }
  }
  close() {
    if (!this.on) return;
    this.on = false;
    const R = this.R; delete R.tick; delete R.close; R.on = false;
    for (const x of this.hid) x.visible = true; this.hid = [];
    try { R.h.hide(false); } catch (e) { /* */ }
    document.body.classList.remove('vsPovOn', 'replayOn');
    const cam = this.cam, s = this.saved;
    if (cam && s) { cam.position.copy(s.pos); cam.rotation.copy(s.rot); if (cam.fov !== s.fov) { cam.fov = s.fov; cam.updateProjectionMatrix(); } }
    if (this.ball) { this.ball.parent && this.ball.parent.remove(this.ball); this.ball.geometry.dispose(); this.ball.material.dispose(); this.ball = null; }
    removeEventListener('keydown', this.onKey, true);
    if (this.el) this.el.remove(); this.el = null;
    const cb = this.o && this.o.onClose; this.o = null;
    try { this.A.render(1); } catch (e) { /* */ }
    if (cb) cb();
  }
}
export const player = new PovPlayer();
export { putN, reader };   // 12/2 vsmon: 打球の道筋・好プレーを同じ詰め方で

// ---------------------------------------------------------------- 結果の画面のボタン(versus.js から呼ぶ)
const BTN_CSS = '.vsTbl td.rp button{display:block;width:100%}.vsTbl td.rp button+button{margin-top:4px}.vsTbl td.rp button.vsPovB{background:linear-gradient(180deg,#123a8c,#06143a);color:#ffd23a}'
  + '.vsTbl td.rp button.vsPovB[disabled]{opacity:.6;cursor:default}.vsTbl td.rp button.vsPovNo{white-space:normal;max-width:8.5em;font-size:11px;line-height:1.25;padding:4px 8px;color:#fff}@media (max-width:480px){.vsPovB .vpvL{display:none}}'
  + '.vsTbl td.rp button.vsPovSeen{white-space:normal;max-width:6.6em;min-height:34px;padding:3px 8px;line-height:1.2;border-radius:12px}';   // 12/5 monet1213 「相手はこう見えていた」は 2 行に折り返す(スマホの幅に収める)
let btnCss = false;
// ボタンの字: 人との対戦だけ(ボット戦は出さない)。ルールが出る前(自分の pv が断られた)は「準備中」
export function btnHtml(V, k, seen) {   // 12/5 monet1213 seen: 取れなかった・相手が取った打球の行は「相手はこう見えていた」(押した時は vs_mon.js の seenOpen)
  const M = V.m; if (!M || M.bot || OFF) return '';
  if (!btnCss) { const st = document.createElement('style'); st.textContent = BTN_CSS; document.head.append(st); btnCss = true; }
  if (V.extPv === false) return `<button type="button" class="vsPovB" data-pov="${k}" disabled><span class="vpvL">相手の</span>目線 準備中</button>`;
  if (seen) return `<button type="button" class="vsPovB vsPovSeen" data-povs="${k}">相手はこう見えていた</button>`;
  return `<button type="button" class="vsPovB" data-pov="${k}">相手の目線<span class="vpvL">で見る</span></button>`;
}
// h: { sceneText, codeT }(versus.js の物)。字はボタンに出す
export async function openFor(V, k, btn, h = {}) {
  const M = V.m; if (!M || M.bot) return;
  const say = (s) => { if (btn) { btn.textContent = s; btn.disabled = true; btn.classList.add('vsPovNo'); } };
  if (V.extPv === false) { say('相手の目線 準備中'); return; }
  const O = M.opp;
  let raw = O.pv && O.pv[k];
  if (!raw) {   // 最後の球が遅れて届いた時・読み落とした時は 1 回読み直す(m は 30 分残る)
    if (btn) btn.textContent = '読み込み中…';
    try { const j = await V.net.req(`m/${M.mid}/${O.uid}/pv`, 'GET'); O.pv = fromDb(j); raw = O.pv[k]; } catch (e) { /* */ }
    if (V.m !== M) return;
    if (btn) btn.innerHTML = btn.dataset.povs != null ? '相手はこう見えていた' : '相手の目線<span class="vpvL">で見る</span>';
  }
  const opp = raw ? dec(raw) : null;
  if (!opp) { say('この相手の目線の記録はありません'); return; }
  const mine = M.pv && M.pv[k] ? dec(M.pv[k]) : null;
  let oppName = O.n; try { if (V.oppShown) oppName = V.oppShown(O.uid, O.raw || O.n); } catch (e) { /* */ }
  const codeT = h.codeT || ((c) => c);
  const sc = M.scenes && M.scenes[k] && h.sceneText ? h.sceneText(M.scenes[k]) : '';
  const views = { opp: { rec: opp, name: oppName, res: O.r && O.r[k] ? codeT(O.r[k], M.pos) : '' } };
  if (mine) views.me = { rec: mine, name: '自分', res: M.my && M.my[k] ? codeT(M.my[k], M.pos) : '' };
  // 12/5 monet1213 h.preview(秒)・h.gate(止めた後の札)・h.gateAct・h.note。1 秒だけの時は自分の目線への切り替えも出さない
  if (h.preview) delete views.me;
  if (!player.open({ views, who: 'opp', path: M.bp && M.bp[k], k, scene: sc, preview: h.preview || 0, gate: h.gate, gateAct: h.gateAct, note: h.note || '' })) say('いまは再生できません');
}
