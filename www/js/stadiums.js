// 球場の一覧(ここだけで決める)。名前・屋内か・課金かは、ゲーム(main.js・ui.js)とアプリの鍵(shop\gate.js・shop.js)の両方がここを見る。
// id は URL の ?stadium= と localStorage の r4walk.sel.stadium に入る値(変えない)。name はゲームの中の名前(実在の名前は出さない)。
// paid: 課金の球場(買い切り ¥800。浜風だけ無料)。product: RevenueCat の商品 ID(docs\アプリ化の引き継ぎ.md)。サイトの版では全部遊べる。
// indoor: 屋根あり(風なし・空の代わりに屋内の照明・観客はプロ風)。roof: 開閉式。desc: 球場を選ぶ画面の 1 行の説明。絵は img/stadium_thumbs/<id>.jpg
export const STADIUMS = [
  { id: 'koshien', name: '浜風の球場', indoor: false, paid: false, product: null, desc: 'ツタの外壁と大きな屋根の、土の内野の野外の球場。浜風が吹く。' },
];
export const STADIUM_NAMES = Object.fromEntries(STADIUMS.map((s) => [s.id, s.name]));
export const stadiumInfo = (id) => STADIUMS.find((s) => s.id === id) || STADIUMS[0];
