// 11/29 夜 乱入・ぶつかり・ホームランボールの記念(持ち主「オンラインの人が試合に干渉してもその通りに動く感じにして」
//   「グラウンドに入っても試合は止まらないようにして。入って取ったりしたらそのままアウトになる感じで」「ホームラン取ったら客席の人がもらえるようにして」「とにかくリアルに」)。
// docs/アプリ化の引き継ぎ.md の「11/29 夜 乱入・ぶつかり・ホームランボールの記念」
//
// 観戦の試合(watch.js)は端末ごとに進む(投げる球・打球は端末ごとに違う)。なので次の 2 つに分けた:
//  - 体のぶつかり(端末ごと。ほかの人の位置は online.js で同じなので、どの画面でも「その人の所」で起きる)
//      ・自分 と ほかの人・野手: 重ならないように押し出す(歩いてすり抜けない)。
//      ・打球 と ほかの人の体(と、グラウンドにいる自分の体): 当たったら跳ね返る(試合は止めない。跳ねた球は野手が拾いに行く。直接捕ってもアウトにならない)。
//      ・野手 と ほかの人・自分: 野手を押し出す。
//  - 本人がした事(捕った)は本人の端末で決めて、周りへ知らせる(online.js の身ぶり e。ルールの e は 0〜15 なので新しいパスは要らない)。
//      ・グラウンドで打球を捕った(e=10): 自分の試合ではそのままアウト(ゴロでも打者アウト・走者は塁へ戻る。フライは前からの通りアウト)。周りの画面では
//        その人がグラブの球を掲げ、「○○さんが打球を捕った」。警備員が追う流れはそのまま(social.js)。
//      ・客席でホームランボールを捕った(e=11): 記念ボール(持ち物の「記念ボール」・ボール袋に 球場・回・本塁からの距離)。周りの画面ではその人が掲げる。
//  - ホームランの球: 前は柵を越えた所で消えていた。今は同じ道筋のまま客席へ飛び、席で跳ねて止まる(8 秒)。客席の自分は胸の前を通れば捕れる・
//    近くに落ちて止まった球は拾える。ほかの人の所へ飛んだ球は、自分の画面でもその人が捕る(球が人をすり抜けない。記念はその人の端末の球で)。
// 画面の札・選ぶ物は足さない(知らせは今の小さな札だけ)。お金は使わない。?nointerfere=1 で入れない。試験は window.__interfere。
import * as THREE from 'three';
import { predict, samplePath, pathDuration } from './ballsim.js';
import { BallView, ballVisScale } from './ball.js';

const params = new URLSearchParams(location.search);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;
const BODY_R = 0.34, BODY_H = 1.9, PEOPLE_R = 0.62, FIELDER_R = 0.58;
const E_FIELD = 10, E_HR = 11;   // online.js の EMOTES の番号(fcatch・hrcatch)
const HR_SEC = 8;                // ホームランの球を客席で見せる長さ
const app = () => window.__app || null;
const O = () => window.__online || null;
const SO = () => window.__social || null;
const ls = { get: (k, d) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } } };

// グラウンド(フェンスの中)か(watch.js の intrOnField・social.js の onField と同じ決まり)
function onField(p) {
  const A = app(); if (!A || p.y > 1.6 || p.y < -1) return false;
  const r = Math.hypot(p.x, p.z), ang = Math.atan2(p.x, -p.z) / D2R;
  if (Math.abs(ang) <= 45) { const f = A.fenceDist ? A.fenceDist(ang) : 100; return r <= f + 0.5; }
  return Math.abs(ang) < 135 ? r < 42 : r < 20;
}

