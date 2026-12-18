// 画面に出すもの(11/22 持ち主「画面内の情報量はある程度限られたものに」「画面内に出す出さないかは自分で決められるようにして」)
// 一時停止の画面に「画面に出すもの」の段を作り、項目ごとに出す/出さないを選ぶ。選んだ値は覚える(r4walk.hud)。
//  ・目標と道案内 = 目標の札のオン/オフ(r4walk.mk.on・G キー・札の「目標」ボタンと同じ値)
//  ・ガイド = 守備のガイド(r4walk.guide)、落下点 = 落下点の輪(r4walk.fallMark)。どちらも js/guide.js の値をそのまま使う(二重に持たない)
//  ・お金・持ち物(袋)・小さな地図・点数板・操作の説明 はここで覚え、body の class で隠す(各部品の出し入れの仕組みには手を入れない)
// 隠していても、袋は I キーと一時停止の「持ち物」、目標は J キー・G キーと一時停止の「目標の一覧」、全体の地図は M キーでいつでも開ける。
// 操作の説明(PC の下の帯)は、何も選んでいなければ初めの 3 回だけ出す(慣れたら自然に消える)。
const KEY = 'r4walk.hud', KEY_N = 'r4walk.hud.n';
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 使えない環境 */ } };

// where: free = 過ごす(歩く・座る)、def = 守備、all = どちらも
const ITEMS = [
  { k: 'wallet', t: 'お金', where: 'free' },
  { k: 'bag', t: '持ち物(袋)', where: 'free' },
  { k: 'goal', t: '目標と道案内', where: 'free' },
  { k: 'map', t: '小さな地図', where: 'free' },
  { k: 'board', t: '点数板', where: 'all' },
  { k: 'help', t: '操作の説明', where: 'all', pc: true },
  { k: 'guide', t: 'ガイド', where: 'def' },
  { k: 'fall', t: '落下点', where: 'def' },
  { k: 'carPop', t: 'プレーの札(UZR など)', where: 'def' },   // 11/25 夜 守備のキャリアの札(UZR +0.4・肩 +1・お手玉)。初めは出さない(js/career_ui.js が r4walk.hud を読む)
];
const OWN = ['wallet', 'bag', 'map', 'board', 'help', 'carPop'];
const OFF0 = ['carPop'];   // 何も選んでいない時は出さない物   // ここで覚える物(ほかはそれぞれの仕組みの値)
const HELP_N = 3;

const CSS = `
body.hud-off-wallet #fpWallet,body.hm-def #fpWallet{display:none!important}
body.hud-off-bag #fpBag,body.hm-def #fpBag,body.hm-def #fpHand{display:none!important}
body.hud-off-map #wayf{display:none!important}
body.hud-off-board #board{display:none!important}
body.hud-off-board.nosbfix #runMap,body.hud-off-board.nosbfix #sit{display:none!important}
body.hud-off-help #hint{display:none!important}
#pzGuide>.lab,#pzGuide .gdSeg{display:none!important}
#pzGuide .gdTutBtn{margin-top:0}
#mkOpt [data-mk="on"],#mkOpt [data-mk="off"]{display:none!important}
#hudOpt .seg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#hudOpt .seg button{position:relative;padding:0 8px 0 34px;white-space:nowrap;text-align:left;justify-content:flex-start;min-width:0}
#hudOpt .seg button::before{content:"";position:absolute;left:10px;top:50%;width:18px;height:18px;margin-top:-11px;border-radius:5px;border:2px solid rgba(255,255,255,.75);font:900 15px/18px sans-serif;text-align:center;color:#3a2300}
#hudOpt .seg button.on::before{content:"✓";background:#ffd65a;border-color:#ffd65a}
#hudOpt .seg button:not(.on){opacity:.6}
#hudOpt small{display:block;margin-top:6px;font-size:11.5px;opacity:.8;line-height:1.4}
#hudOpt .seg button{white-space:normal;line-height:1.15;overflow-wrap:anywhere;padding-top:4px;padding-bottom:4px}
#hudOpt .seg button.long{font-size:13px;letter-spacing:-.02em;flex-direction:column;align-items:flex-start;justify-content:center;text-align:left}
#hudOpt .seg button .sub{display:block;font-size:10.5px;font-weight:700;opacity:.85}
/* 11/30 持ち主「画面に出すものの下の欄、押すと出す…の字が白くて全然見えない」: 明るい板の上なので濃い紺の字に */
#hudOpt small{color:#163a5e;opacity:1;font-weight:700}
#hudOpt small .cQw{color:#163a5e;border-color:#163a5e;background:rgba(255,255,255,.6)}
#pzReplay{width:100%;box-sizing:border-box;justify-content:center}
`;

