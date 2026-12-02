// 11/26 着せ替え(グラブ・ユニフォーム・選手カードの枠・称号)の一覧と、持っているか・使っているか・見た目へのつけ方。
// 持ち主「もっとジャブジャブ課金したくなるようなシステム」。守備のキャリアにはランキングがあるので、能力・UZR に効く物は入れない(見た目だけ)。
// 売る物の表は bokura_app_2026-11-18/store/iap_1126.md。値段はここに書かない(アプリの shop/shop.js がストアから読む)。
// 持っているか:
//   はじめから使える物(free)・コレクションのごほうび(comp)は、ブラウザ版でもアプリ版でも使える。
//   買う物は、アプリの shop/shop.js が window.__bpStore を用意する(RevenueCat の権利 cos_<id>)。ブラウザ版には無いので、見本(ためす)だけ。
//   季節の物は、シーズンパスの間は過ぎた季節の物も使え、パスの月にもらった物(claimed)はパスをやめても残る。
// 使っている物は localStorage の bp.cos.eq({ gcolor, gpat, uni, frame, title })。
import * as THREE from 'three';

const LS = {
  get(k, d) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const K_EQ = 'bp.cos.eq', K_CLAIM = 'bp.cos.claimed', K_SEEN = 'bp.cos.seen';
export const VSM_PRICE = { top_glove: 6000, top_frame: 5000, top_entr: 8000, sea_frame: 3000 };   // 仮の値段(持ち主が決める)
export const VSM_FIRST = [2026, 12], VSM_MONTHS = 25;
export const vsmYms = () => { const out = []; let [y, m] = VSM_FIRST; for (let i = 0; i < VSM_MONTHS; i++) { out.push(`${y}${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } } return out; };
const VSM_GLOVE_C = [0x7a1420, 0x2a5a8c, 0x2f6b3a, 0x8a4a9c, 0x1f6f78, 0x9c5a1a, 0x1b2a6e, 0x6e2a2a, 0x3d4a2a, 0x5a2a6e, 0x2a2a2a, 0x0f3a5a];   // 1 月〜12 月の限定グラブの革の色
export const VSM_TIERS = [[1, 'r1', '首位'], [3, 'r3', '表彰台'], [10, 'r10', '十傑'], [100, 'r100', '百傑']];

// ---------------------------------------------------------------- 一覧
// gcolor: グラブの革の色(c)と糸の色(st)。gpat: グラブの柄(p はシェーダーの番号、pc は柄の色)。茶の無地は元のスキャンの色のまま
// uni: jersey・pants・under・sock・belt・stripe(縦じま)・pipe。home は学校のユニフォームのまま
// frame: CSS の .bpFr-<id>(locker.css)
// season: { m: 月 } その月だけショップに並ぶ(毎年同じ月にまた並ぶ)。pass: シーズンパスの間だけ使える。comp: コレクションのごほうび
export const CAT = [
  // グラブ(11/26 ChatGPT の案 _chatgpt_shop_1126/2_locker.png: 色 8 つ × 柄 8 つ。色と柄を別々に持ち、組み合わせて使う)
  // 色: c 革・st 糸とひも。茶の無地は、スキャンしたままの色(いちばん本物らしい)
  { id: 'gc_brown', kind: 'gcolor', name: '茶', free: true, desc: '使いこんだ茶の革', c: 0x8a5528, st: 0xf3ecdb, scan: true },
  { id: 'gc_black', kind: 'gcolor', name: '黒', free: true, desc: '締まった黒に、白い糸', c: 0x1d1b1a, st: 0xd9d3c4 },
  { id: 'gc_red', kind: 'gcolor', name: '赤', desc: 'よく目立つ赤い革', c: 0xb8222b, st: 0xf6f1e6 },
  { id: 'gc_blue', kind: 'gcolor', name: '青', desc: '深い青に、金の糸', c: 0x1f3a9e, st: 0xf0c43a },
  { id: 'gc_green', kind: 'gcolor', name: '緑', desc: '芝の色の革', c: 0x1e7a36, st: 0xf6f1e6 },
  { id: 'gc_white', kind: 'gcolor', name: '白', desc: '白い革に、赤い糸', c: 0xefeee9, st: 0xc4262d },
  { id: 'gc_yellow', kind: 'gcolor', name: '黄', desc: '明るい黄色の革', c: 0xe7b416, st: 0x3a2a10 },
  { id: 'gc_pink', kind: 'gcolor', name: 'ピンク', desc: '桃色の革に、白い糸', c: 0xec6aa8, st: 0xffffff },
  // 柄: p シェーダーの番号・pc 柄の色(-1 は革の色を濃くした色)
  { id: 'gp_plain', kind: 'gpat', name: '無地', free: true, desc: '柄なし', p: 0 },
  { id: 'gp_star', kind: 'gpat', name: '星', desc: '金の星がちらばる', p: 1, pc: 0xf2c230 },
  { id: 'gp_bolt', kind: 'gpat', name: '稲妻', desc: '金の稲妻が走る', p: 2, pc: 0xf2c230 },
  { id: 'gp_flame', kind: 'gpat', name: '炎', desc: '手首から燃え上がる炎', p: 3, pc: 0xff7a18 },
  { id: 'gp_sakura', kind: 'gpat', name: '桜', desc: '桜の花びら', p: 4, pc: 0xf7a8c8 },
  { id: 'gp_camo', kind: 'gpat', name: 'カモフラ', desc: '迷彩の柄', p: 5, pc: 0x3a3f38 },
  { id: 'gp_stripe', kind: 'gpat', name: 'ストライプ', desc: '白い縦じま', p: 6, pc: 0xf4f4f0 },
  { id: 'gp_check', kind: 'gpat', name: 'チェック', desc: '濃い色との市松', p: 7, pc: -1 },
  // 季節の柄(12 月 冬・1 月 お正月・2 月 春のキャンプ。3 月から先は store/iap_1126.md の作り方で足す)
  { id: 'gp_snow', kind: 'gpat', name: '雪', season: { m: 12, name: '冬' }, desc: '雪の粒', p: 8, pc: 0xffffff },
  { id: 'gp_kohaku', kind: 'gpat', name: '紅白', season: { m: 1, name: 'お正月' }, desc: '指の側が白の2色', p: 9, pc: 0xf6f3ee },
  { id: 'gp_wakaba', kind: 'gpat', name: '若葉', season: { m: 2, name: '春のキャンプ' }, desc: '若葉がちらばる', p: 10, pc: 0x8fd14f },
  // ユニフォーム(自分の選手だけ。選手カードの絵と、試合で見える自分の選手)
  { id: 'uni_home', kind: 'uni', name: 'チームのまま', free: true, desc: '守るチームのユニフォーム' },
  { id: 'uni_gray', kind: 'uni', name: 'ビジターの灰', free: true, desc: '灰色の上下に紺', u: { jersey: 0x8f939a, pants: 0x8f939a, under: 0x1c2b4a, sock: 0x1c2b4a, belt: 0x1c2b4a, pipe: 0x1c2b4a } },
  { id: 'uni_pin', kind: 'uni', name: '紺の縦じま', desc: '白に紺の細い縦じま', u: { jersey: 0xf1f1ef, pants: 0xf1f1ef, under: 0x1b2440, sock: 0x1b2440, belt: 0x1b2440, stripe: 0x1b2440, pipe: 0x1b2440 } },
  { id: 'uni_red', kind: 'uni', name: '赤い上着', desc: '赤の上着に白いズボン', u: { jersey: 0xb5232b, pants: 0xeeeff1, under: 0x1a1a1c, sock: 0xb5232b, belt: 0x1a1a1c, pipe: 0xffffff } },
  { id: 'uni_sky', kind: 'uni', name: '空色', desc: '空色の上下に紺', u: { jersey: 0x8cc4ea, pants: 0x8cc4ea, under: 0x1c2b4a, sock: 0x1c2b4a, belt: 0x1c2b4a, pipe: 0x1c2b4a } },
  { id: 'uni_blackgold', kind: 'uni', name: '黒と金', desc: '黒の上下に金の縦じま', u: { jersey: 0x18181b, pants: 0x18181b, under: 0x18181b, sock: 0xd4a017, belt: 0xd4a017, stripe: 0xd4a017, pipe: 0xd4a017 } },
  // 選手カードの枠
  { id: 'frame_basic', kind: 'frame', name: 'いつもの紺', free: true, desc: '紺と金の、はじめの枠' },
  { id: 'frame_wood', kind: 'frame', name: '木のベンチ', free: true, desc: 'ベンチの板の色' },
  { id: 'frame_silver', kind: 'frame', name: '銀', desc: '光る銀の枠' },
  { id: 'frame_gold', kind: 'frame', name: '金', desc: '光る金の枠' },
  { id: 'frame_night', kind: 'frame', name: 'ナイター', desc: '夜の球場の照明' },
  { id: 'frame_field', kind: 'frame', name: '球場の芝と土', desc: '芝の縞と内野の土' },
  { id: 'frame_rainbow', kind: 'frame', name: '虹', desc: '7色の虹の枠' },
  { id: 'frame_snow', kind: 'frame', name: '冬の夜空', season: { m: 12, name: '冬' }, desc: '雪の降る夜空' },
  { id: 'frame_newyear', kind: 'frame', name: '初日の出', season: { m: 1, name: 'お正月' }, desc: '紅白と金の、初日の出' },
  { id: 'frame_camp', kind: 'frame', name: '春のキャンプ', season: { m: 2, name: '春のキャンプ' }, desc: '若草と青空' },
  { id: 'frame_pass', kind: 'frame', name: 'シーズンパス', pass: true, desc: 'シーズンパスの間だけ使える、紫と金の枠' },
  { id: 'frame_ball', kind: 'frame', name: 'ボール袋の名人', comp: 'ball', desc: 'ボール袋の4種類の球をそろえた人の枠' },
  { id: 'frame_hof', kind: 'frame', name: '殿堂の常連', comp: 'hof', desc: '殿堂に5人の選手を残した人の枠' },
  // 12/1 道具の図鑑の節目・☆5(js/gear.js・js/gachaplus.js)。見た目だけ(ガチャの品・BP・券は付けない。docs/balance_1201.md)
  { id: 'frame_zk25', kind: 'frame', name: '道具棚', comp: 'zk25', desc: '道具の図鑑で25種を集めた人の枠' },
  { id: 'frame_zk50', kind: 'frame', name: '銀の陳列棚', comp: 'zk50', desc: '道具の図鑑で50種を集めた人の枠' },
  { id: 'frame_zk75', kind: 'frame', name: '金の陳列棚', comp: 'zk75', desc: '道具の図鑑で75種を集めた人の枠' },
  { id: 'frame_zk100', kind: 'frame', name: '道具博物館', comp: 'zk100', desc: '道具の図鑑で100種を集めた人の枠' },
  { id: 'frame_st5', kind: 'frame', name: '星屑', comp: 'st5', desc: 'どれか1つの道具を☆5にした人の枠' },
  // 称号(選手カードの名前の下)
  { id: 'title_none', kind: 'title', name: 'なし', free: true, desc: '称号を出さない' },
  { id: 'title_ball', kind: 'title', name: '客席の名手', comp: 'ball', desc: 'ボール袋の4種類の球をそろえた' },
  { id: 'title_hof', kind: 'title', name: '殿堂の常連', comp: 'hof', desc: '殿堂に5人の選手を残した' },
  { id: 'title_zk10', kind: 'title', name: '道具集めの一歩', comp: 'zk10', desc: '道具の図鑑で10種を集めた' },
  { id: 'title_zk25', kind: 'title', name: '道具通', comp: 'zk25', desc: '道具の図鑑で25種を集めた' },
  { id: 'title_zk50', kind: 'title', name: '道具の目利き', comp: 'zk50', desc: '道具の図鑑で50種を集めた' },
  { id: 'title_zk100', kind: 'title', name: '道具博物館の館長', comp: 'zk100', desc: '道具の図鑑で100種を集めた' },
  { id: 'title_st5', kind: 'title', name: '☆5の守り神', comp: 'st5', desc: 'どれか1つの道具を☆5にした' },
  { id: 'title_wk4', kind: 'title', name: '皆勤の守備職人', comp: 'wk4', desc: '毎週の課題を3つ全部終えた週が4回' },
  // 12/1 夜 勝ちの演出の色(オンライン対戦で勝った時の紙吹雪と光。js/versus.js の resultFx)。はじめは今までの色
  { id: 'winfx_basic', kind: 'winfx', name: 'いつもの', free: true, desc: '金・赤・青の紙吹雪(はじめの色)' },
  { id: 'entr_basic', kind: 'entr', name: 'いつもの', free: true, desc: 'マッチングの時の、はじめの見せ方' },
  ...W7_DEF(),
  ...VSM_DEF(),
];
// 12/2 オンライン対戦のシーズン(js/vs_mon.js)。見た目だけ。強さ・勝ち負け・ランキングには効かない。
//   vsm.top: その月の勝ち越しランキング上位 100 人(前の月の最後の順位でも可)だけが BP で買える。vsm.sea: その月(日本時間 YYYYMM)だけ BP で買える。
//   vsm.rw: 月が終わった時の順位で配る(買えない)。持っているかは localStorage の r4walk.vsmon.v1 の own。絵は img/vsmon/(vsmon.css。無い時は色だけ)
function VSM_DEF() {
  const L = [
    { id: 'gc_vtop', kind: 'gcolor', name: '上位の黒金', desc: '黒の革に金の糸・手首に金の帯。上位100人だけが買えるグラブの色', c: 0x161514, st: 0xd9a826, vsm: { top: 1 }, bp: VSM_PRICE.top_glove, img: 'glove_top' },
    { id: 'frame_vtop', kind: 'frame', name: '上位の紺と金', desc: '上位100人だけが買える名前の枠', vsm: { top: 1 }, bp: VSM_PRICE.top_frame, win: ['#ffd23a', '#fff3b0', '#1b3f96', '#ffffff', '#e9b923'], ray: '#ffd23a' },
    { id: 'entr_vtop', kind: 'entr', name: '照明の登場', desc: '上位100人だけが買える、マッチングの時の登場の見せ方(相手の画面にも出ます)', vsm: { top: 1 }, bp: VSM_PRICE.top_entr },
  ];
  L.push({ id: 'entr_vsr1', kind: 'entr', name: '首位の登場', desc: '月のランキングで1位になった人だけの登場。照明が点いて歓声が上がる(相手の画面にも出ます)', vsm: { rw: 'r1' } });
  for (const [, t, nm] of VSM_TIERS) L.push({ id: `frame_vs${t}`, kind: 'frame', name: `${nm}の枠`, desc: `オンライン対戦の月のランキングで${nm === '首位' ? '1位' : nm === '表彰台' ? '3位以内' : nm === '十傑' ? '10位以内' : '100位以内'}になった人の枠`, vsm: { rw: t } });
  for (const ym of vsmYms()) {
    const y = +ym.slice(0, 4), m = +ym.slice(4);
    for (const [n, t, nm] of VSM_TIERS) L.push({ id: `title_s${ym}${t}`, kind: 'title', name: `${m}月の${nm}`, desc: `${y}年${m}月のオンライン対戦で${n === 1 ? '1位' : `${n}位以内`}`, vsm: { rw: t, ym }, glow: `vs${t}` });
    // 1位・3位以内にその月だけの限定グラブ(売らない。取った人だけ)。革の色は月ごと、糸と帯は 1 位が金・3 位以内が銀
    const lc = VSM_GLOVE_C[(m - 1) % 12];
    L.push({ id: `gc_vs${ym}r1`, kind: 'gcolor', name: `${m}月の首位のグラブ`, desc: `${y}年${m}月のオンライン対戦で1位になった人だけのグラブ(金の糸)`, c: lc, st: 0xe9b923, vsm: { rw: 'r1', ym }, img: 'glove_r1' });
    L.push({ id: `gc_vs${ym}r3`, kind: 'gcolor', name: `${m}月の表彰台のグラブ`, desc: `${y}年${m}月のオンライン対戦で3位以内になった人だけのグラブ(銀の糸)`, c: lc, st: 0xd7dde6, vsm: { rw: 'r3', ym }, img: 'glove_r3' });
    L.push({ id: `frame_vss${ym}`, kind: 'frame', name: `${m}月のシーズン`, desc: `${y}年${m}月の間だけ BP で買える枠`, vsm: { sea: ym }, bp: VSM_PRICE.sea_frame });
  }
  return L;
}
const K_VSM = 'r4walk.vsmon.v1';
export const vsmOwn = () => { const j = LS.get(K_VSM, null); return j && j.own && typeof j.own === 'object' ? j.own : {}; };
// 12/1 夜 持ち主 20:05「課金圧は、案内を増やすのではなく、欲しくなる物を増やして強める」: 第7弾「ナイターの主役」(着せ替え 24 種。見た目だけ)。
//   道具ガチャ(js/gear.js)に入る。レア度の割り当ては今の弾と同じ割合(SSR 1・SR 2・R 2・N 1 → 4・8・8・4)。確率・天井・値段は変えない(レア度ごとの確率はそのまま)。
//   w7: { rar } ガチャのレア度。bp: BP で直接買える値段(SR 2,800・R 1,400。期間限定パックの 7,000 BP で SR 2 つと R 1 つがちょうど買える)。SSR と N は BP では買えない。
//   win: 勝ちの演出の色(紙吹雪 5 色 + 光)。frame・title・winfx に付く(付けている枠・称号に win があれば、勝ちの演出の色より先に使う)。
//   fx: 'anim' 動く枠(locker.css の .bpFr-n7aurora など)。glow: 光る称号(対戦の札・ランキング)。
//   ほかの人に見える目玉(SSR): 枠「極光のナイター」「花火大会」と称号「満天の守護神」(対戦の札・ランキングの名前に出る = js/versus.js の f・h。データベースの決まりは今のまま)。
//   持っているかは js/gear.js の保存(r4walk.gear.v1 の own)。ガチャで出た物と BP で買った物は、ブラウザ版でもアプリ版でも使える(遊んで手に入れた物)。
export const W7 = { id: 'cw7', name: '新しい着せ替え第7弾「ナイターの主役」', from: '2026-12-02T00:00', to: '2026-12-14T23:59' };
function W7_DEF() {
  const w = (id, kind, rar, name, desc, o) => ({ id, kind, name, desc, w7: { rar }, ...(o || {}) });
  const U = (jersey, pants, under, sock, belt, pipe, stripe) => ({ u: { jersey, pants, under, sock, belt, pipe, ...(stripe != null ? { stripe } : {}) } });
  return [
    // SSR 4(目玉 3: 動く枠 2・光る称号 1)
    w('frame_n7aurora', 'frame', 'SSR', '極光のナイター', '夜空に揺れる極光の、動く枠', { fx: 'anim', win: ['#3dffb0', '#7a5cff', '#33d1ff', '#c6ffef', '#ff7ad9'], ray: '#7affd2' }),
    w('frame_n7hanabi', 'frame', 'SSR', '花火大会', '金と赤の花火がはじける、動く枠', { fx: 'anim', win: ['#ff4d6d', '#ffd23a', '#ff8a1a', '#ffffff', '#6ad1ff'], ray: '#ffd23a' }),
    w('title_n7star', 'title', 'SSR', '満天の守護神', '星のように光る称号', { glow: 'star', win: ['#ffe27a', '#ffffff', '#9ad0ff', '#ffd23a', '#c9b8ff'], ray: '#fff2b0' }),
    w('uni_n7gold', 'uni', 'SSR', '黄金の白ユニ', '白に金の縦じま・金のソックス', U(0xf4f1e6, 0xf4f1e6, 0xc9971f, 0xc9971f, 0x1a1a1a, 0xc9971f, 0xe2b84a)),
    // SR 8
    w('frame_n7neon', 'frame', 'SR', 'ネオンの電光', '桃と水色のネオン管', { bp: 2800 }),
    w('frame_n7moon', 'frame', 'SR', '月夜のスタンド', '満月と夜のスタンド', { bp: 2800 }),
    w('frame_n7board', 'frame', 'SR', '電光掲示板', 'だいだい色の電球の点', {}),
    w('uni_n7navyred', 'uni', 'SR', '紺と赤のナイター', '紺の上着・赤いソックス', { bp: 2800, ...U(0x14214a, 0xeeeff1, 0xc4262d, 0xc4262d, 0x14214a, 0xc4262d) }),
    w('uni_n7violet', 'uni', 'SR', '紫紺の上下', '紫紺の上下に金のソックス', U(0x3a2466, 0x3a2466, 0x111111, 0xe9b923, 0x111111, 0xe9b923)),
    w('title_n7ace', 'title', 'SR', '夜空の名手', 'ナイターで光る守備の名手', { bp: 2800 }),
    w('winfx_n7gold', 'winfx', 'SR', '金の紙吹雪', '勝った時に金色の紙吹雪', { win: ['#ffd23a', '#fff3b0', '#ffae00', '#ffffff', '#ff8a1a'], ray: '#ffe08a' }),
    w('gp_n7galaxy', 'gpat', 'SR', '銀河', '青白い星の粒', { p: 8, pc: 0xbfd4ff }),
    // R 8
    w('uni_n7forest', 'uni', 'R', '深緑と白', '深緑の上着に白いズボン', { bp: 1400, ...U(0x1f5a36, 0xeeeff1, 0x1f5a36, 0x1f5a36, 0x1a1a1a, 0xffffff) }),
    w('uni_n7orange', 'uni', 'R', '橙のビジター', '橙の上着に灰のズボン', U(0xe8742a, 0x8f939a, 0x1c2b4a, 0xe8742a, 0x1c2b4a, 0x1c2b4a)),
    w('uni_n7sock', 'uni', 'R', '白に黒のソックス', '白の上下に黒いソックス', { bp: 1400, ...U(0xf1f1ef, 0xf1f1ef, 0x18181b, 0x18181b, 0x18181b, 0x18181b) }),
    w('frame_n7tower', 'frame', 'R', '照明塔', '白い照明の光の枠', { bp: 1400 }),
    w('title_n7dive', 'title', 'R', '飛び込み職人', '飛び込んで捕るのが得意', {}),
    w('title_n7night', 'title', 'R', 'ナイターの住人', '夜の試合が好き', { bp: 1400 }),
    w('winfx_n7blue', 'winfx', 'R', '青い光', '勝った時に青い光と紙吹雪', { win: ['#3fa9ff', '#9ad8ff', '#ffffff', '#1f6bff', '#7ad1ff'], ray: '#9ad8ff' }),
    w('gc_n7navy', 'gcolor', 'R', '濃紺', '濃紺の革に金の糸', { c: 0x16224a, st: 0xf0c43a }),
    // N 4
    w('title_n7rookie', 'title', 'N', '夜の新人', 'ナイターの新人', {}),
    w('frame_n7dusk', 'frame', 'N', '夕暮れ', '夕焼けから夜へ', {}),
    w('gc_n7gray', 'gcolor', 'N', '灰', '灰色の革に白い糸', { c: 0x7d8089, st: 0xffffff }),
    w('winfx_n7white', 'winfx', 'N', '白い紙吹雪', '勝った時に白い紙吹雪', { win: ['#ffffff', '#e8eef8', '#cfd8e6', '#ffffff', '#b8c4d6'], ray: '#ffffff' }),
  ];
}
// 第7弾が始まっているか(?evnow= の試験は js/events.js と同じ形)
const jstT = (s) => Date.parse(s + ':00+09:00');
const evNow = () => { try { const m = /[?&]evnow=([0-9T:-]+)/.exec(location.search); if (m) { const t = jstT(m[1]); if (Number.isFinite(t)) return t; } } catch (e) { /* */ } return Date.now(); };
export const w7Open = () => evNow() >= jstT(W7.from);
export const W7_ITEMS = () => CAT.filter((c) => c.w7);
const BY = Object.fromEntries(CAT.map((c) => [c.id, c]));
export const KINDS = [['glove', 'グラブ'], ['uni', 'ユニフォーム'], ['frame', 'カードの枠'], ['title', '称号'], ['winfx', '勝ちの演出']];   // ロッカーのタブ(グラブは色と柄)。12/1 夜 称号・勝ちの演出も選べるように(第7弾)
const DEF = { gcolor: 'gc_brown', gpat: 'gp_plain', uni: 'uni_home', frame: 'frame_basic', title: 'title_none', winfx: 'winfx_basic', entr: 'entr_basic' };   // 12/2 entr: マッチングの時の登場(対戦のシーズンの品)
// コレクションのごほうび(見た目だけ。買う物をそろえても何も当たらない: ボール袋と殿堂だけ)
export const BALL_KINDS = [['foul', 'game', '試合のファウル'], ['foul', 'seat', '席に飛んできたファウル'], ['foul', 'ticket', '券で飛んできたファウル'], ['hr', 'ticket', '券で飛んできたホームラン']];
export const HOF_NEED = 5;
export const HOF_BASE = 50, HOF_PASS = 300;   // 殿堂に残せる選手の数(シーズンパスの間は 300。パスをやめても、残した選手は消さない)

const store = () => window.__bpStore || null;   // アプリ版だけ(shop/shop.js)
const ballBag = () => LS.get('r4walk.ballbag', []);
const hofN = () => { const a = LS.get('r4walk.career.hof.v1', []); return Array.isArray(a) ? a.length : 0; };
// 12/1 道具の図鑑の節目(集めた種類の数)・☆5(どれか 1 つの道具)・毎週の課題(3 つ全部の週が 4 回)。gear.js の保存を直に読む(読み込みの輪を作らない)
//   ZK_REWARD を false にすると、図鑑の節目の枠と称号を出さない(景品の決まりの確かめで止める時のためのスイッチ。docs/balance_1201.md)
export const ZK_REWARD = false;   // 12/1 BP を課金で売るので、「N 種類集めたら枠・称号」はコンプガチャ(景品表示法)に当たるおそれがあり止めた
export const ZK_STEPS = [10, 25, 50, 75, 100];
const gearOwn = () => { const g = LS.get('r4walk.gear.v1', null); return g && g.own && typeof g.own === 'object' ? g.own : {}; };
export const gearKinds = () => Object.keys(gearOwn()).length;
export function compDone(what) {
  if (what === 'ball') { const b = ballBag(); return BALL_KINDS.every(([k, h]) => b.some((x) => x.kind === k && x.how === h)); }
  if (what === 'hof') return hofN() >= HOF_NEED;
  const m = /^zk(\d+)$/.exec(what || ''); if (m) return ZK_REWARD && gearKinds() >= +m[1];
  if (what === 'st5') return Object.values(gearOwn()).some((o) => o && (+o.x || 0) >= 15);
  if (what === 'wk4') { const p = LS.get('r4walk.bp.v1', null); return !!(p && p.wk && (+p.wk.full || 0) >= 4); }
  return false;
}
export const passOn = () => { const s = store(); return !!(s && s.passActive && s.passActive()); };
export const nowMonth = () => new Date().getMonth() + 1;
// 季節の物が、もう出た(一度でも並んだ)か: 2026-12 から順に出す
export function released(c) {
  if (c.w7) return w7Open();   // 12/1 夜 第7弾は始まりの日から
  if (!c.season) return true;
  const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1;
  const first = c.season.m >= 12 ? [2026, c.season.m] : [2027, c.season.m];
  return y > first[0] || (y === first[0] && m >= first[1]);
}
export const inSeason = (c) => !!c.season && c.season.m === nowMonth();
// 11/26 サクサク: 持っているかの答えを少しの間(0.5 秒)覚える。ロッカー・コレクションを描くたびに、ボール袋・殿堂・受け取った物の記録を何十回も読み直していた。
// 着せ替えが変わった時(fire)・ストアの答えが来た時は忘れる
const OWN = new Map(); let ownT = 0;
export function forgetOwned() { OWN.clear(); }
export function owned(id) {
  const now = Date.now(); if (now - ownT > 500) { OWN.clear(); ownT = now; }
  if (OWN.has(id)) return OWN.get(id);
  const v = ownedNow(id); OWN.set(id, v); return v;
}
function ownedNow(id) {
  const c = BY[id]; if (!c) return false;
  if (c.free) return true;
  if (c.comp) return compDone(c.comp);
  if (c.pass) return passOn();
  if (c.w7) return !!gearOwn()[id];
  if (c.vsm) return !!vsmOwn()[id];   // 12/2 対戦のシーズンの品(js/vs_mon.js が買う・配る)   // 12/1 夜 第7弾: ガチャで出た・BP で買った(js/gear.js の保存)
  const s = store();
  if (s && s.owns && s.owns(id)) return true;
  if (c.season && (LS.get(K_CLAIM, {})[id] || (passOn() && released(c)))) return true;
  return false;
}
// パスの月の季節の物を受け取る(パスの間に 1 回。受け取った物はパスをやめても残る)
export function passGifts() { return CAT.filter((c) => c.season && inSeason(c)); }
export function claimPassGifts() {
  if (!passOn()) return [];
  const cl = LS.get(K_CLAIM, {}), got = [];
  for (const c of passGifts()) if (!cl[c.id]) { cl[c.id] = Date.now(); got.push(c); }
  LS.set(K_CLAIM, cl); if (got.length) fire();
  return got;
}
export const claimed = (id) => !!LS.get(K_CLAIM, {})[id];
export function hofCap() { return passOn() ? HOF_PASS : HOF_BASE; }

// ---------------------------------------------------------------- 使っている物
let EQ = { ...DEF, ...LS.get(K_EQ, {}) };
export function eq() {
  // 使えなくなった物(パスが切れた・払い戻し)は、はじめの物に戻して見せる(記録は残す: また使えるようになったら戻る)
  const out = {};
  for (const k of Object.keys(DEF)) out[k] = EQ[k] && BY[EQ[k]] && BY[EQ[k]].kind === k && owned(EQ[k]) ? EQ[k] : DEF[k];
  return out;
}
export function equip(id) {
  const c = BY[id]; if (!c || !owned(id)) return false;
  EQ[c.kind] = id; LS.set(K_EQ, EQ); fire(); return true;
}
const LIS = new Set();
export function onChange(cb) { LIS.add(cb); }
export function fire() { OWN.clear(); for (const cb of LIS) { try { cb(); } catch (e) { console.warn(e); } } applyAll(); }
export const get = (id) => BY[id];
export const items = (kind) => CAT.filter((c) => c.kind === kind);
export const frameClass = (id) => `bpFr bpFr-${(id || eq().frame).replace(/^frame_/, '')}`;
export const titleText = (id) => { const t = BY[id || eq().title]; return t && t.id !== 'title_none' ? t.name : ''; };
// 12/1 夜 光る称号の class(対戦の札・ランキング・選手カード)。無ければ ''
export const titleCls = (id) => { const t = BY[id || eq().title]; return t && t.glow ? `bpTtl-${t.glow}` : ''; };
// 12/1 夜 勝ちの演出の色: 付けている枠 → 称号 → 勝ちの演出 の順に、win を持つ物。無ければ null(今までの色)
export function winOf(e0) {
  const e = e0 || eq();
  for (const k of ['frame', 'title', 'winfx']) { const c = BY[e[k]]; if (c && c.win && owned(c.id)) return { cf: c.win.slice(0, 5), ray: c.ray || c.win[0], id: c.id, name: c.name }; }
  return null;
}
// 新しく使えるようになった物(コレクションのごほうび)を一度だけ知らせる
export function newlyUnlocked() {
  const seen = LS.get(K_SEEN, {}), out = [];
  for (const c of CAT) if (c.comp && owned(c.id) && !seen[c.id]) { seen[c.id] = 1; out.push(c); }
  if (out.length) LS.set(K_SEEN, seen);
  return out;
}

// ---------------------------------------------------------------- グラブの色(main.js の fp_glove の材質に足すシェーダー)
// スキャンの絵の明るさ(陰影・しわ)はそのまま使い、色だけ替える。白っぽく色の薄い所(糸)は糸の色、とても暗い所は 2 色目
export function gloveUniforms() {
  return { uOn: { value: 0 }, uBase: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() }, uSt: { value: new THREE.Color() }, uPc: { value: new THREE.Color() }, uPat: { value: 0 }, uDarkK: { value: 0.8 } };
}
// 色と柄(どちらも id。省くと今使っている物)
export function setGlove(U, mat, color, pat) {
  const e = eq(), c = BY[color || e.gcolor] || BY.gc_brown, p = BY[pat || e.gpat] || BY.gp_plain;
  U.uOn.value = c.scan && !p.p ? 0 : 1;
  const base = new THREE.Color(c.c);
  U.uBase.value.copy(base); U.uAcc.value.copy(base).multiplyScalar(0.35); U.uSt.value.setHex(c.st);
  if (p.pc === -1 || p.pc == null) U.uPc.value.copy(base).multiplyScalar(0.45); else U.uPc.value.setHex(p.pc);
  U.uPat.value = p.p || 0;
  if (mat) mat.roughness = c.id === 'gc_black' ? 0.42 : 0.56;
}
export function patchGlove(mat, U) {
  if (mat.userData.bpGlove) return;
  mat.userData.bpGlove = U;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGP; uniform float uOn; uniform vec3 uBase; uniform vec3 uAcc; uniform vec3 uSt; uniform vec3 uPc; uniform float uPat; uniform float uDarkK;
float gH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gH(i), gH(i + vec3(1,0,0)), f.x), mix(gH(i + vec3(0,1,0)), gH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gH(i + vec3(0,0,1)), gH(i + vec3(1,0,1)), f.x), mix(gH(i + vec3(0,1,1)), gH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if (uOn > 0.5) {
    vec3 tc = sampledDiffuseColor.rgb;
    float lum = dot(tc, vec3(0.2126, 0.7152, 0.0722));
    float mx = max(tc.r, max(tc.g, tc.b)), mn = min(tc.r, min(tc.g, tc.b));
    float sat = (mx - mn) / max(mx, 1e-3);
    float stitch = smoothstep(0.26, 0.4, lum) * (1.0 - smoothstep(0.3, 0.46, sat));
    float dark = 1.0 - smoothstep(0.02, 0.05, lum);
    float shade = clamp(pow(lum / 0.13, 0.85), 0.25, 1.25);
    vec3 base = uBase;
    vec2 q = vGP.xy; float pt = 0.0;
    int P = int(uPat + 0.5);
    if (P == 1) { vec2 g = q / 0.055; vec2 f = fract(g) - 0.5; float a = atan(f.y, f.x), r = length(f);
      float rr = mix(0.13, 0.3, pow(0.5 + 0.5 * cos(5.0 * a + 1.57), 2.0)); pt = 1.0 - smoothstep(rr - 0.03, rr + 0.03, r) ; pt *= step(0.3, gH(vec3(floor(g), 1.0))); }
    else if (P == 2) { float z = abs(fract(q.y / 0.07) - 0.5) * 0.05; float d = abs(q.x + 0.005 - z); pt = (1.0 - smoothstep(0.007, 0.011, d)) * step(-0.12, q.y) * step(q.y, 0.15); }
    else if (P == 3) { float h = q.y + 0.154; float edge = 0.08 + 0.05 * gN(vec3(q.x * 45.0, 0.0, 3.0)) + 0.02 * sin(q.x * 140.0); pt = 1.0 - smoothstep(edge - 0.008, edge + 0.008, h);
      base = mix(base, mix(vec3(1.0, 0.62, 0.05), vec3(0.85, 0.12, 0.03), smoothstep(edge * 0.3, edge, h)), pt); pt = 0.0; }
    else if (P == 4 || P == 10) { vec2 g = q / 0.06 + vec2(0.0, 0.5 * step(0.5, fract(floor(q.x / 0.06) * 0.5))); vec2 f = fract(g) - 0.5; float a = atan(f.y, f.x), r = length(f);
      float rr = 0.26 * (0.55 + 0.45 * abs(cos(2.5 * a))); pt = (1.0 - smoothstep(rr - 0.025, rr + 0.025, r)) * step(0.35, gH(vec3(floor(g), 2.0))); }
    else if (P == 5) { float n = gN(vGP * 34.0) * 0.65 + gN(vGP * 85.0) * 0.35; base = n < 0.43 ? uPc : n < 0.6 ? base : mix(base, vec3(0.6), 0.5); }
    else if (P == 6) { pt = step(0.7, abs(fract(q.x / 0.026) - 0.5) * 2.0); }
    else if (P == 7) { pt = mod(floor(q.x / 0.028) + floor(q.y / 0.028), 2.0); }
    else if (P == 8) { pt = smoothstep(0.78, 0.84, gN(vGP * 150.0)); }
    else if (P == 9) { pt = smoothstep(-0.006, 0.006, vGP.x - 0.02); }
    base = mix(base, uPc, pt);
    vec3 col = base * shade;
    col = mix(col, uAcc, dark * uDarkK * 0.6);
    col = mix(col, uSt * clamp(lum / 0.3, 0.75, 1.2), stitch);
    sampledDiffuseColor.rgb = col;
  }
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  mat.customProgramCacheKey = () => 'bpGlove2';
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- 自分の選手のユニフォーム(js/uniform.js の uniformKit が kit.ownUni を見る)
export const uniOf = (id) => { const c = BY[id || eq().uni]; return (c && c.u) || null; };
// 選手カードの後ろ姿の絵(img/career_card_back.webp)の白い服の所だけを、そのユニフォームの色にした絵(ユニフォームごとに 1 回作って覚える)
const ART = new Map();
export function uniArt(id) {
  id = id || eq().uni; const u = uniOf(id);
  if (!u) return Promise.resolve(null);
  if (ART.has(id)) return ART.get(id);
  const p = new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      try {
        const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, W, H), P = d.data;
        const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
        const J = rgb(u.jersey), Pn = rgb(u.pants), S = u.stripe != null ? rgb(u.stripe) : null;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, r = P[i], gg = P[i + 1], b = P[i + 2];
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = (mx - mn) / Math.max(mx, 1), l = (r + gg + b) / 3;
          // 服の白(色が薄くて明るい)。光の縁(とても明るい)は少しだけ
          if (sat > 0.2 || l < 95 || b - r > 38 || x < W * 0.1 || x > W * 0.93 || y < H * 0.2) continue;   // 服の所だけ(後ろの光の筋は青みが強い・服の外)
          const k = Math.min(1, (0.2 - sat) / 0.08) * Math.min(1, (l - 95) / 40) * (l > 245 ? 0.5 : 1);
          let col = y > H * 0.72 ? Pn : J;
          if (S && x % 11 < 2 && sat < 0.12 && y > H * 0.24) col = S;
          const sh = l / 225;
          P[i] = r + (Math.min(255, col[0] * sh) - r) * k; P[i + 1] = gg + (Math.min(255, col[1] * sh) - gg) * k; P[i + 2] = b + (Math.min(255, col[2] * sh) - b) * k;
        }
        g.putImageData(d, 0, 0);
        res(c.toDataURL('image/jpeg', 0.86));
      } catch (e) { res(null); }
    };
    im.onerror = () => res(null);
    im.src = 'img/career_card_back.webp';
  });
  ART.set(id, p);
  return p;
}

// ---------------------------------------------------------------- 試合の中へつける
const GU = gloveUniforms();
let gloveMat = null;
function applyGlove() {
  const A = window.__app, G = A && A.fpGlove; if (!G) return false;
  if (!gloveMat) G.traverse((o) => { if (o.isMesh && !gloveMat) { gloveMat = o.material; patchGlove(gloveMat, GU); } });
  if (gloveMat) setGlove(GU, gloveMat);
  return !!gloveMat;
}
function applyUni() {
  const d = window.__app && window.__app.defense; if (!d || !d.fig) return;
  const u = uniOf();
  for (const k of Object.keys(d.fig)) {
    const f = d.fig[k]; if (!f || !f.kit) continue;
    const want = k === d.my ? u : null;
    if ((f.kit.ownUni || null) !== want) { f.kit = { ...f.kit }; if (want) f.kit.ownUni = want; else delete f.kit.ownUni; try { f.dress(); } catch (e) { /* 次で */ } }
  }
}
export function applyAll() { try { applyGlove(); } catch (e) { console.warn(e); } try { applyUni(); } catch (e) { console.warn(e); } }
// グラブは読み込みが後なので、つくまで見る。ユニフォームは守る位置が替わるので時々見る
setInterval(() => { if (!gloveMat) applyGlove(); applyUni(); }, 1000);

const api = { vsmOwn, vsmYms, VSM_TIERS, VSM_PRICE, CAT, KINDS, BALL_KINDS, HOF_NEED, get, items, owned, eq, equip, onChange, fire, frameClass, titleText, titleCls, winOf, W7, w7Open, W7_ITEMS, uniArt, uniOf, compDone, passOn, passGifts, claimPassGifts, claimed, hofCap, inSeason, released, nowMonth, newlyUnlocked, patchGlove, gloveUniforms, setGlove, applyAll };
window.__bpCos = api;
export default api;
