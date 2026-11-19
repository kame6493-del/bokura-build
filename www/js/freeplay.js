// 自由に遊ぶ球場(11/19 持ち主「GTA みたいな自由度を、この球場に。何でもできるみたいな感じ」)。設計は docs\自由に遊べる球場.md。
// 「球場を歩く」「観戦して歩く」の中で動く。近くの物に触る(PC は E、スマホは右下の緑のボタン)を 1 つの仕組みにして、遊びを足していく。
//   物を持つ・投げる・打つ・捕る / その場で座る・寝転ぶ・すべり込む / 売店・売り子から買って食べる / 整備の車・カートを運転する
//   照明・屋根・花火・ジェット風船 / 着替え / 特別な席 / 空からの眺め / ハイタッチ / 観戦でのファウルボール
// お金はゲームの中だけの「円」(遊びでだけ増える。本物のお金で買う仕組みは無い)。?noprice=1 で値段と持っているお金を画面に出さない(ストア・宣伝の撮影用)。
// main.js からは new FreePlay(hooks) と、update・afterCamera・action・useAction・leave・onKey・click を呼ぶだけ。光源は足さない。
import * as THREE from 'three';
import { BallSim } from './ballsim.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Athlete } from './athletes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const yen = (n) => `${Math.round(n).toLocaleString('ja-JP')}円`;
const lsGet = (k, d) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 使えない環境 */ } };

// ---------------------------------------------------------------- 品(値段は本物の球場の相場に近い数。品名は普通の言葉)
// hold: 手に持つ形。use: 持って E(クリック)でする事
export const ITEMS = {
  yakisoba: { name: 'やきそば', price: 700, hold: 'box', col: 0xc8743a, use: 'eat' },
  karaage: { name: 'からあげ', price: 650, hold: 'cup', col: 0xd99a3a, use: 'eat' },
  bento: { name: 'お弁当', price: 1200, hold: 'box', col: 0x3b7d4f, use: 'eat' },
  hotdog: { name: 'ホットドッグ', price: 600, hold: 'dog', col: 0xc9853e, use: 'eat' },
  kakigori: { name: 'かき氷', price: 500, hold: 'cup', col: 0x7fc8e8, use: 'eat' },
  onigiri: { name: 'おにぎり', price: 300, hold: 'box', col: 0xf2f2ee, use: 'eat' },
  curry: { name: 'カレー', price: 900, hold: 'box', col: 0xb87a2a, use: 'eat' },
  takoyaki: { name: 'たこやき', price: 600, hold: 'box', col: 0xb8652a, use: 'eat' },
  beer: { name: 'ビール', price: 800, hold: 'cup', col: 0xf0c040, use: 'drink', adult: true },
  juice: { name: 'ジュース', price: 400, hold: 'cup', col: 0xf08a2a, use: 'drink' },
  tea: { name: 'お茶', price: 300, hold: 'bottle', col: 0x6a9a4a, use: 'drink' },
  cola: { name: 'コーラ', price: 400, hold: 'cup', col: 0x4a2a1a, use: 'drink' },
  megaphone: { name: 'メガホン', price: 1000, hold: 'mega', col: 0xff7a1a, use: 'cheer', keep: true },
  towel: { name: '応援タオル', price: 1800, hold: 'towel', col: 0x2f72b8, use: 'wave', keep: true },
  balloon: { name: 'ジェット風船', price: 300, hold: 'balloon', col: 0xe8463a, use: 'release' },
  ramen: { name: 'ラーメン', price: 900, hold: 'box', col: 0xd9b56a, use: 'eat' },
  ice: { name: 'アイスクリーム', price: 400, hold: 'cone', col: 0xf6e7c8, use: 'eat' },
  softcream: { name: 'ソフトクリーム', price: 450, hold: 'cone', col: 0xffffff, use: 'eat' },
  churros: { name: 'チュロス', price: 500, hold: 'stick', col: 0xc8873a, use: 'eat' },
  popcorn: { name: 'ポップコーン', price: 500, hold: 'cup', col: 0xf7e39a, use: 'eat' },
  plush: { name: 'ぬいぐるみ(パン太)', price: 2500, hold: 'plush', col: 0x2b2f3a, use: 'hug', keep: true },
  keychain: { name: 'キーホルダー', price: 800, hold: 'key', col: 0xfdc803, use: 'show', keep: true },
  minibat: { name: 'ミニバット', price: 1500, hold: 'minibat', col: 0xc9a066, use: 'cheer', keep: true },
  kinen: { name: '記念ボール', price: 1000, hold: 'ball', col: 0xf3f0e8, use: 'show', keep: true },
  ball: { name: 'ボール', price: 0, hold: 'ball', use: 'throw' },
  bat: { name: 'バット', price: 0, hold: 'bat', use: 'swing' },
};
// 店の窓の品の絵(ChatGPT で作った 5×5 の絵 img/fp_items.jpg。値段の数字は絵に入れず、画面の字で出す)。並びはこの順
const ICONS = ['yakisoba', 'karaage', 'bento', 'hotdog', 'kakigori', 'onigiri', 'curry', 'takoyaki', 'ramen', 'ice', 'softcream', 'churros', 'popcorn', 'beer', 'juice', 'tea', 'cola', 'megaphone', 'towel', 'plush', 'keychain', 'minibat', 'kinen', 'balloon', 'cap'];
// 売店の名前(walkers.js の STALLS と模型の売店)→ 並べる品
const MENUS = {
  'やきそば': ['yakisoba', 'onigiri', 'tea', 'cola'], 'からあげ': ['karaage', 'onigiri', 'juice', 'beer'], 'お弁当': ['bento', 'onigiri', 'tea'],
  'おべんとう': ['bento', 'onigiri', 'tea'], 'ドリンク': ['beer', 'juice', 'cola', 'tea'], 'かき氷': ['kakigori', 'juice'], 'グッズ': ['megaphone', 'towel', 'plush', 'keychain', 'minibat', 'kinen', 'balloon', 'cap', 'uni'],
  'ホットドッグ': ['hotdog', 'popcorn', 'cola', 'beer'], '甘い物': ['ice', 'softcream', 'churros', 'kakigori', 'juice'], 'ラーメン': ['ramen', 'onigiri', 'tea'], '自動販売機': ['tea', 'juice', 'cola'], 'コンビニ': ['onigiri', 'bento', 'hotdog', 'ice', 'popcorn', 'tea', 'juice', 'cola'], 'おみやげ': ['plush', 'keychain', 'towel', 'kinen', 'minibat', 'megaphone', 'cap', 'uni'], 'ワゴン': ['hotdog', 'popcorn', 'ice', 'beer', 'juice', 'tea', 'megaphone', 'towel', 'keychain', 'balloon'], 'ビール': ['beer', 'juice', 'tea'], 'カレー': ['curry', 'tea', 'juice'], 'たこやき': ['takoyaki', 'cola', 'tea'],
};
const VENDOR_MENU = ['beer', 'juice', 'tea', 'cola'];
// 着替え(架空の色。実在のチームの色の組み合わせは使わない)
const UNIS = [
  { k: 'u_home', name: 'ふだんの服(白い T シャツ・ジーンズ)', price: 0, jersey: 0xe8ebef, pants: 0x3a4f78, sock: 0x2b2f36, under: 0xe8ebef, casual: true },
  { k: 'c_red', name: 'ふだんの服(赤い T シャツ)', price: 2000, jersey: 0xc8323a, pants: 0x3a4f78, sock: 0x2b2f36, under: 0xc8323a, casual: true },
  { k: 'c_navy', name: 'ふだんの服(紺のパーカー・黒いズボン)', price: 3800, jersey: 0x1f3557, pants: 0x22252b, sock: 0x22252b, under: 0x1f3557, casual: true },
  { k: 'c_green', name: 'ふだんの服(緑の T シャツ・ベージュのズボン)', price: 2000, jersey: 0x3f8a4a, pants: 0xc8b48a, sock: 0x6a5a40, under: 0x3f8a4a, casual: true },
  { k: 'u_team', name: 'チームのユニフォーム(背番号つき)', price: 6800, team: true },
  { k: 'u_sky', name: '空色のユニフォーム', price: 6800, jersey: 0x7cc4f0, pants: 0xeceef2, sock: 0x1d5f9a, under: 0x1d5f9a },
  { k: 'u_mint', name: 'ミントのユニフォーム', price: 6800, jersey: 0x8fd9b6, pants: 0xf2f4f0, sock: 0x2a7a5a, under: 0x2a7a5a },
  { k: 'u_sun', name: 'ひまわり色のユニフォーム', price: 6800, jersey: 0xf6cf3a, pants: 0x2b2f3a, sock: 0x2b2f3a, under: 0x2b2f3a },
  { k: 'u_night', name: '夜空のユニフォーム', price: 7800, jersey: 0x1b2340, pants: 0x1b2340, sock: 0xd8b04a, under: 0xd8b04a },
  { k: 'u_peach', name: 'もも色のユニフォーム', price: 6800, jersey: 0xf3a6b6, pants: 0xffffff, sock: 0x9a3a52, under: 0x9a3a52 },
];
const CAPS = [
  { k: 'c_orange', name: 'だいだいの帽子', price: 0, cap: 0xff7a1a },
  { k: 'c_navy', name: '紺の帽子', price: 3500, cap: 0x1f3557 },
  { k: 'c_red', name: '赤い帽子', price: 3500, cap: 0xc8323a },
  { k: 'c_white', name: '白い帽子', price: 3500, cap: 0xf2f2ee },
  { k: 'c_green', name: '緑の帽子', price: 3500, cap: 0x2f7a45 },
];
const RIDES = { cart: { name: 'カート', price: 1000 }, bike: { name: '自転車', price: 500 }, kick: { name: 'キックボード', price: 400 } };
const SHOWS = { fireworks: { name: '花火', price: 5000 } };
const SEATS = {
  front: { name: '砂かぶり席(本塁の後ろの最前列)', price: 8000 },
  ofront: { name: '外野の最前列', price: 3000 },
  sky: { name: '空からの眺め(球場の上を一周)', price: 2000 },
};
// 球場ごとの名所(places.json の CAM_* の位置から眺める)。名前の言葉 → 見せる名前・外を向くか
// 潮凪のデッキ(CAM_03)は撮ってみると海が見えず木と壁だけだったので外した。
// 見る向き(aim): 'home' 本塁の方 / 'open' いちばん遠くまで見通せる向き(海・公園) / 正規表現 = その材質の形の真ん中(観覧車・列車)
const SIGHTS = [
  [/Wheel/i, '観覧車の見える所', /gondola_|wheel_steel/i], [/Viaduct|Rail_LF|Rail_Side/i, '線路の見える所', /train_body/i],
  [/Terrace/i, '外野のテラス', 'home'], [/Suites?/i, '個室の席(スイート)', 'home'], [/Vision/i, '大きな画面の前', 'home'], [/Roof_Inside/i, '屋根の中から', 'home'],
  [/Exterior_CF_Park|Park(?!_Wheel)/i, '外の公園', 'open'],
];
const SIGHT_PRICE = 1500;
// 球場の仕事(バイト)。watch: 試合中(観戦)だけ。pay: 1 回の目安。uni: 仕事の服(架空の色)。dur: 秒
const JOBS = [
  { k: 'beer', name: 'ビールの売り子', watch: true, dur: 180, uni: { jersey: 0xf6cf3a, pants: 0x2b2f3a, cap: 0xf6cf3a }, desc: 'タンクを背負って客席を回り、手を挙げたお客さんに売る(1 杯 200 円・10 杯で補充)' },
  { k: 'shop', name: '売店の店員', watch: false, dur: 120, uni: { jersey: 0xc8323a, pants: 0x2b2f3a, cap: 0xc8323a }, desc: '並んだお客さんの注文の品を渡す(正しく 1 つ 150 円・速いと上乗せ)' },
  { k: 'ball', name: 'ボールパーソン', watch: true, dur: 180, uni: { jersey: 0x1f3557, pants: 0x1f3557, cap: 0x1f3557 }, desc: 'ファウルゾーンで、転がってきた球を拾う(1 球 300 円)' },
  { k: 'clean', name: '清掃', watch: false, dur: 180, uni: { jersey: 0x6f8fa8, pants: 0x3a4a5a, cap: 0x6f8fa8 }, desc: 'ごみを拾って、燃えるごみ・プラのごみ箱へ(1 つ 80 円・分別で +60 円)' },
  { k: 'guide', name: '案内係', watch: false, dur: 240, uni: { jersey: 0xffffff, pants: 0x1f3557, cap: 0x1f3557 }, desc: '迷ったお客さん(? の印)を席の区画まで連れて行く(1 人 800 円)' },
  { k: 'cheer', name: '応援団の手伝い', watch: true, dur: 150, uni: { jersey: 0x15171c, pants: 0x15171c, cap: 0x15171c }, desc: 'メガホンで盛り上げる(チャンスの時は 300 円、ふだんは 50 円)' },
  { k: 'ground', name: 'グラウンド整備', watch: false, dur: 300, uni: { jersey: 0x2f7a45, pants: 0x2b2f3a, cap: 0x2f7a45 }, desc: '整備の車で内野をならして水をまく(2,500 円 + 1,500 円)' },
];
// 増える額(遊びでだけ増える)
const EARN = { mascot: 100, water: 1500, realFoul: 3000, start: 50000, firstPlace: 300, hit: 100, hr: 500, k: 100, gameEnd: 2000, foulPick: 500, foulCatch: 1500, drag: 2500, high5: 50, toStands: 200, catchBack: 30 };

export class FreePlay {
  constructor(h) {
    this.h = h;
    this.scene = h.scene;
    this.noPrice = h.params.has('noprice');
    this.yenV = lsGet('r4walk.fp.yen', null);
    if (this.yenV == null) { this.yenV = EARN.start; lsSet('r4walk.fp.yen', this.yenV); lsSet('r4walk.fp.gift2', true); }
    // 11/19 持ち主「最初は結構お金持たせて」: 前から遊んでいて 50,000 円より少ない人も、1 回だけ 50,000 円にそろえる
    if (!lsGet('r4walk.fp.gift2', false)) { if (this.yenV < EARN.start) this.yenV = EARN.start; lsSet('r4walk.fp.yen', this.yenV); lsSet('r4walk.fp.gift2', true); }
    this.owned = lsGet('r4walk.fp.owned', {});      // 持っている物(着替え・応援グッズ)
    this.bag = lsGet('r4walk.fp.bag', {});          // 袋の中の食べ物・飲み物の数
    this.genki = 50;                                // 元気(食べると上がる。応援の仕事の上乗せ)
    this.wear = lsGet('r4walk.fp.wear', { uni: 'u_home', cap: 'c_orange' });
    this.seen = lsGet('r4walk.fp.seen.' + h.stadium, {});
    this.log = [];
    this.held = null;            // { id, mesh, bites }
    this.balls = [];
    this.loose = [];             // 置いてある物(拾える): { id, mesh, pos }
    this.vehicles = [];
    this.drive = null;           // 運転中の車
    this.rest = null;            // その場で座る・寝転ぶ { kind }
    this.slide = null;
    this.anim = null;            // 自分の体の動き(3人称) { kind, t, dur }
    this.sky = null;             // 空からの眺め
    this.fx = [];                // 花火・風船
    this.cool = {};
    this.t = 0;
    this.spot = null;
    this.watchSeen = null;
    this.ui();
    this.group = new THREE.Group(); this.group.name = 'freeplay'; this.scene.add(this.group);
    this.heldRoot = new THREE.Group(); this.scene.add(this.heldRoot);
    window.__fp = this;
  }

  // ---------------------------------------------------------------- お金
  get yen() { return this.yenV; }
  earn(n, why) {
    if (!n) return;
    this.yenV += n; lsSet('r4walk.fp.yen', this.yenV);
    this.log.unshift({ n, why, t: Date.now() }); if (this.log.length > 12) this.log.pop();
    this.walletPop(`+${yen(n)}`, why);
  }
  spend(n) { if (this.yenV < n) return false; this.yenV -= n; lsSet('r4walk.fp.yen', this.yenV); this.walletPop(`-${yen(n)}`); if (this.yenV < 3000 && this.coolOk('lowYen', 300)) setTimeout(() => this.say('お金が少なくなってきた', '道具の置き場の「仕事の受付」で稼げます'), 1800); return true; }
  priceText(n) { return this.noPrice ? '' : (n ? yen(n) : '0円'); }

