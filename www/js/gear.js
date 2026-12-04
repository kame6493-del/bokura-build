// 11/28 夜 道具ガチャ → 11/30 夜 作り直し(持ち主「ゲーム内ポイント」「ガチャをドパドパ」「スパイクや道具を大量に」「球場は超絶高レア」
//   「球場は課金アイテムなので相応の難易度」「イベントを開いて運用」「バランスが崩壊しないように」)。表は docs/bp_gacha_events_1130.md。
// 引くのは遊んでたまる物だけ: BP(points.js。1 回 100・10 回 900)・無料の券・10 回の券(イベントのログインボーナス)。
//   お金で直接・間接に引く道は作らない(11/29 持ち主「全年齢のまま」)。前のアプリの課金(bp_gacha_*)とシーズンパスの毎日 1 回は外した。
//   → 12/1 10:40 持ち主「課金して追加ポイント買える」: アプリ版だけ BP を売る(shop/shop.js の __bpStore.bp・openBp)。引くのは今まで通り BP で、
//     無料の BP から先に使う(points.js の spend)。確率・中身・天井・メダル・半額・ステップアップは 有償の BP でも同じ。入口は BP の札の「＋」と、足りない時の「BP を買う」。
//   12/1 10:45 持ち主「球場が当たる説明はありますかね」: バナーの下に球場の札(確率・メダル交換・当たる球場の絵。押すと確率の球場の行へ)。ブラウザ版は 1 行で App Store へ。
// 道具: 守備の道具 4 種(グラブ・スパイク・リストバンド・アームスリーブ)× N/R/SR/SSR。付けると守備のキャリアの動きが少し良くなる(上限あり)。
//   効き方: 能力(肩・守備)に「その場だけ足す点」。点の帯は 11/30 夜に半分ほどに下げた(N 1〜2・R 2〜3・SR 3〜5・SSR 4〜8。実力のゲーム)
//   = 道具を何個足しても強さの上限は同じ(オンラインの釣り合いを崩さない)。同じ物が出ると Lv が 1 上がる(Lv5 の後は天井の点)。
// 球場(アプリ版だけ): まだ開いていない課金の球場が 0.2%(平均 500 回に 1 回)。1 回引くごとに球場メダル 1 枚、600 枚で好きな球場と交換。
//   毎日 30 分遊ぶ人で 1 つ 50〜60 日(¥300 で今すぐ買える方が早い = 課金の球場と食い合わない)。出てから 30 日の新しい球場は入れない(stadiums.js の since)。
//   当たった球場は localStorage の bp.won に残し、アプリの鍵(shop/gate.js の __ippomeOpen)が見る。
// 確率: N 51.8%・R 33%・SR 12%・SSR 3%・球場 0.2%(球場が無い時・ブラウザ版は N 52%)。10 回の 10 回目は SR 以上(SR 80%・SSR 20%)。
//   ピックアップ(events.js): SSR・SR の中で、その道具が出る割合を上げる(レア度ごとの確率は変えない)。
// 天井: 1 回引くごとに 1 点。100 点で SSR を 1 つ選べる。全部そろえると何かもらえる形(コンプガチャ)は作らない。確率は引く前の画面に全部出す。
// 保存は localStorage の r4walk.gear.v1(端末の中)。?nogear=1 で道具の効き目を 0。
// 12/1 長く楽しめる釣り合い(持ち主 10:55「長く楽しめるようなバランスにして」「課金圧も良い感じで」。表は docs/balance_1201.md):
//   限界突破の星: Lv5 の後も被るたびに数え(own.x)、1・3・6・10・15 枚目で ☆1〜☆5(own.st)。見た目だけ(札の縁が光る・☆の印)。能力は上がらない。
//     被りの天井の点(dupPt)は今まで通り付く(釣り合いの数は変えない)。
//   新しい道具: 2 週ごとに足す(events.js の items。終わったイベントの物も残す)。日付が来た物だけ ITEMS に入れる(syncWaves)。
//     一度見た道具の形は r4walk.gear.items.v1 に覚える(予定表から消えても、持っている道具は消えない)。強さはレア度の帯のまま。
//   毎週の課題の券(points.js の takeWeeklyGifts)は login で受け取る。
//   BP 月パス(アプリ版・shop/shop.js): BP が足りない時の「BP を買う」の下に 1 行だけ案内(入っていない人だけ)。入っている人は有償の BP の行に「月パス」。
// 12/1 夜 持ち主「課金圧ですが良い感じになるようにしてください」: 引くボタンより目立っていた緑の「BP を買う」と月パスの行(BP が 900 より少ないと毎回出ていた)を外し、
//   閉じられる小さな案内 1 つ(offerHtml)に替えた。出すのは 天井まであと少し(あと 30 回以内で BP が届かない)・期間限定のパック(本当の期間)・10 回に足りない の順に 1 つだけ。
//   同じ案内は 1 日 1 回(その日に最初に開いた時だけ。開いている間は描き直しても残る)・× で 3 日出さない(r4walk.monet.v1)。得は数で(あと何回・何 BP・月パスの 1 回あたり)。
//   BP が足りない引くボタンは灰色のまま押せて、押すと「あと ○ BP」を書いた BP を買う画面へ(自分で押した時だけ)。入口の「＋」はそのまま。ブラウザ版(売り場が無い)は前のまま押せない。
import * as Pt from './points.js?v=1130a';
import * as Ev from './events.js?v=1130a';
import { STADIUMS } from './stadiums.js';
import * as G3 from './gacha3d.js?v=1201jank';    // 12/1 3D の演出(夜の球場・打球・一人称のグラブで捕る・光の柱・花火・総立ち)。使えない端末は下の 2D
import * as GS from './gachasfx.js?v=1201a';   // 12/1 ガチャの音(効果音ラボ。audio/manifest.json の gacha)
import * as GP from './gachaplus.js?v=1201a';  // 12/1 毎日最初の 1 回は半額・ステップアップ・今日のピックアップ・図鑑・10 回のシェア
import COS from './cosmetics.js';   // 12/1 夜 第7弾の着せ替え(見た目だけ)
// 12/1 夜 持ち主 20:05「課金圧は、案内を増やすのではなく、欲しくなる物を増やして強める」: 第7弾「ナイターの主役」の着せ替え 24 種(js/cosmetics.js の W7)を、
//   始まりの日(W7.from)からガチャの中身に足す(slot: 'cos')。強さは 0(bonusOf)。付ける所は ロッカー(着せ替え)で、道具の枠には付かない。
//   レア度ごとの確率・10 回目の確定・天井・メダル・半額・ステップアップ・BP の値段は変えない(レア度の中の 1 つずつの割合が、物が増えた分だけ薄まる)。
//   同じ着せ替えがまた出た時は、Lv の代わりに天井の点(N 1・R 2・SR 5・SSR 20。道具の Lv5 の後と同じ)。
//   一部(SR 4・R 4)は BP で直接買える(buyCos。SR 2,800・R 1,400 BP)。買った物もガチャで出た物と同じく own に入る。

