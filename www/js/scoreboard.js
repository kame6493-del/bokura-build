// 球場の中のスコアボード(浜風の球場 = r8 の板の面 r7_scoreboard_face、屋根の球場 = dome_r9 のメインビジョン sign_scoreboard)。
// GLB に貼ってあった固定の絵を CanvasTexture に替え、遊びの状態から描き直す(中身が変わった時だけ)。
// 試合の状態は左上の点数板(ui.board)と同じ物を読む。ui.board / ui.digest を包んで、渡された物を覗くだけ(書き換えない)。
// 光源は足さない。面の材質の発光(emissiveMap)に同じ絵を入れて、夜も光って見えるようにする。
// 引き継ぎ: docs/スコアボードの引き継ぎ.md
import { POS_LABEL } from './rules.js';

// 打順(架空のチームの決まった並び)。番号は守備の番号(1 投手 … 9 右翼)
const ORDER = ['CF', '2B', 'SS', '1B', '3B', 'RF', 'LF', 'C', 'P'];   // 1 番 中堅 … 9 番 投手
const POS_KANA = { P: 'ピッチャー', C: 'キャッチャー', '1B': 'ファースト', '2B': 'セカンド', '3B': 'サード', SS: 'ショート', LF: 'レフト', CF: 'センター', RF: 'ライト' };
const FONT = "'Yu Gothic UI','Yu Gothic','Meiryo','Noto Sans JP','Hiragino Sans',sans-serif";
// 打席の結果の言葉(rules.js の resolveBIP / applyPitch と defense.js の場面の言葉)
const RE_HIT = /ヒット|安打|二塁打|三塁打|本塁打|ホームラン|ツーベース|ポテン/;
const RE_ERR = /エラー|失策/;
const RE_PA_END = /三振|四球|死球|ヒット|安打|二塁打|三塁打|本塁打|ホームラン|ツーベース|ポテン|ゴロ|フライ|ライナー|飛球|エラー|振り逃げ|併殺|犠|バント/;
// 時間帯ごとの試合の時刻(時計はここから、遊び始めてからの本当の経過で進む)
const CLOCK_BASE = { day: 13 * 60, evening: 17 * 60 + 20, night: 19 * 60 };