export class HudPrefs {
  // h: getMode・mokuhyo・defense・freeplay・ui・isTouch
  constructor(h) {
    this.h = h;
    this.v = Object.assign({}, lsGet(KEY, {}));
    this.n = +lsGet(KEY_N, 0) || 0;
    // 12/9 sbmap1217(App Store 11/28 星4「スコアボードを非表示にすると走者の表示まで消える」): 点数板を隠しても、走者の図(#runMap)と打つ前の状況の札(#sit)は残す。?nosbfix=1 で前の形(3つとも隠す)
    try { if (new URLSearchParams(location.search).has('nosbfix')) document.body.classList.add('nosbfix'); } catch (e) { /* */ }
    if (!document.getElementById('hudCss')) { const st = document.createElement('style'); st.id = 'hudCss'; st.textContent = CSS; document.head.appendChild(st); }
    this.apply();
    const tryUi = () => { if (this.h.ui() && document.querySelector('#panel .sheet')) this.injectPause(); else setTimeout(tryUi, 200); };
    tryUi();
    this._iv = setInterval(() => this.tick(), 250);
  }
  keys() { return ITEMS.map((x) => x.k); }
  guide() { const d = this.h.defense(); return d && d.guide; }
  get(k) {
    if (k === 'goal') { const m = this.h.mokuhyo(); return m ? !!m.on : lsGet('r4walk.mk.on', true) !== false; }
    if (k === 'guide') { const g = this.guide(); return g ? g.value() === 'on' : lsGet('r4walk.guide', 'on') !== 'off'; }
    if (k === 'fall') { const g = this.guide(); return g ? g.fallValue() === 'on' : lsGet('r4walk.fallMark', 'on') !== 'off'; }
    if (k in this.v) return !!this.v[k];
    if (k === 'help') return this.n <= HELP_N;
    if (OFF0.includes(k)) return false;
    return true;
  }
  set(k, on) {
    on = !!on;
    if (k === 'goal') { const m = this.h.mokuhyo(); if (m) m.setOn(on); else lsSet('r4walk.mk.on', on); }
    else if (k === 'guide') { const g = this.guide(); if (g) g.setValue(on ? 'on' : 'off'); else lsSet('r4walk.guide', on ? 'on' : 'off'); }
    else if (k === 'fall') { const g = this.guide(); if (g) g.setFall(on ? 'on' : 'off'); else lsSet('r4walk.fallMark', on ? 'on' : 'off'); }
    else if (OWN.includes(k)) { this.v[k] = on; lsSet(KEY, this.v); }
    this.apply(); this.paint();
    { const m = this.h.mokuhyo(); if (m && m.kind) try { m.place(); } catch (e) { /* 札の位置は次のこまで */ } }   // 点数板を隠した・出した時は目標の札の位置を置き直す
  }
  // モードを始めた回数(操作の説明を初めの 3 回だけ出す)
  onStart(mode) {
    if (!/^(game|knock|watch|walk)$/.test(mode || '')) return;
    this.n++; lsSet(KEY_N, this.n); this.apply();
    if (mode === 'game' || mode === 'knock') this.landTip();
  }
  // 12/9 landtip1217(App Store 11/27 星1「状況も把握しにくく縦画面でやるには限界がある」): 横向きでも遊べる(iOS・Android とも回転できる)のに知られていないので、
  //   スマホを縦で持って試合・ノックを始めた時に、初めの 2 回だけ下に小さく「横にすると広く見える」と出す(4 秒・押しても何も起きない)。?nolandtip=1 で出さない
  landTip() {
    try {
      if (/[?&]nolandtip=1/.test(location.search) || !this.h.isTouch || innerWidth >= innerHeight) return;
      const n = +lsGet('r4walk.landTip', 0) || 0; if (n >= 2) return;
      lsSet('r4walk.landTip', n + 1);
      let el = document.getElementById('landTip');
      if (!el) {
        el = document.createElement('div'); el.id = 'landTip';
        el.style.cssText = 'position:fixed;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 236px);transform:translateX(-50%);z-index:30;pointer-events:none;'
          + 'padding:8px 14px;border-radius:999px;background:rgba(5,12,38,.82);border:1.5px solid rgba(255,211,74,.75);color:#fff;font:800 13px/1.35 sans-serif;text-align:center;white-space:nowrap;opacity:0;transition:opacity .35s';
        el.textContent = 'スマホを横にすると、球場を広く見渡せます';
        document.body.appendChild(el);
      }
      clearTimeout(this._ltT); clearTimeout(this._ltT0);
      this._ltT0 = setTimeout(() => { el.style.opacity = '1'; }, 1200);
      this._ltT = setTimeout(() => { el.style.opacity = '0'; }, 5200);
    } catch (e) { /* 札は飾り */ }
  }
  apply() {
    const b = document.body.classList;
    for (const k of OWN) b.toggle('hud-off-' + k, !this.get(k));
  }
  tick() {
    const m = this.h.getMode();
    document.body.classList.toggle('hm-def', m === 'defense');
  }
  // 一時停止の画面に「画面に出すもの」の段(視点の行の下)と、目標の段に「持ち物」のボタン
  injectPause() {
    if (this.el) return;
    const sheet = document.querySelector('#panel .sheet'); if (!sheet) return;
    const o = document.createElement('div'); o.className = 'opt'; o.id = 'hudOpt';
    o.innerHTML = '<div class="lab"><i class="li li-eye"></i>画面に出すもの</div><div class="seg wrap"></div><small></small>';
    const tm = document.getElementById('times'), at = tm && tm.closest('.opt');
    sheet.insertBefore(o, at && at.parentNode === sheet ? at : null);
    o.querySelector('.seg').addEventListener('click', (e) => { const btn = e.target.closest('button'); if (!btn) return; e.stopPropagation(); this.set(btn.dataset.k, !this.get(btn.dataset.k)); });
    this.el = o;
    // 目標の段(js/mokuhyo.js の #mkOpt)は「開く」の段にする: 目標の一覧・持ち物・はじめの案内(オン/オフはこの段へ移した)
    const mk = document.getElementById('mkOpt');
    if (mk) {
      const lab = mk.querySelector('.lab'); if (lab) lab.textContent = '開く';
      const seg = mk.querySelector('.seg'), li = seg && seg.querySelector('[data-mk="list"]');
      if (seg && !seg.querySelector('[data-hud="bag"]')) {
        const bb = document.createElement('button'); bb.type = 'button'; bb.dataset.hud = 'bag'; bb.textContent = '持ち物';
        bb.addEventListener('click', (e) => { e.stopPropagation(); const ui = this.h.ui(), fp = this.h.freeplay(); if (ui && ui.resume) ui.resume(); setTimeout(() => { if (fp && fp.openBagSimple) fp.openBagSimple(); }, 30); });
        if (li) li.after(bb); else seg.appendChild(bb);
      }
    }
    const ui = this.h.ui(), pz = ui.pause.bind(ui);
    ui.pause = (...a) => { const r = pz(...a); this.paint(); return r; };
    this.paint();
  }
  where() { const m = this.h.getMode(); return m === 'defense' ? 'def' : (m === 'walk' || m === 'sit') ? 'free' : 'other'; }
  paint() {
    const o = this.el; if (!o) return;
    const w = this.where(), touch = this.h.isTouch;
    const list = ITEMS.filter((x) => (x.where === 'all' ? w !== 'other' || x.k !== 'board' : x.where === w) && !(x.pc && touch));
    const seg = o.querySelector('.seg');
    const sig = list.map((x) => x.k).join(',');
    if (seg.dataset.sig !== sig) { seg.dataset.sig = sig; seg.innerHTML = ''; for (const x of list) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = x.k; const m = /^(.+?)((.+))$/.exec(x.t); if (m && x.t.length > 7) { b.textContent = m[1]; const sb = document.createElement('span'); sb.className = 'sub'; sb.textContent = m[2]; b.appendChild(sb); } else b.textContent = x.t; b.classList.toggle('long', x.t.length > 7); seg.appendChild(b); } }   // 11/30 持ち主「プレーの札(UZR など)がスマホ画面で途切れている」: 長い名前は 2 行まで折り返す・少し小さな字
    for (const b of seg.querySelectorAll('button')) { const on = this.get(b.dataset.k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    o.querySelector('small').textContent = w === 'def' ? '押すと出す/隠すが切り替わります。ガイドは向き・合図・投げる先、落下点は地面の輪(出さないと守備のキャリアの経験値+10%)'
      : w === 'free' ? (touch ? '押すと出す/隠すが切り替わります。隠しても下の「開く」からいつでも見られます' : '押すと出す/隠すが切り替わります。隠しても I(持ち物)・J(目標)・G(道案内)・M(地図)でいつでも開けます')
        : '押すと出す/隠すが切り替わります';
    // 11/26 「プレーの札(UZR など)」の UZR の注釈: 守備の時だけ、説明の後ろに小さな「?」(押すと js/career_ui.js の注釈)
    if (w === 'def' && list.some((x) => x.k === 'carPop')) {
      const q = document.createElement('button'); q.type = 'button'; q.className = 'cQ cQw'; q.textContent = 'UZR とは'; q.setAttribute('aria-label', 'UZR とは');
      q.addEventListener('click', (e) => { e.stopPropagation(); try { window.__career.ui.uzrHelp(); } catch (err) { /* キャリアが無い */ } });
      const sm = o.querySelector('small'); sm.append(' ', q);
    }
    o.classList.toggle('hide', !list.length);
  }
}
