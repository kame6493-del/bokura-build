// 11/29 夜 観戦の試合の同期(持ち主「オンラインの部屋は1つで球場事に1つでお願いします 試合はその通りにして」)。
// docs/アプリ化の引き継ぎ.md の「11/29 夜 観戦の試合の同期」
//  - 同じ部屋(online.js の部屋。球場ごと・20 人ごと)で観戦している人のうち 1 人が「親」になり、1 球(打席の決め所)ごとに
//    「その時の試合の状態(回・表裏・アウト・塁・点・カウント・打順・投手)・乱数の種・チーム・高校/プロ」を bokura_game/v1/{部屋} に書く。
//    ほかの人(子)は自分の試合の決め所で、親の書いた物を待って、状態をそのまま写し、同じ種で乱数を始め直してから投げる。
//    → 投げる球・打球(向き・強さ・種類)は全員同じ。守備の動き(1 こまの長さで少しずれる)で結果が違った時も、次の球で親の状態(点・アウト・塁)にそろう。
//  - 親は先に書けた人(ルールで、ほかの人の新しい書き込み(12 秒の中)は上書きできない)。親が 12 秒書かなければ子が親を引き継ぐ。
//    1 人の時・オフライン・ルールが無い(公開前)時は今まで通り自分だけの試合(書かない)。
//  - 乱入して捕ったアウト: 捕った人の端末は今まで通りアウト(js/interfere.js)。周りへの知らせ(身ぶり e=10)を親が受けたら、親の試合でも打者をアウトにし、次の球で全員にそろう。
//  - 高校野球かプロ野球か: 部屋で同じにする。親は球場で決める(屋根の球場 = プロ風、ほか = 高校野球。js/uniform.js の決まり)。子は親のチームと型を使う。
//  - ブラウザ版・アプリ版(Android・iOS)とも同じ置き場所・同じ決まり(殴るの有り無しは関係しない)。
//  ?nosync=1 で入れない。試験は window.__gamesync。
import { teamsNow, setSchools, setTeamStyle } from './uniform.js';
import { stadiumInfo } from './stadiums.js';

const params = new URLSearchParams(location.search);
const ROOT = 'bokura_game/v1', STALE = 12000, HB = 4000;
const O = () => window.__online || null;
const A = () => window.__app || null;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rid = () => Math.random().toString(36).slice(2, 10);
const clone = (o) => JSON.parse(JSON.stringify(o));

