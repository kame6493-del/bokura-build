// 11/29 夜 やんちゃと自由度(持ち主「グラウンド内に侵入して警備員が速すぎすぐつかまります バットなり ボール投げて抵抗できるようにして 無茶苦茶弱くしてください」
//   「誰でも殴れるようにしてください 店のモノとか 強奪して盗めるようにするとか良い感じにしてください」「その辺のバランス調整とかいい感じにしてください 自由度が無さすぎるのでなんとかして」)
// docs/アプリ化の引き継ぎ.md の「11/29 夜 警備員を弱く・反撃・殴る・奪う・自由度」
//  - ボタンは 1 つだけ足す(PC は F・スマホは緑の「E」の上の丸)。近くの物で中身が変わる:
//      追われていて警備員・店員が近い → バットで叩く(手にバットが出る) / 人(歩く人・売り子・店員・客席の人・ほかの人)が近い → 殴る(バットを持っていれば叩く)
//      売店の前 → 奪う(お金を払わずに 1 品。店員が「泥棒!」と追い、振り切ると警備員が来る) / 追われていて警備員が見える(26 m まで) → ボールを投げる
//      手に物 → 投げる / 何も無い → その場に座る(座っていれば寝転ぶ)
//  - 叩く・当てる: 警備員・店員は 2.5 秒(ボールは 1.8 秒)よろけて止まり、頭の上に星が回る。バット・ボール・殴るのどれでも 3 回でのびて帰り、その件では もう追ってこない(罰金なし)(js/social.js)。血・けがの表現は無い
//  - 殴られた人: よろけて、怒る(💢 こちらを向く)か逃げる(💦 走って離れる)か目を回す(💫)。殴ると少しして警備員が来る(social.js の incident)
//  - 自由度(アプリにも入る。人に当てる・殴る・奪うは入らない): 落ちている物(空き缶・紙コップ・ボール・バット)を E で拾う・ごみ箱に捨てる・F で投げる、
//    E で段・塀・ベンチの屋根などによじ登る(前に壁があり、0.75〜2.6 m 上に先へ続く床と体の入る空きがある時)、ジャンプ 0.93 m → 1.18 m(歩く・観戦)
//  - アプリ版(shop/config.js の noPunch。make_www.py が書く)・?nopunch=1 では、殴る・叩く・人や警備員に当てる・奪うを全部出さない(年齢区分 4+ のため)
//  ?nomischief=1 で入れない。試験は window.__mischief。
import * as THREE from 'three';
import { ITEMS } from './freeplay.js';

const params = new URLSearchParams(location.search);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const NOPUNCH = (() => { try { return /[?&]nopunch=1/.test(location.search) || !!(window.IPPOME_APP && window.IPPOME_APP.noPunch); } catch (e) { return false; } })();
const K_MX = 'r4walk.mx.v1';
const JUMP = 7.2;
const THROW = params.has('throwui');   // 11/29 夜 持ち主「なげるやつも必要ないです現状」: 投げる(物・ボール・警備員へ)は出さない。拾う・持つは残す(?throwui=1 で出す)   // 高さ 7.2² / 44 = 1.18 m(前は 6.4 で 0.93 m)
const app = () => window.__app || null;
const fpOf = () => { const A = app(); return A && A.freeplay; };
const SO = () => window.__social || null;
const O = () => window.__online || null;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
// 落ちている物(ごみ)。拾う・投げる・ごみ箱に捨てる。値段は無い
ITEMS.gomi_can = ITEMS.gomi_can || { name: '空き缶', price: 0, hold: 'bottle', col: 0xb8c0c8, use: 'toss' };
ITEMS.gomi_cup = ITEMS.gomi_cup || { name: '紙コップ', price: 0, hold: 'cup', col: 0xd8d2c4, use: 'toss' };
const LITTER = ['gomi_can', 'gomi_cup', 'gomi_can', 'gomi_cup', 'ball', 'ball', 'bat'];
const SAY_HIT = ['いてっ!', 'なにすんだ!', 'ちょっと!', 'うわっ!', 'やめてよ!'];
const SAY_CLERK = ['お客さん!?', 'ちょっと何するんですか!', '警備の方ー!'];

