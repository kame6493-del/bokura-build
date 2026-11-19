// 迷わない案内(11/18 夜、持ち主「どこから球場内に入ればいいか分からない」)
// 画面の右上に小さな丸い地図(自分の向きが上)と、近くの入口への矢印の札(「席へ」「コンコースへ」「グラウンドへ」「入場口へ」)。
// 道の一覧は passages.js(models/passages.json)から。歩く・観戦の時だけ出す。見た目は UI v5(紺の地・黄の強調・白に紺の縁の字)。
export class Wayfind {
  constructor({ passages, getState, isTouch }) {
    this.P = passages; this.getState = getState; this.touch = isTouch;
    this.items = passages ? passages.nav().filter((it) => it.kind !== 'void' && it.kind !== 'rail' && it.kind !== 'solid' && it.kind !== 'plaza' && it.kind !== 'patch' && it.kind !== 'hide' && !(it.kind === 'path' && !it.label)) : [];
    this.el = null; this.t = 0; this.on = false;
    if (!this.items.length) return;
    const el = document.createElement('div'); el.id = 'wayf';
    el.innerHTML = '<canvas width="240" height="240"></canvas><div class="wf-chip"><i class="wf-arrow"></i><span class="wf-txt"></span></div>';
    document.body.appendChild(el); this.el = el;
    this.cv = el.querySelector('canvas'); this.g = this.cv.getContext('2d');
    this.chip = el.querySelector('.wf-chip'); this.arrow = el.querySelector('.wf-arrow'); this.txt = el.querySelector('.wf-txt');
    const st = document.createElement('style');
    st.textContent = `#wayf{position:fixed;right:10px;top:64px;z-index:6;display:none;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;font-family:var(--v5-head,"Meiryo",sans-serif)}
#wayf canvas{width:120px;height:120px;border-radius:50%;background:rgba(6,38,74,.62);border:3px solid rgba(255,255,255,.85);box-shadow:0 3px 0 rgba(0,0,0,.3)}
#wayf .wf-chip{display:flex;align-items:center;gap:6px;max-width:220px;padding:5px 10px 5px 6px;border-radius:14px;background:rgba(6,38,74,.72);border:2px solid var(--v5-yellow,#fdc803);
 color:#fff;font-weight:900;font-size:14px;line-height:1.2;-webkit-text-stroke:0;text-shadow:0 1px 0 rgba(0,0,0,.5)}
#wayf .wf-arrow{flex:0 0 22px;height:22px;background:var(--v5-yellow,#fdc803);clip-path:polygon(50% 0,100% 55%,68% 55%,68% 100%,32% 100%,32% 55%,0 55%);transition:transform .15s}
#wayf.hide-chip .wf-chip{display:none}
@media (max-width:640px),(pointer:coarse){#wayf{top:58px;right:6px}#wayf canvas{width:92px;height:92px}#wayf .wf-chip{font-size:12px;max-width:170px}}`;
    document.head.appendChild(st);
  }
  setVisible(v) { this.on = v; if (this.el) this.el.style.display = v ? 'flex' : 'none'; }
  // その時の場所から、出す案内を決める
  _target(s) {
    const near = (pick, kind, end) => {
      let best = null, bd = 1e9;
      for (const it of this.items) {
        if (kind && !kind.includes(it.kind)) continue; if (pick && !pick(it)) continue;
        const p = end === 'b' ? it.b : it.a; const d = Math.hypot(p[0] - s.x, p[2] - s.z) + Math.abs(p[1] - s.y) * 2;
        if (d < bd) { bd = d; best = { it, p, d }; }
      }
      return best;
    };
    const r = Math.hypot(s.x, s.z + 40);
    const onField = s.y < 0.7 && s.fieldIn;
    if (onField) { const b = near((it) => it.side === 'bench', ['path'], 'a'); if (b) return { ...b, text: `グラウンドの外へ: ${b.it.label}` }; }
    if (s.onStand) { const v = near(null, ['vom'], 'b'); if (v) return { ...v, text: `コンコースへ(${v.it.label}の通路口)` }; }
    if (s.outside) { const g = near(null, ['gate'], 'a'); if (g) return { ...g, text: `入場口へ: ${g.it.n ? g.it.n + ' ゲート' : g.it.label}` }; }
    const v = near(null, ['vom'], 'a'); if (v) return { ...v, text: `席へ: ${v.it.label}` };
    return null;
  }
  update() {
    if (!this.el || !this.on) return;
    const s = this.getState(); if (!s) return;
    const now = performance.now(), lp = this.lp; if (now - this.t < 120 && lp && Math.hypot(s.x - lp[0], s.z - lp[1]) < 1 && Math.abs(s.yaw - lp[2]) < 0.2) return;
    this.t = now; this.lp = [s.x, s.z, s.yaw];
    const tg = this._target(s);
    // 地図(自分の向きが上、半径 70 m)
    const g = this.g, W = 240, R = 70, k = (W / 2 - 8) / R, cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    const toMap = (x, z) => { const dx = x - s.x, dz = z - s.z; const u = dx * cy - dz * sy, v = dx * sy + dz * cy; return [W / 2 + u * k, W / 2 + v * k]; };
    g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 3, 0, 7); g.clip();
    // ダイヤモンドと外野の線(目安)
    g.strokeStyle = 'rgba(160,230,160,.55)'; g.lineWidth = 3; g.beginPath();
    for (const [x, z] of [[0, 0], [19.07, -19.4], [0, -38.8], [-19.07, -19.4], [0, 0]]) { const [a, b] = toMap(x, z); g.lineTo(a, b); } g.stroke();
    g.beginPath(); for (let a = -45; a <= 45; a += 5) { const t = a * Math.PI / 180, [p, q] = toMap(Math.sin(t) * 105, -Math.cos(t) * 105 + 0); a === -45 ? g.moveTo(p, q) : g.lineTo(p, q); } g.stroke();
    for (const it of this.items) {
      const [a, b] = toMap(it.a[0], it.a[2]);
      g.fillStyle = it.kind === 'gate' ? '#3ddc84' : it.kind === 'vom' ? '#fdc803' : '#6ec6ff';
      g.beginPath(); if (it.kind === 'gate') g.rect(a - 6, b - 6, 12, 12); else g.arc(a, b, 5.5, 0, 7); g.fill();
      if (it.kind === 'gate' && it.n) { g.fillStyle = '#06264a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(it.n), a, b + 0.5); }
    }
    if (tg) { const [a, b] = toMap(tg.p[0], tg.p[2]); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 10, 0, 7); g.stroke(); }
    g.restore();
    // 自分(上向きの三角)
    g.fillStyle = '#fff'; g.strokeStyle = '#06264a'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, W / 2 - 13); g.lineTo(W / 2 + 9, W / 2 + 9); g.lineTo(W / 2, W / 2 + 4); g.lineTo(W / 2 - 9, W / 2 + 9); g.closePath(); g.stroke(); g.fill();
    // 札: 目当てへの向き(画面の上が前)と距離
    if (tg && tg.d > 2.5) {
      const [a, b] = toMap(tg.p[0], tg.p[2]); const ang = Math.atan2(a - W / 2, -(b - W / 2));
      this.arrow.style.transform = `rotate(${ang}rad)`; this.txt.textContent = `${tg.text} ${Math.round(tg.d)} m`; this.el.classList.remove('hide-chip');
    } else this.el.classList.add('hide-chip');
  }
}
