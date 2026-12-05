// 11/26 アプリ版の売り物(着せ替え・はじめてパック・シーズンパス・飛んでくる券)の商品 ID と中身。値段は書かない(ストアから読む)。
// 表は store/iap_1126.md。登録の台本は play/play_iap_1126.py・play/rc_bokura_1126.py・ios_release/bokura_1118/bokura_iap_1126.py(どれもこのファイルの写しの表 play/items_1126.py を読む)。
// 着せ替えの一覧そのもの(名前・色)は site の js/cosmetics.js。
//   単品: 商品 'bp_<着せ替えの id>'、RevenueCat の権利 'cos_<着せ替えの id>'
//   セット・まとめ・はじめてパック: 中身の着せ替えの権利(と球場の権利)に、その商品を付ける
//   シーズンパス: 自動更新(1 か月)、権利 bokura_pass
//   券: 消耗型。権利は無く、購入の記録(transactionIdentifier)を端末で数える
// 11/26 ChatGPT の案(ロッカー: 色 8 × 柄 8)に合わせて、グラブは「色」と「柄」を別々に売る。茶・黒の色と無地は、はじめから使える
export const SINGLE = ['gc_red', 'gc_blue', 'gc_green', 'gc_white', 'gc_yellow', 'gc_pink',
  'gp_star', 'gp_bolt', 'gp_flame', 'gp_sakura', 'gp_camo', 'gp_stripe', 'gp_check',
  'uni_pin', 'uni_red', 'uni_sky', 'uni_blackgold',
  'frame_silver', 'frame_gold', 'frame_night', 'frame_field', 'frame_rainbow',
  'gp_snow', 'frame_snow', 'gp_kohaku', 'frame_newyear', 'gp_wakaba', 'frame_camp'];