const KEY = 'r4walk.gear.v1';
export const SLOTS = {
  glove: { name: 'グラブ', ab: 'field', eff: 'reach', what: 'グラブの届く幅・飛び込み' },
  spike: { name: 'スパイク', ab: 'field', eff: 'start', what: '一歩目・走る速さ' },
  band: { name: 'リストバンド', ab: 'arm', eff: 'arm', what: '送球の速さ' },
  sleeve: { name: 'アームスリーブ', ab: 'arm', eff: 'aim', what: '送球の正確さ' },
};
export const SLOT_KEYS = Object.keys(SLOTS);
export const RAR = {
  // 11/30 夜 持ち主「あくまでもプレイヤーの実力で戦うゲーム」: 点の帯を半分ほどに下げた(前は N 1〜3・R 3〜6・SR 5〜10・SSR 8〜18)。
  //   SSR 一式 Lv5 でも能力 +8 まで = 動きの差は小さく、打球の読みと捕り方が一番効く。
  N: { p: 0.52, base: 1, max: 2, dupPt: 1, col: '#9aa7b8' },
  R: { p: 0.33, base: 2, max: 3, dupPt: 2, col: '#3f8cff' },
  SR: { p: 0.12, base: 3, max: 5, dupPt: 5, col: '#b45cff' },
  SSR: { p: 0.03, base: 4, max: 8, dupPt: 20, col: '#ffc21a' },
};
export const RAR_KEYS = ['SSR', 'SR', 'R', 'N'];
export const LV_MAX = 5, PITY = 100;
export const STAR_AT = [1, 3, 6, 10, 15], STAR_MAX = 5;   // 12/1 Lv5 の後の被りの数で ☆1〜☆5(見た目だけ)
export const starOf = (o) => (o ? STAR_AT.filter((n) => (+o.x || 0) >= n).length : 0);
export const starNext = (o) => { const x = (o && +o.x) || 0, n = STAR_AT.find((k) => k > x); return n ? n - x : 0; };   // 次の ☆ まであと何枚(0 = ☆5)
export const ST_P = 0.002, ST_MEDALS = 600;
export const TEN_SR = { SR: 0.8, SSR: 0.2 };
// 道具の一覧。[id, slot, rar, name, 色, 絵の元(無ければ自分の id), 絵の色を回す角度]
// 11/30 夜 足した物は、同じ道具・同じレア度の絵の色を回して使う(ChatGPT の絵ができたら img/gear/items/<id>.webp に置き、絵の元を外す)
const RAW = [
  ['g_n1', 'glove', 'N', '練習用グラブ', '#8a5a2b'], ['g_n2', 'glove', 'N', '草野球グラブ', '#a0703a'],
  ['g_r1', 'glove', 'R', '硬式グラブ 赤土', '#b0402a'], ['g_r2', 'glove', 'R', '硬式グラブ 紺', '#24408a'],
  ['g_sr1', 'glove', 'SR', '職人のグラブ 金糸', '#6a3a1a'], ['g_sr2', 'glove', 'SR', '名手モデル 漆黒', '#222222'],
  ['g_ssr1', 'glove', 'SSR', '黄金のグラブ', '#e0a81a'],
  ['s_n1', 'spike', 'N', '練習用スパイク', '#333333'], ['s_n2', 'spike', 'N', '白のスパイク', '#e8e8e8'],
  ['s_r1', 'spike', 'R', '軽量スパイク 赤', '#c0282a'], ['s_r2', 'spike', 'R', '軽量スパイク 青', '#1f5fd0'],
  ['s_sr1', 'spike', 'SR', '俊足スパイク 稲妻', '#f0c020'], ['s_sr2', 'spike', 'SR', '一歩目スパイク 翠', '#1fa060'],
  ['s_ssr1', 'spike', 'SSR', '疾風のスパイク', '#ffd23a'],
  ['b_n1', 'band', 'N', '綿のリストバンド', '#e8e8e8'], ['b_n2', 'band', 'N', '二重リストバンド', '#2a3a6a'],
  ['b_r1', 'band', 'R', '強肩バンド 赤', '#c8323a'], ['b_r2', 'band', 'R', '強肩バンド 紺', '#1b2a6e'],
  ['b_sr1', 'band', 'SR', '剛腕バンド 炎', '#ff6a1a'], ['b_sr2', 'band', 'SR', '剛腕バンド 氷', '#5ac8ff'],
  ['b_ssr1', 'band', 'SSR', '豪腕の金バンド', '#ffcf3a'],
  ['a_n1', 'sleeve', 'N', '練習用スリーブ', '#e8e8e8'], ['a_n2', 'sleeve', 'N', '黒のスリーブ', '#222222'],
  ['a_r1', 'sleeve', 'R', '制球スリーブ 緑', '#2f8a4a'], ['a_r2', 'sleeve', 'R', '制球スリーブ 紺', '#1f3570'],
  ['a_sr1', 'sleeve', 'SR', '精密スリーブ 銀', '#c0c8d4'], ['a_sr2', 'sleeve', 'SR', '星のスリーブ', '#2a2a6a'],
  ['a_ssr1', 'sleeve', 'SSR', '必中のスリーブ', '#ffd23a'],
];
// 11/30 夜 足した道具(色の名前 × 道具。絵は元の絵の色を回す)
const MORE = {
  glove: { pre: 'g', N: [['少年グラブ 黄', 'g_n1', 40], ['合皮グラブ 灰', 'g_n2', 180], ['軟式グラブ 橙', 'g_n1', 20], ['軟式グラブ 青', 'g_n2', 200]],
    R: [['硬式グラブ 若草', 'g_r1', 110], ['硬式グラブ 桜', 'g_r1', 320], ['硬式グラブ 空', 'g_r2', -30], ['硬式グラブ 橙', 'g_r1', 20], ['硬式グラブ 紫', 'g_r2', 60], ['硬式グラブ 深緑', 'g_r2', -100]],
    SR: [['職人のグラブ 紅蓮', 'g_sr1', -30], ['名手モデル 白銀', 'g_sr2', 0, 'inv'], ['職人のグラブ 群青', 'g_sr1', 200], ['名手モデル 翡翠', 'g_sr1', 120]],
    SSR: [['白金のグラブ', 'g_ssr1', 180], ['雪華のグラブ', 'g_ssr1', 160]] },
  spike: { pre: 's', N: [['練習用スパイク 紺', 's_n1', 0], ['白のスパイク 赤線', 's_n2', 0], ['ジュニアスパイク', 's_n1', 0], ['草野球スパイク', 's_n2', 0]],
    R: [['軽量スパイク 緑', 's_r1', 120], ['軽量スパイク 橙', 's_r1', 25], ['軽量スパイク 紫', 's_r2', 60], ['軽量スパイク 桃', 's_r1', 330], ['軽量スパイク 空', 's_r2', -20], ['軽量スパイク 黒金', 's_r1', 40]],
    SR: [['俊足スパイク 紅', 's_sr1', -50], ['一歩目スパイク 蒼', 's_sr2', 90], ['俊足スパイク 桜', 's_sr1', 290], ['一歩目スパイク 紫電', 's_sr2', 150]],
    SSR: [['迅雷のスパイク', 's_ssr1', 190], ['流星のスパイク', 's_ssr1', 250]] },
  band: { pre: 'b', N: [['綿のリストバンド 黄', 'b_n1', 0], ['二重リストバンド 赤', 'b_n2', 150], ['綿のリストバンド 緑', 'b_n1', 0], ['二重リストバンド 緑', 'b_n2', -100]],
    R: [['強肩バンド 緑', 'b_r1', 120], ['強肩バンド 橙', 'b_r1', 25], ['強肩バンド 紫', 'b_r2', 60], ['強肩バンド 空', 'b_r2', -30], ['強肩バンド 桃', 'b_r1', 330], ['強肩バンド 黒', 'b_r2', 0]],
    SR: [['剛腕バンド 雷', 'b_sr1', 40], ['剛腕バンド 翠', 'b_sr2', -70], ['剛腕バンド 紫苑', 'b_sr2', 80], ['剛腕バンド 紅白', 'b_sr1', -20]],
    SSR: [['紅白の豪腕バンド', 'b_ssr1', -40], ['白銀の豪腕バンド', 'b_ssr1', 180]] },
  sleeve: { pre: 'a', N: [['練習用スリーブ 紺', 'a_n1', 0], ['黒のスリーブ 白線', 'a_n2', 0], ['練習用スリーブ 灰', 'a_n1', 0], ['黒のスリーブ 赤線', 'a_n2', 0]],
    R: [['制球スリーブ 赤', 'a_r1', -120], ['制球スリーブ 橙', 'a_r1', -90], ['制球スリーブ 紫', 'a_r2', 60], ['制球スリーブ 空', 'a_r2', -30], ['制球スリーブ 桃', 'a_r1', 200], ['制球スリーブ 黄', 'a_r1', -60]],
    SR: [['精密スリーブ 金', 'a_sr1', 0, 'gold'], ['星のスリーブ 紅', 'a_sr2', 120], ['精密スリーブ 青', 'a_sr1', 0, 'blue'], ['雪のスリーブ', 'a_sr2', -60]],
    SSR: [['百発のスリーブ', 'a_ssr1', 180], ['極光のスリーブ', 'a_ssr1', 120]] },
};
const ITEMS0 = RAW.map(([id, slot, rar, name, col]) => ({ id, slot, rar, name, col, art: id, dh: 0 }));
for (const [slot, M] of Object.entries(MORE)) {
  for (const r of RAR_KEYS) {
    const have = ITEMS0.filter((x) => x.slot === slot && x.rar === r).length;
    (M[r] || []).forEach(([name, art, dh, fx], i) => {
      const id = `${M.pre}_${r.toLowerCase()}${have + i + 1}`;
      ITEMS0.push({ id, slot, rar: r, name, col: (ITEMS0.find((x) => x.id === art) || {}).col || '#888', art, dh: dh || 0, fx: fx || '' });
    });
  }
}
export const ITEMS = ITEMS0;
export const BY_ID = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
// 12/1 新しい道具(events.js の items)。[id, 部位, レア度, 名前, 絵の元, 色を回す角度, 効果]。日付が来た物だけ足す。
// 12/1 昼 新しい道具 36 種の本物の絵(ChatGPT。img/gear/items/<id>.webp)。ここにある id は、予定表の絵の元・色替えに関係なく自分の絵を使う
//   (置いてある予定表・端末に覚えた形が古い絵の元のままでも本物の絵が出る)。元の絵は ui_renew_1201/gear_new/、切り出しは ui_renew_1201/tools/cut_gear_new.py
const NEW_ART = ['g_ssr4', 's_sr7', 'b_sr7', 'a_r9', 'g_r9', 's_n7', 'b_ssr4', 'g_sr7', 'a_sr7', 's_r9', 'b_r9', 'g_n7',
  'a_ssr4', 's_sr8', 'b_sr8', 'g_r10', 'a_r10', 'b_n7', 's_ssr4', 'g_sr8', 'a_sr8', 'b_r10', 's_r10', 'a_n7',
  'g_ssr5', 'b_sr9', 's_sr9', 'a_r11', 'g_r11', 's_n8', 'b_ssr5', 'a_sr9', 'g_sr9', 's_r11', 'b_r11', 'g_n8'];