  // ---------------------------------------------------------------- 画面の部品(DOM はここで作る。見た目は fp.css)
  ui() {
    const mk = (tag, id, cls, html) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
    this.elWallet = mk('div', 'fpWallet', 'hide', '<b class="coin"></b><span class="v"></span><small>ゲームの中のお金</small><em class="tk"></em><i class="pop"></i>');
    this.elUse = mk('button', 'fpUse', 'round hide', '使う');
    this.elMenu = mk('button', 'fpMenu', 'round hide', 'できる<br>こと');
    this.elSheet = mk('div', 'fpSheet', 'hide');
    { const im = new Image(); im.onload = () => { this.iconsOk = true; }; im.src = 'img/fp_items.jpg'; }   // 品の絵(無ければ字だけ)
    this.elBar = mk('div', 'fpBar', 'hide');
    this.elGondola = mk('div', 'fpGondola', 'hide', '<i></i><b></b>');
    this.elGuide = mk('div', 'fpGuide', 'hide', '<i></i><span></span>');
    this.elSay = mk('div', 'fpSay', '', '');   // 一言の帯
    this.elTop = mk('div', 'fpTop', '', '');   // 試合の知らせの帯(観戦の時)   // 観戦のチケットの案内(売り場 → ゲート → 買った区画)   // 観覧車のゴンドラの窓枠(画面の部品。光源は使わない)
    const tap = (el, fn) => { el.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false }); };
    tap(this.elUse, () => this.use());
    tap(this.elMenu, () => this.openMain());
    this.elSheet.addEventListener('click', (e) => e.stopPropagation());
    this.elSheet.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => { if (this.sheetOn && (e.code === 'Escape' || e.code === 'Tab')) { e.preventDefault(); e.stopImmediatePropagation(); this.closeSheet(); } }, true);
  }
  walletPop(txt, why) {
    if (this.noPrice) { if (why) this.say(why); return; }
    this.say(`${txt}${why ? ' ' + why : ''}`, null, { money: true });
  }
  // 一言の帯: 画面の中身に重ねないよう、PC は下の操作の案内の上、スマホ縦は操作のボタンの上、スマホ横は上の真ん中に、小さく 1 行。
  // 1 度に 1 つ(2.2 秒)。続けて来た物は順に出す(同じ物は重ねない。たまっても 3 つまで)
  say(msg, sub, opt = {}) {
    const txt = sub ? `${msg} ・ ${sub}` : String(msg);
    const q = this.sayQ || (this.sayQ = []);
    if (q.length && q[q.length - 1].txt === txt) return;
    if (this.sayCur && this.sayCur.txt === txt) { this.sayCur.until = performance.now() + (opt.ms || 2200); return; }
    q.push({ txt, money: !!opt.money, ms: opt.ms || 2200 }); while (q.length > 3) q.shift();
    if (!this.sayCur) this.sayNext();
  }
  // 試合の知らせの帯(上の真ん中に小さく 1 行。スマホ縦は上が点数板で埋まるので、下の一言の帯へ)
  sayTop(text) {
    const H = this.h; if (H.IS_TOUCH && innerHeight > innerWidth) { this.say(text); return; }
    const el = this.elTop; el.textContent = text; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(this._topT); this._topT = setTimeout(() => el.classList.remove('on'), 1800);
  }
  // ui.js の大きな札(callBanner・homeRun)を、観戦の時だけ上の帯へ回す(ui.js・watch.js は書き換えない)
  patchBanners() {
    const ui = window.__app && window.__app.ui; if (!ui || ui._fpBanner) return; ui._fpBanner = true;
    const fp = this, cb = ui.callBanner.bind(ui), hr = ui.homeRun ? ui.homeRun.bind(ui) : null;
    const live = () => { const W = fp.h.watch(); return !!(W && W.on) && fp.freeMode(); };
    ui.callBanner = function (text, kind) { if (live()) return fp.sayTop(String(text)); return cb(text, kind); };
    if (hr) ui.homeRun = function (sayonara, sub) { if (live()) return fp.sayTop(sayonara ? 'サヨナラ ホームラン' : `${sub ? sub + ' ' : ''}ホームラン`); return hr(sayonara, sub); };
  }
  sayNext() {
    const el = this.elSay, q = this.sayQ || [];
    clearTimeout(this.sayTimer);
    const it = q.shift();
    if (!it) { this.sayCur = null; el.classList.remove('on'); return; }
    this.sayCur = it; el.textContent = it.txt; el.classList.toggle('money', it.money); el.classList.add('on');
    this.sayTimer = setTimeout(() => this.sayNext(), it.ms);
  }
  refreshWallet(show) {
    this.elWallet.classList.toggle('hide', !show || this.noPrice);
    const v = this.elWallet.querySelector('.v'); const s = yen(this.yenV);
    if (v.textContent !== s) v.textContent = s;
    const tk = this.elWallet.querySelector('.tk'), ts = this.tktOn ? (this.ticket ? `チケット: ${this.ticket.name}` : 'チケット: なし') : ''; if (tk.textContent !== ts) tk.textContent = ts;
  }
  // 品を並べる窓。rows: [{ label, sub, price, run, on, off }]
  sheet(title, rows, note) {
    const el = this.elSheet;
    el.innerHTML = '';
    const box = document.createElement('div'); box.className = 'box'; el.appendChild(box);
    const hd = document.createElement('div'); hd.className = 'hd'; hd.innerHTML = `<h3></h3><button class="x">閉じる</button>`; hd.querySelector('h3').textContent = title; box.appendChild(hd);
    hd.querySelector('.x').addEventListener('click', () => this.closeSheet());
    if (!this.noPrice) { const w = document.createElement('div'); w.className = 'have'; w.innerHTML = `持っているお金 <b>${yen(this.yenV)}</b><small>ゲームの中のお金です(遊ぶと増えます)</small>`; box.appendChild(w); }
    const list = document.createElement('div'); list.className = 'list'; box.appendChild(list);
    for (const r of rows) {
      if (r.head) { const s = document.createElement('div'); s.className = 'sec'; s.textContent = r.head; list.appendChild(s); continue; }
      const b = document.createElement('button'); b.className = 'row' + (r.on ? ' on' : '') + (r.off ? ' off' : '');
      b.innerHTML = '<span class="l"></span><span class="p"></span>';
      { const ii = r.icon ? ICONS.indexOf(r.icon) : -1; if (ii >= 0 && this.iconsOk) { const ic = document.createElement('i'); ic.className = 'ic'; ic.style.backgroundPosition = `${(ii % 5) * 25}% ${Math.floor(ii / 5) * 25}%`; b.prepend(ic); } }
      b.querySelector('.l').textContent = r.label + (r.sub ? `  ${r.sub}` : '');
      b.querySelector('.p').textContent = r.price != null ? this.priceText(r.price) : (r.tag || '');
      b.addEventListener('click', () => { if (!r.off) r.run(); });
      list.appendChild(b);
    }
    if (note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = note; box.appendChild(n); }
    if (!this.sheetOn) { this.sheetOn = true; this.h.setOverlay(true); this.h.releasePointer(); if (!this.sheetCam) this.pullCam(); }
    el.classList.remove('hide');
  }
  // 窓の間のカメラ: 今の目から、見ている向きの後ろへ 2.5 m・少し上(間に壁があれば手前で止める)
  pullCam() {
    const H = this.h; if (!(H.mode === 'walk' || H.mode === 'sit')) return;
    const c = H.camera, d = new THREE.Vector3(); c.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-6) return; d.normalize();
    const from = c.position.clone(), look = from.clone().addScaledVector(d, 4).setY(from.y - 0.4);
    const back = d.clone().negate().setY(0.25).normalize();
    const hit = H.world.bvh.raycastFirst(new THREE.Ray(from, back), THREE.DoubleSide, 0, 2.7);
    const L = hit ? Math.max(0, hit.distance - 0.3) : 2.5;
    if (L < 0.6) return;
    this.sheetCam = { pos: from.clone().addScaledVector(back, L), look };
  }
  // 試着の時: 自分の正面 2.6 m・胸の高さから自分を見る
  frontCam() {
    const H = this.h, p = H.player.pos, me = H.me(), yy = me ? me.root.rotation.y : H.player.yaw;
    const f = V(-Math.sin(yy), 0, -Math.cos(yy));
    const r = V(-f.z, 0, f.x);   // 窓が真ん中に出るので、自分は画面の左寄りに見えるよう、見る先を右へずらす
    this.sheetCam = { pos: V(p.x + f.x * 2.8 + r.x * 0.2, p.y + 1.3, p.z + f.z * 2.8 + r.z * 0.2), look: V(p.x - r.x * 1.1, p.y + 1.0, p.z - r.z * 1.1) };
    this.forceThird = true;
  }
  closeSheet() {
    if (!this.sheetOn) return;
    this.sheetOn = false; this.sheetCam = null; this.forceThird = false; if (this.preview) { this.preview = null; this.applyWear(); } this.elSheet.classList.add('hide'); this.h.setOverlay(false);
    if (!this.h.IS_TOUCH && (this.h.mode === 'walk' || this.h.mode === 'drive')) this.h.lockPointer();
  }
  // 買う時の確かめ(1 回)
  confirmBuy(name, price, then) {
    if (price <= 0) { then(); return; }
    if (this.yenV < price) { this.sheet('お金が足りません', [{ label: '仕事の受付へ行く(球場の仕事で稼ぐ)', tag: '›', run: () => { this.closeSheet(); this.goSpot(); this.say('仕事の受付', 'E で仕事を選べます'); } }, { label: 'もどる', run: () => this.closeSheet() }], `${name} は ${this.priceText(price)}。球場の仕事(売り子・店員・清掃・案内など)で稼げます。観戦・ファウルボールでも少し増えます。`); return; }
    this.sheet(`${name} を買いますか?`, [
      { label: `買う(${name})`, price, run: () => { if (this.spend(price)) { this.h.sound.play && this.h.sound.sfx('base_step', { gain: 0.25 }); then(); } } },
      { label: 'やめる', run: () => this.closeSheet() },
    ], this.noPrice ? '' : `買うと ${yen(this.yenV - price)} になります。ゲームの中のお金です。`);
  }

  // ---------------------------------------------------------------- 物の形(簡単な形を組む。光源は使わない)
  makeHeld(id) {
    const g = new THREE.Group(); const it = ITEMS[id] || {};
    const M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
    switch (it.hold) {
      case 'ball': add(new THREE.SphereGeometry(0.037, 14, 10), M(0xf3f0e8, 0.7)); break;
      case 'bat': add(new THREE.CylinderGeometry(0.033, 0.015, 0.84, 10), M(0xc89a5a, 0.5), 0, 0.42, 0); add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), M(0x2a2a2a), 0, 0.0, 0); break;
      case 'cup': add(new THREE.CylinderGeometry(0.045, 0.035, 0.12, 14), M(0xf4f4f0, 0.8), 0, 0.06, 0); add(new THREE.CylinderGeometry(0.043, 0.043, 0.01, 14), M(it.col, 0.4), 0, 0.115, 0); break;
      case 'bottle': add(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 12), M(it.col, 0.3), 0, 0.09, 0); add(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 8), M(0xffffff), 0, 0.195, 0); break;
      case 'box': add(new THREE.BoxGeometry(0.17, 0.05, 0.12), M(0xf2efe6, 0.8), 0, 0.025, 0); add(new THREE.BoxGeometry(0.15, 0.02, 0.1), M(it.col, 0.7), 0, 0.055, 0); break;
      case 'dog': add(new THREE.CapsuleGeometry(0.03, 0.14, 4, 8), M(0xd9a35a, 0.8), 0, 0.03, 0, 0, Math.PI / 2); add(new THREE.CapsuleGeometry(0.016, 0.16, 4, 8), M(0xa0442a, 0.5), 0, 0.055, 0, 0, Math.PI / 2); break;
      case 'mega': add(new THREE.CylinderGeometry(0.11, 0.03, 0.36, 16, 1, true), Object.assign(M(it.col, 0.5), { side: THREE.DoubleSide }), 0, 0.18, 0); break;
      case 'towel': add(new THREE.BoxGeometry(0.08, 0.5, 0.01), M(it.col, 0.9), 0, -0.2, 0); break;
      case 'cone': add(new THREE.ConeGeometry(0.035, 0.12, 12), M(0xd9a35a, 0.8), 0, 0.04, 0, Math.PI, 0); add(new THREE.SphereGeometry(0.045, 12, 10), M(it.col, 0.6), 0, 0.12, 0); break;
      case 'stick': add(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8), M(it.col, 0.7), 0, 0.13, 0); break;
      case 'plush': add(new THREE.SphereGeometry(0.13, 14, 12), M(0xf2f2ee, 0.9), 0, 0.13, 0); add(new THREE.SphereGeometry(0.1, 14, 12), M(0xf2f2ee, 0.9), 0, 0.31, 0); for (const x of [-0.07, 0.07]) add(new THREE.SphereGeometry(0.035, 8, 8), M(it.col, 0.9), x, 0.4, 0); add(new THREE.BoxGeometry(0.2, 0.03, 0.01), M(0xff7a1a, 0.7), 0, 0.35, 0.09); break;
      case 'key': add(new THREE.TorusGeometry(0.02, 0.004, 6, 12), M(0xb8bec6, 0.3, 0.8), 0, 0.09, 0); add(new THREE.BoxGeometry(0.04, 0.05, 0.008), M(it.col, 0.5), 0, 0.045, 0); break;
      case 'minibat': add(new THREE.CylinderGeometry(0.018, 0.009, 0.42, 10), M(it.col, 0.5), 0, 0.21, 0); break;
      case 'balloon': add(new THREE.CapsuleGeometry(0.03, 0.42, 4, 10), M(it.col, 0.4), 0, 0.26, 0); break;
      default: add(new THREE.BoxGeometry(0.1, 0.1, 0.1), M(0xffffff));
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    return g;
  }

  // ---------------------------------------------------------------- 持つ・置く
  hold(id) {
    this.drop(true);
    const mesh = this.makeHeld(id);
    this.heldRoot.add(mesh);
    this.held = { id, mesh, bites: ITEMS[id] && (ITEMS[id].use === 'eat' || ITEMS[id].use === 'drink') ? 3 : 0 };
  }
  drop(silent) {
    if (!this.held) return;
    const h = this.held; this.held = null;
    this.heldRoot.remove(h.mesh);
    const it = ITEMS[h.id];
    if (it && it.keep) { this.owned[h.id] = 1; lsSet('r4walk.fp.owned', this.owned); if (!silent) this.say(`${it.name} をしまいました`, 'できること → 持ち物 で出せます'); return; }
    if (silent) return;
    // ボール・バットはその場に置く(拾える)
    if (h.id === 'ball' || h.id === 'bat') {
      const p = this.h.player.pos, yaw = this.h.player.yaw;
      const x = p.x - Math.sin(yaw) * 0.6, z = p.z - Math.cos(yaw) * 0.6, g = this.h.groundAt(x, z, p.y + 1, 3);
      this.addLoose(h.id, V(x, (g ?? p.y) + (h.id === 'ball' ? 0.037 : 0.03), z));
    } else if (it) this.say(`${it.name} を置いてきました`);
  }
  addLoose(id, pos) {
    const mesh = this.makeHeld(id); mesh.position.copy(pos);
    if (id === 'bat') { mesh.rotation.z = Math.PI / 2; }
    this.group.add(mesh);
    const o = { id, mesh, pos: pos.clone() };
    this.loose.push(o);
    while (this.loose.length > 24) { const x = this.loose.shift(); this.group.remove(x.mesh); }
    return o;
  }

  // ---------------------------------------------------------------- 使う(持っている物で)
  use() {
    const h = this.held; if (!h) return this.startSlide();   // 手が空いている時(スマホのだいだいのボタン「すべる」)は走りながらすべり込む
    const it = ITEMS[h.id], S = this.h.sound;
    switch (it.use) {
      case 'throw': this.throwBall(); break;
      case 'swing': this.swing(); break;
      case 'eat': case 'drink': {
        h.bites--; this.anim = { kind: 'eat', t: 0, dur: 0.6 }; this.genki = Math.min(100, this.genki + (it.use === 'eat' ? 6 : 4));
        if (h.bites <= 0) { this.heldRoot.remove(h.mesh); this.held = null; this.say(it.use === 'eat' ? 'ごちそうさま' : 'ぜんぶ飲んだ', it.name); }
        else { h.mesh.scale.multiplyScalar(0.86); this.say(it.use === 'eat' ? 'もぐもぐ' : 'ごくごく', `${it.name}(あと ${h.bites} 口)`); }
        break;
      }
      case 'hug': this.anim = { kind: 'cheer', t: 0, dur: 0.6 }; this.genki = Math.min(100, this.genki + 2); this.say('ぎゅっ', `${it.name}`); break;
      case 'show': this.anim = { kind: 'cheer', t: 0, dur: 0.6 }; this.say(`${it.name}を見せた`, 'まわりの人がにっこり'); break;
      case 'cheer': this.anim = { kind: 'cheer', t: 0, dur: 0.8 }; if (S.crowd) { S.crowd('band', 0.6); S.crowd('cheer', 0.25); } this.say('応援した'); break;
      case 'wave': this.anim = { kind: 'cheer', t: 0, dur: 1.0 }; if (S.crowd) S.crowd('applause', 0.35); this.say('タオルを回した'); break;
      case 'release': {
        this.heldRoot.remove(h.mesh); this.held = null;
        this.launchBalloon(this.h.player.pos.clone().add(V(0, 1.8, 0)), true);
        const c = window.__crowd; if (c && c.balloonsUp && this.h.player.pos.y > 1) c.balloonsUp(this.h.player.pos.x >= 0 ? 1 : -1); else if (S.balloons) S.balloons();
        this.say('ジェット風船を飛ばした'); break;
      }
    }
    return true;
  }
  aimDir() {
    const c = this.h.camera, d = new THREE.Vector3(); c.getWorldDirection(d);
    return d;
  }
  throwBall() {
    const p = this.handPos(), d = this.aimDir();
    const sp = 24 + Math.random() * 3;   // 約 90 km/h の山なりでない送球
    d.y += 0.08; d.normalize();
    this.heldRoot.remove(this.held.mesh); this.held = null;
    this.spawnBall(p, d.multiplyScalar(sp), 'me');
    this.anim = { kind: 'throw', t: 0, dur: 0.55 };
    this.h.sound.sfx && this.h.sound.sfx('throw_catch', { gain: 0.25, rate: 1.3 });
  }
  swing() {
    // 自分でトスして打つ(打つ向きはカメラの向き、上下は視線 + 少し上)
    this.anim = { kind: 'swing', t: 0, dur: 0.9 };
    this.later = { t: 0.32, run: () => {
      const pp = this.h.player.pos, yaw = this.h.player.yaw;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const at = V(pp.x + fx * 0.6, pp.y + 1.0, pp.z + fz * 0.6);
      const el = THREE.MathUtils.clamp(this.h.player.pitch + 0.32 + (Math.random() - 0.5) * 0.2, 0.05, 1.0);
      const az = yaw + (Math.random() - 0.5) * 0.12, sp = 30 + Math.random() * 12;
      const v = V(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(sp);
      this.spawnBall(at, v, 'bat', V(-Math.cos(az), 0, Math.sin(az)).multiplyScalar(-150));
      if (this.h.sound.hit) this.h.sound.hit(sp > 38 ? 'barrel' : 'solid', sp / 42);
    } };
  }
  handPos() {
    const me = this.h.me();
    if (this.h.view() !== '1p' && me && me.root.visible) { me.root.updateMatrixWorld(true); return me.arms[1].hand.getWorldPosition(new THREE.Vector3()); }
    return new THREE.Vector3(0.22, -0.22, -0.45).applyQuaternion(this.h.camera.quaternion).add(this.h.camera.position);
  }

  // ---------------------------------------------------------------- 球(打球の物理 BallSim をそのまま使う)
  spawnBall(p, v, who, w, id) {
    const sim = new BallSim(this.h.world, { Cd: id ? 0.8 : 0.35 });
    sim.launch(p, v, w || V());
    const mesh = this.makeHeld(id || 'ball'); if (!id) mesh.scale.setScalar(1.6); mesh.position.copy(p); this.group.add(mesh);
    const b = { sim, mesh, who, t: 0, landT: null, id };
    this.balls.push(b);
    while (this.balls.length > 14) { const o = this.balls.shift(); this.group.remove(o.mesh); }
    return b;
  }
  updateBalls(dt) {
    const pp = this.h.player.pos;
    const chest = V(pp.x, pp.y + 1.2, pp.z);
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i]; b.t += dt;
      const n = 4; for (let k = 0; k < n; k++) b.sim.step(dt / n);
      b.mesh.position.copy(b.sim.p);
      for (const ev of b.sim.events.splice(0)) {
        if ((ev.type === 'bounce' || ev.type === 'wall') && ev.speed > 4 && this.h.sound.sfx) this.h.sound.sfx('base_step', { gain: Math.min(0.5, ev.speed / 40), rate: 1.6, pos: ev.p });
        if (b.landT == null && ev.type !== 'roof') b.landT = b.t;
      }
      // 捕る: 手が空いていて、飛んでいる球が胸の 1.3 m 以内(投げた直後は除く)
      const fly = b.sim.state === 'fly';
      if (b.id) { b.mesh.rotation.x += dt * 6; }
      if (!b.id && !this.held && this.h.mode === 'walk' && (fly || b.sim.v.length() > 1.5) && b.t > 0.45 && b.sim.p.distanceTo(chest) < 1.3) {
        this.group.remove(b.mesh); this.balls.splice(i, 1);
        this.hold('ball'); if (this.h.sound.mitt) this.h.sound.mitt(chest);
        if (b.who === 'foul') this.earn(EARN.foulCatch, 'ファウルボールを捕った');
        else if (b.who === 'me' && b.landT != null) { if (this.coolOk('catchBack', 6)) this.earn(EARN.catchBack, '壁当てを捕った'); else this.say('捕った'); }
        else this.say('捕った');
        continue;
      }
      const stopped = b.sim.state === 'stop' || b.t > 30;
      if (stopped) {
        this.group.remove(b.mesh); this.balls.splice(i, 1);
        // 観客席に止まった球は、近くの人が拾ってくれる
        if (b.who === 'foul') {
          // ファウルボール: 自分の近く(4 m)に止まったら拾える。遠いか、8 秒拾わないと近くの観客が持って行く
          if (b.sim.p.distanceTo(pp) <= 4.5) { const o = this.addLoose('ball', b.sim.p.clone()); o.foul = true; o.until = this.t + 8; }
          else this.say('近くの観客が拾った');
        } else if (b.sim.p.y > 1.2 && this.nearCrowdSeat(b.sim.p)) {
          // 観客席に止まった球は、近くの人が拾って手を振ってくれる
          if (b.who === 'me' && this.coolOk('toStands', 20)) this.earn(EARN.toStands, '観客がボールを受け取って手を振った');
          else this.say('観客がボールを受け取った');
          if (this.h.sound.crowd) this.h.sound.crowd('applause', 0.15);
        } else { const o = this.addLoose(b.id || 'ball', b.sim.p.clone()); if (b.id && ITEMS[b.id] && ITEMS[b.id].keep) o.keep = true; }
      }
    }
    // 拾われなかったファウルボールは観客が持って行く
    for (let i = this.loose.length - 1; i >= 0; i--) { const o = this.loose[i]; if (o.until != null && this.t > o.until) { this.group.remove(o.mesh); this.loose.splice(i, 1); this.say('近くの観客がファウルボールを拾った'); } }
  }
  nearCrowdSeat(p) {
    const c = window.__crowd, s = c && c.seats; if (!s) return false;
    for (let i = 0; i < s.n; i += 1) { if (Math.abs(s.y[i] - p.y) < 1.2 && Math.abs(s.x[i] - p.x) < 1.5 && Math.abs(s.z[i] - p.z) < 1.5) return true; }
    return false;
  }
  coolOk(k, sec) { if (this.cool[k] != null && this.t - this.cool[k] < sec) return false; this.cool[k] = this.t; return true; }

  // ---------------------------------------------------------------- 道具の置き場(1 塁側のファウルの所): ボールかご・バット立て・操作盤・整備の車・カート
  findSpot() {
    const H = this.h, bvh = H.world.bvh; if (!bvh) return null;
    const ray = new THREE.Ray(), best = { s: -1 };
    const clear = (x, y, z, r) => {
      for (let a = 0; a < 12; a++) {
        const ang = a / 12 * Math.PI * 2;
        for (const hy of [0.5, 1.4]) { ray.origin.set(x, y + hy, z); ray.direction.set(Math.cos(ang), 0, Math.sin(ang)); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, r); if (h) return h.distance; }
      }
      ray.origin.set(x, y + 0.3, z); ray.direction.set(0, 1, 0); if (bvh.raycastFirst(ray, THREE.DoubleSide, 0, 6)) return 0;
      return r;
    };
    for (const side of [1, -1]) for (let t = 22; t <= 70; t += 4) for (let off = 4; off <= 16; off += 2) {
      // 一塁線(side 1)・三塁線(side -1)の外(ファウルの所)
      const dx = side * 0.7, dz = -0.714, nx = side * 0.714, nz = 0.7;
      const x = dx * t + nx * off, z = dz * t + nz * off;
      const g = H.groundAt(x, z, 3, 6); if (g == null || g < -0.4 || g > 0.5) continue;
      const c = clear(x, g, z, 5);
      const s = c + (side > 0 ? 0.5 : 0) - Math.abs(t - 35) * 0.02;
      if (c >= 3.2 && s > best.s) Object.assign(best, { s, x, z, y: g, side, t, off });
    }
    return best.s > 0 ? best : null;
  }
  buildSpot() {
    if (this.spot !== null || !this.assets) return;   // 模型を読み終えてから
    const sp = this.findSpot();
    this.spot = sp || false;
    if (!sp) return;
    // 線に沿う向き(本塁へ向かう向き)と、線から離れる向き
    const along = V(-sp.side * 0.7, 0, 0.714), out = V(sp.side * 0.714, 0, 0.7);
    const at = (a, o) => V(sp.x + along.x * a + out.x * o, sp.y, sp.z + along.z * a + out.z * o);
    const M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const A = this.assets || {};
    const yawTo = (o, a, b) => { const p = at(a, b); o.lookAt(p.x, o.position.y, p.z); };
    // ボールかご: 黄色いプラスチックのかご(Poly Haven plastic_crate_02、CC0)に球を山盛り
    const basket = new THREE.Group();
    if (A.crate) { const c = this.prep(A.crate.clone()); c.scale.setScalar(1.3); basket.add(c); }
    const bm = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.75 });
    const bg = new THREE.SphereGeometry(0.037, 10, 8), balls = new THREE.InstancedMesh(bg, bm, 40), mt = new THREE.Matrix4();   // 球 40 個を 1 回で描く
    for (let k = 0; k < 40; k++) { mt.makeTranslation((Math.random() - 0.5) * 0.52, 0.28 + (k > 26 ? 0.06 : 0) + Math.random() * 0.03, (Math.random() - 0.5) * 0.4); balls.setMatrixAt(k, mt); }
    basket.add(balls);
    basket.position.copy(at(0, 0)); yawTo(basket, 0, -5); this.group.add(basket);
    // バット立て: 木の台に 5 本
    const rack = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.75 }), metal = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.35, metalness: 0.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.32), wood); base.position.y = 0.03; rack.add(base);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.08), wood); bar.position.set(0, 0.62, -0.1); rack.add(bar);
    for (const x of [-0.42, 0.42]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), wood); l.position.set(x, 0.33, -0.1); rack.add(l); }
    const batM = new THREE.MeshStandardMaterial({ color: 0xc9a066, roughness: 0.45 }), gripM = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.8 });
    // バット 5 本(本体・握り・端)は形ごとに 1 回で描く(重さを抑える)
    const bodyI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.013, 0.033, 0.84, 12), batM, 5), gripI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 8), gripM, 5), knobI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 10), gripM, 5);
    const bm4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = V(1, 1, 1);
    for (let k = 0; k < 5; k++) { q4.setFromEuler(new THREE.Euler(0, 0, (k - 2) * 0.03)); const x = -0.32 + k * 0.16; bodyI.setMatrixAt(k, bm4.compose(V(x, 0.48, -0.05), q4, s4)); gripI.setMatrixAt(k, bm4.compose(V(x, 0.8, -0.05), q4, s4)); knobI.setMatrixAt(k, bm4.compose(V(x, 0.89, -0.05), q4, s4)); }
    rack.add(bodyI, gripI, knobI);
    rack.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    rack.position.copy(at(-2.2, 0)); yawTo(rack, -2.2, -5); this.group.add(rack);
    // 操作盤: 細い柱の上の配電盤(Poly Haven power_box_01、CC0)と「操作盤」の札
    const panel = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 10), metal); post.position.set(0, 0.75, -0.1); post.castShadow = true; panel.add(post);
    if (A.box) { const b = this.prep(A.box.clone()); b.scale.setScalar(1.4); b.position.set(0.08, 1.15, -0.04); panel.add(b); }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshStandardMaterial({ map: this.panelTex(), roughness: 0.6 })); label.position.set(0, 1.68, 0.02); panel.add(label);
    panel.position.copy(at(2.4, 0)); yawTo(panel, 2.4, -5); this.group.add(panel);
    this.targets = [
      { kind: 'basket', pos: at(0, 0), r: 1.6, label: 'ボールを取る', run: () => { this.hold('ball'); this.say('ボールを持った', this.h.IS_TOUCH ? '「投げる」で投げる' : 'クリックか E で投げる ・ Q でしまう'); } },
      { kind: 'rack', pos: at(-2.2, 0), r: 1.6, label: 'バットを取る', run: () => { this.hold('bat'); this.say('バットを持った', this.h.IS_TOUCH ? '「打つ」で自分でトスして打つ' : 'クリックか E で自分でトスして打つ'); } },
      { kind: 'panel', pos: at(2.4, 0), r: 1.7, label: '操作盤', run: () => this.openPanel() },
    ];
    // 車: 整備の車(トンボを引く)とカート
    const ray = new THREE.Ray(), bvh = this.h.world.bvh;
    const free = (q, r) => { const g = this.h.groundAt(q.x, q.z, q.y + 2, 4); if (g == null || Math.abs(g - q.y) > 0.3) return false; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; for (const hy of [0.5, 1.4]) { ray.origin.set(q.x, g + hy, q.z); ray.direction.set(Math.cos(a), 0, Math.sin(a)); if (bvh.raycastFirst(ray, THREE.DoubleSide, 0, r)) return false; } } return true; };
    const place = (cands) => cands.map(([a, o]) => at(a, o)).find((q) => free(q, 2.6)) || at(cands[0][0], cands[0][1]);
    const vy = Math.atan2(-along.x, -along.z);
    this.vehicles.push(this.makeVehicle('tractor', place([[-7.5, 1], [-9, 2], [-6.5, 4], [0, 6.5]]), vy));
    this.vehicles.push(this.makeVehicle('cart', place([[7.5, 1], [9, 2], [6.5, 4], [-12, 2]]), vy));
    // 仕事の受付(テントと机と札。道具の置き場の横 = ベンチ裏の入口のあたり)
    const desk = new THREE.Group();
    const tent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.8), new THREE.MeshStandardMaterial({ color: 0x1f3557, roughness: 0.6 })); tent.position.y = 2.3; desk.add(tent);
    for (const [x, z] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), metal); l.position.set(x, 1.15, z); desk.add(l); }
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.7), wood); tbl.position.set(0, 0.75, 0); desk.add(tbl);
    for (const x of [-0.7, 0.7]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.6), wood); l.position.set(x, 0.37, 0); desk.add(l); }
    { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#1f3557'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#fdc803'; x.font = '900 64px sans-serif'; x.textAlign = 'center'; x.fillText('仕事の受付', 256, 86);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: t })); sg.position.set(0, 2.05, 0.9); desk.add(sg); }
    desk.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    desk.position.copy(at(4.8, -2.6)); yawTo(desk, 4.8, -10); this.group.add(desk);   // グラウンド側(開けている)。かご・バット立て・車から 3 m 以上はなす(E の札が重ならない)
    this.jobDesk = at(4.8, -3.8);
    this.props = [basket, rack, panel, desk];
    this.makeMascot(at);
    this.spotPos = at(0, 0); this.spotAt = at;
  }
  panelTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 80; const g = c.getContext('2d');
    g.fillStyle = '#20303c'; g.fillRect(0, 0, 256, 80); g.strokeStyle = '#c9d3dc'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 74);
    g.fillStyle = '#f2f5f8'; g.font = '900 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('操作盤', 128, 42);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // 模型(models/freeplay/。許諾は site/CREDITS.md)
  loadAssets() {
    if (this.assetsP) return this.assetsP;
    const L = new GLTFLoader(), base = 'models/freeplay/';
    const ld = (u) => L.loadAsync(base + u).then((g) => g.scene).catch((e) => { console.warn('freeplay の模型を読めない', u, e); return null; });
    this.assetsP = Promise.all([ld('tractor.glb'), ld('golfcart.glb'), ld('plastic_crate_02/plastic_crate_02_1k.gltf'), ld('power_box_01/power_box_01_1k.gltf'), ld('marketcart.glb'), L.loadAsync(base + 'mascot_panda.glb').catch(() => null)])
      .then(([tractor, cart, crate, box, wagon, mascot]) => { this.assets = { tractor, cart, crate, box, wagon, mascot }; });
    return this.assetsP;
  }
  prep(o) { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }

  // ---------------------------------------------------------------- マスコット(架空の球場のパンダ「パン太」。Quaternius「Panda」CC0、動き付き)
  makeMascot(at) {
    const A = this.assets; if (!A || !A.mascot || this.mascot) return;
    const sc = A.mascot.scene, m = sc;   // 1 体だけなので clone しない(骨の付いた形の clone は SkeletonUtils が要る)
    const bb = new THREE.Box3().setFromObject(m), h = bb.max.y - bb.min.y, k = 1.75 / Math.max(0.1, h);
    const g = new THREE.Group(); m.scale.setScalar(k); m.position.y = -bb.min.y * k; g.add(m); this.prep(m);
    const mixer = new THREE.AnimationMixer(m), clips = {};
    for (const c of A.mascot.animations) clips[c.name.split('|').pop()] = c;
    const route = [[-3, -2.5], [3, -2.5], [4, -6], [-4, -6]].map(([a, o]) => at(a, o)).filter((q) => { const y = this.h.groundAt(q.x, q.z, q.y + 2, 4); return y != null && Math.abs(y - q.y) < 0.3; });
    if (route.length < 2) return;
    g.position.copy(route[0]); this.group.add(g);
    this.mascot = { g, mixer, clips, route, i: 1, act: null, actT: 0, cur: null, name: 'パン太' };
    this.mascotPlay('Walk');
  }
  mascotPlay(name, once) {
    const M = this.mascot, c = M && M.clips[name]; if (!c) return;
    const a = M.mixer.clipAction(c);
    if (M.cur && M.cur !== a) M.cur.fadeOut(0.2);
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.fadeIn(0.2).play(); M.cur = a;
  }
  updateMascot(dt) {
    const M = this.mascot; if (!M) return;
    M.mixer.update(dt);
    const p = this.h.player.pos, g = M.g;
    if (M.act) { M.actT -= dt; const d = V(p.x - g.position.x, 0, p.z - g.position.z); if (d.lengthSq() > 0.01) g.rotation.y = Math.atan2(d.x, d.z); const dl = d.length(); if (dl < 1.2 && dl > 1e-3) g.position.addScaledVector(d.normalize(), -(1.2 - dl) * Math.min(1, dt * 8)); if (M.actT <= 0) { M.act = null; M.wait = false; this.mascotPlay('Walk'); } return; }
    const t = M.route[M.i], d = V(t.x - g.position.x, 0, t.z - g.position.z), L = d.length();
    if (L < 0.3) { M.i = (M.i + 1) % M.route.length; return; }
    // 自分が 2 m より近くに来たら立ち止まってこちらを向く
    const dp = Math.hypot(p.x - g.position.x, p.z - g.position.z);
    if (dp < 2.4) {
      if (!M.wait) { M.wait = true; this.mascotPlay('Idle'); }
      const e = V(p.x - g.position.x, 0, p.z - g.position.z); g.rotation.y = Math.atan2(e.x, e.z);
      if (dp < 1.2 && dp > 1e-3) { e.normalize(); g.position.addScaledVector(e, -(1.2 - dp) * Math.min(1, dt * 8)); }   // 体が重ならないよう 1.2 m まで下がる
      return;
    }
    if (M.wait) { M.wait = false; this.mascotPlay('Walk'); }
    d.normalize(); g.position.addScaledVector(d, Math.min(L, 1.1 * dt)); g.rotation.y = Math.atan2(d.x, d.z);
    const gy = this.h.groundAt(g.position.x, g.position.z, g.position.y + 1, 2); if (gy != null) g.position.y = gy;
  }
  mascotHigh5() {
    const M = this.mascot; if (!M) return;
    // 向かい合う: 自分をパン太の正面 1.2 m に置き、パン太の方を向く。パン太は手を上げ(Wave)、自分は両手を上げる
    const H = this.h, g = M.g, p = H.player.pos; const e = V(p.x - g.position.x, 0, p.z - g.position.z); if (e.lengthSq() < 1e-4) e.set(0, 0, 1); e.normalize();
    const nx = g.position.x + e.x * 1.2, nz = g.position.z + e.z * 1.2; const gy = H.groundAt(nx, nz, p.y + 1, 2);
    if (gy != null && !this.blocked(V(g.position.x, g.position.y, g.position.z), e, 1.3)) { p.x = nx; p.z = nz; p.y = gy; }
    H.player.yaw = Math.atan2(e.x, e.z); g.rotation.y = Math.atan2(e.x, e.z);
    this.anim = { kind: 'high5', t: 0, dur: 1.1 };
    const name = 'Wave';
    M.act = name; M.actT = (M.clips[name] ? M.clips[name].duration : 1.2) + 0.2; this.mascotPlay(name, true);
    if (this.h.sound.sfx) this.h.sound.sfx('glove', { gain: 0.35, rate: 1.3 });
    if (this.coolOk('mascot', 30)) this.earn(EARN.mascot, `${M.name}とハイタッチ`); else this.say(`${M.name}とハイタッチ`);
  }

  // ---------------------------------------------------------------- 観覧車に乗る(観覧車の丘。観覧車の形の点から輪の真ん中・向き・大きさを出す)
  wheelInfo() {
    if (this._wheel !== undefined) return this._wheel;
    const pts = [];
    this.scene.traverse((o) => { if (o.isMesh && o.material && /wheel_steel|gondola_/i.test(o.material.name || '')) { const P = o.geometry.attributes.position; o.updateMatrixWorld(true); for (let i = 0; i < P.count; i += Math.max(1, Math.floor(P.count / 400))) pts.push(V().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); } });
    if (pts.length < 30) return (this._wheel = null);
    const c = pts.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / pts.length);
    // 水平の向きは、点の広がりの大きい向き(輪の面の横)。輪の面の法線はそれと直角の水平
    let sxx = 0, szz = 0, sxz = 0; for (const q of pts) { const x = q.x - c.x, z = q.z - c.z; sxx += x * x; szz += z * z; sxz += x * z; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), u = V(Math.cos(ang), 0, Math.sin(ang));
    let R = 0; for (const q of pts) R = Math.max(R, Math.hypot((q.x - c.x) * u.x + (q.z - c.z) * u.z, q.y - c.y));
    const info = { c, u, R: R * 0.92 };
    // 輪の上の 72 か所から、球場の真ん中(本塁とセンターの間、高さ 5 m)と左右の内野へ光線を当て、どれも当たらない角度だけを使う(外壁・大きな画面の裏を避ける)
    const bvh = this.h.world.bvh, ok = [];
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, p = this.wheelPos(info, a);
      let clear = p.y > 8;
      for (const t of [V(0, 5, -45), V(-25, 3, -25), V(25, 3, -25)]) { if (!clear) break; const d = t.clone().sub(p), L = d.length(); d.normalize(); if (bvh.raycastFirst(new THREE.Ray(p.clone(), d), THREE.DoubleSide, 0, L)) clear = false; }
      ok.push(clear);
    }
    // いちばん長く続く見通しのよい区間(輪を一回りしてつながる所も)
    let best = null;
    for (let i = 0; i < 72; i++) { if (!ok[i] || ok[(i + 71) % 72]) continue; let n = 0; while (n < 72 && ok[(i + n) % 72]) n++; if (!best || n > best.n) best = { i, n }; }
    if (!best && ok.every(Boolean)) best = { i: 0, n: 72 };
    info.arc = best ? { a0: best.i / 72 * Math.PI * 2, span: Math.max(0, best.n - 1) / 72 * Math.PI * 2 } : null;
    return (this._wheel = info);
  }
  wheelPos(W, a) { return W.c.clone().addScaledVector(W.u, Math.cos(a) * W.R).add(V(0, Math.sin(a) * W.R - 1.0, 0)); }
  rideWheel() {
    const W = this.wheelInfo(); if (!W || !W.arc || W.arc.span < 0.4) { this.say('今は観覧車から球場が見えません'); return; }
    const H = this.h; H.leaveMode();
    this.view = { back: H.player.pos.clone() }; this.ride = { t: 0, dur: 70 };
    const d = V(0 - W.c.x, 0, -45 - W.c.z); H.player.yaw = Math.atan2(-d.x, -d.z); H.player.pitch = -0.25;
    this.elGondola.classList.remove('hide');
    this.rest = { kind: 'ride' }; H.setMode('fprest'); H.setCamOverride(true);
    this.say('観覧車に乗った', H.IS_TOUCH ? 'なぞって見回す ・ 動くと降りる' : 'マウスで見回す ・ 動くか E で降りる');
  }
  camRide(dt) {
    const W = this.wheelInfo(), R = this.ride, c = this.h.camera; R.t += dt;
    // 見通しのよい区間だけを、行って戻る(球場が見えない所は通らない)
    const k = R.t / R.dur, f = k < 0.5 ? k * 2 : 2 - k * 2, a = W.arc.a0 + W.arc.span * (0.5 - 0.5 * Math.cos(f * Math.PI));
    c.position.copy(this.wheelPos(W, a));
    // 見回していなければ、球場の真ん中の方へゆっくり向き直す
    if (this.h.lookIdle() > 1.5) { const d = V(0 - c.position.x, 0, -45 - c.position.z); let dy = Math.atan2(-d.x, -d.z) - this.h.player.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.h.player.yaw += dy * Math.min(1, dt * 1.5); const pt = Math.atan2(5 - c.position.y, Math.hypot(d.x, d.z)); this.h.player.pitch += (pt - this.h.player.pitch) * Math.min(1, dt * 1.5); }
    c.rotation.set(THREE.MathUtils.clamp(this.h.player.pitch, -1.2, 1.2), this.h.player.yaw, 0, 'YXZ');
    if (Math.abs(c.fov - 70) > 0.01) { c.fov = 70; c.updateProjectionMatrix(); }
    if (R.t >= R.dur) this.endRest();
  }

  // ---------------------------------------------------------------- 観戦のチケット(11/19 持ち主「球場の外からスタートしてチケット買って入る」)
  // 売り場の向き(本塁の後ろ = 0 度、一塁側 +、三塁側 -)。公開の案内で確かめた物と、確かめられず推定した物(docs に書いた)
  ticketDir() {
    return { koshien: 15, dome: 30, park: 20, ring: 0, railside: -50, bowl: 0, north: 0, roof: 60, bay: 30, shore: 0, grove: 0, canal: 0 }[this.h.stadium] ?? 0;
  }
  // 席の種類(架空の名前・本物の相場に近い値段)。区画は席の位置から決める(sectionOf)
  ticketKinds() {
    const hs = this.h.stadium === 'koshien';
    const L = hs ? [['back', '本塁の後ろの特別席', 7000], ['infield', '内野席', 4500], ['alps', 'アルプス席(応援席)', 3000], ['outfield', '外野席', 2200]]
      : [['back', 'バックネット裏の特別席', 8000], ['infield', '内野指定席', 4800], ['outfield', '外野の応援席', 2500]];
    L.unshift(['box', 'ボックス席(内野のどの席でも・ゆったり)', 12000]);
    return L.map(([k, name, price]) => ({ k, name, price }));
  }
  sectionOf(x, z) {
    if (z > 4 && Math.abs(x) < 22) return 'back';
    const r = Math.hypot(x, z), ang = Math.abs(Math.atan2(x, -z)) * 180 / Math.PI;
    if (r > 105 && ang < 60) return 'outfield';
    if (ang < 35 && r > 80) return 'outfield';
    if (this.h.stadium === 'koshien' && Math.abs(x) > 58 && z < -10) return 'alps';
    return 'infield';
  }
  // 売り場・入場の所・始める所を決める(一度だけ)。ゲートは passages.json の gate を読む(位置は変えない)
  ticketPlan() {
    if (this._plan !== undefined) return this._plan;
    const H = this.h, bvh = H.world.bvh, th = this.ticketDir() * Math.PI / 180, dir = V(Math.sin(th), 0, Math.cos(th));
    const angOf = (q) => Math.atan2(q.x, q.z + 40);
    let gate = null;
    const P = H.passages;
    if (P && P.items) {
      const gs = P.items.filter((it) => (it.kind === 'gate' || (it.def && it.def.gate)) && it.mouthOut && it.mouthIn);
      let bd = 1e9; for (const it of gs) { let d = angOf(it.mouthOut) - th; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (d < bd) { bd = d; gate = it; } }
    }
    const free = (q, r) => { const g = H.groundAt(q.x, q.z, q.y + 3, 6); if (g == null || Math.abs(g - q.y) > 1.2) return null; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (bvh.raycastFirst(new THREE.Ray(V(q.x, g + 1.2, q.z), V(Math.cos(a), 0, Math.sin(a))), THREE.DoubleSide, 0, r)) return null; } return g; };
    let out, inn, outward;
    if (gate) {
      // ゲートの 2 つの口のうち、球場の真ん中から遠い方が外。外向き = 中の口から外の口へ(短い時は真ん中から外へ)
      out = gate.mouthOut.clone(); inn = gate.mouthIn.clone();
      if (Math.hypot(inn.x, inn.z + 40) > Math.hypot(out.x, out.z + 40)) { const t = out; out = inn; inn = t; }
      outward = V(out.x - inn.x, 0, out.z - inn.z); if (outward.lengthSq() < 4) outward = V(out.x, 0, out.z + 40); outward.normalize();
      if (outward.x * out.x + outward.z * (out.z + 40) < 0) outward.negate();
    } else {
      // ゲートの定義が無い球場: 本塁の後ろの真ん中から売り場の向きへ、外の地面(低い所)で、球場の方へ壁がある最初の所
      // 外の地面 = 空が開けていて(上から見た地面と低い所から見た地面が同じ)、高さ 7 m より低く、球場の方 15 m 以内に壁がある最初の所(屋根の球場は外の広場が 5.5 m の高さ)
      // 客席より外から探す(その向きの ±25 度の客席のいちばん遠い所 + 3 m)
      let r0 = 60; { const S = H.seats; for (let i = 0; i < S.n; i += 5) { let d = Math.atan2(S.x[i], S.z[i] + 40) - th; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.44) r0 = Math.max(r0, Math.hypot(S.x[i], S.z[i] + 40) + 3); } }
      for (let r = r0; r < 320 && !out; r += 2) {
        const q = V(dir.x * r, 0, -40 + dir.z * r), g = H.groundAt(q.x, q.z, 9, 12), g60 = H.groundAt(q.x, q.z, 80, 100);
        if (g == null || g60 == null || Math.abs(g60 - g) > 0.3 || g > 7) continue;
        const back = bvh.raycastFirst(new THREE.Ray(V(q.x, g + 1.4, q.z), dir.clone().negate()), THREE.DoubleSide, 0, 15);
        if (back && free(V(q.x, g, q.z), 2.5) != null) out = V(q.x - dir.x * Math.max(0, back.distance - 2.5), g, q.z - dir.z * Math.max(0, back.distance - 2.5));
      }
      if (!out) { this._plan = null; return null; }
      outward = dir.clone(); inn = null;
    }
    const side = V(-outward.z, 0, outward.x);
    // ゲートの外の口が高い広場の上(銀輪の 2 階のデッキなど)の時は、売り場と始める所は下の道(地面)に置き、入場はゲートの下の札から
    // 11/19 作り込みE: 森かげは外の地面そのものが丘の上(ゲートと同じ 12 m)で、下の道が無い。下に床が無い時は高い広場とみなさない(前は 0 m に置いて、丘の地面の下に立っていた)
    const gLow = gate && out.y > 2.5 ? H.groundAt(out.x + outward.x * 10, out.z + outward.z * 10, 2.5, 6) : null;
    const high = gLow != null, baseY = high ? gLow : out.y;
    const at = (a, o) => V(out.x + outward.x * a + side.x * o, baseY, out.z + outward.z * a + side.z * o);
    // 始める所と売り場は組で選ぶ: どちらも床があいていて、売り場の窓口の前(始める所の方へ 2.6 m)にも同じ高さの床があり、
    // 始める所の目から売り場が見え(間に柱・壁が無い)、窓口の前からも売り場が見える組
    // 見た目の地面(描く形)と当たり判定の床が 0.6 m 以上ずれる所は使わない(森かげの丘のように、見た目の斜面の中に立ってしまう)
    const visObjs = []; this.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.visible !== false && /^(outside|stadium|exterior|ground|terrain|site|park|plaza|land)/i.test(o.name || '')) visObjs.push(o); });
    const rcV = new THREE.Raycaster();
    const visOk = (x, z, g) => { if (!visObjs.length) return true; rcV.set(V(x, g + 25, z), V(0, -1, 0)); rcV.far = 40; const h = rcV.intersectObjects(visObjs, false)[0]; return !h || Math.abs(h.point.y - g) < 0.6 || h.point.y < g; };
    const sees = (a, b) => { const d = V().subVectors(b, a), L = d.length(); d.normalize(); return !bvh.raycastFirst(new THREE.Ray(a.clone(), d), THREE.DoubleSide, 0, Math.max(0, L - 1.2)); };
    let start = null, booth = null;
    const S0 = [[26, 0], [22, 0], [18, 0], [30, 0], [22, 6], [22, -6], [14, 0], [18, 8], [18, -8], [10, 0]];
    const B0 = [[10, 8], [10, -8], [12, 11], [12, -11], [8, 12], [8, -12], [16, 9], [16, -9], [14, 0], [6, 7], [6, -7]];
    outer: for (const [sa, so] of S0) {
      const sq = at(sa, so), sg = free(sq, 1.5); if (sg == null || !visOk(sq.x, sq.z, sg)) continue;
      const st = V(sq.x, sg, sq.z);
      for (const [a, o] of B0) {
        const q = at(a, o), g = free(q, 3.2); if (g == null) continue;
        const f = V(st.x - q.x, 0, st.z - q.z); if (f.length() < 5) continue; f.normalize();
        const fr = V(q.x + f.x * 2.6, 0, q.z + f.z * 2.6), gf = H.groundAt(fr.x, fr.z, g + 2, 4);
        if (gf == null || Math.abs(gf - g) > 0.4 || !visOk(q.x, q.z, g) || !visOk(fr.x, fr.z, gf)) continue;
        const bc = V(q.x, g + 1.5, q.z);
        if (!sees(V(st.x, sg + 1.6, st.z), bc) || !sees(V(fr.x, gf + 1.6, fr.z), bc)) continue;
        start = st; booth = V(q.x, g, q.z); break outer;
      }
    }
    if (!start) { for (const [sa, so] of S0) { const q = at(sa, so), g = free(q, 1.5); if (g != null) { start = V(q.x, g, q.z); break; } } }
    if (!start) start = at(14, 0);
    if (!booth) booth = at(10, 8);
    this._plan = { gate, out, inn, outward, side, booth, start, high, entry: high ? at(5, 0) : null };
    return this._plan;
  }
  watchStart() {
    const H = this.h, pl = this.ticketPlan();
    this.ticket = null; this.entered = false; this.tktOn = !!pl; this.ticketUsed = false; this.leftNoTicket = false; this.wasOut = null; this.gameId = null;
    if (!pl) return;
    this.buildBooth();
    H.placeAt(pl.start.x, pl.start.z, pl.booth.x, pl.booth.z, pl.booth.y + 5.5, pl.start.y + 3);
    this.patchWatchAudio();
    setTimeout(() => this.say('球場の外に着いた', '試合はもう始まっています ・ チケット売り場でチケットを買おう'), 400);
  }
  // 外にいる間は、球場の中の音をこもらせて小さく(壁ごしに歓声が漏れる)。watch.js は書き換えず listenTick を包む
  patchWatchAudio() {
    const W = this.h.watch(); if (!W || W._fpAudio) return; W._fpAudio = true;
    const orig = W.listenTick.bind(W), fp = this;
    W.listenTick = function (dt) { if (fp.tktOn && !fp.entered && fp.outside()) { const S = this.base.sound; if (S) { S.batDistK = 0.35; if ((S.muffleK || 0) !== 1 && S.setMuffle) S.setMuffle(1); } return; } return orig(dt); };
  }
  // 外 = ゲートの外の口より外の輪で、頭の上が開けている所(スタンドの下のコンコースは輪の外でも中とみなす)。光線は 0.25 秒に 1 回
  outside() {
    const p = this.h.player.pos, pl = this._plan; if (!pl) return false;
    const rOut = Math.hypot(pl.out.x, pl.out.z + 40);
    if (!(Math.hypot(p.x, p.z + 40) > rOut - 3 && p.y < Math.max(6, pl.out.y + 3))) return false;
    if (Math.hypot(p.x, p.z + 40) > rOut + 8) return true;   // 外の口から 8 m より外は、高架の下などでも外
    for (const q of [pl.out, pl.entry, pl.booth]) if (q && Math.hypot(q.x - p.x, q.z - p.z) < 12) return true;   // 入場ゲート・売り場のまわり(ひさしの下)は外
    if (this._outT != null && this.t - this._outT < 0.25 && this._outP && this._outP.distanceToSquared(p) < 1) return this._outV;
    const roof = this.h.world.bvh.raycastFirst(new THREE.Ray(V(p.x, p.y + 2.2, p.z), V(0, 1, 0)), THREE.DoubleSide, 0, 12);
    this._outT = this.t; this._outP = p.clone(); this._outV = !roof;
    return this._outV;
  }
  buildBooth() {
    if (this.booth) return;
    const pl = this._plan, g = new THREE.Group(), M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    const wall = M(0xdfe3e8, 0.7), navy = M(0x1f3557, 0.5), dark = M(0x2b2f36, 0.6);
    add(new THREE.BoxGeometry(5.6, 2.8, 0.15), wall, 0, 1.4, -1.1);                // 後ろの壁
    add(new THREE.BoxGeometry(0.15, 2.8, 2.2), wall, -2.8, 1.4, 0); add(new THREE.BoxGeometry(0.15, 2.8, 2.2), wall, 2.8, 1.4, 0);
    add(new THREE.BoxGeometry(5.6, 1.05, 0.25), wall, 0, 0.53, 1.0);               // 窓口の台
    add(new THREE.BoxGeometry(5.8, 0.06, 0.45), M(0x8a9096, 0.4, 0.6), 0, 1.08, 1.1);
    for (const x of [-1.85, 0, 1.85]) add(new THREE.BoxGeometry(0.08, 1.6, 0.08), dark, x + 0.93, 1.9, 1.05);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.5), new THREE.MeshStandardMaterial({ color: 0x9fc4dc, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.2, depthWrite: false }));
    glass.position.set(0, 1.85, 1.06); g.add(glass);
    add(new THREE.BoxGeometry(6.6, 0.18, 3.6), navy, 0, 2.9, 0.5);                // 屋根(前へ張り出す)
    // 看板(ゲームの側の字)
    const sign = (txt, sub, w, h) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'); x.fillStyle = '#1f3557'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.round(c.height * (sub ? 0.42 : 0.6))}px sans-serif`; x.fillText(txt, 256, c.height * (sub ? 0.36 : 0.52)); if (sub) { x.fillStyle = '#fdc803'; x.font = `900 ${Math.round(c.height * 0.3)}px sans-serif`; x.fillText(sub, 256, c.height * 0.76); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); };
    const top = sign('チケット売り場', '当日券', 4.2, 1.0); top.position.set(0, 3.55, 2.31); g.add(top);
    add(new THREE.BoxGeometry(4.3, 1.1, 0.1), navy, 0, 3.55, 2.24);
    ['1', '2', '3'].forEach((n, i) => { const m = sign(n, null, 0.35, 0.35); m.position.set(-1.85 + i * 1.85, 2.55, 1.08); g.add(m); });
    // 値段の板(?noprice=1 なら値段なし)
    const kinds = this.ticketKinds(), c = document.createElement('canvas'); c.width = 384; c.height = 96 + kinds.length * 64; const x = c.getContext('2d');
    x.fillStyle = '#0f2440'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fdc803'; x.font = '900 40px sans-serif'; x.textAlign = 'center'; x.fillText('本日の当日券', 192, 58);
    x.font = '700 30px sans-serif'; kinds.forEach((k, i) => { const y = 120 + i * 64; x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText(k.name.length > 9 ? k.name.slice(0, 9) + '…' : k.name, 16, y); if (!this.noPrice) { x.textAlign = 'right'; x.fillStyle = '#fdc803'; x.fillText(yen(k.price), 368, y); } });
    const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3 * c.height / c.width), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.7 }));
    board.position.set(3.6, 1.6, 0.6); board.rotation.y = -0.3; g.add(board);
    add(new THREE.BoxGeometry(0.08, 2.0, 0.08), dark, 3.6, 1.0, 0.55);
    // 券売機 2 台
    for (const xx of [-3.6, -4.5]) { add(new THREE.BoxGeometry(0.75, 1.7, 0.6), M(0xeef1f4, 0.4, 0.2), xx, 0.85, 0.3); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ color: 0x2a6fb8, emissive: 0x1d5aa0, emissiveIntensity: 0.6 })); scr.position.set(xx, 1.25, 0.61); g.add(scr); }
    const lab = sign('券売機', null, 1.6, 0.3); lab.position.set(-4.05, 1.9, 0.62); g.add(lab);
    // 並ぶ列の柵(柱と帯)
    const post = M(0xb8bec6, 0.3, 0.8), belt = M(0x2f72b8, 0.6);
    for (let k = 0; k < 4; k++) { for (const xx of [-1.0, 1.0]) add(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 8), post, xx, 0.48, 2.0 + k * 1.2); if (k < 3) for (const xx of [-1.0, 1.0]) add(new THREE.BoxGeometry(0.03, 0.05, 1.2), belt, xx, 0.88, 2.6 + k * 1.2); }
    // 窓口の人
    for (const xx of [-1.85, 1.85]) { const a = new Athlete({ plain: true, jersey: 0xf2f2ee, pants: 0x1f3557, cap: 0x1f3557, sock: 0x1f3557, under: 0xf2f2ee }, { number: '', glove: false }); a.root.position.set(xx, 0, 0.2); a.root.rotation.y = Math.PI; a.set('stand'); g.add(a.root); }
    // 向き: 窓口(+Z)を始める所の方へ
    const f = V(pl.start.x - pl.booth.x, 0, pl.start.z - pl.booth.z).normalize();
    g.position.copy(pl.booth); g.rotation.y = Math.atan2(f.x, f.z);
    this.group.add(g); this.booth = g;
    this.boothFront = pl.booth.clone().addScaledVector(f, 2.6);
  }
  // 外の広場: コンビニ・おみやげの店、レンタル(自転車・キックボード)、ごみ箱。売り場のまわりの、床があいて見通せる所
  buildOutside() {
    if (this.outBuilt) return; this.outBuilt = true;
    const pl = this.ticketPlan(); if (!pl) return;
    const H = this.h, bvh = H.world.bvh;
    const free = (q, r) => { const g = H.groundAt(q.x, q.z, q.y + 3, 6); if (g == null || Math.abs(g - q.y) > 1.2) return null; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (bvh.raycastFirst(new THREE.Ray(V(q.x, g + 1.2, q.z), V(Math.cos(a), 0, Math.sin(a))), THREE.DoubleSide, 0, r)) return null; } return g; };
    const base = pl.booth, out = pl.outward, side = pl.side, used = [base];
    const at = (a, o) => V(base.x + out.x * a + side.x * o, base.y, base.z + out.z * a + side.z * o);
    const pick = (cands, r) => { for (const [a, o] of cands) { const q = at(a, o), g = free(q, r); if (g == null) continue; const p = V(q.x, g, q.z); if (used.some((u) => u.distanceTo(p) < 6)) continue; used.push(p); return p; } return null; };
    this.outStores = []; this.bins2 = this.bins2 || [];
    for (const [kind, title, col] of [['コンビニ', 'コンビニ', 0x2f9e4f], ['おみやげ', 'おみやげ', 0xd8572a]]) {
      const p = pick([[4, 12], [4, -12], [10, 16], [10, -16], [-2, 14], [-2, -14], [14, 10], [14, -10]], 3); if (!p) continue;
      const f = V(pl.start.x - p.x, 0, pl.start.z - p.z).normalize();
      this.makeKiosk(p, f, title, col);
      this.outStores.push({ x: p.x, y: p.y, z: p.z, fx: f.x, fz: f.z, kind, info: { name: kind }, out: true });
      this.makeBin(V(p.x + side.x * 2.2 + f.x * 0.6, p.y, p.z + side.z * 2.2 + f.z * 0.6));
    }
    const rp = pick([[6, 6], [6, -6], [12, 4], [12, -4], [16, 0], [2, 8], [2, -8]], 2);
    if (rp) {
      const f = V(pl.start.x - rp.x, 0, pl.start.z - rp.z).normalize(), sd = V(-f.z, 0, f.x), yaw = Math.atan2(-f.x, -f.z);
      this.vehicles.push(this.makeVehicle('bike', rp.clone().addScaledVector(sd, -0.8), yaw), this.makeVehicle('kick', rp.clone().addScaledVector(sd, 0.8), yaw));
      this.makeSign(rp.clone().addScaledVector(f, -1.2), f, 'レンタル', '自転車・キックボード', 0x1f3557);
    }
  }
  makeSign(p, f, t1, t2, col) {
    const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 512; c.height = 200; const x = c.getContext('2d');
    x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.fillRect(0, 0, 512, 200); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 84px sans-serif'; x.fillText(t1, 256, 96); x.font = '700 44px sans-serif'; x.fillStyle = '#fdc803'; x.fillText(t2, 256, 166);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.55), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.7, side: THREE.DoubleSide })); b.position.y = 1.7; g.add(b);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.7, roughness: 0.4 })); post.position.y = 0.75; g.add(post);
    g.position.copy(p); g.rotation.y = Math.atan2(f.x, f.z); this.group.add(g);
  }
  // 外の小さな店(コンビニ・おみやげ): ガラスの前面と自動ドア、中の棚に並んだ品(瓶・箱・袋の形)、天井の光る板、光る看板、縞のひさし、のぼり。光源は使わない(光る面だけ)
  makeKiosk(p, f, title, col) {
    const g = new THREE.Group(), M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const add = (geo, mat, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    const W = 5.2, D = 3.6, Hh = 3.0, hex = '#' + col.toString(16).padStart(6, '0');
    const wall = M(0xe9ecef, 0.75), trim = M(0x2b2f36, 0.5, 0.3), floorM = M(0xcfd4d9, 0.55);
    // 床・後ろの壁・横の壁・屋根(外の縁は店の色の帯)
    add(new THREE.BoxGeometry(W, 0.06, D), floorM, 0, 0.03, 0);
    add(new THREE.BoxGeometry(W, Hh, 0.15), wall, 0, Hh / 2, -D / 2);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.15, Hh, D), wall, sx * W / 2, Hh / 2, 0);
    add(new THREE.BoxGeometry(W + 0.2, 0.2, D + 0.2), wall, 0, Hh + 0.1, 0);
    add(new THREE.BoxGeometry(W + 0.24, 0.42, 0.06), M(col, 0.5), 0, Hh - 0.05, D / 2 + 0.1);   // 前の帯(看板の台)
    // 前面: 腰の高さの枠と、大きなガラス(うすい青・半透明)、まん中の自動ドア(ガラス 2 枚)
    add(new THREE.BoxGeometry(W, 0.35, 0.12), trim, 0, 0.18, D / 2);
    for (const x of [-W / 2 + 0.05, -0.75, 0.75, W / 2 - 0.05]) add(new THREE.BoxGeometry(0.08, Hh - 0.4, 0.1), trim, x, (Hh - 0.4) / 2 + 0.05, D / 2);
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe0f2, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, w] of [[-(W / 2 + 0.75) / 2 - 0.0, W / 2 - 0.75], [(W / 2 + 0.75) / 2, W / 2 - 0.75]]) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, Hh - 0.8), glass); gl.position.set(x, 0.35 + (Hh - 0.8) / 2, D / 2 + 0.01); g.add(gl); }
    for (const x of [-0.37, 0.37]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 2.2), glass); d.position.set(x, 1.15, D / 2 + 0.02); g.add(d); }
    add(new THREE.BoxGeometry(1.5, 0.08, 0.1), trim, 0, 2.28, D / 2);
    // 天井の光る板(中が明るく見える)
    const lit = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 1.6, roughness: 0.4 });
    for (const x of [-1.5, 0, 1.5]) add(new THREE.BoxGeometry(1.0, 0.03, 0.4), lit, x, Hh - 0.04, -0.2);
    // 棚 2 列(奥の壁ぞいと左の壁ぞい)と、品の形(瓶・缶・箱・袋)をいろいろな色で
    const shelf = M(0xf4f4f2, 0.6), cols = [0xd2462e, 0xe39a1e, 0x3b7d4f, 0x2f72b8, 0xf2efe6, 0x7b4fa0, 0xf6cf3a, 0x8a5a3a];
    const prodGeo = [new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10), new THREE.BoxGeometry(0.16, 0.2, 0.1), new THREE.BoxGeometry(0.14, 0.26, 0.06), new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10)];
    let k = 0;
    const shelfRow = (x0, z0, len, rot) => {
      for (const y of [0.45, 0.95, 1.45, 1.95]) {
        const sh = add(new THREE.BoxGeometry(len, 0.04, 0.42), shelf, x0, y, z0, rot);
        const n = Math.floor(len / 0.2);
        for (let i = 0; i < n; i++) { const geo = prodGeo[(k + i) % prodGeo.length], o = new THREE.Mesh(geo, M(cols[(k * 3 + i) % cols.length], 0.5)); const t = -len / 2 + 0.1 + i * 0.2; const lx = rot ? 0 : t, lz = rot ? t : 0; o.position.set(x0 + lx, y + 0.02 + (geo.parameters.height || 0.2) / 2, z0 + lz); o.castShadow = false; g.add(o); }
        k++;
      }
      add(new THREE.BoxGeometry(rot ? 0.42 : len, 2.1, rot ? len : 0.04), shelf, x0 + (rot ? -0.2 : 0), 1.05, z0 + (rot ? 0 : -0.2), 0);
    };
    shelfRow(0, -D / 2 + 0.35, W - 0.6, false); shelfRow(-W / 2 + 0.35, 0, D - 1.4, true);
    // レジの台と店の人
    add(new THREE.BoxGeometry(1.4, 1.0, 0.6), M(0xdfe3e8, 0.6), 1.5, 0.5, 0.6); add(new THREE.BoxGeometry(0.35, 0.25, 0.3), trim, 1.3, 1.13, 0.6);
    const a = new Athlete({ plain: true, jersey: col, pants: 0x2b2f3a, cap: col, sock: 0x2b2f3a, under: col }, { number: '', glove: false }); a.root.position.set(1.6, 0, 0.0); a.root.rotation.y = Math.PI; a.set('stand'); g.add(a.root);
    // 光る看板(店の名前)
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#eef2f5'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 192); x.fillStyle = hex; x.fillRect(0, 150, 1024, 42); x.fillStyle = hex; x.font = '900 120px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(title, 512, 82);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, 0.75), new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.55, roughness: 0.5 })); sg.position.set(0, Hh + 0.55, D / 2 + 0.06); g.add(sg);
    add(new THREE.BoxGeometry(W, 0.85, 0.1), M(0x2b2f36, 0.5), 0, Hh + 0.55, D / 2);
    // 縞のひさし(前へ 0.9 m、少し下がる)
    const ac = document.createElement('canvas'); ac.width = 256; ac.height = 64; const ax = ac.getContext('2d'); for (let i = 0; i < 8; i++) { ax.fillStyle = i % 2 ? '#ffffff' : hex; ax.fillRect(i * 32, 0, 32, 64); }
    const at = new THREE.CanvasTexture(ac); at.colorSpace = THREE.SRGBColorSpace;
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(W, 1.0), new THREE.MeshStandardMaterial({ map: at, roughness: 0.8, side: THREE.DoubleSide })); aw.position.set(0, Hh - 0.55, D / 2 + 0.45); aw.rotation.x = -1.1; g.add(aw);
    // のぼり 2 本(縦長の布に店の名前の字。棒の先に横の棒)
    const nc = document.createElement('canvas'); nc.width = 128; nc.height = 512; const nx = nc.getContext('2d'); nx.fillStyle = hex; nx.fillRect(0, 0, 128, 512); nx.fillStyle = '#ffffff'; nx.fillRect(8, 8, 112, 496); nx.fillStyle = hex; nx.font = '900 84px sans-serif'; nx.textAlign = 'center'; nx.textBaseline = 'middle';
    const chars = [...title].slice(0, 5); chars.forEach((ch, i) => nx.fillText(ch, 64, 72 + i * 92));
    const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace;
    for (const sx of [-1, 1]) {
      const pole = add(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 8), M(0xb8bec6, 0.3, 0.8), sx * (W / 2 + 0.5), 1.3, D / 2 + 0.6);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.7), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.85, side: THREE.DoubleSide })); flag.position.set(sx * (W / 2 + 0.5) + 0.23, 1.55, D / 2 + 0.6); g.add(flag);
      const base = add(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12), M(0x2b2f36, 0.6), sx * (W / 2 + 0.5), 0.06, D / 2 + 0.6);
    }
    g.position.copy(p); g.rotation.y = Math.atan2(f.x, f.z); this.group.add(g);
  }
  makeBin(p) {
    const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.85, 14), new THREE.MeshStandardMaterial({ color: 0x5a6a78, roughness: 0.5, metalness: 0.3 })); b.position.y = 0.43; b.castShadow = true; g.add(b);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.5, metalness: 0.3 })); lid.position.y = 0.88; g.add(lid);
    const gy = this.h.groundAt(p.x, p.z, p.y + 2, 4); g.position.set(p.x, gy ?? p.y, p.z); this.group.add(g); (this.bins2 = this.bins2 || []).push({ p: g.position.clone() });
  }
  openTicket() {
    const kinds = this.ticketKinds();
    const cur = this.ticket ? kinds.find((x) => x.k === this.ticket.k) : null;
    const rows = kinds.map((k) => cur && k.price > cur.price ? ({ label: `${k.name}へ格上げ`, price: k.price - cur.price, run: () => this.confirmBuy(`${k.name}への格上げ(差額)`, k.price - cur.price, () => { this.closeSheet(); this.ticket = { k: k.k, name: k.name }; this.secPts = null; this.say(`${k.name}に格上げした`, '座れる区画が広がりました'); }) }) : ({ label: k.name, price: k.price, on: this.ticket && this.ticket.k === k.k, run: () => this.confirmBuy(`${k.name} のチケット`, k.price, () => { this.closeSheet(); this.ticket = { k: k.k, name: k.name }; this.say(`${k.name} のチケットを買った`, '入場ゲートで見せて入ろう'); if (this.h.sound.sfx) this.h.sound.sfx('base_step', { gain: 0.3, rate: 1.5 }); }) }));
    if (this.ticket) rows.push({ label: '席の格上げは、中の案内でもできます(できること → 球場の体験)', tag: '', off: true, run: () => {} });
    this.sheet('チケット売り場(当日券)', rows, this.ticket ? `いま持っているチケット: ${this.ticket.name}` : '席の種類を選んでください。座れるのは買った区画の席です(歩くのはどこでも)。');
  }
  // 改札: ゲートの外の口に近づいた時。チケットが無ければ止める(外へ少し押し戻す)
  // 出入りの決まり(11/19 持ち主「一回出ればチケット買い直さないと入れない。チケット持ってたら何度でも入り直せる」)
  //  ・入場ゲートの改札から中へは、チケットが要る(持っていれば何度でも。2 回目からは「再入場」)
  //  ・行き先のワープで中へ入るのは、最初はチケットが無くてもよい。チケットを持たずに中から外へ出た後は、ワープで中へ入れない(売り場へ案内)
  //  ・試合が終わって次の試合になったら、チケットは新しく要る
  updateGate(dt) {
    const pl = this._plan; if (!this.tktOn || !pl) return;
    const H = this.h, p = H.player.pos, out = this.outside();
    // 次の試合になったらチケットは使えなくなる
    const W = H.watch(), gid = W ? (W.games ? W.games.length : 0) + ':' + (W.lastGame ? W.lastGame.sec : '') : '';
    if (this.gameId == null) this.gameId = gid;
    if (gid !== this.gameId) { this.gameId = gid; if (this.ticket) { this.ticket = null; this.ticketUsed = false; this.say('次の試合が始まった', 'チケットは試合ごと ・ 外へ出たら新しく買う'); } }
    // 中 → 外: チケットが無ければ、次は改札でチケットが要る(ワープでも入れない)
    if (this.wasOut === false && out && !this.ticket) { this.leftNoTicket = true; this.say('球場の外に出た', '入り直すにはチケットが要ります'); }
    if (this.wasOut === true && !out) { this.entered = true; const S = H.sound; if (S && S.setMuffle && S.muffleK) S.setMuffle(0); }
    if (!out) this.entered = true; else this.entered = false;
    this.wasOut = out;
    if (!out || !pl.gate || pl.high) return;
    const d = Math.hypot(p.x - pl.out.x, p.z - pl.out.z);
    if (d < 2.2 && Math.abs(p.y - pl.out.y) < 2.5) {
      if (this.ticket) { this.passGate(); return; }
      p.x = pl.out.x + pl.outward.x * 2.6; p.z = pl.out.z + pl.outward.z * 2.6;
      if (this.coolOk('gateNo', 3)) this.say('チケットを見せてください', 'チケット売り場で当日券を買えます');
    }
  }
  passGate() {
    if (this.coolOk('gatePass', 4) === false) return;
    const H = this.h; if (H.sound.sfx) { H.sound.sfx('base_step', { gain: 0.35, rate: 1.8 }); setTimeout(() => H.sound.sfx('base_step', { gain: 0.3, rate: 2.1 }), 180); }
    if (this.ticketUsed) this.say('再入場です ・ どうぞ', `${this.ticket.name}のチケット`, { ms: 2200 });
    else this.say('チケットを拝見します ・ どうぞ', `${this.ticket.name}へ案内します(右上の矢印)`, { ms: 2600 });
    this.ticketUsed = true; this.leftNoTicket = false;
    const S = H.sound; if (S && S.setMuffle && S.muffleK) S.setMuffle(0);
  }
  warpBlocked(w) {
    if (!this.tktOn || this.ticket || !this.leftNoTicket || !this.outside()) return false;
    const pl = this._plan, inside = Math.hypot(w.at[0], w.at[1] + 40) < Math.hypot(pl.out.x, pl.out.z + 40) - 3;
    if (!inside) return false;
    this.say('チケットが必要です', '球場の外のチケット売り場で買えます(右上の矢印)');
    return true;
  }
  // 区画の席だけ座れる(観戦のチケットの仕組みが動いている時だけ。ほかは今までどおり)
  canSit(i) {
    if (!this.tktOn) return true;
    const S = this.h.seats; const sec = this.sectionOf(S.x[i], S.z[i]);
    if (this.ticket && (this.ticket.k === sec || (this.ticket.k === 'back' && sec === 'infield') || (this.ticket.k === 'box' && sec !== 'outfield'))) return true;
    return this.ticket ? 'ここは別の区画' : 'チケットが要ります';
  }
  seatRefuse(i) {
    const S = this.h.seats, sec = this.sectionOf(S.x[i], S.z[i]), k = this.ticketKinds().find((x) => x.k === sec);
    this.say(this.ticket ? `ここは${k ? k.name : '別の区画'}です` : 'チケットを持っていません', this.ticket ? `${this.ticket.name}の区画なら座れます(右上の矢印)` : '球場の外のチケット売り場で買えます');
  }
  // ゲートの定義の無い球場: 外の壁の所の入場ゲートから、チケットがあれば中のコンコース(無ければ内野席)へ
  virtualGate() {
    if (!this.ticket) { this.say('チケットを見せてください', 'チケット売り場で当日券を買えます'); return; }
    const pl = this._plan;
    this.leftNoTicket = false;
    if (pl && pl.high && pl.inn) { this.h.placeAt(pl.inn.x, pl.inn.z, pl.inn.x - pl.outward.x * 5, pl.inn.z - pl.outward.z * 5, pl.inn.y + 1.6, pl.inn.y + 2); }   // 2 階のゲートは、上がってゲートの中の口へ
    else { const W = this.h.WARPS, i = W.findIndex((w) => /^concourse/.test(w.k)), j = i >= 0 ? i : W.findIndex((w) => /^infield/.test(w.k));
      const w = W[j >= 0 ? j : 0]; this.h.placeAt(w.at[0], w.at[1], w.look[0], w.look[1], w.look[2], w.fromY || 60); }
    this.passGate();
  }
  // 案内の札(右上の地図の下): 売り場 → ゲート → 買った区画
  guideTarget() {
    const j = this.job;
    if (j && j.k === 'guide' && j.d.guest) { if (!j.d.guest.follow) return { label: '迷ったお客さんへ', p: j.d.guest.a.root.position }; const t = this.sectionPoint(j.d.guest.sec, this.h.player.pos); if (t) return { label: `${j.d.guest.secName}へ`, p: t }; }
    if (j && j.k === 'beer' && j.d.cups <= 0) { const W = this.walkers(), st = W && W.stalls.concat(this.wagons || []); if (st && st.length) { const p = this.h.player.pos; const s = st.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b)); return { label: '補充(売店)へ', p: V(s.x, s.y, s.z) }; } }
    if (j && j.k === 'clean' && j.d.bag.length >= 6 && this.bins) return { label: 'ごみ箱へ', p: this.bins[0].p };
    const pl = this._plan; if (!this.tktOn || !pl) return null;
    if (!this.ticket) return this.outside() ? { label: 'チケット売り場へ', p: this.boothFront || pl.booth } : null;
    if (this.outside()) return { label: '入場ゲートへ', p: pl.high ? pl.entry : pl.out };
    if (!this.secPts) { const S = this.h.seats, pts = {}; for (let i = 0; i < S.n; i += 7) { const k = this.sectionOf(S.x[i], S.z[i]); (pts[k] = pts[k] || []).push(V(S.x[i], S.y[i], S.z[i])); } this.secPts = pts; }
    const list = this.secPts[this.ticket.k] || []; if (!list.length) return null;
    const p = this.h.player.pos; let best = null, bd = 1e9; for (const q of list) { const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
    if (Math.sqrt(bd) < 4) return { label: `${this.ticket.name}(ここ)`, p: best, here: true };
    return { label: `${this.ticket.name}へ`, p: best };
  }
  updateGuide() {
    const el = this.elGuide, t = this.h.mode === 'walk' || this.h.mode === 'sit' ? this.guideTarget() : null;
    if (!t) { el.classList.add('hide'); return; }
    el.classList.remove('hide');
    const p = this.h.player.pos, d = Math.hypot(t.p.x - p.x, t.p.z - p.z);
    const txt = t.here ? t.label : `${t.label} ${Math.round(d)} m`; const sp = el.querySelector('span'); if (sp.textContent !== txt) sp.textContent = txt;
    const cam = this.h.camera, fw = V(); cam.getWorldDirection(fw);
    const a = Math.atan2(t.p.x - p.x, -(t.p.z - p.z)) - Math.atan2(fw.x, -fw.z);
    el.querySelector('i').style.transform = `rotate(${(a * 180 / Math.PI).toFixed(0)}deg)`;
  }

  // ---------------------------------------------------------------- 球場の仕事(11/19 持ち主「お金を稼ぐ方法も。球場内で出来るいい感じのもの」)
  openJobs() {
    const W = this.h.watch(), live = !!(W && W.on);
    const rows = JOBS.map((j) => ({ label: j.name, sub: j.watch && !live ? '(試合中だけ)' : '', tag: `${Math.round(j.dur / 60)} 分`, off: j.watch && !live, run: () => { this.closeSheet(); this.startJob(j.k); } }));
    if (this.job) rows.unshift({ label: `いまの仕事をやめる(${this.job.def.name})`, tag: '', run: () => { this.closeSheet(); this.endJob(true); } });
    this.sheet('仕事の受付', rows, JOBS.map((j) => `${j.name}: ${j.desc}`).join('\n'));
    this.elSheet.querySelector('.note').style.whiteSpace = 'pre-line';
  }
  startJob(k) {
    const def = JOBS.find((j) => j.k === k); if (!def) return;
    if (this.job) this.endJob(true);
    this.drop(true);
    this.job = { def, k, t: 0, earned: 0, n: 0, d: {} };
    this.wearBackup = { ...this.wear }; this.jobUni = def.uni; this.applyWear();
    const H = this.h, j = this.job;
    if (k === 'beer') { j.d.cups = 10; j.d.callers = []; this.makeTank(); }
    if (k === 'shop') { const st = this.nearStall() || (this.walkers() && this.walkers().stalls.concat(this.wagons || [])[0]); if (st) { const fx = st.fx || 0, fz = st.fz || 1; H.placeAt(st.x + fx * 1.8, st.z + fz * 1.8, st.x, st.z, st.y + 1.3, st.y + 2); } this.shopGame(); }
    if (k === 'ball') { const sp = this.spot; if (sp) { const q = V(-sp.x, sp.y, sp.z); H.placeAt(q.x, q.z, 0, -20, 1.0, 3); } j.d.next = 4; }
    if (k === 'clean') { j.d.trash = []; j.d.bag = []; this.makeBins(); }
    if (k === 'guide') { j.d.guest = null; }
    if (k === 'cheer') this.hold('megaphone');
    if (k === 'ground') { this.goSpot(); const v = this.vehicles.find((x) => x.kind === 'tractor'); if (v) { this.dragDoneT = null; this.enterVehicle(v); } }
    this.say(`仕事: ${def.name}`, def.desc, { ms: 3200 });
  }
  endJob(quit) {
    const j = this.job; if (!j) return;
    this.job = null; this.jobUni = null; this.applyWear();
    if (this.tank) { this.heldRoot.parent && this.tank.parent && this.tank.parent.remove(this.tank); this.tank = null; }
    if (j.d.callers) for (const c of j.d.callers) this.group.remove(c.m);
    if (j.d.trash) for (const t of j.d.trash) this.group.remove(t.m);
    if (this.bins) { for (const b of this.bins) this.group.remove(b.g); this.bins = null; }
    if (j.d.guest) this.group.remove(j.d.guest.a.root);
    if (this.shopEl) { this.shopEl.remove(); this.shopEl = null; }
    if (j.k === 'cheer' && this.held && this.held.id === 'megaphone') this.drop(true);
    // 給料: 仕事で稼いだ分(歩合)に、最後までやった時は少しの基本給
    const base = quit ? 0 : 500, pay = j.earned + base;
    if (pay > 0) this.earn(pay, `${j.def.name}の給料`); else this.say(`${j.def.name}をやめた`);
    if (!quit) this.say('おつかれさまでした', `${j.def.name} ・ ${j.n} 回 ・ 給料 ${this.noPrice ? '' : yen(pay)}`, { ms: 3000 });
  }
  jobGain(n, why) { const j = this.job; if (!j) return; j.earned += n; j.n++; this.walletPop(`+${yen(n)}`, why); if (this.h.sound.sfx) this.h.sound.sfx('base_step', { gain: 0.3, rate: 1.7 }); }
  // 仕事の時の E(近くの物に触るより先)
  jobAction() {
    const j = this.job, H = this.h, p = H.player.pos; if (!j || H.mode !== 'walk') return null;
    if (j.k === 'beer') {
      if (j.d.cups <= 0) { const st = this.nearStall(); return st ? { label: 'タンクを補充する', run: () => { j.d.cups = 10; this.say('補充した', 'あと 10 杯'); } } : null; }
      const c = j.d.callers.find((q) => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 2.4 && Math.abs(q.p.y - p.y) < 2.2);
      if (c) return { label: 'ビールを売る', run: () => { j.d.cups--; this.group.remove(c.m); j.d.callers.splice(j.d.callers.indexOf(c), 1); this.jobGain(200, 'ビール 1 杯'); if (j.d.cups <= 0) this.say('タンクが空になった', 'コンコースの売店で補充'); } };
    }
    if (j.k === 'clean') {
      const t = j.d.trash.find((q) => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 1.6 && Math.abs(q.p.y - p.y) < 1.5);
      if (t && j.d.bag.length < 6) return { label: `ごみを拾う(${t.type === 'burn' ? '紙' : 'プラ'})`, run: () => { this.group.remove(t.m); j.d.trash.splice(j.d.trash.indexOf(t), 1); j.d.bag.push(t.type); this.jobGain(80, 'ごみ 1 つ'); } };
      const b = (this.bins || []).find((q) => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 2.0);
      if (b && j.d.bag.length) return { label: `${b.name}に入れる`, run: () => { const ok = j.d.bag.filter((x) => x === b.type).length; j.d.bag = j.d.bag.filter((x) => x !== b.type); if (ok) this.jobGain(60 * ok, `分別 ${ok} つ`); else this.say('このごみ箱に合うごみは持っていません'); } };
    }
    if (j.k === 'guide') {
      const g = j.d.guest;
      if (g && !g.follow && Math.hypot(g.a.root.position.x - p.x, g.a.root.position.z - p.z) < 2.2) return { label: '席まで案内する', run: () => { g.follow = true; this.say('ついて来てください', `${g.secName}まで(右上の矢印)`); } };
    }
    if (j.k === 'cheer' && this.held) return { label: '応援する', run: () => this.cheerJob() };
    return null;
  }
  cheerJob() {
    const j = this.job; if (!this.coolOk('cheerJob', 3)) { this.say('少し間をあけて'); return; }
    this.use();
    const W = this.h.watch(), g = W && W.d && W.d.g, chance = !!(g && g.bases && (g.bases[1] || g.bases[2]));
    const k = 1 + Math.max(0, this.genki - 50) / 100; this.jobGain(Math.round((chance ? 300 : 50) * k), chance ? 'チャンスで盛り上げた' : '応援'); this.genki = Math.max(0, this.genki - 3);
  }
  makeTank() {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 14), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.7, roughness: 0.3 })); t.position.y = 0.3; g.add(t);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 14), new THREE.MeshStandardMaterial({ color: 0x2b2f36 })); h.position.set(0.18, 0.1, 0.1); h.rotation.y = 1.2; g.add(h);
    this.scene.add(g); this.tank = g;
  }
  makeBins() {
    const W = this.walkers(), p = this.h.player.pos; this.bins = [];
    const nodes = W && W.nodes ? W.nodes.filter((n) => n.nb.length >= 6 && Math.abs(n.y - p.y) < 3 && Math.hypot(n.x - p.x, n.z - p.z) < 25) : [];
    const pick = nodes.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[Math.min(3, nodes.length - 1)];
    const base = pick ? V(pick.x, pick.y, pick.z) : p.clone();
    [['burn', '燃えるごみ', 0xc8323a], ['plastic', 'プラのごみ', 0x2f72b8]].forEach(([type, name, col], i) => {
      const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.9, 14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })); b.position.y = 0.45; b.castShadow = true; g.add(b);
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#222'; x.font = '900 36px sans-serif'; x.textAlign = 'center'; x.fillText(name, 128, 46);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.14), new THREE.MeshBasicMaterial({ map: tx })); lab.position.set(0, 0.7, 0.31); g.add(lab);
      g.position.set(base.x + (i ? 0.8 : -0.8), base.y, base.z); g.lookAt(p.x, base.y, p.z); this.group.add(g);
      this.bins.push({ g, type, name, p: g.position.clone() });
    });
  }
  // 売店の店員: 注文の品を 4 つから選ぶ(画面の部品。時間は本当の時間で数える)
  shopGame() {
    const el = document.createElement('div'); el.id = 'fpShop'; document.body.appendChild(el); this.shopEl = el;
    const ids = ['yakisoba', 'karaage', 'bento', 'hotdog', 'kakigori', 'onigiri', 'curry', 'takoyaki', 'beer', 'juice', 'tea', 'cola'];
    const next = () => {
      const j = this.job; if (!j || j.k !== 'shop') return;
      const want = ids[Math.floor(Math.random() * ids.length)], opts = [want]; while (opts.length < 4) { const x = ids[Math.floor(Math.random() * ids.length)]; if (!opts.includes(x)) opts.push(x); } opts.sort(() => Math.random() - 0.5);
      const t0 = performance.now();
      el.innerHTML = `<div class="q">お客さん「<b>${ITEMS[want].name}</b> ください」</div><div class="opts"></div><div class="st"></div>`;
      el.querySelector('.st').textContent = `渡した ${j.n} ・ 残り ${Math.max(0, Math.round(j.def.dur - j.t))} 秒`;
      for (const id of opts) { const b = document.createElement('button'); b.textContent = ITEMS[id].name; b.style.borderColor = '#' + (ITEMS[id].col >>> 0).toString(16).padStart(6, '0');
        const go = (e) => { e.preventDefault(); e.stopPropagation(); if (id === want) { const fast = (performance.now() - t0) < 2500; this.jobGain(150 + (fast ? 50 : 0), fast ? 'すばやく渡した' : '渡した'); next(); } else { b.classList.add('ng'); this.say('ちがう品です'); } };
        b.addEventListener('click', go); b.addEventListener('touchstart', go, { passive: false }); el.querySelector('.opts').appendChild(b); }
    };
    next();
  }
  updateJob(dt) {
    const j = this.job; if (!j) return;
    const H = this.h, p = H.player.pos, W = H.watch();
    j.t += dt;
    if (j.def.watch && !(W && W.on)) { this.endJob(true); return; }
    if (j.t >= j.def.dur || (j.k === 'ground' && this.drag && this.drag.wdone)) { this.endJob(false); return; }
    const left = Math.max(0, Math.round(j.def.dur - j.t)), mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    let info = '';
    if (j.k === 'beer') {
      info = `残り ${j.d.cups} 杯`;
      // 手を挙げたお客さん(近くの客席の 3 人に印)
      const S = H.seats;
      j.d.callers = j.d.callers.filter((c) => { if (c.p.distanceTo(p) > 40) { this.group.remove(c.m); return false; } return true; });
      if (j.d.callers.length < 3 && S && S.n && (j.d.cool = (j.d.cool || 0) - dt) <= 0) {
        j.d.cool = 1.5;
        for (let k = 0; k < 40; k++) { const i = Math.floor(Math.random() * S.n); const q = V(S.x[i], S.y[i], S.z[i]); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 6 || d > 22 || Math.abs(q.y - p.y) > 6) continue;
          const m = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfdc803 })); ball.position.y = 1.9; m.add(ball); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), new THREE.MeshBasicMaterial({ color: 0xfdc803 })); arm.position.y = 1.5; m.add(arm);
          m.position.copy(q); this.group.add(m); j.d.callers.push({ p: q, m, i }); break; }
      }
      for (const c of j.d.callers) c.m.children[0].position.y = 1.9 + Math.sin(this.t * 4 + c.i) * 0.1;
    }
    if (j.k === 'ball') {
      info = `拾った ${j.n} 球`;
      j.d.next -= dt;
      if (j.d.next <= 0) { j.d.next = 10 + Math.random() * 8; const tgt = V(p.x + (Math.random() - 0.5) * 8, 0, p.z + (Math.random() - 0.5) * 8); const st = V(0, 0.5, -0.5), v = tgt.clone().sub(st).setY(0); const L = v.length(); v.normalize().multiplyScalar(Math.min(28, 6 + L * 0.35)); v.y = 1.5; const b = this.spawnBall(st, v, 'job'); b.job = true; if (H.sound.hit) H.sound.hit('foul', 0.5); this.say('ファウル! 球が転がってくる'); }
      for (const b of this.balls) if (b.job && !b.got && b.sim.state !== 'fly' && b.sim.p.distanceTo(p) < 1.6) { b.got = true; this.group.remove(b.mesh); this.balls.splice(this.balls.indexOf(b), 1); this.jobGain(300, 'ボールを拾った'); break; }
    }
    if (j.k === 'clean') {
      info = `袋 ${j.d.bag.length}/6`;
      if (j.d.trash.length < 8 && (j.d.cool = (j.d.cool || 0) - dt) <= 0) {
        j.d.cool = 2; const Wk = this.walkers(), nodes = Wk && Wk.nodes ? Wk.nodes.filter((n) => Math.abs(n.y - p.y) < 4 && Math.hypot(n.x - p.x, n.z - p.z) < 25 && Math.hypot(n.x - p.x, n.z - p.z) > 4) : [];
        if (nodes.length) { const n = nodes[Math.floor(Math.random() * nodes.length)], type = Math.random() < 0.5 ? 'burn' : 'plastic';
          const m = type === 'burn' ? new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: 0xf2efe6 })) : new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x9fd0f0, transparent: true, opacity: 0.8 }));
          m.position.set(n.x + (Math.random() - 0.5) * 0.6, n.y + 0.04, n.z + (Math.random() - 0.5) * 0.6); m.rotation.set(type === 'plastic' ? Math.PI / 2 : 0, Math.random() * 6, 0); this.group.add(m); j.d.trash.push({ p: m.position.clone(), m, type }); }
      }
    }
    if (j.k === 'guide') {
      const g = j.d.guest;
      if (!g) {
        const Wk = this.walkers(), nodes = Wk && Wk.nodes ? Wk.nodes.filter((n) => n.kind === 'concourse' && Math.abs(n.y - p.y) < 3 && Math.hypot(n.x - p.x, n.z - p.z) > 6 && Math.hypot(n.x - p.x, n.z - p.z) < 14) : [];
        const n = nodes.length ? nodes[Math.floor(Math.random() * nodes.length)] : { x: p.x + 4, y: p.y, z: p.z + 4 };
        const a = new Athlete({ plain: true, jersey: 0xe39a1e, pants: 0x3a4a5a, cap: 0xe39a1e, sock: 0x3a4a5a, under: 0xe39a1e }, { number: '', glove: false }); a.root.position.set(n.x, n.y, n.z); a.set('stand'); this.group.add(a.root);
        const mk = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: 0x2fb5ff })); mk.position.y = 2.3; a.root.add(mk);
        const kinds = this.ticketKinds(), sec = kinds[Math.floor(Math.random() * kinds.length)];
        j.d.guest = { a, mk, sec: sec.k, secName: sec.name, follow: false };
      } else {
        g.mk.position.y = 2.3 + Math.sin(this.t * 4) * 0.1;
        const q = g.a.root.position, d = Math.hypot(p.x - q.x, p.z - q.z);
        if (g.follow && d > 1.8) { const v = V(p.x - q.x, 0, p.z - q.z).normalize(); const sp = Math.min(5, d * 1.5); q.addScaledVector(v, sp * dt); const gy = H.groundAt(q.x, q.z, Math.max(q.y, p.y) + 1.5, 4 + Math.abs(p.y - q.y)); if (gy != null && Math.abs(gy - p.y) < Math.abs(q.y - p.y) + 0.6) q.y = gy; if (Math.abs(q.y - p.y) > 3) q.set(p.x - v.x * 1.8, p.y, p.z - v.z * 1.8); /* 段を上り下りできない時は自分のすぐ後ろへ */ g.a.root.rotation.y = Math.atan2(-v.x, -v.z); g.a.set('run', { speed: Math.min(1, sp / 6), v: sp }); if (d > 15) q.set(p.x - v.x * 1.8, p.y, p.z - v.z * 1.8); }
        else g.a.set('stand');
        if (g.follow) { const t = this.sectionPoint(g.sec, q); if (t && Math.hypot(t.x - q.x, t.z - q.z) < 5) { this.group.remove(g.a.root); j.d.guest = null; this.jobGain(800, `${g.secName}まで案内した`); } }
      }
      info = j.d.guest ? (j.d.guest.follow ? `${j.d.guest.secName}へ案内中` : 'お客さん(? の印)を探す') : '';
    }
    if (j.k === 'shop' && this.shopEl) { const st = this.shopEl.querySelector('.st'); if (st) st.textContent = `渡した ${j.n} ・ 残り ${left} 秒`; info = `渡した ${j.n}`; }
    if (j.k === 'cheer') info = `応援 ${j.n} 回`;
    if (j.k === 'ground') info = this.drag ? `${this.drag.phase === 'water' ? '水まき' : '整備'} ${Math.round((this.dragFrac || 0) * 100)}%` : '整備の車に乗る';
    this.jobInfo = `${j.def.name} ・ 残り ${mm} ・ ${info} ・ ${this.noPrice ? '' : '+' + yen(j.earned)}`;
  }
  sectionPoint(k, near) {
    if (!this.secPts) { const S = this.h.seats, pts = {}; for (let i = 0; i < S.n; i += 7) { const kk = this.sectionOf(S.x[i], S.z[i]); (pts[kk] = pts[kk] || []).push(V(S.x[i], S.y[i], S.z[i])); } this.secPts = pts; }
    const L = this.secPts[k] || []; let best = null, bd = 1e9; for (const q of L) { const d = q.distanceToSquared(near); if (d < bd) { bd = d; best = q; } } return best;
  }

  // ---------------------------------------------------------------- 列車(汽笛ヶ原 R20〜。模型の作業者 A が 1 両ずつの形 RAIL_Train_* と places.json の rail_paths を用意)
  // 止まっている所から出て線の終わりまで走り、線の始めから入ってきて元の所に止まる。2〜3 分に 1 回。車両は形の真ん中から線の上の位置 s を出し、
  // 新しい位置 = 線の s+Δ の位置と向き × (元の s の位置と向き)の逆 × 元の形、で動かす(形の原点がどこでも合う)
  setupTrains() {
    if (this.trains !== undefined) return;
    this.trains = null;
    const P = window.__app && window.__app.places, rp = P && P.rail_paths; if (!rp || !rp.paths) return;
    const list = [];
    for (const path of rp.paths) {
      const pts = (path.pts || []).map((q) => V(q[0], q[1], q[2])); if (pts.length < 3) continue;
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const cars = [];
      for (const name of path.cars || []) {
        const o = this.scene.getObjectByName(name); if (!o) continue;
        const c = new THREE.Box3().setFromObject(o).getCenter(V());
        let bi = 0, bd = 1e9; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i].x - c.x, pts[i].z - c.z); if (d < bd) { bd = d; bi = i; } }
        o.updateMatrix();
        cars.push({ o, s0: cum[bi], m0: o.matrix.clone() });
      }
      if (!cars.length) continue;
      const tr = { name: path.name, kind: path.kind, pts, cum, len: cum[cum.length - 1], cars, d: 0, v: 0, state: 'stop',
        wait: 40 + Math.random() * 40 + (path.kind === 'local' ? 30 : 0), vmax: path.kind === 'highspeed' ? 30 : 13 };
      tr.sMin = Math.min(...cars.map((c) => c.s0)) - (path.car_len || 20); tr.sMax = Math.max(...cars.map((c) => c.s0)) + (path.car_len || 20);
      list.push(tr);
    }
    this.trains = list.length ? list : null;
  }
  // 線の s での位置と向き(線の外は、端の向きのまま伸ばす)
  railFrame(tr, s, outM) {
    const { pts, cum, len } = tr; let i = 1;
    const ss = Math.max(0, Math.min(len, s));
    let lo = 1, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < ss) lo = m + 1; else hi = m; } i = lo;
    const a = pts[i - 1], b = pts[i], seg = Math.max(1e-6, cum[i] - cum[i - 1]), k = (ss - cum[i - 1]) / seg;
    const dir = V().subVectors(b, a).normalize(), pos = a.clone().lerp(b, k).addScaledVector(dir, s - ss);
    return outM.makeRotationY(Math.atan2(dir.x, dir.z)).setPosition(pos);
  }
  updateTrains(dt) {
    if (this.trains === undefined) this.setupTrains();
    if (!this.trains) return;
    const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
    for (const tr of this.trains) {
      if (tr.state === 'stop') { tr.wait -= dt; if (tr.wait <= 0) { tr.state = 'out'; this.trainSound(tr); } }
      else if (tr.state === 'out') {   // 出発して終わりの先へ
        tr.v = Math.min(tr.vmax, tr.v + 1.2 * dt); tr.d += tr.v * dt;
        if (tr.sMin + tr.d > tr.len + 40) { tr.state = 'in'; tr.d = -(tr.sMax + 40); tr.wait2 = 8 + Math.random() * 10; }
      } else if (tr.state === 'in') {   // しばらくして始めの手前から入ってきて、元の所(Δ=0)に止まる
        if (tr.wait2 > 0) { tr.wait2 -= dt; continue; }
        if (!tr.inSound) { tr.inSound = true; this.trainSound(tr); }
        const left = -tr.d, stopV = Math.sqrt(2 * 0.9 * Math.max(0, left));
        tr.v = Math.min(tr.vmax, stopV, tr.v + 1.2 * dt); tr.v = Math.max(tr.v, 0.6); tr.d = Math.min(0, tr.d + tr.v * dt);
        if (tr.d >= 0) { tr.state = 'stop'; tr.v = 0; tr.inSound = false; tr.wait = 100 + Math.random() * 60; }
      }
      for (const c of tr.cars) {
        const s1 = c.s0 + tr.d, vis = s1 > -15 && s1 < tr.len + 15;
        c.o.visible = vis; if (!vis) continue;
        this.railFrame(tr, c.s0, mA).invert(); this.railFrame(tr, s1, mB);
        c.o.matrixAutoUpdate = false; c.o.matrix.copy(mB).multiply(mA).multiply(c.m0); c.o.matrixWorldNeedsUpdate = true;
      }
    }
  }
  // 列車の音(Freesound「Train upon us.wav」markedit、CC0、22 秒)。近い車両ほど大きく
  async trainSound(tr) {
    const S = this.h.sound, u = 'audio/amb/train_pass.mp3'; if (!S || !S.ctx || !S.ready) return;
    const c = this.h.camera.position; let dmin = 1e9; for (const q of tr.pts) dmin = Math.min(dmin, Math.hypot(q.x - c.x, q.z - c.z));
    const g = Math.max(0, Math.min(0.9, 60 / (60 + dmin))); if (g < 0.08) return;
    try { if (!S.buf[u]) { const ab = await (await fetch(u)).arrayBuffer(); S.buf[u] = await S.ctx.decodeAudioData(ab); } S.play(u, { gain: g, bus: S.ambBus }); } catch (e) { /* 音なしでも走る */ }
  }
  // 名所: 次の列車を見送る(線路の見える所へ行き、すぐ次の列車を出す)
  seeTrain() {
    const tr = this.trains && this.trains[0]; if (!tr) return;
    const g = this.sights().find((x) => /線路/.test(x.name));
    if (g) this.goSight(g);
    this.trains.forEach((t, i) => { if (t.state === 'stop') t.wait = Math.min(t.wait, 3 + i * 4); });   // 高架と地上の両方を続けて出す
    this.say('列車を見送る', 'まもなく列車が通ります');
  }

  // ---------------------------------------------------------------- 花火の音(Freesound「Fireworks display 2」waxsocks、CC0。13 秒を切り出し)
  async fireworksSound() {
    const S = this.h.sound, u = 'audio/amb/fireworks.mp3'; if (!S || !S.ctx) return;
    try { if (!S.buf[u]) { const ab = await (await fetch(u)).arrayBuffer(); S.buf[u] = await S.ctx.decodeAudioData(ab); } S.play(u, { gain: 0.9, bus: S.ambBus }); } catch (e) { /* 音なしでも花火は出す */ }
  }

  // ---------------------------------------------------------------- 乗り物
  makeVehicle(kind, pos, yaw) {
    if (kind === 'bike' || kind === 'kick') return this.makeSmallRide(kind, pos, yaw);
    const g = new THREE.Group();
    const M = (c, r = 0.5, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    const A = this.assets || {};
    let seat;
    if (kind === 'tractor') {
      // 整備の車: 小さなトラクター(Kenney Car Kit tractor、CC0)。前は模型の +Z → こちらの前 -Z へ回す
      if (A.tractor) { const m = this.prep(A.tractor.clone()); m.scale.setScalar(1.25); m.rotation.y = Math.PI; g.add(m); }
      seat = V(0, 1.02, 0.3);
      // 後ろに引く整地の網(鉄の目の網を 2 本の鎖で引く)
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#fff'; x.lineWidth = 5;
      for (let k = 0; k <= 128; k += 16) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 128); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(128, k); x.stroke(); }
      const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(9, 4);
      const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.0), new THREE.MeshStandardMaterial({ color: 0x45484e, alphaMap: tex, alphaTest: 0.5, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }));
      mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.03, 2.35); g.add(mat);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8), new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.7, roughness: 0.4 })); pipe.rotation.z = Math.PI / 2; pipe.position.set(0, 0.05, 1.85); pipe.castShadow = true; g.add(pipe);
      const chainM = new THREE.LineBasicMaterial({ color: 0x2a2c30 });
      for (const sx of [-1, 1]) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(sx * 1.1, 0.05, 1.85), V(sx * 0.15, 0.45, 1.3)]), chainM));
    } else {
      // カート: ゴルフカート(Eric Wilson「Golf cart」Poly Pizza、CC-BY 3.0)。前は模型の -X(撮って確かめた)
      if (A.cart) { const m = this.prep(A.cart.clone()); m.rotation.y = -Math.PI / 2; m.position.set(0, 0.86, 0.21); g.add(m); }
      seat = V(-0.28, 0.74, 0.62);
    }
    // 運転する自分(選手の体。しゃがむ形で座席に。乗った時に作る)
    const drv = new THREE.Group(); drv.position.copy(seat); drv.visible = false; g.add(drv);
    g.position.copy(pos); g.rotation.y = yaw;
    this.group.add(g);
    return { kind, g, drv, yaw, speed: 0, home: { pos: pos.clone(), yaw }, name: kind === 'tractor' ? '整備の車' : 'カート' };
  }
  // 自転車・キックボード(簡単な形を組む: 細い管の枠・輪のタイヤ・ハンドル・サドル/板)
  makeSmallRide(kind, pos, yaw) {
    const g = new THREE.Group(), M = (c, r = 0.5, m = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const tube = (a, b, rad, mat) => { const d = V().subVectors(b, a), L = d.length(); const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, L, 8), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.castShadow = true; g.add(m); return m; };
    const tire = M(0x1c1c1e, 0.9, 0), frame = M(kind === 'bike' ? 0x2f72b8 : 0xe8463a, 0.35, 0.5), steel = M(0xb8bec6, 0.3, 0.8);
    let seat;
    if (kind === 'bike') {
      for (const z of [-0.55, 0.55]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 24), tire); w.rotation.y = Math.PI / 2; w.position.set(0, 0.36, z); w.castShadow = true; g.add(w); tube(V(0, 0.36, z - 0.3), V(0, 0.36, z + 0.3), 0.01, steel); }
      const bb = V(0, 0.34, 0), st = V(0, 0.82, 0.18), hd = V(0, 0.88, -0.42);
      tube(V(0, 0.36, 0.55), bb, 0.022, frame); tube(bb, st, 0.024, frame); tube(st, hd, 0.024, frame); tube(bb, hd, 0.026, frame); tube(hd, V(0, 0.36, -0.55), 0.02, frame); tube(st, V(0, 0.36, 0.55), 0.018, frame);
      tube(hd, V(0, 1.0, -0.48), 0.02, steel); tube(V(-0.28, 1.0, -0.48), V(0.28, 1.0, -0.48), 0.018, steel);
      const sd = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.26), M(0x22252b, 0.8)); sd.position.set(0, 0.88, 0.2); g.add(sd);
      seat = V(0, 0.9, 0.2);
    } else {
      for (const z of [-0.38, 0.38]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), tire); w.rotation.z = Math.PI / 2; w.position.set(0, 0.08, z); g.add(w); }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.72), M(0x2b2f36, 0.8)); deck.position.set(0, 0.13, 0); deck.castShadow = true; g.add(deck);
      tube(V(0, 0.13, -0.38), V(0, 0.98, -0.42), 0.022, frame); tube(V(-0.22, 0.98, -0.42), V(0.22, 0.98, -0.42), 0.018, steel);
      seat = V(0, 0.15, 0.05);
    }
    const drv = new THREE.Group(); drv.position.copy(seat); drv.visible = false; g.add(drv);
    g.position.copy(pos); g.rotation.y = yaw; this.group.add(g);
    return { kind, g, drv, yaw, speed: 0, home: { pos: pos.clone(), yaw }, name: RIDES[kind].name, small: true };
  }
  enterVehicle(v) {
    if (RIDES[v.kind] && !this.owned['ride_' + v.kind]) {
      this.confirmBuy(`${RIDES[v.kind].name}(1 回乗る)`, RIDES[v.kind].price, () => { this.closeSheet(); this.owned['ride_' + v.kind] = 1; this.enterVehicle(v); });
      return;
    }
    if (RIDES[v.kind]) delete this.owned['ride_' + v.kind];
    this.drop(true);
    this.drive = v; v.speed = 0; v.drv.visible = true;
    this.seatDriver(v);
    this.h.setMode('drive'); this.h.setCamOverride(true);
    this.h.player.yaw = v.yaw; this.h.player.pitch = -0.25;
    if (v.kind === 'tractor') this.startDrag();
    this.say(`${v.name}に乗った`, this.h.IS_TOUCH ? 'スティックで走る ・ 緑のボタンで降りる' : 'W/S 前後 ・ A/D 曲がる ・ E で降りる');
  }
  seatDriver(v) {
    const me = this.h.me();
    if (!v.body) { v.body = new Athlete({ ...(me ? me.kit : {}), side: undefined, plain: true, jersey: (me && me.kit.jersey) || 0xeceef2, pants: (me && me.kit.pants) || 0xeceef2 }, { number: '' }); v.drv.add(v.body.root); }
    if (me) { v.body.kit = { ...me.kit }; v.body.dress && v.body.dress(); }
    if (v.kind === 'kick') { v.body.root.position.set(0, 0, 0); v.body.set('stand'); } else if (v.kind === 'bike') { v.body.root.position.set(0, -0.55, 0.05); v.body.set('crouch'); } else { v.body.root.position.set(0, -0.5, 0); v.body.set('crouch'); }
    v.body.root.rotation.y = 0;
  }
  exitVehicle() {
    const v = this.drive; if (!v) return;
    this.drive = null; v.drv.visible = false; v.speed = 0;
    const side = V(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    const P = v.g.position;
    let x = P.x - side.x * 1.6, z = P.z - side.z * 1.6;
    if (this.blocked(P, V(-side.x, 0, -side.z), 1.8)) { x = P.x + side.x * 1.6; z = P.z + side.z * 1.6; }
    this.h.setMode('walk'); this.h.setCamOverride(false);
    this.h.placeAt(x, z, x - Math.sin(v.yaw) * 10, z - Math.cos(v.yaw) * 10, 1.4, P.y + 2);
    if (this.drag) this.endDrag(false);
  }
  blocked(P, dir, len) {
    const bvh = this.h.world.bvh, ray = new THREE.Ray();
    for (const hy of [0.45, 1.1]) { ray.origin.set(P.x, P.y + hy, P.z); ray.direction.copy(dir); const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, len); if (hit) return hit; }
    return null;
  }
  updateDrive(dt) {
    const v = this.drive, inp = this.h.input, P = v.g.position;
    const max = { tractor: 6.5, cart: 9.5, bike: 7.5, kick: 5 }[v.kind] || 6;
    const want = inp.f * max * (inp.f < 0 ? 0.45 : 1);
    v.speed += THREE.MathUtils.clamp(want - v.speed, -9 * dt, 4.5 * dt);
    const turn = -inp.r * 1.25 * THREE.MathUtils.clamp(Math.abs(v.speed) / 3, 0, 1) * Math.sign(v.speed || 1);
    v.yaw += turn * dt;
    const fwd = V(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
    const step = v.speed * dt;
    if (Math.abs(step) > 1e-5) {
      const dir = fwd.clone().multiplyScalar(Math.sign(step));
      // 前の角と真ん中の 3 本で壁・柵を見る(壁を抜けない)
      const side = V(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      let hit = false;
      const half = v.small ? 0.25 : 0.55, reach = v.small ? 0.9 : 1.35;
      for (const o of [-half, 0, half]) { const q = P.clone().addScaledVector(side, o); if (this.blocked(q, dir, reach + Math.abs(step))) { hit = true; break; } }
      const nx = P.x + fwd.x * step, nz = P.z + fwd.z * step;
      const g = hit ? null : this.h.groundAt(nx + dir.x * 1.2, nz + dir.z * 1.2, P.y + 1.0, 2.5);
      const g0 = hit ? null : this.h.groundAt(nx, nz, P.y + 1.0, 2.5);
      // 段差(0.3 m より上り下りが大きい所)・床の無い所・グラウンドとまわりの外(高さ -0.6〜0.8 の外)へは行かない(落ちない)
      if (hit || g == null || g0 == null || Math.abs(g - P.y) > 0.3 || Math.abs(g0 - P.y) > 0.25 || (v.kind === 'tractor' && (g0 < -0.6 || g0 > 0.8))) {   // 整備の車だけグラウンドの高さの外へ出ない
        if (Math.abs(v.speed) > 2 && this.h.sound.sfx) this.h.sound.sfx('base_step', { gain: 0.3, rate: 0.6 });
        v.speed = -v.speed * 0.2;
      } else { P.x = nx; P.z = nz; P.y += (g0 - P.y) * Math.min(1, dt * 12); }
    }
    v.g.rotation.y = v.yaw;
    this.h.player.pos.set(P.x, P.y + 0.6, P.z);
    // カメラの向きは、見回していなければ車の後ろへ戻る
    if (this.h.lookIdle() > 1.2 && Math.abs(v.speed) > 0.5) { let d = v.yaw - this.h.player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.h.player.yaw += d * Math.min(1, dt * 2.5); }
    if (this.drag) this.paintDrag(v);
  }
  camDrive() {
    const v = this.drive, P = v.g.position, c = this.h.camera;
    const yaw = this.h.player.yaw, pitch = THREE.MathUtils.clamp(this.h.player.pitch, -0.9, 0.3);
    const back = V(Math.sin(yaw), 0, Math.cos(yaw));
    const dist = this.drive.kind === 'bike' || this.drive.kind === 'kick' ? 4.2 : 6.5;
    const want = V(P.x + back.x * dist * Math.cos(pitch), P.y + 2.4 - Math.sin(pitch) * dist, P.z + back.z * dist * Math.cos(pitch));
    // カメラが壁・席の中に入らない
    const from = V(P.x, P.y + 2.0, P.z), d = want.clone().sub(from), L = d.length(); d.normalize();
    const ray = new THREE.Ray(from, d), hit = this.h.world.bvh.raycastFirst(ray, THREE.DoubleSide, 0, L);
    if (hit) want.copy(from).addScaledVector(d, Math.max(0.8, hit.distance - 0.3));
    c.position.copy(want); c.lookAt(P.x, P.y + 1.4, P.z);
    if (Math.abs(c.fov - 62) > 0.01) { c.fov = 62; c.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- 整備(トンボ掛け): 内野の土を引いて回る。土の無い球場は内野の芝を刈る
  dragCells() {
    if (this.cells) return this.cells;
    const H = this.h, cells = new Map(); let soil = 0;
    for (let x = -40; x <= 40; x++) for (let z = -52; z <= 6; z++) {
      const s = H.surfaceAt(x + 0.5, z + 0.5); if (s === 's') soil++;
    }
    const useSoil = soil > 150;
    for (let x = -40; x <= 40; x++) for (let z = -52; z <= 6; z++) {
      const cx = x + 0.5, cz = z + 0.5;
      const ok = useSoil ? H.surfaceAt(cx, cz) === 's' : Math.hypot(cx, cz + 19.4) < 27 && cz < 1;
      if (!ok) continue;
      const g = H.groundAt(cx, cz, 2, 4); if (g == null || Math.abs(g) > 0.35) continue;
      if (Math.hypot(cx, cz + 18.4) < 2.9) continue;   // マウンドは除く
      cells.set(`${x},${z}`, 0);
    }
    this.cells = cells; this.cellSoil = useSoil;
    return cells;
  }
  startDrag() {
    if (this.dragDoneT != null && this.t - this.dragDoneT < 120) { this.say('グラウンドはきれいです', '少したつとまた整備できます'); return; }
    const cells = this.dragCells(); if (cells.size < 40) return;
    for (const k of cells.keys()) cells.set(k, 0);
    if (!this.dragTex) {
      const c = document.createElement('canvas'); c.width = 640; c.height = 464;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 58), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.rotation.x = -Math.PI / 2; m.position.set(0, 0.03, -23); m.renderOrder = 1; this.group.add(m);
      this.dragTex = { c, g: c.getContext('2d'), tex, m };
    }
    const D = this.dragTex; D.g.clearRect(0, 0, 640, 464); D.tex.needsUpdate = true; D.m.visible = true;
    this.drag = { n: 0, last: null, upT: 0 };
    this.say(this.cellSoil ? '整備の手伝い: 内野の土をならそう' : '整備の手伝い: 内野の芝を刈ろう', '8 割を超えるとお礼がもらえます');
  }
  paintDrag(v) {
    const D = this.dragTex, dr = this.drag, cells = this.cells;
    const back = V(Math.sin(v.yaw), 0, Math.cos(v.yaw)), side = V(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    const P = v.g.position, c = P.clone().addScaledVector(back, 2.35);
    if (Math.abs(v.speed) > 0.3) {
      for (let o = -1.2; o <= 1.2; o += 0.6) {
        const q = c.clone().addScaledVector(side, o), k = `${Math.floor(q.x)},${Math.floor(q.z)}`;
        const want = dr.phase === 'water' ? 1 : 0;   // 水まきは、ならした(1)ますを 2 へ
        if (cells.has(k) && cells.get(k) === want) { cells.set(k, want + 1); if (dr.phase === 'water') dr.nw++; else dr.n++; }
      }
      const px = (x) => (x + 40) * 8, pz = (z) => (z + 52) * 8;
      if (dr.last) {
        // 色は不透明で描き、板の opacity(0.2)で薄く見せる(重ねて描いても濃くならない)。土・芝のますの中だけ
        const g = D.g; g.lineCap = 'round';
        if (!this.cellClip) { this.cellClip = new Path2D(); for (const k of cells.keys()) { const [x, z] = k.split(',').map(Number); this.cellClip.rect((x + 40) * 8, (z + 52) * 8, 8.5, 8.5); } }
        g.save(); g.clip(this.cellClip);
        if (dr.phase === 'water') {
          g.strokeStyle = this.cellSoil ? '#24130a' : '#1d4a1a'; g.lineWidth = 3.0 * 8;   // 水をまいた土・芝はもう一段濃く
          g.beginPath(); g.moveTo(px(dr.last.x), pz(dr.last.z)); g.lineTo(px(c.x), pz(c.z)); g.stroke();
        } else {
          g.strokeStyle = this.cellSoil ? '#4a2c18' : '#2c5a26'; g.lineWidth = 2.3 * 8;   // ならした土は少し濃く湿った色、刈った芝は少し濃い帯
          g.beginPath(); g.moveTo(px(dr.last.x), pz(dr.last.z)); g.lineTo(px(c.x), pz(c.z)); g.stroke();
          g.strokeStyle = this.cellSoil ? '#8a6446' : '#6fae5e'; g.lineWidth = 1.2;   // トンボの細い筋
          for (let o = -1.05; o <= 1.05; o += 0.15) { const a = dr.last.clone().addScaledVector(side, o), b = c.clone().addScaledVector(side, o); g.beginPath(); g.moveTo(px(a.x), pz(a.z)); g.lineTo(px(b.x), pz(b.z)); g.stroke(); }
        }
        g.restore();
      }
      dr.last = c.clone();
      // 塗った所の外(土・芝の外)は消す: 毎回ではなく時々、土の無いますの上を消す
      dr.upT += 1;
      if (dr.upT % 8 === 0) D.tex.needsUpdate = true;
    }
    const frac = dr.n / cells.size;
    this.dragFrac = dr.phase === 'water' ? dr.nw / Math.max(1, dr.n) : frac;
    if (frac >= 0.8 && !dr.done) {
      dr.done = true; this.dragDoneT = this.t; this.earn(EARN.drag, this.cellSoil ? '整備のお礼(内野の土をならした)' : '整備のお礼(内野の芝を刈った)'); if (this.h.sound.crowd) this.h.sound.crowd('applause', 0.4);
      // 続けて水まき(散水): ならした所の 7 割に水をまくと、もう一度お礼
      dr.phase = 'water'; dr.nw = 0; dr.last = null; this.spray(v, true);
      setTimeout(() => this.say('次は水まき', 'ならした所をもう一度まわると水をまきます'), 1600);
    } else if (dr.phase === 'water' && !dr.wdone && dr.nw / Math.max(1, dr.n) >= 0.7) {
      dr.wdone = true; this.spray(v, false); this.earn(EARN.water, '水まきのお礼'); if (this.h.sound.crowd) this.h.sound.crowd('applause', 0.3);
    }
    if (this.sprayPts) this.updateSpray(v);
  }
  endDrag() { if (this.dragTex) this.dragTex.tex.needsUpdate = true; this.drag = null; if (this.drive) this.spray(this.drive, false); }
  // 散水の水しぶき(車の後ろの点の粒。光源は使わない)
  spray(v, on) {
    if (!on) { if (this.sprayPts) { this.sprayPts.parent && this.sprayPts.parent.remove(this.sprayPts); this.sprayPts = null; } return; }
    if (this.sprayPts) return;
    const N = 90, pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.sprayPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8ecff, size: 0.06, transparent: true, opacity: 0.75, depthWrite: false }));
    this.sprayPts.frustumCulled = false; this.sprayT = new Float32Array(N).map(() => Math.random()); v.g.add(this.sprayPts);
  }
  updateSpray(v) {
    const P = this.sprayPts.geometry.attributes.position, T = this.sprayT, on = Math.abs(v.speed) > 0.3;
    this.sprayPts.visible = on;
    for (let i = 0; i < T.length; i++) {
      T[i] += 0.035; if (T[i] > 1) T[i] -= 1;
      const t = T[i], side = ((i % 9) / 8 - 0.5) * 2.4;
      P.array[i * 3] = side * (1 + t * 0.3); P.array[i * 3 + 1] = 0.9 - t * 0.9 + Math.sin(t * Math.PI) * 0.35; P.array[i * 3 + 2] = 1.5 + t * 1.4;
    }
    P.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 売店・売り子・人
  walkers() { const w = this.h.watch(); return w && w.walkers; }
  nearStall() {
    const W = this.walkers() || { stalls: [] }; if (!W.stalls) W.stalls = [];
    const p = this.h.player.pos; let best = null, bd = 3.2;
    if (this.mshops === undefined) this.scanModelShops();
    for (const s of W.stalls.concat(this.wagons || [], this.mshops || [], this.outStores || [])) {
      if (Math.abs(s.y - p.y) > 1.5) continue;
      const fx = s.x + (s.fx || 0) * 1.2, fz = s.z + (s.fz || 0) * 1.2;
      const d = Math.min(Math.hypot(fx - p.x, fz - p.z), Math.hypot(s.x - p.x, s.z - p.z));
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  nearAgent(kind, r = 1.8) {
    const W = this.walkers(); if (!W || !W.agents || !W.group.visible) return null;
    const p = this.h.player.pos; let best = null, bd = r;
    for (const a of W.agents) {
      if (kind && a.kind !== kind) continue;
      if (a.kind === 'seat' && a.state === 'seated') continue;
      if (Math.abs(a.pos.y - p.y) > 1.2) continue;
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  stallMenu(s) {
    if (s.kind === '売店') return { title: '売店', ids: ['yakisoba', 'karaage', 'hotdog', 'curry', 'bento', 'onigiri', 'ice', 'beer', 'juice', 'tea'] };
    if (s.kind) return { title: s.kind === '自動販売機' ? '自動販売機' : `${s.kind}の店`, ids: MENUS[s.kind] || MENUS['やきそば'] };
    // 模型にもとからある売店は、看板の品と walkers の名前が合わないので「売店」の広い品書きにする
    if (s.model) return { title: '売店', ids: ['yakisoba', 'karaage', 'hotdog', 'onigiri', 'beer', 'juice', 'tea', 'kakigori'] };
    const name = s.info && s.info.name || '売店';
    return { title: s.wagon ? '移動販売のワゴン' : name + 'の店', ids: MENUS[name] || ['onigiri', 'tea', 'juice'] };
  }
  // 模型の店を探す: 店の名前の看板・カウンター・店の前の板・自販機の材質の三角の真ん中を 5 m の目に集め、1 つの目 = 1 店。
  // 種類は、その目と隣の目にある材質の名前から(ビールの注ぎ口 → ビール、グッズの棚 → グッズ、ケース・甘い → 甘い物、自販機 → 自動販売機、ほかは食べ物を順に)
  scanModelShops() {
    this.mshops = [];
    const RE = /shop_name_\d+|shop_counter|counter_black|kiosk|conc_counter|shop_front|shopsigns|shop_fascia|shop_register|vending|vend_\d/i;
    const RE2 = /beer|goods|case_glass|sweet|cream|ice|ramen|curry|bento|cooler|kitchen|noren|menu/i;   // 種類を見分けるだけの材質
    const cells = new Map(), tcells = new Map(), tmp = V(), A = V(), B = V(), C = V();
    this.scene.traverse((o) => {
      if (!o.isMesh || !o.material || o.isSkinnedMesh || o.isInstancedMesh) return;
      if (/^(freeplay|walkers|crowd)/.test((o.parent && o.parent.name) || '')) return;
      const mn = o.material.name || ''; const main = RE.test(mn); if (!main && !RE2.test(mn)) return;
      const g = o.geometry, P = g.attributes.position, I = g.index; if (!P) return;
      o.updateMatrixWorld(true);
      const nt = I ? I.count / 3 : P.count / 3, step = Math.max(1, Math.floor(nt / 300));
      for (let t = 0; t < nt; t += step) {
        const ia = I ? I.getX(t * 3) : t * 3, ib = I ? I.getX(t * 3 + 1) : t * 3 + 1, ic = I ? I.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(P, ia).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(P, ib).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(P, ic).applyMatrix4(o.matrixWorld);
        tmp.copy(A).add(B).add(C).multiplyScalar(1 / 3);
        const k = `${Math.floor(tmp.x / 5)},${Math.floor(tmp.z / 5)},${Math.floor(tmp.y / 3.5)}`;
        const M = main ? cells : tcells;
        let c = M.get(k); if (!c) { c = { sum: V(), n: 0, mats: new Set() }; M.set(k, c); }
        c.sum.add(tmp); c.n++; c.mats.add(mn);
      }
    });
    const H = this.h, bvh = H.world.bvh;
    for (const [k, c] of cells) {
      if (c.n < 3 || this.mshops.length >= 60) continue;
      const ctr = c.sum.multiplyScalar(1 / c.n);
      // 床(看板の下 0.5〜6 m)と、店の前(いちばん開けている向き)
      const fy = H.groundAt(ctr.x, ctr.z, ctr.y + 0.5, 6); if (fy == null) continue;
      let best = -1, fx = 0, fz = 1;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)); const h = bvh.raycastFirst(new THREE.Ray(V(ctr.x, fy + 1.2, ctr.z), d), THREE.DoubleSide, 0, 6); const L = h ? h.distance : 6; if (L > best) { best = L; fx = d.x; fz = d.z; } }
      if (best < 2.0) continue;
      if (!bvh.raycastFirst(new THREE.Ray(V(ctr.x, fy + 2.2, ctr.z), V(0, 1, 0)), THREE.DoubleSide, 0, 8)) continue;   // 屋根の無い所(客席の上など)は店にしない
      { const S = H.seats; let near = false; for (let i = 0; i < S.n && !near; i += 3) if (Math.abs(S.y[i] - fy) < 3 && Math.abs(S.x[i] - ctr.x) < 6 && Math.abs(S.z[i] - ctr.z) < 6) near = true; if (near) continue; }
      // まわり(この目と隣の目)の材質から種類
      const [cx, cz, cy] = k.split(',').map(Number), mats = new Set(c.mats);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const M of [cells, tcells]) { const q = M.get(`${cx + dx},${cz + dz},${cy}`); if (q) q.mats.forEach((m) => mats.add(m)); }
      const all = [...mats].join(' ');
      const kind = /beer|beertap/i.test(all) ? 'ビール' : /goods/i.test(all) ? 'グッズ' : /case_glass|sweet|cream|ice/i.test(all) ? '甘い物' : /ramen/i.test(all) ? 'ラーメン' : /curry/i.test(all) ? 'カレー' : /bento/i.test(all) ? 'お弁当'
        : (/vend/i.test(all) && !/shop|counter|kiosk/i.test(all)) ? '自動販売機' : '売店';   // 看板の字は読めないので、手がかりの無い店は広い品書きの「売店」(看板と品が食い違わないように)
      // 近くの店と重ねない
      if (this.mshops.some((m) => Math.hypot(m.x - ctr.x, m.z - ctr.z) < 7 && Math.abs(m.y - fy) < 2)) continue;   // 1 店の看板と台が隣の目にまたがっても 1 店
      this.mshops.push({ x: ctr.x, y: fy, z: ctr.z, fx, fz, kind, info: { name: kind }, model: true, mshop: true });
    }
  }
  openStall(s) { const m = this.stallMenu(s); this.stallCam(s); this.lastStall = s; this.menuFor(m.title, m.ids); }
  // 買った後: 店の正面 3.5 m へさがって店の方を向く(床があり、間に壁が無い時だけ)
  stepBack() {
    const s = this.lastStall; this.lastStall = null; if (!s) return;
    const H = this.h, fx = s.fx || 0, fz = s.fz || 1, x = s.x + fx * 3.5, z = s.z + fz * 3.5;
    const g = H.groundAt(x, z, s.y + 1.5, 3); if (g == null || Math.abs(g - s.y) > 0.5) return;
    if (this.blocked(V(s.x + fx * 1.2, s.y, s.z + fz * 1.2), V(fx, 0, fz), 2.4)) return;
    H.placeAt(x, z, s.x, s.z, s.y + 1.3, g + 1.5);
  }
  // 品書きの窓を開いている間は、店の正面 5 m・目の高さから店を見る(看板の目の前に寄らない)。間に壁があれば手前へ
  stallCam(s) {
    // 店の正面から ±60 度の中で、いちばん遠くまで引ける向き(5 m まで)から店を見る。壁があれば手前で止める
    const fx = s.fx || 0, fz = s.fz || 1, look = V(s.x, s.y + 1.3, s.z), bvh = this.h.world.bvh;
    let best = null, bl = -1;
    for (const da of [0, 0.5, -0.5, 1.0, -1.0]) {
      const c = Math.cos(da), sn = Math.sin(da), d = V(fx * c - fz * sn, 0.09, fx * sn + fz * c).normalize();
      const o = look.clone().addScaledVector(d, 0.6), hit = bvh.raycastFirst(new THREE.Ray(o, d), THREE.DoubleSide, 0, 4.4);
      const L = hit ? hit.distance + 0.6 - 0.3 : 5;
      if (L > bl + 0.4) { bl = L; best = d; }
    }
    this.sheetCam = { pos: look.clone().addScaledVector(best, Math.max(1.6, bl)), look };
  }
  // 売店の前のメニューの立て看板(ゲームの側で描く。?noprice=1 なら値段なし)。模型のメニューの板は menufix.js が値段を消す(別の仕組み)
  // 歩く人の売店が 0 の球場(観覧車の丘など)は、コンコースに移動販売のワゴン(Quaternius「Cart」CC0)を 2 台置く
  makeWagons(W) {
    if (this.wagons || !W.built || W.stalls.length || !this.assets || !this.assets.wagon) return;
    this.wagons = [];
    // 広く開けた所を選ぶ: コンコースの道の目(3 つに 1 つを見本に)から 8 方向の見通し(8 m まで)の合計が大きく、頭の上 3 m があいていて、前が 5 m 以上あいている所
    const conc = W.nodes.filter((n, i) => n.kind === 'concourse' && n.nb.length >= 6 && i % 3 === 0);
    if (!conc.length) return;
    const bvh = this.h.world.bvh, ray = new THREE.Ray(), scored = [];
    for (const n of conc) {
      ray.origin.set(n.x, n.y + 0.3, n.z); ray.direction.set(0, 1, 0); if (bvh.raycastFirst(ray, THREE.DoubleSide, 0, 3)) continue;
      let sum = 0, best = -1, fx = 0, fz = 1;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ray.origin.set(n.x, n.y + 1.0, n.z); ray.direction.set(Math.sin(a), 0, Math.cos(a)); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 8); const L = h ? h.distance : 8; sum += L; if (L > best) { best = L; fx = Math.sin(a); fz = Math.cos(a); } }
      if (best < 5 || sum < 34) continue;
      ray.origin.set(n.x, n.y + 1.0, n.z); ray.direction.set(-fx, 0, -fz); const hb = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 3); if (hb) continue;   // 店の人が立つ後ろ 3 m もあける
      scored.push({ n, sum, fx, fz });
    }
    scored.sort((a, b) => b.sum - a.sum);
    // 当たり判定の無い見た目だけの壁(杜ノ丘の部屋など)もあるので、上位 24 か所は描く形にも光線を当てて確かめ直す
    const vis = []; this.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && !/^(crowd|walkers|freeplay)/.test((o.parent && o.parent.name) || '') && !/crowd|ivy|sky|glow/i.test(o.name || '')) { const bb = new THREE.Box3().setFromObject(o); if (bb.isEmpty() || bb.getSize(V()).length() > 2000) return; vis.push({ o, bb }); } });
    const rc = new THREE.Raycaster(), sph = new THREE.Sphere();
    const checked = [];
    for (const c of scored.slice(0, 24)) {
      const n = c.n, near = vis.filter((m) => { sph.set(V(n.x, n.y + 1, n.z), 8.5); return m.bb.intersectsSphere(sph); }).map((m) => m.o);
      let sum = 0, best = -1, fx = 0, fz = 1, back = 9;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; rc.set(V(n.x, n.y + 1.0, n.z), V(Math.sin(a), 0, Math.cos(a))); rc.far = 8; const h = rc.intersectObjects(near, false)[0]; const L = h ? h.distance : 8; sum += L; if (L > best) { best = L; fx = Math.sin(a); fz = Math.cos(a); } }
      rc.set(V(n.x, n.y + 1.0, n.z), V(-fx, 0, -fz)); rc.far = 3; if (rc.intersectObjects(near, false)[0]) back = 0;
      if (best >= 5 && sum >= 30 && back > 0) checked.push({ n, sum, fx, fz });
    }
    if (checked.length) { scored.length = 0; scored.push(...checked.sort((a, b) => b.sum - a.sum)); }
    const pick = [];
    for (const c of scored) { if (pick.every((q) => Math.hypot(q.n.x - c.n.x, q.n.z - c.n.z) > 25)) pick.push(c); if (pick.length >= 2) break; }
    for (const c of pick) {
      const n = c.n, fx = c.fx, fz = c.fz;   // 前 = いちばん開いている向き
      const g = new THREE.Group(), m = this.prep(this.assets.wagon.clone());
      const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(V()), k = 2.2 / Math.max(sz.x, sz.z);
      m.scale.setScalar(k); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k); g.add(m);
      g.position.set(n.x - fx * 1.2, n.y, n.z - fz * 1.2); g.rotation.y = Math.atan2(fx, fz) + (sz.x > sz.z ? 0 : Math.PI / 2);
      this.group.add(g);
      // 店の人(ワゴンの後ろ 1 m、前を向いて立つ)
      const clerk = new Athlete({ plain: true, jersey: 0xf2f2ee, pants: 0x2b2f3a, cap: 0xc8323a, sock: 0x2b2f3a, under: 0xf2f2ee }, { number: '', glove: false });
      clerk.root.position.set(n.x - fx * 2.3, n.y, n.z - fz * 2.3); clerk.root.rotation.y = Math.atan2(-fx, -fz); clerk.set('stand'); this.group.add(clerk.root);
      this.wagons.push({ x: n.x - fx * 1.2, y: n.y, z: n.z - fz * 1.2, fx, fz, info: { name: 'ワゴン' }, wagon: true, g });
    }
  }
  priceBoards() {
    const W = this.walkers(); if (!W || !W.built || !W.stalls) return;
    this.makeWagons(W);
    const ST = W.stalls.concat(this.wagons || []);
    if (this.boardsN === ST.length && this.boardsW === W) return;
    if (this.boards) for (const b of this.boards) this.group.remove(b);
    this.boards = []; this.boardsN = ST.length; this.boardsW = W;
    const legM = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.8 });
    for (const s of ST) {
      const m = this.stallMenu(s), ids = m.ids.filter((id) => ITEMS[id]).slice(0, 5);
      const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d');
      g.fillStyle = '#16301f'; g.fillRect(0, 0, 256, 320); g.strokeStyle = '#c9a25a'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 312);
      g.fillStyle = '#ffe9a8'; g.font = '900 34px sans-serif'; g.textAlign = 'center'; g.fillText(m.title === '売店' ? 'メニュー' : s.wagon ? 'ワゴン' : m.title.replace('の店', ''), 128, 50);
      g.font = '700 25px sans-serif';
      ids.forEach((id, k) => { const y = 102 + k * 46; g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.fillText(ITEMS[id].name, 20, y); if (!this.noPrice) { g.textAlign = 'right'; g.fillStyle = '#ffd34a'; g.fillText(yen(ITEMS[id].price), 238, y); } });
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const board = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
      face.position.set(0, 0.95, 0); face.rotation.x = -0.12; board.add(face);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.82, 0.03), legM); back.position.set(0, 0.95, -0.03); back.rotation.x = -0.12; board.add(back);
      for (const x of [-0.28, 0.28]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 0.04), legM); l.position.set(x, 0.5, -0.06); board.add(l); }
      // 台の前 1.3 m・横 1.3 m(並ぶ列の横)の床に立てる。床が無ければ置かない
      const fx = s.fx || 0, fz = s.fz || 1, sx = -fz, sz = fx;
      let placed = false;
      for (const side of [1, -1]) {
        const x = s.x + fx * 1.3 + sx * 1.3 * side, z = s.z + fz * 1.3 + sz * 1.3 * side;
        const gy = this.h.groundAt(x, z, s.y + 1.2, 2.5);
        if (gy == null || Math.abs(gy - s.y) > 0.4) continue;
        if (this.blocked(V(x, gy - 0.2, z), V(-sx * side, 0, -sz * side), 0.2)) continue;
        board.position.set(x, gy, z); board.rotation.y = Math.atan2(fx, fz); placed = true; break;
      }
      if (!placed) continue;
      this.group.add(board); this.boards.push(board);
    }
  }
  menuFor(title, ids) {
    const rows = ids.map((id) => {
      if (id === 'cap' || id === 'uni') return { label: id === 'cap' ? '帽子を見る' : 'ユニフォームを見る', tag: '›', run: () => this.openWear(id) };
      const it = ITEMS[id];
      const have = it.keep && this.owned[id];
      return { icon: id, label: it.name, sub: have ? '(持っています)' : '', price: have ? 0 : it.price, tag: have ? '出す' : '',
        run: () => { if (have) { this.closeSheet(); this.hold(id); return; } this.confirmBuy(it.name, it.price, () => { this.closeSheet(); if (this.held && !it.keep) { this.bag[id] = (this.bag[id] || 0) + 1; lsSet('r4walk.fp.bag', this.bag); this.say(`${it.name} を袋に入れた`, '持ち物の窓から出せます'); return; } this.hold(id); this.stepBack(); if (it.keep) { this.owned[id] = 1; lsSet('r4walk.fp.owned', this.owned); } this.say(`${it.name} を受け取った`, this.useHint(id)); }); } };
    });
    this.sheet(title, rows, '値段はゲームの中のお金です。本物のお金はかかりません。');
  }
  useHint(id) {
    const u = ITEMS[id].use, k = this.h.IS_TOUCH ? '「使う」' : 'クリックか E';
    return { eat: `${k}で食べる`, drink: `${k}で飲む`, cheer: `${k}で応援`, wave: `${k}で回す`, release: `${k}で飛ばす`, throw: `${k}で投げる`, swing: `${k}で打つ` }[u] || '';
  }
  highFive(a) {
    this.anim = { kind: 'cheer', t: 0, dur: 0.5 };
    if (this.h.sound.sfx) this.h.sound.sfx('glove', { gain: 0.35, rate: 1.4 });
    a.look = 2; a.state = a.state === 'walk' ? 'walk' : a.state;
    if (this.coolOk('high5', 15)) this.earn(EARN.high5, 'ハイタッチ'); else this.say('ハイタッチ');
  }

  // ---------------------------------------------------------------- 操作盤(照明・屋根・花火)
  openPanel() {
    const H = this.h, night = H.timeKey() === 'night';
    const rows = [
      { label: night ? '照明を消す(昼の明るさへ)' : '照明を点ける(ナイターへ)', tag: '', run: () => { this.closeSheet(); H.setTime(night ? 'day' : 'night'); this.say(night ? '照明を消した' : '照明を点けた'); if (H.sound.crowd) H.sound.crowd('cheer', 0.2); } },
    ];
    if (H.roof.has()) rows.push({ label: H.roof.closed() ? '屋根を開ける' : '屋根を閉める', tag: '', run: () => { this.closeSheet(); H.roof.set(!H.roof.closed()); this.say(H.roof.closed() ? '屋根を閉めた' : '屋根を開けた'); if (H.sound.crowd) H.sound.crowd('chime'); } });
    rows.push({ label: 'スコアボードに字を出す', tag: '›', run: () => this.openBoardMsg() });
    rows.push({ label: '場内放送', tag: '›', run: () => this.openPA() });
    rows.push({ label: '花火を上げる', price: SHOWS.fireworks.price, run: () => this.confirmBuy('花火', SHOWS.fireworks.price, () => { this.closeSheet(); this.fireworks(); }) });
    this.sheet('操作盤', rows, H.roof.has() ? '' : 'この球場の屋根は動きません。');
  }

  // ---------------------------------------------------------------- スコアボードの字・場内放送(操作盤から)
  openBoardMsg() {
    const L = ['ようこそ球場へ', 'ナイスプレー!', 'がんばれ!', 'ホームラン!', 'ありがとう', 'お誕生日おめでとう', 'また来てね'];
    this.sheet('スコアボードに字を出す', L.map((t) => ({ label: t, tag: '', run: () => { this.closeSheet(); this.boardMsg(t); } })), '20 秒ほど出ます。');
  }
  boardMsg(t) {
    this.msg = { t, until: performance.now() + 20000 };
    this.patchBoard();
    if (this.h.sound.crowd) this.h.sound.crowd('chime');
    this.say('スコアボードに出した', t);
  }
  // scoreboard.js は書き換えず、state と描く関数を包む(字を出している間だけ上に大きな札を重ねる)
  patchBoard() {
    const sb = window.__app && window.__app.scoreboard; if (!sb || sb._fpPatched) return;
    sb._fpPatched = true; const fp = this;
    const st0 = sb.state.bind(sb);
    sb.state = function () { const s = st0(); if (fp.msg && performance.now() < fp.msg.until) s.fpMsg = fp.msg.t; return s; };
    const over = (g, W, H, st) => {
      if (!st.fpMsg) return;
      g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H);
      let size = Math.min(H * 0.55, W / Math.max(4, st.fpMsg.length) * 1.1);
      g.font = `900 ${size}px "Hiragino Sans","Yu Gothic UI","Meiryo",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd34a'; g.fillText(st.fpMsg, W / 2, H / 2);
    };
    for (const k of ['drawBoard', 'drawRibbon', 'drawVision']) { const f = sb[k]; if (typeof f !== 'function') continue; sb[k] = function (g, W, H, st) { f.call(this, g, W, H, st); over(g, W, H, st); }; }
    sb.key = null;
  }
  openPA() {
    const rows = [];
    for (let n = 1; n <= 9; n++) rows.push({ label: `「バッターは、${n}番。」`, tag: '', run: () => { this.closeSheet(); this.pa(`audio/pa/batter_${n}.mp3`); } });
    rows.push({ label: '「ファウルボールの行方には、十分ご注意ください。」', tag: '', run: () => { this.closeSheet(); this.pa('audio/pa/foul_caution.mp3'); } });
    this.sheet('場内放送', rows, '球場じゅうに流れます。');
  }
  pa(u) { const S = this.h.sound; if (S.paSay) { S.paSay(u, 0.2); this.say('場内放送を流した'); } }

  // ---------------------------------------------------------------- 花火・風船(光源は使わない。点の粒と簡単な形)
  fireworks() {
    this.fireworksSound();
    const n = 9; for (let i = 0; i < n; i++) this.fx.push({ kind: 'fw', t: -i * 0.7, p: V((Math.random() - 0.5) * 80, 70 + Math.random() * 30, -90 - Math.random() * 40), col: new THREE.Color().setHSL(Math.random(), 0.9, 0.6) });
    if (this.h.sound.crowd) { this.h.sound.crowd('big', 0.4); setTimeout(() => this.h.sound.crowd('applause', 0.5), 4000); }
    this.say('花火!', this.h.timeKey() === 'night' ? '' : '暗いともっときれいです');
  }
  launchBalloon(p) {
    const mesh = this.makeHeld('balloon'); mesh.position.copy(p); this.group.add(mesh);
    this.fx.push({ kind: 'bal', t: 0, mesh, v: V((Math.random() - 0.5) * 2, 16, (Math.random() - 0.5) * 2) });
  }
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt;
      if (f.kind === 'bal') {
        f.v.y -= 9 * dt * (f.t > 1.2 ? 1 : 0); f.mesh.position.addScaledVector(f.v, dt); f.mesh.rotation.z += dt * 8; f.mesh.rotation.x = Math.sin(f.t * 9) * 0.6;
        if (f.t > 6) { this.group.remove(f.mesh); this.fx.splice(i, 1); }
      } else if (f.kind === 'fw') {
        if (f.t < 0) continue;
        if (!f.pts) {
          const N = 220, pos = new Float32Array(N * 3), vel = [];
          for (let k = 0; k < N; k++) { const d = V(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(14 + Math.random() * 4); vel.push(d); pos.set([f.p.x, f.p.y, f.p.z], k * 3); }
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          const mat = new THREE.PointsMaterial({ color: f.col, size: 1.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
          f.pts = new THREE.Points(geo, mat); f.pts.frustumCulled = false; f.vel = vel; this.group.add(f.pts);
          if (this.h.sound.sfx) this.h.sound.sfx('bat_barrel', { gain: 0.25, rate: 0.5 });
        }
        const P = f.pts.geometry.attributes.position;
        for (let k = 0; k < f.vel.length; k++) { const v = f.vel[k]; v.multiplyScalar(1 - 1.6 * dt); v.y -= 4 * dt; P.array[k * 3] += v.x * dt; P.array[k * 3 + 1] += v.y * dt; P.array[k * 3 + 2] += v.z * dt; }
        P.needsUpdate = true; f.pts.material.opacity = Math.max(0, 1 - f.t / 2.6);
        if (f.t > 2.6) { this.group.remove(f.pts); f.pts.geometry.dispose(); f.pts.material.dispose(); this.fx.splice(i, 1); }
      }
    }
  }

  // ---------------------------------------------------------------- その場で座る・寝転ぶ・すべり込む
  setRest(kind) {
    if (!kind) { if (this.rest) { this.rest = null; this.h.setMode('walk'); this.h.setCamOverride(false); } return; }
    if (this.h.mode !== 'walk' && this.h.mode !== 'fprest') return;
    this.rest = { kind }; this.h.setMode('fprest'); this.h.setCamOverride(true);
    if (kind === 'lie') this.h.player.pitch = 0.9;
    this.say(kind === 'lie' ? '寝転んだ' : 'その場に座った', this.h.IS_TOUCH ? '動くと立つ' : 'C でつぎ ・ 動くと立つ');
  }
  camRest() {
    const p = this.h.player.pos, c = this.h.camera;
    if (this.rest.kind === 'view' && this.view) c.position.copy(this.view.pos); else c.position.set(p.x, p.y + (this.rest.kind === 'lie' ? 0.28 : 0.85), p.z);
    c.rotation.set(THREE.MathUtils.clamp(this.h.player.pitch, -1.2, 1.45), this.h.player.yaw, 0, 'YXZ');
    if (Math.abs(c.fov - 70) > 0.01) { c.fov = 70; c.updateProjectionMatrix(); }
  }
  startSlide() {
    if (this.slide || this.h.mode !== 'walk' || !this.h.player.onGround) return false;
    const mv = this.h.player.mv || { x: 0, z: 0 }; const sp = Math.hypot(mv.x, mv.z);
    if (sp < 5) return false;
    this.slide = { t: 0, dur: 0.75, dx: mv.x / sp, dz: mv.z / sp, sp: Math.max(sp, 7.5) };
    if (this.h.sound.sfx) this.h.sound.sfx('slide', { gain: 0.6 });
    return true;
  }

  // ---------------------------------------------------------------- 特別な席・空からの眺め
  openSeats() {
    const rows = Object.entries(SEATS).map(([k, s]) => ({ label: s.name, price: s.price, run: () => this.confirmBuy(s.name, s.price, () => { this.closeSheet(); this.goSeat(k); }) }));
    if (this.trains === undefined) this.setupTrains();
    if (this.trains) rows.push({ label: '列車を見送る(線路の見える所へ行って待つ)', tag: '›', run: () => { this.closeSheet(); this.seeTrain(); } });
    if (this.wheelInfo()) rows.push({ label: '観覧車に乗る(1 周 70 秒)', price: 800, run: () => this.confirmBuy('観覧車', 800, () => { this.closeSheet(); this.rideWheel(); }) });
    const sights = this.sights();
    if (sights.length) {
      rows.push({ head: 'この球場の名所(1 回買うと何度でも)' });
      for (const g of sights) {
        const have = this.owned['sight_' + this.h.stadium + '_' + g.k];
        rows.push({ label: g.name, price: have ? null : SIGHT_PRICE, tag: have ? '見に行く' : '', run: () => { const go = () => { this.closeSheet(); this.goSight(g); }; if (have) go(); else this.confirmBuy(g.name, SIGHT_PRICE, () => { this.owned['sight_' + this.h.stadium + '_' + g.k] = 1; lsSet('r4walk.fp.owned', this.owned); go(); }); } });
      }
    }
    this.sheet('特別な席・名所', rows, '買うとすぐそこへ行けます。名所は眺めるだけ(動くと戻ります)。');
  }
  sights() {
    const P = window.__app && window.__app.places, L = P && P.locators; if (!L) return [];
    const out = [], used = new Set();
    for (const [k, v] of Object.entries(L)) {
      if (!/^CAM_/.test(k) || !Array.isArray(v)) continue;
      const m = SIGHTS.find(([re]) => re.test(k)); if (!m || used.has(m[1])) continue;
      used.add(m[1]); out.push({ k, name: m[1], aim: m[2], pos: V(v[0], v[1], v[2]) });
    }
    return out;
  }
  goSight(g) {
    const H = this.h, p = g.pos;
    H.leaveMode();
    const t = this.sightTarget(g);
    const dx = t.x - p.x, dz = t.z - p.z;
    H.player.yaw = Math.atan2(-dx, -dz); H.player.pitch = THREE.MathUtils.clamp(Math.atan2(t.y - p.y, Math.hypot(dx, dz)), -0.5, 0.5);
    // 自分をそこへ置いた事にする(まわりの観客が頭の前から消える。戻る時に元の所へ)
    this.view = { pos: p.clone(), back: H.player.pos.clone() };
    H.player.pos.set(p.x, p.y - 1.6, p.z);
    this.rest = { kind: 'view' }; H.setMode('fprest'); H.setCamOverride(true);
    this.say(g.name, H.IS_TOUCH ? 'なぞって見回す ・ 動くと戻る' : 'マウスで見回す ・ 動くか E で戻る');
  }
  goSeat(k) {
    const H = this.h;
    if (k === 'sky') { this.sky = { t: 0, dur: 36 }; H.setMode('fprest'); this.rest = { kind: 'sky' }; H.setCamOverride(true); this.say('空からの眺め', H.IS_TOUCH ? 'たたくと戻る' : 'E か動くと戻る'); return; }
    const c = window.__crowd, s = c && c.seats; if (!s) return;
    let best = -1, bs = 1e9;
    for (let i = 0; i < s.n; i++) {
      const x = s.x[i], z = s.z[i], y = s.y[i];
      const sc = k === 'front' ? (Math.abs(x) < 14 && z > 8 ? y * 3 + Math.abs(x) * 0.3 + z * 0.2 : 1e9) : (z < -60 ? y * 3 + Math.abs(x) * 0.15 : 1e9);
      if (sc < bs) { bs = sc; best = i; }
    }
    if (best < 0) { this.say('ここには その席がありません'); return; }
    H.leaveMode();
    H.player.pos.set(s.x[best], s.y[best], s.z[best]);
    H.sit(best);
    this.say(SEATS[k].name, 'いい眺め');
  }
  camSky() {
    const S = this.sky, c = this.h.camera, a = S.t / S.dur * Math.PI * 2;
    c.position.set(Math.sin(a) * 190, 95 + Math.sin(a * 2) * 15, -45 + Math.cos(a) * 190);
    c.lookAt(0, 5, -50);
    if (Math.abs(c.fov - 55) > 0.01) { c.fov = 55; c.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- 着替え(後ろからの視点で見える)
  openWear(which) {
    const list = which === 'cap' ? CAPS : UNIS, cur = which === 'cap' ? this.wear.cap : this.wear.uni;
    const rows = list.map((u) => {
      const have = !u.price || this.owned[u.k];
      return { label: u.name, sub: u.k === cur ? '(着ています)' : '', on: u.k === cur, price: have ? null : u.price, tag: have ? (u.k === cur ? '' : '着る') : '',
        run: () => { const put = () => { if (which === 'cap') this.wear.cap = u.k; else this.wear.uni = u.k; lsSet('r4walk.fp.wear', this.wear); this.applyWear(); this.openWear(which); this.say(`${u.name} に着替えた`, '「後ろから」の視点で見えます'); };
          if (have) { put(); return; }
          if (which !== 'cap') { this.preview = u.k; this.applyWear(); this.frontCam(); }   // 試着
          this.confirmBuy(`${u.name}${which !== 'cap' ? '(いま試着中)' : ''}`, u.price, () => { this.preview = null; this.owned[u.k] = 1; lsSet('r4walk.fp.owned', this.owned); put(); }); } };
    });
    rows.unshift({ label: which === 'cap' ? '服を見る' : '帽子を見る', tag: '›', run: () => this.openWear(which === 'cap' ? 'uni' : 'cap') });
    this.sheet(which === 'cap' ? '帽子' : '服', rows, '持っていない服は、選ぶとその場で試着できます(正面から見られます)。観戦・歩く時の自分の服です(守備の試合はチームの服)。');
  }
  applyWear() {
    const me = this.h.me(); if (!me) return;
    const u0 = UNIS.find((x) => x.k === this.wear.uni) || UNIS[0], c0 = CAPS.find((x) => x.k === this.wear.cap) || CAPS[0];
    const u = this.jobUni ? { jersey: this.jobUni.jersey, pants: this.jobUni.pants, sock: this.jobUni.pants, under: this.jobUni.jersey } : (this.preview ? (UNIS.find((x) => x.k === this.preview) || u0) : u0), c = this.jobUni ? { cap: this.jobUni.cap } : c0;
    if (!this.baseKit) this.baseKit = { ...me.kit };
    const kit = u.team ? { ...this.baseKit, cap: c.cap } : { ...this.baseKit, plain: true, jersey: u.jersey, pants: u.pants, sock: u.sock, under: u.under, cap: c.cap };
    me.kit = kit; if (me.dress) me.dress();
    this.wornKey = this.wear.uni + this.wear.cap + (this.jobUni ? this.jobUni.jersey : '') + (this.preview || '');
  }
  // 守備の試合などへ移る時は、チームの服へ戻す(自由に遊ぶ時だけ服を替える)
  restoreKit() { const me = this.h.me(); if (me && this.baseKit && this.wornKey) { me.kit = { ...this.baseKit }; if (me.dress) me.dress(); this.wornKey = null; } }

  // ---------------------------------------------------------------- 球場の体験(グラウンド見学・ブルペン見学・場内放送で一言・始球式・席の格上げ)
  openExp() {
    const H = this.h, W = H.watch(), live = !!(W && W.on);
    const go = (k) => { const i = H.WARPS.findIndex((w) => w.k === k); if (i >= 0 && window.__app) window.__app.warp(i); };
    const rows = [
      { label: 'グラウンド見学(本塁の前へ)', sub: live ? '(試合の間はファウルの所まで)' : '', price: 1000, run: () => this.confirmBuy('グラウンド見学', 1000, () => { this.closeSheet(); if (live) { this.goSpot(); } else go('home'); this.say('グラウンド見学', '本物の土と芝の上を歩けます'); }) },
      { label: 'ブルペン見学', price: 1500, run: () => this.confirmBuy('ブルペン見学', 1500, () => { this.closeSheet(); const i = H.WARPS.findIndex((w) => /^bullpen/.test(w.k)); if (i >= 0 && window.__app) window.__app.warp(i); else this.goSpot(); this.say('ブルペン見学'); }) },
      { label: '場内放送で一言', price: 2000, run: () => this.confirmBuy('場内放送で一言', 2000, () => { this.closeSheet(); this.openPA(); }) },
      { label: '始球式(マウンドから 1 球)と記念ボール', sub: live ? '(試合の後で)' : '', price: 3000, off: live, run: () => this.confirmBuy('始球式', 3000, () => { this.closeSheet(); this.owned.kinen = 1; lsSet('r4walk.fp.owned', this.owned); const a = window.__app; if (a && a.play) { a.placeAt(0, -17.6, 0, 0, 1.0, 5); a.play.enterMound(); } this.say('始球式', '右クリック(スマホは「投げる」)で 1 球 ・ 記念ボールをもらった'); }) },
    ];
    if (this.tktOn && this.ticket) rows.push({ label: '席の格上げ(チケット売り場と同じ)', tag: '›', run: () => this.openTicket() });
    this.sheet('球場の体験', rows, '体験はゲームの中のお金で買えます。');
  }

  // ---------------------------------------------------------------- 持ち物の窓(袋の食べ物・飲み物、持っているグッズ、着替え)
  openBag() {
    const rows = [];
    if (this.held) rows.push({ label: `手に持っている: ${ITEMS[this.held.id].name}`, tag: '', off: true, run: () => {} },
      { label: '袋・持ち物にしまう', tag: '', run: () => { this.closeSheet(); this.stow(); } },
      { label: 'その場に置く', tag: '', run: () => { this.closeSheet(); this.placeHeld(); } },
      { label: '投げる(止まった所で拾える)', tag: '', run: () => { this.closeSheet(); this.throwHeld(); } });
    rows.push({ head: '袋の中(食べ物・飲み物)' });
    const b = Object.entries(this.bag).filter(([, n]) => n > 0);
    if (!b.length) rows.push({ label: '何も入っていません(売店・売り子で買えます)', tag: '', off: true, run: () => {} });
    for (const [id, n] of b) rows.push({ icon: id, label: `${ITEMS[id].name} × ${n}`, tag: '出す', run: () => { this.closeSheet(); this.stow(); this.bag[id]--; lsSet('r4walk.fp.bag', this.bag); this.hold(id); this.say(ITEMS[id].name, this.useHint(id)); } });
    rows.push({ head: '持っているグッズ' });
    const g = Object.keys(ITEMS).filter((id) => ITEMS[id].keep && this.owned[id]);
    if (!g.length) rows.push({ label: 'まだありません(グッズの店で買えます)', tag: '', off: true, run: () => {} });
    for (const id of g) rows.push({ icon: id, label: ITEMS[id].name, tag: '出す', run: () => { this.closeSheet(); this.hold(id); this.say(ITEMS[id].name, this.useHint(id)); } });
    if (this.owned.towel) rows.push({ label: this.towelOn ? '応援タオルを肩から外す' : '応援タオルを肩にかける', tag: '', run: () => { this.towelOn = !this.towelOn; this.closeSheet(); this.say(this.towelOn ? 'タオルを肩にかけた' : 'タオルを外した', '「後ろから」の視点で見えます'); } });
    rows.push({ head: '着替え' }, { label: '服(試着できます)', tag: '›', run: () => this.openWear('uni') }, { label: '帽子', tag: '›', run: () => this.openWear('cap') });
    this.sheet(`持ち物 ・ 元気 ${Math.round(this.genki)}`, rows, '食べたり飲んだりすると元気が上がります(応援の仕事で上乗せ)。人に渡したり、置いたりもできます。');
  }
  // 手の物をしまう: 食べ物は袋へ、グッズは持ち物へ、ボール・バットは置く
  stow() {
    const h = this.held; if (!h) return;
    const it = ITEMS[h.id];
    if (it && (it.use === 'eat' || it.use === 'drink')) { this.heldRoot.remove(h.mesh); this.held = null; this.bag[h.id] = (this.bag[h.id] || 0) + 1; lsSet('r4walk.fp.bag', this.bag); this.say(`${it.name} を袋に入れた`); return; }
    this.drop();
  }
  // 手の物をその場に置く(拾える物になる。グッズ・食べ物も)
  placeHeld() {
    const h = this.held; if (!h) return;
    const it = ITEMS[h.id]; if (it && it.keep) { delete this.owned[h.id]; lsSet('r4walk.fp.owned', this.owned); }
    this.heldRoot.remove(h.mesh); this.held = null;
    const p = this.h.player.pos, yaw = this.h.player.yaw, x = p.x - Math.sin(yaw) * 0.7, z = p.z - Math.cos(yaw) * 0.7, g = this.h.groundAt(x, z, p.y + 1, 3);
    const o = this.addLoose(h.id, V(x, (g ?? p.y) + 0.02, z)); o.keep = it && it.keep;
    this.say(`${it ? it.name : '物'}を置いた`, '近くで E で拾えます');
  }
  // 手の物を投げる(ボールでない物も。投げた物は止まった所で拾える)
  throwHeld() {
    const h = this.held; if (!h) return; if (h.id === 'ball') { this.throwBall(); return; }
    const it = ITEMS[h.id]; if (it && it.keep) { delete this.owned[h.id]; lsSet('r4walk.fp.owned', this.owned); }
    const p = this.handPos(), d = this.aimDir(); d.y += 0.25; d.normalize();
    this.heldRoot.remove(h.mesh); this.held = null;
    this.spawnBall(p, d.multiplyScalar(9), 'me', null, h.id);
    this.anim = { kind: 'throw', t: 0, dur: 0.55 };
  }
  // 人に渡す(食べ物・飲み物・グッズ)
  giveTo(a) {
    const h = this.held; if (!h) return; const it = ITEMS[h.id];
    this.heldRoot.remove(h.mesh); this.held = null;
    if (it && it.keep) { delete this.owned[h.id]; lsSet('r4walk.fp.owned', this.owned); }
    a.look = 3; if (this.h.sound.crowd) this.h.sound.crowd('applause', 0.12);
    this.say(`${it ? it.name : '物'}を渡した`, '「ありがとう!」');
  }

  // ---------------------------------------------------------------- できること(Tab・スマホの「できること」)
  openMain() {
    if (!this.freeMode()) return;
    const H = this.h, rows = [];
    rows.push({ head: '持ち物' });
    rows.push({ label: `持ち物の窓(袋・グッズ・着替え) ・ 元気 ${Math.round(this.genki)}`, tag: '›', run: () => this.openBag() });
    if (this.held) rows.push({ label: `${ITEMS[this.held.id].name} をしまう・置く`, tag: this.h.IS_TOUCH ? '' : 'Q', run: () => { this.closeSheet(); this.drop(); } });
    for (const id of Object.keys(ITEMS)) if (ITEMS[id].keep && this.owned[id]) rows.push({ label: `${ITEMS[id].name} を出す`, tag: '›', run: () => { this.closeSheet(); this.hold(id); this.say(ITEMS[id].name, this.useHint(id)); } });
    if (!this.held) rows.push({ label: 'ボールとバットは、一塁側か三塁側のファウルの所の道具の置き場で取れます', tag: '', off: true, run: () => {} });
    rows.push({ head: 'その場で' });
    const T = this.h.IS_TOUCH;
    rows.push({ label: 'その場に座る', tag: T ? '' : 'C', run: () => { this.closeSheet(); this.setRest('sit'); } });
    rows.push({ label: '寝転ぶ(空を見る)', tag: T ? '' : 'C 2 回', run: () => { this.closeSheet(); this.setRest('lie'); } });
    rows.push({ label: '走りながら すべり込む', tag: this.h.IS_TOUCH ? '走るとボタン' : 'Shift + C', off: true, run: () => {} });
    rows.push({ head: '着替え・席・眺め' });
    rows.push({ label: '服(試着できます)', tag: '›', run: () => this.openWear('uni') });
    rows.push({ label: '帽子', tag: '›', run: () => this.openWear('cap') });
    rows.push({ label: '特別な席・名所', tag: '›', run: () => this.openSeats() });
    rows.push({ label: '球場の体験(見学・始球式・場内放送・席の格上げ)', tag: '›', run: () => this.openExp() });
    rows.push({ label: '道具の置き場へ行く(車・操作盤・仕事の受付)', tag: '›', run: () => { this.closeSheet(); this.goSpot(); } });
    if (this.job) rows.push({ label: `いまの仕事をやめる(${this.job.def.name})`, tag: '', run: () => { this.closeSheet(); this.endJob(true); } });
    if (!this.noPrice) {
      rows.push({ head: 'お金の増え方' });
      rows.push({ label: '初めて来た場所・観戦の安打や本塁打・ファウルボール・整備の手伝い・ハイタッチ', tag: '', off: true, run: () => {} });
      for (const l of this.log.slice(0, 4)) rows.push({ label: l.why || '', tag: `+${yen(l.n)}`, off: true, run: () => {} });
    }
    this.sheet('できること', rows);
  }
  goSpot() {
    this.buildSpot(); if (this.spot === null) { this.say('道具の置き場を準備しています'); return; }
    if (!this.spot) { this.say('この球場には道具の置き場がありません'); return; }
    const p = this.spotPos, sp = this.spot;
    this.h.leaveMode();
    const st = this.spotAt(1.2, -4.2), lk = this.spotAt(0, 2.5);   // 線の側から、道具と車が並んで見える所
    this.h.placeAt(st.x, st.z, lk.x, lk.z, 0.8, 3);
    this.say('道具の置き場', '車・ボール・バット・操作盤');
  }

  // ---------------------------------------------------------------- main.js から
  freeMode() { const m = this.h.mode; return m === 'walk' || m === 'drive' || m === 'fprest' || m === 'sit'; }
  // 近くの物に触る(E・緑のボタン)。null なら main の今までの出入口・打席・座るへ
  action(mode) {
    { const ja = this.jobAction(); if (ja) return ja; }
    if (mode === 'drive') return { label: `${this.drive ? this.drive.name : '車'}を降りる`, run: () => this.exitVehicle() };
    if (mode === 'fprest') return { label: this.rest && (this.rest.kind === 'sky' || this.rest.kind === 'view') ? '戻る' : this.rest && this.rest.kind === 'ride' ? '降りる' : '立つ', run: () => this.endRest() };
    if (mode !== 'walk') return null;
    const p = this.h.player.pos;
    let best = null, bd = 1e9;
    const consider = (d, a) => { if (d < bd) { bd = d; best = a; } };
    for (const t of this.targets || []) { if (this.held && (t.kind === 'basket' || t.kind === 'rack')) continue; const d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z); if (d < t.r && Math.abs(t.pos.y - p.y) < 1.5) consider(d, { label: t.label, run: t.run }); }
    if (this.jobDesk) { const d = Math.hypot(this.jobDesk.x - p.x, this.jobDesk.z - p.z); if (d < 2.0 && Math.abs(this.jobDesk.y - p.y) < 1.5) consider(d, { label: '仕事の受付', run: () => this.openJobs() }); }
    if (this.booth && this.boothFront) { const d = Math.hypot(this.boothFront.x - p.x, this.boothFront.z - p.z); if (d < 3.2 && Math.abs(this.boothFront.y - p.y) < 2) consider(d, { label: this.ticket ? 'チケット売り場(買い直す)' : 'チケットを買う', run: () => this.openTicket() }); }
    if (this._plan && (!this._plan.gate || this._plan.high) && this.tktOn && this.outside()) { const q = this._plan.high ? this._plan.entry : this._plan.out, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 3.5 && Math.abs(q.y - p.y) < 3) consider(d, { label: this.ticket ? '入場ゲートを通る' : '入場ゲート(チケットが要る)', run: () => this.virtualGate() }); }
    for (const v of this.vehicles) { const d = v.g.position.distanceTo(p); if (d < 2.6) consider(d, { label: `${v.name}に乗る`, run: () => this.enterVehicle(v) }); }
    if (!this.held) for (const o of this.loose) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < 1.3 && Math.abs(o.pos.y - p.y) < 1.4) consider(d - 0.3, { label: o.foul ? 'ファウルボールを拾う' : `${ITEMS[o.id].name}を拾う`, run: () => this.pick(o) }); }
    for (const b of this.balls) if (!this.held && b.sim.state !== 'fly' && b.sim.p.distanceTo(p.clone().setY(b.sim.p.y)) < 1.2 && Math.abs(b.sim.p.y - p.y) < 1.4) consider(0.5, { label: 'ボールを拾う', run: () => { this.group.remove(b.mesh); this.balls.splice(this.balls.indexOf(b), 1); this.hold('ball'); if (b.who === 'foul') this.earn(EARN.foulPick, 'ファウルボールを拾った'); } });
    if (bd < 1e9) return best;
    // マスコットは、ほかに触る物が無く、手に何も持っていない時だけ(道具の置き場のまわりを歩くので、車・かご・受付の札を取らない)
    if (this.mascot && !this.held) { const d = Math.hypot(this.mascot.g.position.x - p.x, this.mascot.g.position.z - p.z); if (d < 2.0) return { label: `${this.mascot.name}とハイタッチ`, run: () => this.mascotHigh5() }; }
    return null;
  }
  // 人・店(席に座る・打席に立つ などの main の札より後)
  peopleAction() {
    if (this.held && this.held.id !== 'ball' && this.held.id !== 'bat') { const p = this.h.player.pos, b = (this.bins2 || []).concat(this.bins || []).find((q) => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 1.6); if (b) return { label: 'ごみ箱に捨てる', run: () => { const it = ITEMS[this.held.id]; this.heldRoot.remove(this.held.mesh); if (it && it.keep) { delete this.owned[this.held.id]; lsSet('r4walk.fp.owned', this.owned); } this.held = null; this.say(`${it ? it.name : '物'}を捨てた`); } }; }
    const st = this.nearStall(); if (st) return { label: this.stallMenu(st).title, run: () => this.openStall(st) };
    const ve = this.nearAgent('vendor', 2.0); if (ve) return { label: '売り子から買う', run: () => this.menuFor('売り子', VENDOR_MENU) };
    const ag = this.nearAgent(null, 1.3); if (ag && this.held && this.held.id !== 'ball' && this.held.id !== 'bat') return { label: `${ITEMS[this.held.id].name}を渡す`, run: () => this.giveTo(ag) };
    if (ag) return { label: 'ハイタッチ', run: () => this.highFive(ag) };
    return null;
  }
  // 何も近くに無い時: 持っている物を使う
  useAction(mode) {
    if (mode !== 'walk') return null;
    const pa = this.peopleAction(); if (pa) return pa;
    if (!this.held) return null;
    return { label: this.useLabel(), run: () => this.use() };
  }
  useLabel() {
    if (!this.held) return null;
    return { hug: 'ぎゅっとする', show: '見せる', throw: '投げる', swing: '打つ', eat: '食べる', drink: '飲む', cheer: '応援する', wave: 'タオルを回す', release: '風船を飛ばす' }[ITEMS[this.held.id].use];
  }
  pick(o) {
    this.group.remove(o.mesh); this.loose.splice(this.loose.indexOf(o), 1);
    this.hold(o.id); if (o.keep) { this.owned[o.id] = 1; lsSet('r4walk.fp.owned', this.owned); }
    if (o.foul) this.earn(EARN.foulPick, 'ファウルボールを拾った'); else this.say(`${ITEMS[o.id].name}を持った`);
  }
  endRest() { this.ride = null; if (this.elGondola) this.elGondola.classList.add('hide'); if (this.view && this.view.back) { this.h.player.pos.copy(this.view.back); this.h.player.vel.set(0, 0, 0); } this.sky = null; this.view = null; this.setRest(null); }
  // 名所の見る先
  sightTarget(g) {
    const p = g.pos;
    if (g.aim instanceof RegExp) {
      const bb = new THREE.Box3(); let n = 0;
      this.scene.traverse((o) => { if (o.isMesh && o.material && g.aim.test(o.material.name || '')) { bb.expandByObject(o); n++; } });
      if (n) { const c = bb.getCenter(V()); return c; }
    }
    if (g.aim === 'sea') {
      // 外の形(outside_*)へ 24 の向きに少し下向きの光線を当て、最初に当たるのが海の材質で、いちばん遠くまで見える向き
      const objs = []; this.scene.traverse((o) => { if (o.isMesh && o.visible !== false && /^outside_|^stadium_|^roof/.test(o.name || '')) objs.push(o); });
      const rc = new THREE.Raycaster(); let best = null, bd = -1;
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, d = V(Math.sin(a), -0.04, Math.cos(a)).normalize(); rc.set(p, d); rc.far = 2000; const h = rc.intersectObjects(objs, false)[0]; if (h && /sea|water/i.test(h.object.material.name || '') && h.distance > bd) { bd = h.distance; best = d; } }
      if (best) return p.clone().addScaledVector(best, 60);
      g.aim = 'out';
    }
    if (g.aim === 'out') { const d = V(p.x, 0, p.z + 45).normalize(); return p.clone().addScaledVector(d, 60).setY(p.y - 2); }   // 球場の真ん中から外へ(海の側)
    if (g.aim === 'open') {
      const bvh = this.h.world.bvh; let best = null, bd = -1;
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)); const hit = bvh.raycastFirst(new THREE.Ray(p.clone(), d), THREE.DoubleSide, 0, 600); const L = hit ? hit.distance : 600; if (L > bd) { bd = L; best = d; } }
      if (best) return p.clone().addScaledVector(best, 50);
    }
    return V(0, 2, -10);
  }
  leave() {
    if (this.drive) this.exitVehicle();
    if (this.rest) { this.sky = null; this.rest = null; this.h.setCamOverride(false); }
    this.slide = null;
  }
  click() {
    if (this.h.mode !== 'walk' || !this.held) return false;
    this.use(); return true;
  }
  onKey(e) {
    if (!this.freeMode() || this.sheetOn) return false;
    if (e.code === 'Tab') { e.preventDefault(); this.openMain(); return true; }
    if (e.code === 'KeyQ' && this.h.mode === 'walk' && this.held) { this.stow(); return true; }
    if (e.code === 'KeyI') { e.preventDefault && e.preventDefault(); this.openBag(); return true; }
    if (e.code === 'KeyC' && !e.repeat) {
      if (this.h.mode === 'walk' && this.startSlide()) return true;
      if (this.h.mode === 'walk') { this.setRest('sit'); return true; }
      if (this.h.mode === 'fprest' && this.rest && this.rest.kind === 'sit') { this.rest.kind = 'lie'; this.h.player.pitch = 0.9; this.say('寝転んだ'); return true; }
      if (this.h.mode === 'fprest') { this.endRest(); return true; }
    }
    return false;
  }

  // 毎こま(stepWorld)
  update(dt) {
    this.t += dt;
    const H = this.h, mode = H.mode;
    { const Wt = H.watch(); if (this.tktOn && !(Wt && Wt.on)) this.tktOn = false; }   // 観戦をやめたらチケットの決まりも外す
    if (!this.freeMode()) { this.restoreKit(); this.refreshWallet(false); this.elUse.classList.add('hide'); this.elMenu.classList.add('hide'); this.elGuide.classList.add('hide'); return; }
    this.patchBanners();
    if (this.spot === null && H.world.bvh) { if (!this.assets) this.loadAssets(); else this.buildSpot(); }
    if (this.spot !== null && !this.outBuilt && H.seats && H.seats.n) { this.buildOutside(); if (this._plan && !this.booth) this.buildBooth(); }
    if (this.wornKey !== this.wear.uni + this.wear.cap + (this.jobUni ? this.jobUni.jersey : '') + (this.preview || '')) this.applyWear();
    // 歩く人・売店(観戦でない時も。観戦の間は watch.js が動かす)
    const W = H.watch();
    if (W && W.on && W.walkers && this._K0 != null) W.walkers.K = this._K0;
    if (W && !W.on && !H.params.has('nowalkers') && !H.params.has('nofpwalkers')) {
      // スマホ: グラウンドの上(席・コンコースから 25 m 以上)にいる間は歩く人を出さない・進めない。ほかでは 3 こまに 1 回だけ進める(観戦は watch.js のまま毎こま)
      const p = H.player.pos, onField = H.IS_TOUCH && p.y < 0.8 && Math.hypot(p.x, p.z + 40) < 75;
      if (onField) { if (W.walkers && W.walkers.group.visible) W.walkers.setVisible(false); }
      else {
        if (!W.walkers || !W.walkers.group.visible) W.startWalkers();
        this._wdt = (this._wdt || 0) + dt; this._wn = (this._wn || 0) + 1;
        if (W.walkers) { if (this._K0 == null) this._K0 = W.walkers.K; W.walkers.K = H.IS_TOUCH ? Math.min(this._K0, 5) : this._K0; }   // スマホの「球場を歩く」は近くの 5 人だけ形を出す(観戦は watch.js のまま 8 人)
        if (W.walkers && (!H.IS_TOUCH || this._wn % 3 === 0)) { W.walkers.update(this._wdt, H.player.pos, H.camera); this._wdt = 0; }
      }
    }
    if (((this._bt = (this._bt || 0) + 1) % 30) === 0) this.priceBoards();
    if (mode === 'drive' && this.drive) this.updateDrive(dt);
    if (mode === 'fprest') {
      if (this.sky) { this.sky.t += dt; if (this.sky.t > this.sky.dur || Math.abs(H.input.f) + Math.abs(H.input.r) > 0.3) this.endRest(); }
      else if (Math.abs(H.input.f) + Math.abs(H.input.r) > 0.3) this.endRest();
    }
    if (this.slide) {
      const s = this.slide; s.t += dt;
      const k = Math.max(0, 1 - s.t / s.dur), p = H.player.pos;
      const L = s.sp * k * dt, ray = new THREE.Ray(V(p.x, p.y + 0.4, p.z), V(s.dx, 0, s.dz));
      if (!H.world.bvh.raycastFirst(ray, THREE.DoubleSide, 0, L + 0.4)) { p.x += s.dx * L; p.z += s.dz * L; }
      H.input.f = 0; H.input.r = 0;
      if (s.t >= s.dur) this.slide = null;
    }
    if (this.later) { this.later.t -= dt; if (this.later.t <= 0) { const r = this.later.run; this.later = null; r(); } }
    if (this.anim) { this.anim.t += dt; if (this.anim.t > this.anim.dur) this.anim = null; }
    this.updateBalls(dt);
    this.updateFx(dt);
    this.updateMascot(dt);
    this.updateTrains(dt);
    this.updateGate(dt);
    this.updateJob(dt);
    this.updateGuide();
    this.places();
    this.watchRewards(dt);
    this.foulBalls(dt);
    this.realFoul();
    // 画面: お金・使うボタン・できること
    const touch = H.IS_TOUCH;
    this.refreshWallet(true);
    // 縦のスマホで観戦中は、左上の点数板(と走者の図)のすぐ下・左に置く(右上は小さな地図と案内の矢印で埋まる)
    if (((this._wl = (this._wl || 0) + 1) % 20) === 0) {
      const Wt = H.watch(), low = !!(Wt && Wt.on) && innerWidth <= 480, el = this.elWallet;
      el.classList.toggle('low', low);
      if (low) { let bot = 0; for (const e of [document.getElementById('board'), document.getElementById('runMap')]) { if (e) { const r = e.getBoundingClientRect(); if (r.height > 0 && r.left < innerWidth / 2) bot = Math.max(bot, r.bottom); } } el.style.top = `${Math.round(bot + 6)}px`; }
      else el.style.top = '';
    }
    { const cl = H.curLabel(), slideOk = !this.held && H.input.run && H.player.onGround && !this.slide && (H.player.speedNow || 0) > 5;
      this.elUse.classList.toggle('hide', !(touch && mode === 'walk' && ((this.held && cl && cl !== this.useLabel()) || slideOk)));
      if (slideOk && this.elUse.textContent !== 'すべる') this.elUse.textContent = 'すべる'; }   // 緑のボタンが別の物(乗る・店…)の時だけ出す
    if (this.held) { const l = this.useLabel() || '使う'; if (this.elUse.textContent !== l) this.elUse.textContent = l; }
    this.elMenu.classList.toggle('hide', !(touch && (mode === 'walk' || mode === 'sit')));
    if (this.job) { this.elBar.classList.remove('hide'); if (this.elBar.textContent !== this.jobInfo) this.elBar.textContent = this.jobInfo || ''; }
    else if (this.drag && mode === 'drive') { this.elBar.classList.remove('hide'); const s = `${this.drag.phase === 'water' ? '水まき' : '整備'} ${Math.round((this.dragFrac || 0) * 100)}%`; if (this.elBar.textContent !== s) this.elBar.textContent = s; }
    else this.elBar.classList.add('hide');
  }
  // 初めて来た場所(ワープ先の近く)
  places() {
    if (this.h.mode !== 'walk' || ((this._pt = (this._pt || 0) + 1) % 20)) return;
    const p = this.h.player.pos;
    for (const w of this.h.WARPS) {
      if (this.seen[w.k]) continue;
      const g = this.h.groundAt(w.at[0], w.at[1], w.fromY || 60, 120);
      if (g == null || Math.abs(g - p.y) > 3 || Math.hypot(w.at[0] - p.x, w.at[1] - p.z) > 7) continue;
      this.seen[w.k] = 1; lsSet('r4walk.fp.seen.' + this.h.stadium, this.seen);
      this.earn(EARN.firstPlace, `はじめて来た: ${w.label}`);
    }
  }
  // 観戦: 安打・本塁打・三振・試合の終わりで少し増える(自分は判定に関わらない。見ていたお礼)
  watchRewards() {
    const W = this.h.watch(); if (!W || !W.on || !W.stats) { this.watchSeen = null; return; }
    const sum = (o) => (o ? Object.values(o).reduce((a, b) => a + (+b || 0), 0) : 0);
    const now = { H: sum(W.stats.H), HR: sum(W.stats.HR), K: sum(W.stats.K), G: W.lastGame ? W.lastGame.sec + ':' + JSON.stringify(W.lastGame.score) : '' };
    const o = this.watchSeen; this.watchSeen = now;
    if (!o) return;
    if (now.HR > o.HR) this.earn(EARN.hr * (now.HR - o.HR), '本塁打を見た');
    else if (now.H > o.H) this.earn(EARN.hit * (now.H - o.H), '安打を見た');
    if (now.K > o.K) this.earn(EARN.k * (now.K - o.K), '三振を見た');
    if (now.G && now.G !== o.G) this.earn(EARN.gameEnd, '試合を最後まで見た');
  }
  // 観戦: 試合の本物のファウル(客席へ飛ぶ打球)が胸の前 1.4 m を通ったら、手が空いていれば捕る。試合の判定はそのまま(客席の球はもともと死球)
  realFoul() {
    const W = this.h.watch(), H = this.h; if (!W || !W.on || !W.d) return;
    const d = W.d, pl = d.play, b = d.ball && d.ballPos;
    if (!b || !pl || this.held || this.caughtPlay === pl || !(H.mode === 'walk' || H.mode === 'sit')) return;
    const foul = (pl.opt && /^foul/.test(pl.opt.type || '')) || pl.foul || Math.abs(Math.atan2(b.x, -b.z)) > Math.PI / 4 + 0.05;
    if (!foul || b.y < 0.8) return;
    const p = H.player.pos, cy = H.mode === 'sit' ? p.y + 0.9 : p.y + 1.25;
    if (Math.hypot(b.x - p.x, b.z - p.z) > 1.4 || Math.abs(b.y - cy) > 1.2) return;
    this.caughtPlay = pl; this.hold('ball');
    if (H.sound.mitt) H.sound.mitt(V(p.x, cy, p.z));
    if (H.sound.crowd) H.sound.crowd('cheer', 0.5);
    this.earn(EARN.realFoul, '試合のファウルボールを捕った!');
  }
  // 観戦: 席にいると、時々ファウルボールが近くへ飛んでくる(試合の数には入れない、見た目だけの球)
  foulBalls(dt) {
    const W = this.h.watch(), H = this.h, p = H.player.pos;
    if (!W || !W.on || !(H.mode === 'walk' || H.mode === 'sit')) return;
    this.foulT = (this.foulT ?? (25 + Math.random() * 20)) - dt;
    if (this.foulT > 0) return;
    this.foulT = 40 + Math.random() * 50;
    const c = window.__crowd, s = c && c.seats; if (!s || p.y < 1.2) return;
    if (Math.hypot(p.x, p.z) > 90) return;
    // 自分から 2〜7 m の席を 1 つ選び、そこへ落ちる弧で本塁から上げる(空気抵抗なしの山なり)
    const cand = []; for (let i = 0; i < s.n; i += 3) { const d = Math.hypot(s.x[i] - p.x, s.z[i] - p.z); if (d > 2 && d < 7 && Math.abs(s.y[i] - p.y) < 3) cand.push(i); }
    if (!cand.length) return;
    const i = cand[Math.floor(Math.random() * cand.length)];
    const tgt = V(s.x[i], s.y[i] + 0.9, s.z[i]), st = V(0, 1.0, -0.6), T = 3.2 + Math.random() * 1.2, g = 9.8;
    const v = tgt.clone().sub(st).divideScalar(T); v.y += 0.5 * g * T;
    const b = this.spawnBall(st, v, 'foul'); b.sim.Cd = 0; b.sim.w.set(0, 0, 0);
    if (H.sound.hit) H.sound.hit('foul', 0.6);
    setTimeout(() => { if (H.sound.crowd) H.sound.crowd('cheer', 0.25); }, 600);
    this.say('ファウルボールが来る!', this.held ? '手を空けると捕れます(Q でしまう)' : '近くで捕るか、落ちたら拾う');
  }

  // 描く前(カメラを決めた後): 持っている物・自分の体の動き・運転・座るのカメラ
  afterCamera(dt) {
    const H = this.h;
    if (!this.freeMode()) { this.heldRoot.visible = false; return; }
    { const W = H.watch(); if (W && W.on && W.d && this.caughtPlay && W.d.play === this.caughtPlay && W.d.ballView) W.d.ballView.show(false); }   // 捕った試合の球は、その後は見せない
    if (this.forceThird) { const me4 = H.me(); if (me4) { me4.root.visible = true; me4.root.position.copy(H.player.pos); me4.set('stand'); } }   // 試着: 一人称でも自分の体を見せる
    if (this.sheetOn && this.sheetCam) { H.camera.position.copy(this.sheetCam.pos); H.camera.lookAt(this.sheetCam.look); if (Math.abs(H.camera.fov - 60) > 0.01) { H.camera.fov = 60; H.camera.updateProjectionMatrix(); } }
    else if (H.mode === 'drive' && this.drive) this.camDrive();
    else if (H.mode === 'fprest' && this.sky) this.camSky();
    else if (H.mode === 'fprest' && this.ride) this.camRide(dt);
    else if (H.mode === 'fprest' && this.rest) this.camRest();
    else if (this.slide && H.view() === '1p') { const k = Math.sin(Math.min(1, this.slide.t / this.slide.dur) * Math.PI); H.camera.position.y -= 0.9 * Math.min(1, k * 2); }
    if (this.props) {
      const c = H.camera.position, bb = this._bb || (this._bb = new THREE.Box3());
      for (const o of this.props.concat(this.vehicles.filter((v) => v !== this.drive).map((v) => v.g))) {
        o.visible = true; if (this.props.includes(o)) { if (!o.userData.bb) o.userData.bb = new THREE.Box3().setFromObject(o).expandByScalar(0.35); bb.copy(o.userData.bb); } else bb.setFromObject(o).expandByScalar(0.35);   // 動かない物は箱を 1 回だけ
        if (bb.containsPoint(c)) o.visible = false;
        else if (H.view() !== '1p' && H.mode === 'walk') {   // 後ろからの視点: カメラと自分の間にある物も隠す
          const p = H.player.pos, r = new THREE.Ray(c.clone(), V(p.x, p.y + 1.2, p.z).sub(c)); const L = r.direction.length(); r.direction.normalize();
          const hit = r.intersectBox(bb, V()); if (hit && hit.distanceTo(c) < L - 0.3) o.visible = false;
        }
      }
    }
    // カメラが歩く人の体の中に入った時は、その人を消す(列に並ぶ人と同じ所に立った時など)。離れたら戻す
    const W = this.walkers();
    if (W && W.pool) { const c = H.camera.position; for (const p of W.pool) { if (!p._a) { p._fpHid = false; continue; } const q = p.root.position, near = Math.hypot(q.x - c.x, q.z - c.z) < 0.75 && c.y > q.y - 0.2 && c.y < q.y + 2.2; if (near && p.root.visible) { p.root.visible = false; p._fpHid = true; } else if (!near && p._fpHid) { p.root.visible = true; p._fpHid = false; } } }
    const me = H.me(), third = H.view() !== '1p' && me && me.root.visible;
    // 3 人称の体の動き(main の updateMe の後に上書き)
    if (third && H.mode === 'walk') {
      if (this.slide) me.set('slide', { t: this.slide.t });
      else if (this.anim && this.anim.kind === 'throw') me.set('throw', { u: this.anim.t / this.anim.dur });
      else if (this.anim && this.anim.kind === 'swing') me.set('swing', { t: this.anim.t + 0.2 });
      else if (this.anim && this.anim.kind === 'high5') { me.set('catch', { h: 1.0 }); me.root.rotation.y = H.player.yaw; }
    }
    if (this.towelOn && !this.towelMesh) {   // 首にかけたタオル: 首のまわりの輪(平たい輪の後ろ半分)と、胸の前に垂れて少し波打つ 2 本、先の白い縁
      const t = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: ITEMS.towel.col, roughness: 0.95, side: THREE.DoubleSide }), w = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.95, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 20, Math.PI * 1.15), m); ring.rotation.x = Math.PI / 2; ring.rotation.z = -0.07 * Math.PI; ring.scale.set(1.05, 1, 0.55); ring.position.set(0, 0, 0.01); t.add(ring);
      for (const x of [-0.1, 0.1]) {
        const g = new THREE.PlaneGeometry(0.11, 0.46, 1, 8), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const yy = P.getY(i); P.setZ(i, Math.sin((yy + 0.23) * 9) * 0.012 - (0.23 - yy) * 0.06); } g.computeVertexNormals();
        const s2 = new THREE.Mesh(g, m); s2.position.set(x, -0.2, -0.12); t.add(s2);
        const e = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.04), w); e.position.set(x, -0.44, -0.148); t.add(e);
      }
      t.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.scene.add(t); this.towelMesh = t; }
    if (this.towelMesh) { const me3 = H.me(); const vis = this.towelOn && me3 && me3.root.visible; this.towelMesh.visible = !!vis; if (vis) { const yy = me3.root.rotation.y; this.towelMesh.position.set(me3.root.position.x, me3.root.position.y + 1.5, me3.root.position.z); this.towelMesh.rotation.set(0, yy, 0); } }
    if (this.tank) { const me2 = H.me(); if (me2 && me2.root.visible) { const yy = me2.root.rotation.y; this.tank.visible = true; this.tank.position.set(me2.root.position.x + Math.sin(yy) * 0.25, me2.root.position.y + 1.0, me2.root.position.z + Math.cos(yy) * 0.25); this.tank.rotation.y = yy; } else this.tank.visible = false; }
    const h = this.held;
    this.heldRoot.visible = !!h && (H.mode === 'walk' || H.mode === 'sit');
    if (!h || !this.heldRoot.visible) return;
    const m = h.mesh, c = H.camera;
    if (third) {
      me.root.updateMatrixWorld(true);
      const hp = me.arms[1].hand.getWorldPosition(V());
      m.position.copy(hp); m.rotation.set(0, me.root.rotation.y, 0);
      if (h.id === 'plush' || h.id === 'megaphone') m.scale.setScalar(1);
      if (h.id === 'plush' || h.id === 'kinen' || h.id === 'keychain') { const yy = me.root.rotation.y; m.position.x += -Math.sin(yy) * 0.12 - Math.cos(yy) * 0.06; m.position.z += -Math.cos(yy) * 0.12 + Math.sin(yy) * 0.06; m.position.y -= 0.05; }   // 体の横から少し前へ(後ろから見える)
      if (h.id === 'bat') m.rotation.x = 0.3;
    } else {
      // 1 人称: 画面の右下に見える所
      const a = this.anim, lift = a ? Math.sin(Math.min(1, a.t / a.dur) * Math.PI) : 0;
      const big = h.id === 'plush' || h.id === 'mega' || h.id === 'megaphone';   // 大きな物は一人称では右下に小さめに(画面をふさがない)
      const off = h.id === 'bat' ? V(0.32, -0.42 + lift * 0.2, -0.55) : h.id === 'towel' ? V(0.3, -0.05 + lift * 0.25, -0.6) : big ? V(0.34, -0.42 + lift * 0.18, -0.62) : V(0.24, -0.28 + lift * 0.18, -0.5);
      if (big) m.scale.setScalar(0.55);
      m.position.copy(off.applyQuaternion(c.quaternion).add(c.position));
      m.quaternion.copy(c.quaternion);
      if (h.id === 'bat') m.rotateX(0.5 - lift * 1.6).rotateZ(-0.35);
      if (h.id === 'towel' && a) m.rotateZ(Math.sin(a.t * 18) * 0.8);
    }
  }
}
