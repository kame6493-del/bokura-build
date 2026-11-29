// 11/29 夜 持ち主「リアルタイムで誰がどこにいるか分かるようにしてください」「スマホ版からでも軽く見れるようにしてください」
// ・右上の小さな地図と全体の地図(M)に、同じ部屋のほかの人を色の点で(補間した位置 = js/online.js の p.pos。読みの量は増やさない)。名前は全体の地図だけ(重なる時は省く)
// ・「この部屋 n 人」の札を 1 タップで部屋の人の一覧(名前・いまいる場所の言葉・距離・向きの矢印)。名前を押すとその人の方を向き、地図でその人を光らせ、画面の端に矢印を数秒
// ・画面の外のほかの人は、画面の端に小さな矢印+名前(近い順に 3 人まで・60 m 以内)
// 軽く: 点・一覧・矢印は 0.25 秒おき、DOM は作り直さず使い回す。?nowhereis=1 で出さない
const params = new URLSearchParams(location.search);
const app = () => window.__app;
const ON = () => window.__online && window.__online.inst;
const IS_TOUCH_ = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const IS_TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const COLS = ['#ff6b6b', '#4dd4ff', '#ffd23f', '#7cf07c', '#ff9de2', '#b18cff', '#ffa94d', '#5ce1c6'];
const colOf = (uid) => { let h = 0; for (const c of String(uid)) h = (h * 31 + c.charCodeAt(0)) | 0; return COLS[Math.abs(h) % COLS.length]; };
const esc = (t) => String(t || '').replace(/[<>&"]/g, '');
const L = (navigator.language || 'ja').slice(0, 2);
const TX = L === 'en' ? { title: 'People in this room', none: 'Nobody else is here yet', m: 'm', tap: 'Tap a name to look that way' }
  : L === 'ko' ? { title: '이 방의 사람', none: '아직 다른 사람이 없어요', m: 'm', tap: '이름을 누르면 그쪽을 봐요' }
  : { title: 'この部屋の人', none: 'まだほかの人はいません', m: 'm', tap: '名前を押すと その人の方を向きます' + (IS_TOUCH_ ? '' : '(L で閉じる)') };

// いまいる場所の言葉(「一塁側の内野席」「外野の芝」「売店の前」「グラウンド」など)
export function placeWord(x, y, z) {
  const A = app(); const wf = A && A.wayfind;
  const deg = Math.atan2(x, -z) * 180 / Math.PI, r = Math.hypot(x, z);   // 0 = センター、+ = 一塁(ライト)側
  const fence = wf && wf.o && wf.o.fence ? wf.o.fence(Math.max(-50, Math.min(50, deg))) : 100;
  const side = x >= 0 ? '一塁側' : '三塁側';
  if (y < 0.9 && Math.abs(deg) <= 48 && r < fence - 0.5) return r < 31 ? 'グラウンド(内野)' : '外野の芝';
  if (y < 0.9 && Math.abs(deg) > 48 && Math.abs(deg) < 120 && r < 45) return 'グラウンド(ファウルゾーン)';
  const S = wf && wf.o && wf.o.seats; let seat = false;
  if (S && S.n) for (let i = 0; i < S.n; i += 3) { const dx = S.x[i] - x; if (dx > 2.5 || dx < -2.5) continue; const dz = S.z[i] - z; if (dz > 2.5 || dz < -2.5) continue; if (Math.abs(S.y[i] - y) < 2.5) { seat = true; break; } }
  if (seat) {
    if (Math.abs(deg) <= 45 && r > fence - 2) return Math.abs(deg) < 15 ? 'センターの外野席' : deg > 0 ? 'ライトの外野席' : 'レフトの外野席';
    if (Math.abs(deg) > 150) return 'バックネット裏の席';
    return `${side}の内野席`;
  }
  const marks = (wf && wf.marks) || [];
  for (const m of marks) if (m.t === 'shop' && m.p && Math.hypot(m.p[0] - x, m.p[2] - z) < 7 && Math.abs((m.p[1] || 0) - y) < 4) return '売店の前';
  let gr = 0, gn = 0; for (const it of (wf && wf.items) || []) if (it.kind === 'gate' && it.a) { gr += Math.hypot(it.a[0], it.a[2] + 40); gn++; }
  if (gn && Math.hypot(x, z + 40) > gr / gn - 1) return '球場の外';
  return `${Math.abs(deg) > 150 ? 'バックネット裏' : side}のコンコース`;
}

class WhereIs {
  constructor() {
    this.t = 0; this.hl = null; this.hlT = 0; this.rows = new Map(); this.arrows = [];
    this.css(); this.build();
    const self = this;
    const dots = (g, toMap, kind, labels, boxes) => self.dots(g, toMap, kind, labels, boxes);
    dots.live = false; window.__wfDots = dots; this.dotsFn = dots;
    // PC: L キーで一覧(マウスを捕まえている間は札を押せないので)。一覧は名前を押す時だけ矢印が要る
    addEventListener('keydown', (e) => { if (e.code !== 'KeyL' || e.repeat || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return; const I = ON(); if (!I || !I.active) return; this.show(!this.open); });
    const loop = () => { try { this.tick(); } catch (e) { /* 見た目だけ */ } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  css() {
    const st = document.createElement('style'); st.textContent = `
#onl .cnt.wi{pointer-events:auto;cursor:pointer}
#onl .cnt.wi::after{content:" ▾";font-size:10px;opacity:.8}
body:not(.touch) #onl .cnt.wi::after{content:" L ▾"}
#wiList{position:fixed;right:max(10px,env(safe-area-inset-right));top:calc(max(10px,env(safe-area-inset-top)) + 150px);z-index:32;width:min(280px,calc(100vw - 24px));max-height:min(320px,calc(100dvh - 180px));overflow:auto;background:rgba(8,22,48,.9);color:#fff;border:2px solid rgba(255,255,255,.7);border-radius:14px;padding:6px;font:700 13px/1.35 "Hiragino Sans","Yu Gothic",sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.45)}
#wiList.hide{display:none}
#wiList .hd{display:flex;align-items:center;gap:6px;padding:2px 4px 6px;font-weight:900;color:#ffd65a}
#wiList .hd span{flex:1}
#wiList .hd button{width:34px;height:34px;border-radius:10px;border:0;background:rgba(255,255,255,.15);color:#fff;font:900 16px sans-serif}
#wiList .r{display:flex;align-items:center;gap:8px;width:100%;min-height:42px;padding:4px 6px;border:0;border-radius:10px;background:rgba(255,255,255,.06);color:#fff;text-align:left;margin-top:4px;font:inherit;cursor:pointer}
#wiList .r i{flex:0 0 12px;height:12px;border-radius:50%;border:2px solid #fff}
#wiList .r .n{flex:1;min-width:0}
#wiList .r .n b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wiList .r .n small{display:block;font-size:11px;opacity:.85;font-weight:700}
#wiList .r .d{flex:0 0 auto;display:flex;align-items:center;gap:4px;font-size:12px}
#wiList .r .d u{display:inline-block;width:16px;height:16px;background:#ffd65a;clip-path:polygon(50% 0,100% 55%,68% 55%,68% 100%,32% 100%,32% 55%,0 55%);text-decoration:none}
#wiList .em,#wiList .tp{padding:6px;font-size:12px;opacity:.85}
.wiEdge{position:fixed;z-index:8;pointer-events:none;display:flex;align-items:center;gap:3px;transform:translate(-50%,-50%);font:800 11px/1 "Hiragino Sans","Yu Gothic",sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 3px #000;white-space:nowrap}
.wiEdge u{display:inline-block;width:14px;height:14px;clip-path:polygon(50% 0,100% 55%,68% 55%,68% 100%,32% 100%,32% 55%,0 55%);text-decoration:none}
.wiEdge.hide{display:none}
.wiEdge.hl{font-size:13px}.wiEdge.hl u{width:20px;height:20px}
body.photo .wiEdge,body.replayOn .wiEdge,body.photo #wiList,body.replayOn #wiList{display:none!important}
@media (orientation:landscape) and (max-height:520px){#wiList{top:calc(max(8px,env(safe-area-inset-top)) + 92px);right:calc(max(12px,env(safe-area-inset-right)) + 136px);max-height:calc(100dvh - 104px)}}`;
    document.head.appendChild(st);
  }
  build() {
    const el = document.createElement('div'); el.id = 'wiList'; el.className = 'hide';
    el.innerHTML = `<div class="hd"><span>${TX.title}</span><button type="button" aria-label="閉じる">×</button></div><div class="rs"></div><div class="em hide">${TX.none}</div><div class="tp">${TX.tap}</div>`;
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation(), ev === 'touchstart' ? { passive: true } : undefined);
    el.querySelector('.hd button').addEventListener('click', (e) => { e.stopPropagation(); this.show(false); });
    document.body.appendChild(el); this.el = el; this.rs = el.querySelector('.rs'); this.em = el.querySelector('.em');
    for (let i = 0; i < 3; i++) { const a = document.createElement('div'); a.className = 'wiEdge hide'; a.innerHTML = '<u></u><span></span>'; document.body.appendChild(a); this.arrows.push(a); }
  }
  show(v) { this.open = v; this.el.classList.toggle('hide', !v); if (v) { this.t = 0; this.tick(true); } }
  // ほかの人(見えている・補間した位置)
  peers() {
    const I = ON(); if (!I || !I.active) return [];
    const out = [];
    for (const p of I.peers.values()) { if (!p.F || !p.F.root.visible || !p.pos) continue; out.push(p); }
    return out;
  }
  me() { const A = app(); const s = A && A.wayState && A.wayState(); return s; }
  // 地図に描く(js/wayfinding.js から)。mini = 右上の丸い地図(点だけ)、big = 全体の地図(点と名前)
  dots(g, toMap, kind, labels, boxes) {
    const ps = this.peers(); this.dotsFn.live = ps.length > 0; if (!ps.length) return;
    const now = performance.now(), R = kind === 'mini' ? 7 : 8; this._mb = [];
    for (const p of ps) {
      const [a, b] = toMap(p.pos.x, p.pos.z); const hl = this.hl === p.uid && now < this.hlT;
      if (hl) { const k = 0.5 + 0.5 * Math.sin(now / 120); g.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * k})`; g.lineWidth = 4; g.beginPath(); g.arc(a, b, R + 6 + k * 4, 0, 7); g.stroke(); }
      g.beginPath(); g.arc(a, b, R, 0, 7); g.fillStyle = colOf(p.uid); g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#06264a'; g.stroke();
      if (kind === 'mini') { const t = String(p.d.n || '').slice(0, 6); if (t && !(this._mb || []).some((q) => Math.abs(q[0] - a) < 46 && Math.abs(q[1] - b) < 16)) { (this._mb = this._mb || []).push([a, b]); g.font = '800 15px "Hiragino Sans","Yu Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 4; g.strokeStyle = '#06264a'; g.strokeText(t, a, b + R + 1); g.fillStyle = '#fff'; g.fillText(t, a, b + R + 1); } }
      if (kind === 'big' && labels) { labels.push({ x: a, y: b + R + 3, ay: b - R - 3, t: String(p.d.n || '').slice(0, 10), pri: hl ? 7 : 5, col: colOf(p.uid), small: true }); if (boxes) boxes.push([a - R, b - R, 2 * R, 2 * R]); }
    }
  }
  tick(force) {
    if (params.has('nowhereis')) return;
    const now = performance.now(); if (!force && now - this.t < 250) return; this.t = now;
    const I = ON(), A = app();
    // 札「この部屋 n 人」を押せるように
    const cnt = I && I.el && I.el.querySelector('.cnt');
    if (cnt && !cnt.classList.contains('wi')) { cnt.classList.add('wi'); cnt.setAttribute('role', 'button'); for (const ev of ['pointerdown', 'mousedown', 'touchstart']) cnt.addEventListener(ev, (e) => e.stopPropagation(), ev === 'touchstart' ? { passive: true } : undefined); cnt.addEventListener('click', (e) => { e.stopPropagation(); this.show(!this.open); }); }
    const live = !!(I && I.active && I.el && !I.el.classList.contains('hide'));
    if (!live) { if (this.open) this.show(false); for (const a of this.arrows) a.classList.add('hide'); return; }
    const s = this.me(); if (!s) return;
    const ps = this.peers(); const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    const rel = (p) => { const dx = p.pos.x - s.x, dz = p.pos.z - s.z; const u = dx * cy - dz * sy, v = dx * sy + dz * cy; return { d: Math.hypot(dx, dz), ang: Math.atan2(u, -v) }; };
    // 全体の地図が開いている時は描き直す(人が動くので)
    const wf = A.wayfind; if (wf && wf.mapOn && ps.length) { try { wf._draw(); } catch (e) { /* */ } }
    // 一覧(行は uid ごとに使い回す)
    if (this.open) {
      const seen = new Set(); const list = ps.map((p) => ({ p, ...rel(p) })).sort((a, b) => a.d - b.d);
      for (const it of list) {
        const p = it.p; seen.add(p.uid); let r = this.rows.get(p.uid);
        if (!r) { r = document.createElement('button'); r.type = 'button'; r.className = 'r'; r.innerHTML = '<i></i><span class="n"><b></b><small></small></span><span class="d"><u></u><em></em></span>'; r.addEventListener('click', (e) => { e.stopPropagation(); this.focus(p.uid); }); this.rows.set(p.uid, r); r._i = r.querySelector('i'); r._b = r.querySelector('b'); r._s = r.querySelector('small'); r._u = r.querySelector('u'); r._e = r.querySelector('em'); }
        r._i.style.background = colOf(p.uid);
        const nm = String(p.d.n || '?'); if (r._b.textContent !== nm) r._b.textContent = nm;
        if (!r._pw || now - r._pwT > 1000) { r._pw = placeWord(p.pos.x, p.pos.y, p.pos.z); r._pwT = now; }
        if (r._s.textContent !== r._pw) r._s.textContent = r._pw;
        r._u.style.transform = `rotate(${it.ang.toFixed(2)}rad)`; const dt = `${Math.round(it.d)} ${TX.m}`; if (r._e.textContent !== dt) r._e.textContent = dt;
        if (this.rs.lastChild !== r || r.parentNode !== this.rs) this.rs.appendChild(r);
      }
      for (const [u, r] of this.rows) if (!seen.has(u)) { r.remove(); this.rows.delete(u); }
      this.em.classList.toggle('hide', list.length > 0);
    }
    // 画面の外の人: 画面の端に矢印+名前(近い順に 3 人・60 m 以内)。光らせた人は遠くても出す
    const cam = A.camera; const W = innerWidth, H = innerHeight, M = IS_TOUCH ? 34 : 40;
    const out = [];
    if (cam && !document.body.classList.contains('photo') && !A.overlay) {
      cam.updateMatrixWorld();
      for (const p of ps) {
        const hl = this.hl === p.uid && now < this.hlT; const d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z);
        if (!hl && d > 60) continue;
        const v = p.pos.clone(); v.y += 1.6; v.project(cam);
        const behind = v.z > 1; let x = v.x, y = v.y; if (behind) { x = -x; y = -y; }
        if (!behind && Math.abs(x) < 0.98 && Math.abs(y) < 0.98 && !hl) continue;
        if (!behind && Math.abs(x) < 0.98 && Math.abs(y) < 0.98 && hl) continue;
        const k = 1 / Math.max(Math.abs(x), Math.abs(y), 1e-3); x *= k; y *= k;
        const sx = Math.min(W - M, Math.max(M, (x * 0.5 + 0.5) * W)), sy2 = Math.min(H - M * 2.2, Math.max(M * 2.2, (-y * 0.5 + 0.5) * H));
        out.push({ p, d, hl, sx, sy: sy2, ang: Math.atan2(x, y) });
      }
      out.sort((a, b) => (b.hl - a.hl) || (a.d - b.d));
    }
    this.arrows.forEach((a, i) => {
      const o = out[i]; if (!o) { a.classList.add('hide'); return; }
      a.classList.remove('hide'); a.classList.toggle('hl', o.hl);
      a.style.left = Math.round(o.sx) + 'px'; a.style.top = Math.round(o.sy) + 'px';
      const u = a.firstChild; u.style.background = colOf(o.p.uid); u.style.transform = `rotate(${o.ang.toFixed(2)}rad)`;
      const t = `${String(o.p.d.n || '?').slice(0, 8)} ${Math.round(o.d)}m`; const sp = a.lastChild; if (sp.textContent !== t) sp.textContent = t;
    });
  }
  // 一覧で名前を押した: その人の方を向く・地図で光らせる・端の矢印を数秒
  focus(uid) {
    const I = ON(), A = app(); const p = I && I.peers.get(uid); if (!p || !A) return;
    const me = A.player.pos; if (A.look) A.look(Math.atan2(-(p.pos.x - me.x), -(p.pos.z - me.z)), -0.08);
    this.hl = uid; this.hlT = performance.now() + 5000; this.t = 0;
    if (IS_TOUCH) this.show(false);
  }
}

const boot = () => { if (params.has('nowhereis')) return; if (!window.__app || !window.__online) { setTimeout(boot, 500); return; } window.__whereis = { inst: new WhereIs(), placeWord }; };
boot();