class GameSync {
  constructor() {
    this.role = 'solo'; this.doc = null; this.es = null; this.room = null; this.sq = 0; this.gid = null; this.cur = null; this.appliedKey = null;
    this.blockUntil = 0; this.retryAt = 0; this.errN = 0; this.unavail = false; this.lastPub = 0; this.log = [];
    this.stats = { pub: 0, hb: 0, applied: 0, hold: 0, fail: 0, remoteOuts: 0, host: 0, follower: 0, streams: 0 };
    setInterval(() => { try { this.tick(); } catch (e) { if (!this._warned) { this._warned = true; console.warn('gamesync', e); } } }, 250);
  }
  W() { const a = A(); return a && a.watch; }
  want() { const W = this.W(), o = O(); return !params.has('nosync') && !!(W && W.on && W.d && W.d.g && o && o.inst && o.inst.active && o.inst.uid && !o.inst.picking); }
  sn() { const o = O(); return o && o.inst && o.inst.serverNow ? o.inst.serverNow() : Date.now(); }
  fresh(doc) { return !!(doc && Number.isFinite(doc.t) && this.sn() - doc.t < STALE); }
  peersHere() { const o = O(); if (!o || !o.inst) return 0; const now = Date.now(); let n = 0; for (const p of o.inst.peers.values()) if (now - (p.lastRecv || 0) < 40000) n++; return n; }
  hook() {
    const W = this.W(); if (!W || W._gsHooked) return; W._gsHooked = true;
    const np = W.nextPitch;
    W.nextPitch = (...x) => this.onDecide(() => np.apply(W, x));
    const go = W.gameOver;
    W.gameOver = (...x) => { const r = go.apply(W, x); if (this.role === 'host') { this.sq++; this.cur = { sd: 1, g: this.snap() }; this.publish(); } return r; };
    const st = W.start;
    W.start = (...x) => { const r = st.apply(W, x); this.gid = null; this.appliedKey = null; this.styleSet = false; return r; };
  }
  hookSocial() {
    const S = window.__social; if (!S || S._gsHooked) return; S._gsHooked = true;
    const oe = S.onEmote;
    S.onEmote = (p, e, o) => { try { const E = O() && O().EMOTES && O().EMOTES[e]; if (E && E.k === 'fcatch' && this.role === 'host') this.remoteOut(p); } catch (er) { /* 試合を止めない */ } return oe(p, e, o); };
  }
  tick() {
    this.hook(); this.hookSocial();
    if (!this.want()) { this.stop(); return; }
    const o = O();
    if (this.room !== o.room) { this.stop(); this.room = o.room; }
    if (!this.es && !this.unavail && Date.now() > this.retryAt) this.listen();
    if (this.unavail && Date.now() > this.retryAt) { this.unavail = false; }
    this.decideRole();
    if (this.role === 'host' && this.cur && Date.now() - this.lastPub > HB) { this.publish(true); }
  }
  decideRole() {
    const me = O().inst.uid, prev = this.role;
    if (this.unavail) this.role = 'solo';
    else if (this.fresh(this.doc) && this.doc.h !== me) this.role = 'follower';
    else if (Date.now() < this.blockUntil) this.role = 'solo';
    else if (this.role === 'host' && this.peersHere() > 0) this.role = 'host';   // ほかの人がいなくなったら書くのをやめる(自分だけの試合)
    else if (this.peersHere() > 0 && this.gotFirst) {   // 親になるのは、置き場所を 1 回読めた後・少し待ってから(2 人が同時に親になって書き合わないよう)
      if (!this.hostAt) this.hostAt = Date.now() + 600 + Math.random() * 1800;
      this.role = Date.now() >= this.hostAt ? 'host' : 'solo';
    } else { this.role = 'solo'; this.hostAt = 0; }
    if (prev !== this.role) {
      this.stats[this.role] = (this.stats[this.role] || 0) + 1;
      if (this.role === 'host') { this.sq = Math.max(this.sq, (this.doc && this.doc.sq) || 0); if (!this.gid) this.gid = (this.doc && this.doc.gid) || rid(); this.roomStyle(); }
    }
  }
  // 部屋の試合の型(高校/プロ)を球場で決める(親)。前の自分の設定でなく、部屋で同じに
  roomStyle() {
    if (this.styleSet) return; this.styleSet = true;
    try { const a = A(), s = stadiumInfo(a.ui.app.stadium || 'koshien'), want = s.indoor ? 'pro' : 'hs'; if (teamsNow().style !== want) setTeamStyle(want); } catch (e) { /* そのまま */ }
  }
  async listen() {
    const o = O(); let a; try { a = await o.token(); } catch (e) { this.retryAt = Date.now() + 10000; return; }
    if (this.es || !this.want()) return;
    const url = `${o.DB}/${ROOT}/${this.room}.json?auth=${a.idToken}`;
    const es = new EventSource(url); this.es = es; this.stats.streams++; let opened = false;
    const onData = (ev, patch) => { let j; try { j = JSON.parse(ev.data); } catch (e) { return; } if (!j) return; opened = true; this.errN = 0; this.gotFirst = true;
      if (j.path === '/' && !patch) this.doc = j.data || null;
      else { const k = j.path.replace(/^\//, ''); if (!this.doc) this.doc = {}; if (patch) Object.assign(k ? (this.doc[k] = this.doc[k] || {}) : this.doc, j.data); else this.doc[k] = j.data; } };
    es.addEventListener('put', (ev) => onData(ev, false));
    es.addEventListener('patch', (ev) => onData(ev, true));
    es.addEventListener('auth_revoked', () => { this.stop(); this.retryAt = Date.now() + 2000; });
    es.onerror = () => { if (this.es !== es) return; try { es.close(); } catch (e) { /* */ } this.es = null; this.errN++;
      if (!opened && this.errN >= 2) { this.unavail = true; this.retryAt = Date.now() + 60000; } else this.retryAt = Date.now() + 3000; };
  }
  stop() { this.gotFirst = false; this.hostAt = 0; if (this.es) { try { this.es.close(); } catch (e) { /* */ } this.es = null; } if (this.role !== 'solo') { this.role = 'solo'; } this.doc = null; }
  snap() {
    const W = this.W(), d = W.d, g = d.g;
    return { g: { inning: g.inning, half: g.half, outs: g.outs, bases: g.bases, score: g.score, balls: g.balls, strikes: g.strikes, over: g.over, result: g.result, hand: g.hand, pa: g.pa, line: g.line },
      po: W.paOpen, fp: W.firstPitch, pc: W.pc || null };
  }
  async publish(hb) {
    const o = O(), W = this.W(); if (!o || !W || !this.cur) return;
    let a; try { a = await o.token(); } catch (e) { return; }
    const T = teamsNow();
    const body = { h: o.inst.uid, t: { '.sv': 'timestamp' }, sq: this.sq, gid: this.gid || (this.gid = rid()), sd: this.cur.sd, g: JSON.stringify(this.cur.g), tm: `${T.home},${T.away}`, st: T.style === 'pro' ? 'pro' : 'hs' };
    this.lastPub = Date.now();
    try {
      const r = await fetch(`${o.DB}/${ROOT}/${this.room}.json?auth=${a.idToken}&print=silent`, { method: 'PUT', body: JSON.stringify(body) });
      if (!r.ok) { this.stats.fail++; this.blockUntil = Date.now() + (r.status === 401 || r.status === 403 ? 6000 : 3000); if (this.role === 'host') this.role = 'solo'; return; }
      if (hb) this.stats.hb++; else this.stats.pub++;
    } catch (e) { this.stats.fail++; }
  }
  // 決め所(打席の間が終わって、次の球を決める時)
  onDecide(orig) {
    const W = this.W(), d = W && W.d, g = d && d.g;
    const at = W && W.on && g && !g.over && W.gapUntil != null && W.simT >= W.gapUntil && !(W.sei && W.sei.on);
    if (!at || this.role === 'solo' || params.has('nosync')) return orig();
    if (this.role === 'host') {
      if (!this.gid) this.gid = rid();
      const sd = (Math.random() * 2147483647) | 0; this.sq++;
      this.cur = { sd, g: this.snap() }; d.rng = mulberry(sd);
      this.publish();
      const r = orig(); this.note('host', this.sq, sd); return r;
    }
    // 子: 親の新しい書き込みを待つ
    const doc = this.doc, key = doc ? `${doc.h}:${doc.gid}:${doc.sq}` : null;
    if (!doc || !this.fresh(doc) || key === this.appliedKey || !doc.g) { d.wait = 0.1; this.stats.hold++; return; }
    this.apply(doc); this.appliedKey = key;
    const r = orig(); this.note('follower', doc.sq, doc.sd); return r;
  }
  note(role, sq, sd) {
    const d = this.W().d, pl = d.play;
    const what = pl ? (pl.watchPitch ? 'p:' + pl.watchPitch : `b:${pl.opt && pl.opt.fielder}:${pl.opt && pl.opt.type}`) : 'none';
    this.log.push({ role, sq, sd, what, inn: d.g.inning, half: d.g.half, outs: d.g.outs, score: `${d.g.score.them}-${d.g.score.us}`, pa: d.g.pa });
    if (this.log.length > 200) this.log.shift();
  }
  apply(doc) {
    const W = this.W(), d = W.d, g = d.g; let s;
    try { s = JSON.parse(doc.g); } catch (e) { return; }
    const half0 = g.half;
    const G = clone(s.g); for (const k of Object.keys(G)) g[k] = G[k];
    W.paOpen = !!s.po; W.firstPitch = !!s.fp; if (s.pc) W.pc = clone(s.pc);
    try { const T = teamsNow(), [h, a] = String(doc.tm || '').split(','); if (doc.st && T.style !== doc.st) setTeamStyle(doc.st); const T2 = teamsNow(); if (h && a && (T2.home !== h || T2.away !== a)) setSchools(h, a); } catch (e) { /* チームはそのまま */ }
    try { W.setKits(g.half); if (half0 !== g.half && d.snapHome) d.snapHome(); d.layRunners(); d.updateHUD(); } catch (e) { /* 見た目だけ */ }
    d.rng = mulberry(doc.sd);
    this.stats.applied++;
  }
  // 子の端末で乱入して捕った(身ぶり e=10 が届いた): 親の試合でも打者をアウトに(js/interfere.js の intruderOut と同じ形)
  remoteOut(p) {
    const W = this.W(), d = W && W.d, pl = d && d.play, br = d && d.batterRunner;
    if (!pl || !pl.batted || pl.endT != null || !br || br.out || pl.foulCalled) return false;
    br.out = true; br.run = false; br.done = true; pl.outs = (pl.outs || 0) + 1;
    for (const r of d.runners || []) { if (r.out || r.scored) continue; if (r.from > r.base) { r.dist += (r.from - r.base) * 27.43; r.from = r.base; r.to = r.base + 1; } if (r.dist > 0.01) { r.returning = true; r.run = false; r.done = false; } else { r.run = false; r.done = true; } r.half = false; }
    try { d.umpCall('out', 1); } catch (e) { /* 審判なし */ }
    d.later(1.1, () => { if (d.play === pl && pl.endT == null) d.finishPlay(pl, 'アウト'); });
    this.stats.remoteOuts++;
    return true;
  }
}

let inst = null;
const boot = () => {
  if (params.has('nosync') || params.has('noonline')) return;
  if (!window.__app || !window.__app.ready || !window.__online) { setTimeout(boot, 400); return; }
  inst = new GameSync();
  window.__gamesync = {
    get inst() { return inst; }, get role() { return inst.role; }, stats: () => ({ ...inst.stats }), log: () => inst.log.slice(), doc: () => inst.doc && { ...inst.doc },
    state: () => { const W = inst.W(), g = W && W.d && W.d.g; return g ? { role: inst.role, inning: g.inning, half: g.half, outs: g.outs, score: { ...g.score }, bases: [...g.bases], balls: g.balls, strikes: g.strikes, pa: g.pa, over: g.over, key: inst.appliedKey, sq: inst.sq, teams: teamsNow() } : null; },
  };
};
boot();
export default null;