class Mischief {
  constructor() {
    this.rec = Object.assign({ th: 0, pu: 0, last: 0 }, LS.get(K_MX, {}));
    if (Date.now() - (this.rec.last || 0) > 86400000) { this.rec.th = 0; this.rec.pu = 0; }
    this.bubs = []; this.reacts = []; this.cool = 0; this.litT = 0; this.owedT = 0; this.cur = null; this.patched = false; this.hits = [];
    this.css(); this.ui();
    addEventListener('keydown', (e) => this.onKey(e), true);
    let lastT = performance.now();
    const loop = () => { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { this.tick(dt); } catch (er) { if (!this._warned) { this._warned = true; console.warn('mischief', er); } } };
    requestAnimationFrame(loop);
  }
  css() {
    const st = document.createElement('style'); st.id = 'mxCss';
    st.textContent = `
#mxBtn{right:max(112px,calc(env(safe-area-inset-right) + 112px));bottom:calc(max(40px,env(safe-area-inset-bottom)) + 98px);width:72px;height:72px;background:rgba(255,170,60,.38);border-color:rgba(255,190,90,.95);color:#fff;padding:3px;font-size:13px;line-height:1.15;z-index:9}
#mxBtn.pu{background:rgba(200,50,40,.55);border-color:#ffb3a8}
#mxBtn.hide,#mxPr.hide,.mxHeld.hide{display:none}
.mxHeld{right:max(24px,env(safe-area-inset-right));width:62px;height:62px;color:#fff;font-size:13px;z-index:9}
#mxThrow{bottom:calc(max(30px,env(safe-area-inset-bottom)) + 236px);background:rgba(255,170,60,.42);border-color:rgba(255,190,90,.95)}
#mxStow{bottom:calc(max(30px,env(safe-area-inset-bottom)) + 163px);background:rgba(40,90,170,.45);border-color:rgba(150,200,255,.95)}
#mxDrop{bottom:calc(max(30px,env(safe-area-inset-bottom)) + 90px);background:rgba(90,90,90,.45);border-color:rgba(220,220,220,.9)}
#mxPr{position:fixed;left:50%;top:calc(60% + 50px);transform:translateX(-50%);z-index:9;background:rgba(0,0,0,.5);color:#fff;border-radius:10px;padding:3px 10px;font:700 13px/20px "Hiragino Sans","Yu Gothic",sans-serif;pointer-events:none}
#mxPr kbd{display:inline-block;min-width:16px;margin-right:6px;padding:0 5px;border-radius:4px;background:#ffd65a;color:#3a2300;font:900 12px/18px sans-serif;text-align:center}
#mxPr.pu kbd{background:#ff8a7a;color:#3a0800}
body.photo .mxHeld,body.replayOn .mxHeld,body.photo #mxBtn,body.photo #mxPr,body.replayOn #mxBtn,body.replayOn #mxPr{display:none!important}
`;
    document.head.appendChild(st);
  }
  ui() {
    const b = document.createElement('button'); b.id = 'mxBtn'; b.type = 'button'; b.className = 'round hide'; b.textContent = '反撃'; document.body.appendChild(b); this.elBtn = b;
    for (const ev of ['pointerdown', 'mousedown']) b.addEventListener(ev, (e) => e.stopPropagation());
    b.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); this.press(); }, { passive: false });
    b.addEventListener('click', (e) => { e.stopPropagation(); this.press(); });
    // 11/29 夜 持ち主「ばっとは投げれるようにして 捨てられるように選択肢で増やして」: 物を持っている時はスマホの右に「投げる」「しまう」「捨てる」の 3 つ(PC は T・Q・G)
    const mkHeld = (id, label, fn) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'round hide mxHeld'; b.textContent = label; document.body.appendChild(b);
      for (const ev of ['pointerdown', 'mousedown']) b.addEventListener(ev, (e) => e.stopPropagation());
      b.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); const fp = fpOf(); if (fp && fp.held && this.cool <= 0) { this.cool = 0.3; fn(fp); } }, { passive: false });
      b.addEventListener('click', (e) => { e.stopPropagation(); const fp = fpOf(); if (fp && fp.held) fn(fp); }); return b; };
    this.elThrow = mkHeld('mxThrow', '投げる', () => this.toss());
    this.elStow = mkHeld('mxStow', 'しまう', (fp) => fp.stow());
    this.elDrop = mkHeld('mxDrop', '捨てる', () => this.dropHeld());
    const p = document.createElement('div'); p.id = 'mxPr'; p.className = 'hide'; document.body.appendChild(p); this.elPr = p;
  }
  // ---------------------------------------------------------------- freeplay.js の E に「拾う・捨てる・よじ登る」を足す(すっきりの形)・売店の窓に「奪う」
  patch(fp) {
    if (this.patched || !fp) return; this.patched = true;
    const oAct = fp.action.bind(fp), oUse = fp.useAction.bind(fp), oMenu = fp.menuFor.bind(fp), oSit = fp.sitAction.bind(fp);
    fp.action = (mode) => { const r = oAct(mode); if (r || mode !== 'walk' || params.has('nomxpick')) return r; return this.pickAction(fp); };
    fp.useAction = (mode) => {
      if (mode !== 'walk') return oUse(mode);
      const bin = this.binAction(fp); if (bin) return bin;   // ごみを持っていれば、売店の前でも捨てるが先
      const pa = fp.peopleAction(); if (pa) return pa;
      const c = params.has('nomxclimb') ? null : this.climbAction(); if (c) return c;
      return oUse(mode);
    };
    fp.sitAction = () => oSit();
    // 11/29 夜 持ち主「しまうとかも出来るように」: 手の物をしまう(拾った物・盗んだ物・ボール・バット・ごみも袋へ。グッズ・記念ボールは持ち物へ)。袋から取り出せる
    const oStow = fp.stow.bind(fp);
    fp.stow = (quiet) => {
      const h = fp.held; if (!h) return; const it = ITEMS[h.id];
      if (it && !it.keep && it.use !== 'eat' && it.use !== 'drink') { fp.heldRoot.remove(h.mesh); fp.held = null; fp.bagAdd(h.id); if (!quiet) fp.say(`${it.name}をしまった`, '袋から取り出せます', { must: true, ms: 1300 }); this.stowed = (this.stowed || 0) + 1; return; }
      this.stowed = (this.stowed || 0) + 1; return oStow(quiet);
    };
    fp.openBagSimple = () => this.openBag(fp);
    if (!THROW) {   // 手のボールを投げる・バットで自分で打つ(クリック・使う)も出さない
      const oUseFn = fp.use.bind(fp);
      fp.use = () => { const h = fp.held, it = h && ITEMS[h.id]; if (it && (it.use === 'throw' || it.use === 'swing' || it.use === 'toss')) return false; return oUseFn(); };
    }
    fp.menuFor = (title, ids) => {
      oMenu(title, ids);
      if (NOPUNCH || !fp.simple || !fp.sheetOn) return;
      const list = fp.elSheet && fp.elSheet.querySelector('.list'); if (!list) return;
      const ok = ids.filter((id) => ITEMS[id] && ITEMS[id].price > 0).slice(0, 8); if (!ok.length) return;
      const src = fp.lastStall || null;
      const row = document.createElement('button'); row.className = 'row mxSteal'; row.innerHTML = '<span class="l">💨 お金を払わずに奪う…</span><span class="p">泥棒</span>';
      row.style.background = 'rgba(150,30,20,.55)';
      row.addEventListener('click', () => {
        fp.sheet(`${title} から奪う`, ok.map((id) => ({ icon: id, label: ITEMS[id].name, tag: '奪う', run: () => { fp.closeSheet(); this.steal(id, src); } })), '店員に追いかけられます。捕まると罰金(ゲームの中のお金)と品の代金。');
      });
      list.appendChild(row);
    };
  }
  // 持ち物の窓(freeplay の openBagSimple の写し。食べ物でない物は「取り出す」だけ)
  openBag(fp) {
    const rows = [], isFood = (it) => !!(it && (it.use === 'eat' || it.use === 'drink')), eatW = (it) => (it && it.use === 'drink' ? '飲む' : '食べる');
    const take = (id) => { fp.stow(true); if (fp.bag[id] > 0) { fp.bag[id]--; try { localStorage.setItem('r4walk.fp.bag', JSON.stringify(fp.bag)); } catch (e) { /* */ } } fp.hold(id); };
    const it0 = fp.held && ITEMS[fp.held.id];
    if (it0) {
      const acts = []; if (isFood(it0)) acts.push({ t: eatW(it0), main: true, run: () => { fp.closeSheet(); fp.use(); } });
      if (fp.held.id !== 'kinen') acts.push({ t: '投げる', run: () => { fp.closeSheet(); this.toss(); } });
      acts.push({ t: 'しまう', run: () => { fp.closeSheet(); fp.stow(); } });
      rows.push({ head: '手に持っている' }, { icon: fp.held.id, label: it0.name, acts, run: () => { fp.closeSheet(); fp.stow(); } });
    }
    const inBag = Object.entries(fp.bag).filter(([id, n]) => n > 0 && ITEMS[id]);
    if (inBag.length) rows.push({ head: '袋の中' });
    for (const [id, n] of inBag) { const it = ITEMS[id]; rows.push({ icon: id, label: n > 1 ? `${it.name} ×${n}` : it.name, run: () => { fp.closeSheet(); take(id); },
      acts: isFood(it) ? [{ t: eatW(it), main: true, run: () => { fp.closeSheet(); take(id); fp.use(); } }, { t: '持つ', run: () => { fp.closeSheet(); take(id); } }] : [{ t: '取り出す', main: true, run: () => { fp.closeSheet(); take(id); } }] }); }
    const goods = Object.keys(ITEMS).filter((id) => ITEMS[id].keep && fp.owned[id] && !(fp.held && fp.held.id === id));
    if (goods.length) rows.push({ head: 'グッズ' });
    for (const id of goods) rows.push({ icon: id, label: ITEMS[id].name, acts: [{ t: '取り出す', run: () => { fp.closeSheet(); fp.stow(true); fp.hold(id); } }], run: () => { fp.closeSheet(); fp.stow(true); fp.hold(id); } });
    if (!rows.length) rows.push({ label: '空です(買った物・拾った物・しまった物が入ります)', tag: '', off: true, run: () => {} });
    fp.sheet('持ち物', rows);
  }
  // 落ちている物・止まった球を拾う(すっきりの形では前は拾えなかった)
  pickAction(fp) {
    if (fp.held) return null;
    const p = app().player.pos; let best = null, bd = 1.4;
    for (const o of fp.loose) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < bd && Math.abs(o.pos.y - p.y) < 1.4) { bd = d; best = { label: `${ITEMS[o.id] ? ITEMS[o.id].name : '物'}を拾う`, run: () => fp.pick(o) }; } }
    for (const b of fp.balls) { if (b.sim.state === 'fly') continue; const d = Math.hypot(b.sim.p.x - p.x, b.sim.p.z - p.z); if (d < Math.min(bd, 1.2) && Math.abs(b.sim.p.y - p.y) < 1.4) { bd = d; best = { label: `${b.id && ITEMS[b.id] ? ITEMS[b.id].name : 'ボール'}を拾う`, run: () => { fp.group.remove(b.mesh); fp.balls.splice(fp.balls.indexOf(b), 1); fp.hold(b.id || 'ball'); } }; } }
    return best;
  }
  binAction(fp) {
    if (!fp.held || fp.held.id === 'ball' || fp.held.id === 'bat') return null;
    const it = ITEMS[fp.held.id]; if (!it || (it.use !== 'toss' && !fp.held.empty)) return null;
    const p = app().player.pos, b = (fp.bins2 || []).concat(fp.bins || []).find((q) => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 1.8 && Math.abs((q.p.y ?? p.y) - p.y) < 1.5);
    if (!b) return null;
    return { label: 'ごみ箱に捨てる', run: () => { fp.heldRoot.remove(fp.held.mesh); fp.held = null; fp.say(`${it.name}を捨てた`, 'きれいになった'); this.tidy = (this.tidy || 0) + 1; } };
  }
  // ---------------------------------------------------------------- よじ登る(段・塀・ベンチの屋根・植え込みの縁など)
  climbAction() {
    const A = app(), pl = A.player; if (!pl.onGround || !A.bvh) return null;
    const now = performance.now(), c = this._climbC;
    if (c && now - c.t < 200 && Math.hypot(pl.pos.x - c.x, pl.pos.z - c.z) < 0.12 && Math.abs(pl.yaw - c.yaw) < 0.06) return c.a;
    const a = this.findClimb(); this._climbC = { t: now, x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw, a }; return a;
  }
  findClimb() {
    const A = app(), pl = A.player, p = pl.pos, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), bvh = A.bvh;
    let w = null; for (const hh of [0.45, 0.9]) { const h = bvh.raycastFirst(new THREE.Ray(V(p.x, p.y + hh, p.z), V(fx, 0, fz)), THREE.DoubleSide, 0, 0.95); if (h && (!w || h.distance < w.distance)) w = h; }
    if (!w) return null;
    for (const d of [0.3, 0.5, 0.75, 1.0]) {
      const t = w.distance + d, x = p.x + fx * t, z = p.z + fz * t;
      const g = A.groundAt(x, z, p.y + 3.0); if (g == null || g - p.y < 0.75 || g - p.y > 2.6) continue;
      const g2 = A.groundAt(x + fx * 0.45, z + fz * 0.45, g + 0.6); if (g2 == null || Math.abs(g2 - g) > 0.5) continue;   // 先へ床が続く(細い縁・手すりの上ではない)
      const up = bvh.raycastFirst(new THREE.Ray(V(x, g + 0.1, z), V(0, 1, 0)), THREE.DoubleSide, 0, 1.75); if (up) continue;   // 体の入る空き
      const top = bvh.raycastFirst(new THREE.Ray(V(p.x, g + 0.35, p.z), V(fx, 0, fz)), THREE.DoubleSide, 0, t); if (top) continue;   // 乗る高さで前がふさがっていない(屋根の下の壁など)
      return { label: 'よじ登る', run: () => this.climbTo(x, g, z) };
    }
    return null;
  }
  climbTo(x, y, z) {
    const A = app(), pl = A.player, fp = fpOf();
    A.place(x, y + 0.02, z, pl.yaw, pl.pitch);
    if (A.sound && A.sound.sfx) A.sound.sfx('base_step', { gain: 0.3, rate: 0.8 });
    if (fp) fp.say('よじ登った', null, { ms: 1100 });
    this.climbed = (this.climbed || 0) + 1;
  }
  // ---------------------------------------------------------------- 近くの相手
  ahead(px, pz, maxD, cone = 1.25) {   // 自分の前(±cone ラジアン)で maxD の中か。戻りは距離
    const pl = app().player, dx = px - pl.pos.x, dz = pz - pl.pos.z, d = Math.hypot(dx, dz); if (d > maxD) return -1;
    if (d < 0.8) return d;
    let a = Math.atan2(-dx, -dz) - pl.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a) <= cone ? d : -1;
  }
  target(maxD = 2.2) {
    if (this.noTarget) return null;   // 試験用(近くに人がいない形を作る)
    const A = app(), fp = fpOf(), p = A.player.pos; let best = null, bd = 1e9;
    const take = (d, t) => { if (d >= 0 && d < bd) { bd = d; best = t; } };
    const S = SO(), G = S && S.inst && S.inst.G;
    if (G && G.state !== 'leave' && G.state !== 'ko' && Math.abs(G.pos.y - p.y) < 1.6) take(this.ahead(G.pos.x, G.pos.z, maxD + 0.4), { kind: 'guard', pos: G.pos });
    for (const P of (S && S.inst && S.inst.patrol) || []) { if (P.busy || !P.F.root.visible || Math.abs(P.pos.y - p.y) > 1.6) continue; take(this.ahead(P.pos.x, P.pos.z, maxD + 0.4), { kind: 'pguard', pos: P.pos }); }   // 巡回の警備員も殴れる(すぐ気づいて追ってくる)
    const W = fp && fp.walkers();
    if (W && W.agents && W.group && W.group.visible) for (const a of W.agents) { if (!a.p || a.state === 'seated' || Math.abs(a.pos.y - p.y) > 1.3) continue; take(this.ahead(a.pos.x, a.pos.z, maxD), { kind: 'agent', a, pos: a.pos }); }
    for (const c of (fp && fp.clerks) || []) { if (!c.root || !c.root.visible) continue; const q = c.root.getWorldPosition(V()); if (Math.abs(q.y - p.y) > 1.5) continue; take(this.ahead(q.x, q.z, maxD + 0.6), { kind: 'clerk', c, pos: q }); }
    if (W && W.stalls) for (const s of W.stalls) { const c = s.clerk; if (!c || !c.root || !c.root.visible) continue; const q = c.root.getWorldPosition(V()); if (Math.abs(q.y - p.y) > 1.5) continue; take(this.ahead(q.x, q.z, maxD + 0.6), { kind: 'clerk', c, pos: q }); }
    const on = O(); if (on && on.inst && on.inst.active) for (const q of on.inst.shown) { if (!q.F || !q.F.root.visible || Math.abs(q.pos.y - p.y) > 1.6) continue; take(this.ahead(q.pos.x, q.pos.z, Math.min(maxD + 0.2, 2.4)), { kind: 'peer', uid: q.uid, pos: q.pos }); }
    if (!best) {   // 客席に座っている人(描いた客席。いちばん近い席)
      const c = window.__crowd, s = c && c.seats, my = A.ui && A.ui.app && A.ui.app.mode === 'sit';
      if (s && !my && p.y > 0.8) {   // 11/29 夜 軽く: 席を 4 m の升目に分けて、近くの升目だけ見る(前は毎こま 4 万席を全部見ていた)
        if (!this.seatGrid || this.seatGrid.n !== s.n) { const G = new Map(); for (let i = 0; i < s.n; i++) { const k = `${Math.floor(s.x[i] / 4)},${Math.floor(s.z[i] / 4)}`; let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } this.seatGrid = { n: s.n, G }; }
        let bi = -1, bb = 1.25; const cx = Math.floor(p.x / 4), cz = Math.floor(p.z / 4);
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) for (const i of this.seatGrid.G.get(`${gx},${gz}`) || []) { if (Math.abs(s.y[i] - p.y) > 1.0) continue; const d = Math.hypot(s.x[i] - p.x, s.z[i] - p.z); if (d < bb && d > 0.35) { bb = d; bi = i; } }
        if (bi >= 0) best = { kind: 'seat', i: bi, pos: V(s.x[bi], s.y[bi], s.z[bi]) };
      }
    }
    if (best) best.d = bd;
    return best;
  }
  guardSeen() { const S = SO(); if (!S || !S.inst || !S.inst.chased) return null; const g = S.guard(); return g && g.state === 'run' && g.stun <= 0 ? g : null; }
  // ---------------------------------------------------------------- ボタンの中身
  current() {
    const A = app(), fp = fpOf(); if (!A || !A.player || !fp || A.overlay || fp.sheetOn) return null;
    const m = A.ui && A.ui.app ? A.ui.app.mode : null;
    if (!document.body.classList.contains('playing')) return null;
    // 11/29 夜 持ち主「スマホ版 座り込む要らない 寝転ぶ要らない」: スマホではその場に座る・寝転ぶを出さない(PC は F・C のまま。客席の椅子に座る(E)は今まで通り)
    if (m === 'fprest') { if (IS_TOUCH) return null; if (fp.rest && fp.rest.kind === 'sit') return { label: '寝転ぶ', run: () => { fp.rest.kind = 'lie'; A.player.pitch = 0.9; fp.say('寝転んだ'); } }; return null; }
    if (m !== 'walk') return null;
    const S = SO(), soc = S && S.inst;
    if (!NOPUNCH) {
      const g = this.guardSeen();
      if (g && g.dist < 2.7) return { label: 'バットで叩く', pu: true, run: () => this.swing(true) };
      const t = this.target(2.2), bat = fp.held && fp.held.id === 'bat';
      const hitIt = () => ({ label: bat ? 'バットで叩く' : '殴る', pu: true, run: () => (bat ? this.swing(false) : this.punch(t)) });
      if (t && t.d <= 1.3 && t.kind !== 'clerk') return hitIt();   // 目の前の人は殴る(売店の列の人も)。店員は台の向こうなので奪うが先
      if (!(soc && soc.chased) && fp.nearStall && fp.simple) { const st = fp.nearStall(); if (st) return { label: '奪う', pu: true, run: () => this.stealFrom(st) }; }
      if (t) { const bat = fp.held && fp.held.id === 'bat'; return { label: bat ? 'バットで叩く' : '殴る', pu: true, run: () => (bat ? this.swing(false) : this.punch(t)) }; }
      if (THROW && g && g.dist < 26 && g.seen) return { label: 'ボールを投げる', pu: true, run: () => this.throwAt() };
    }
    // 11/29 夜 持ち主「バットは投げるみたいなのを入れてください 手に入れたものは投げられるように」: 手に物を持っている時だけ「投げる」(記念ボールは投げない)
    if (fp.held && fp.held.id !== 'kinen') return { label: '投げる', run: () => this.toss() };
    if (soc && soc.chased) return null;   // 追われている間は座らない
    if (IS_TOUCH) return null;
    return { label: 'その場に座る', run: () => fp.setRest('sit'), quiet: true };
  }
  press() { const c = this.current(); if (!c || this.cool > 0) return; this.cool = 0.35; c.run(); this._curDirty = true; }
  onKey(e) {
    if ((e.code === 'KeyT' || e.code === 'KeyG') && !e.repeat) {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      const A = app(), fp = fpOf(); if (!A || A.overlay || !fp || !fp.held || fp.sheetOn) return;
      const m = A.ui && A.ui.app ? A.ui.app.mode : null; if (m !== 'walk') return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyT') this.toss(); else this.dropHeld(); return;
    }
    if (e.code !== 'KeyF' || e.repeat) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const A = app(); if (!A || A.overlay) return;
    const m = A.ui && A.ui.app ? A.ui.app.mode : null; if (m !== 'walk' && m !== 'fprest') return;   // 守備(F で飛び込む)・打席は今まで通り
    e.preventDefault(); e.stopImmediatePropagation(); this.press();
  }
  // ---------------------------------------------------------------- 叩く・殴る・投げる
  stash(fp) {   // 手の物を袋・持ち物へ(なくさない)
    const h = fp.held; if (!h) return; const it = ITEMS[h.id];
    fp.heldRoot.remove(h.mesh); fp.held = null;
    if (it && it.keep) { fp.owned[h.id] = 1; try { localStorage.setItem('r4walk.fp.owned', JSON.stringify(fp.owned)); } catch (e) { /* */ } }
    else if (it && (it.use === 'eat' || it.use === 'drink')) fp.bagAdd(h.id);
  }
  swing(atGuard) {
    const fp = fpOf(); if (!fp) return;
    if (!fp.held || fp.held.id !== 'bat') { this.stash(fp); fp.hold('bat'); }
    fp.anim = { kind: 'swing', t: 0, dur: 0.6 };
    setTimeout(() => {
      const g = this.guardSeen(), S = SO();
      if (g && g.dist < 3.0 && S.hit('bat')) { this.hits.push({ k: 'guard-bat', t: Date.now() }); return; }
      const t = this.target(2.6); if (t) this.hitTarget(t, 'bat'); else if (atGuard) SO() && SO().toast('空振り!', 'r', 900);
    }, 180);
  }
  punch(t) {
    const fp = fpOf(); if (fp) fp.anim = { kind: 'throw', t: 0, dur: 0.45 };
    this.hitTarget(t, 'punch');
  }
  hitTarget(t, kind) {
    const S = SO(), A = app(), me = A.player.pos;
    if (NOPUNCH) return false;
    this.rec.pu++; this.rec.last = Date.now(); LS.set(K_MX, this.rec);
    if (t.kind === 'guard') { const ok = S && S.hit(kind === 'ball' ? 'ball' : kind === 'bat' ? 'bat' : 'punch', me); if (ok) this.hits.push({ k: 'guard-' + kind, t: Date.now() }); return ok; }
    if (t.kind === 'peer') {
      const on = O(); if (!on) return false;
      const p = on.inst.peers.get(t.uid); if (!p) return false;
      if (kind === 'ball' || p.dist > 2.4) { if (on.emote(8, t.uid)) { if (S) { S.thud(0.35); S.inst.incident('punch', 2.5); } p.hit = 0.7; } }
      else if (S) S.emote(8, t.uid);
      this.hits.push({ k: 'peer-' + kind, t: Date.now() }); return true;
    }
    if (S) S.thud(kind === 'bat' ? 0.45 : 0.35);
    const say = (arr) => arr[Math.floor(Math.random() * arr.length)];
    if (t.kind === 'pguard') { if (S && S.inst) S.inst.incident('punch', 0.5); this.hits.push({ k: 'pguard-' + kind, t: Date.now() }); return true; }
    if (t.kind === 'agent') this.reactAgent(t.a, me, kind);
    else if (t.kind === 'clerk') { this.wobble(t.c.root); this.bub(t.pos, '💢'); S && S.toast(`店員「${say(SAY_CLERK)}」`, 'w', 2000); }
    else if (t.kind === 'seat') { this.bub(t.pos.clone().setY(t.pos.y + 0.1), Math.random() < 0.5 ? '💢' : '💫'); S && S.toast(`観客「${say(SAY_HIT)}」`, 'w', 1800); }
    this.hits.push({ k: t.kind + '-' + kind, t: Date.now() });
    if (S && S.inst) S.inst.incident('npc', 2.5);   // 殴ると少しして警備員が来る(今のまま)
    return true;
  }
  reactAgent(a, from, kind) {
    const dx = a.pos.x - from.x, dz = a.pos.z - from.z, d = Math.hypot(dx, dz) || 1, S = SO();
    const r = Math.random(), mood = kind === 'bat' ? (r < 0.5 ? 'flee' : 'dizzy') : (r < 0.4 ? 'angry' : r < 0.8 ? 'flee' : 'dizzy');
    a.state = 'stop'; a.t = 0; a.wait = mood === 'dizzy' ? 2.2 : 1.0; a.to = null;
    this.reacts.push({ a, x: dx / d, z: dz / d, t: 0, mood, sp0: a.speed });
    this.bub(a.pos, mood === 'angry' ? '💢' : mood === 'flee' ? '💦' : '💫', a);
    const nm = a.kind === 'vendor' ? '売り子' : a.kind === 'kid' ? '子ども' : '観客';
    if (S) S.toast(`${nm}「${SAY_HIT[Math.floor(Math.random() * SAY_HIT.length)]}」`, 'w', 1600);
    this.lastReact = { mood, kind: a.kind };
  }
  wobble(root) { this.reacts.push({ root, t: 0, mood: 'wob' }); }
  throwAt() {
    const fp = fpOf(), g = this.guardSeen(), S = SO(); if (!fp || !g || !S) return;
    if (!fp.held || fp.held.id !== 'ball') { this.stash(fp); }
    else { fp.heldRoot.remove(fp.held.mesh); fp.held = null; }
    const p = fp.handPos(), tg = V(g.x, (S.pos ? S.pos.y : app().player.pos.y) + 1.25, g.z), d = tg.clone().sub(p), L = d.length(), sp = 24, tt = L / sp;
    const v = d.multiplyScalar(1 / tt); v.y += 0.5 * 9.8 * tt * 1.05;
    const b = fp.spawnBall(p, v, "me"); b._mx = true;
    fp.anim = { kind: 'throw', t: 0, dur: 0.5 };
    if (app().sound && app().sound.sfx) app().sound.sfx('throw_catch', { gain: 0.25, rate: 1.3 });
  }
  toss() {
    const fp = fpOf(); if (!fp || !fp.held || fp.held.id === 'kinen') return;
    // 前(±25 度・25 m)に追ってくる警備員・人がいれば、その胸へ山なりで(当たりやすく)。いなければ見ている向きへ
    const aim = NOPUNCH ? null : this.aimTarget();
    if (aim) {
      const h = fp.held, p = fp.handPos(), d = aim.clone().sub(p), L = d.length(), sp = h.id === 'ball' ? 22 : 15, tt = L / sp;
      const v = d.multiplyScalar(1 / tt); v.y += 0.5 * 9.8 * tt * (h.id === 'ball' ? 1.05 : 1.2);
      fp.heldRoot.remove(h.mesh); fp.held = null; const it = ITEMS[h.id]; if (it && it.keep) { delete fp.owned[h.id]; try { localStorage.setItem('r4walk.fp.owned', JSON.stringify(fp.owned)); } catch (e) { /* */ } }
      fp.spawnBall(p, v, 'me', null, h.id === 'ball' ? undefined : h.id); fp.anim = { kind: 'throw', t: 0, dur: 0.5 };
    } else if (fp.held.id === 'ball') fp.throwBall(); else fp.throwHeld();
    const b = fp.balls[fp.balls.length - 1]; if (b) b._mx = true;
    try { const On = O(); if (b && On && On.itemEvent) On.itemEvent('t', b.id || 'ball', b.sim.p, b.sim.v); } catch (e) { /* 送れなくても投げられる */ }   // ほかの人の画面にも飛ぶ
    this.tossed = (this.tossed || 0) + 1;
  }
  aimTarget() {
    const A = app(), pl = A.player, S = SO(), G = S && S.inst && S.inst.G, list = [];
    if (G && G.state === 'run') list.push(G.pos);
    const W = fpOf() && fpOf().walkers(); if (W && W.agents) for (const a of W.agents) if (a.p && a.state !== 'seated') list.push(a.pos);
    let best = null, bd = 26;
    for (const q of list) { const d = Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z); if (d < 1.5 || d > bd || Math.abs(q.y - pl.pos.y) > 3) continue; let a = Math.atan2(-(q.x - pl.pos.x), -(q.z - pl.pos.z)) - pl.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 0.44) continue; bd = d; best = q; }
    return best ? V(best.x, best.y + 1.25, best.z) : null;
  }
  // 捨てる: 足もとに落として手を空に(袋にも入らない)。落ちた物は 90 秒で消える(その間は拾える)。記念ボールは捨てない
  dropHeld() {
    const fp = fpOf(), A = app(); if (!fp || !fp.held) return false;
    const h = fp.held, it = ITEMS[h.id];
    if (h.id === 'kinen') { fp.say('記念ボールは捨てられません', '「しまう」で持ち物へ', { must: true, ms: 1800 }); return false; }
    fp.heldRoot.remove(h.mesh); fp.held = null;
    if (it && it.keep) { delete fp.owned[h.id]; try { localStorage.setItem('r4walk.fp.owned', JSON.stringify(fp.owned)); } catch (e) { /* */ } }
    const p = A.player.pos, y = A.player.yaw, x = p.x - Math.sin(y) * 0.6, z = p.z - Math.cos(y) * 0.6, g = A.groundAt(x, z, p.y + 1);
    const o = fp.addLoose(h.id, V(x, (g ?? p.y) + (h.id === 'ball' ? 0.037 : 0.03), z)); o.mx = true; o.dropAt = Date.now();
    if (h.id !== 'ball' && h.id !== 'bat') o.mesh.rotation.z = Math.PI / 2;
    try { const On = O(); if (On && On.itemEvent) On.itemEvent('d', h.id, o.pos); } catch (e) { /* */ }   // ほかの人の画面にも落ちる
    fp.say(`${it ? it.name : '物'}を捨てた`, null, { ms: 1100 });
    this.dropped = (this.dropped || 0) + 1;
    return true;
  }
  // 投げた物が人・警備員に当たったか(ブラウザ版だけ)
  ballHits() {
    const fp = fpOf(); if (!fp || NOPUNCH) return;
    for (const b of fp.balls) {
      if (!b._mx || b._hit || b.sim.state !== 'fly' || b.t < 0.08) continue;
      const q = b.sim.p, S = SO(), G = S && S.inst && S.inst.G;
      const near = (pos, h, r = 0.75) => Math.hypot(q.x - pos.x, q.z - pos.z) < r && q.y > pos.y + 0.2 && q.y < pos.y + h;
      let t = null;
      if (G && G.state !== 'leave' && G.state !== 'ko' && near(G.pos, 2.0, 0.8)) t = { kind: 'guard', pos: G.pos };
      const W = fp.walkers();
      if (!t && W && W.agents) for (const a of W.agents) if (a.p && a.state !== 'seated' && near(a.pos, 1.8, 0.55)) { t = { kind: 'agent', a, pos: a.pos }; break; }
      const on = O(); if (!t && on && on.inst && on.inst.active) for (const p of on.inst.shown) if (p.F && p.F.root.visible && near(p.pos, 1.9, 0.6)) { t = { kind: 'peer', uid: p.uid, pos: p.pos }; break; }
      if (!t) continue;
      b._hit = true; b.sim.v.multiplyScalar(-0.25);
      this.hitTarget(t, 'ball');
    }
  }
  // ---------------------------------------------------------------- 奪う
  stealFrom(st) {
    const fp = fpOf(); const m = fp.stallMenu(st); const ids = (m.ids || []).filter((id) => ITEMS[id] && ITEMS[id].price > 0);
    if (!ids.length) { SO() && SO().toast('奪える物が無い', 'r', 1200); return; }
    this.steal(ids[Math.floor(Math.random() * ids.length)], st);
  }
  steal(id, st) {
    if (NOPUNCH) return false;
    const fp = fpOf(), S = SO(), A = app(), it = ITEMS[id]; if (!fp || !it) return false;
    if (fp.held && !(fp.held.id === 'ball' || fp.held.id === 'bat')) fp.bagAdd(id);   // 手が埋まっていれば袋へ
    else { fp.drop(true); fp.hold(id); }
    if (it.keep) { fp.owned[id] = 1; try { localStorage.setItem('r4walk.fp.owned', JSON.stringify(fp.owned)); } catch (e) { /* */ } }
    this.rec.th++; this.rec.last = Date.now(); LS.set(K_MX, this.rec);
    this.stolen = (this.stolen || []).concat([{ id, t: Date.now() }]).slice(-20);
    fp.say(`${it.name}を奪った!`, '逃げろ!', { must: true, ms: 1600 });
    if (!S || !S.inst) return true;
    S.addOwed(it.price); this.owedT = 0;
    // 店員が店の前から追う(もう警備員に追われていれば、警備員が勢いづく)
    let from = null;
    if (st) { const c = st.clerk || (st.clerks && st.clerks[0]); const q = c && c.root ? c.root.getWorldPosition(V()) : V(st.x, st.y, st.z); const fx = st.fx || 0, fz = st.fz || 1; from = V(q.x + fx * 1.4, st.y, q.z + fz * 1.4); const g = A.groundAt(from.x, from.z, st.y + 1.5); if (g != null && Math.abs(g - st.y) < 1) from.y = g; else from = V(st.x + fx * 1.2, st.y, st.z + fz * 1.2); }
    if (S.inst.chased) S.inst.incident('theft');
    else S.inst.spawnGuard('theft', 'clerk', from);
    return true;
  }
  // ---------------------------------------------------------------- 頭の上の印
  bub(pos, ch, a) {
    const A = app(); if (!A || !A.scene) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d');
    g.font = '72px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 48, 54);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.renderOrder = 8; sp.scale.setScalar(0.5);
    A.scene.add(sp); this.bubs.push({ sp, pos: pos.clone(), a, t: 0 });
    while (this.bubs.length > 8) this.dropBub(this.bubs.shift());
  }
  dropBub(b) { const A = app(); if (A && A.scene) A.scene.remove(b.sp); b.sp.material.map.dispose(); b.sp.material.dispose(); }
  // ---------------------------------------------------------------- ごみ(落ちている物)を時々置く
  litter(dt) {
    const fp = fpOf(), A = app(); if (!fp || params.has('nolitter')) return;
    this.litT -= dt; if (this.litT > 0) return; this.litT = 4;
    const m = A.ui && A.ui.app ? A.ui.app.mode : null; if (m !== 'walk') return;
    const p = A.player.pos, mine = fp.loose.filter((o) => o.mx && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 40);
    for (const o of fp.loose.filter((o) => o.mx && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) > 70)) { fp.group.remove(o.mesh); fp.loose.splice(fp.loose.indexOf(o), 1); }
    if (mine.length >= 6) return;
    const W = fp.walkers(), N = W && W.nodes;
    let cand = null;
    for (let k = 0; k < 12 && !cand; k++) {
      let x, y, z;
      if (N && N.length) { const n = N[Math.floor(Math.random() * N.length)]; if (Math.hypot(n.x - p.x, n.z - p.z) > 28 || Math.hypot(n.x - p.x, n.z - p.z) < 5) continue; x = n.x + (Math.random() - 0.5); z = n.z + (Math.random() - 0.5); y = n.y; }
      else { const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 14; x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r; y = p.y; }
      const g = A.groundAt(x, z, y + 1.5); if (g == null || Math.abs(g - y) > 1.2) continue;
      cand = V(x, g, z);
    }
    if (!cand) return;
    const id = LITTER[Math.floor(Math.random() * LITTER.length)];
    const o = fp.addLoose(id, cand.setY(cand.y + (id === 'ball' ? 0.037 : 0.03)));
    o.mx = true; if (id !== 'ball' && id !== 'bat') o.mesh.rotation.z = Math.PI / 2;
  }
  // ---------------------------------------------------------------- 毎こま
  tick(dt) {
    const A = app(); if (!A || !A.ready || !A.player) return;
    const fp = fpOf(); if (fp) this.patch(fp);
    if (A.P && A.P.jump < JUMP && !params.has('nojumpup')) A.P.jump = JUMP;
    this.cool = Math.max(0, this.cool - dt);
    // 殴られた人のよろけ・逃げる・怒る
    for (let i = this.reacts.length - 1; i >= 0; i--) {
      const r = this.reacts[i]; r.t += dt;
      if (r.mood === 'wob') { r.root.rotation.z = r.t < 0.8 ? Math.sin(r.t * 18) * 0.12 * (1 - r.t / 0.8) : 0; if (r.t > 0.8) this.reacts.splice(i, 1); continue; }
      const a = r.a;
      if (r.t < 0.25) { const k = dt / 0.25 * 0.7; a.pos.x += r.x * k; a.pos.z += r.z * k; if (a.p) a.p.root.position.copy(a.pos); }
      if (a.p) a.p.root.rotation.z = r.mood === 'dizzy' && r.t < 2 ? Math.sin(r.t * 9) * 0.1 : 0;
      if (r.mood === 'angry' && r.t < 1.2) { a.yaw = Math.atan2(r.x, r.z); }
      if (r.mood === 'flee' && r.t > 0.5 && !r.go) { r.go = true; a.state = 'walk'; a.t = 0; a.dir = [r.x, r.z]; a.to = null; a.speed = Math.max(3.2, r.sp0 * 3); }
      if (r.t > 6) { a.speed = r.sp0; if (a.p) a.p.root.rotation.z = 0; this.reacts.splice(i, 1); }
    }
    for (let i = this.bubs.length - 1; i >= 0; i--) {
      const b = this.bubs[i]; b.t += dt; const q = b.a ? b.a.pos : b.pos;
      b.sp.position.set(q.x, q.y + 2.15 + Math.min(0.25, b.t * 0.3), q.z); b.sp.material.opacity = b.t > 1.6 ? Math.max(0, 1 - (b.t - 1.6) / 0.4) : 1;
      if (b.t > 2.0) { this.dropBub(b); this.bubs.splice(i, 1); }
    }
    this.ballHits();
    { const fp4 = fpOf(); if (fp4 && fp4.loose) for (let i = fp4.loose.length - 1; i >= 0; i--) { const o = fp4.loose[i]; if (o.dropAt && Date.now() - o.dropAt > 90000) { fp4.group.remove(o.mesh); fp4.loose.splice(i, 1); } } }
    this.litter(dt);
    // 盗んだ代金は、追われずに 10 秒たったら(逃げ切ったら)消す
    const S = SO(); if (S && S.inst) { if (S.inst.chased || S.inst._incT) this.owedT = 0; else { this.owedT += dt; if (this.owedT > 10) S.inst.owed = 0; } }
    // ボタンの中身
    // 11/29 夜 軽く(持ち主「画面がくがくすると困る」): ボタンの中身は 0.1 秒ごとに決め直す(毎こまでなく)
    this._curT = (this._curT || 0) - dt; let c = this.cur;
    if (this._curT <= 0 || this._curDirty) { this._curT = 0.1; this._curDirty = false; c = this.current(); this.cur = c; }
    { const A2 = app(), m2 = A2.ui && A2.ui.app ? A2.ui.app.mode : null, fp2 = fpOf(); const st = IS_TOUCH && fp2 && fp2.held && !fp2.sheetOn && !A2.overlay && m2 === 'walk' && document.body.classList.contains('playing'); for (const b of [this.elThrow, this.elStow, this.elDrop]) b.classList.toggle('hide', !st); }
    const show = !!c && !(c.quiet && !IS_TOUCH) && !(IS_TOUCH && c.label === '投げる');
    if (IS_TOUCH) {
      this.elBtn.classList.toggle('hide', !show); this.elPr.classList.add('hide');
      if (show) { const t = c.label.length > 4 ? c.label.replace('バットで', 'バット\n').replace('ボールを', 'ボール\n').replace('その場に', 'その場に\n') : c.label; if (this.elBtn.textContent !== t) { this.elBtn.textContent = t; this.elBtn.style.whiteSpace = 'pre-line'; } this.elBtn.classList.toggle('pu', !!c.pu); }
    } else {
      this.elBtn.classList.add('hide');
      this.elPr.classList.toggle('hide', !show);
      if (show) { const fp3 = fpOf(), h = `<kbd>F</kbd>${c.label}` + (fp3 && fp3.held ? `${c.label === '投げる' ? '' : ' ・ <kbd>T</kbd>投げる'} ・ <kbd>Q</kbd>しまう ・ <kbd>G</kbd>捨てる` : ''); if (this.elPr.innerHTML !== h) this.elPr.innerHTML = h; this.elPr.classList.toggle('pu', !!c.pu); }
    }
  }
}

