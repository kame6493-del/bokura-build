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
import { teamsNow, setSchools, setTeamStyle, HS_KEYS, PRO_IDS, similar, SCHOOLS } from './uniform.js';
import * as R from './rules.js';
import { stadiumInfo } from './stadiums.js';

const params = new URLSearchParams(location.search);
const ROOT = 'bokura_game/v1', STALE = 12000, HB = 4000;
const O = () => window.__online || null;
const A = () => window.__app || null;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rid = () => Math.random().toString(36).slice(2, 10);
// 11/29 夜 持ち主「入った瞬間から1回とかから始まる ちゃんと合わせてください」「オンライン上で同じ時間、試合軸を共有できるようにして下さい」:
//   球場の時計の試合 = サーバーの時刻で 9 秒ごとに 1 打席進む試合(球場ごと)。4 時間ごとの区切りから、打席ごとの種(球場名+打席の番号)で 決まりだけの計算(rules.js の simulatePA・resolveBIP)を早送りして「今の打席」の場面を出す。
//   試合が終われば すぐ次の試合(チームは区切り・試合の番号の種で選ぶ)。だれが・いつ入っても、同じ球場なら同じ試合・同じ場面から見る。
//   見えている 1 打席は、その打席の種で投げる・打つ(打球の向き・種類は時計の試合と同じ)。次の打席で時計の場面にそろう。?noclock=1 で前の形(入るたびに 1 回から)
const PA_MS = 9000, BLOCK = 1600, NOCLOCK = params.has('noclock');
function hash32(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const seedOf = (st, k) => hash32(`${st}:${k}`);
// 部屋の時間(空・照明): 日本の時刻で 6〜17 時は昼、ほかはナイター(だれの端末でも同じ)
function roomTime(sn) { const h = new Date(sn + 9 * 3600000).getUTCHours(); return h >= 6 && h < 17 ? 'day' : 'night'; }
const clone = (o) => JSON.parse(JSON.stringify(o));

// 11/29 夜 持ち主「ボールを捕る権利を使った場合は試合展開がその通りになるようにして 例えば外野席に居て使った場合はホームランになる」:
//   券の出来事(打席の番号 k・種類 h = その人の席へのホームラン / f = ファウル)を部屋で共有し(bokura_tk/v1/{部屋}/{k}、先着 1 人)、
//   球場の時計の試合の打席 k を、h ならホームラン(どちらの打席でも同じ扱い = 打っている側の点)にする。f は打席の結果を変えない(カウントは時計の試合に無い)
const TK_ROOT = 'bokura_tk/v1', FENCE_NEAR = 6;
class Clock {
  constructor(st) { this.st = st; this.cache = null; this.ov = {}; }
  // 1 打席を進める(券の上書き ov: h ホームラン・d フェンス直撃の二塁打・f ファウルから・o 乱入して捕ったアウト)
  stepPA(g, k, rng) {
    const ov = this.ov[k];
    if (ov === 'h') { g.pa++; g.balls = 0; g.strikes = 0; R.resolveBIP(g, { type: 'hr', zone: 'CF', hit: true }, rng); try { R.checkWalkoff(g); } catch (e) { /* */ } }
    else if (ov === 'd') {   // 11/30 フェンス際の席: 外野フェンス直撃の二塁打(走者は二塁・三塁から生還、一塁の走者は 2 アウトなら生還・それ以外は三塁へ)
      g.pa++; g.balls = 0; g.strikes = 0; const b = g.bases; let runs = (b[2] ? 1 : 0) + (b[1] ? 1 : 0); const nb = [false, true, false];
      if (b[0]) { if (g.outs === 2) runs++; else nb[2] = true; } g.bases = nb; R.addRuns(g, runs); try { R.checkWalkoff(g); } catch (e) { /* */ }
    } else if (ov === 'f') {   // 11/30 内野席: 最初の球がその席へのファウル(0-1 から打席を続ける)
      g.pa++; g.balls = 0; g.strikes = 1; g.hand = rng() < 0.35 ? 'L' : 'R'; const r = R.simulatePA(g, rng, { cont: true }); if (r.kind === 'inplay') R.resolveBIP(g, r.bip, rng);
    } else if (ov === 'o') {   // 11/30 乱入して捕った(js/interfere.js): 打者アウト・走者はそのまま
      g.pa++; g.balls = 0; g.strikes = 0; R.addOuts(g, 1);
    } else { g.pa++; const r = R.simulatePA(g, rng); if (r.kind === 'inplay') R.resolveBIP(g, r.bip, rng); }
  }
  // 打席 k を終えた所の場面(3 アウトの交代・試合の終わりの前)。観戦の画面の打席の結果をこれに合わせる
  paEnd(k) {
    const C = this.at(k), g = clone(C.g); delete g.log;
    if (g.over || g.outs >= 3) return null;
    this.stepPA(g, k, mulberry(seedOf(this.st, k)));
    return { k, g, gameNo: C.gameNo, teams: C.teams };
  }
  // 券の上書きを足す(すでに計算した打席より前なら、計算をやり直す)
  setOv(k, kind) { if (this.ov[k] === kind) return false; this.ov[k] = kind; if (this.cache && this.cache.k > k) this.cache = null; return true; }
  teams(anchor, n) {
    const rng = mulberry(seedOf(this.st, `t${anchor}:${n}`)), indoor = stadiumInfo(this.st).indoor;
    if (indoor) { const id = PRO_IDS.includes(this.st) ? this.st : 'koshien', others = PRO_IDS.filter((k) => k !== id && !similar(`pro_${id}_h`, `pro_${k}_h`)); return { style: 'pro', home: `pro_${id}_h`, away: `pro_${others[Math.floor(rng() * others.length)] || PRO_IDS[0]}_v` }; }
    const home = HS_KEYS[Math.floor(rng() * HS_KEYS.length)], ok = HS_KEYS.filter((k) => k !== home && !similar(home, k)); return { style: 'hs', home, away: ok[Math.floor(rng() * ok.length)] || HS_KEYS[0] };
  }
  // 打席の番号 k の頭の場面(その打席を始める前)
  at(k) {
    const anchor = k - (((k % BLOCK) + BLOCK) % BLOCK);
    let c = this.cache;
    if (!c || c.anchor !== anchor || c.k > k) c = { anchor, k: anchor, n: 0, g: R.newGame() };
    else c = { anchor, k: c.k, n: c.n, g: clone(c.g) };
    while (c.k < k) {
      const g = c.g, rng = mulberry(seedOf(this.st, c.k));
      if (g.over) { c.g = R.newGame(); c.n++; continue; }
      if (g.outs >= 3) { R.endHalf(g); if (g.over) { c.g = R.newGame(); c.n++; } continue; }
      this.stepPA(g, c.k, rng);
      if (g.outs >= 3 && !g.over) { R.endHalf(g); if (g.over) { c.g = R.newGame(); c.n++; } }
      else if (g.over) { c.g = R.newGame(); c.n++; }
      c.k++;
    }
    this.cache = { anchor, k: c.k, n: c.n, g: clone(c.g) };
    const g = clone(c.g); delete g.log;
    return { k, g, gameNo: c.n, anchor, teams: this.teams(anchor, c.n), sd: seedOf(this.st, k) };
  }
}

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
    W.gameOver = (...x) => { const r = go.apply(W, x); if (this.role === 'host') { this.sq++; this.cur = { sd: 1, g: this.snap() }; this.publish(); }
      // 球場の時計の試合: 時計の方はすぐ次の試合へ進むので、整列(30 秒)を待たずに 4 秒で次の試合へ(遅れて違う場面にならないよう)
      if (this.clockOn() && this.role !== 'follower') { clearTimeout(this._goT); this._goT = setTimeout(() => { try { if (W.on && W.d && W.d.g && W.d.g.over) { if (W.sei && W.sei.on) W.sei.finish(); W.overT = null; W.restartGame(); } } catch (e) { console.warn('gamesync restart', e); } }, 4000); }
      return r; };
    const st = W.start;
    W.start = (...x) => { const r = st.apply(W, x); this.gid = null; this.appliedKey = null; this.styleSet = false; this.clockK = null;
      // 観戦の始まり(読み込みの画面の間)を止めないよう、時計の場面・部屋の時間は 1 こま後に(誤りが出ても始まりは進む)
      setTimeout(() => { if (!W.on) return; if (this.clockOn() && this.role !== 'follower') { try { const k = Math.floor(this.sn() / PA_MS); this.applyClock(this.clockAt(k)); this.clockK = k - 1; } catch (e) { console.warn('gamesync clock', e); } }
        try { this.syncTime(); } catch (e) { /* */ } }, 0);
      return r; };
  }
  hookSocial() {
    const S = window.__social; if (!S || S._gsHooked) return; S._gsHooked = true;
    const oe = S.onEmote;
    S.onEmote = (p, e, o) => { try { const E = O() && O().EMOTES && O().EMOTES[e]; if (E && E.k === 'fcatch' && (this.role === 'host' || this.clockOn())) this.remoteOut(p); } catch (er) { /* 試合を止めない */ } return oe(p, e, o); };
  }
  tick() {
    this.hook(); this.hookSocial();
    { const W = this.W(); if (W && W.on && (this._tT = (this._tT || 0) + 1) % 40 === 0) this.syncTime(); }
    if (!this.want()) { this.stop(); return; }
    const o = O();
    if (this.room !== o.room) { this.stop(); this.room = o.room; }
    if (!this.es && !this.unavail && Date.now() > this.retryAt) this.listen();
    if (this.unavail && Date.now() > this.retryAt) { this.unavail = false; }
    this.decideRole();
    if (this.role === 'host' && this.cur && Date.now() - this.lastPub > HB) { this.publish(true); }
    if (this.clockOn() && Date.now() > (this.tkAt || 0)) { this.tkAt = Date.now() + 4000; this.pullTix(); }
  }
  // 券の出来事を読む(4 秒おき・いまの 4 時間の区切りの分だけ)。ルールの公開前(断られる)は 5 分休む
  async pullTix() {
    const o = O(); if (!o || !o.DB || !this.room || this.tkOff > Date.now()) return;
    let a; try { a = await o.token(); } catch (e) { return; }
    const k = Math.floor(this.sn() / PA_MS), anchor = k - (((k % BLOCK) + BLOCK) % BLOCK);
    try {
      const r = await fetch(`${o.DB}/${TK_ROOT}/${this.room}.json?auth=${a.idToken}&orderBy="$key"&startAt="${anchor}"`);
      if (!r.ok) { this.tkOff = Date.now() + 300000; this.stats.tkDenied = (this.stats.tkDenied || 0) + 1; return; }
      const j = await r.json(); this.stats.tkRead = (this.stats.tkRead || 0) + 1;
      if (j && typeof j === 'object') for (const [kk, v] of Object.entries(j)) if (v && /^[hfo]$/.test(v.kd) && /^\d+$/.test(kk)) this.tixSeen(+kk, v);
    } catch (e) { /* 次に */ }
  }
  // 券の種類を打席の結果に: f = ファウル、h = 外野席(フェンスから 6 m 以内の前の列はフェンス直撃の二塁打 d・その奥はホームラン)。席の x/z で全員同じに決まる
  tixKind(v) {
    if (v && v.kd === 'o') return 'o';
    if (!v || v.kd !== 'h') return 'f';
    const a = A(), deg = Math.atan2(+v.x || 0, -(+v.z || 0)) * 180 / Math.PI, r = Math.hypot(+v.x || 0, +v.z || 0);
    let fd = 100; try { fd = a && a.fenceDist ? a.fenceDist(Math.max(-45, Math.min(45, deg))) : 100; } catch (e) { /* */ }
    return Math.abs(deg) <= 45 && r - fd < FENCE_NEAR ? 'd' : 'h';
  }
  paNow() { return Math.floor(this.sn() / PA_MS); }
  // 打席 k の頭の場面にして、時計の打席を k にする(券の球を打席 k で飛ばす時: js/standcatch.js)
  applyAt(k) { if (!this.clockOn()) return false; this.applyClock(this.clockAt(k)); this.clockK = k; this.paK = k; return true; }
  // 11/30 乱入して捕ったアウト(js/interfere.js の intruderOut・子から届いた remoteOut): いまの打席を部屋の試合でもアウトに(bokura_tk に kd 'o'。先着)
  async markOut() {
    const k = this.clockK; if (k == null || !this.clockOn()) return null;
    if (this.clock && this.clock.setOv(k, 'o')) this.stats.tk_o = (this.stats.tk_o || 0) + 1;
    const o = O(); if (!o || !o.inst || !o.inst.uid || !this.room || (this.tix && this.tix[k])) return null;
    const v = { u: o.inst.uid, kd: 'o', t: { '.sv': 'timestamp' }, x: 0, z: 0 };
    let a; try { a = await o.token(); } catch (e) { return null; }
    try { const r = await fetch(`${o.DB}/${TK_ROOT}/${this.room}/${k}.json?auth=${a.idToken}&print=silent`, { method: 'PUT', body: JSON.stringify(v) }); if (r.ok) { (this.tix = this.tix || {})[k] = { ...v, t: this.sn() }; return k; } this.stats.outPutFail = (this.stats.outPutFail || 0) + 1; } catch (e) { /* */ }
    return null;
  }
  tixSeen(k, v) {
    if (!this.clock) this.clockAt(k); const fresh = !(this.tix && this.tix[k]); const kind = this.tixKind(v);
    if (this.clock.setOv(k, kind)) this.stats['tk_' + kind] = (this.stats['tk_' + kind] || 0) + 1; (this.tix = this.tix || {})[k] = v;
    // ほかの人の券(いまの打席か次の打席): その人の席へ飛ぶ球を自分の画面でも(js/standcatch.js)
    const o = O(), now = Math.floor(this.sn() / PA_MS);
    if (fresh && kind !== 'o' && o && o.inst && v.u !== o.inst.uid && k >= now && k <= now + 1) { try { const S = window.__standCatch; if (S && S.remoteTicket && S.remoteTicket(v, k, kind)) this.stats.tkRemote = (this.stats.tkRemote || 0) + 1; } catch (e) { /* 見た目だけ */ } }
  }
  // 券を使った(js/standcatch.js): 次の打席(k+1)に、席の場所で決めた種類を書く。先に誰かが書いていれば(ルールで 1 回だけ)それに従う
  async useTicket(kind, seat, kAt) {   // kAt: 試験用(打席の番号を決めて書く)
    const o = O(); if (!this.clockOn() || !o || !o.inst || !o.inst.uid || !this.room) return null;
    const k = kAt != null ? kAt : Math.floor(this.sn() / PA_MS) + 1, v = { u: o.inst.uid, kd: kind === 'h' ? 'h' : 'f', t: { '.sv': 'timestamp' }, x: Math.round(seat.x), z: Math.round(seat.z) };
    if (this.tix && this.tix[k]) return { k, mine: false, kd: this.tix[k].kd };
    let a; try { a = await o.token(); } catch (e) { return null; }
    try {
      const r = await fetch(`${o.DB}/${TK_ROOT}/${this.room}/${k}.json?auth=${a.idToken}&print=silent`, { method: 'PUT', body: JSON.stringify(v) });
      if (r.ok) { this.tixSeen(k, { ...v, t: this.sn() }); this.stats.tkPut = (this.stats.tkPut || 0) + 1; return { k, mine: true, kd: v.kd }; }
      this.stats.tkPutFail = (this.stats.tkPutFail || 0) + 1;
    } catch (e) { /* */ }
    return null;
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
  // 11/30 持ち主「オンライン上で同じ時間・試合軸を共有、みんな同じのが見えるように」: 観戦の打席が終わったら(自分の画面のプレーの結果でなく)
  //   球場の時計の試合のその打席の結果(paEnd)に合わせる。回・アウトが自分の画面だけ先に進んで、次の打席で戻って見えることがなくなる。?nosnap=1 で前のまま
  snapEnd() {
    const W = this.W(); if (!W || !W.on || params.has('nosnap') || !this.clockOn() || this.paK == null) return false;
    const k = this.paK; this.paK = null;
    let E; try { E = this.clock && this.clock.paEnd(k); } catch (e) { return false; } if (!E) return false;
    const d = W.d, g = d.g, before = { o: g.outs, b: g.bases.slice(), s: { ...g.score } };
    for (const key of ['outs', 'bases', 'score', 'inning', 'half', 'pa', 'over', 'balls', 'strikes']) if (key in E.g) g[key] = clone(E.g[key]);
    for (const key of Object.keys(E.g)) if (!(key in g) || key === 'lineup' || key === 'order' || key === 'bat') g[key] = clone(E.g[key]);
    try { d.layRunners(); d.updateHUD(); } catch (e) { /* 見た目だけ */ }
    this.stats.snap = (this.stats.snap || 0) + 1;
    if (before.o !== g.outs || before.s.us !== g.score.us || before.s.them !== g.score.them || before.b.join() !== g.bases.join()) this.stats.snapFix = (this.stats.snapFix || 0) + 1;
    this.lastSnap = { k, inning: g.inning, half: g.half, outs: g.outs, score: `${g.score.them}-${g.score.us}`, bases: g.bases.map((x) => (x ? 1 : 0)).join(''), gameNo: E.gameNo };
    (this.snaps = this.snaps || []).push(this.lastSnap); if (this.snaps.length > 60) this.snaps.shift();
    return true;
  }
  onDecide(orig) {
    const W = this.W(), d = W && W.d, g = d && d.g;
    if (W && !W._gsPA) { W._gsPA = true; W.onPAEnd = () => this.snapEnd(); }
    if (W && W.gapUntil == null && !W.paOpen && this.paK != null && !(d && d.play)) this.snapEnd();   // 打席の終わりの知らせが来なかった時の保険
    const at = W && W.on && g && !g.over && W.gapUntil != null && W.simT >= W.gapUntil && !(W.sei && W.sei.on);
    if (!at || params.has('nosync')) return orig();
    // 11/30 球場の時計の試合は 全員が同じ時計で計算できるので、親・子に分けず 全員が自分で時計の場面と種を当てる(子が親の書き込みを待って自分の画面のプレーで先に進み、戻って見えるのを無くす)
    if (this.role === 'solo' || this.role === 'host' || this.clockOn()) {
      let sd = (Math.random() * 2147483647) | 0;
      if (this.clockOn()) {   // 球場の時計の試合: 次の打席の時刻まで待ち、時計の場面と種で投げる
        const k = Math.floor(this.sn() / PA_MS);
        if (this.clockK != null && k <= this.clockK) { d.wait = 0.1; this.stats.clockHold = (this.stats.clockHold || 0) + 1; return; }
        const C = this.clockAt(k); this.applyClock(C); sd = C.sd; this.clockK = k; this.paK = k;
      }
      if (this.role === 'solo' || (this.clockOn() && this.role === 'follower')) { d.rng = mulberry(sd); const r = orig(); this.note(this.role === 'follower' ? 'follower' : 'solo', this.clockK ?? -1, sd); return r; }
      if (!this.gid) this.gid = rid();
      this.sq++;
      this.cur = { sd, g: this.snap() }; d.rng = mulberry(sd);
      this.publish();
      const r = orig(); this.note('host', this.clockOn() ? this.clockK : this.sq, sd); return r;   // 球場の時計の試合は 打席の番号で(子も同じ番号で記す)
    }
    // 子: 親の新しい書き込みを待つ
    const doc = this.doc, key = doc ? `${doc.h}:${doc.gid}:${doc.sq}` : null;
    if (!doc || !this.fresh(doc) || key === this.appliedKey || !doc.g) { d.wait = 0.1; this.stats.hold++; return; }
    this.apply(doc); this.appliedKey = key;
    const r = orig(); this.note('follower', doc.sq, doc.sd); return r;
  }
  clockOn() { const a = A(); return !NOCLOCK && !!(a && a.ui && a.ui.app && a.ui.app.stadium); }
  clockAt(k) { const st = A().ui.app.stadium || 'koshien'; if (!this.clock || this.clock.st !== st) this.clock = new Clock(st); return this.clock.at(k); }
  applyClock(C) {
    const W = this.W(), d = W.d, g = d.g, half0 = g.half;
    for (const k of Object.keys(C.g)) g[k] = clone(C.g[k]);
    W.paOpen = false; W.firstPitch = false;
    try { const T = teamsNow(); if (T.style !== C.teams.style) setTeamStyle(C.teams.style); const T2 = teamsNow(); if ((T2.home !== C.teams.home || T2.away !== C.teams.away) && SCHOOLS[C.teams.home] && SCHOOLS[C.teams.away]) setSchools(C.teams.home, C.teams.away); } catch (e) { /* チームはそのまま */ }
    try { W.setKits(g.half); if (half0 !== g.half && d.snapHome) d.snapHome(); d.layRunners(); d.updateHUD(); } catch (e) { /* 見た目だけ */ }
    this.lastClock = { k: C.k, gameNo: C.gameNo, inning: g.inning, half: g.half, outs: g.outs, score: `${g.score.them}-${g.score.us}`, pa: g.pa };
  }
  // 部屋の時間(空・照明)を球場の時計に合わせる(観戦の間)
  syncTime() {
    const a = A(); if (NOCLOCK || params.has('notimesync') || !a || !a.setTime) return;
    const want = roomTime(this.sn()); let now = null; try { now = a.state().time; } catch (e) { return; }
    if (now !== want) { try { a.setTime(want); this.stats.timeSet = (this.stats.timeSet || 0) + 1; } catch (e) { /* */ } }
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
    this.markOut().catch(() => {});
    return true;
  }
}