export const SEASONAL = ['gp_snow', 'frame_snow', 'gp_kohaku', 'frame_newyear', 'gp_wakaba', 'frame_camp'];
export const REGULAR = SINGLE.filter((id) => !SEASONAL.includes(id));
export const SETS = {
  bp_set_gcolor6: { name: 'グラブの色 6色セット', items: ['gc_red', 'gc_blue', 'gc_green', 'gc_white', 'gc_yellow', 'gc_pink'] },
  bp_set_gpat7: { name: 'グラブの柄 7種セット', items: ['gp_star', 'gp_bolt', 'gp_flame', 'gp_sakura', 'gp_camo', 'gp_stripe', 'gp_check'] },
  bp_set_uni4: { name: 'ユニフォーム 4着セット', items: ['uni_pin', 'uni_red', 'uni_sky', 'uni_blackgold'] },
  bp_set_frame4: { name: 'カードの枠 4種セット', items: ['frame_silver', 'frame_gold', 'frame_night', 'frame_field'] },
  bp_set_winter: { name: '冬のセット', season: 12, items: ['gp_snow', 'frame_snow'] },
  bp_set_newyear: { name: 'お正月のセット', season: 1, items: ['gp_kohaku', 'frame_newyear'] },
  bp_set_camp: { name: '春のキャンプのセット', season: 2, items: ['gp_wakaba', 'frame_camp'] },
};
export const ALL = { id: 'bp_locker_all', name: '着せ替えまとめ', items: REGULAR };
export const STARTER = { id: 'bp_starter', name: 'お得パック', stadiums: ['dome', 'park', 'ring'], items: ['gc_blue', 'gp_bolt', 'frame_gold'] };
export const PASS = { id: 'bp_pass_monthly', ent: 'bokura_pass', name: 'シーズンパス' };
export const TIX = { bp_tix_5: 5, bp_tix_15: 15, bp_tix_40: 40 };
// 11/27 持ち主「課金したら良い感じに能力上がりやすいみたいなの付けて」(表は store/iap_boost_1127.md)。守備のキャリアの成長(site の js/career.js が使う)
//   成長ブースト: 買い切り・権利 bokura_boost(経験値ずっと 1.5 倍)
//   特訓チケット: 消耗型(1 枚で次の 1 試合の経験値 2 倍)。能力アップの特訓: 消耗型(選んだ能力がすぐ +3、70 から +2)。どちらも権利なし・購入の記録を端末で数える
export const GROW = {
  boost: { id: 'bp_boost_xp', ent: 'bokura_boost' },
  train: { bp_train_1: 1, bp_train_5: 5, bp_train_15: 15 },
  abup: { bp_abup_1: 1, bp_abup_3: 3 },
};
// 11/28 夜 道具ガチャ(site の js/gear.js)。消耗型。買ったらすぐ引く(引く権利を持ち越さない)。権利なし・購入の記録を端末で 1 回ずつ数える
export const GACHA = { bp_gacha_1: 1, bp_gacha_10: 10 };
// 11/29 持ち主「課金圧良い感じにしてください」(案は 球場_歩く_R4_2026-11-17/docs/課金圧_1129.md、表は store/iap_pay_1129.md・play/items_1129.py)
//   はじめてパック: 買い切り(1 回だけ)。特訓チケット 3 枚・成長ブースト 3 日分・ユニフォーム「紺の縦じま」。
//   ユニフォームは権利 cos_uni_pin。チケットとブーストの日は購入の記録(transactionIdentifier)ごとに 1 回だけ足す(新しい端末では前の記録を足さない)
export const FIRST = { id: 'bp_first_pack', name: 'はじめてパック', items: ['uni_pin'], train: 3, boostDays: 3, hours: 48 };
// 12/1 10:40 持ち主「ガチャですけどこれ課金して追加ポイント買える追加できるようにして」(年齢区分が上がるのを承知で「BP を売る」を選んだ)。
//   BP のパック: 消耗型。権利なし・購入の記録(transactionIdentifier)ごとに 1 回だけ、site の js/points.js の有償の BP(paid)に足す。
//   有償の BP は買った日から 180 日で消える。ガチャは今まで通り BP で引く(無料の BP から先に使う)。値段はストアから読む(案: 表は store/iap_bp_1201.md)
//   はじめての BP パック(bp_bp_first): 1 回だけ。ストアでは消耗型なので、買った記録があればショップに出さない(端末を替えても allPurchasedProductIdentifiers で分かる)
export const BPPACK = { bp_bp_1000: 1000, bp_bp_3300: 3300, bp_bp_7000: 7000, bp_bp_15000: 15000, bp_bp_40000: 40000 };
export const BPFIRST = { id: 'bp_bp_first', bp: 3000 };
// 12/1 11 時 持ち主「長く楽しめるようなバランスにして下さい 課金圧も良い感じであるようにして」(表は store/iap_bp_1201.md の「12/1 昼の足し」、数は site の外の docs/balance_1201.md)
//   BP 月パス: 自動更新(1 か月)・権利 bokura_bppass。入った日(更新の日も)に 1,000 BP、入っている間 毎日 アプリを開くと 300 BP(30 日で最大 10,000 BP)。
//     どちらも有償の BP(180 日で消える)。購入の記録ごとではなく「入った日の印(latestPurchaseDate)」と「日付」ごとに 1 回だけ足す(shop.js の grantBpPass)。
//     値段の案 ¥480 = 1,000 BP あたり ¥48(BP のパックで一番安い 40,000 BP は ¥122.5)= 一番お得。開かなかった日の分は足さない(パスの説明に書く)。
//   期間限定のパック: 消耗型・1 人 1 回(はじめての BP パックと同じ止め方)。その期間だけ棚に出る。中身は確定(BP + 季節の着せ替え 2 つ)。
//     値段の案 ¥980 = 6,000 BP(BP のパックの ¥980 は 7,000 BP)+ 季節のセット(単品で ¥400)。着せ替えは productsFor で開く(権利 cos_<id> にもこの商品を付ける)
// 12/1 20:05 持ち主「じゃあこれやって」: 期間限定のパックの BP を 6,000 → 7,000 に(着せ替え・値段 ¥980・期間はそのまま)。同じ ¥980 の 7,000 BP に着せ替え 2 つが付く形。
//     「いちばんお得」の札は shop.js の evpackDeal で 1 円あたりを比べて、本当にそうな時だけ(はじめての BP パック・月パスの方が安い間は「BP のパックの中で」)。
//     7,000 BP は 第7弾の BP で買える着せ替え(site の js/cosmetics.js の W7: SR 2,800・R 1,400)の SR 2 つと R 1 つにちょうど足りる数。
export const BPPASS = { id: 'bp_bppass_monthly', ent: 'bokura_bppass', start: 1000, daily: 300, days: 30 };
// 12/5 annual1205 持ち主「プレイヤー目線のリプレイも年パス課金に」「年パスは月パスの10か月分で」: BP 年パス。自動更新(1 年)・月パスと同じ権利 bokura_bppass・同じサブスクのグループ(月↔年の切り替え)。
//   特典は月パスと同じ(入った日と、その後 30 日ごとに 1,000 BP・開いた日ごとに 300 BP・対戦の目線のリプレイ)。値段はストアから読む。読めない時の表示の予備 ¥4,800(月 ¥480 の 10 か月分)
export const BPPASS_Y = { id: 'bp_bppass_yearly', ent: 'bokura_bppass', start: 1000, daily: 300, days: 30, yen: 4800 };
export const EVPACK = {
  bp_evpack_winter: { name: '冬のナイター パック', bp: 7000, items: ['gp_snow', 'frame_snow'], from: '2026-12-22T00:00', to: '2026-12-31T23:59' },
  bp_evpack_newyear: { name: 'お正月パック', bp: 7000, items: ['gp_kohaku', 'frame_newyear'], from: '2027-01-01T00:00', to: '2027-01-07T23:59' },
  bp_evpack_camp: { name: '春のキャンプ パック', bp: 7000, items: ['gp_wakaba', 'frame_camp'], from: '2027-02-01T00:00', to: '2027-02-14T23:59' },
};
export const BP_N = { ...BPPACK, [BPFIRST.id]: BPFIRST.bp, ...Object.fromEntries(Object.entries(EVPACK).map(([k, v]) => [k, v.bp])) };
export const single = (id) => 'bp_' + id;
export const ent = (id) => 'cos_' + id;
// 着せ替え 1 つを開く商品(単品・セット・まとめ・はじめてパック)
export function productsFor(id) {
  const out = [single(id)];
  for (const [p, s] of Object.entries(SETS)) if (s.items.includes(id)) out.push(p);
  if (ALL.items.includes(id)) out.push(ALL.id);
  if (STARTER.items.includes(id)) out.push(STARTER.id);
  if (FIRST.items.includes(id)) out.push(FIRST.id);
  for (const [p, s] of Object.entries(EVPACK)) if (s.items.includes(id)) out.push(p);   // 12/1 期間限定のパック
  return out;
}
export const ALL_IDS = [...SINGLE.map(single), ...Object.keys(SETS), ALL.id, STARTER.id, FIRST.id, PASS.id, ...Object.keys(TIX), GROW.boost.id, ...Object.keys(GROW.train), ...Object.keys(GROW.abup), ...Object.keys(GACHA), ...Object.keys(BP_N), BPPASS.id, BPPASS_Y.id];