const BASE_ART = new Set([...RAW.map((r) => r[0]), ...NEW_ART]);
const PRE = { glove: 'g', spike: 's', band: 'b', sleeve: 'a' };
const WKEY = 'r4walk.gear.items.v1';
function waveItem(r, f) {
  const [id, slot, rar, name, art0, dh, fx] = r;
  if (!SLOTS[slot] || !RAR[rar] || !BASE_ART.has(art0)) return null;
  if (!new RegExp(`^${PRE[slot]}_${rar.toLowerCase()}[0-9]{1,3}$`).test(String(id))) return null;
  const own = BASE_ART.has(String(id)), art = own ? String(id) : art0;   // 12/1 昼 自分の絵がある物は色替えしない
  const col = (BY_ID[art0] || ITEMS.find((x) => x.slot === slot && x.rar === rar) || {}).col || '#888';
  return { id: String(id), slot, rar, name: String(name || '').slice(0, 16) || String(id), col, art, dh: own ? 0 : Math.max(-360, Math.min(360, +dh || 0)), fx: !own && ['inv', 'gold', 'blue'].includes(fx) ? fx : '', f, wave: 1, art0 };
}
let learned = (() => { try { const a = JSON.parse(localStorage.getItem(WKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } })();
// 12/1 夜 第7弾の着せ替え(始まりの日から。一度入れたら外さない)
const COS_KIND = { frame: 'カードの枠', uni: 'ユニフォーム', title: '称号', winfx: '勝ちの演出', gcolor: 'グラブの色', gpat: 'グラブの柄' };
// ChatGPT で作った絵がある物(img/gear/items/<id>.webp)。無い物は札の形を CSS で描く(cosArt)
// 12/1 夜 24 種とも ChatGPT の絵(12/1 昼の 36 種と同じ頼み方: 紺の地・3 列 x 2 行 1536x1024 を 4 枚。元の絵は ui_renew_1201/cos_w7/、切り出しは ui_renew_1201/tools/cut_cos_w7.py)
const COS_ART = new Set(['frame_n7aurora', 'frame_n7hanabi', 'title_n7star', 'uni_n7gold', 'frame_n7neon', 'frame_n7moon', 'frame_n7board', 'uni_n7navyred', 'uni_n7violet', 'title_n7ace', 'winfx_n7gold', 'gp_n7galaxy',
  'uni_n7forest', 'uni_n7orange', 'uni_n7sock', 'frame_n7tower', 'title_n7dive', 'title_n7night', 'winfx_n7blue', 'gc_n7navy', 'title_n7rookie', 'frame_n7dusk', 'gc_n7gray', 'winfx_n7white']);
let cosNew = false;   // 着せ替えが新しく手に入った(保存の後でロッカー・選手カードに知らせる)
function syncCos() {
  let add = 0;
  try {
    if (!COS.w7Open()) return 0;
    for (const c of COS.W7_ITEMS()) {
      if (BY_ID[c.id] || !RAR[c.w7.rar]) continue;
      const x = { id: c.id, slot: 'cos', rar: c.w7.rar, name: c.name, col: RAR[c.w7.rar].col, art: c.id, dh: 0, fx: '', cos: c.kind, bp: c.bp || 0, w7: 1 };
      ITEMS.push(x); BY_ID[x.id] = x; add++;
    }
  } catch (e) { /* 着せ替えが読めない時は道具だけ */ }
  return add;
}
export const slotName = (x) => (x && x.cos ? '着せ替え' : (SLOTS[x && x.slot] || {}).name || '');
export const slotWhat = (x) => (x && x.cos ? `${COS_KIND[x.cos] || ''}・見た目だけ(能力は変わりません)` : (SLOTS[x && x.slot] || {}).what || '');
export function syncWaves() {
  syncCos();
  let src = []; try { src = Ev.waveItems(); } catch (e) { src = []; }
  const t = Ev.nowT ? Ev.nowT() : Date.now(); let add = 0, learn = false;
  const cand = learned.map((x) => ({ r: [x.id, x.slot, x.rar, x.name, x.art, x.dh, x.fx], f: x.f }));
  for (const W of src) for (const r of W.items) cand.push({ r, f: W.f });
  for (const { r, f } of cand) {
    if (!(f <= t)) continue;
    const x = waveItem(r, f); if (!x) continue;
    if (!learned.some((y) => y.id === x.id)) { learned.push({ id: x.id, slot: x.slot, rar: x.rar, name: x.name, art: x.art0, dh: +r[5] || 0, fx: r[6] || '', f }); learn = true; }   // 12/1 昼 覚えるのは予定表の絵の元(前の版に戻しても消えない)
    if (BY_ID[x.id]) continue;
    ITEMS.push(x); BY_ID[x.id] = x; add++;
  }
  if (learn) try { localStorage.setItem(WKEY, JSON.stringify(learned)); } catch (e) { /* */ }
  return add;
}
// 次に来る新しい道具の回(予定表にある物。始まりと数)。図鑑の「次の新しい道具」に出す
export function nextWave() { try { const t = Ev.nowT(); const W = Ev.waveItems().filter((w) => w.f > t).sort((a, b) => a.f - b.f)[0]; return W ? { f: W.f, n: W.items.length } : null; } catch (e) { return null; } }
const inRar = (r) => ITEMS.filter((x) => x.rar === r);
export const bonusOf = (id, lv) => { const x = BY_ID[id]; if (!x || x.cos) return 0; const R = RAR[x.rar], l = Math.max(1, Math.min(LV_MAX, lv || 1)); return Math.round((R.base + (R.max - R.base) * (l - 1) / (LV_MAX - 1)) * 2) / 2; };

// ------------------------------------------------------------ 球場(アプリ版だけ)
const appShop = () => { try { return !!(window.IPPOME_APP && window.IPPOME_APP.mode === 'shop') || /[?&]gcst=1/.test(location.search); } catch (e) { return false; } };
export function wonStadiums() { try { const a = JSON.parse(localStorage.getItem('bp.won') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function addWon(id) { const a = wonStadiums(); if (!a.includes(id)) a.push(id); try { localStorage.setItem('bp.won', JSON.stringify(a)); } catch (e) { /* */ } }
const isOpenSt = (id) => { try { if (wonStadiums().includes(id)) return true; return window.__ippomeOpen ? !!window.__ippomeOpen(id) : false; } catch (e) { return false; } };
// ガチャに入る球場: 課金の球場で、まだ開いていない・出てから 30 日たった物
export function stPool() {
  if (!appShop()) return [];
  const t = Date.now();
  return STADIUMS.filter((s) => s.paid && !isOpenSt(s.id) && !(s.since && Date.parse(s.since) + 30 * 86400000 > t));
}
const stName = (id) => (STADIUMS.find((s) => s.id === id) || {}).name || id;
// 12/1 BP を売る売り場(アプリ版でストアに BP の品がある時だけ。ブラウザ版は null)
const bpStore = () => { try { const B = window.__bpStore; return B && B.bp && typeof B.openBp === 'function' ? B : null; } catch (e) { return null; } };
const APPSTORE = 'https://apps.apple.com/jp/app/id6837152603';

// ------------------------------------------------------------ 確率の表
function rarTable() {
  const st = stPool().length > 0;
  return { ST: st ? ST_P : 0, SSR: RAR.SSR.p, SR: RAR.SR.p, R: RAR.R.p, N: RAR.N.p - (st ? ST_P : 0) };
}
// レア度の中の 1 つずつ(ピックアップの分を先に取る)
// 12/1 イベントのピックアップ + 今日のピックアップ(gachaplus.js)。先の物から割合を取り、残りを等分(レア度ごとの確率は変えない)
function within(r) {
  const L = inRar(r), out = {}, fixed = {}; let rest = 1;
  for (const pk of GP.pickups(Ev.pickup())) {
    const ids = pk.ids.filter((id) => BY_ID[id] && BY_ID[id].rar === r && !(id in fixed)); if (!ids.length) continue;
    const sh = Math.min(pk.share, rest); for (const id of ids) fixed[id] = sh / ids.length; rest -= sh;
  }
  const others = L.filter((x) => !(x.id in fixed));
  for (const x of L) out[x.id] = x.id in fixed ? fixed[x.id] : rest / others.length;
  if (!others.length) { const t = Object.values(out).reduce((a, b) => a + b, 0) || 1; for (const k in out) out[k] /= t; }
  return out;
}
export function rateTable() {
  const T = rarTable(), one = {}, ten = {};
  for (const r of RAR_KEYS) { const w = within(r); for (const id in w) { one[id] = T[r] * w[id]; ten[id] = (TEN_SR[r] || 0) * w[id]; } }
  const pool = stPool(); for (const s of pool) one['st:' + s.id] = T.ST / pool.length;
  return { one, ten, T };
}

// ------------------------------------------------------------ 保存
const fresh = () => ({ v: 2, own: {}, eq: { glove: null, spike: null, band: null, sleeve: null }, pt: 0, free: 0, ten: 0, stm: 0, pulls: 0, owed: [], grants: {}, hist: [], seen: 0 });
export function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') { const d = fresh(); return { ...d, ...j, eq: { ...d.eq, ...(j.eq || {}) }, own: j.own || {}, grants: j.grants || {}, owed: Array.isArray(j.owed) ? j.owed : [] }; } } catch (e) { /* 新しく */ }
  return fresh();
}
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 残せなくても遊べる */ } try { window.dispatchEvent(new CustomEvent('bp:gear')); } catch (e) { /* */ } if (cosNew) { cosNew = false; try { COS.fire(); } catch (e) { /* */ } } }
// 12/1 夜 第7弾の着せ替えを BP で直接買う(SR 2,800・R 1,400。SSR・N は買えない)。返り: { ok, msg }
export function buyCos(id) {
  syncCos();
  const x = BY_ID[id]; if (!x || !x.cos || !(x.bp > 0)) return { ok: false, msg: 'この着せ替えは BP では買えません' };
  const S = load(); if (S.own[id]) return { ok: false, msg: 'もう持っています' };
  if (Pt.balance() < x.bp) return { ok: false, need: x.bp - Pt.balance(), msg: `あと${(x.bp - Pt.balance()).toLocaleString()} BP で買えます` };
  if (!Pt.spend(x.bp, '着せ替え')) return { ok: false, msg: 'BP が足りません' };
  const S2 = load(); S2.own[id] = { lv: 1, n: 1, t: Date.now(), bp: x.bp }; cosNew = true; save(S2);
  return { ok: true, msg: `「${x.name}」を ${x.bp.toLocaleString()} BP で買いました。ロッカーで使えます` };
}
export const cosBp = (id) => { syncCos(); const x = BY_ID[id]; return x && x.cos && x.bp > 0 ? x.bp : 0; };
const off = () => { try { return /[?&]nogear=1/.test(location.search); } catch (e) { return false; } };
export function bonus(S0) {
  const S = S0 || load(), out = { reach: 0, start: 0, arm: 0, aim: 0 };
  if (off()) return out;
  for (const k of SLOT_KEYS) { const id = S.eq[k], o = id && S.own[id]; if (o && BY_ID[id]) out[SLOTS[k].eff] = bonusOf(id, o.lv); }
  return out;
}
export function bestTag(S0) {
  const S = S0 || load(); let best = null, bv = -1;
  for (const k of SLOT_KEYS) { const id = S.eq[k], o = id && S.own[id]; if (!o || !BY_ID[id]) continue; const v = RAR_KEYS.length - RAR_KEYS.indexOf(BY_ID[id].rar) + o.lv / 10; if (v > bv) { bv = v; best = `${id}:${o.lv}`; } }
  return best;
}
export const parseTag = (t) => { const m = /^([a-z0-9_]{1,12}):([1-5])$/.exec(String(t || '')); return m && BY_ID[m[1]] ? { id: m[1], lv: +m[2], item: BY_ID[m[1]] } : null; };

// ------------------------------------------------------------ 引く
function rnd() { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); } }
function pickKey(tbl) { let u = rnd(), acc = 0; const ks = Object.keys(tbl); for (const k of ks) { acc += tbl[k] || 0; if (u < acc) return k; } return ks[ks.length - 1]; }
// 試験だけ(127.0.0.1 で ?gcdemo=st の時、次の 1 回目を球場に。録画用)
let demoSt = (() => { try { return /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /[?&]gcdemo=st/.test(location.search); } catch (e) { return false; } })();
function draw1(sure) {
  if (demoSt && !sure) { demoSt = false; const P = stPool(); if (P.length) return { st: P[0].id }; }
  const T = rarTable();
  const r = sure ? pickKey(TEN_SR) : pickKey({ ST: T.ST, SSR: T.SSR, SR: T.SR, R: T.R, N: T.N });
  if (r === 'ST') { const P = stPool(); if (P.length) return { st: P[Math.floor(rnd() * P.length) % P.length].id }; }
  const rr = r === 'ST' ? 'N' : r;
  return BY_ID[pickKey(within(rr))];
}
// 12/1 ステップアップの確定の枠(gachaplus.js の STEPS)。tbl は { SR: 0.8, SSR: 0.2 } など
function drawSure(tbl) { return BY_ID[pickKey(within(pickKey(tbl)))]; }
function gain(S, x) {
  if (x.cos) {   // 12/1 夜 着せ替え: はじめては NEW(ロッカーで使える)、また出たら天井の点(Lv は無い)
    const o = S.own[x.id]; let kind = 'new', pt = 0;
    if (!o) { S.own[x.id] = { lv: 1, n: 1, t: Date.now() }; cosNew = true; }
    else { o.n++; pt = RAR[x.rar].dupPt; S.pt += pt; kind = 'max'; }
    return { id: x.id, rar: x.rar, kind, lv: 0, pt, eq: false, star: 0, cos: x.cos };
  }
  const o = S.own[x.id]; let kind = 'new', pt = 0;
  if (!o) S.own[x.id] = { lv: 1, n: 1, t: Date.now() };
  else { o.n++; if (o.lv < LV_MAX) { o.lv++; kind = 'lvup'; } else { pt = RAR[x.rar].dupPt; S.pt += pt; kind = 'max'; const s0 = starOf(o); o.x = (+o.x || 0) + 1; o.st = starOf(o); if (o.st > s0) kind = 'star'; } }   // 12/1 Lv5 の後は ☆ も数える(天井の点は今まで通り)
  const cur = S.eq[x.slot], cb = cur && S.own[cur] && BY_ID[cur] ? bonusOf(cur, S.own[cur].lv) : -1;
  let eq = false;
  if (bonusOf(x.id, S.own[x.id].lv) > cb) { S.eq[x.slot] = x.id; eq = true; }
  return { id: x.id, rar: x.rar, kind, lv: S.own[x.id].lv, pt, eq, star: starOf(S.own[x.id]) };   // 12/1 star = ☆ の数(st は球場の id に使っている)
}
function gainSt(S, id) { addWon(id); return { st: id, rar: 'ST', kind: 'new' }; }
// n 回引く。src: 'bp'(BP を使う) | 'free'(1 回の券) | 'ten'(10 回の券)
export function pull(n, src) {
  syncWaves();   // 12/1 日付が来た新しい道具を入れてから引く
  const S = load(), out = []; let step = null;
  if (src === 'free') { if (S.free < n) return null; S.free -= n; }
  else if (src === 'ten') { if (S.ten < 1) return null; S.ten -= 1; n = 10; }
  else if (src === 'bp') { const half = n === 1 && GP.halfOk(); if (!Pt.spend(n >= 10 ? Pt.COST10 : half ? GP.HALF : Pt.COST1 * n)) return null; if (half) GP.useHalf(); }   // 12/1 毎日最初の 1 回は半額
  else if (src === 'step') { step = GP.stepNow(); if (!Pt.spend(step.cost)) return null; n = 10; GP.stepAdvance(); }   // 12/1 ステップアップ 10 回
  else return null;
  const medal = stPool().length > 0;
  for (let i = 0; i < n; i++) {
    const sure = step ? GP.stepSure(step, i) : null;
    const x = sure ? drawSure(sure) : draw1(!step && n >= 10 && i === n - 1);
    out.push(x && x.st ? gainSt(S, x.st) : gain(S, x));
    S.pt += 1; S.pulls++; if (medal) S.stm += 1;
  }
  S.hist = out.map((r) => ({ id: r.id || 'st:' + r.st, t: Date.now() })).concat(S.hist).slice(0, 30);
  save(S);
  return out;
}
export function exchange(id) {
  const S = load(), x = BY_ID[id]; if (!x || x.rar !== 'SSR' || S.pt < PITY) return null;
  if (x.cos && S.own[id]) return null;   // 12/1 夜 持っている着せ替えは天井で選べない(点が無駄になる)
  S.pt -= PITY; const r = gain(S, x); r.pity = true; save(S); return r;
}
export function exchangeSt(id) {
  const S = load(); if (S.stm < ST_MEDALS || !stPool().some((s) => s.id === id)) return null;
  S.stm -= ST_MEDALS; save(S); return gainSt(S, id);
}
export function equip(slot, id) { const S = load(); if (!SLOTS[slot]) return; if (id && (!S.own[id] || BY_ID[id].slot !== slot)) return; S.eq[slot] = id || null; save(S); }
export function grant(key, n) {
  const S = load(); if (S.grants[key]) return 0;
  S.grants[key] = Date.now(); S.free += n; save(S);
  return n;
}
// イベントのログインボーナス・交換所の品を受け取る(points.js・events.js から)
export function applyGift(g) {
  if (!g) return [];
  const S = load(), got = [];
  if (g.tix) { S.free += g.tix; got.push(`1回の券${g.tix}枚`); }
  if (g.ten) { S.ten += g.ten; got.push(`10回の券(10回目は SR 以上)${g.ten}枚`); }
  if (g.stm && stPool().length) { S.stm += g.stm; got.push(`球場メダル${g.stm}枚`); }
  if (g.bp) got.push(`${g.bp} BP`);
  save(S);
  if (g.item && BY_ID[g.item]) { const S2 = load(); gain(S2, BY_ID[g.item]); save(S2); got.push(BY_ID[g.item].name); }
  return got;
}
// 前のアプリの課金で引けていなかった分(11/30 夜 からは売っていない。残っていた時だけ)
export function settleOwed() {
  const S = load(); if (!S.owed.length) return [];
  const all = []; const n = S.owed.reduce((a, o) => a + (o.n || 0), 0); S.owed = []; save(S);
  if (n > 0) { const S2 = load(); S2.free += n; save(S2); const r = pull(n, 'free'); if (r) all.push(...r); }
  return all;
}