let inst = null;
const boot = () => {
  if (params.has('nomischief')) return;
  if (!window.__app || !window.__app.ready) { setTimeout(boot, 400); return; }
  inst = new Mischief();
  window.__mischief = {
    get inst() { return inst; }, NOPUNCH, JUMP,
    label: () => (inst.cur ? inst.cur.label : null), press: () => inst.press(), current: () => inst.current(),
    target: (d) => { const t = inst.target(d); return t && { kind: t.kind, x: t.pos.x, z: t.pos.z }; },
    steal: (id) => inst.steal(id, fpOf() && fpOf().nearStall && fpOf().nearStall()), stealFrom: () => { const st = fpOf().nearStall(); return st ? (inst.stealFrom(st), true) : false; },
    climb: () => inst.findClimb(), hits: () => inst.hits.slice(), rec: () => ({ ...inst.rec }), lastReact: () => inst.lastReact,
    drop: () => inst.dropHeld(), stats: () => ({ dropped: inst.dropped || 0, climbed: inst.climbed || 0, tossed: inst.tossed || 0, tidy: inst.tidy || 0, stolen: (inst.stolen || []).length, litter: fpOf() ? fpOf().loose.filter((o) => o.mx).length : 0 }),
    resetRec: () => { inst.rec = { th: 0, pu: 0, last: 0 }; LS.set(K_MX, inst.rec); },
  };
};
boot();
export default null;