// 11/29 夜 持ち主「ブラウザ版のオンラインですが準備中から進みません」の保険: 読み込みの画面(#loadScreen)が 20 秒より長く出たままなら、
//   小さな札(最後に出た誤り・「もう一度読み込む」= 版の印を付けて読み直す・「閉じて続ける」)を出す。?nowatchdog=1 で出さない
(function loadWatch() {
  if (params.has('nowatchdog')) return;
  const errs = []; const keep = (m) => { if (m) { errs.push(String(m).slice(0, 160)); if (errs.length > 3) errs.shift(); } };
  addEventListener('error', (e) => keep(e && (e.message || (e.error && e.error.message))));
  addEventListener('unhandledrejection', (e) => keep(e && e.reason && (e.reason.message || e.reason)));
  window.__loadErrs = errs;
  let since = 0;
  setInterval(() => {
    const ls = document.getElementById('loadScreen'), up = ls && !ls.classList.contains('hide') && getComputedStyle(ls).display !== 'none';
    if (!up) { since = 0; const c = document.getElementById('lsStuck'); if (c) c.remove(); return; }
    if (!since) since = Date.now();
    if (Date.now() - since < (window.__app && window.__app.ready ? 20000 : 60000) || document.getElementById('lsStuck')) return;   // 起動の読み込みは 60 秒まで待つ
    const el = document.createElement('div'); el.id = 'lsStuck';
    el.style.cssText = 'position:fixed;left:50%;bottom:max(24px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:90;width:min(340px,calc(100vw - 32px));background:#0d1a33;color:#fff;border:2px solid #d9b84a;border-radius:14px;padding:12px;font:600 13px/1.6 "Hiragino Sans","Yu Gothic",sans-serif;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5)';
    const why = errs.length ? `<small style="display:block;color:#ffb3b3;font-size:11px;word-break:break-all;margin:4px 0">${errs[errs.length - 1].replace(/[<>&]/g, '')}</small>` : '';
    el.innerHTML = `<b style="color:#ffd65a">読み込みに時間がかかっています</b>${why}<button type="button" class="r" style="margin-top:6px;width:100%;height:40px;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 14px sans-serif">もう一度読み込む</button><button type="button" class="c" style="margin-top:6px;background:none;border:0;color:#9fb2d4;text-decoration:underline;font-size:12px">閉じて続ける</button>`;
    for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), ev === 'touchstart' ? { passive: true } : undefined);
    el.querySelector('.r').addEventListener('click', () => { try { const u = new URL(location.href); u.searchParams.set('r', String(Date.now() % 1e8)); location.replace(u.toString()); } catch (e) { location.reload(); } });
    el.querySelector('.c').addEventListener('click', () => { ls.classList.add('hide'); el.remove(); });
    document.body.appendChild(el);
  }, 1000);
})();