class Interfere {
  constructor() {
    this.stats = { bumps: 0, bumpPeer: 0, bumpMe: 0, fieldOuts: 0, hrBalls: 0, hrMine: 0, hrPeer: 0, pushMe: 0, pushFielder: 0, sent: [] };
    this.trk = null; this.hr = null; this.fix = null; this.bv = null; this.lastHr = null;
    this.rec = Object.assign({ hr: 0, field: 0 }, ls.get('r4walk.interfere.v1', {}));
    this.hookTry();
    let lastT = performance.now();
    const loop = () => { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { this.tick(dt); } catch (e) { if (!this._warned) { this._warned = true; console.warn('interfere', e); } } };
    requestAnimationFrame(loop);
  }
  // ---------------------------------------------------------- defense に差し込む(観戦の間だけ働く。守備の試合・ノックは今のまま)
  hookTry() {
    const A = app(), d = A && A.defense;
    if (!d || !A.watch) { setTimeout(() => this.hookTry(), 300); return; }
    if (d._ifHooked) return; d._ifHooked = true;
    const self = this, tc = d.tryCatch, up = d.update, oc = d.onCatch;
    d.tryCatch = function (pl, p, tt) {
      const r = tc.call(this, pl, p, tt);
      if (r || !this.watching || !this.ball) return r;
      try { if (self.bump(this, pl, p, tt)) return true; } catch (e) { if (!self._w2) { self._w2 = true; console.warn('interfere bump', e); } }
      return false;
    };
    d.update = function (dt) {
      const r = up.call(this, dt);
      if (self.fix && this.ball === self.fix.b) this.ball.tPrev = self.fix.t;   // 跳ね返した球は新しい道筋の頭から数える(update の終わりで前の道筋の時刻に戻されるので)
      self.fix = null;
      if (this.watching) { try { self.pushFielders(this); } catch (e) { /* 見た目だけ */ } }
      return r;
    };
    d.onCatch = function (pl, who, p, tt) {
      const first = !pl.thrown && !pl.holder;
      const r = oc.call(this, pl, who, p, tt);
      if (this.watching && who === 'me' && pl.intruder && first) { try { self.intruderOut(this, pl); } catch (e) { console.warn('interfere out', e); } }
      return r;
    };
  }
  // ---------------------------------------------------------- 体(自分・ほかの人)。y は足もと
  bodies(withMe) {
    const out = [], o = O(), A = app();
    if (o && o.inst && o.inst.active) for (const p of o.inst.shown) if (p.F && p.F.root.visible) out.push({ x: p.pos.x, y: p.pos.y - (p.s && p.s.a === 1 ? 0.42 : 0), z: p.pos.z, peer: p });
    if (withMe && A && A.player) { const m = A.ui && A.ui.app ? A.ui.app.mode : ''; if (m === 'walk' && onField(A.player.pos)) out.push({ x: A.player.pos.x, y: A.player.pos.y, z: A.player.pos.z, me: true }); }
    return out;
  }
  // 打球が人の体に当たった: その所で跳ね返す(新しい道筋)。当たった人は少しよろける
  bump(d, pl, p, tt) {
    if (!pl.batted || pl.thrown || pl.holder || pl.endT != null || pl.watchPitch || pl.hr) return false;
    const b = d.ball; if (!b) return false;
    if ((pl._ifN || 0) >= 3) return false;
    if (pl._ifT != null && pl.t - pl._ifT < 0.12) return false;
    let hit = null;
    for (const q of this.bodies(true)) {
      const dh = Math.hypot(p.x - q.x, p.z - q.z), hb = p.y - q.y;
      if (dh < BODY_R && hb > 0.05 && hb < BODY_H) { hit = q; break; }
    }
    if (!hit) return false;
    const q0 = samplePath(b.path, Math.max(0, tt - 1 / 120), V());
    const v = V(p.x - q0.x, p.y - q0.y, p.z - q0.z).multiplyScalar(120);
    const n = V(p.x - hit.x, 0, p.z - hit.z); if (n.lengthSq() < 1e-6) n.set(-v.x, 0, -v.z); n.normalize();
    const vn = v.x * n.x + v.z * n.z;
    if (vn < 0) { v.x -= 1.35 * vn * n.x; v.z -= 1.35 * vn * n.z; }   // 体で弾む(はね返りの係数 0.35)
    v.x *= 0.7; v.z *= 0.7; v.y = v.y * 0.5 + 0.6;   // 勢いはかなり落ちる。少し浮く
    const from = V(p.x + n.x * 0.08, Math.max(0.05, p.y), p.z + n.z * 0.08);
    const path = predict(d.world, from, v, V(), 6, { dt: 1 / 240 });
    b.path = path; b.t0 = b.t0 + tt; b.tPrev = 0;
    this.fix = { b, t: 0 };
    pl._ifN = (pl._ifN || 0) + 1; pl._ifT = pl.t;
    pl.groundStop = true;   // 人に当たった球は直接捕ってもアウトにしない
    pl.loosePick = false;
    this.assignLoose(d, pl, path);
    this.stats.bumps++;
    const A = app(), s = A && A.sound;
    try { if (s && s.sfx) s.sfx('mitt', { gain: 0.35, rate: 0.6, pos: from }); } catch (e) { /* 音なし */ }
    try { if (s && s.crowdEvent) s.crowdEvent('foul', 0.5); } catch (e) { /* 音なし */ }
    if (hit.peer) { hit.peer.hit = 0.5; this.stats.bumpPeer++; } else { this.stats.bumpMe++; }
    const nm = hit.peer ? (O().cleanName(hit.peer.d.n)) : null;
    const so = SO(); if (so && so.inst && so.inst.toast) so.inst.toast(nm ? `打球が ${so.inst.esc(nm)} に当たった` : '打球が体に当たった', 'r', 2000);
    this.lastBump = { who: hit.me ? 'me' : hit.peer.uid, at: [+from.x.toFixed(2), +from.y.toFixed(2), +from.z.toFixed(2)], v: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)], playT: +pl.t.toFixed(2) };
    return true;
  }
  // 跳ねた球の行き先に、いちばん近い野手を向かわせる(defense.js の ballDead と同じ作り)
  assignLoose(d, pl, path) {
    const end = samplePath(path, pathDuration(path), V());
    let bestK = null, bd = 1e9;
    for (const k of Object.keys(d.fig || {})) {
      const F = d.fig[k]; if (!F || k === d.my || !F.root.visible) continue;
      const dd = F.root.position.distanceTo(end); if (dd < bd) { bd = dd; bestK = k; }
    }
    if (!bestK) return;
    const F = d.fig[bestK];
    F.target = V(end.x, 0, end.z); F.chase = null; F.role = 'field'; F.noCatchUntil = 0;
    pl.opt.fielder = bestK; pl.looseK = bestK;
  }
  // 乱入して捕った: そのままアウト(ゴロでも打者アウト。走者は塁へ戻る)。周りへ知らせる
  intruderOut(d, pl) {
    const g = d.g, br = d.batterRunner;
    if (pl.foulCalled) return;   // ファウルの所で跳ねた球に触った(ファウル)
    if (g && br && !br.out && !pl.foulCalled && pl.endT == null && pl.holder === 'me') {
      br.out = true; br.run = false; br.done = true; try { const G = window.__gamesync; if (G && G.markOut) G.markOut().catch(() => {}); } catch (e) { /* 11/30 部屋の試合(球場の時計の試合)でもこの打席をアウトに */ }
      pl.outs = (pl.outs || 0) + 1;
      for (const r of d.runners || []) { if (r.out || r.scored) continue; if (r.from > r.base) { r.dist += (r.from - r.base) * 27.43; r.from = r.base; r.to = r.base + 1; } if (r.dist > 0.01) { r.returning = true; r.run = false; r.done = false; } else { r.run = false; r.done = true; } r.half = false; }
      try { d.umpCall('out', 1); } catch (e) { /* 審判なし */ }
      try { d.say(['caught'], { maxWait: 0.8 }); } catch (e) { /* 実況なし */ }
      d.later(1.1, () => { if (d.play === pl && pl.endT == null) d.finishPlay(pl, 'アウト'); });
    }
    this.stats.fieldOuts++; this.rec.field++; ls.set('r4walk.interfere.v1', this.rec);
    this.send(E_FIELD);
  }
  send(e) {
    const o = O(); let ok = false;
    if (o && o.inst && o.inst.active) { o.inst._emoT = 0; ok = !!o.emote(e, ''); }   // 直前の身ぶりの 0.8 秒の待ちより、捕った知らせを先に
    this.stats.sent.push({ e, ok, t: Date.now() });
    const so = SO(); if (so && so.inst && so.inst.selfBub) so.inst.selfBub('⚾');
    return ok;
  }
  // ---------------------------------------------------------- 自分・野手を、人と重ならないように押し出す
  pushFielders(d) {
    const B = this.bodies(true); if (!B.length) return;
    const pl = d.play;
    for (const k of Object.keys(d.fig || {})) {
      const F = d.fig[k]; if (!F || !F.root.visible || k === d.my) continue;
      if (pl && (pl.holder === k)) continue;
      const fp = F.root.position;
      for (const q of B) {
        if (Math.abs(fp.y - q.y) > 1.2) continue;
        const dx = fp.x - q.x, dz = fp.z - q.z, dd = Math.hypot(dx, dz);
        if (dd < FIELDER_R && dd > 1e-4) { const k2 = (FIELDER_R - dd) / dd; fp.x += dx * k2; fp.z += dz * k2; this.stats.pushFielder++; }
      }
    }
  }
  pushMe() {
    const A = app(); if (!A || !A.player) return;
    const m = A.ui && A.ui.app ? A.ui.app.mode : '';
    if (m !== 'walk') return;
    const me = A.player.pos, o = O();
    const list = [];
    if (o && o.inst && o.inst.active) for (const p of o.inst.shown) if (p.F && p.F.root.visible && p.dist < 3) list.push([p.pos, PEOPLE_R, p.s && p.s.a === 1]);
    const W = A.watch, d = A.defense;
    if (W && W.on && d && d.fig) for (const k of Object.keys(d.fig)) { const F = d.fig[k]; if (F && F.root.visible && k !== d.my) list.push([F.root.position, FIELDER_R, false]); }
    for (const [q, R, sit] of list) {
      if (sit || Math.abs(me.y - q.y) > 1.2) continue;
      const dx = me.x - q.x, dz = me.z - q.z, dd = Math.hypot(dx, dz);
      if (dd < R) { const ux = dd > 1e-4 ? dx / dd : 1, uz = dd > 1e-4 ? dz / dd : 0; me.x = q.x + ux * R; me.z = q.z + uz * R; this.stats.pushMe++; }
    }
  }
  // ---------------------------------------------------------- ホームランの球(柵を越えた後も客席まで)
  tick(dt) {
    const A = app(); if (!A || !A.player) return;
    this.pushMe();
    const W = A.watch, d = A.defense;
    if (!W || !W.on || !d) { if (this.hr) this.endHr(); return; }
    const pl = d.play;
    if (pl && d.ball && pl.batted && d.ball.path === pl.batted.path) this.trk = { pl, path: d.ball.path, t0: d.ball.t0 };
    const T = this.trk;
    if (T && T.pl.hr && !T.done) {
      T.done = true;
      const SC = window.__standCatch;
      if (!(SC && SC.cur && SC.cur.pl === T.pl)) this.startHr(T);   // 券の球は standcatch.js が描く・捕る
    }
    if (this.hr) this.stepHr(dt);
  }
  startHr(T) {
    if (this.hr) this.endHr();
    const t = (T.pl.hrT != null ? T.pl.hrT : T.pl.t) - T.t0;
    const ev = T.path.events.find((e) => (e.type === 'bounce' || e.type === 'wall' || e.type === 'roll' || e.type === 'stop') && e.t > t);
    const g = app().defense.g;
    this.hr = { path: T.path, t0: t, t, tPrev: t, tLand: ev ? ev.t : pathDuration(T.path), end: t + HR_SEC, got: null, inn: g ? `${g.inning}回${g.half === 'top' ? '表' : '裏'}` : null };
    this.stats.hrBalls++;
    this.lastHr = { t0: +t.toFixed(2), tLand: +this.hr.tLand.toFixed(2), end: samplePath(T.path, pathDuration(T.path), V()).toArray().map((x) => +x.toFixed(1)) };
  }
  endHr() { this.hr = null; if (this.bv) this.bv.show(false); }
  stepHr(dt) {
    const H = this.hr, A = app(); H.t += dt;
    if (H.got || H.t > H.end) { if (this.bv) this.bv.show(false); if (H.t > H.end || H.got) this.hr = null; return; }
    const p = this.hrPos(H, H.t, V());
    if (!this.bv) this.bv = new BallView(A.scene);
    this.bv.show(true); this.bv.update(p, dt, A.camera, 0.022, 0.25);
    const dd = p.distanceTo(A.camera.position), s = ballVisScale(dd, A.camera); this.bv.mesh.scale.setScalar(s); this.bv.fitDot(p, dd, s, A.camera);
    // 捕る・拾う(細かく刻んで、速い球が手の前をすり抜けないように)
    const q = V(), me = A.player.pos, m = A.ui && A.ui.app ? A.ui.app.mode : '', sit = m === 'sit';
    const meOk = /^(walk|sit|drive|fprest)$/.test(m) && !onField(me);
    const o = O(), peers = o && o.inst && o.inst.active ? o.inst.shown.filter((x) => x.F && x.F.root.visible) : [];
    for (let t = H.tPrev; t <= H.t + 1e-6; t += 1 / 120) {
      this.hrPos(H, t, q);
      const air = t <= H.tLand + 0.02;
      if (meOk) {
        const dh = Math.hypot(q.x - me.x, q.z - me.z), hb = q.y - me.y, top = sit ? 2.0 : A.player.onGround ? 2.4 : 3.0;
        if (air ? dh <= (sit ? 1.0 : 1.25) && hb >= 0.2 && hb <= top : this.slow(H, t) && dh <= 0.95 && hb > -0.4 && hb < 1.3) { this.gotMine(q, air); break; }
      }
      let pk = null;
      for (const pp of peers) {
        const dh = Math.hypot(q.x - pp.pos.x, q.z - pp.pos.z), hb = q.y - pp.pos.y;
        if (air ? dh <= 0.9 && hb >= 0.3 && hb <= 2.3 : this.slow(H, t) && dh <= 0.7 && hb > -0.4 && hb < 1.2) { pk = pp; break; }
      }
      if (pk) { this.gotPeer(pk); break; }
    }
    H.tPrev = H.t;
  }
  // 球の位置。席に落ちた後は、段で跳ねてグラウンドへ戻るような道筋(当たり判定の段の縦の面で跳ね返る)は使わず、客席の中で 1.5 秒で止める
  hrPos(H, t, out) {
    if (H.restP && t >= H.restT) return out.copy(H.restP);
    samplePath(H.path, Math.min(t, pathDuration(H.path)), out);
    if (t > H.tLand) {
      const A = app(), ang = Math.atan2(out.x, -out.z) / D2R, back = Math.abs(ang) <= 45 && A.fenceDist && Math.hypot(out.x, out.z) < A.fenceDist(ang) + 1.5;
      if (back || t > H.tLand + 1.5 || t >= pathDuration(H.path)) {
        const L = H.lastP || out.clone(), g = A.groundAt(L.x, L.z, L.y + 0.6);
        H.restP = V(L.x, (g != null && g <= L.y + 0.6 ? g : L.y) + 0.04, L.z); H.restT = t;
        return out.copy(H.restP);
      }
    }
    H.lastP = (H.lastP || V()).copy(out);
    return out;
  }
  slow(H, t) { if (H.restP && t >= H.restT) return true; const a = this.hrPos(H, Math.max(0, t - 0.05), V()), b = this.hrPos(H, t, V()); return a.distanceTo(b) / 0.05 < 4; }
  gotMine(q, air) {
    const H = this.hr, A = app(), s = A.sound; H.got = 'me';
    if (this.bv) this.bv.show(false);
    try { if (s.mittMine) s.mittMine(); else if (s.mitt) s.mitt(q); } catch (e) { /* 音なし */ }
    try { if (s.crowd) s.crowd(air ? 'big' : 'cheer', air ? 1 : 0.7); if (s.voice) s.voice(['crowd_roar'], { allowRepeat: true, maxWait: 1.6, delay: 0.3 }); } catch (e) { /* 音なし */ }
    const dist = Math.round(Math.hypot(q.x, q.z));
    const SC = window.__standCatch;
    if (SC && SC.bagAdd) {
      SC.bagAdd('hr', 'gamehr', true);
      const b = SC.bag[SC.bag.length - 1]; if (b) { b.dist = dist; if (H.inn) b.inn = H.inn; ls.set('r4walk.ballbag', SC.bag); }
      try { SC.giveKinen(true); } catch (e) { /* 持てなくても数は残る */ }   // 手に持つ・「記念ボールを手に入れた これまでに n 個」
    }
    this.stats.hrMine++; this.rec.hr++; ls.set('r4walk.interfere.v1', this.rec);
    this.lastMine = { dist, air, inn: H.inn };
    this.send(E_HR);
  }
  gotPeer(p) {   // 自分の画面で、ほかの人の所へ飛んだ球はその人が捕る(球は消える・掲げる)。記念はその人の端末の球で決まる
    const H = this.hr; H.got = p.uid;
    if (this.bv) this.bv.show(false);
    p.emoQ = { e: E_HR, o: '' };
    try { const s = app().sound; if (s.crowd) s.crowd('cheer', 0.6); } catch (e) { /* 音なし */ }
    const so = SO(); if (so && so.inst) so.inst.toast(`⚾ ホームランボールは ${so.inst.esc(O().cleanName(p.d.n))} さんの手に`, null, 2600);
    this.stats.hrPeer++;
  }
}