// ------------------------------------------------------------ 画面
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => (v * 100 >= 10 ? (v * 100).toFixed(1) : (v * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) + '%';
// 12/1 夜 着せ替えの札の中の絵: ChatGPT の絵があればそれ、無ければ着せ替えの形(枠・ユニフォームの色・称号の字・紙吹雪の色・グラブの色)を CSS で
const hx = (n) => '#' + ((+n || 0) >>> 0).toString(16).padStart(6, '0');
function cosArt(x) {
  if (COS_ART.has(x.id)) return `<i class="gcArt" style="background-image:url('img/gear/items/${x.art}.webp')"></i>`;
  const c = COS.get(x.id) || {};
  if (x.cos === 'frame') return `<i class="gcArt gcCos fr"><i class="${COS.frameClass(x.id)}"></i></i>`;
  if (x.cos === 'uni' && c.u) return `<i class="gcArt gcCos uni" style="--j:${hx(c.u.jersey)};--p:${hx(c.u.pants)};--s:${hx(c.u.sock)};--t:${hx(c.u.stripe != null ? c.u.stripe : c.u.jersey)}"><s></s></i>`;
  if (x.cos === 'title') return `<i class="gcArt gcCos ttl"><b class="${c.glow ? 'bpTtl-' + c.glow : ''}">${esc(c.name || '')}</b></i>`;
  if (x.cos === 'winfx' && c.win) return `<i class="gcArt gcCos wfx" style="${c.win.map((v, i) => `--c${i + 1}:${v}`).join(';')}"></i>`;
  if (x.cos === 'gcolor') return `<i class="gcArt gcCos gl" style="--c:${hx(c.c)};--st:${hx(c.st)}"></i>`;
  if (x.cos === 'gpat') return `<i class="gcArt gcCos gp" style="--c:${hx(c.pc)}"></i>`;
  return '<i class="gcArt"></i>';
}
export function iconHtml(id, lv, cls, st) {
  const x = BY_ID[id]; if (!x) return '';
  if (x.cos) return `<i class="gcIc r${x.rar} s-cos${cls ? ' ' + cls : ''}" style="--gc:${x.col}">${cosArt(x)}<em>${x.rar}</em></i>`;
  st = Math.max(0, Math.min(STAR_MAX, +st || 0));   // 12/1 ☆(見た目だけ。札の縁が光る)
  const f = x.fx === 'inv' ? 'grayscale(1) brightness(1.6)' : x.fx === 'gold' ? 'sepia(1) saturate(3) hue-rotate(5deg) brightness(1.1)' : x.fx === 'blue' ? 'sepia(1) saturate(3) hue-rotate(180deg)' : x.dh ? `hue-rotate(${x.dh}deg) saturate(1.15)` : '';
  return `<i class="gcIc r${x.rar} s-${x.slot}${st ? ' st' + st : ''}${cls ? ' ' + cls : ''}" style="--gc:${x.col}"><i class="gcArt" style="background-image:url('img/gear/items/${x.art}.webp')${f ? `;filter:${f}` : ''}"></i><em>${x.rar}</em>${lv ? `<b>Lv${lv}</b>` : ''}${st ? `<i class="gcStar" aria-label="☆${st}">${'★'.repeat(st)}</i>` : ''}</i>`;
}
const stIcon = (id, cls) => `<i class="gcIc rST${cls ? ' ' + cls : ''}"><i class="gcArt st" style="background-image:url('img/stadium_thumbs/${id}.jpg')"></i><em>球場</em></i>`;
let moreOpen = false;   // 12/3 ガチャの画面の「くわしく」が開いているか
let el = null, busy = false, onClose = null, view = 'main', toast = '', toastT = 0;   // 12/1 toastT: 開いた時の知らせ(ログイン・毎週の課題の券)は 8 秒のあいだ 描き直しても消さない(予定表を読み終えた描き直しで すぐ消えていた)
function root() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'gcScreen'; el.className = 'gcScreen hide';
  document.body.appendChild(el);
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation());
  el.addEventListener('click', onClick);
  el.addEventListener('toggle', (e) => { const d = e.target; if (d && d.classList && d.classList.contains('gcMore')) moreOpen = d.open; }, true);   // 12/3 「くわしく」の開け閉めを描き直しても残す
  return el;
}
// その日のログイン(BP・イベントのボーナス)。キャリアの画面とガチャの画面を開いた時に呼ぶ。返り: 受け取った物の文
export function login() {
  const out = [];
  try { for (const g of Pt.dailyLogin()) { const t = g.gift ? applyGift(g.gift) : (g.bp ? [`${g.bp} BP`] : []); if (t.length) out.push(`${g.why}: ${t.join('・')}`); } } catch (e) { /* なし */ }
  try { const n = Pt.takeWeeklyGifts(); if (n > 0) out.push(`毎週の課題: ${applyGift({ tix: n }).join('・')}`); } catch (e) { /* なし */ }   // 12/1 毎週の課題の券
  return out;
}
export function open(opt = {}) {
  root(); onClose = opt.onClose || null; view = 'main'; openSeq = Date.now();   // 12/1 夜 案内は開いた時ごと
  try { GP.hook(el); GS.preload(); } catch (e) { /* */ }
  try { Ev.refresh().then((ok) => { if (ok && isOpen() && !gx) render(); });   /* 11/30 深夜 演出の途中は描き直さない */ } catch (e) { /* */ }
  const lg = login(); toast = lg.join('\n'); toastT = Date.now();
  const got = settleOwed();
  el.classList.remove('hide'); render();
  if (got.length) showResults(got, '前の購入の分を引きました');
  setTimeout(() => { try { if (isOpen() && !gx && G3.warm) G3.warm(); } catch (e) { /* */ } }, 450);   // 12/1 ガクつきの直し: 3D の演出を先に作っておく(gacha3d.js の warm)
  try { window.__app && window.__app.setOverlay && window.__app.setOverlay(true); } catch (e) { /* */ }
}
export function close() { if (!el) return; gxClear(); try { G3.dispose(); } catch (e) { /* */ } el.classList.add('hide'); el.innerHTML = ''; const f = onClose; onClose = null; if (f) try { f(); } catch (e) { /* */ } }
export const isOpen = () => !!el && !el.classList.contains('hide');
function slotsHtml(S) {
  const B = bonus(S);
  return `<div class="gcSlots">${SLOT_KEYS.map((k) => { const id = S.eq[k], o = id && S.own[id];
    return `<button class="gcSlot" data-slot="${k}">${id && BY_ID[id] ? iconHtml(id, o.lv, '', starOf(o)) : '<i class="gcIc empty"><i class="gcArt"></i></i>'}<span><b>${esc(SLOTS[k].name)}</b><small>${id && BY_ID[id] ? esc(BY_ID[id].name) : 'なし'}</small><small class="gcEff">${esc(SLOTS[k].what)} ${B[SLOTS[k].eff] ? '+' + B[SLOTS[k].eff] : '±0'}</small></span></button>`; }).join('')}</div>`;
}
function eventsHtml() {
  const A = Ev.active(), U = Ev.upcoming();
  if (!A.length && !U.length) return '';
  const card = (E) => {
    const L = E.login ? Pt.eventLoginState(E.id) : null, M = E.medal ? Ev.medals(E.id) : null, pk = E.pickup && E.pickup === Ev.pickup() && E.pickup.ids.filter((id) => BY_ID[id]);   // 12/1 効いているピックアップだけ出す(重なった時に 効かない物を出さない)
    return `<div class="gcEv"><div class="gcEvH"><b>${esc(E.name)}</b><small>あと${Ev.daysLeft(E)}日</small></div>
      ${E.sub ? `<p>${esc(E.sub)}</p>` : ''}
      ${pk && pk.length ? `<div class="gcEvPk">${pk.map((id) => iconHtml(id, 0, 'sm')).join('')}<small>ピックアップ: ${pk.map((id) => `${esc(BY_ID[id].name)}(${BY_ID[id].rar}の中で${pct(within(BY_ID[id].rar)[id])})`).join('・')}</small></div>` : ''}
      ${E.items && E.items.length ? `<small class="gcEvNew">新しい道具${E.items.filter((r) => BY_ID[r[0]]).length}種が入りました(イベントが終わってもガチャに残ります)</small>` : ''}
      ${E.cosw ? cosWaveHtml() : ''}
      ${L ? `<div class="gcEvLg">${E.login.map((r, i) => `<i class="${i < L.n ? 'on' : ''}">${i + 1}<small>${r.bp ? r.bp + 'BP' : r.ten ? '10回券' : r.tix ? '券' + r.tix : r.stm ? (stPool().length ? 'メダル' + r.stm : '-') : ''}</small></i>`).join('')}</div>` : ''}
      ${M ? `<button class="gcLink" data-act="evshop:${esc(E.id)}">${esc(E.medal.name)} ${M.m}枚・交換所 ›</button>` : ''}</div>`;
  };
  return `<div class="gcEvs">${A.map(card).join('')}${U.map((E) => `<div class="gcEv next"><b>次のイベント: ${esc(E.name)}</b><small>${new Date(E.f).getMonth() + 1}/${new Date(E.f).getDate()}から</small></div>`).join('')}</div>`;
}
function missionsHtml() {
  const L = Pt.missions(); let W = null; try { W = Pt.weekly(); } catch (e) { W = null; }
  const row = (m) => `<div class="${m.done ? 'done' : ''}"><span>${esc(m.name)}</span><small>${m.done ? '達成' : `${m.p} / ${m.goal}`}</small></div>`;
  return `<div class="gcMis"><b>今日の課題 <small>1つ${Pt.MISSION_BP} BP</small></b>${L.map(row).join('')}
    ${W ? `<b class="gcMisW">今週の課題 <small>1つ1回の券1枚・月曜に入れ替わります</small></b>${W.list.map(row).join('')}` : ''}</div>`;   // 12/1毎週の課題
}
function render() {
  if (!el) return;
  try { syncWaves(); } catch (e) { /* */ }   // 12/1 日付が来た新しい道具
  if (view === 'rates') { el.innerHTML = ratesHtml(); GP.afterRender(el, view); return; }
  if (view.startsWith('slot:')) { el.innerHTML = slotPick(view.slice(5), load()); return; }
  if (view === 'pity') { el.innerHTML = pityHtml(load()); return; }
  if (view === 'stx') { el.innerHTML = stxHtml(load()); return; }
  if (view.startsWith('evshop:')) { el.innerHTML = evShopHtml(view.slice(7)); return; }
  if (view === 'cosbp') { el.innerHTML = cosBpHtml(load()); return; }   // 12/1 夜 第7弾の BP で買える着せ替え
  const S = load(), bp = Pt.balance(), T = rarTable(), pool = stPool(), owned = Object.keys(S.own).filter((id) => BY_ID[id]).length, mul = Ev.bpMul(), sto = bpStore();
  // 12/3 持ち主「ガチャの要件ごちゃごちゃしていて見づらい」: 並べ方と見せ方だけを変えた(文の中身・確率・値段・引く仕組みはそのまま)。
  //   上から: 見出し → 知らせ・有償の BP → 道具の札(短く) → レア度ごとの確率(全部出す)と「出る物と確率」 → 引くボタン → 半額・ステップアップ(gachaplus.js)
  //   → 天井・球場メダル → 球場の札 → イベント → 課題 → 付けている道具 → 「くわしく」(中身の数・Lv と☆・BP の決まり。開くと出る)。
  //   並びは DOM の順(gcTidy。ui_renew.css の order は gacha_tidy.css で消す)。確率の一覧は「出る物と確率」の画面に全部ある(隠さない)。
  const kinds = `グラブ・スパイク・リストバンド・アームスリーブ${ITEMS.filter((x) => !x.cos).length}種${ITEMS.some((x) => x.cos) ? `・着せ替え${ITEMS.filter((x) => x.cos).length}種(見た目だけ)` : ''}${pool.length ? `・まだ開いていない球場${pool.length}つ` : ''}`;
  el.innerHTML = `<div class="gcSheet gcTidy">
    <div class="gcTop"><button class="gcBack" data-act="close">戻る</button><h1>ガチャ</h1><span class="gcBp"><i>BP</i>${bp.toLocaleString()}</span>${sto ? '<button class="gcBpPlus" data-act="bpbuy" aria-label="BP を買う">＋</button>' : ''}</div>
    ${toast ? `<div class="gcToast">${esc(toast).replace(/\n/g, '<br>')}</div>` : ''}
    ${paidHtml()}
    <div class="gcHero"><div class="gcHeroArt"></div><div class="gcHeroTx"><b>守備の道具${pool.length ? ' と球場' : ''}</b><small>BP は試合・課題・ログインでたまります${mul > 1 ? `・いまイベントで${mul}倍` : ''}</small></div></div>
    <div class="gcKey">
      <div class="gcRates">${T.ST ? `<span class="rST">球場${pct(T.ST)}</span>` : ''}<span class="rSSR">SSR ${pct(T.SSR)}</span><span class="rSR">SR ${pct(T.SR)}</span><span class="rR">R ${pct(T.R)}</span><span class="rN">N ${pct(T.N)}</span></div>
      <button class="gcLink" data-act="rates">出る物と確率 ›</button>
    </div>
    <div class="gcPulls">
      <button class="gcPull" data-pull="bp1"${lackAttr(Pt.COST1, bp)}>1回<small>${Pt.COST1} BP</small></button>
      <button class="gcPull ten" data-pull="bp10"${lackAttr(Pt.COST10, bp)}>10回<small>${Pt.COST10} BP</small><em>10回目は SR 以上</em></button>
      ${S.ten > 0 ? `<button class="gcPull free" data-pull="ten"${busy ? ' disabled' : ''}>10回の券で引く<small>${S.ten}枚</small></button>` : ''}
      ${S.free > 0 ? `<button class="gcPull free" data-pull="free1"${busy ? ' disabled' : ''}>券で1回<small>${S.free}枚</small></button>` : ''}
      ${S.free >= 10 ? `<button class="gcPull free" data-pull="free10"${busy ? ' disabled' : ''}>券で10回<small>10回目は SR 以上</small></button>` : ''}
      ${sto ? offerHtml(S, bp, sto) : ''}
    </div>
    <div class="gcPity"><div class="gcBar"><i style="width:${Math.min(100, S.pt)}%"></i></div><span>道具の天井${Math.min(S.pt, PITY)} / ${PITY}</span>${S.pt >= PITY ? '<button class="gcPull sm" data-act="pity">SSR を選ぶ</button>' : `<small>あと${PITY - S.pt}回で SSR を1つ選べます</small>`}</div>
    ${pool.length ? `<div class="gcPity st"><div class="gcBar"><i style="width:${Math.min(100, S.stm / ST_MEDALS * 100)}%"></i></div><span>球場メダル${Math.min(S.stm, ST_MEDALS)} / ${ST_MEDALS}</span>${S.stm >= ST_MEDALS ? '<button class="gcPull sm" data-act="stx">球場を選ぶ</button>' : '<small>1回引くごとに1枚</small>'}</div>` : ''}
    ${stBanHtml(pool, T)}
    ${eventsHtml()}
    ${missionsHtml()}
    <h2 class="gcH">付けている道具 <small>集めた${owned} / ${ITEMS.length}</small></h2>
    ${slotsHtml(S)}
    <details class="gcMore"${moreOpen ? ' open' : ''}><summary><b>くわしく</b><small>中身・確率の一覧・Lv と☆・BP の決まり</small></summary><div class="gcMoreIn">
    <p class="gcNote"><b>中身</b>${kinds}</p>
    <button class="gcMoreRates" data-act="rates">出る物と確率(道具ごとの確率の一覧) ›</button>
    <p class="gcNote">同じ道具が出ると Lv が上がります(Lv${LV_MAX}まで。その後は天井の点と、被った数で☆1〜☆${STAR_MAX}が付きます。☆は見た目だけで、能力は上がりません)。道具の点は能力に足して効き、上限は1つあたり+${RAR.SSR.max}です。道具の差は小さく、打球の読みと捕り方(腕前)が一番効きます。</p>
    <p class="gcNote">${sto ? 'BP は遊んでたまるほか、ショップで買えます(有償の BP は購入から180日で消え、払い戻しはできません。引く時は遊んでためた BP から先に使います)。券・メダルは遊んでたまる物だけです。' : 'BP・券・メダルは遊んでたまる物だけです(お金では買えません)。'}集めた数の節目でもらえるのは見た目(称号・カードの枠)だけで、道具・BP・券はもらえません。</p>
    </div></details>
    <div class="gcRes hide"></div>
  </div>`;
  if (Date.now() - toastT > 8000) toast = '';
  GP.afterRender(el, view);   // 12/1 半額・ステップアップ・今日のピックアップ・図鑑(gachaplus.js)
}
// 12/1 有償の BP の残りと 消える日(一番早い物)
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
function paidHtml() {
  let L = []; try { L = Pt.paidLots(); } catch (e) { L = []; }
  const n = L.reduce((a, o) => a + o.n, 0), P = passInfo();
  if (!n && !P) return '';
  return `<div class="gcPaidL">${n ? `<span>有償の BP <b>${n.toLocaleString()}</b></span><small>${L[0].n.toLocaleString()} BP が${ymd(L[0].exp)}に消えます${L.length > 1 ? `・ほか${L.length - 1}回分はもっと後` : ''}</small>` : ''}`
    + `${P ? `<small class="gcPassOn">BP 月パス${P.today ? `今日の${P.daily} BP は受け取り済み` : `今日の${P.daily} BP はまだ`}・${ymd(P.until)}まで</small>` : ''}</div>`;
}
// 12/1 BP 月パス(shop/shop.js の __bpStore.bppass)。入っている時の札・入っていない時の 1 行の案内(BP が足りない時の「BP を買う」の下だけ)
function passInfo() { try { const B = bpStore(); return B && B.bppassInfo ? B.bppassInfo() : null; } catch (e) { return null; } }
function passHintHtml(sto) {
  try { if (!sto.bppass || passInfo()) return ''; const P = sto.bppassOffer ? sto.bppassOffer() : null; if (!P) return '';
    return `<button class="gcPassHint" data-act="bppass"><b>BP 月パス</b><small>${esc(P.price)} / 月・入った日に${P.start.toLocaleString()} BP、30日のあいだ毎日${P.daily} BP</small></button>`; } catch (e) { return ''; }
}
// 12/1 夜 課金圧の見直し(頭の 12/1 夜の節)。r4walk.monet.v1 = { day: { 種類: その日 }, sess: { 種類: 開いた時の印 }, snz: { 種類: × で止めた期限 } }
const MKEY = 'r4walk.monet.v1', SNOOZE_DAYS = 3, PITY_NEAR = 30;
let openSeq = 0;   // ガチャを開くたびに替わる印(開いている間は同じ案内を残す)
// BP が足りない時: 売り場がある時は押せる(data-short = 足りない BP。押すと BP を買う画面)、無い時は前のまま押せない
export function lackAttr(cost, bp) { if (busy) return ' disabled'; if (bp >= cost) return ''; return bpStore() ? ` data-short="${cost - bp}"` : ' disabled'; }
function mLoad() { try { const j = JSON.parse(localStorage.getItem(MKEY) || 'null'); if (j && typeof j === 'object') return { day: {}, sess: {}, snz: {}, ...j }; } catch (e) { /* 新しく */ } return { day: {}, sess: {}, snz: {} }; }
function mSave(M) { try { localStorage.setItem(MKEY, JSON.stringify(M)); } catch (e) { /* 残せなくても遊べる */ } }
// 出す案内を 1 つ選ぶ(無ければ null)。この開いている間にもう出した物があれば、それだけ(まだ当てはまる時)
function offerPick(S, bp, sto) {
  const M = mLoad(), d = Pt.today(), now = Date.now(), C = [];
  const left = PITY - S.pt;
  if (left > 0 && left <= PITY_NEAR) { const need = Math.ceil(left / 10) * Pt.COST10; if (bp < need) C.push({ k: 'pity', left, need }); }
  let evs = []; try { evs = sto.evpackOffer ? sto.evpackOffer() : []; } catch (e) { evs = []; }
  if (evs.length) C.push({ k: 'ev', ev: evs[0] });
  if (bp < Pt.COST10) C.push({ k: 'short', need: Pt.COST10 - bp });
  const live = (k) => M.sess[k] === openSeq && M.day[k] === d && !(+M.snz[k] > now);
  const mine = C.find((c) => live(c.k)); if (mine) return mine;
  if (Object.keys(M.sess).some((k) => M.sess[k] === openSeq && M.day[k] === d)) return null;   // この間に出した案内はもう当てはまらない(別の案内に替えない)
  const c = C.find((x) => M.day[x.k] !== d && !(+M.snz[x.k] > now)); if (!c) return null;
  M.day[c.k] = d; M.sess[c.k] = openSeq; mSave(M); return c;
}
const money = (v, cur) => { try { return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: cur || 'JPY', maximumFractionDigits: (cur || 'JPY') === 'JPY' ? 0 : 2 }).format(v).replace('￥', '¥'); } catch (e) { return ''; } };
function offerHtml(S, bp, sto) {
  let c = null; try { c = offerPick(S, bp, sto); } catch (e) { c = null; } if (!c) return '';
  let P = null; try { P = !passInfo() && sto.bppass && sto.bppassOffer ? sto.bppassOffer() : null; } catch (e) { P = null; }
  const pMax = P ? P.start + P.daily * P.days : 0, pPer = P && P.value ? P.value / (pMax / Pt.COST10) : 0;   // 月パスの最大の BP で引ける 10 回(900 BP)の 1 回分の値段(ショップの BP の段の「10 回あたり」と同じ数え方)
  const passL = P ? `<small>BP 月パス ${P.intro ? `初月 ${esc(P.intro.price)}(2か月目から ${esc(P.price)} / 月)` : `${esc(P.price)} / 月`}: 毎日${P.daily} BP(ガチャ${Math.floor(P.daily / Pt.COST1)}回分)・30日で最大${pMax.toLocaleString()} BP${pPer ? `・10回あたり約${esc(money(pPer, P.cur))}(毎日開いた時)` : ''}</small>` : '';
  const x = `<button class="gcOfX" data-act="offx" data-k="${c.k}" aria-label="閉じる">×</button>`;
  const buy = (n) => `<button class="gcOfGo" data-act="bpbuy" data-need="${Math.max(0, n)}">BP を買う</button>`;
  const passB = P ? '<button class="gcOfGo sub" data-act="bppass">月パスを見る</button>' : '';
  let h = '';
  if (c.k === 'pity') h = `<b>天井まであと${c.left}回</b><small>${PITY}回で SSR を1つ選べます。10回ずつなら あと${c.need.toLocaleString()} BP(いま${bp.toLocaleString()} BP)</small>${passL}<span class="gcOfBtns">${buy(c.need - bp)}${passB}</span>`;
  else if (c.k === 'ev') { const E = c.ev; h = `<b>期間限定 ${esc(E.name)}</b><small>${esc(E.end)}まで・1人1回・中身は決まっています: ${E.bp.toLocaleString()} BP(ガチャ${Math.floor(E.bp / Pt.COST1)}回分)と着せ替え${E.items.length}つ${E.price ? `・${esc(E.price)}` : ''}</small><span class="gcOfBtns"><button class="gcOfGo" data-act="evpack">見る</button></span>`; }
  else h = `<b>あと${c.need.toLocaleString()} BP で10回</b><small>遊んでためるなら 試合1つで60〜${Pt.GAME_MAX} BP・今日の課題1つ${Pt.MISSION_BP} BP</small>${passL}<span class="gcOfBtns">${buy(c.need)}${passB}</span>`;
  return `<div class="gcOffer of-${c.k}" role="note">${x}${h}</div>`;
}
// 12/1 持ち主「球場が当たる説明はありますかね」: アプリ版は バナーの下に球場の札(押すと確率の球場の行へ)。ブラウザ版は 1 行で App Store へ
function stBanHtml(pool, T) {
  if (!appShop()) return `<div class="gcStWeb"><i class="gcStBall"></i><span><b>アプリ版では球場も当たります</b><small>${pct(ST_P)}・球場メダル${ST_MEDALS}枚で好きな球場と交換</small></span><a href="${APPSTORE}" target="_blank" rel="noopener">App Store ›</a></div>`;
  if (!pool.length) return '';
  return `<button class="gcStBan" data-act="strates"><span class="gcStH"><i class="gcStBall"></i><b>球場が当たる!</b><em>${pct(T.ST)}</em></span>`
    + `<small>球場メダル${ST_MEDALS}枚で好きな球場と交換・まだ開いていない${pool.length}球場</small>`
    + `<span class="gcStStrip">${pool.map((s) => `<i><img src="img/stadium_thumbs/${esc(s.id)}.jpg" alt="${esc(s.name)}" loading="lazy"></i>`).join('')}</span><span class="gcStGo">出る物と確率 ›</span></button>`;
}
function ratesHtml() {
  const { one, ten, T } = rateTable(), pool = stPool();
  const rows = (tbl, keys) => keys.map((r) => `<tr class="h"><th colspan="3">${r}合計${pct(inRar(r).reduce((s, x) => s + tbl[x.id], 0))}</th></tr>${inRar(r).map((x) => `<tr><td>${iconHtml(x.id, 0, 'sm')}</td><td>${esc(x.name)}<small>${x.cos ? `着せ替え・${esc(slotWhat(x))}` : `${esc(SLOTS[x.slot].name)}・${esc(SLOTS[x.slot].what)} +${bonusOf(x.id, 1)}〜+${bonusOf(x.id, LV_MAX)}`}</small></td><td class="p">${pct(tbl[x.id])}</td></tr>`).join('')}`).join('');
  const stRows = pool.length ? `<tr class="h" id="gcStRows"><th colspan="3">球場合計${pct(T.ST)}</th></tr><tr class="stIntro"><td colspan="3">まだ開いていない球場だけが出ます。当たった球場はキャリアや試合で使えます。出てから30日の新しい球場は入りません。球場メダル${ST_MEDALS}枚でも好きな球場と交換できます。</td></tr>${pool.map((s) => `<tr><td>${stIcon(s.id, 'sm')}</td><td>${esc(s.name)}<small>球場が開きます</small></td><td class="p">${pct(one['st:' + s.id])}</td></tr>`).join('')}` : '';
  // 12/3 上にレア度ごとの確率の表(1回ごと・10回目)をまとめて出す。下の道具ごとの表は今まで通り全部出す
  const tenT = { SSR: TEN_SR.SSR, SR: TEN_SR.SR };
  const sumRows = (T.ST ? [['ST', '球場']] : []).concat(RAR_KEYS.map((r) => [r, r])).map(([k, nm]) => `<tr class="r${k}"><th><span class="gcRk r${k}">${nm}</span></th><td>${pct(T[k] || 0)}</td><td>${tenT[k] ? pct(tenT[k]) : '-'}</td></tr>`).join('');
  return `<div class="gcSheet gcTidy gcRatesV"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>出る物と確率</h1></div>
    <table class="gcT gcSumT"><caption>レア度ごとの確率</caption><tr><th></th><th>1回ごと</th><th>10回の10回目</th></tr>${sumRows}</table>
    <p class="gcNote">1回ずつ・10回の1〜9回目は左の表、10回の10回目は右の表(SR 以上)で決まります。${pool.length ? '球場はまだ開いていない物だけが出ます。' : ''}</p>
    ${bpStore() || Pt.paidBalance() > 0 ? '<p class="gcNote gcPaidNote">有償の BP(ショップで買った BP)で引いても、確率・中身・10回目の確定・天井・球場メダル・毎日の半額・ステップアップはすべて同じです。引く時は遊んでためた BP から先に使います。</p>' : ''}
    <div class="gcTbls"><table class="gcT"><caption>1回ごと</caption>${stRows}${rows(one, RAR_KEYS)}</table><table class="gcT"><caption>10回目(SR 以上)</caption>${rows(ten, ['SSR', 'SR'])}</table></div>
    <p class="gcNote">道具の天井: 1回引くごとに1点。${PITY}点で SSR を1つ選べます。同じ道具は Lv${LV_MAX}まで上がり、その後は天井の点(N 1・R 2・SR 5・SSR 20)になります。Lv${LV_MAX}の後に被った数が${STAR_AT.join('・')}枚で☆1〜☆${STAR_MAX}(見た目だけ。能力は変わりません)。${pool.length ? `球場メダル: 1回引くごとに1枚。${ST_MEDALS}枚でまだ開いていない球場を1つ選べます。` : ''}</p></div>`;
}
function pityHtml(S) {
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>SSR を選ぶ</h1></div><p class="gcNote">天井${S.pt}点のうち${PITY}点を使います。</p>
    <div class="gcPick">${inRar('SSR').map((x) => `<button class="gcPickB" data-pity="${x.id}"${x.cos && S.own[x.id] ? ' disabled' : ''}>${iconHtml(x.id, S.own[x.id] ? S.own[x.id].lv : 0, '', starOf(S.own[x.id]))}<span><b>${esc(x.name)}</b><small>${esc(slotName(x))}・${esc(slotWhat(x))}${x.cos && S.own[x.id] ? '・持っています' : ''}</small></span></button>`).join('')}</div></div>`;
}
function stxHtml(S) {
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>球場を選ぶ</h1></div><p class="gcNote">球場メダル${S.stm}枚のうち${ST_MEDALS}枚を使います。</p>
    <div class="gcPick">${stPool().map((s) => `<button class="gcPickB" data-stx="${s.id}">${stIcon(s.id)}<span><b>${esc(s.name)}</b><small>${esc(s.desc || '')}</small></span></button>`).join('')}</div></div>`;
}
function evShopHtml(id) {
  const E = Ev.active().find((x) => x.id === id); if (!E || !E.medal) { view = 'main'; return ''; }
  const M = Ev.medals(id), pool = stPool();
  const nm = (it) => it.k === 'stm' ? `球場メダル${it.n}枚` : it.k === 'tix' ? `1回の券${it.n}枚` : it.k === 'item' && BY_ID[it.id] ? BY_ID[it.id].name : '?';
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>${esc(E.medal.name)}の交換所</h1></div>
    <p class="gcNote">${esc(E.medal.name)} ${M.m}枚。試合1つで${E.medal.perGame}枚(ファインプレー1つで+${E.medal.perFine})。あと${Ev.daysLeft(E)}日。</p>
    <div class="gcPick">${E.medal.shop.map((it, i) => { if (it.k === 'stm' && !pool.length) return ''; const got = M.got[i] || 0, left = it.max - got;
      return `<button class="gcPickB" data-evbuy="${esc(id)}:${i}"${left <= 0 || M.m < it.cost ? ' disabled' : ''}>${it.k === 'item' ? iconHtml(it.id, 0) : '<i class="gcIc rR"><i class="gcArt"></i><em>' + (it.k === 'stm' ? 'メダル' : '券') + '</em></i>'}<span><b>${esc(nm(it))}</b><small>${it.cost}枚・あと${Math.max(0, left)}回</small></span></button>`; }).join('')}</div></div>`;
}
// 12/1 夜 第7弾の札(イベントの札の中): SSR の目玉と、BP で買える着せ替えへの入口
function cosWaveHtml() {
  const L = ITEMS.filter((x) => x.cos); if (!L.length) return '';
  const S = load(), got = L.filter((x) => S.own[x.id]).length, top = L.filter((x) => x.rar === 'SSR');
  return `<div class="gcCosW"><small class="gcEvNew">新しい着せ替え${L.length}種(枠・ユニフォーム・称号・勝ちの演出・グラブ)が入りました。見た目だけで、能力は変わりません。集めた${got} / ${L.length}</small>
    <div class="gcEvPk">${top.map((x) => iconHtml(x.id, 0, 'sm')).join('')}<small>SSR: ${top.map((x) => esc(x.name)).join('・')}(枠と称号はオンライン対戦の札・ランキングでほかの人にも見えます)</small></div>
    ${L.some((x) => x.bp) ? '<button class="gcLink" data-act="cosbp">BP で直接買える着せ替え ›</button>' : ''}</div>`;
}
function cosBpHtml(S) {
  const L = ITEMS.filter((x) => x.cos && x.bp > 0).sort((a, b) => b.bp - a.bp), bp = Pt.balance();
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>BP で買える着せ替え</h1><span class="gcBp"><i>BP</i>${bp.toLocaleString()}</span></div>
    ${toast ? `<div class="gcToast">${esc(toast)}</div>` : ''}
    <p class="gcNote">第7弾の着せ替えのうち ${L.length} 種は、ガチャのほかに BP で直接買えます(SR ${(L.find((x) => x.rar === 'SR') || {}).bp ? (L.find((x) => x.rar === 'SR').bp).toLocaleString() : '-'} BP・R ${(L.find((x) => x.rar === 'R') || {}).bp ? (L.find((x) => x.rar === 'R').bp).toLocaleString() : '-'} BP)。SSR と N はガチャ(と天井)だけです。見た目だけで、能力は変わりません。</p>
    <div class="gcPick">${L.map((x) => `<button class="gcPickB" data-cosbuy="${x.id}"${S.own[x.id] || busy ? ' disabled' : ''}>${iconHtml(x.id, 0)}<span><b>${esc(x.name)}</b><small>${esc(COS_KIND[x.cos] || '')}・${S.own[x.id] ? '持っています' : `${x.bp.toLocaleString()} BP${bp < x.bp ? `(あと${(x.bp - bp).toLocaleString()})` : ''}`}</small></span></button>`).join('')}</div>
    <p class="gcNote">買った着せ替えは ロッカーで使えます。BP は遊んでためた BP から先に使います。</p></div>`;
}
function slotPick(slot, S) {
  const L = ITEMS.filter((x) => x.slot === slot && S.own[x.id]).sort((a, b) => bonusOf(b.id, S.own[b.id].lv) - bonusOf(a.id, S.own[a.id].lv));
  return `<div class="gcSheet"><div class="gcTop"><button class="gcBack" data-act="main">戻る</button><h1>${esc(SLOTS[slot].name)}</h1></div>
    <p class="gcNote">${esc(SLOTS[slot].what)}に効きます。</p>
    <div class="gcPick">${L.map((x) => `<button class="gcPickB${S.eq[slot] === x.id ? ' on' : ''}" data-eq="${slot}:${x.id}">${iconHtml(x.id, S.own[x.id].lv, '', starOf(S.own[x.id]))}<span><b>${esc(x.name)}</b><small>+${bonusOf(x.id, S.own[x.id].lv)}${S.own[x.id].lv >= LV_MAX ? `・${starOf(S.own[x.id]) >= STAR_MAX ? '☆5' : `次の☆まであと${starNext(S.own[x.id])}枚`}` : ''}</small></span></button>`).join('')}
    <button class="gcPickB${S.eq[slot] ? '' : ' on'}" data-eq="${slot}:">${'<i class="gcIc empty"><i class="gcArt"></i></i>'}<span><b>付けない</b><small>±0</small></span></button></div>
    ${L.length ? '' : '<p class="gcNote">まだ持っていません。</p>'}</div>`;
}
// 11/30 深夜 演出の作り直し(持ち主「もっとガチャっぽく」「ドパれる感じで」)。中身と確率は pull で決まった後で、ここは見せ方だけ。
//   ため: 画面が暗くなり、光が真ん中に集まる(押すとすぐ次へ)。
//   色の予告: 白 N・青 R・紫 SR・金 SSR・虹 球場 = 出た物のうち一番高いレア度の色。時々 低い色から本当の色へ上がる(昇格)。本当の色より上は出さない。
//   はじける: 光の筋・放射の光・揺れ・紙吹雪(高いレア度ほど多く)。SR 以上は「○○確定」の札(出た物の一番高いレア度と同じ)。
//   札: 裏向きで一気に並ぶ(SR 以上は めくる前から縁が光る)。1 枚ずつ押す / 全部めくる。SSR は金色にはじける・球場は虹の場面(球場の絵を大きく)。
//   最後に NEW・Lv UP の印と「SSR ×1・SR ×2」の数え。「飛ばす」で すぐ一覧へ。
//   差し替えられる絵: gear.css の --gx-stage-art(後ろの絵)・--gx-back(札の裏)。置き場所は img/gear/gx_*.webp(gear.css の 11/30 深夜 の節)。
const GX_ORD = ['N', 'R', 'SR', 'SSR', 'ST'];
const GX_PROMO = { N: 0, R: 0.15, SR: 0.25, SSR: 0.35, ST: 0.55 };   // 昇格の演出が起きる割合(見せ方だけ。結果は変わらない)
const GX_BAN = { SR: 'SR 確定!', SSR: 'SSR 確定!!', ST: '球場確定!!!' };
let gx = null;
const gxTierOf = (r) => (r.st ? 'ST' : r.rar);
const gxSound = (f) => { try { const s = window.__app && window.__app.sound; if (s) f(s); } catch (e) { /* 音なし */ } };
const gxBox = () => el && el.querySelector('.gcRes');
function gxLater(ms, f) { if (!gx) return; const g = gx; g.tm.push(setTimeout(() => { if (gx === g) f(); }, ms)); }
function gxClear() { if (gx) for (const t of gx.tm) clearTimeout(t); gx = null; }
const gxBits = (n, cls, f) => { let h = ''; for (let i = 0; i < n; i++) h += `<i class="${cls}" style="${f(i)}"></i>`; return h; };
const GX_CF0 = { SR: ['#b45cff', '#e7c8ff', '#ffffff', '#7a3cff'], SSR: ['#ffd23a', '#fff3b0', '#ffae00', '#ffffff', '#ff8a1a'], ST: ['#ff4d6d', '#ffb21a', '#3ddc84', '#3fa9ff', '#b45cff', '#ffffff'] };
// 12/1 演出の統一: 紙吹雪と光の粒の色は ui_renew.css の --fx-conf-SR・--fx-conf-SSR・--fx-conf-ST を読む(無ければ上の前の色)。レア度の色(紫・金・虹)は変えない
const GX_CF = (t) => { try { const v = getComputedStyle(document.documentElement).getPropertyValue('--fx-conf-' + t).split(',').map((s) => s.trim()).filter(Boolean); if (v.length >= 3) return v; } catch (e) { /* 前の色 */ } return GX_CF0[t] || GX_CF0.SR; };
function gxConfetti(n, t) {
  const C = GX_CF(t), R = Math.random;
  return gxBits(n, 'gxCf', (i) => `--x:${(R() * 100).toFixed(1)}vw;--c:${C[i % C.length]};--d:${(R() * 0.6).toFixed(2)}s;--t:${(1.6 + R() * 1.4).toFixed(2)}s;--rt:${Math.round(360 + R() * 720)}deg;--dx:${Math.round(R() * 80 - 40)}px;--w:${(6 + R() * 6).toFixed(0)}px`);
}
function gxSparks(n, t) {
  const C = GX_CF(t), R = Math.random;
  return gxBits(n, 'gxSp', (i) => `--a:${(i * 360 / n + R() * 8).toFixed(1)}deg;--c:${C[i % C.length]};--d:${(R() * 0.12).toFixed(2)}s;--l:${Math.round(40 + R() * 50)}vmax`);
}
function gxSumHtml(res) {
  const n = {}; for (const r of res) { const t = gxTierOf(r); n[t] = (n[t] || 0) + 1; }
  const nm = { ST: '球場', SSR: 'SSR', SR: 'SR', R: 'R', N: 'N' };
  const nw = res.filter((r) => !r.st && r.kind === 'new').length, lv = res.filter((r) => r.kind === 'lvup').length, su = res.filter((r) => r.kind === 'star').length;
  return ['ST', 'SSR', 'SR', 'R', 'N'].filter((t) => n[t]).map((t) => `<span class="s${t}">${nm[t]}×${n[t]}</span>`).join('') + (nw ? `<span class="sNew">NEW ×${nw}</span>` : '') + (lv ? `<span class="sLv">Lv UP ×${lv}</span>` : '') + (su ? `<span class="sStar">☆ UP ×${su}</span>` : '');
}
function showResults(res, head) {
  const box = gxBox(); if (!box || !res || !res.length) return;
  gxClear();
  const top = res.reduce((b, r) => (GX_ORD.indexOf(gxTierOf(r)) > GX_ORD.indexOf(b) ? gxTierOf(r) : b), 'N'), ti = GX_ORD.indexOf(top);
  let start = ti;
  const fp = /[?&]gxpromo=1/.test(location.search);   // 試験用: 昇格を必ず見せる(白から本当の色まで)
  if (ti > 0 && (fp || Math.random() < GX_PROMO[top])) start = fp ? 0 : Math.max(0, ti - 1 - (Math.random() < 0.4 ? 1 : 0));   // 昇格: 低い色から本当の色へ(上へだけ)
  const steps = GX_ORD.slice(start, ti + 1), many = res.length > 1;
  gx = { res, top, tm: [], phase: 'charge', open: res.map(() => false), q: null, scene: false };
  const card = (r, i) => {
    const t = gxTierOf(r);
    // 12/3 持ち主「引いたときにアイテムの文字が見づらい」: 名前・印は暗い板(gxTx)の上に。レア度の札(gxRk)を左上に
    const rk = `<i class="gxRk r${t}">${t === 'ST' ? '球場' : t}</i>`;
    const face = r.st ? `${rk}${stIcon(r.st)}<span class="gxTx"><b>${esc(stName(r.st))}</b><span class="gxTags"><small class="gxTag nw">球場が開いた</small></span></span>`
      : `${rk}${iconHtml(r.id, r.lv, '', r.star)}<span class="gxTx"><b>${esc(BY_ID[r.id].name)}</b><span class="gxTags"><small class="gxTag${r.kind === 'new' ? ' nw' : r.kind === 'lvup' ? ' lv' : r.kind === 'star' ? ' star' : ''}">${r.kind === 'new' ? 'NEW' : r.kind === 'lvup' ? `Lv${r.lv}に UP` : r.kind === 'star' ? `☆${r.star}に UP・天井+${r.pt}` : `天井+${r.pt}`}</small>${r.eq ? '<small class="gxEq">付けた</small>' : ''}${r.cos ? `<small class="gxEq gxCosT">${esc(COS_KIND[r.cos] || '着せ替え')}</small>` : ''}</span></span>`;
    return `<button class="gxCard b${t}" data-gx="${i}" style="--i:${i}"><i class="gxAura"></i><span class="gxIn"><i class="gxBack"><i class="gxEmb">BP</i></i><span class="gxFace r${t}">${face}</span></span><i class="gxPop"></i></button>`;
  };
  const dots = gxBits(22, 'gxDot', (i) => `--a:${(i * 360 / 22 + Math.random() * 10).toFixed(0)}deg;--r:${(34 + Math.random() * 26).toFixed(0)}vmax;--d:${(Math.random() * 0.8).toFixed(2)}s`);
  box.className = `gcRes gx g${steps[0]}${many ? ' many' : ''}`;
  box.innerHTML = `<div class="gxStage"><i class="gxDark"></i><i class="gxRays"></i><i class="gxGlow"></i>${dots}<i class="gxOrb"></i><i class="gxRing"></i><i class="gxFlash"></i><div class="gxFx"></div>${GX_BAN[top] ? `<b class="gxBan">${GX_BAN[top]}</b>` : ''}</div>
    <div class="gxBoard"><h2>${esc(head || (many ? `${res.length}回の結果` : '結果'))}</h2>
      <div class="gxCards n${res.length}">${res.map(card).join('')}</div>
      <div class="gxSum"></div>
      <div class="gxBtns">${many ? '<button class="gxAll" data-act="flipall">全部めくる</button>' : ''}<button class="gxOk" data-act="resok">OK</button></div>
      <p class="gxHint">${many ? '札を押すとめくれます' : ''}</p></div>
    <div class="gxScene hide"></div>
    <button class="gcSkip" data-act="skip">飛ばす</button>`;
  gxSound((s) => s.crowdEvent && s.crowdEvent('prepitch'));   // 客席が静まる
  // 12/1 3D の演出(gacha3d.js): 照明が落ちる → 打球 → グラブで捕る → 柱・花火。色の段(steps)と結果は上と同じ物を渡す。使えなければ下の 2D
  GS.unlock();
  try { if (G3.can() && G3.play({ box, steps, top, many, onTier: (t, k, silent) => gxTier(t, !silent, k), onBurst: gxBurst })) return; } catch (e) { console.warn('gacha3d', e); }
  GS.fx.charge(many);
  const base = 850, step = 430;
  steps.slice(1).forEach((t, k) => gxLater(base + k * step, () => gxTier(t, true, k + 1)));
  gxLater(base + (steps.length - 1) * step + 300, gxBurst);
}
function gxTier(t, up, k) {
  const box = gxBox(); if (!box) return;
  box.className = box.className.replace(/\bg(N|R|SR|SSR|ST)\b/, 'g' + t);
  if (up) { box.classList.remove('up'); void box.offsetWidth; box.classList.add('up'); GS.fx.promo(k || 0); }   // 12/1 昇格の「キュイン」
}
function gxBurst() {
  const box = gxBox(); if (!box || !gx || gx.phase !== 'charge') return;
  for (const t of gx.tm) clearTimeout(t); gx.tm = [];
  gx.phase = 'deal'; gxTier(gx.top, false);
  const t = gx.top, ti = GX_ORD.indexOf(t);
  box.classList.remove('up'); box.classList.add('burst'); if (ti >= 3) box.classList.add('shk');
  const fx = box.querySelector('.gxFx'), g3 = box.classList.contains('g3');   // 12/1 3D の時は紙吹雪・花火を 3D の粒で出す
  if (fx) fx.innerHTML = ti >= 2 && !g3 ? gxConfetti([0, 0, 24, 48, 72][ti], t) + gxSparks([0, 0, 12, 22, 30][ti], t) : '';
  GS.fx.burst(t);   // 12/1 はじける音(SSR・球場はファンファーレ)
  gxSound((s) => { if (ti >= 3 && s.crowdEvent) s.crowdEvent('fine', 1); });
  gxLater(ti >= 2 ? (g3 ? 1150 : 900) : (g3 ? 650 : 380), gxDeal);
}
function gxDeal() {
  const box = gxBox(); if (!box || !gx || gx.phase === 'pick') return;
  for (const t of gx.tm) clearTimeout(t); gx.tm = [];
  box.classList.add('deal'); gx.phase = 'pick';
  if (gx.res.length === 1) gxLater(650, () => gxFlip(0));
}
function gxFlip(i) {
  const box = gxBox(); if (!box || !gx || gx.open[i] || gx.scene) return false;
  const c = box.querySelector(`.gxCard[data-gx="${i}"]`); if (!c) return false;
  gx.open[i] = true; c.classList.add('open');
  const r = gx.res[i], t = gxTierOf(r);
  if (t === 'SSR' || t === 'ST') { box.classList.remove('shk2'); void box.offsetWidth; box.classList.add('shk2'); }
  GS.fx.flip(t); if (!r.st && r.kind === 'new' && (!gx.q || GX_ORD.indexOf(t) >= 2)) GS.fx.newItem();   // 12/1 めくる音・NEW の音
  if (t === 'ST') gxLater(500, () => gxScene(r));
  gxDone();
  return true;
}
function gxScene(r) {
  const box = gxBox(); if (!box || !gx) return;
  const sc = box.querySelector('.gxScene'); if (!sc) return;
  gx.scene = true;
  sc.innerHTML = `<i class="gxSRays"></i><div class="gxSFx">${gxConfetti(70, 'ST')}${gxSparks(30, 'ST')}</div>
    <h3>球場が当たった!</h3><div class="gxSFrame"><i class="gxSImg" style="background-image:url('img/stadium_thumbs/${esc(r.st)}.jpg')"></i></div>
    <b class="gxSName">${esc(stName(r.st))}</b><small>この球場で遊べるようになりました・押して次へ</small>`;
  sc.classList.remove('hide');
  GS.fx.stadium(); try { G3.stadium(sc, r.st); } catch (e) { /* 2D のまま */ }   // 12/1 球場の札が 3D で回って現れる
  gxLater(4200, gxSceneEnd);
}
function gxSceneEnd() {
  const box = gxBox(); if (!box || !gx || !gx.scene) return;
  try { G3.stadiumEnd(); } catch (e) { /* */ }
  const sc = box.querySelector('.gxScene'); if (sc) { sc.classList.add('hide'); sc.innerHTML = ''; }
  gx.scene = false;
  if (gx.q) gxLater(200, gxNext);
}
function gxNext() {
  if (!gx || !gx.q || gx.scene) return;
  const i = gx.q.shift(); if (i == null) { gx.q = null; return; }
  gxFlip(i);
  const t = gxTierOf(gx.res[i]);
  if (t !== 'ST') gxLater(t === 'SSR' ? 650 : t === 'SR' ? 260 : 140, gxNext);
}
function gxFlipAll() {
  if (!gx || gx.phase !== 'pick' || gx.q) return;
  gx.q = gx.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  gxNext();
}
function gxDone() {
  const box = gxBox(); if (!box || !gx || gx.open.some((o) => !o)) return;
  const s = box.querySelector('.gxSum'); if (s && !s.innerHTML) s.innerHTML = gxSumHtml(gx.res);
  box.classList.add('done');
  if (!gx.dn) { gx.dn = 1; GS.fx.jingle(gx.top); try { GP.onDone(box, gx.res); } catch (e) { /* */ } }   // 12/1 結果のジングル・10 回はシェアのボタン
}
function gxSkip() {
  const box = gxBox(); if (!box) return;
  try { G3.stop(); } catch (e) { /* */ }   // 12/1 3D を外して一覧へ
  if (!gx) { box.classList.add('skip'); return; }
  for (const t of gx.tm) clearTimeout(t); gx.tm = []; gx.q = null;
  gx.phase = 'pick'; gx.scene = false; gxTier(gx.top, false);
  box.classList.remove('up', 'shk', 'shk2'); box.classList.add('burst', 'deal', 'skip');
  const sc = box.querySelector('.gxScene'); if (sc) { sc.classList.add('hide'); sc.innerHTML = ''; }
  const fx = box.querySelector('.gxFx'); if (fx) fx.innerHTML = '';
  box.querySelectorAll('.gxCard').forEach((c) => c.classList.add('open'));
  gx.open = gx.open.map(() => true); gxDone();
}
// 札・場面・ための間を押した時(ボタンの data-act 以外)。true = ここで使った
function gxTap(e) {
  if (!gx) return false;
  const box = gxBox(); if (!box || !box.contains(e.target)) return false;
  if (gx.scene) { gxSceneEnd(); return true; }
  if (e.target.closest('[data-act]')) return false;
  if (gx.phase === 'charge') { if (!G3.ff()) gxBurst(); return true; }   // 12/1 3D の時は捕る所まで進める
  if (gx.phase === 'deal') { gxDeal(); return true; }
  const c = e.target.closest('.gxCard');
  if (c && gx.phase === 'pick') { gxFlip(+c.dataset.gx); return true; }
  return false;
}
function doPull(kind) {
  if (busy) return;
  GS.unlock();
  const r = kind === 'step' ? pull(10, 'step') : kind === 'bp1' ? pull(1, 'bp') : kind === 'bp10' ? pull(10, 'bp') : kind === 'ten' ? pull(10, 'ten') : kind === 'free10' ? pull(10, 'free') : pull(1, 'free');
  render(); if (r && r.length) showResults(r);
}
function onClick(e) {
  if (gxTap(e)) return;   // 11/30 深夜 演出の中(ため・札・球場の場面)
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act || '';
  if (a === 'close') return close();
  if (a === 'main') { view = 'main'; return render(); }
  if (a === 'rates') { view = 'rates'; return render(); }
  if (a === 'strates') { view = 'rates'; render(); const r = el.querySelector('#gcStRows'); if (r) { el.scrollTop = 0; r.scrollIntoView({ block: 'start' }); } return; }   // 12/1 球場の札から確率の球場の行へ
  if (a === 'bpbuy' || a === 'bppass' || a === 'evpack') { const B = bpStore(); if (B) B.openBp({ focus: a === 'bppass' ? 'pass' : a === 'evpack' ? 'ev' : '', need: +b.dataset.need || 0, onDone: () => { if (isOpen() && !gx && view === 'main') render(); } }); return; }
  if (a === 'offx') { const M = mLoad(), k = b.dataset.k || ''; if (k) { M.snz[k] = Date.now() + SNOOZE_DAYS * 86400000; M.sess[k] = 0; mSave(M); } return render(); }   // 12/1 夜 × で 3 日出さない   // 12/1 BP を買う・BP 月パス(同じ画面。月パスの時はそこまで送る)
  if (a === 'pity') { view = 'pity'; return render(); }
  if (a === 'stx') { view = 'stx'; return render(); }
  if (a.startsWith('evshop:')) { view = a; return render(); }
  if (a === 'cosbp') { view = 'cosbp'; toast = ''; return render(); }   // 12/1 夜 第7弾
  if (a === 'skip') return gxSkip();
  if (a === 'flipall') return gxFlipAll();
  if (a === 'resok') { gxClear(); try { G3.stop(); } catch (e) { /* */ } const box = el.querySelector('.gcRes'); if (box) { box.className = 'gcRes hide'; box.innerHTML = ''; } return; }
  if (b.dataset.pull && b.dataset.short) { const B = bpStore(); if (B) B.openBp({ need: +b.dataset.short || 0, onDone: () => { if (isOpen() && !gx && view === 'main') render(); } }); return; }   // 12/1 夜 BP が足りない時に引くボタンを押した
  if (b.dataset.pull) return doPull(b.dataset.pull);
  if (b.dataset.slot) { view = 'slot:' + b.dataset.slot; return render(); }
  if (b.dataset.eq != null) { const [s, id] = b.dataset.eq.split(':'); equip(s, id); view = 'main'; return render(); }
  if (b.dataset.pity) { const r = exchange(b.dataset.pity); view = 'main'; render(); if (r) showResults([r], '天井で選びました'); return; }
  if (b.dataset.stx) { const r = exchangeSt(b.dataset.stx); view = 'main'; render(); if (r) showResults([r], 'メダルで球場を開きました'); return; }
  if (b.dataset.cosbuy) { const r = buyCos(b.dataset.cosbuy); toast = r.msg; toastT = Date.now(); if (!r.ok && r.need > 0) { const B = bpStore(); if (B) { B.openBp({ need: r.need, onDone: () => { if (isOpen() && !gx) render(); } }); } } return render(); }
  if (b.dataset.evbuy) { const [id, i] = b.dataset.evbuy.split(':'); const g = Ev.buy(id, +i); if (g) { const t = applyGift(g.k === 'stm' ? { stm: g.n } : g.k === 'tix' ? { tix: g.n } : { item: g.id }); toast = '交換しました: ' + t.join('・'); } render(); }
}
window.addEventListener('keydown', (e) => { if (isOpen() && e.key === 'Escape' && gx && gx.open.some((x) => !x)) { e.stopPropagation(); gxSkip(); return; } if (isOpen() && e.key === 'Escape') { e.stopPropagation(); close(); } }, true);
try { syncWaves(); Ev.refresh().then(() => { try { syncWaves(); } catch (e) { /* */ } }); } catch (e) { /* */ }   // 12/1 新しい道具
GP.bind({ load, ITEMS, BY_ID, SLOTS, SLOT_KEYS, RAR_KEYS, iconHtml, withinRar: within, Pt, Ev, stName, isBusy: () => busy, starOf, STAR_MAX, nextWave, lack: lackAttr });   // 12/1 gachaplus.js へ渡す
try { window.__bpGear = { buyCos, cosBp, slotName, withinRar: within, pullStep: () => doPull('step'), open, close, isOpen, load, save, pull, exchange, exchangeSt, equip, grant, applyGift, login, settleOwed, bonus, bestTag, parseTag, rateTable, stPool, wonStadiums, ST_P, ST_MEDALS, ITEMS, BY_ID, SLOTS, RAR, iconHtml, bonusOf, PITY, starOf, starNext, STAR_AT, syncWaves, nextWave, render: () => { if (isOpen() && !gx) render(); } }; } catch (e) { /* */ }
// 11/30 深夜 BP がどこからでも見える札(持ち主「所持ポイントがどこからでも見れるように」)と、タイトルのガチャのボタン(「ガチャボタン一つ足して」)。
//   1 つの札で両方: タイトルが一番上に出ている時は「ガチャ BP 1,234」のボタン、ほかの画面(キャリア・ランキング・対戦・一時停止)では右上の小さな「BP 1,234」。
//   守っている最中(画面の札が出ていない時 = __app.overlay が false)は出さない(プレーの邪魔をしない。一時停止の画面では出る)。ガチャの画面の中は見出しの BP を使う。
//   押すとガチャが開き、閉じると元の画面へ戻る。数は 'bp:points'(points.js)ですぐ変わる。
let chipEl = null;
function chipNum() { try { return Pt.balance().toLocaleString(); } catch (e) { return '0'; } }
function chipPaint() {
  if (chipEl) { const b = chipEl.querySelector('.bcN b'); if (b) b.textContent = chipNum(); }
  if (isOpen()) { const g = el.querySelector('.gcBp'); if (g) g.innerHTML = `<i>BP</i>${chipNum()}`; }
}
function chipSync() {
  if (!document.body) return;
  if (!chipEl) {
    chipEl = document.createElement('button'); chipEl.id = 'bpChip'; chipEl.type = 'button'; chipEl.setAttribute('aria-label', 'ガチャ(BP)');
    chipEl.innerHTML = '<span class="bcG">ガチャ</span><span class="bcN"><i>BP</i><b>0</b></span>';
    document.body.appendChild(chipEl);
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) chipEl.addEventListener(ev, (e) => e.stopPropagation());
    chipEl.addEventListener('click', (e) => {
      e.stopPropagation(); if (isOpen()) return;
      open({ onClose: () => { chipSync(); try { const C = window.__career && window.__career.ui; if (C && C.hub && !C.hub.classList.contains('hide') && C.renderHub) C.renderHub(); } catch (er) { /* */ } } });
      chipSync();
    });
    chipPaint();
  }
  const app = window.__app, t = document.getElementById('title');
  const ttl = !!(t && !t.classList.contains('hide') && t.classList.contains('uiSet') && t.classList.contains('fxSet'));
  const ls = document.getElementById('loadScreen');
  let on = (ttl || !!(app && app.overlay)) && !isOpen() && !(ls && !ls.classList.contains('hide'));
  let onTitle = false;
  if (on) {
    // 一番上に出ている物を見る(タイトルの上にロッカーなどが重なっている時は 小さい札)
    let hit = null; try { hit = document.elementsFromPoint(innerWidth / 2, innerHeight * 0.3).find((x) => { if (x === chipEl || chipEl.contains(x)) return false; const r = x.getBoundingClientRect(); return r.width >= innerWidth * 0.8 && r.height >= innerHeight * 0.8; });   /* 画面いっぱいの物(紙吹雪などの小さな飾りは見ない) */ } catch (e) { /* */ }
    onTitle = ttl && !!hit && t.contains(hit);
    if (!onTitle && hit && hit.id === 'view') on = false;   // 球場の絵だけ = 守っている・歩いている最中
  }
  chipEl.classList.toggle('on', on); chipEl.classList.toggle('ttl', onTitle);
}
window.addEventListener('bp:points', () => { try { chipPaint(); } catch (e) { /* */ } });
window.addEventListener('storage', (e) => { if (e.key === 'r4walk.bp.v1') try { chipPaint(); } catch (er) { /* */ } });
setInterval(() => { try { chipSync(); } catch (e) { /* */ } }, 400);