export class Scoreboard {
  constructor({ THREE, scene, stadium, getMode, getDefense, getPlay, getTime, getUI }) {
    Object.assign(this, { THREE, scene, stadium, getMode, getDefense, getPlay, getTime, getUI });
    this.faces = [];
    this.key = null;
    this.live = null;      // 左上の点数板に最後に渡された状態(ui.board の g)
    this.dgSeen = new WeakMap();
    this.trk = null;       // 試合ごとの数え(安打・失策・打者)
    this.clock0 = performance.now();
    this.lastEval = null;
  }
  // GLB を読んだ後に 1 回。面を探して CanvasTexture に替える
  attach(root) {
    const THREE = this.THREE;
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m = o.material;
      const kind = m.name === 'r7_scoreboard_face' ? 'board' : m.name === 'sign_scoreboard' ? 'vision' : null;
      if (!kind || this.faces.some((f) => f.mat === m)) return;
      // UV の範囲(面がテクスチャのどこを使っているか)
      const uv = o.geometry.attributes.uv;
      let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
      if (uv) for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      // 屋根の球場のビジョンは上下 2 枚の画面が 1 枚の絵を分けて使う(上 v 0.05〜0.45 幅 25 m、下 v 0.53〜0.98・u 0.09〜0.91 幅 19 m)。元の絵と同じ大きさで描く
      const W = kind === 'board' ? 2048 : 1672, H = kind === 'board' ? 572 : 941;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const tex = new THREE.CanvasTexture(cv);
      tex.flipY = false;   // glTF と同じ向き(UV の v = 0 が絵の上)
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      // 面が UV の一部だけを使っていても、絵がその範囲にぴったり入るように
      if (kind === 'board' && uv && (u1 - u0) > 0.01 && (v1 - v0) > 0.01 && ((u1 - u0) < 0.98 || (v1 - v0) < 0.98)) {
        tex.repeat.set(1 / (u1 - u0), 1 / (v1 - v0)); tex.offset.set(-u0 / (u1 - u0), -v0 / (v1 - v0));
      }
      m.map = tex; m.emissiveMap = tex; m.emissive = new THREE.Color(1, 1, 1);
      m.emissiveIntensity = kind === 'board' ? 1.9 : 1.6;
      m.color = new THREE.Color(1, 1, 1);
      m.toneMapped = true;
      m.needsUpdate = true;
      this.faces.push({ kind, mat: m, cv, g: cv.getContext('2d'), tex, uvr: [u0, u1, v0, v1], mesh: o });
    });
    this.key = null;
    return this.faces.length;
  }
  // ui.board / ui.digest を包む(中身は今までどおり。渡された状態を覗くだけ)
  wrapUI(ui) {
    const self = this;
    const ob = ui.board.bind(ui), od = ui.digest.bind(ui);
    ui.board = function (g) { try { if (g) self.live = { ...g, score: { ...g.score }, bases: (g.bases || []).slice() }; self.scanLog(); } catch (e) { /* 板が無くても遊べる */ } return ob(g); };
    ui.digest = function (s, lines) {
      try {
        const d = self.getDefense();
        if (s) {
          self.live = { ...s, score: { ...s.score }, bases: s.bases.slice() };
          if (d && d.dg) self.readDigest(d.dg, lines ? lines.length : 0);
        } else if (self.lastDg) self.readDigest(self.lastDg, Infinity);
      } catch (e) { /* 同上 */ }
      return od(s, lines);
    };
    addEventListener('defense-eval', (e) => { this.lastEval = e.detail; });
  }
  // 試合ごとの数え直し
  track() {
    const d = this.getDefense();
    const g = d && d.kind === 'game' ? d.g : null;
    if (!g) return null;
    if (!this.trk || this.trk.g !== g) this.trk = { g, logN: 0, H: { them: 0, us: 0 }, E: { them: 0, us: 0 }, themPA: 0, halfQ: [], halfSeen: new WeakSet() };
    // 後攻の攻撃(rules.js の simulateHalf)の打席の言葉 g.halfEvents。早送りで「N回裏」を見せた時に数える
    const he = g.halfEvents;
    if (he && !this.trk.halfSeen.has(he)) { this.trk.halfSeen.add(he); this.trk.halfQ.push(he); }
    return this.trk;
  }
  // 早送り(digest)の出来事の言葉: 表(相手の攻撃)の打席の結果から 先攻の安打・打者・後攻の失策を数える
  readDigest(dg, upto) {
    const t = this.track(); if (!t) return;
    this.lastDg = dg;
    let n = this.dgSeen.get(dg) || 0;
    const end = Math.min(dg.ev.length, upto);
    for (; n < end; n++) {
      const e = dg.ev[n]; if (!e || !e.t || !e.s) continue;
      const txt = e.t;
      if (/^\d+回裏/.test(txt)) {   // 後攻の攻撃: 自分の安打・相手の失策
        const hv = t.halfQ.shift() || [];
        for (const x of hv) { const l = x.split('・').pop(); if (RE_HIT.test(l)) t.H.us++; if (RE_ERR.test(l)) t.E.them++; }
        continue;
      }
      if (e.s.half !== 'top') continue;
      if (/^\d+回(表|裏)|スリーアウト|試合終了|プレイボール/.test(txt)) continue;
      // 1 つの言葉に 盗塁・暴投 などと打席の結果が「・」でつながっている
      const last = txt.split('・').pop();
      if (RE_PA_END.test(last)) t.themPA++;
      if (RE_HIT.test(last)) t.H.them++;
      if (RE_ERR.test(last)) t.E.us++;
    }
    this.dgSeen.set(dg, n);
    if (n >= dg.ev.length) this.lastDg = null;
  }
  // 自分が守った場面の結果(defense.js の applyResult が g.log に足す言葉)
  scanLog() {
    const t = this.track(); if (!t) return;
    const g = t.g, d = this.getDefense();
    while (t.logN < g.log.length) {
      const txt = g.log[t.logN++];
      if (txt === 'ファウル') continue;
      const pl = d.play;
      if (pl && pl.steal) continue;
      if (/三振/.test(txt)) { t.themPA++; continue; }
      t.themPA++;
      const br = d.batterRunner;
      const ev = this.lastEval; this.lastEval = null;
      if (txt === 'ホームラン') { t.H.them++; continue; }
      if (br && !br.out) {
        if (ev && ev.kind === 'miss' && /捕球|悪送球/.test(ev.text || '')) t.E.us++;
        else t.H.them++;
      }
    }
  }

  // ---------------------------------------------------------------- 毎こま(描き直しは中身が変わった時だけ)
  update() {
    if (!this.faces.length) return;
    const now = performance.now();
    if (this._t && now - this._t < 120) return;
    this._t = now;
    try { this.scanLog(); } catch (e) { /* */ }
    const st = this.state();
    const key = JSON.stringify(st);
    if (key === this.key) return;
    this.key = key;
    for (const f of this.faces) { if (f.kind === 'board') this.drawBoard(f, st); else this.drawVision(f, st); f.tex.needsUpdate = true; }
  }
  clock() {
    const base = CLOCK_BASE[this.getTime()] ?? CLOCK_BASE.day;
    const m = Math.floor(base + (performance.now() - this.clock0) / 60000) % 1440;
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  }
  // 歩く時の「本日の試合」の開始の時刻(架空。時計より少し後)
  startTime() { return { day: '13:30', evening: '17:30', night: '19:30' }[this.getTime()] || '13:30'; }
  // 板に出す中身(描く物だけ。これが変わったら描き直す)
  state() {
    const mode = this.getMode(), d = this.getDefense(), p = this.getPlay();
    const st = { clock: this.clock() };
    if (mode === 'defense' && d && d.kind === 'game' && d.g) {
      const g = d.g, t = this.track();
      const over = g.over && !d.dg;   // 早送りで最後の場面を見せている間は、点数板と同じ途中の状態
      const L = over ? g : (this.live || g);   // 試合が終わったら最後の状態
      st.kind = 'game';
      const inn = L.inning, half = L.half;
      const sum = (a, n) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] || 0; return s; };
      const them = [], us = [];
      for (let i = 0; i < inn - 1; i++) { them[i] = g.line.them[i] ?? 0; us[i] = g.line.us[i] ?? 0; }
      them[inn - 1] = L.score.them - sum(g.line.them, inn - 1);
      if (half !== 'top') us[inn - 1] = L.score.us - sum(g.line.us, inn - 1);
      // 9 回以降の表で試合が終わった(後攻が勝っていて裏をしない)時は ×
      if (over && half === 'top' && inn >= 9 && L.score.us > L.score.them) us[inn - 1] = 'X';
      Object.assign(st, { inn, half, them, us, R: [L.score.them, L.score.us], H: [t.H.them, t.H.us], E: [t.E.them, t.E.us],
        b: L.balls || 0, s: L.strikes || 0, o: Math.min(3, L.outs || 0), bases: (L.bases || []).map(Boolean), my: d.my,
        bat: half === 'top' ? t.themPA % 9 : -1, batN: Math.floor(t.themPA / 9) + 1, over,
        blink: over ? 0 : Math.floor(performance.now() / 600) % 2 });   // 攻撃中の今の回の欄を点滅させる(0.6 秒ごと)
    } else if (mode === 'defense' && d && d.kind === 'knock' && d.knock) {
      const k = d.knock, L = this.live || d.g || {};
      st.kind = 'knock';
      Object.assign(st, { n: Math.min(k.n + (d.play ? 1 : 0), k.N), N: k.N, caught: d.stats.caught, star: d.play && d.play.star ? d.play.star : 0,
        o: Math.min(3, L.outs || 0), bases: (L.bases || [false, false, false]).map(Boolean), my: d.my });
    } else if (mode === 'bat' && p) {
      const s = p.stats;
      st.kind = 'bat';
      Object.assign(st, { pitches: s.pitches, swings: s.swings, hr: s.hr, best: Math.round(s.best || 0), ev: Math.round(s.bestEv || 0), kmh: p.pitch && p.pitch.kmh ? Math.round(p.pitch.kmh) : null });
    } else if (mode === 'pitch' && p) {
      const m = p.mstats;
      st.kind = 'mound';
      Object.assign(st, { n: m.n, strikes: m.strikes, best: Math.round(m.best || 0), kmh: p.lastThrow ? Math.round(p.lastThrow.kmh) : null });
    } else st.kind = 'walk';
    return st;
  }

  // ---------------------------------------------------------------- 浜風の球場の板(横 29.8 m × 縦 8.3 m、絵は 2048 × 572)
  // 並びは本物の甲子園の板に合わせる: 左に先攻・後攻の校名、1〜12 回と 計・H・E、右に球速。下の段に B・S・O のランプ、両チームの打順、時計
  drawBoard(f, st) {
    const g = f.g, W = f.cv.width, H = f.cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H);
    const txt = (s, x, y, size, col, align = 'center', w = 900) => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(String(s), x, y); };
    const cell = (x, y, w, h, col) => { g.fillStyle = col || '#0c1412'; g.fillRect(x + 3, y + 3, w - 6, h - 6); };
    const lamp = (x, y, r, on, col) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = on ? col : '#1b2321'; g.fill(); if (on) { g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(); } };
    const WH = '#f4f6f2', YL = '#ffc93a', GR = '#9fb2ac';
    // 上の段: 回の見出し・2 チームの行
    const X0 = 300, CW = 82, NC = 12, XT = X0 + CW * NC + 26, TW = 100;
    const yH = 34, yA = 128, yB = 262, RH = 124;
    g.fillStyle = '#0a1110'; g.fillRect(0, 0, W, 332);
    if (st.kind === 'game') {
      // 攻撃中のチームの行は背景を少し明るく(本物の板の攻撃中の表示)
      if (!st.over) { g.fillStyle = '#1c2b26'; g.fillRect(0, (st.half === 'top' ? yA : yB) - RH / 2, W - 360, RH); }
      const first = Math.max(1, st.inn - NC + 1);   // 延長で 12 回を越えたら、見える回をずらす
      for (let i = 0; i < NC; i++) {
        const n = first + i, x = X0 + CW * i + CW / 2;
        const cur = n === st.inn;
        txt(n, x, yH, 44, cur ? YL : GR, 'center', 700);
        const live = cur && !st.over, aOn = live && st.half === 'top', bOn = live && st.half !== 'top';
        cell(X0 + CW * i, yA - RH / 2, CW, RH, aOn ? (st.blink ? '#4a3e0e' : '#2a2610') : null); cell(X0 + CW * i, yB - RH / 2, CW, RH, bOn ? (st.blink ? '#4a3e0e' : '#2a2610') : null);
        const a = st.them[n - 1], b = st.us[n - 1];
        if (a != null) txt(a, x, yA + 4, 108, aOn ? (st.blink ? '#fff2a0' : YL) : WH);
        if (b != null) txt(b, x, yB + 4, 108, bOn ? (st.blink ? '#fff2a0' : YL) : WH);
      }
      ['計', 'H', 'E'].forEach((h, i) => {
        const x = XT + TW * i + TW / 2;
        txt(h, x, yH, 44, GR, 'center', 700);
        cell(XT + TW * i, yA - RH / 2, TW, RH); cell(XT + TW * i, yB - RH / 2, TW, RH);
        const v = [st.R, st.H, st.E][i];
        txt(v[0], x, yA + 4, 108, YL); txt(v[1], x, yB + 4, 108, YL);
      });
      // 攻撃中のチームの印
      const atk = st.over ? null : st.half === 'top' ? 'a' : 'b', DIM = '#6f7c78';
      txt('相手', 30, yA + 4, 96, atk === 'b' ? DIM : WH, 'left'); txt('自分', 30, yB + 4, 96, atk === 'a' ? DIM : WH, 'left');
      lamp(262, yA, 22, atk === 'a', '#ff5a2a'); lamp(262, yB, 22, atk === 'b', '#ff5a2a');   // チーム名の横の攻撃中のランプ
    } else {
      this.boardBanner(g, st, txt, W);
    }
    // 右上: 球速
    txt('P 球速', 1690, 50, 44, GR, 'left', 700);
    txt(st.kmh != null ? st.kmh : '---', 1880, 170, 150, st.kmh != null ? YL : '#2a3532', 'right');
    txt('km/h', 1892, 196, 44, GR, 'left', 700);
    // 下の段
    g.fillStyle = '#05080a'; g.fillRect(0, 336, W, H - 336);
    const b = st.b || 0, s = st.s || 0, o = st.o || 0;
    const yL = [384, 460, 536];
    [['B', 3, b, '#3fe36a'], ['S', 2, s, '#ffcf2e'], ['O', 2, o, '#ff4a3a']].forEach(([lab, n, v, col], r) => {
      txt(lab, 46, yL[r] + 2, 70, WH);
      for (let i = 0; i < n; i++) lamp(130 + i * 78, yL[r], 30, i < v, col);
    });
    // 走者(塁のランプ)
    const bx = 470, by = 456, bs = 46, bases = st.bases || [false, false, false];
    const dia = (x, y, on) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = on ? '#ffd54a' : '#1b2321'; g.fillRect(-bs / 2, -bs / 2, bs, bs); g.restore(); };
    dia(bx + 64, by, bases[0]); dia(bx, by - 64, bases[1]); dia(bx - 64, by, bases[2]);
    g.save(); g.translate(bx, by + 66); g.rotate(Math.PI / 4); g.fillStyle = '#56625e'; g.fillRect(-16, -16, 32, 32); g.restore();
    // 打者の欄(本物の板は両チームの打順 9 人ずつを並べるが、遠くから読めないので、今の打者を大きく出す。名前は出さない)
    if (st.kind === 'game') {
      txt('打者', 640, 372, 34, GR, 'left', 700);
      if (st.over) txt(`試合終了  ${st.R[0]} - ${st.R[1]}`, 640, 470, 100, YL, 'left');
      else if (st.bat >= 0) {
        const k = ORDER[st.bat];
        txt(`${st.bat + 1}`, 700, 470, 130, YL, 'center');
        txt(`番  ${POS_LABEL[k]}`, 760, 476, 96, WH, 'left');
        txt('相手', 1150, 476, 80, GR, 'left', 700);
        txt(`第${st.batN}打席`, 1600, 476, 72, WH, 'right', 700);
      } else txt('自分の攻撃', 640, 470, 96, WH, 'left');
      txt(`守備  ${POS_LABEL[st.my] || ''}(あなた)`, 640, 548, 34, GR, 'left', 700);
    } else if (st.kind === 'knock') {
      txt('守備', 640, 372, 34, GR, 'left', 700);
      txt(`${POS_LABEL[st.my] || ''}`, 640, 470, 110, WH, 'left');
      txt(st.star ? '★'.repeat(st.star) + '☆'.repeat(3 - st.star) : '', 1050, 470, 90, YL, 'left');
    }
    // 時計
    txt(st.clock, 1990, 476, 128, WH, 'right');
    txt('時刻', 1700, 400, 34, GR, 'left', 700);
  }
  // 試合以外の時の上の段(ノック・打席・マウンド・歩く)
  boardBanner(g, st, txt, W) {
    const WH = '#f4f6f2', YL = '#ffc93a', GR = '#9fb2ac';
    if (st.kind === 'knock') {
      txt('ノック', 40, 110, 104, WH, 'left');
      txt(`${st.n}`, 640, 110, 150, YL, 'right'); txt(`/ ${st.N} 本目`, 660, 128, 64, WH, 'left');
      txt('成功', 40, 252, 84, WH, 'left'); txt(`${st.caught}`, 640, 252, 130, YL, 'right');
      txt(`守備 ${POS_LABEL[st.my] || ''}`, 1040, 110, 84, WH, 'left');
    } else if (st.kind === 'bat') {
      txt('打撃練習', 40, 110, 104, WH, 'left');
      txt(`球数 ${st.pitches}`, 700, 110, 84, WH, 'left'); txt(`振った ${st.swings}`, 1150, 110, 84, WH, 'left');
      txt('本塁打', 40, 252, 84, WH, 'left'); txt(st.hr, 520, 252, 130, YL, 'right');
      txt(`最長 ${st.best || '—'} m`, 700, 252, 80, WH, 'left'); txt(`打球 ${st.ev || '—'} km/h`, 1150, 252, 80, WH, 'left');
    } else if (st.kind === 'mound') {
      txt('投球練習', 40, 110, 104, WH, 'left');
      txt(`投げた ${st.n}`, 700, 110, 84, WH, 'left'); txt(`ストライク ${st.strikes}`, 1100, 110, 84, WH, 'left');
      txt('最速', 40, 252, 84, WH, 'left'); txt(st.best || '—', 520, 252, 130, YL, 'right'); txt('km/h', 540, 270, 50, GR, 'left', 700);
    } else {
      txt('本日の試合', 40, 100, 96, WH, 'left');
      txt('第1試合', 640, 100, 80, YL, 'left');
      txt('相手 ー 自分', 40, 250, 104, WH, 'left');
      txt(`${this.startTime()} 試合開始`, 860, 250, 84, YL, 'left');
    }
  }

  // ---------------------------------------------------------------- 屋根の球場のメインビジョン(横長の画面。絵は 1664 × 936)
  // 上: 回ごとの点・R H E・B S O。下: 打者の紹介(何番・守備位置)。試合以外はそのモードの数
  drawVision(f, st) {
    const g = f.g, W = f.cv.width, H = f.cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1640'); bg.addColorStop(1, '#081030');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const txt = (s, x, y, size, col, align = 'center', w = 900) => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(String(s), x, y); };
    const WH = '#ffffff', YL = '#fff23a', GR = '#9fb0d8';
    const lamp = (x, y, r, on, col) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = on ? col : '#2a3550'; g.fill(); };
    // 上の段の枠
    const X0 = 24, Y0 = 78, NW = 206, CW = 94, NC = 9, RW = 100, RH = 112;
    const top = Y0, rows = [Y0 + RH, Y0 + RH * 2];
    g.lineWidth = 6; g.strokeStyle = '#e8ecff';
    const x1 = X0 + NW + CW * NC + RW * 3;
    g.fillStyle = '#000'; g.fillRect(X0, top - 4, x1 - X0, RH * 3 + 8);
    g.strokeRect(X0, top - 4, x1 - X0, RH * 3 + 8);
    for (let i = 0; i <= NC + 3; i++) { const x = X0 + NW + (i <= NC ? CW * i : CW * NC + RW * (i - NC)); g.beginPath(); g.moveTo(x, top - 4); g.lineTo(x, top + RH * 3 + 4); g.lineWidth = 4; g.stroke(); }
    for (let r = 1; r < 3; r++) { g.beginPath(); g.moveTo(X0, top + RH * r); g.lineTo(x1, top + RH * r); g.stroke(); }
    const midY = (r) => top + RH * r + RH / 2 + 4;
    if (st.kind === 'game') {
      const first = Math.max(1, st.inn - NC + 1);
      for (let i = 0; i < NC; i++) {
        const n = first + i, x = X0 + NW + CW * i + CW / 2, cur = n === st.inn && !st.over;
        txt(n, x, midY(0), 70, cur ? YL : WH);
        const a = st.them[n - 1], b = st.us[n - 1];
        const aOn = cur && st.half === 'top', bOn = cur && st.half !== 'top';
        if (aOn || bOn) { g.fillStyle = st.blink ? '#5a4c08' : '#2e2a10'; g.fillRect(X0 + NW + CW * i + 3, top + RH * (aOn ? 1 : 2) + 3, CW - 6, RH - 6); }
        if (a != null) txt(a, x, midY(1), 92, aOn ? (st.blink ? '#fff7b0' : YL) : WH);
        if (b != null) txt(b, x, midY(2), 92, bOn ? (st.blink ? '#fff7b0' : YL) : WH);
      }
      ['R', 'H', 'E'].forEach((h, i) => {
        const x = X0 + NW + CW * NC + RW * i + RW / 2;
        txt(h, x, midY(0), 70, YL);
        txt([st.R, st.H, st.E][i][0], x, midY(1), 92, YL); txt([st.R, st.H, st.E][i][1], x, midY(2), 92, YL);
      });
      const atk = st.over ? null : st.half === 'top' ? 1 : 2;
      if (atk) { g.fillStyle = '#23409a'; g.fillRect(X0 + 3, top + RH * atk + 3, NW - 6, RH - 6); }   // 攻撃中のチーム名の欄を明るく
      txt('相手', X0 + NW / 2 + 10, midY(1), 78, atk === 2 ? '#7d88a8' : WH); txt('自分', X0 + NW / 2 + 10, midY(2), 78, atk === 1 ? '#7d88a8' : WH);
      lamp(X0 + 22, midY(1), 13, atk === 1, '#ff5a2a'); lamp(X0 + 22, midY(2), 13, atk === 2, '#ff5a2a');
      txt(`${st.inn}回${st.half === 'top' ? '表' : '裏'}`, X0 + NW / 2, midY(0), 54, GR);
    } else {
      txt(st.kind === 'knock' ? 'ノック' : st.kind === 'bat' ? '打撃練習' : st.kind === 'mound' ? '投球練習' : '本日の試合', X0 + NW + 30, midY(0), 76, WH, 'left');
    }
    // B S O
    const bx = x1 + 46;
    [['B', 3, st.b || 0, '#2bea5a'], ['S', 2, st.s || 0, '#ffcc1a'], ['O', 2, st.o || 0, '#ff3b2e']].forEach(([lab, n, v, col], r) => {
      const y = midY(r);
      txt(lab, bx, y, 76, WH);
      for (let i = 0; i < n; i++) lamp(bx + 70 + i * 62, y, 26, i < v, col);
    });
    // 区切りの線
    g.fillStyle = '#26a6ff'; g.fillRect(0, 470, W, 8);
    // 下の段
    const card = (x, y, w, h) => { g.fillStyle = '#1d33a8'; g.fillRect(x, y, w, h); g.lineWidth = 6; g.strokeStyle = '#e8ecff'; g.strokeRect(x, y, w, h); };
    card(160, 512, W - 320, 400);
    if (st.kind === 'game') {
      if (st.over) {
        txt('試合終了', W / 2, 620, 120, YL);
        txt(`相手 ${st.R[0]} - ${st.R[1]} 自分`, W / 2, 780, 110, WH);
      } else if (st.half === 'top' && st.bat >= 0) {
        const k = ORDER[st.bat];
        g.fillStyle = YL; g.beginPath(); g.moveTo(210, 548); g.lineTo(1010, 548); g.lineTo(980, 648); g.lineTo(180, 648); g.closePath(); g.fill();
        txt(`${st.bat + 1}番  ${POS_KANA[k]}`, 595, 600, 76, '#111');
        txt(`相手  ${POS_LABEL[k]}`, 210, 752, 120, WH, 'left');
        txt(`第${st.batN}打席`, 1470, 752, 86, YL, 'right');
        txt(`守備 ${POS_LABEL[st.my] || ''}(あなた)`, 210, 858, 54, GR, 'left', 700);
        txt(st.clock, 1470, 858, 60, WH, 'right');
      } else {
        txt(`${st.inn}回裏  自分の攻撃`, W / 2, 660, 100, WH);
        txt(st.clock, W / 2, 800, 80, YL);
      }
    } else if (st.kind === 'knock') {
      txt(`${st.n} / ${st.N} 本目`, W / 2, 620, 130, WH);
      txt(`成功 ${st.caught}`, 560, 790, 110, YL);
      txt(st.star ? '★'.repeat(st.star) + '☆'.repeat(3 - st.star) : '', 1160, 790, 100, YL);
    } else if (st.kind === 'bat') {
      txt(`球速 ${st.kmh != null ? st.kmh : '—'} km/h`, W / 2, 610, 110, YL);
      txt(`本塁打 ${st.hr}   最長 ${st.best || '—'} m`, W / 2, 760, 84, WH);
      txt(`球数 ${st.pitches}  ・  振った ${st.swings}`, W / 2, 850, 60, GR, 'center', 700);
    } else if (st.kind === 'mound') {
      txt(`球速 ${st.kmh != null ? st.kmh : '—'} km/h`, W / 2, 610, 110, YL);
      txt(`投げた ${st.n}  ・  ストライク ${st.strikes}`, W / 2, 760, 80, WH);
      txt(`最速 ${st.best || '—'} km/h`, W / 2, 850, 60, GR, 'center', 700);
    } else {
      txt('本日の試合', W / 2, 590, 84, YL);
      txt('相手  対  自分', W / 2, 720, 120, WH);
      txt(`${this.startTime()} 試合開始  ・  いま ${st.clock}`, W / 2, 846, 64, WH, 'center', 700);
    }
  }
}