let inst = null;
const boot = () => {
  if (params.has('nosync')) return;   // ?noonline=1 でも 球場の時計の試合・部屋の時間は動く(親子の同期だけ無し)
  if (!window.__app || !window.__app.ready || !window.__app.watch || (!window.__online && !params.has('noonline') && !boot.waited)) { if (window.__app && window.__app.ready) boot.n = (boot.n || 0) + 1; if (boot.n > 15) boot.waited = true; setTimeout(boot, 400); return; }
  inst = new GameSync();
  window.__gamesync = {
    get inst() { return inst; }, get role() { return inst.role; }, stats: () => ({ ...inst.stats }), log: () => inst.log.slice(), doc: () => inst.doc && { ...inst.doc },
    clockAt: (k) => inst.clockAt(k), useTicket: (kd, seat, kAt) => inst.useTicket(kd, seat, kAt), tixKind: (v) => inst.tixKind(v), paNow: () => inst.paNow(), applyAt: (k) => inst.applyAt(k), markOut: () => inst.markOut(), get lastSnap() { return inst.lastSnap; }, snaps: () => (inst.snaps || []).slice(), paEnd: (k) => inst.clock && inst.clock.paEnd(k), clockOn: () => inst.clockOn(), tixReset: () => { inst.tix = {}; }, tixSeen: (k, v) => inst.tixSeen(k, v), get tix() { return inst.tix; }, get lastClock() { return inst.lastClock; }, PA_MS, roomTime: () => roomTime(inst.sn()),
    state: () => { const W = inst.W(), g = W && W.d && W.d.g; return g ? { role: inst.role, inning: g.inning, half: g.half, outs: g.outs, score: { ...g.score }, bases: [...g.bases], balls: g.balls, strikes: g.strikes, pa: g.pa, over: g.over, key: inst.appliedKey, sq: inst.sq, teams: teamsNow() } : null; },
  };
};
boot();
export default null;