let inst = null;
const boot = () => {
  if (params.has('nointerfere')) return;
  if (!app() || !app().defense) { setTimeout(boot, 300); return; }
  inst = new Interfere();
  window.__interfere = {
    get inst() { return inst; }, stats: () => JSON.parse(JSON.stringify(inst.stats)), rec: () => ({ ...inst.rec }), onField,
    get hr() { return inst.hr && { t: +inst.hr.t.toFixed(2), tLand: +inst.hr.tLand.toFixed(2), got: inst.hr.got }; }, lastHr: () => inst.lastHr, lastBump: () => inst.lastBump, lastMine: () => inst.lastMine,
    // 試験: いまの試合の次の打席の打球を決める。force('hr', 角度, 柵の上 m)・force('at', x, z, 角度, 速さ)(本塁から (x, z) へまっすぐ)
    force: (kind, a, b, c, e) => { const W = app().watch; if (!W || !W.on) return false; W._ifForce = { kind, a, b, c, e }; if (!W._ifForceP) { W._ifForceP = true; R0(W); } return true; },
    P0: () => V(-0.25, 0.95, -0.55),
  };
};
// 試験の打球: 次の打席の頭で、決めた打球を打たせる(観戦の nextPitch を包む)
function R0(W) {
  const np = W.nextPitch;
  W.nextPitch = function () {
    const f = this._ifForce;
    if (f && this.on && this.d.g && !this.d.g.over && !this.d.play && this.gapUntil != null && this.simT >= this.gapUntil && !(this.sei && this.sei.on) && this.d.g.outs < 3) {
      this._ifForce = null; this.gapUntil = null; this.pcWait = null; const d = this.d, g = d.g;
      if (!this.paOpen) { g.pa++; g.balls = 0; g.strikes = 0; this.paOpen = true; d.layRunners(); }
      this.stats.pitches++; d.updateHUD();
      if (f.kind === 'hr') { d.startPlay({ fielder: f.a < 0 ? 'LF' : 'RF', L: 0.5, by: 'bat', type: 'fly', sitT: 0, make: (p0) => d.makeFenceBall(f.a, f.b, p0) }); return; }
      const mk = (p0) => { const dir = V(f.a - p0.x, 0, f.b - p0.z).normalize(), la = (f.c ?? 6) * D2R, ev = f.e ?? 24; const v = dir.clone().multiplyScalar(ev * Math.cos(la)); v.y = ev * Math.sin(la); return { path: predict(d.world, p0, v, V(), 6, { dt: 1 / 240 }), type: 'liner', v, w: V(), p0: p0.clone() }; };
      d.startPlay({ fielder: 'SS', L: 0.5, by: 'bat', type: 'liner', sitT: 0, make: mk });
      return;
    }
    return np.call(this);
  };
}
boot();
export default null;
