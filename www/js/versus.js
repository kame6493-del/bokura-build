// 11/30 夜 オンライン対戦「同じ打球で対決」(持ち主「テンポよく」「だらだらするのは良くない」「実力は反映される」「あくまでもプレイヤーの実力で戦うゲーム」)。
// 2 人に同じ試合の場面が同じ順で 5 つ来る。それぞれ自分の画面で守り(12/1 夜から試合の仕組み defense.js の kind 'game'。投手が投げ、打者が打ち、走者が走る)、5 球の UZR の合計で勝ち負け。
//  - 場面と打球: 対戦の id から決めた乱数の種で、回・点差・アウト・走者・カウント・打者の左右・打球の種類・速さ・角度を決める(下の scenesOf と planScene)。
//    2 人でまったく同じ(作るのは各自の画面。通信の遅れで打球はずれない)。走者のリード・走る判断の始めも同じ種から。守っている間の乱数(野手の動きなど)は各自の物。
//  - 守る位置: 各自が希望(一・二・三・遊・左・中・右・おまかせ)を出し、対戦の id のくじでどちらかの希望。捕手・投手は無し。打球はその位置へのノック(その位置で守る機会がある物)。
//  - 公平: 能力・道具(gear.js の bonus)は効かせない。ノックは標準の野手(DIFF.std・飛び込み 1・一歩目 0・送球の補正なし)。落下点の輪・ガイドは出さない。
//  - 1 球ずつ同時に始める: 2 人とも前の球を終えたら次へ(相手が 8 秒来なければ先へ)。1 球は打ってから 12 秒で打ち切る。
//  - 勝ち負け: 1 球ごとの UZR(career.js の uzrRange・失策・併殺の式。キャリアの UZR と同じ考え)を 0.01 の単位で足す。同点は引き分け。
//    相手の UZR は、相手が送った結果(アウト・ファイン・エラー・ヒット…の記号)と、自分の画面で同じ打球から出した「普通の野手がアウトにする割合」で自分が計算し直す(数をごまかせない)。
//  - 球場: 日替わり(日本時間の日付で決める。その日は全員同じ球場・同じ昼か夜)。課金の球場も対戦では使える。決める所は vsParkOf だけ。
//  - マッチング: 待っている人がいなければ 60 秒まで探して、見つからなければ「マッチングしませんでした」で終える(ボット戦にはしない。12/7 vsmatch1216)。
//    ?novsmatchfix=1 で前の形(20 秒待ってボット(平均的な腕前)と対戦。ボット戦は BP 半分・ランキングに数えない)。
//  - BP: 勝ち 150・引き分け 100・負け 60。その日 20 戦を超えた分は半分。イベントの倍率(events.js の bpMul)を掛ける。points.js の決まり(r4walk.bp.v1)に足す。
//  - 戦績: 勝ち・負け・引き分けと勝ち越し(勝ち − 負け)。r4walk.vs.v1。戦績のリセット(画面の中で確かめる)でランキングの数も 0 から。
//  - ランキング(勝ち越し数): Realtime Database の bokura_vs/v1/r/{uid}。数えるのは 2 人の端末の結果(両者の 5 球の記号・合計)が一致した対戦と、相手が途中で抜けた対戦だけ。
// 置き場所(Realtime Database。online.js と同じ匿名ログイン。ルールの案は docs/rtdb_rules_vs_1130.json):
//   bokura_vs/v1/q/{uid}       待っている人 { t: 時刻, d: 日付, p: 希望の位置, n: 名前, j: 入った時刻, m: 組む相手との対戦の id }
//   bokura_vs/v1/m/{mid}/{uid} 対戦の自分の分 { t, n, p, i: 次に始める球, r: 結果の記号, u: 自分の UZR(×100) , z: 終わり { o, a, b, c, e } }
//   bokura_vs/v1/r/{uid}       ランキング { n, w, l, d, s: 勝ち越し, t, ep: リセットの回, lm: 最後の対戦の id, lo: 相手の uid }
// ?vsdb=http://127.0.0.1:<port> で手元の試験のサーバー(tools/vs_mock_1130.py。ログインは試験用の仮の印)。?vswait=<秒> でマッチングの待ち時間。?vspark=<id> で球場を決める(試験)。
// ?vsbot=1 ですぐボットと対戦(開発の試験だけ。ふつうの画面からは入れない)。?novs=1 で入れない。試験は window.__vs。
import { STADIUMS } from './stadiums.js';
import * as Points from './points.js?v=1130a';
import * as Ev from './events.js?v=1130a';
import * as Ugc from './ugc_report.js?v=1201rp';   // 12/1 相手の名前の「通報する」「この人を隠す」(Apple 1.2)。隠した相手は「対戦相手」と出す
import { VsProfile } from './vs_profile.js?v=1213uzr2';   // 12/5 rankpos1205 他人の守った位置。12/2 プロフィールカード・累計 UZR ランキング・位置ごとの通算・自己紹介(js/vs_profile.js)
import * as Pov from './vs_pov.js?v=1213monet';   // 12/5 monet1213(vs_mon.js と同じ ?v= にする。違うと 2 つ読まれる)
import * as Mon from './vs_mon.js?v=1213monet';   // 12/2 夜 課金の仕組み(上位の見た目・書き出し・成績表・シーズン・指名・リプレイと分析。js/vs_mon.js)   // 12/2 持ち主「マッチング後に相手の目線が見えるリプレイ」: 対戦の後、同じ打球を相手の一人称の目線で見る(js/vs_pov.js。記録は m/{mid}/{uid}/pv)

const params = new URLSearchParams(location.search);
const WEBLIM = (() => { try { const C = window.Capacitor; if ((window.IPPOME_APP && !window.IPPOME_APP.web) || (C && C.isNativePlatform && C.isNativePlatform())) return false; } catch (e) { /* */ } return !new URLSearchParams(location.search).has('webfull'); })();   // 12/4 持ち主「ブラウザ版は機能を限定」: アプリでない時はオンラインの機能を止める(?webfull=1 で試験)
const ROOT = 'bokura_vs/v1';
const LOCALDB = (() => { const d = params.get('vsdb'); return d && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(d) ? d : null; })();
const PROD_DB = 'https://oekakirace-default-rtdb.asia-southeast1.firebasedatabase.app';
export const BALLS = 5;
const LIVE_KEY = 'r4walk.vs.live';   // 11/30 夜 対戦中の印(切断を次に開いた時に負けにする)
const WAIT_MS = 8000;                                                   // 相手を待つのは 1 球 8 秒まで
// 12/7 vsmatch1216 持ち主「探す待機時間は60秒くらい」「居ない場合はマッチングしませんでした」「BOT戦は無しに」: ランダムの相手探しは 60 秒まで・ボット戦にしない。
//   待ち行列の書き込み(q の形)・組み方・VS_VER は前のまま(1.2.15・2.1.10 の人とも組める)。?novsmatchfix=1 で前の形(20 秒でボットへ)
const MFIX = !params.has('novsmatchfix');
const MATCH_WAIT_MS = Math.max(2, +(params.get('vswait') || (MFIX ? 60 : 20))) * 1000; // マッチングの待ち(60 秒。前は 20 秒でボットへ)
const PLAY_CAP = 12;                                                    // 1 球は打ってから 12 秒で打ち切る
const OLDHUD = params.has('vsoldhud');
// 12/1 持ち主「自分は今 14勝0敗1分なのに、勝ち越しランキングでは 9-0-1」: 端末の戦績は対戦が終わると必ず足すが、ランキングは 2 人の結果(z)がそろった時だけ足す。
//   前はそろうのを 4 秒しか待たず、来なければランキングに入れないままだった。待ちを 25 秒に延ばし、それでも来ない対戦は「確定待ち」(rec.pend)に残して、
//   対戦の画面を開いた時・起動した時・対戦の後に m/{mid}/{相手} を読み直してランキングに足す(ルールが 20 秒に 1 回なので 1 件ずつ)。
//   ルールはランキングに足す時に 2 人の z がサーバーに残っていることを見るので、自分の m は 60 秒で消さず 30 分残す(相手も確かめられるように)
// 12/7 持ち主「プレーを見るを押すとなんか戻されたりすることあります 戻されないようにして」(rpfix1216): ?norpfix=1 で前の形
const NORPFIX = params.has('norpfix');
// 12/8 onlinefix1217 Discord「オンラインがエラーになると、読み込みが長く、アプリを立ち上げ直さないといけない」:
//   ログイン(online.js の token)に時間の上限が無く、電波が弱い時は「相手を探しています 残り 60秒」のまま数字も動かず 60 秒以上止まっていた。もう一度押しても同じ。
//   → つなぐ所は 15 秒まで(ログイン 10 秒・1 回の読み書き 6 秒)。探している間に通信が 15 秒続けて失敗したら「通信が切れました」で止める。
//   知らせの画面には「もう一度」「ホームに戻る」(タイトルへ。アプリを立ち上げ直さなくてよい)。対戦中に自分の通信が切れた時は、待ちの札と結果の画面にそう書く。
//   打球の作り・組み方・VS_VER は変えない(勝ち負けは下の 12/8 夜の決まりだけ)。?noonlinefix=1 で前の形
const OFIX = !params.has('noonlinefix');
const CONNECT_MS = 15000, NETLOST_MS = 15000, AUTH_CAP_MS = 12000;
// 12/8 夜 持ち主「残った側を勝ちに」(AskUserQuestion): 対戦の途中で相手が抜けたら残った側は必ず勝ち(UZR は比べない)。自分の通信が切れた側は無効試合(勝ち負け・BP なし)。
//   相手が抜けた = 相手の行(m/{mid}/{相手})が 30 秒変わらず、その間こちらの通信は通っている。相手の行は 1 球ごとに書かれ、ふつうの間は長くて
//   23 秒ほど(こちらを待つ 8 秒 + 投げるまで 1.6 秒 + 1 球の打ち切り 12 秒 + 次の場面 0.3 秒)なので、遅いだけの相手を抜けたと見ないよう 30 秒にした。
//   自分の通信が切れた = 終わる時に 10 秒より長く通らない(最後は 45 秒まで戻るのを待つ)。その時は自分の z に 'q'(抜けた)を書く(通信が戻った時に rankSweep で)。
//   サーバーのルールは相手の z.o が 'l' か 'q' なら勝ちを通すので、残った側の勝ちはランキングにも入る。抜けた側はランキングに何も足さない
const NOQFIX = () => !OFIX;
const OPP_STALL_MS = 30000, NETVOID_MS = 10000, FINISH_CAP_MS = 45000, QFIX_KEEP_MS = 3 * 86400000;
const VERIFY_MS = +(params.get('vsverify') || 25) * 1000, KEEP_MS = (+(params.get('vskeep') || 30 * 60)) * 1000, RANK_GAP_MS = 21000;   // 12/1 帯の前の書き方(試験で比べる)
// 12/1 夜 持ち主「勝ち越しランキング 9勝以上してるのにそれ以上カウントされてない」(本番の行は 9-2-2。負け・分けは足されて勝ちだけ止まっていた)。勝ちが断られていた道と直し(試験 tools/vswin_1201.py):
//   1. (手元のまねのサーバーで再現)起動して最初のランキングの書き込みが断られると(例: 相手が古い版で m を 60 秒で消した勝ちの送り直し)、putExt が「uz・g の欄はまだ無い」と
//      思い込んで外して書き直し、その起動の間は uz・g を付けなくなっていた。本番の行にはもう g があるので、uz・g の無い書き込みはその後ぜんぶ断られる(r-uz-missing)。
//      負けは次に開いた時の送り直しで入るが、勝ちは相手の m が消えると二度と書けない。→ 外して書き直して通った時だけ「欄が無い」と覚える。サーバーの行に g がある時は外さない
//   2. (再現)最後の球の待ちが 8 秒で、相手の 5 球目が遅いと「N」で締めて 2 人の結果が食い違い、どちらも数えなかった。→ 15 秒まで待つ。後ろの N だけの違いは勝ち負けがそろえば同じと見る
//   3. (起こりうる)m の書き込みはルールで前の t から 0.15 秒あける決まり。最後の球の書き込み(ballDone)のすぐ後に終わり(z)を書くと断られることがあり、書き直していなかった
//      (勝ち・分けはルールが自分の z/o を見る。負けは見ない)。→ m の書き込みを 1 本の列に並べて 0.3 秒あけ、z は 5 回まで書き直す。勝ち・分けを書く前に自分の z を読み、無ければ書く(zfix)
//   4. (起こりうる)終わった直後の書き込み(finish)と確定待ちの送り直し(rankSweep)・切断の負け(penalizeDrop)が同時に動くと 20 秒に 1 回の決まりに当たる。
//      → ランキングの書き込みを 1 本の列に並べ、サーバーの行の t から 20.5 秒あける。相手の z が無い・合わない時は書かずに待つ(断られる書き込みを送らない)
const M_GAP_MS = 300, LAST_WAIT_MS = 15000;
const Q2 = ['gl', 'e', 'x', 'rm'];   // 12/2 夜 q の新しい欄(ルールの案 docs/rtdb_rules_live_after_vsmon_1202.json)
const FRESH_MS = 15000, STALE_MS = 60000, HB_MS = 4000, POLL_MS = 500, Q_POLL_MS = 1000;
export const POS7 = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const OFS = ['LF', 'CF', 'RF'];
const POS_S = { '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '左', CF: '中', RF: '右', any: 'おまかせ' };
const POS_L = { '1B': '一塁手', '2B': '二塁手', '3B': '三塁手', SS: '遊撃手', LF: '左翼手', CF: '中堅手', RF: '右翼手' };
export const BP = { w: 150, d: 100, l: 60 }, BP_SOFT = 20;
const CODE = {   // 1 球の結果の記号
  F: { t: 'ファイン', c: 'f', s: '★' }, O: { t: 'アウト', c: 'o', s: '○' }, D: { t: 'ゲッツー', c: 'o', s: '◎' },
  E: { t: 'エラー', c: 'e', s: 'E' }, H: { t: 'ヒット', c: 'h', s: 'H' }, T: { t: '味方', c: 'h', s: '-' }, N: { t: '見送り', c: 'n', s: '-' },
};
// 12/1 夜 記号はサーバーの決まり(FODEHTN)のまま。外野の D は「自分の送球で走者を刺した(補殺)」(フライを捕ってタッチアップを刺した・安打を拾って本塁で刺した)
const codeT = (c, pos, fl, sn) => (c === 'D' && OFS.includes(pos) ? '補殺' : c === 'H' && fl ? '捕れず' : c === 'N' && sn ? '捕れない打球' : (CODE[c] || CODE.N).t);   // 12/5 standin1205 sn: 人が届かないスタンドイン(記号は N のまま。UZR 0)   // 12/2 深夜 fl: ファウルのフライ(落とした時は「ヒット」でなく「捕れず」)
const ARM_OF = 0.45;   // career.js の外野の補殺(ARM)と同じ
const KEY = 'r4walk.vs.v1', GO_KEY = 'r4walk.vsGo', HOME_KEY = 'r4walk.vsHome';
const INTRO_MS = 5500, INTRO_MIN_MS = 4500, INTRO_MAX_MS = 9000, VS_LEAD_MS = 8000;   // 12/1 VS の札(前は 1.7 秒)。人との対戦は対戦の id の時刻 + 8 秒に 2 人そろって始める(出ている長さ 4.5〜9 秒・ふつう 5〜7 秒)。ボットは 5.5 秒
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
function hash32(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
export const OPP_HIDDEN = '対戦相手';   // 12/1 隠した相手の名前の代わり
const UGC_WHAT = '対戦のランキングと結果でこの人の名前を「対戦相手」と出します(球場の選手・チャットも隠します)。';
const jstDay = (t) => { const d = new Date((t || Date.now()) + 9 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };

// ------------------------------------------------------------ 今日の球場(ここだけで決める。持ち主の答えで決め方を変える時はこの関数だけ直す)
// 日本時間の日付から、全員同じ球場・同じ昼か夜。課金の球場も入る(対戦の中では持っていなくても使える)
// 12/1 夜 持ち主「オンラインだけですが 今日の球場と言った感じでリリースされている球場を別々にランダムに1日ずつ変わるような感じにしてください」:
//   出ている球場(STADIUMS のうち since が未来の物・hidden/hide の物を除く)を 1 日 1 つずつ。一回りするまで同じ球場は出さない。
//   並びは日本時間の日付の通し番号から: 一回り(球場の数の日)ごとに種 vsround:{回り}:{球場の並び} でかき混ぜる。回りの区切りで前の最後と次の最初が同じなら、次の 1 つ目と 2 つ目を入れ替える。
//   昼か夜かはその日の種から(屋内の球場も同じ決め方。札の言葉だけ「試合の照明」)。?vspark=<id>(&vstime=night)で決め打ち(試験)
const DAY_MS = 86400000;
const jstDayNo = (t) => Math.floor(((t || Date.now()) + 9 * 3600000) / DAY_MS);
export function vsPool(t) {
  const day = jstDay(t);
  return STADIUMS.filter((s) => !s.hidden && !s.hide && !(s.since && String(s.since) > day)).map((s) => s.id);
}
function vsRound(pool, c) {
  const a = pool.slice(), r = mulberry(hash32(`vsround:${c}:${pool.join(',')}`));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function vsParkOf(t) {
  const day = jstDay(t), ids = STADIUMS.map((s) => s.id);
  const fx = params.get('vspark');
  if (fx && ids.includes(fx)) return { day, id: fx, time: params.get('vstime') === 'night' ? 'night' : 'day' };
  const pool = vsPool(t), N = pool.length || 1, D = jstDayNo(t), c = Math.floor(D / N), k = D - c * N;
  const cur = vsRound(pool, c);
  if (N >= 2) { const prev = vsRound(pool, c - 1); if (cur[0] === prev[N - 1]) [cur[0], cur[1]] = [cur[1], cur[0]]; }
  const h = hash32('bokura_vs:' + day);
  return { day, id: cur[k] || ids[0], time: (h >>> 9) & 1 ? 'night' : 'day' };
}
// 12/1 持ち主: iOS アプリの中だけ「テスト版」を「NEW」にする(App Store 2.2 への用心)。ブラウザ版・Android は「テスト版」のまま
const IS_IOS_APP = (() => { try { const C = window.Capacitor; return !!(C && C.getPlatform && C.getPlatform() === 'ios'); } catch (e) { return false; } })();
const BETA_TAG = '';   // 12/4 持ち主「テスト版外していいよオンライン対戦」: 札を外す(iOS の NEW も)
const BETA_ROW = '';   // 12/4 持ち主: 「テスト版」の行を外す
// 対戦の id から守る位置(A = uid の小さい方の希望、B = 大きい方の希望)
export function pickPos(mid, wa, wb) {
  const h = hash32('pos:' + mid), first = h & 1;
  let w = first ? wa : wb;
  if (!POS7.includes(w)) w = first ? wb : wa;
  if (!POS7.includes(w)) w = POS7[(h >>> 4) % POS7.length];
  return w;
}
export const ballSeed = (mid, i) => hash32(`ball:${mid}:${i}`);
// 12/1 夜 持ち主「オンライン対戦だけど ノックじゃなくてランナーが普通の試合状況みたいになるようにしてよ 飛んでくるボールとかは状況は与えられたやつと同じになるように」「普通の試合です」:
//   守備は試合のモード(defense.js の kind 'game')で、投手が投げて打者が打ち、走者は本物の試合の決まり(brain.js)で走る。5 つの場面は対戦の id と守る位置から始めに決める
//   (回・点差・アウト・走者・ボールとストライク・打者の左右・どんな場面か)。前の球の結果では次の場面を変えない。2 人とも同じ場面・同じ打球・同じ走者の初めの動き。
//  - 場面の型(内野): 併殺(一塁に走者のゴロ)・本塁(三塁に走者のゴロ。終盤の接戦は前進守備)・進塁(二塁に走者のゴロ)・帰塁(走者のいるライナー)・2 死(走者は打った瞬間に走る)・走者なし
//    (外野): タッチアップ(三塁に走者のフライ)・本塁へ(二塁に走者の前に落ちそうな当たり)・三塁へ(一塁に走者の前に落ちそうな当たり)・2 死・走者なし
//    5 つのうち走者のいる場面は 4 つ以上。
//  - 打球: 場面ごとに型(ゴロ・ライナー・フライ)と難しさの帯(易しい E・ギリギリ M・難しい H・前に落ちそうな C)を決め、その帯の種類(defense.js の varietyBall の want)で
//    候補の種(j = 0 は ball:{mid}:{i}、ほかは ball:{mid}:{i}:{j})を j の順に作って確かめ、普通の野手がアウトにする割合 p が帯に入る最初の物を使う。候補は 1 場面 4 まで。
//    確かめるのはその場面の始め(走者を置いて場面の札を出す前)で、1 こまに 14 ms まで(画面を止めない)。対戦の始めにまとめて計算しないので、始めの待ちは無い。
export const BANDS = { E: [0.82, 0.98], M: [0.4, 0.8], H: [0.3, 0.4], C: [0.3, 0.8], A: [0.3, 0.99], G: [0.3, 0.65], N: [0.66, 0.94], EZ: [0.95, 0.99] };   // 12/2 深夜 枠の帯: 難しい G・ふつう N・易しい EZ(見積もり p は 0.98 付近と 0.4 以下に分かれやすいので、その区切りに合わせた)   // 12/2 深夜 G: 際どい(捕れるかぎりぎり)。新しい種類はこの帯に入った物だけ使う   // 飛び込む・跳ぶ打球は outProb の作りで 0.35・0.4 が上限なので、難しい H はその辺り。A(12/2): 種類で難しさが決まる物(守れる物なら何でも)
export const candSeed = (mid, i, j) => (j === 0 ? ballSeed(mid, i) : hash32(`ball:${mid}:${i}:${j}`));
const CAND_MAX = 4, PLAN_MS = 14, SIT_T = 0.55;
// 12/5 mikata1205 場面 i で狙う難しさ(G ギリギリ・N ふつう・E 楽)。種(mid)から決めるので 2 人で同じ
const DC_W = [['G', 50], ['T', 17], ['N', 25], ['E', 8]];   // 測った結果に合わせた(狙いが外れた時はギリギリ・楽へ寄るので、狙いの割合は目標より少しずらす)
function wantClass(mid, i) { let r = hash32(`dc:${mid}:${i}`) % 100; for (const [k, w] of DC_W) { if (r < w) return k; r -= w; } return 'G'; }   // 候補は 1 場面 4 まで・1 こま 14 ms まで。投げ始めまでの間 0.55 秒(投球の動き 1.05 秒と合わせて打つまで 1.6 秒)
// 帯ごとに作る打球の種類(varietyBall の want。回っていく順に試す)
const WANTS = {
  ground: { E: ['easy', 'step'], M: ['run', 'dive', 'charge', 'run'], H: ['dive', 'run', 'hop'] },
  liner: { E: ['easy', 'hard'], M: ['jump', 'hard', 'dive'], H: ['jump', 'dive'] },
  // 外野は outProb の作り(8 m/s で追う)で、走れば届くフライ・前へのポテンはほぼ 0.98。ギリギリ・難しい・前に落ちそうな当たりは 背走・飛び込む・跳ぶ から
  //   前に落ちる打球(飛び込む dive)は outProb では 0.02〜0.05(普通の野手は捕れない = 捕れば大きくプラス・捕れなくても 0)。届くのは varietyBall の reachClass で確かめてある。
  //   帯 C(前に落ちそうな当たり)だけはこれを帯の中と見る(飛び込むか、ワンバウンドで止めて本塁・三塁で刺すかの判断)
  fly: { E: ['easy', 'step', 'charge'], M: ['jump', 'back', 'back'], H: ['jump', 'back', 'jump'], C: ['dive', 'jump', 'dive', 'back'] },
};
// 場面の型。b: 走者(一・二・三塁)の候補、o: アウトの候補、cat: 打球の型、band: 帯の候補
const SC_IF = {
  dp: { t: '併殺', b: ['100', '110', '101'], o: [0, 1], cat: 'grounder', band: 'EM' },
  tp: { t: '三重殺', b: ['110', '111'], o: [0], cat: 'grounder', band: 'EM' },   // 12/1 トリプルプレーの起きうる場面(0 アウト一・二塁・満塁)。まれに(scenesOf)
  home: { t: '本塁', b: ['001', '011', '111', '101'], o: [0, 1], cat: 'grounder', band: 'EM' },
  adv: { t: '進塁', b: ['010', '110'], o: [0, 1], cat: 'grounder', band: 'MH' },
  liner: { t: '帰塁', b: ['100', '110', '010'], o: [0, 1], cat: 'liner', band: 'MH' },
  two: { t: '2死', b: ['010', '110', '111', '011'], o: [2], cat: 'grounder', band: 'MH' },
  none: { t: '走者なし', b: ['000'], o: [0, 1, 2], cat: 'grounder', band: 'MH' },
};
const SC_OF = {
  tagup: { t: 'タッチアップ', b: ['001', '011', '101', '111'], o: [0, 1], cat: 'fly', band: 'EM' },
  hit: { t: '本塁へ', b: ['010', '110', '011'], o: [0, 1, 2], cat: 'fly', band: 'C' },
  first3: { t: '三塁へ', b: ['100', '101'], o: [0, 1], cat: 'fly', band: 'CM' },
  two: { t: '2死', b: ['010', '110', '111'], o: [2], cat: 'fly', band: 'MH' },
  none: { t: '走者なし', b: ['000'], o: [0, 1, 2], cat: 'fly', band: 'MH' },
};
// 12/2 持ち主「オンラインの打球ですが、もっと全ポジション多く種類を出してください ファーストサードの守備の時ゴロのファールボールの打球は要らないのでなくしてください」:
//   位置ごとの打球の献立(MENU)から、5 球にちがう種類を 1 つずつ割り当てる(対戦の id と位置から決める。2 人で同じ)。前は場面の型と帯だけで決めていて、
//   一塁は「深い所のゴロ・逆シングル・頭の上のライナー」ばかり、外野は「跳ぶ・飛び込む・背走」ばかりになっていた(tools/vs_vball_1202.py の表)。
//   id: 種類(5 球の中で 1 回だけ)、h: 難しい種類(2 倍出やすい)、dv: 内野の飛び込む種類(5 球に 1 つまで。飛び込めば届くと道筋で確かめた物は p によらず使う)、g: 見た目の型(5 球の中で 3 回まで)、want・cat・lab: varietyBall の種類・ゴロか宙か・打ち方の名前(正規表現)、band: 帯、
//   sc: 合う場面(内野 G = ゴロの場面 併殺・本塁・進塁・三重殺、A = 帰塁(ライナー)、外野 T = タッチアップ、C = 前に落ちそうな当たり(本塁へ・三塁へ)、F = 2 死・走者なし(何でも))、
//   only: その位置だけ。ファウルのゴロ(線の外へ転がるゴロ)は probe で道筋から見て使わない(一塁・三塁の「深い所のゴロ」の半分ほどが線の外へ切れていた)。
//   打球の作り方が変わったので、前の版と組まないように版の印(VS_VER)を待ち行列の j と対戦の id に入れる(下の qTag・midVer)
// 12/5 7: 人が届かないスタンドイン(壁の向こう・席に落ちるファウル・本塁打)を選ばない・UZR に数えない(standin1205。届くかの見立てが変わり打球の選び方が変わるので 6 の版とは組まない)
// 12/5 6: 味方(CPU)が先に・同じころに届く打球を外し、難しさの配分をギリギリ寄りに(mikata1205。打球の選び方が変わるので 5 の版とは組まない)
// 12/5 5: 人が届かない打球を外した(human1205。打球の作り方が変わるので 4 の版とは組まない)
export const VS_VER = 8;   // 12/5 8: UZR を現実の作り(uzrreal1213。区域 × 種類 × 速さの箱・成分ごと)に。点の数え方が違うので 7 の版とは組まない
// (前の 7)   // 12/2 深夜 4: 献立に新しい種類(foul1202 の打球)を足した(打球が変わるので前の版と組まない)。3: UZR の数え方を career.js の新しい式に   // 12/2 夜 3: UZR の数え方を career.js の新しい式(箱の基準 p・uzrRange3・EAVG3)にそろえた。点の数え方が違う版とは組まない
const MENU_IF = [
  { id: 'shomen', g: 'ゴロ', cat: 'grounder', want: 'easy', band: 'A', sc: 'GF' },   // 正面のゴロ・ゆるいゴロ・正面の高く跳ねるゴロ
  { id: 'yoko', g: 'ゴロ', cat: 'grounder', want: 'step', band: 'M', sc: 'GF' },   // 横・引っぱった・流し打ち・ベース寄り
  { id: 'deep', h: 1, g: 'ゴロ', cat: 'grounder', want: 'run', lab: /深い所のゴロ$|逆シングル|間のゴロ$/, band: 'M', sc: 'GF' },   // 深い所・逆シングル・三遊間・一二塁間
  { id: 'diveG', dv: 1, g: 'ゴロ', cat: 'grounder', want: 'dive', band: 'H', sc: 'GF', only: ['2B', 'SS'] },   // 横っ飛び
  { id: 'diveGc', dv: 1, g: 'ゴロ', cat: 'grounder', want: 'dive', lab: /間のゴロ\(飛び込む/, band: 'H', sc: 'GF', only: ['1B', '3B'] },   // 一二塁間・三遊間の横っ飛び(「深い所のゴロ(飛び込む)」は線の外へ切れるので。defense.js の対戦だけの種類)
  { id: 'hop', g: 'ゴロ', cat: 'grounder', want: 'hop', band: 'M', sc: 'GF' },   // ハーフバウンド・大きく跳ねる
  { id: 'hardG', g: 'ゴロ', cat: 'grounder', want: 'hard', lab: /^強いゴロ|足もと/, band: 'M', sc: 'GF' },
  { id: 'bote', g: '前', cat: 'grounder', want: 'charge', lab: /ボテボテ|チョッパー|詰まった/, band: 'M', sc: 'GF' },   // 前に出て捕る
  { id: 'bunt', g: '前', cat: 'grounder', want: 'charge', lab: /バント/, band: 'M', sc: 'GF', only: ['1B', '3B'] },   // バント処理
  { id: 'lineG', g: 'ゴロ', cat: 'grounder', want: 'hard', lab: /線際の強いゴロ/, band: 'M', sc: 'GF', only: ['1B', '3B'] },   // 線際のフェアのゴロ(defense.js の対戦だけの種類)
  { id: 'liner', g: 'ライナー', cat: 'liner', want: 'hard', lab: /ライナー/, band: 'M', sc: 'AF' },   // 強いライナー・沈むライナー
  { id: 'diveL', dv: 1, g: 'ライナー', cat: 'liner', want: 'dive', band: 'H', sc: 'AF' },   // 横のライナー(飛び込む)
  { id: 'jump', h: 1, g: 'ライナー', cat: 'liner', want: 'jump', band: 'H', sc: 'AF' },   // 頭の上のライナー(跳ぶ)
  { id: 'pop', g: 'フライ', cat: 'fly', want: 'step', lab: /フライ|飛球/, band: 'A', sc: 'AF' },   // 内野フライ・天ぷら・風に流される
  { id: 'backF', h: 1, g: 'フライ', cat: 'fly', want: 'back', band: 'M', sc: 'AF' },   // 後ろへの飛球(背走)
  { id: 'frontF', g: '前', cat: 'fly', want: 'charge', lab: /ポテン|小フライ/, band: 'M', sc: 'AF' },   // 前に落ちそうな小フライ
  // 12/2 深夜 持ち主「打球の種類増やして」「ギリギリの難易度の高い打球が多めなのは変わらずに」: foul1202 の新しい種類(nb)。帯 G(p 0.3〜0.65)に入った物だけ使い、5 球に NB_MAX まで
  { id: 'nbHopL', nb: 1, g: 'ライナー', cat: 'grounder', want: 'hop', lab: /ワンバウンドの強いライナー/, band: 'G', sc: 'GF' },   // ワンバウンドの強いライナー
  { id: 'nbLineG', nb: 1, h: 1, g: 'ゴロ', cat: 'grounder', want: 'hard', lab: /線を破る強いゴロ/, band: 'G', sc: 'GF', only: ['1B', '3B'] },   // 一塁線・三塁線を破る強いゴロ
  { id: 'nbBote', nb: 1, g: '前', cat: 'grounder', want: 'charge', lab: /ボテボテ\(素手/, band: 'G', sc: 'GF', only: ['1B', '3B'] },   // 一塁前・三塁前のボテボテ(素手で)
  { id: 'nbFoulF', nb: 1, h: 1, foulOk: 1, g: 'フライ', cat: 'fly', want: 'foul', lab: /壁際のフライ/, band: 'G', sc: 'AF', only: ['1B', '3B'] },   // ファウルゾーンの壁際のフライ(落とすと「捕れず」= 範囲のマイナス)
];
const MENU_OF = [
  { id: 'easy', g: 'フライ', cat: 'fly', want: 'easy', band: 'A', sc: 'TF' },   // 正面のフライ・ライナー
  { id: 'step', g: 'フライ', cat: 'fly', want: 'step', band: 'M', sc: 'TF' },   // 横へのフライ・切れていく・風で流れる
  { id: 'gap', h: 1, g: '横', cat: 'fly', want: 'run', lab: /間/, band: 'M', sc: 'TF' },   // 左中間・右中間
  { id: 'lineF', g: '横', cat: 'fly', want: 'run', lab: /線へ切れて|逃げていく/, band: 'M', sc: 'TF' },   // 線の方へ切れていく
  { id: 'runF', h: 1, g: '横', cat: 'fly', want: 'run', lab: /全力|伸びるライナー/, band: 'M', sc: 'TF' },   // 全力で追う
  { id: 'back', h: 1, g: '後ろ', cat: 'fly', want: 'back', band: 'M', sc: 'TF' },   // 頭を越える(背走)
  { id: 'fence', h: 1, g: '後ろ', cat: 'fly', want: 'jump', band: 'H', sc: 'TF' },   // フェンス際(跳ぶ)
  { id: 'hardL', g: 'ライナー', cat: 'liner', want: 'hard', lab: /強い/, band: 'M', sc: 'TF' },   // 強いライナー
  { id: 'lineL', g: 'ライナー', cat: 'liner', want: 'hard', lab: /線際のライナー/, band: 'M', sc: 'TF', only: ['LF', 'RF'] },   // 線際のフェアのライナー(defense.js の対戦だけの種類)
  { id: 'front', g: '前', cat: 'fly', want: 'charge', band: 'C', sc: 'CF' },   // 前に落ちそうな当たり(ワンバウンドで止めて刺すか、突っ込むか)
  { id: 'diveF', h: 1, g: '前', cat: 'fly', want: 'dive', band: 'C', sc: 'CF' },   // 前に落ちる(飛び込む)
  { id: 'ofG', g: 'ゴロ', cat: 'grounder', want: 'charge', band: 'C', sc: 'CF' },   // 外野の前のゴロ(前へ出て本塁・三塁へ)
  { id: 'nbFence', nb: 1, anyP: 1, g: '後ろ', cat: 'fly', want: 'back', lab: /フェンス直撃/, band: 'G', sc: 'C' },   // 12/2 深夜 フェンス直撃(捕れない。跳ね返りを拾って本塁・三塁へ。走者のいる場面だけ。p は問わない)
];
export const NB_MAX = 2;   // 新しい種類は 5 球のうち 2 つまで
const NB_OFF = params.get('vsnb') === '0';   // 試験: 新しい種類を出さない(前の献立と同じ)
const HUMAN_OFF = params.get('oldhuman') === '1';
const MIKATA_OFF = params.get('oldmikata') === '1';   // 12/5 mikata1205 試験: 味方が絡むかで選ばない前の形(defense.js の ?oldmikata=1 と一緒に)   // 12/5 試験: 人が届くかで選ばない前の形(defense.js の ?oldhuman=1 と一緒に)
const scKey = (sc, of) => (of ? (sc.k === 'tagup' ? 'T' : sc.k === 'hit' || sc.k === 'first3' ? 'C' : 'F') : (sc.k === 'liner' ? 'A' : sc.k === 'two' || sc.k === 'none' ? 'F' : 'G'));
// 5 球の献立(2 人で同じ。乱数は menu:{mid}:{pos} の種から)。決まりの強い場面(G・A・T・C)から先に決め、2 死・走者なしは残りから
// 12/2 深夜 持ち主「良い感じのバランス」「オンライン対戦は難易度高めの打球が比較的出るように」: 5 球を先に 易しい 1・ふつう 1〜2・難しい 2〜3 の枠に分け(種 tier:{mid}:{pos})、
//   枠に合う種類を選ぶ。難しい = 際どい(帯 G: p 0.3〜0.65)か飛び込み・跳べば届く物。ふつう = 帯 N(0.55〜0.9)。易しい = 帯 E(0.82〜0.98)。同じ見た目の型は 5 球に 2 つまで
const TIER_HARD = (x) => !x.nb && (x.h || x.dv || x.want === 'dive' || x.want === 'jump' || x.want === 'back');
const TIER_EASY = (x) => !x.h && !x.dv && (x.want === 'easy' || x.want === 'step' || x.want === 'charge' || (x.nb && !x.anyP));
const TIER_NORM = (x) => !TIER_HARD(x) || x.want === 'back';
export function tiersOf(mid, pos) {
  if (NB_OFF) return null;   // 試験: 前の献立
  const r = mulberry(hash32(`tier:${mid}:${pos}`)), nH = r() < 0.5 ? 2 : 3, T = ['E', ...Array(nH).fill('H'), ...Array(4 - nH).fill('N')];
  for (let k = T.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [T[k], T[j]] = [T[j], T[k]]; }
  return T;
}
export function menuOf(mid, pos, scenes) {
  const of = OFS.includes(pos), L = (of ? MENU_OF : MENU_IF).filter((x) => (!x.only || x.only.includes(pos)) && !(x.nb && NB_OFF));
  const TI = tiersOf(mid, pos), GMAX = TI ? 2 : 3;
  const r = mulberry(hash32(`menu:${mid}:${pos}`)), used = new Set(), gN = {}, out = [];
  const ord = scenes.map((sc, i) => i).sort((a, b) => (scKey(scenes[a], of) === 'F') - (scKey(scenes[b], of) === 'F') || a - b);
  for (const i of ord) {
    const s = scKey(scenes[i], of), t = TI ? TI[i] : null, tOk = (x) => !t || (t === 'H' ? TIER_HARD(x) : t === 'E' ? TIER_EASY(x) : TIER_NORM(x));
    const fit0 = L.filter((x) => x.sc.includes(s)), fitT = fit0.filter(tOk), nbOk = (x) => !x.nb || (gN.nb || 0) < NB_MAX;
    const free = (x) => !used.has(x.id) && (gN[x.g] || 0) < GMAX && !(x.dv && used.has('dv')) && nbOk(x);
    let fit = fitT.some(free) || !fit0.some(free) ? (fitT.length ? fitT : fit0) : fit0;   // 同じ型は 2 つまでを枠より先に守る(枠に合う物が型でふさがっていれば、場面の物から)
    let C = fit.filter(free);
    if (!C.length) C = fit.filter((x) => !used.has(x.id) && !(x.dv && used.has('dv')) && nbOk(x));
    if (!C.length) C = fit.filter((x) => !used.has(x.id) && nbOk(x));
    if (!C.length) C = fit.length ? fit : L;
    const wt = (x) => (TI ? 1 : x.h ? 2 : 1), tw = C.reduce((a, x) => a + wt(x), 0);   // 難しい種類(h: 深い・飛び込む・跳ぶ・背走・間)は 2 倍出やすく(やさしい球ばかりの試合にしない)
    let v = r() * tw, it = C[C.length - 1]; for (const x of C) { if ((v -= wt(x)) <= 0) { it = x; break; } }
    used.add(it.id); if (it.dv) used.add('dv'); gN[it.g] = (gN[it.g] || 0) + 1; if (it.nb) gN.nb = (gN.nb || 0) + 1;
    out[i] = t ? { ...it, tier: t, band: t === 'H' ? (it.band === 'C' ? 'C' : 'G') : t === 'E' ? 'EZ' : 'N' } : it;   // 枠の帯(前に落ちる当たりの C は C のまま)
  }
  return out;
}
// 打球の道筋から、フェアかファウルか(defense.js の judgeFair と同じ見方: 初めに地面に着いた所が一・三塁より先ならそこで、手前なら転がって一・三塁の横を過ぎた所で)
const isFairXZ = (x, z) => z <= 0.02 && Math.abs(x) <= -z + 0.04;
function fairOf(path, type) {
  if (!path || !path.events) return { foul: false, ground: false };
  const ev = path.events.find((e) => e.type === 'bounce' || e.type === 'roll' || e.type === 'wall' || e.type === 'stop');
  if (!ev || !ev.p) return { foul: false, ground: false };
  const ep = ev.p, r = Math.hypot(ep.x, ep.z), ground = type === 'grounder' || type === 'bunt' || (ev.t < 1.0 && r < 40);   // ゴロ・バントと、1 秒より前に 40 m より手前で地面に着く当たり(叩きつけた当たり)
  if (ep.z > 0.3) return { foul: true, ground };
  if (r > 27) return { foul: !isFairXZ(ep.x, ep.z), ground };
  const P = path.pts; let x = ep.x, z = ep.z;
  for (let i = Math.max(0, Math.floor(ev.t / path.dt)); i < path.n; i++) { x = P[i * 4]; z = P[i * 4 + 2]; if (z > 0.3) return { foul: true, ground }; if (Math.hypot(x, z) > 27) break; }
  return { foul: !isFairXZ(x, z), ground };
}
// 版の印(12/2): 待ち行列の行の j(数)の下 5 桁を VS_J_TAG にする(ルールは「数で今より前」だけなので欄を足さずに入る)。対戦の id の 3 つ目に「v2」を付ける
const VS_J_MOD = 100000, VS_J_TAG = 20200 + VS_VER;
const qTag = (now) => Math.floor((now - 60000 - VS_J_TAG) / VS_J_MOD) * VS_J_MOD + VS_J_TAG;   // サーバーの時刻より 1〜2.7 分前(ルールの j <= now に余裕をもって入る)
const qVerOk = (e) => !!e && typeof e.j === 'number' && e.j % VS_J_MOD === VS_J_TAG;
export const midVer = (mid) => { const s = String(mid || '').split('_')[2] || ''; const m = /v(\d)$/.exec(s); return m && s.length > 6 ? +m[1] : 1; };
const midSec = (mid) => { let s = String(mid || '').split('_')[2] || ''; if (midVer(mid) >= 2) s = s.slice(0, -2); return parseInt(s, 36); };
const COUNTS = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [3, 2], [0, 2], [2, 0]];
// 5 つの場面(2 人で同じ。前の球の結果では変えない)。pos は守る位置(内野と外野で型が違う)
export function scenesOf(mid, pos = 'SS') {
  const r = mulberry(hash32('scene:' + mid)), of = OFS.includes(pos), T = of ? SC_OF : SC_IF, pick = (a) => a[Math.floor(r() * a.length)];
  const kinds = of ? ['tagup', 'hit', 'first3', 'two', pick(['tagup', 'hit', 'none'])] : ['dp', 'home', pick(['adv', 'liner']), 'two', pick(['liner', 'adv', 'none', 'dp'])];
  if (!of && hash32('tp:' + mid) % 10 === 0) kinds[0] = 'tp';   // 12/1 内野の 1 割の試合で、併殺の場面 1 つをトリプルプレーの場面に(r() を使わないので 2 人の場面の並びは変わらない)
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  if (kinds[0] === 'none') [kinds[0], kinds[1]] = [kinds[1], kinds[0]];   // 1 つ目は走者のいる場面から
  let inn = 5 + Math.floor(r() * 3), us = Math.floor(r() * 5), them = Math.max(0, us + Math.floor(r() * 5) - 2);
  const L = [];
  for (let i = 0; i < BALLS; i++) {
    const k = kinds[i], S = T[k], bs = pick(S.b), [b, s] = pick(COUNTS);
    let cat = S.cat; if (k === 'two' && !of && r() < 0.35) cat = 'liner';
    L.push({ i, k, t: S.t, inn, us, them, outs: pick(S.o), bases: [...bs].map((x) => x === '1'), b, s, hand: r() < 0.3 ? 'L' : 'R', cat, band: pick([...S.band]), pa: 2 + Math.floor(r() * 30) });
    if (r() < 0.55 && inn < 9) inn++; if (r() < 0.3) them++;
  }
  return L;
}
const BASE_S = (bs) => { const n = ['一', '二', '三'].filter((x, k) => bs[k]); return !n.length ? '走者なし' : n.length === 3 ? '満塁' : n.join('・') + '塁'; };
export const sceneText = (sc) => `${sc.inn}回表 ${sc.them}-${sc.us} ${sc.outs}死 ${BASE_S(sc.bases)} ${sc.b}-${sc.s} ${sc.hand === 'L' ? '左' : '右'}打者`;
// 12/1 持ち主「対戦相手のリプレイとかは最後に見れるように 相手がどんな感じで処理したか分かるような感じ」:
//   1 球ごとに自分の位置(1 秒に 10 点・小数 1 桁)・捕った時刻・投げた時刻と先を短い文字にして m/{mid}/{uid}/v で送る(5 球を / でつなぐ。6000 字まで)。
//   1 球: 「x,z;x,z;…~捕った秒~投げた秒,先の x,先の z」。打球の道筋は 2 人で同じなので送らない(自分の画面の物を使う)。結果の画面で上から見た図で再生する
const BASE_XZ = { 0: [0, 0], 1: [19.4, -19.4], 2: [0, -38.8], 3: [-19.4, -19.4] };
const f1 = (n) => Math.round((+n || 0) * 10) / 10;
export function rpEnc(v) {
  if (!v || !v.tr) return '';
  let tr = v.tr; while (tr.length > 100) tr = tr.filter((_, k) => k % 2 === 0);
  return `${tr.map((p) => `${f1(p[0])},${f1(p[1])}`).join(';')}~${v.ct != null ? f1(v.ct) : ''}~${v.th ? v.th.map(f1).join(',') : ''}`;
}
export function rpDec(str) {
  if (typeof str !== 'string' || !str) return null;
  const [a, c, t] = str.split('~');
  const tr = (a || '').split(';').map((x) => x.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
  const th = t ? t.split(',').map(Number) : null;
  return tr.length ? { tr, ct: c !== '' && c != null && Number.isFinite(+c) ? +c : null, th: th && th.length === 3 && th.every(Number.isFinite) ? th : null } : null;
}
const NO_CHANCE = /ファウル|ぎりぎり|カメラ|線のゴロ|フェアかファウル/;
// 着せ替え(cosmetics.js。見た目だけ。能力・勝ち負けには効かない)
const Cos = () => window.__bpCos || null;
const COS_RE = { f: /^frame_[a-z0-9]{1,20}$/, c: /^uni_[a-z0-9]{1,20}$/, h: /^title_[a-z0-9]{1,20}$/, gl: /^gc_[a-z0-9]{1,20}$/, e: /^entr_[a-z0-9]{1,20}$/ };   // 12/2 夜 gl: グラブの色・e: 登場(q と m の cs だけ。r には送らない)
function cosOk(k, id) { const C = Cos(); return typeof id === 'string' && COS_RE[k].test(id) && !!(C && C.get && C.get(id)); }
// 自分の今の着せ替え(持っている物だけ。無料の標準の枠・称号なしは送らない)
function myCos(all) {   // all: グラブの色・登場も(待ち行列の q と m の cs だけ。r・s は f・c・h だけ)
  const C = Cos(), o = {}; if (!C) return o;
  try {
    const e = C.eq() || {};
    if (cosOk('f', e.frame) && e.frame !== 'frame_basic' && C.owned(e.frame)) o.f = e.frame;
    if (cosOk('c', e.uni) && e.uni !== 'uni_home' && C.owned(e.uni)) o.c = e.uni;
    if (cosOk('h', e.title) && e.title !== 'title_none' && C.owned(e.title)) o.h = e.title;
    if (all && cosOk('gl', e.gcolor) && e.gcolor !== 'gc_brown' && C.owned(e.gcolor)) o.gl = e.gcolor;
    if (all && cosOk('e', e.entr) && e.entr !== 'entr_basic' && C.owned(e.entr)) o.e = e.entr;
  } catch (e) { /* */ }
  return o;
}
// 行(q・r)から読んだ相手の着せ替え。知らない id は捨てる
function cosOf(j) { const o = {}; if (j && typeof j === 'object') for (const k of ['f', 'c', 'h', 'gl', 'e']) if (cosOk(k, j[k])) o[k] = j[k]; return o; }
// 着せ替えの札(VS の札・ランキングの名前)の class と、ユニフォームの色・称号
function cosLook(o) {
  const C = Cos(); o = o || {};
  const it = o.f && C ? C.get(o.f) : null;
  const paid = !!(it && !it.free);
  const cls = o.f ? `bpFr bpFr-${o.f.replace(/^frame_/, '')}${paid ? ' vsPaid' : ''}` : '';
  let uni = ''; try { const u = o.c && C && C.uniOf(o.c); if (u) uni = '#' + (u.jersey >>> 0).toString(16).padStart(6, '0') + (u.stripe != null ? ',#' + (u.stripe >>> 0).toString(16).padStart(6, '0') : ''); } catch (e) { /* */ }
  let ttl = '', tc = ''; try { ttl = o.h && C ? C.titleText(o.h) : ''; tc = o.h && C && C.titleCls ? C.titleCls(o.h) : ''; } catch (e) { /* */ }   // 12/1 夜 tc: 光る称号(第7弾の SSR「満天の守護神」)
  const crown = o.f === 'frame_vsr1' || /^title_s\d{6}r1$/.test(o.h || '');   // 12/2 夜 1 位の王冠の印(名前の横)
  return { cls, uni, ttl, paid, tc, crown };
}
const CROWN = '<i class="vsmCrown" aria-label="1位"></i>';
const uzTxt = (n) => (n >= 0 ? '+' : '−') + (Math.abs(n) / 100).toFixed(2);

// ------------------------------------------------------------ 1 球の UZR(career.js の afterPlay の 11/28 の形に合わせる。対戦では内野のライナー・小飛球も数える)
//  b: その球の「普通の野手がアウトにする割合」p と併殺の見込み(自分の画面で出した物)、code: 結果の記号
//  12/1 夜 走者のいる場面: 外野の D は補殺(範囲はアウト + ARM 0.45)。外野へのゴロは範囲に入れない(career.js と同じ。本物の UZR は外野のゴロを数えない)
export function ballUZR(K, pos, b, code) {
  if (!K || !b || !code || code === 'N') return 0;
  if (b.v4) return ballParts4(K, pos, b, code).sum;   // 12/5 uzrreal1213 現実の UZR(js/uzr_real.js)
  if (b.v3) return ballUZR3(K, pos, b, code);
  const of = OFS.includes(pos), RV = of ? 0.83 : 0.75, EAVG = of ? K.EAVG_OF : K.EAVG_IF;
  const noRng = of && (b.type === 'grounder' || b.type === 'bunt');
  if (code === 'E') return (noRng ? 0 : K.uzrRange(pos, b.p, 'err')) - (1 - EAVG) * RV;
  let u = (noRng ? 0 : K.uzrRange(pos, b.p, code === 'H' ? 'miss' : code === 'T' ? 'other' : 'out')) + EAVG * RV;
  if (of && code === 'D') u += ARM_OF;
  else if (b.dpR != null && b.r1 && b.outs < 2 && (code === 'O' || code === 'F' || code === 'D')) u += (code === 'D' ? 1 - b.dpR : -b.dpR) * K.DP_RV[b.outs];
  return u;
}
// 12/5 uzrreal1213 持ち主「UZRの計算方法ですが現実世界の計算方法と完全に合わせるような形で」: 現実の UZR(FanGraphs・DELTA)の作り。式は js/uzr_real.js の ballParts。
//   b.z: 打球の箱の基準(uzr_real.js の baseFor。守備位置から見た区域(届く余り・時間・向き・送球・ほかの野手)で、平均の野手が各位置でアウトにした割合・得点価値・併殺の割合)。
//   記号 → O・F・D(内野)= アウト、D(外野)= アウト + 補殺(肩 ARM_OF)、H = 安打(−p自分 × 価値)、T = ほかの野手がアウト(0)、E = 失策、N = 0。
//   併殺の機会(一塁に走者・2 アウト未満のゴロを自分がアウトにした)は D なら併殺、O・F なら併殺にできなかった。乱数を使わないので 2 人で同じ数
export function ballParts4(K, pos, b, code) {
  const z = { rng: 0, err: 0, dpr: 0, arm: 0, xo: 0, sum: 0 }, U = K && K.UR;
  if (!U || !b || !b.z || !code || code === 'N') return z;
  const of = OFS.includes(pos), how = code === 'E' ? 'err' : code === 'H' ? 'miss' : code === 'T' ? 'other' : 'out';
  const dp = !of && how === 'out' && b.r1 && b.outs < 2 && b.z.ty === 'G' ? (code === 'D' ? 'dp' : 'no') : null;
  const r = U.ballParts(pos, b.z, how, dp, true);
  if (of && code === 'D') r.arm += ARM_OF;
  r.sum = U.sumParts(r);
  return r;
}
// 12/2 夜 持ち主「全部のポジションで実際の基準どおりに」: career.js の新しい UZR(uzr1202)と同じ式。
//   p は箱の基準(K.uzrP: 位置 × 型 × 難しさの箱で、ふつうの自動の選手が実際にアウトにした割合)。範囲は K.uzrRange3(アウト +(1−p)×差・できない −p×差・ほかの野手 0)。
//   差は 内野 0.75・外野 0.83 点、ファウルのフライは K.FOUL_RV(0.25)。失策の基準は K.EAVG3_IF/OF。外野のゴロは範囲に入れない(前と同じ)。併殺・外野の補殺は前と同じ。
//   2 人とも同じ打球(同じ箱)から自分の画面で数えるので、版(VS_VER 3)がそろっていれば点も同じになる
function ballUZR3(K, pos, b, code) {
  const of = OFS.includes(pos), rv = b.foul ? (K.FOUL_RV || 0.25) : (of ? 0.83 : 0.75), EAVG = of ? K.EAVG3_OF : K.EAVG3_IF;
  const noRng = of && (b.type === 'grounder' || b.type === 'bunt');
  if (code === 'E') return -(1 - EAVG) * rv;
  let u = (noRng ? 0 : K.uzrRange3(b.p, code === 'H' ? 'miss' : code === 'T' ? 'other' : 'out', rv)) + EAVG * rv;
  if (of && code === 'D') u += ARM_OF;
  else if (b.dpR != null && b.r1 && b.outs < 2 && (code === 'O' || code === 'F' || code === 'D')) u += (code === 'D' ? 1 - b.dpR : -b.dpR) * K.DP_RV[b.outs];
  return u;
}
const toI = (u) => Math.round((Number.isFinite(u) ? u : 0) * 100);
const uTxt = (n) => (n >= 0 ? '+' : '−') + (Math.abs(n) / 100).toFixed(2);

// ------------------------------------------------------------ 戦績(端末)
function loadRec() {
  const d = { v: 1, w: 0, l: 0, d: 0, bw: 0, bl: 0, bd: 0, uz: 0, ug: 0, ks: 0, kb: 0, rk: { w: 0, l: 0, d: 0 }, ep: 0, want: 'any', hist: [], pend: [], del: [], done: [], nc: 0, rkT: 0 };   // uz: 対戦の UZR の合計(×100。ボット戦・無効試合は数えない)、ug: その試合数
  const j = LS.get(KEY, null);
  return j && typeof j === 'object' ? { ...d, ...j, rk: { ...d.rk, ...(j.rk || {}) }, hist: Array.isArray(j.hist) ? j.hist : [], pend: Array.isArray(j.pend) ? j.pend : [], del: Array.isArray(j.del) ? j.del : [], done: Array.isArray(j.done) ? j.done : [] } : d;
}
// BP(points.js の r4walk.bp.v1 に足す。points.js の決まりと同じ書き方: bp・total・log)
export function earnVs(o, bot) {
  const S = Points.load(), d = Points.today();
  if (S.vsDay !== d) { S.vsDay = d; S.vsGames = 0; }
  S.vsGames = (S.vsGames || 0) + 1;
  let n = BP[o] || 0;
  const soft = S.vsGames > BP_SOFT; if (soft) n = n / 2;
  if (bot) n = n / 2;
  const mul = Ev.bpMul(); n = Math.round(n * mul);
  if (n > 0) { S.bp += n; S.total += n; S.log.unshift({ n, why: bot ? 'オンライン対戦(ボット)' : 'オンライン対戦', t: Date.now() }); S.log = S.log.slice(0, 40); }
  Points.save(S);
  return { bp: n, soft, mul, bot: !!bot };
}

// ------------------------------------------------------------ 通信(Realtime Database の REST)
class Net {
  constructor() { this.off = 0; this.fail = 0; this.stats = { r: 0, w: 0, err: 0 }; }
  get db() { return LOCALDB || (window.__online && window.__online.DB) || PROD_DB; }
  get local() { return !!LOCALDB; }
  async auth() {
    if (LOCALDB) {   // 手元の試験のサーバー: 仮のログイン(署名なし。サーバーは中の user_id だけ読む)
      let u = LS.get('r4walk.vs.fakeuid', null);
      if (!u) { u = 'T' + Math.random().toString(36).slice(2, 12); LS.set('r4walk.vs.fakeuid', u); }
      const b = btoa(JSON.stringify({ user_id: u })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      return { uid: u, idToken: `x.${b}.y` };
    }
    const o = window.__online; if (!o || !o.token) throw new Error('no-online');
    if (!OFIX) return o.token();
    let tm = 0;   // 12/8 onlinefix1217 ログインが返ってこない時は 12 秒で「つながらない」にする(online.js の側も 10 秒で打ち切る)
    try { return await Promise.race([o.token(), new Promise((_, rj) => { tm = setTimeout(() => rj(Object.assign(new Error('auth timeout'), { code: 'offline' })), AUTH_CAP_MS); })]); }
    catch (e) { this.bad(); throw Object.assign(e instanceof Error ? e : new Error(String(e)), { code: (e && e.code) || 'offline' }); } finally { clearTimeout(tm); }
  }
  // 12/8 onlinefix1217 通信の具合: okAt 最後に通った時刻・failAt 通らなくなった最初の時刻(通ったら 0)
  good() { this.okAt = Date.now(); this.failAt = 0; }
  bad() { if (!this.failAt) this.failAt = Date.now(); }
  lostFor() { return this.failAt ? Date.now() - this.failAt : 0; }
  now() { return Date.now() + this.off; }
  async req(path, method = 'GET', body, q = '') {
    const a = await this.auth();
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 6000);
    let r;
    try { r = await fetch(`${this.db}/${ROOT}/${path}.json?auth=${encodeURIComponent(a.idToken)}${q}`, { method, body: body === undefined ? undefined : JSON.stringify(body), signal: ac.signal, keepalive: method === 'PUT' && path.startsWith('m/') }); }
    catch (e) { this.stats.err++; if (OFIX) { clearTimeout(tm); this.bad(); } throw Object.assign(new Error('offline'), { code: 'offline' }); } finally { if (!OFIX) clearTimeout(tm); }
    if (method === 'GET') this.stats.r++; else this.stats.w++;
    if (!r.ok) { this.stats.err++; if (OFIX) { clearTimeout(tm); if (r.status >= 500) this.bad(); else this.good(); } throw Object.assign(new Error('http ' + r.status), { code: r.status === 401 || r.status === 403 ? 'denied' : 'http', status: r.status }); }
    const j = await r.json().catch(() => null);   // 12/8 onlinefix1217 中身の読み込みも 6 秒の中(前はここで止まると待ち続けた)
    if (OFIX) { clearTimeout(tm); if (ac.signal.aborted) { this.stats.err++; this.bad(); throw Object.assign(new Error('offline'), { code: 'offline' }); } this.good(); }
    if (method === 'PUT' && j && typeof j.t === 'number') this.off = j.t - Date.now();   // サーバーの時刻との差
    return j;
  }
  uid() { if (LOCALDB) return LS.get('r4walk.vs.fakeuid', null); try { return (LS.get('r4walk.rank.auth', null) || {}).uid || null; } catch (e) { return null; } }
}

// ------------------------------------------------------------ 本体
class Versus {
  constructor() {
    this.net = new Net();
    this.state = 'idle';   // idle | menu | search | match | result | rank
    this.rec = loadRec();
    this.prof = new VsProfile(this, { cosOf, cosLook, myCos, OPP_HIDDEN, save: () => LS.set(KEY, this.rec) });
    this.mon = new Mon.VsMon(this, { cosOf, cosLook, myCos, sceneText, codeT });   // 12/2 夜 課金の仕組み(js/vs_mon.js)   // 12/2 プロフィール(前の対戦の位置もここで足す)
    this.K = null;         // career.js の書き出し(outProb・uzrRange など)
    this.m = null;         // 対戦中の物
    this.log = [];
    this.hooked = false;
    this.loadK();
    this.wait();
    addEventListener('pagehide', () => this.quitBeacon());
    setTimeout(() => this.penalizeDrop(), 3000);
    setTimeout(() => this.rankSweep(), 9000);   // 12/1 確定待ちの対戦をランキングへ
  }
  // 11/30 夜 持ち主「切断した方が敗北になるように 切断されたら無効試合に」:
  //   対戦の途中で窓を閉じた・通信が切れた・アプリが落ちた人は、次に開いた時に負けを数える(端末の戦績とランキング)。
  //   相手に切断された人は「無効試合」(勝ち・負け・BP なし。戦績にも数えない)。→ 12/3 持ち主「切断されたら勝ち」で、切断された人は勝ちに変えた(finish)。
  penalizeDrop() {
    const L = LS.get(LIVE_KEY, null); if (!L || !L.mid || L.bot) { if (L) LS.set(LIVE_KEY, null); return; }
    LS.set(LIVE_KEY, null);
    if (Date.now() - (L.t || 0) > 3 * 86400000) return;
    const R = this.rec; R.l++; R.ks = 0; R.ug = (R.ug || 0) + 1; R.hist.unshift({ o: 'l', a: 0, b: 0, bot: false, pos: L.pos, t: Date.now(), drop: true }); R.hist = R.hist.slice(0, 30); LS.set(KEY, R);
    this.note('drop penalty ' + L.mid);
    let w = null;
    // 12/3 閉じる時の quitBeacon が z(o = 'q')をもう書いていたら書き直さない(ルールは z の o・a・b を変える上書きを断る)
    try { w = this.net.req(`m/${L.mid}/${L.me}`, 'GET').catch(() => null).then((j) => (j && j.z && typeof j.z === 'object' ? null : this.net.req(`m/${L.mid}/${L.me}`, 'PUT', { t: { '.sv': 'timestamp' }, n: this.name(), p: this.rec.want || 'any', i: 0, r: '', u: '', z: { o: 'q', a: 0, b: 0, c: '', e: '' } }))).catch(() => {}); } catch (e) { /* */ }
    Promise.resolve(w).then(() => this.sendRank({ mid: L.mid, opp: { uid: L.opp }, pos: L.pos }, 'l', 0)).then((r) => { if (r !== 'ok') { this.rec.pend.push({ mid: L.mid, opp: L.opp, o: 'l', a: 0, b: 0, c: '', e: '', t: Date.now(), ok: true, n: 0, pos: L.pos }); LS.set(KEY, this.rec); } });   // UZR は 0 で数える(切断した人のプラスは数えない)
    this.dropNote = '前の対戦は途中で切れたので、負けになりました';
    this.daily(false);   // 12/2 夜 日ごとの集計(切断の負けも 1 つ)
  }
  // career.js は index.html の <script> と同じ URL で読む(同じ物を 2 つ作らない。版の印が変わっても追いかける)
  async loadK() {
    try { const s = document.querySelector('script[src*="js/career.js"]'); this.K = await import(s ? s.src : './career.js'); } catch (e) { console.warn('versus: career.js', e); }
  }
  note(s) { this.log.push([Math.round(performance.now()), s]); if (this.log.length > 200) this.log.shift(); }
  get app() { return window.__app || null; }
  get ui() { return this.app && this.app.ui; }
  get d() { return this.app && this.app.defense; }
  name() {
    let n = '';
    try { const o = window.__online; if (o && o.setting) n = o.setting().name || ''; } catch (e) { /* */ }
    if (!n) try { n = (window.__career && window.__career.data && window.__career.data.name) || ''; } catch (e) { /* */ }
    try { const c = window.__online && window.__online.cleanName; if (c) { const x = c(n); return x === window.__online.NONAME ? '名無しの選手' : x; } } catch (e) { /* */ }
    n = String(n || '').replace(/[<>&"'`]/g, '').trim().slice(0, 8);
    return n || '名無しの選手';
  }
  wait() {
    const A = this.app;
    if (A && A.ui && A.defense && A.ready !== undefined) { if (!this.hooked) this.hook(A.defense, A.ui); }
    if (!this.hooked) { setTimeout(() => this.wait(), 200); return; }
    this.bootGo();
  }

  // ------------------------------------------------ 守備(defense.js)を外から包む
  // ------------------------------------------------ 音
  // 12/1 持ち主「オンライン対戦始まったら音が出ないことあるから」:
  //   音の台(AudioContext)は最初に遊び始めた時(main.js の start → audio.js の init)に作る。対戦は「対戦する」を押した時ではなく、相手が見つかった時に始まる。
  //   今日の球場へ移る時はページを読み直すので、読み直した後は一度も画面を押していない。iPhone の Safari と Android の Chrome は、画面を押した時の中で
  //   作る・戻すのでないと音の台が止まったまま(suspended)になり、試合の音が全部鳴らなかった。
  //   直し: (1)「対戦する」を押した時に音の台を作る・戻す (2) 対戦の間に画面を押したら(VS の札を押して飛ばすのも)音の台を戻す
  //   (3) 止まっている間は相手を探す画面・VS の札・対戦の札に「画面を押すと音が出ます」 (4) 1 球目は音の読み込みが済むまで待つ(最長 6 秒)
  snd() { const A = this.app; return (A && A.sound) || null; }
  soundOn() { const s = this.snd(); return !!(s && s.ctx && s.ctx.state === 'running'); }
  soundOk() { const s = this.snd(); if (!s || params.has('shot') || params.has('mute')) return true; return !!(s.ctx && (s.ctx.state === 'running' || s.bgHidden)); }
  soundLoaded() { const s = this.snd(); return !s || params.has('shot') || !!s.ready; }
  kickAudio() {
    const s = this.snd(); if (!s || params.has('shot') || s.bgHidden) return;
    try { if (!s.ctx && s.init) { const p = s.init(); if (p && p.then) p.then(() => this.audioState(), () => {}); } } catch (e) { /* */ }
    const c = s.ctx; if (!c) return;
    if (!c._vsW && c.addEventListener) { c._vsW = true; c.addEventListener('statechange', () => this.audioState()); }
    if (c.state !== 'running') { try { const p = c.resume(); if (p && p.then) p.then(() => this.audioState(), () => {}); } catch (e) { /* */ } }
  }
  armAudio() {
    if (this._audArm) return; this._audArm = true;
    const h = () => { if (this.state !== 'idle' && !this.soundOn()) this.kickAudio(); };
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, h, { capture: true, passive: true });
  }
  audioState() {
    const ok = this.soundOk(); this.note('audio ' + (this.snd() && this.snd().ctx ? this.snd().ctx.state : '-'));
    const k = this.introEl && this.introEl.querySelector('.vsSkip'); if (k) k.classList.toggle('hide', ok);
    if (ok && this.el) { const x = this.el.querySelector('.vsSndS'); if (x) x.remove(); }
    if (this.state === 'match' && this.hud && !this.hud.classList.contains('hide') && !!this.hud.querySelector('.vsSnd') === ok) this.renderHud();
  }

  hook(d, ui) {
    this.hooked = true;
    const V = this;
    this.build();
    const ob = d.begin;
    d.begin = function (sel) {
      if (V.starting) sel = { ...sel, noTut: true };   // 初めての人の練習(チュートリアル)は対戦では出さない
      const r = ob.call(this, sel);
      if (V.starting) { V.starting = false; V.onBegin(this); }
      return r;
    };
    // 12/1 夜 対戦は試合のモード(kind 'game')。次の場面は試合の早送り(nextPA)ではなく、始めに決めた 5 つの場面から(next を包む。nextPA は観戦 watch.js が包むので触らない)
    const nx = d.next;
    d.next = function (...x) {
      if (V.inMatch() && this.kind === 'game') return V.nextScene(this);
      return nx.apply(this, x);
    };
    const sp = d.startPlay;
    d.startPlay = function (...x) {
      const r = sp.apply(this, x);
      try { if (V.inMatch() && this.kind === 'game' && this.play && !this.play._vs && V.m.cur && V.m.cur.started) V.onPlay(this, this.play); } catch (e) { console.warn('versus startPlay', e); }
      return r;
    };
    // 外野の補殺: 自分の送球をほかの野手が受けてアウトにした(career.js の outsBy と同じ見方。対戦の間だけ印を付ける)
    for (const fn of ['tagBase', 'tagRunner']) {
      const of0 = d[fn];
      d[fn] = function (pl, ...x) {
        const o0 = pl ? pl.outs || 0 : 0, r = of0.call(this, pl, ...x);
        try { if (V.inMatch() && pl && pl._vs && (pl.outs || 0) > o0 && x[1] !== 'me' && pl.thrown && pl.thrown.from === 'me') pl._vsA = true; } catch (e) { /* */ }
        return r;
      };
    }
    const cp = d.closePlay;
    d.closePlay = function (pl) {
      const r = cp.call(this, pl);
      try { if (V.inMatch() && pl && pl._vs && !pl._vsDone) { pl._vsDone = true; V.ballDone(this, pl); } } catch (e) { console.warn('versus closePlay', e); }
      return r;
    };
    const up = d.update;
    d.update = function (dt) {
      const r = up.call(this, dt);
      try {
        const pl = this.play;
        if (V.inMatch() && pl && pl._vs && pl.endT == null && pl.phase !== 'pre' && pl.t > pl.contactT + PLAY_CAP) { V.note('cap ' + pl._vs.i); this.finishPlay(pl, null); }
        if (V.inMatch() && pl && pl._vs && pl.t >= pl.contactT) V.rpTick(this, pl);
        if (V.inMatch() && pl && pl._vs) Pov.tick(this, pl);   // 12/2 相手の目線のリプレイの記録(打つ 0.5 秒前から 10 回/秒に間引く。js/vs_pov.js)
        if (V.inMatch() && pl && pl._vs && pl.phase !== 'pre') {
          if (!pl._vsRun) { pl._vsRun = true; pl.helpK = 0; V.runLog(this, pl); }   // 打った瞬間: 初めての人の捕る手助けは対戦では効かせない(公平)。走者の打った瞬間の判断を記録(試験で 2 人を比べる)
          if (pl.endT != null && !pl._vsEnd) { pl._vsEnd = true; pl.endT = Math.min(pl.endT, 0.9); }   // テンポ: 判定の後の間は 0.9 秒まで(試合は 1.15 秒)
        }
      } catch (e) { /* */ }
      return r;
    };
    // 落下点の輪・ガイドの言葉は対戦では出さない(持ち主「ルールは落下地点はなし」)
    const g = d.guide;
    if (g && g.tick) { const gt = g.tick; g.tick = function (dt) { if (V.inMatch()) { this.t = (this.t || 0) + dt; this.hide(); this.askHide && this.askHide(); return; } return gt.call(this, dt); }; }
    // タイトルへ戻ったら抜ける(対戦の途中なら負け)
    const ot = ui.app.toTitle;
    ui.app.toTitle = function (...x) { try { V.leave(); } catch (e) { console.warn(e); } return ot.apply(this, x); };
    // 場面の札に回と点差・カウント・打者の左右(対戦の間だけ。守っている側から見た「○回表 相手-自分」)
    if (ui.situation) { const os = ui.situation.bind(ui); ui.situation = function (o) { try { const M = V.m; if (V.inMatch() && M && M.cur && o) { const sc = (M.scenes || [])[M.cur.i]; if (sc) o = { ...o, head: `${sc.inn}回表${sc.them}-${sc.us}・${sc.b}-${sc.s}・${sc.hand === 'L' ? '左' : '右'}打者`, ms: Math.max(o.ms || 0, 1500) }; } } catch (e) { /* */ } return os(o); }; }
    const oi = ui.isOpen.bind(ui);
    ui.isOpen = function () { return oi() || V.isOpen(); };
    // 左上の点数板の「ノック 2 / 5本」は対戦の間「対戦 2 / 5球」(ui.js の boardHTML の後で字だけ替える)
    const obd = ui.board.bind(ui);
    ui.board = function (g) {
      const r = obd(g);
      try { if (V.inMatch() && g && g.knock) { const e = document.querySelector('#board .sb-inn'); if (e && e.firstChild && e.firstChild.nodeType === 3) e.firstChild.textContent = '対戦'; const sm = e && e.querySelector('small'); if (sm) sm.textContent = sm.textContent.replace('本', '球'); } } catch (e) { /* */ }
      return r;
    };
    // 一時停止の「最初から」は対戦の間は出さない(ふつうのノックが始まってしまう)
    const pz = ui.pause.bind(ui);
    ui.pause = function (...x) { const r = pz(...x); const b = $('pzRestart'); if (b) b.classList.toggle('hide', V.inMatch()); return r; };
  }
  inMatch() { return this.state === 'match' && !!this.m; }
  isOpen() { return !!this.el && !this.el.classList.contains('hide'); }

  // ------------------------------------------------ 画面
  build() {
    const modes = $('modes');
    if (WEBLIM && modes) { const w = modes.querySelector('[data-mode="watch"] small'); if (w) w.remove(); }   // 1204weblim ブラウザ版はほかの人が出ないので(オンライン)を外す
    if (modes && !modes.querySelector('[data-mode="versus"]')) {
      const b = document.createElement('button');
      b.className = 'mode'; b.dataset.mode = 'versus';
      b.innerHTML = '<span class="ic ic-vs"></span><b>オンライン対戦</b>' + ((WEBLIM ? 'アプリ版' : BETA_TAG) ? '<em class="vsBeta">' + (WEBLIM ? 'アプリ版' : BETA_TAG) + '</em>' : '');   // 12/1 持ち主「オンライン対戦は今入れているのがテスト版であることを示して」
      const after = modes.querySelector('[data-mode="career"]') || modes.querySelector('[data-mode="game"]');
      if (after) after.after(b); else modes.prepend(b);
      b.addEventListener('click', (e) => { e.stopPropagation(); this.open(); });
      const fix = () => { const n = [...modes.querySelectorAll('.mode')].filter((x) => !x.classList.contains('hide')).length; modes.dataset.n = String(n); };
      fix(); setTimeout(fix, 1500);   // キャリアのボタンが後から入っても数え直す
    }
    const el = document.createElement('section'); el.id = 'vsScreen'; el.className = 'carScreen hide';
    const hud = document.createElement('div'); hud.id = 'vsHud'; hud.className = 'hide';
    const intro = document.createElement('div'); intro.id = 'vsIntro';
    document.body.append(el, hud, intro);
    this.el = el; this.hud = hud; this.introEl = intro;
    el.addEventListener('click', (e) => this.onClick(e));
    for (const ev of ['keydown', 'keyup', 'keypress']) el.addEventListener(ev, (e) => { if (e.target && e.target.tagName === 'INPUT') { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Enter') this.saveName(); } });   // 11/30 夜 ユーザーネームの入力をゲームの操作に渡さない
    for (const ev of ['touchstart', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.state === 'nomatch' && this.isOpen()) { e.stopPropagation(); this.state = 'menu'; this.renderMenu(); return; }   /* 12/7 vsmatch1216 */ if (e.code === 'Escape' && !Ugc.isOpen() && !this.prof.isOpen() && !(this.mon && this.mon.isOpen()) && this.isOpen() && (this.state === 'menu' || this.state === 'rank')) { e.stopPropagation(); this.close(); } }, true);
  }
  bg(id) { return `<div class="carBg" style="--st:url('img/stadium_thumbs/${esc(id)}.jpg')"><i class="fwL"></i><i class="fwR"></i></div>`; }
  show(html) {
    const ui = this.ui; if (ui) { try { ui.hideAll(); ui.app.setOverlay(true); } catch (e) { /* */ } }
    this.el.innerHTML = html; this.el.classList.remove('hide'); this.el.scrollTop = 0;
  }
  hideScreen() { if (this.el) this.el.classList.add('hide'); }
  // 12/1 大きく出すのはランキングと同じ数(rec.rk)。ランキングにまだ入っていない対戦は「確定待ち ○試合」、端末だけの数と違う時はそれも小さく
  recLine() {
    const R = this.rec, K = R.rk || { w: 0, l: 0, d: 0 }, s = K.w - K.l;
    const uz = R.uz || 0, ug = R.ug || 0, pn = (R.pend || []).length;
    const diff = R.w !== K.w || R.l !== K.l || R.d !== K.d;
    return `<div class="vsRec"><b>${K.w}</b>勝 <b>${K.l}</b>敗 <b>${K.d}</b>分<span class="vsWin ${s > 0 ? 'pos' : s < 0 ? 'neg' : ''}">勝ち越し${s > 0 ? '+' : ''}${s}</span>${R.ks >= 2 ? `<span class="vsKs">${R.ks}連勝中</span>` : ''}`
      + `<span class="vsUz ${uz > 0 ? 'pos' : uz < 0 ? 'neg' : ''}">累計UZR ${uzTxt(uz)}${ug ? `<small>1試合${uzTxt(Math.round(uz / ug))}</small>` : ''}</span>`
      + (pn || diff ? `<small class="vsRecSub">ランキングの数${pn ? `・確定待ち ${pn}試合` : ''}${diff ? `・この端末の記録 ${R.w}勝${R.l}敗${R.d}分` : ''}</small>` : '') + `</div>`;
  }
  webGate() {
    const u = navigator.userAgent || '', d = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(u) ? 'android' : 'pc';
    const store = `<a class="cBtn vsGo" href="https://apps.apple.com/jp/app/id6837152603" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none;margin-top:10px">${d === 'pc' ? 'App Store で見る(iPhone)' : 'App Store で入れる(iPhone)'}</a>`;
    const and = `<div class="vsRule" style="text-align:center;margin-top:10px">Android 版は近日公開します</div>`;
    return `${this.bg(vsParkOf(Date.now()).id)}<div class="carSheet vsSheet">
      <div class="cTop"><button class="cBack" data-a="back">戻る</button><h1 class="cLogo">オンライン対戦</h1></div>
      <div class="cPanel cDark" style="padding:18px;line-height:1.8"><b style="font-size:17px">オンライン対戦はアプリ版で遊べます</b><br>ほかのプレイヤーと同じ打球で守備を競う対戦、球場でほかの人と会う機能、チャットはアプリ版だけです。ブラウザ版ではキャリア(高校まで)と浜風の球場をお試しで遊べます。</div>
      ${d === 'android' ? and : store + and}
    </div>`;
  }
  open() {
    if (WEBLIM) { this.state = 'web'; this.show(this.webGate()); return; }   // 1204weblim ブラウザ版はアプリへ案内
    if (!this.hooked) return;
    this.state = 'menu'; this.confirmReset = false;
    this.renderMenu();
    this.rankRefresh(); this.rankSweep();   // 12/1 ランキングの数を読み直す・確定待ちを送り直す
    this.prof.sync();   // 12/2 送れていない自己紹介を送り直す
  }
  renderMenu(msg) {
    if (!msg && this.dropNote) { msg = this.dropNote; this.dropNote = ''; }
    const P = vsParkOf(this.net.now()), st = STADIUMS.find((s) => s.id === P.id) || STADIUMS[0];
    const w = this.rec.want || 'any';
    const posB = [...POS7, 'any'].map((p) => `<button type="button" data-pos="${p}" class="${p === w ? 'on' : ''}${p === 'any' ? ' any' : ''}">${POS_S[p]}</button>`).join('');
    const tm = st.indoor ? (P.time === 'night' ? '試合の照明' : '昼') : (P.time === 'night' ? 'ナイター' : 'デーゲーム');
    const tmr = params.get('vspark') ? null : STADIUMS.find((s) => s.id === vsParkOf(this.net.now() + DAY_MS).id);   // 明日の球場(小さく)
    this.show(`${this.bg(P.id)}<div class="carSheet vsSheet">
      <div class="cTop"><button class="cBack" data-a="back">戻る</button><h1 class="cLogo">オンライン対戦</h1></div>${BETA_ROW}
      <div class="cPanel cDark vsPark"><img src="img/stadium_thumbs/${esc(P.id)}.jpg" alt=""><div><small>今日の球場</small><b>${esc(st.name)}</b><span>${tm}</span>${tmr ? `<em class="vsTmr">明日は${esc(tmr.name)}</em>` : ''}</div></div>
      ${this.nameHtml()}
      <div class="vsRule">同じ試合の場面を5つ。走者もいる本物の場面で、UZR の合計で勝負。能力・道具の差はなし</div>
      <div class="cPanel cDark"><div class="vsLab">守りたい位置</div><div class="cPosBtns vsPos">${posB}</div></div>
      ${msg ? `<div class="vsMsg">${esc(msg)}</div>` : ''}
      <button class="cGo" data-a="go">対戦する</button>
      ${this.recLine()}
      ${this.mon.menuHtml()}
      <div class="cRow2"><button class="cBtn" data-a="rank">ランキング</button><button class="cBtn vsGray" data-a="reset">${this.confirmReset ? 'もう一度押すとリセット' : '戦績をリセット'}</button></div>
      ${this.confirmReset ? '<div class="vsWarn">勝ち・負け・引き分けとランキングの数が0になります<button type="button" data-a="resetno">やめる</button></div>' : ''}
      <div class="cPanel cDark vsTop">${this.tabsHtml()}<div class="vsTopIn"><div class="vsNote">読み込み中…</div></div><div class="vsMyRk"></div><button type="button" class="vsTopMore" data-a="rank">全部見る ›</button></div>
      ${Ugc.unhideLinkHtml()}
    </div>`);
    this.loadTop();
    this.mon.afterMenu();   // 12/2 夜 今月のシーズンの順位・挑戦状・月の切り替わり
  }
  // 11/30 夜 持ち主「オンライン対戦選択したら(ランキングが)見れるように」: 対戦の画面に上位 20 人をそのまま出す(持ち主「上位20人出して」)
  // 12/2 持ち主「累計UZRランキングとかオンラインは入れてください」: 「勝ち越し」と「累計UZR」のタブ。上位 20 人と自分の順位。行を押すとプロフィール
  tabsHtml() { const k = this.rkKind || 's'; return `<div class="vsTabs" role="tablist">${[['s', '勝ち越し'], ['uz', '累計UZR']].map(([x, t]) => `<button type="button" role="tab" data-rkt="${x}" aria-selected="${x === k}" class="${x === k ? 'on' : ''}">${t}</button>`).join('')}<small>上位20人</small></div>${k === 'uz' ? '<small class="vsUzNew">12月の更新で UZR の数え方を本物の UZR に合わせました(それより前の試合は前の数え方のまま累計に入っています)</small>' : ''}`; }
  async loadTop() {
    const box = () => (this.state === 'menu' && this.el ? this.el.querySelector('.vsTopIn') : null);
    const kind = this.rkKind || 's';
    const B = await this.prof.board(kind);
    if (!box() || (this.rkKind || 's') !== kind) return;
    this._top = { rows: B.rows, why: B.why, kind };
    this.paintTop();
    this.paintMyRank(kind);
    Ugc.flush(this.ugcOpt()).catch(() => {});   // 12/1 送れなかった通報を送り直す(待たない)
  }
  paintTop() {
    const el = this.state === 'menu' && this.el ? this.el.querySelector('.vsTopIn') : null; if (!el || !this._top) return;
    const { rows, why, kind } = this._top, me = this.net.uid();
    el.innerHTML = rows && rows.length ? `<table class="cRankT vsRankT vsRk-${kind}"><tbody>${rows.map((e, k) => this.rankRow(e, k, me, kind)).join('')}</tbody></table>`
      : `<div class="vsNote">${esc(why || (kind === 'uz' ? 'まだだれもいません' : 'まだだれもいません。最初の1勝で1位です'))}</div>`;
  }
  // 自分の順位の 1 行(上位 20 人の下)
  async paintMyRank(kind) {
    const pick = () => (this.el && (this.state === 'menu' || this.state === 'rank') ? this.el.querySelector('.vsMyRk') : null);
    const r = await this.prof.myRank(kind).catch(() => null);
    const el = pick(); if (!el || (this.rkKind || 's') !== kind) return;
    if (!r || !r.row) { el.innerHTML = ''; return; }
    const v = kind === 'uz' ? (+r.row.g > 0 ? uzTxt(+r.row.uz || 0) : '-') : `${+r.row.s > 0 ? '+' : ''}${+r.row.s || 0}`;
    el.innerHTML = `<button type="button" class="vsMyRkB" data-a="myprof"><span>あなた</span><b>${r.rank ? `${r.rank}<small>位</small>` : '-'}</b><em>${kind === 'uz' ? '累計UZR' : '勝ち越し'} ${v}</em><i aria-hidden="true">›</i></button>`;
  }
  // 12/2 プロフィールを開く(ランキングの行・VS の札・結果の相手・自分)
  openProfRow(kind, k) {
    const src = kind === 'rank' ? this._rk : this._top; if (!src || !src.rows) return;
    const me = this.net.uid(), list = src.rows.map((e, j) => ({ uid: e.uid, n: e.n, row: e, k: j, me: e.uid === me }));
    this.prof.open(list, k, { ctx: src.kind || 's' });
  }
  openMyProf() { const uid = this.net.uid() || 'me'; this.prof.open([{ uid, me: true, n: this.name() }], 0, { ctx: 'me' }); }
  openOppProf(uid, n, row, cos, ctx) { if (!uid || uid === 'bot') return; this.prof.open([{ uid, n, row: row || null, cos: cos || {} }], 0, { ctx: ctx || 'opp' }); }
  // 12/1 通報・隠す(js/ugc_report.js)。手元の試験のサーバーの時は そこへ送る
  ugcOpt() { return this.net.local ? { db: this.net.db, auth: () => this.net.auth() } : {}; }
  oppShown(uid, n) { return uid && uid !== 'bot' && Ugc.isHidden(uid) ? OPP_HIDDEN : n; }
  ugcAfter() {   // 隠す・戻すの後に 今の画面を描き直す(ランキングは読み直さない)
    if (this.state === 'menu' && this.el) { const u = this.el.querySelector('.ugcUnhide'), html = Ugc.unhideLinkHtml(); if (u) u.outerHTML = html || ''; else if (html) { const t = this.el.querySelector('.vsTop'); if (t) t.insertAdjacentHTML('afterend', html); } this.paintTop(); }
    else if (this.state === 'rank') this.paintRank();
    else if (this.state === 'result' && this.lastRes) { const r = this.lastRes; r._fxShown = true; if (this.m && this.m.opp && r.oppUid === this.m.opp.uid) this.m.opp.n = this.oppShown(r.oppUid, r.oppRaw || r.opp); this.resRefresh(r); }   // 12/7 rpfix1216
  }
  ugcActions(uid, name, x) {
    Ugc.openActions({ uid, name, hiddenName: OPP_HIDDEN, k: 'vs', x, reasons: ['name', 'bio', 'fake', 'other'], what: UGC_WHAT, onChange: () => this.ugcAfter(), onProfile: () => this.openOppProf(uid, name, null, null, 'opp'), ...this.ugcOpt() });
  }
  // ランキングの 1 行。名前は着せ替えの枠・称号で彩る(見た目だけ)。累計 UZR と 1 試合あたり(g が無い古い行は「-」)
  // 12/2 行のどこを押してもプロフィール(右に小さな「›」)。通報・隠すはプロフィールの下の「…」へ移した。kind 'uz' は累計 UZR の順(列: 累計UZR・1試合・試合)
  rankRow(e, k, me, kind = 's', src = 'top') {
    const g = Number.isFinite(+e.g) ? +e.g : 0, uz = Number.isFinite(+e.uz) ? +e.uz : 0;
    const other = !!e.uid && e.uid !== me, hid = other && Ugc.isHidden(e.uid), L = hid ? cosLook({}) : cosLook(cosOf(e));
    const nmT = hid ? OPP_HIDDEN : this.cleanOpp(e.n);
    const nm = `<span class="vsNm ${L.cls}${hid ? ' ugcHid' : ''}"${L.uni ? ` style="--uni:${L.uni.split(',')[0]}"` : ''}>${L.uni ? '<span class="vsUni"></span>' : ''}${L.crown && !hid ? CROWN : ''}${esc(nmT)}</span>${L.ttl && !hid ? `<em class="vsTtl ${L.tc}">${esc(L.ttl)}</em>` : ''}`;
    const tr = `<tr class="vsGoRow${e.uid === me ? ' own' : ''}${L.paid && !hid ? ' paid' : ''}" data-prk="${k}" data-psrc="${src}" tabindex="0" role="button" aria-label="${esc(nmT)}のプロフィール">`;
    const go = '<i class="vsGo" aria-hidden="true">›</i>';
    if (kind === 'uz') {
      return `${tr}<td class="n">${k + 1}</td><td class="pl">${nm}</td><td class="uz big ${uz > 0 ? 'pos' : uz < 0 ? 'neg' : ''}">${uzTxt(uz)}</td><td class="uz ${uz > 0 ? 'pos' : uz < 0 ? 'neg' : ''}">${g ? uzTxt(Math.round(uz / g)) : '-'}<small>/試合</small></td><td class="d gl">${g}<small>試合</small>${go}</td></tr>`;
    }
    const uzc = g > 0 ? `<td class="uz gl ${uz > 0 ? 'pos' : uz < 0 ? 'neg' : ''}">${uzTxt(uz)}<small>${uzTxt(Math.round(uz / g))}/試合</small>${go}</td>` : `<td class="uz gl">-${go}</td>`;
    return `${tr}<td class="n">${k + 1}</td><td class="pl">${nm}</td><td class="${e.s > 0 ? 'pos' : e.s < 0 ? 'neg' : ''}">${e.s > 0 ? '+' : ''}${+e.s}</td><td class="d">${+e.w}-${+e.l}-${+e.d}${+e.k >= 2 ? `<small class="vsK">${+e.k}連勝中</small>` : ''}</td>${uzc}</tr>`;
  }
  // 11/30 夜 持ち主「ユーザーネーム登録して出来る感じで」「いつでも変えられるように」: 対戦の画面で名前を登録・変更する。
  //   保存はオンラインと同じ r4walk.online.v1 の name(球場の頭の上・チャットと同じ名前)。決まりも同じ(online.js の nameOk: 8 字まで・記号/URL/電話番号/なりすまし/汚い言葉は不可)
  savedName() { try { return String((JSON.parse(localStorage.getItem('r4walk.online.v1') || '{}') || {}).name || ''); } catch (e) { return ''; } }
  nameReady() { const n = this.savedName(); if (!n) return false; try { const o = window.__online; if (o && o.nameOk) return o.nameOk(n).ok; } catch (e) { /* */ } return true; }
  nameHtml() {
    const n = this.savedName(), ready = this.nameReady();
    if (ready && !this.editName) return `<div class="cPanel cDark vsName"><span>ユーザーネーム</span><b>${esc(n)}</b><button type="button" class="vsNameBtn" data-a="name">変える</button><button type="button" class="vsNameBtn vsProfBtn" data-a="myprof">プロフィール</button></div>`;   // 12/2 自分のカード(自己紹介はそこで書く)
    return `<div class="cPanel cDark vsName edit"><div class="vsLab">${ready ? 'ユーザーネームを変える' : 'ユーザーネームを登録してください'}</div>
      <div class="vsNameRow"><input type="text" maxlength="8" value="${esc(ready ? n : '')}" placeholder="例: ハル" aria-label="ユーザーネーム" enterkeyhint="done" autocomplete="off"><button type="button" class="vsNameBtn ok" data-a="namesave">${ready ? '変える' : '登録'}</button>${ready ? '<button type="button" class="vsNameBtn" data-a="namecancel">やめる</button>' : ''}</div>
      <small>${esc(this.nameErr || '8字まで。ランキングと相手の画面に出ます。あとからいつでも変えられます')}</small></div>`;
  }
  saveName() {
    const inp = this.el && this.el.querySelector('.vsName input'); const v = inp ? inp.value : '';
    let r = { ok: !!String(v).trim(), name: String(v).trim().slice(0, 8), why: 'ユーザーネームを入れてください' };
    try { const o = window.__online; if (o && o.nameOk) r = o.nameOk(v); } catch (e) { /* */ }
    if (!r.ok) { this.nameErr = r.why; this.renderMenu(); const i2 = this.el.querySelector('.vsName input'); if (i2) { i2.value = v; i2.focus(); } return; }
    try { const o = window.__online; if (o && o.inst && o.inst.setName) o.inst.setName(r.name); else { const S = JSON.parse(localStorage.getItem('r4walk.online.v1') || '{}') || {}; S.name = r.name; localStorage.setItem('r4walk.online.v1', JSON.stringify(S)); } } catch (e) { /* */ }
    this.nameErr = ''; this.editName = false; this.renderMenu('ユーザーネームを「' + r.name + '」にしました');
  }
  close() { this.hideScreen(); this.state = 'idle'; const ui = this.ui; if (ui) ui.show('title', true); this.goHome(true); }
  onClick(e) {
    const tr = e.target.closest('tr[data-prk]');   // 12/2 ランキングの行のどこを押してもプロフィール
    if (tr && !e.target.closest('button')) { e.stopPropagation(); this.openProfRow(tr.dataset.psrc, +tr.dataset.prk); return; }
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.mon) { this.mon.click(b); return; }   // 12/2 夜 js/vs_mon.js
    if (b.dataset.rkt) { this.rkKind = b.dataset.rkt; if (this.state === 'rank') this.openRank(); else if (this.state === 'menu') { const t = this.el.querySelector('.vsTabs'); if (t) t.outerHTML = this.tabsHtml(); const m = this.el.querySelector('.vsMyRk'); if (m) m.innerHTML = ''; this.loadTop(); } return; }   // 12/2 勝ち越し・累計UZR のタブ
    if (b.dataset.a === 'myprof') { this.openMyProf(); return; }
    if (b.dataset.rp != null) { this.showReplay(+b.dataset.rp); return; }
    if (b.dataset.povs != null) { this.mon.seenOpen(+b.dataset.povs, b, { sceneText, codeT }); return; }   // 12/5 monet1213 「相手はこう見えていた」
    if (b.dataset.pov != null) { if (!this.mon.povGate(+b.dataset.pov)) return; Pov.openFor(this, +b.dataset.pov, b, { sceneText, codeT }); return; }   // 12/2 相手の目線で見る(js/vs_pov.js)
    if (b.dataset.a === 'rpagain') { this.showReplay(+b.dataset.k); return; }
    if (b.dataset.a === 'rpclose') { const x = this.el.querySelector('.vsRp'); if (x) x.remove(); return; }
    if (b.dataset.ugcu) { this.ugcActions(b.dataset.ugcu, b.dataset.ugcn || '', 'r'); return; }   // 12/1 ランキングの名前
    if (b.dataset.ugc === 'unhide') { Ugc.openUnhide(() => this.ugcAfter()); return; }
    if (b.dataset.ugc === 'opp') { const r = this.lastRes; if (r && r.oppUid) this.openOppProf(r.oppUid, r.oppRaw || r.opp, r.oppRec || null, r.oppCos || null, 'res'); return; }   // 12/1 結果の相手の名前(12/2 からプロフィール。通報・隠すはその下の「…」)
    if (b.dataset.pos) { this.rec.want = b.dataset.pos; LS.set(KEY, this.rec); this.el.querySelectorAll('.vsPos button').forEach((x) => x.classList.toggle('on', x === b)); return; }
    const a = b.dataset.a;
    if (a === 'back') { this.close(); return; }
    if (a === 'go') { if (!this.nameReady()) { this.editName = true; this.nameErr = '先にユーザーネームを登録してください'; this.renderMenu(); return; } this.go(); return; }
    if (a === 'name') { this.editName = true; this.nameErr = ''; this.renderMenu(); const i = this.el.querySelector('.vsName input'); if (i) i.focus(); return; }
    if (a === 'namesave') { this.saveName(); return; }
    if (a === 'namecancel') { this.editName = false; this.nameErr = ''; this.renderMenu(); return; }
    if (a === 'rank') { this.openRank(); return; }
    if (a === 'reset') { if (this.confirmReset) { this.resetRec(); this.confirmReset = false; this.renderMenu('戦績をリセットしました'); } else { this.confirmReset = true; this.renderMenu(); } return; }
    if (a === 'resetno') { this.confirmReset = false; this.renderMenu(); return; }
    if (a === 'cancel') { this.cancelSearch(); return; }
    if (a === 'retry') { if (this.state === 'nomatch') this.state = 'menu'; this.go(); return; }   // 12/7 vsmatch1216 もう一度探す
    if (a === 'nmback') { this.state = 'menu'; this.renderMenu(); return; }   // 12/7 vsmatch1216 対戦の画面へ戻る
    if (a === 'reterms') { try { const I = window.__online && window.__online.inst; if (I) I.declined = false; } catch (er) { /* */ } this._reterms = true; this.note('reterms'); if (this.state === 'nomatch') this.state = 'menu'; this.go(); return; }   // 12/7 夜 持ち主「同意し直すボタンも付けてください」
    if (a === 'brag') { this.brag(); return; }
    if (a === 'again') { this.go(); return; }
    if (a === 'quit') { this.state = 'idle'; this.hideScreen(); try { this.ui.app.toTitle(); this.ui.show('title', true); } catch (er) { /* */ } return; }
    if (a === 'menu') { this.open(); return; }
    if (a === 'gacha') { try { window.__bpGear.open({}); } catch (er) { /* */ } return; }   // 12/1 夜 結果の BP の横の「ガチャ ›」
  }

  // ------------------------------------------------ 対戦を始める(球場が違えば読み直してから)
  async go() {
    const A = this.app; if (!A || !A.ready) return;
    this.armAudio(); this.kickAudio();   // 12/1 押した時の中で音の台を作る・戻す(相手が見つかってからでは遅い。下の kickAudio の注)
    if (!this.K) await this.loadK();
    const P = vsParkOf(this.net.now()), cur = A.ui.app.stadium;
    if (P.id !== cur && A.ui.app.setStadium) {
      try {
        if (!sessionStorage.getItem(HOME_KEY)) { let h = null; try { h = (JSON.parse(localStorage.getItem('r4walk.sel') || '{}') || {}).stadium; } catch (e) { /* */ } sessionStorage.setItem(HOME_KEY, h || cur); }
        sessionStorage.setItem(GO_KEY, JSON.stringify({ t: Date.now(), id: P.id }));   // 12/1 夜 id: アプリの鍵(shop/gate.js)が持っていない球場でも対戦の時だけ開く
      } catch (e) { /* 使えない時はこの球場のまま */ }
      if (sessionStorage.getItem(GO_KEY)) { this.showSearch('今日の球場へ移動しています…'); A.ui.app.setStadium(P.id); return; }
    }
    this.search();
  }
  bootGo() {
    let j = null; try { j = JSON.parse(sessionStorage.getItem(GO_KEY) || 'null'); } catch (e) { /* */ }
    if (!j) return;
    try { sessionStorage.removeItem(GO_KEY); } catch (e) { /* */ }
    if (Date.now() - (j.t || 0) > 180000) return;
    this._afterReload = true; this.armAudio();   // 読み直した後はまだ一度も押していない(音の台が止まったまま始まる)
    const t0 = Date.now();
    const tick = () => { const A = this.app; if (A && A.ready) { this.state = 'menu'; this.search(); return; } if (Date.now() - t0 < 180000) setTimeout(tick, 150); };
    tick();
  }
  showSearch(line, sec) {
    const P = vsParkOf(this.net.now());
    this.show(`${this.bg(P.id)}<div class="carSheet vsSheet vsSearch">
      <div class="cTop"><h1 class="cLogo">オンライン対戦</h1></div>${BETA_ROW}
      <div class="cPanel cDark vsFind"><div class="vsSpin"><i></i></div><b>${esc(line || '相手を探しています')}</b>${sec != null ? (this.leftOn() ? `<small>残り ${Math.max(0, Math.ceil((MATCH_WAIT_MS - sec * 1000) / 1000))}秒</small><i class="vsQBar"><i style="width:${Math.max(0, Math.min(100, 100 - sec * 100000 / MATCH_WAIT_MS))}%"></i></i>` : `<small>${sec}秒</small>`) : ''}
      <span>希望: ${POS_S[this.rec.want || 'any']}</span>${this.mon.pairOn() ? `<span class="vsmPair">${esc(this.mon.searchLine())}</span>` : ''}</div>
      ${this._afterReload && !this.soundOn() ? '<div class="vsSndS">画面を一度押すと音が出ます</div>' : ''}
      <button class="cBtn" data-a="cancel">やめる</button>
    </div>`);
  }
  // 12/7 vsmatch1216 ランダムの相手探しは残りの秒と細い進みの線(挑戦状・部屋は前のまま経った秒)
  leftOn() { return MFIX && !this.mon.pairOn(); }
  // 12/7 vsmatch1216 見つからなかった・つながらなかった時の画面(ボット戦にしない)。kind: 'none' 60 秒で見つからない・'off' つながらない・'ng' オンラインの決まりに同意していない
  noMatch(kind) {
    this.state = 'nomatch'; this.note('nomatch ' + kind);
    const P = vsParkOf(this.net.now());
    const T = { none: ['マッチングしませんでした', '時間をおいて、もう一度試してください'], off: ['オンラインにつながりませんでした', OFIX ? '電波の良い所で、もう一度試してください' : '通信を確かめて、もう一度試してください'], lost: ['オンラインとの通信が切れました', '電波の良い所で、もう一度試してください'], ng: ['オンライン対戦は使えません', 'オンラインの決まりに同意すると対戦できます'] }[kind] || ['マッチングしませんでした', ''];
    if (OFIX) {   // 12/8 onlinefix1217 「もう一度」「ホームに戻る」(タイトルへ)。小さく「対戦の画面へ」
      this.show(`${this.bg(P.id)}<div class="carSheet vsSheet vsSearch vsNoMatch">
      <div class="cTop"><h1 class="cLogo">オンライン対戦</h1></div>${BETA_ROW}
      <div class="cPanel cDark vsFind"><b>${esc(T[0])}</b>${T[1] ? `<span>${esc(T[1])}</span>` : ''}</div>
      ${kind === 'ng' ? '<button class="cGo" data-a="reterms">決まりを読んで同意する</button>' : `<button class="cGo" data-a="retry">${kind === 'none' ? 'もう一度探す' : 'もう一度'}</button>`}
      <button class="cBtn" data-a="quit">ホームに戻る</button>
      <button class="cBtn vsGray vsNmBack" data-a="nmback">対戦の画面へ</button>
    </div>`);
      return;
    }
    this.show(`${this.bg(P.id)}<div class="carSheet vsSheet vsSearch vsNoMatch">
      <div class="cTop"><h1 class="cLogo">オンライン対戦</h1></div>${BETA_ROW}
      <div class="cPanel cDark vsFind"><b>${esc(T[0])}</b>${T[1] ? `<span>${esc(T[1])}</span>` : ''}</div>
      ${kind === 'ng' ? '<button class="cGo" data-a="reterms">決まりを読んで同意する</button>' : '<button class="cGo" data-a="retry">もう一度探す</button>'}
      <button class="cBtn" data-a="nmback">戻る</button>
    </div>`);
  }
  // 名前・オンラインの決まり(online.js)。同意しない・名前を決めない時は対戦しない(?novsmatchfix=1 の前の形はボットとだけ)
  async ready() {
    const o = window.__online; if (!o || !o.inst) return !!LOCALDB;
    const I = o.inst;
    if (I.declined) return false;
    // 12/7 夜 「決まりを読んで同意する」から来た時は、同意が済んでいても決まりの窓を必ず出す(ボタンの文と動きを合わせる)
    const force = !!this._reterms; this._reterms = false;
    if (force && I.termsOk()) { I.askTerms(); const t0 = Date.now(); while (document.getElementById('onlTerms') && !I.declined && Date.now() - t0 < 120000 && this.state === 'search') await sleep(300); if (document.getElementById('onlTerms')) return false; }
    if (!I.termsOk()) { I.askTerms(); const t0 = Date.now(); while (!I.termsOk() && !I.declined && Date.now() - t0 < 120000 && this.state === 'search') await sleep(300); }
    if (!I.termsOk() || I.declined) return false;
    if (!I.nameReady()) { I.askName(); const t0 = Date.now(); while (!I.nameReady() && !I.declined && Date.now() - t0 < 120000 && this.state === 'search') await sleep(300); }
    return I.nameReady() && !I.declined;
  }
  async search() {
    if (this.state === 'search' || this.state === 'match') return;
    this.state = 'search'; const my = (this.sid = (this.sid || 0) + 1);
    const t0 = Date.now(), want = this.rec.want || 'any', P = vsParkOf(this.net.now());
    this.showSearch('相手を探しています', 0);
    this.note('search');
    if (params.has('vsbot')) { await sleep(800); if (this.sid === my && this.state === 'search') this.startBot(); return; }
    let online = false;
    try { online = await this.ready(); } catch (e) { online = false; }
    if (this.sid !== my || this.state !== 'search') return;
    const me = { uid: null, j: 0, lock: null, ex: new Map(), lastHb: 0 };
    this.q = me;
    const connect = async () => {
      if (online) {
        try { const a = await this.net.auth(); me.uid = a.uid; } catch (e) { online = false; this.note('auth ' + (e.code || e.message)); }
      }
      if (online && OFIX && me.lost) return false;
      if (online) {
        try {
          await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, '', null));
          // 12/2 版の印: 1 回目の書き込みでサーバーの時刻(net.off)が分かったので、j を印の付いた数にして書き直す(前の版の人とは組まない)
          me.j = qTag(this.net.now()); await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, '', me.j)); me.lastHb = Date.now();
        }
        catch (e) { online = false; this.note('q write ' + (e.code || e.message)); }
      }
      if (me.lost && me.uid) this.net.req(`q/${me.uid}`, 'DELETE').catch(() => {});   // 15 秒を過ぎてから書けた行は消す
      return online;
    };
    if (!OFIX) await connect();
    else if (online) {   // 12/8 onlinefix1217 つなぐのは 15 秒まで。その間も経った秒を出す(前は「残り 60秒」のまま止まって見えた)
      const tc = Date.now(), f = this.el.querySelector('.vsFind small'); if (f) f.textContent = 'つないでいます…';
      const tk = setInterval(() => { const x = this.el.querySelector('.vsFind small'); if (x && this.sid === my && this.state === 'search') x.textContent = `つないでいます… ${Math.floor((Date.now() - tc) / 1000)}秒`; }, 1000);
      const r = await Promise.race([connect(), sleep(CONNECT_MS).then(() => 'slow')]);
      clearInterval(tk);
      if (r === 'slow') { me.lost = true; online = false; this.note('connect slow'); }
      if (this.sid !== my || this.state !== 'search') { me.lost = true; return; }
      if (online) { this.net.good(); const x = this.el.querySelector('.vsFind small'); if (x && this.leftOn()) x.textContent = `残り ${Math.round(MATCH_WAIT_MS / 1000)}秒`; }
    }
    if (!online && this.mon.pairOn()) { this.mon.pairEnd(); this.state = 'menu'; this.renderMenu('オンラインにつながらないので、挑戦状・部屋の対戦はできませんでした'); return; }
    if (!online && MFIX) { await this.leaveQueue(); if (this.sid === my && this.state === 'search') { let ng = false; try { ng = !!(window.__online && window.__online.inst && window.__online.inst.declined); } catch (e) { /* */ } this.noMatch(ng ? 'ng' : 'off'); } return; }   // 12/7 vsmatch1216 ボット戦にしない
    if (!online) { this.showSearch('オンラインにつながらないので、ボットと対戦します'); await sleep(1500); if (this.sid === my && this.state === 'search') this.startBot(); return; }
    const tq = MFIX && !this.mon.pairOn() ? Date.now() : t0;
    if (OFIX) this.net.failAt = 0;   // 12/7 vsmatch1216 60 秒は待ち行列に入ってから数える(決まりの同意・名前の入力の間は数えない)
    while (this.sid === my && this.state === 'search') {
      const el = Date.now() - tq, sec = Math.floor(el / 1000);
      if (this.leftOn()) {
        const f = this.el.querySelector('.vsFind small'); if (f) f.textContent = `残り ${Math.max(0, Math.ceil((MATCH_WAIT_MS - el) / 1000))}秒`;
        const bar = this.el.querySelector('.vsQBar i'); if (bar) bar.style.width = `${Math.max(0, Math.min(100, 100 - el * 100 / MATCH_WAIT_MS))}%`;
      } else { const f = this.el.querySelector('.vsFind small'); if (f) f.textContent = `${sec}秒`; }
      if (el > this.mon.waitMs(MATCH_WAIT_MS) && !me.lock) { await this.leaveQueue(); if (this.sid === my && this.state === 'search') { if (this.mon.pairOn()) { this.state = 'menu'; this.renderMenu(this.mon.pairEnd('timeout')); } else if (MFIX) this.noMatch('none'); else this.startBot(); } return; }   // 12/7 vsmatch1216 ランダムは 60 秒で「マッチングしませんでした」(ボット戦にしない)   // 12/2 夜 挑戦状・部屋は 2 分待ってボットにはしない
      try { const done = await this.searchTick(me, P, want); if (done) return; } catch (e) { this.note('qtick ' + (e.code || e.message)); }
      if (OFIX && !me.lock && this.net.lostFor() > NETLOST_MS && this.sid === my && this.state === 'search') {   // 12/8 onlinefix1217 探している間に 15 秒続けて通らない: 60 秒待たせずに知らせる
        this.note('search lost'); this.mon.pairEnd(); await this.leaveQueue();
        if (this.sid === my && this.state === 'search') this.noMatch('lost');
        return;
      }
      await sleep(Q_POLL_MS);
    }
  }
  qBody(day, want, m, j) {
    const b = { t: { '.sv': 'timestamp' }, d: day, p: want, n: this.name(), m: m || '' }; b.j = j || { '.sv': 'timestamp' };
    if (this.extQ !== false) Object.assign(b, myCos(this.extQ2 !== false));
    if (this.extQ2 !== false) Object.assign(b, this.mon.qExtra());   // 12/2 夜 x: 挑戦状の相手・rm: 部屋の番号
    return b;
  }
  // 12/2 夜 q の新しい欄(gl・e・x・rm)が断られたら(ルールが出る前)、外して今までの形(putExt)で書き直す。この起動の間は付けない
  async putQ(path, body) {
    const has = Q2.some((k) => k in body);
    try { const r = await this.putExt(path, body, 'extQ', ['f', 'c', 'h']); if (has) this.extQ2 = true; return r; }
    catch (e) {
      if (!has || e.code !== 'denied' || this.extQ2 === true) throw e;
      const b2 = { ...body }; for (const k of Q2) delete b2[k];
      const r = await this.putExt(path, b2, 'extQ', ['f', 'c', 'h']);
      this.extQ2 = false; this.note('extQ2 off');
      return r;
    }
  }
  // 新しい欄(着せ替え f・c・h、累計 uz・g)を付けて書く。ルールが出る前(断られた)は外して書き直し、この起動の間は付けない(ranking.js と同じ考え)
  async putExt(path, body, flag, keys) {
    const has = keys.some((k) => k in body);
    try { const r = await this.net.req(path, 'PUT', body); if (has) this[flag] = true; return r; }
    catch (e) {
      if (!has || e.code !== 'denied' || this[flag] === true) throw e;
      const b2 = { ...body }; for (const k of keys) delete b2[k];
      const r = await this.net.req(path, 'PUT', b2);   // 12/1 夜 外しても断られたら欄のせいではない(覚えずに投げる。前はここで欄を止め、その起動のランキングが全部断られていた)
      this[flag] = false; this.note(flag + ' off');
      return r;
    }
  }
  async searchTick(me, P, want) {
    const now = this.net.now();
    if (Date.now() - me.lastHb > HB_MS) { await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, me.lock ? me.lock.mid : '', me.j)); me.lastHb = Date.now(); }
    const Q = (await this.net.req('q', 'GET', undefined, `&orderBy="t"&startAt=${Math.floor(now - STALE_MS * 3)}`).catch(async (e) => (e.status === 400 ? this.net.req('q', 'GET') : null))) || {};
    if (this.state !== 'search') return true;
    const L = [];
    for (const [u, e] of Object.entries(Q)) {
      if (!e || u === me.uid) continue;
      if (typeof e.t === 'number' && now - e.t > STALE_MS) { this.net.req(`q/${u}`, 'DELETE').catch(() => {}); continue; }   // 古い行は誰でも消せる(ルール)
      if (e.d !== P.day || !(now - e.t < FRESH_MS)) continue;
      if ((me.ex.get(u) || 0) > Date.now()) continue;
      if (!qVerOk(e) || (e.m && midVer(e.m) !== VS_VER)) continue;   // 12/2 同じ版(打球の作り方が同じ)の人とだけ組む
      L.push({ uid: u, ...e });
    }
    { const F = this.mon.filterQ(L.slice(), me.uid); L.length = 0; L.push(...F); }   // 12/2 夜 挑戦状・部屋の人は決まった相手とだけ。ほかの人は指名・部屋の行と組まない
    // 組みかけの相手を確かめる
    if (me.lock) {
      const pe = L.find((x) => x.uid === me.lock.uid);
      if (pe && pe.m === me.lock.mid) { await this.matched(me, pe, P); return true; }
      // 相手も自分を選んで別の id を書いた: 小さい方の id にそろえる
      if (pe && pe.m && pe.m.includes(me.uid) && pe.m < me.lock.mid) { me.lock.mid = pe.m; await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, me.lock.mid, me.j)); me.lastHb = Date.now(); return false; }
      if (!pe || (pe.m && !pe.m.includes(me.uid)) || Date.now() - me.lock.at > 5000) {
        me.ex.set(me.lock.uid, Date.now() + 10000); me.lock = null;
        await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, '', me.j)); me.lastHb = Date.now();
      }
      return false;
    }
    // 自分を選んでくれた人がいれば、その id で組む
    const inc = L.filter((x) => x.m && x.m.split('_').slice(0, 2).includes(me.uid)).sort((a, b) => (a.m < b.m ? -1 : 1))[0];
    let partner = inc || null, mid = inc ? inc.m : null;
    const pri = !partner ? this.mon.priority(L, me.uid) : null;   // 12/2 夜 自分あての挑戦状は先に組む
    if (pri) { partner = pri; const [lo, hi] = [me.uid, pri.uid].sort(); mid = `${lo}_${hi}_${Math.floor(now / 1000).toString(36)}v${VS_VER}`; }
    if (!partner) {
      // まだ組んでいない人を uid の順に並べて 2 人ずつ(だれの画面でも同じ組み方)
      const U = [me.uid, ...L.filter((x) => !x.m).map((x) => x.uid)].sort();
      const k = U.indexOf(me.uid), pu = k % 2 === 0 ? U[k + 1] : U[k - 1];
      if (pu) { partner = L.find((x) => x.uid === pu); const [lo, hi] = [me.uid, pu].sort(); mid = `${lo}_${hi}_${Math.floor(now / 1000).toString(36)}v${VS_VER}`; }   // 12/2 末尾に版(v2)
    }
    if (partner && mid) {
      me.lock = { uid: partner.uid, mid, at: Date.now() };
      await this.putQ(`q/${me.uid}`, this.qBody(P.day, want, mid, me.j)); me.lastHb = Date.now();
      this.note('lock ' + mid);
      if (inc) { await this.matched(me, partner, P); return true; }
    }
    return false;
  }
  async leaveQueue() { const q = this.q; this.q = null; if (q && q.uid) { try { await this.net.req(`q/${q.uid}`, 'DELETE'); } catch (e) { /* 60 秒で古い行になる */ } } }
  cancelSearch() { this.sid = (this.sid || 0) + 1; this.state = 'menu'; this.mon.pairEnd(); this.leaveQueue(); this.renderMenu(); }
  async matched(me, pe, P) {
    const mid = me.lock.mid, [lo] = [me.uid, pe.uid].sort();
    const wa = lo === me.uid ? (this.rec.want || 'any') : pe.p, wb = lo === me.uid ? pe.p : (this.rec.want || 'any');
    this.note('matched ' + mid); this.mon.pairEnd();
    // 待ち行列の行はすぐ消さない(相手がこちらの m を読んで組めるように 6 秒残す。心拍は止まる)
    const q = this.q; this.q = null; if (q && q.uid) setTimeout(() => this.net.req(`q/${q.uid}`, 'DELETE').catch(() => {}), 6000);
    this.begin({ mid, bot: false, me: me.uid, opp: { uid: pe.uid, n: this.oppShown(pe.uid, this.cleanOpp(pe.n)), raw: this.cleanOpp(pe.n), p: pe.p, cos: Ugc.isHidden(pe.uid) ? {} : cosOf(pe) }, pos: pickPos(mid, wa, wb), park: P });
  }
  cleanOpp(n) { try { const c = window.__online && window.__online.cleanName; if (c) return c(n); } catch (e) { /* */ } return String(n || '').replace(/[<>&"'`]/g, '').slice(0, 8) || '相手'; }
  startBot() {
    const P = vsParkOf(this.net.now()), mid = `bot_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
    const bw = [...POS7, 'any'][Math.floor(Math.random() * 8)];
    this.begin({ mid, bot: true, me: 'me', opp: { uid: 'bot', n: 'ボット', p: bw }, pos: pickPos(mid, this.rec.want || 'any', bw), park: P });
  }

  // ------------------------------------------------ 対戦
  begin(o) {
    const A = this.app, ui = this.ui;
    const ord = [1, 2, 3, 4, 5, 6, 7, 8, 9], ro = mulberry(hash32('order:' + o.mid)); for (let k = 8; k > 0; k--) { const j = Math.floor(ro() * (k + 1)); [ord[k], ord[j]] = [ord[j], ord[k]]; }   // 攻める側の打順(背番号。2 人で同じ)
    this.m = { ...o, scenes: scenesOf(o.mid, o.pos), order: ord, plan: [], i: 0, cur: null, balls: [], my: [], myU: [], opp: { ...o.opp, r: '', u: [], i: -1, t: 0, z: null, joined: false }, readyAt: Date.now(), doneAt: [], t0: Date.now(), ended: false };
    this.m.startAt = this.startAtOf(this.m);   // 12/1 2 人そろって 1 球目を始める時刻(VS の札はこの時刻まで)
    this.state = 'match';
    window.__vsQuiet = true;   // 12/1 持ち主「勝ち越し!とか出て変な感じ」: 対戦の間は試合の点差の演出・実況を出さない(hype.js・commentary.js が見る。終わりは hudHide で下ろす)
    { const fx0 = document.getElementById('vsFx'); if (fx0) fx0.remove(); clearTimeout(this._fxT); }   // 前の勝ちの演出が残っていたら消す
    if (!o.bot) LS.set(LIVE_KEY, { mid: o.mid, me: o.me, opp: o.opp.uid, pos: o.pos, bot: false, t: Date.now() });
    this.hideScreen();
    this.renderHud();
    this.starting = true;
    try { ui.hideAll(); } catch (e) { /* */ }
    A.startMode({ ...(ui.sel || {}), mode: 'game', pos: o.pos, count: BALLS, time: o.park.time, stadium: A.ui.app.stadium });   // 12/1 夜 ノック → 試合のモード
    if (this.starting) { this.starting = false; this.onBegin(this.d); }
    this.intro(o.bot ? 'VS ボット' : `VS ${o.opp.n}`, POS_L[o.pos] + (o.bot ? '・相手が見つからなかったので' : ''), this.m);
    this.warmShaders(this.m);
    if (!o.bot) this.oppInfo(this.m);
    if (!o.bot) { this.pushMine(); this.pollT = setInterval(() => this.poll(), POLL_MS); }
    this.note('begin ' + o.mid + ' ' + o.pos);
    this.m.scenes.forEach((sc) => this.note(`scene ${sc.i} ${sc.k} ${sceneText(sc).replace(/ /g, '_')} ${sc.cat} ${sc.band}`));
  }
  // 12/1 15:00 持ち主「守備時画面がくがく」: 守備の途中で初めて出る物(隠してある選手の形の切り替え・道具など)のシェーダーを、その場で作って 1 こまが 0.1〜0.3 秒止まっていた
  //   (始める時の絵の準備 main.js の modeWarm は、見えている物だけを作る)。対戦は 5 球しかないので毎回それに当たる。VS の札が出ている待ちの間(4.5〜9 秒)に、
  //   隠れている物も含めて main.js の絵の準備(compileSliced)で先に作る。打球・判定・始まる時刻は変えない。?vsnowarm=1 で前の形
  warmShaders(M) {
    const A = this.app; if (!A || !A.warmObjs || params.has('vsnowarm')) return;
    const go = (n) => {
      if (this.m !== M || M.ended) return;
      const ls = document.getElementById('loadScreen');
      if ((A.warming || (ls && !ls.classList.contains('hide'))) && n < 40) { setTimeout(() => go(n + 1), 150); return; }   // 始める時の絵の準備が済んでから
      try {
        const objs = []; A.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) objs.push(o); });
        const t0 = performance.now();
        const n = this.warmFade(A);
        Promise.resolve(A.warmObjs(objs)).then(() => this.note(`warm ${objs.length} fade${n} ${Math.round(performance.now() - t0)}ms`), () => {});
      } catch (e) { this.note('warm ' + e.message); }
    };
    setTimeout(() => go(0), 300);
  }
  // カメラのすぐ近くの選手は透かす(athletes.js の _fadeNear が材質を transparent に替える)。その透明の描き方(両面の材質は裏・表の 2 つ)を、
  //   守備の途中で初めて作っていたのが止まりの元の 1 つ(走者・打者・塁審のそばを通る遊撃・二塁などで毎回)。札の間に、選手の材質を 1 こまの中だけ透明にして作り、すぐ戻す
  warmFade(A) {
    const R = A.renderer, T = A.THREE, cam = A.camera, sc = A.scene; if (!R || !T || !cam || !sc) return 0;
    const list = [], mats = new Set();
    sc.traverse((o) => { if (o.isSkinnedMesh && o.material) { list.push(o); for (const m of [].concat(o.material)) if (m && !m.transparent) mats.add(m); } });
    if (!mats.size) return 0;
    const post = A.gfx && A.gfx.info && A.gfx.info().post, rt = post ? new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType }) : null, prev = R.getRenderTarget();
    for (const m of mats) { m.transparent = true; m.needsUpdate = true; }
    try { R.setRenderTarget(rt); R.compile({ traverse: (cb) => { for (const o of list) cb(o); }, traverseVisible: () => {} }, cam, sc); }
    catch (e) { this.note('warmFade ' + e.message); }
    finally { for (const m of mats) { m.transparent = false; m.needsUpdate = true; } R.setRenderTarget(prev); if (rt) rt.dispose(); }
    return mats.size;
  }
  onBegin(d) {
    if (!d) return;
    // 全員同じ能力・道具なし(ノックの標準の野手)
    d.throwMod = null; d.cpuArmK = null; d.diveK = 1; d.startK = 0;
  }
  // 12/1 深夜 持ち主「対戦相手とマッチングしたら相手の情報(戦績)とか見れるように」: VS の札に 2 人の札(着せ替えの枠・ユニフォームの色・称号)と相手の戦績。
  //   戦績は r/{相手} を読んで後から入れる(待たない。札の時間は前と同じ 1.7 秒、読めたのが遅い時だけ少し延ばす。最長 2.4 秒)
  // 12/1 昼 持ち主「マッチングしたら相手の勝敗とか連勝とか映って一呼吸おいて 見れる感じで」「相手の通算対戦成績とかをちょっと見れる時間増やしてねって意味」:
  //   VS の札は 2 人とも同じ時刻まで出す(対戦の id の時刻 + 8 秒 = サーバーの時刻。組めた時の差を引いて、ふつう 5〜7 秒)。札には「あと○秒で開始」。
  //   2 人の札を並べて、名前・通算(○勝○敗○分)・勝率・今の連勝・勝ち越し・累計UZR・順位(勝ち越しランキングの上位 100 の中なら)を見比べる。
  //   相手の札は 0.7 秒でめくれて数字が数え上がる。押して飛ばすのは無し(2 人が同じ時刻に始まるように)。押すと音の台は戻る(音)。
  //   読み込みの画面(準備中…)が出ている間は札を出さずに待つ(前は裏に隠れて見えなかった)。1 球目は M.startAt まで投げない
  startAtOf(M) {
    const now = Date.now();
    let t = now + INTRO_MS;
    if (M && !M.bot && M.mid) { const sec = midSec(M.mid); /* 12/2 版の印(v2)を外して読む */ if (Number.isFinite(sec) && sec > 0) t = sec * 1000 + VS_LEAD_MS - (this.net.off || 0); }
    return Math.max(now + INTRO_MIN_MS, Math.min(now + INTRO_MAX_MS, t));
  }
  recRows(O, me) {
    const n = (to, f) => `<i data-to="${to}"${f ? ` data-f="${f}"` : ''}>${f === 'uz' ? uzTxt(0) : f === 'p' ? '.000' : f === 's' ? '0' : 0}</i>`;
    const g = O.w + O.l, pct = g ? Math.round((O.w / g) * 1000) : null;
    const dg = String(Math.abs(O.w | 0)).length + String(Math.abs(O.l | 0)).length + String(Math.abs(O.d | 0)).length;   // 12/2 持ち主「2桁や3桁になるとはみ出る」: 3つの数の桁数の合計で字の大きさを決める(versus.css の dg5〜dg9)
    return `<div class="vsRecBig dg${Math.min(9, Math.max(3, dg))}"><span>${n(O.w)}<small>勝</small></span><span>${n(O.l)}<small>敗</small></span><span>${n(O.d)}<small>分</small></span></div>`
      + `<dl class="vsRecRows"><dt>勝率</dt><dd>${pct != null ? n(pct, 'p') : '-'}</dd>`
      + `<dt>連勝</dt><dd class="${O.k >= 2 ? 'hot' : ''}">${O.k != null ? (O.k > 0 ? `${n(O.k)}<small>連勝中</small>` : '0') : '-'}</dd>`
      + `<dt>勝ち越し</dt><dd class="${O.s > 0 ? 'pos' : O.s < 0 ? 'neg' : ''}">${n(O.s, 's')}</dd>`
      + `<dt>累計UZR</dt><dd class="${O.uz > 0 ? 'pos' : O.uz < 0 ? 'neg' : ''}">${O.uz != null ? n(O.uz, 'uz') : '-'}</dd>`
      + `<dt>順位</dt><dd class="rk${me ? ' me' : ''}">${O.rank ? `${n(O.rank)}<small>位</small>` : '-'}</dd></dl>`;
  }
  myRecO() { const R = this.rec; return { w: R.w, l: R.l, d: R.d, s: R.w - R.l, k: R.ks || 0, uz: R.ug ? (R.uz || 0) : null, rank: this._myRank || null }; }
  intro(a, b, M) {
    const el = this.introEl; if (!el) return;
    if (!this._introGuard) {   // 札を押しても下の守備の操作に渡さない(飛ばすのは無し)
      this._introGuard = true;
      for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, (e) => { if (el.classList.contains('show')) e.stopPropagation(); }, { passive: true });
      el.addEventListener('click', (e) => { const g = e.target.closest('.vsmTopGl'); if (g && el.classList.contains('show')) { e.stopPropagation(); this.mon.topGlTap(g); return; }   // 12/5 monet1213
        const c = e.target.closest('.vsCard.op[data-prof]'); const M = this.m; if (c && M && !M.bot && M.opp && el.classList.contains('show')) { e.stopPropagation(); this.openOppProf(M.opp.uid, M.opp.raw || M.opp.n, M.opp.rec ? { ...M.opp.rec } : null, M.opp.cos, 'opp'); } });   // 12/2 相手の札を押すとプロフィール
    }
    const card = (who, nm, cos, inner, me) => {
      const L = cosLook(cos), u = L.uni ? L.uni.split(',') : null;
      return `<div class="vsCard ${L.cls || 'plain'}${me ? ' me' : ' op'}"${!me && M && !M.bot ? ' data-prof="1" role="button" aria-label="相手のプロフィール"' : ''}${u ? ` style="--uni:${u[0]};--uni2:${u[1] || u[0]}"` : ''}>`
        + `${L.ttl ? `<em class="vsTtl ${L.tc}">${esc(L.ttl)}</em>` : ''}<small>${esc(who)}</small><b>${u ? '<span class="vsUni"></span>' : ''}${L.crown ? CROWN : ''}${esc(nm)}${this.mon.glChip(cos)}</b>${!me && M ? this.mon.topGlHtml(M) : ''}${inner}</div>`;   // 12/5 monet1213 相手が上位100人のグラブなら小さく
    };
    let cards = '';
    if (M) {
      const mine = `<div class="vsMine">${this.recRows(this.myRecO(), true)}</div>`;
      const opp = `<div class="vsFlip"><div class="vsBack"><i>?</i><span class="st">${M.bot ? '' : '戦績を読んでいます…'}</span></div><div class="vsFront"></div></div>`;
      cards = `<div class="vsCards">${card('あなた', this.name(), myCos(true), mine, true)}${card('相手', M.opp.n, M.bot ? {} : M.opp.cos, opp, false)}</div>`;
    }
    const startAt = (M && M.startAt) || Date.now() + INTRO_MS;
    el.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>${cards}<div class="vsCnt">あと <b>${Math.max(0, Math.ceil((startAt - Date.now()) / 1000))}</b> 秒で開始</div>`
      + `<small class="vsSkip${this.soundOk() ? ' hide' : ''}">画面を押すと音が出ます</small>`;
    el.classList.remove('show', 'flip');
    if (M) this.mon.introFx(el, myCos(true), M.bot ? {} : M.opp.cos);   // 12/2 夜 上位の登場の見せ方(相手の分も)
    clearTimeout(this._introT); clearTimeout(this._flipT); clearTimeout(this._waitT); clearInterval(this._cntT);
    this._iv = { M, ready: !M || !!M.bot, shownAt: 0, flipAt: 0, startAt };
    this._introOn = true; this._introAt = Date.now(); this._introAt0 = Date.now();
    const mineEl = el.querySelector('.vsMine'); if (mineEl) this.countUp(mineEl);
    const go = () => {
      const ls = document.getElementById('loadScreen');
      if (ls && !ls.classList.contains('hide') && ls.offsetWidth > 0 && Date.now() < startAt - 1500) { this._waitT = setTimeout(go, 120); return; }
      if (!this._introOn) return;
      el.classList.add('show'); this._introAt = Date.now(); this._iv.shownAt = Date.now();
      this._introT = setTimeout(() => this.hideIntro(), Math.max(0, startAt - Date.now()));
      const cnt = el.querySelector('.vsCnt b');
      this._cntT = setInterval(() => { if (cnt) cnt.textContent = String(Math.max(0, Math.ceil((startAt - Date.now()) / 1000))); }, 200);
      this.tryFlip();
    };
    go();
  }
  introOn() { return !!this._introOn && Date.now() - (this._introAt0 || 0) < 16000; }
  hideIntro() {
    this.prof.closeIf('opp');   // 12/2 札の相手のプロフィールは札と一緒に閉じる(2 人そろって始めるので待たない)
    this._introOn = false; clearTimeout(this._introT); clearTimeout(this._flipT); clearTimeout(this._waitT); clearInterval(this._cntT);
    if (this.introEl) this.introEl.classList.remove('show', 'needTap');
  }
  // 相手の札をめくる(出てから 0.7 秒たっていて、戦績が読めている時)。めくったら数字を 0 から数え上げる
  tryFlip() {
    const v = this._iv, el = this.introEl; if (!v || !el || !v.shownAt || v.flipAt || !v.ready) return;
    const wait = 700 - (Date.now() - v.shownAt);
    if (wait > 0) { clearTimeout(this._flipT); this._flipT = setTimeout(() => this.tryFlip(), wait); return; }
    v.flipAt = Date.now();
    const M = v.M, fr = el.querySelector('.vsCard.op .vsFront'); if (!fr) return;
    const O = M && M.opp && M.opp.rec;
    if (M && M.bot) fr.innerHTML = '<span class="st">平均的な腕前</span><span class="st sm">戦績はありません</span>';
    else if (!O || O.w + O.l + O.d === 0) fr.innerHTML = '<span class="st">初めての対戦</span><span class="st sm">戦績はまだありません</span>';
    else fr.innerHTML = this.recRows(O, false);
    // 自分の順位(相手の戦績と一緒に読んだ上位 100 から)
    const mr = el.querySelector('.vsCard.me dd.rk'); if (mr && this._myRank) mr.innerHTML = `${this._myRank}<small>位</small>`;
    el.classList.add('flip');
    this.countUp(fr);
  }
  countUp(root) {
    const els = [...root.querySelectorAll('[data-to]')]; if (!els.length) return;
    // 12/3 持ち主「マッチングした際の戦績ですけど3桁以上スマホ画面でもはみ出ないように」: 数え上げる前に、最後の数字を入れた形で札の幅に収まるまで字を縮める(fitRec)
    const fin = (x) => { const to = +x.dataset.to, fm = x.dataset.f; return fm === 'uz' ? uzTxt(to) : fm === 's' ? `${to > 0 ? '+' : ''}${to}` : fm === 'p' ? (to >= 1000 ? '1.000' : '.' + String(to).padStart(3, '0')) : String(to); };
    for (const x of els) x.textContent = fin(x);
    fitRec(root);
    const t0 = performance.now(), D = 900;
    const step = () => {
      const f = Math.min(1, (performance.now() - t0) / D), e = 1 - Math.pow(1 - f, 3);
      for (const x of els) {
        const to = +x.dataset.to, v = Math.round(to * e), fm = x.dataset.f;
        x.textContent = fm === 'uz' ? uzTxt(v) : fm === 's' ? `${v > 0 ? '+' : ''}${v}` : fm === 'p' ? (v >= 1000 ? '1.000' : '.' + String(v).padStart(3, '0')) : String(v);
      }
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // 相手の戦績(r/{相手})と順位(勝ち越しの上位 100 の中なら)。1.5 秒で読めなければ「初めての対戦」とだけ出す
  async oppInfo(M) {
    const to = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw Object.assign(new Error('slow'), { code: 'slow' }); })]);
    const [r1, r2] = await Promise.allSettled([to(this.net.req(`r/${M.opp.uid}`, 'GET'), 1500), to(this.net.req('r', 'GET', undefined, '&orderBy="s"&limitToLast=100'), 1500)]);
    if (this.m !== M) return;
    const j = r1.status === 'fulfilled' && r1.value && typeof r1.value === 'object' ? r1.value : null;
    let rank = null;
    if (j && r2.status === 'fulfilled' && r2.value) {
      const rows = Object.entries(r2.value).map(([uid, e]) => ({ uid, ...e })).filter((e) => e && Number.isFinite(+e.s)).sort((a, b) => b.s - a.s || b.w - a.w || a.l - b.l);
      const k = rows.findIndex((e) => e.uid === M.opp.uid); if (k >= 0) rank = k + 1;
      const mk = rows.findIndex((e) => e.uid === this.net.uid()); this._myRank = mk >= 0 ? mk + 1 : null;   // 12/1 自分の順位も札に
    }
    M.opp.rec = j ? { w: +j.w || 0, l: +j.l || 0, d: +j.d || 0, s: +j.s || 0, uz: Number.isFinite(+j.uz) ? +j.uz : null, g: +j.g || 0, k: Number.isFinite(+j.k) ? +j.k : null, rank } : null;
    if (j && !Object.keys(M.opp.cos || {}).length && !Ugc.isHidden(M.opp.uid)) M.opp.cos = cosOf(j);   // 待ち行列に着せ替えが無かった時(ルールが出る前)はランキングの行から
    this.note('opp rec ' + JSON.stringify(M.opp.rec));
    const el = this.introEl, v = this._iv; if (!el || !v || v.M !== M) return;
    const cd = el.querySelector('.vsCard.op'), L = cosLook(M.opp.cos);
    if (cd && L.cls && !cd.classList.contains('bpFr')) { cd.className = 'vsCard op ' + L.cls; if (L.ttl && !cd.querySelector('.vsTtl')) cd.insertAdjacentHTML('afterbegin', `<em class="vsTtl ${L.tc}">${esc(L.ttl)}</em>`); }
    v.ready = true; this.tryFlip();
  }
  canStart(i) {
    const M = this.m; if (M.bot) return true;
    const O = M.opp;
    if (O.z && O.z.o === 'q') return true;
    if (i === 0) return O.joined || Date.now() - M.readyAt > WAIT_MS;
    return O.r.length >= i || Date.now() - (M.doneAt[i - 1] || 0) > WAIT_MS;
  }
  // 12/1 夜 次の場面(defense.js の next から毎こま呼ばれる。d.wait = -1 で次のこまにまた来る)
  //  1. 場面を置く(回・点差・アウト・走者・カウント・打者の左右。走者のリードは場面の種から)
  //  2. 打球を決める(候補を 1 こまに 14 ms まで確かめる)
  //  3. 2 人とも前の球を終えたら(相手は 8 秒まで待つ)投げる。1 つ目は VS の札が 1.2 秒出てから
  nextScene(d) {
    const M = this.m;
    d.wait = -1;
    if (M.ended) { d.wait = 0.3; return; }
    if (M.i >= BALLS) { d.wait = 0.2; this.finish(); return; }
    const i = M.i;
    if (!M.cur || M.cur.i !== i) { this.setupScene(d, i); M.cur = { i, t0: Date.now(), it: this.planScene(d, i), started: false }; }
    const c = M.cur;
    if (c.started) { d.wait = 0.3; return; }
    if (c.it) {
      const t0 = performance.now(); let r;
      do { r = c.it.next(); } while (!r.done && performance.now() - t0 < PLAN_MS);
      if (!r.done) return;
      c.it = null;
    }
    if (!this.canStart(i)) {
      if (i === 0 && !M.bot && !M.opp.joined && Date.now() - M.readyAt > WAIT_MS) { this.abortNoShow(); return; }
      if (i > 0) this.waitBox(true, i);   // 12/1 持ち主「自分が先に処理終わった際は 相手の処理を待っています みたいな感じで」
      d.wait = 0.1; return;   // 0.1 秒ごとに見る
    }
    if (i === 0 && !M.bot && !M.opp.joined) { this.abortNoShow(); return; }
    if (i === 0 && (this.introOn() || Date.now() < (M.startAt || 0))) return;   // 12/1 VS の札が消えるまで(2 人そろって M.startAt)投げない
    if (i === 0 && !this.soundLoaded() && Date.now() - M.readyAt < 6000) return;   // 12/1 音の読み込み(読み直した後)が済むまで投げない(最長 6 秒)
    this.startScene(d, i);
  }
  setupScene(d, i) {
    const M = this.m, sc = M.scenes[i], g = d.g;
    Object.assign(g, { inning: sc.inn, half: 'top', score: { them: sc.them, us: sc.us }, outs: sc.outs, bases: sc.bases.slice(), balls: sc.b, strikes: sc.s, hand: sc.hand, over: false, result: null, pa: sc.pa, numSnap: null, awayOrder: M.order.slice() });
    d.contPA = false; d._sitKey = null;
    d.rng = mulberry(hash32(`run:${M.mid}:${i}`));   // 走者のリード・積極さは場面の種から(2 人で同じ)
    d.applyAlignment(); d.snapHome(); d.layRunners();
    this.note(`runners ${i} ${(d.runners || []).map((r) => `${r.base}:${r.num}:${f1(r.lead0)}:${Math.round(r.aggr * 100)}:${f1(r.vmax)}`).join(' ') || '-'} align=${(d.align && d.align.tags || []).join('/') || '-'}`);
    this.renderHud();
  }
  // その場面の打球の候補を作って確かめる(startPlay の手前まで。打球の道筋は候補の種と場面だけで決まる)
  probe(d, sc, seed, want, lab, nb, edgeN) {
    d.rng = mulberry(seed); d._lastKinds = []; d._lastLabels = [];
    let vb = null; d._vbOpt = { vs: true, lab: lab || null, nb: !!nb, edgeN: !!edgeN };   // 12/5 mikata1205 edgeN: ふつうの難しさ(走って 1〜3 m 余る)の打球を作る   // 12/2 深夜 nb: 新しい種類(献立が名指しした時だけ)   // 12/2 対戦だけの種類・打ち方の名前でしぼる(defense.js の varietyBall)
    try { vb = d.varietyBall(sc.cat, want); } finally { d._vbOpt = null; }
    if (!vb || !vb.make) return null;
    const sr = d._randEV; d._randEV = true;
    let batted = null; try { batted = vb.make(d.contactPoint()); } finally { d._randEV = sr; }
    const o = { batted }; let p = 0.5;
    try { if (this.K && this.K.outProb) p = this.K.outProb(d, o); } catch (e) { /* */ }
    const fo = fairOf(batted && batted.path, batted && batted.type);   // 12/2 ファウルのゴロ(線の外へ転がる)は使わない
    // 12/5 human1205 持ち主「人間の反応だと到底取れない打球が結構飛んでくる」: 人が 0.45 秒(defense.js の HUMAN_RT)で動き出して 走る・飛び込む・跳ぶ で届く余り(m。defense.js の humanMargin)。0 未満は選ばない(planScene)
    let hm = null; try { if (!HUMAN_OFF && d.humanMargin && batted && batted.path) hm = Math.round(d.humanMargin(batted.path) * 100) / 100; } catch (e) { /* */ }
    // 12/5 mikata1205 持ち主「見方が処理してしまう打球とか絡む打球とかは極力なくしてください」: 味方(CPU)が先に・同じころに届く打球(defense.js の mateClash)は選ばない(planScene)
    let mk = false; try { if (!MIKATA_OFF && d.mateClash && batted && batted.path) { const q = d.mateClash(batted.path); mk = !!(q && q.clash); } } catch (e) { /* */ }
    // 12/5 mikata1205 持ち主「ちょっと難しいギリギリの打球がそこそこ 難易度高めが丁度いい」: 人(反応 0.4 秒)が走るだけで届く余り(m)で分ける。G ギリギリ(1 m 未満・飛び込み・跳ぶ)・N ふつう(1〜3 m)・E 楽(3 m 以上)
    let dc = null; try { if (!MIKATA_OFF && d.humanRun && batted && batted.path) { const r = d.humanRun(batted.path, 0.4); dc = r < 1 ? (hm != null && hm < 0.42 ? 'T' : 'G') : r < 3 ? 'N' : 'E'; } } catch (e) { /* */ }   // T: ギリギリの中でも、反応 0.5 秒の人は届かないほど際どい物(余り 0.42 m 未満)
    return { seed, want, hm, mk, dc, p: Math.round(p * 1000) / 1000, dpR: o._carDpR != null ? o._carDpR : null, kb: vb.label || '', kind: vb.kind || '', type: vb.type, L: vb.L, star: vb.star, make: vb.make, foulG: fo.foul && fo.ground, foul: vb.kind === 'foul' || NO_CHANCE.test(vb.label || '') || (fo.foul && fo.ground) };
  }
  * planScene(d, i) {
    const M = this.m, sc = M.scenes[i], t0 = performance.now();
    // 12/2 献立の種類(menuOf)を先に試し(候補 4 つ、外野は 6 つ)、帯に入らない・ファウルのゴロしか無い時は前の決め方(場面の型と帯)を 2 つ、それでも無ければ何でも(j 99〜)
    if (!M.menu) M.menu = menuOf(M.mid, M.pos, M.scenes);
    const it = M.menu[i] || null, bandK = it ? it.band : sc.band;
    const W = (WANTS[sc.cat === 'grounder' ? 'ground' : sc.cat === 'liner' ? 'liner' : 'fly'] || WANTS.fly)[sc.band] || WANTS.fly.M;
    const w0 = hash32(`want:${M.mid}:${i}`) % W.length;
    let pick = null, best = null, bestD = 1e9, tries = 0, pmax = 0;
    // 12/5 mikata1205 難しさの配分(持ち主「難易度高めが丁度いい」): 場面ごとに狙う難しさを種から決める(2 人で同じ)。ギリギリ 6 割・ふつう 2 割強・楽 2 割弱。
    //   合わない物は帯からの離れに足して、合う物を先に選ぶ(届かない・味方が絡む物を外すのは前のまま)
    const wc = MIKATA_OFF ? null : wantClass(M.mid, i), gT = (x) => (x === 'T' ? 'G' : x), cpen = (c) => !wc || !c.dc || c.dc === wc || /フェンス直撃/.test(c.kb || '') ? 0 : gT(c.dc) === gT(wc) ? 0.3 : gT(wc) === 'G' ? (c.dc === 'N' ? 0.6 : 0.9) : wc === 'N' ? 0.6 : (c.dc === 'N' ? 0.4 : 0.7);   // ギリギリの中の際どさ違い(T と G)は小さく
    const cmax = OFS.includes(M.pos) ? CAND_MAX + 2 : CAND_MAX;   // 外野は帯に入る打球が少ないので候補を 2 つ多く
    const cm2 = it && it.tier === 'H' ? cmax + 4 : cmax;   // 12/2 深夜 難しい枠は候補を 4 つ多く試す(際どい物・飛び込み・跳ぶ物が出るまで)
    const jmax = it ? cm2 + 2 : cm2;
    for (let j = 0; j < jmax && !pick; j++) {
      if (j > 0) yield;
      if (this.m !== M) return;
      let c = null; tries++;
      const mine = it && j < cm2, bk = mine ? bandK : sc.band, band = BANDS[bk] || BANDS.M;
      if (it && !mine && bestD < 1) break;   // 献立の種類で守れる物があれば前の決め方は試さない
      const tp = performance.now();
      try { c = mine ? this.probe(d, { ...sc, cat: it.cat }, candSeed(M.mid, i, j), it.want, it.lab, it.nb) : this.probe(d, sc, candSeed(M.mid, i, j), W[(w0 + j) % W.length]); } catch (e) { this.note('probe ' + e.message); }
      pmax = Math.max(pmax, performance.now() - tp);
      if (c) this.note(`cand ${i} ${j} ${mine ? it.id : '-'} ${c.want} ${c.kind} ${c.p}${c.foul ? (c.foulG ? ' foulG' : ' foul') : ''}`);
      if (!c || (c.foul && !(mine && it.foulOk && c.kind === 'foul' && !c.foulG && it.lab.test(c.kb)))) continue;   // 12/2 深夜 壁際のファウルフライ(nbFoulF)だけは使う
      if (mine && it.nb && !it.lab.test(c.kb)) continue;   // 新しい種類が作れなかった(別の打球に替わった)時は使わない
      const hOk = c.hm == null || c.hm >= 0 || !!(mine && it.anyP);   // 12/5 human1205: 人が届く打球(フェンス直撃は捕れない作りなので問わない)
      c.j = j; c.item = mine ? it.id : ''; c.bk = bk;
      // 帯からの離れ。0.3 未満(普通の野手でもまず捕れない)は帯に一番近くても選ばない(ほかに無い時だけ)。前の場面と同じ打ち方は少し避ける。
      // 12/2 帯 C(前に落ちそうな当たり)は飛び込む物と献立の前の当たり・外野の前のゴロ(捕って本塁・三塁で刺すかの判断)を帯の中と見る。
      //   (抜ける当たり through は誰も捕れないので帯の中と見ない)。献立の種類から外れた物(前の決め方)は、献立の物が全部ファウルのゴロ・0.3 未満の時だけ使う(+1)
      const dist = ((bk === 'C' && (c.kind === 'dive' || (mine && c.kind !== 'through'))) || (mine && it.dv && c.kind === 'dive') || (mine && it.tier === 'H' && (c.kind === 'dive' || c.kind === 'jump')) ? (M.plan.some((x) => x && x.kb === c.kb) ? 0.05 : 0) : (c.p < band[0] ? band[0] - c.p : c.p > band[1] ? c.p - band[1] : 0) + (M.plan.some((x) => x && x.kb === c.kb) ? 0.05 : 0) + (c.p < 0.3 ? 1 : 0) + (it && !mine ? 1 : 0)) + (hOk ? 0 : 2 - Math.max(-1, c.hm) * 0.1) + (c.mk ? 2 : 0) + cpen(c);   // 12/5 mikata1205: 味方が絡む物も、帯に入っても選ばない(ほかに無い時だけ)。難しさが狙いと違う物は離れを足す   // 12/5 人が届かない物は帯に入っても選ばない(ほかに無い時は、届かない幅の小さい物)
      if (mine && it.nb) { if (it.anyP || dist === 0) pick = c; continue; }   // 12/2 深夜 新しい種類は際どい帯(G)に入った物だけ(フェンス直撃は捕れないので p は問わない)。無ければ前の決め方へ
      if (dist === 0) pick = c; else if (dist < bestD) { bestD = dist; best = c; }
    }
    // 12/2 深夜 難しい枠で際どい物が出なかった時は、飛び込み・跳べば届く打球を名指しして 4 つまで試す(献立の型より難しさを先に守る)
    for (let j = 60; it && it.tier === 'H' && !pick && (!wc || wc === 'G' || wc === 'T') && j < 64; j++) {   // 12/5 mikata1205 狙いがふつう・楽の場面は、下の狙いの難しさの物を先に
      yield;
      if (this.m !== M) return;
      const of = OFS.includes(M.pos), wh = of ? (j % 2 ? 'jump' : 'dive') : (j % 2 && it.cat !== 'grounder' ? 'jump' : 'dive');
      let c = null; try { c = this.probe(d, { ...sc, cat: it.cat }, candSeed(M.mid, i, j), wh); } catch (e) { this.note('probe ' + e.message); }
      tries++;
      if (c) this.note(`cand ${i} ${j} hard ${wh} ${c.kind} ${c.p}${c.foul ? ' foul' : ''}`);
      if (c && !c.foul && (c.hm == null || c.hm >= 0) && !c.mk && (c.kind === 'dive' || c.kind === 'jump' || (c.p >= 0.3 && c.p <= 0.65))) { pick = c; pick.j = j; pick.item = it.id + '+h'; pick.bk = 'G'; }   // 12/5 人が届く物だけ
    }
    // 12/5 mikata1205: 狙いの難しさの物が無かった時は、その難しさになりやすい種類を名指しして 4 つまで試す(届く・味方が絡まない・ファウルでない物だけ)
    for (let j = 70; wc && !pick && j < (wc === 'N' ? 78 : 74); j++) {   // ふつうは作りにくいので 8 つまで
      yield;
      if (this.m !== M) return;
      const cat = it ? it.cat : sc.cat, gnd = cat === 'grounder' || cat === 'bunt', of = OFS.includes(M.pos);
      const WC = { G: of ? ['dive', 'jump', 'dive', 'jump'] : ['dive', 'dive', 'jump', 'dive'], T: of ? ['dive', 'jump', 'dive', 'jump'] : ['dive', 'dive', 'jump', 'dive'], N: ['dive', 'dive', 'dive', 'dive', 'dive', 'dive', 'dive', 'dive'], E: ['easy', 'step', 'easy', 'step'] }[wc];
      let c = null; try { c = this.probe(d, { ...sc, cat: wc === 'N' ? (j % 2 ? cat : null) : cat }, candSeed(M.mid, i, j), WC[j - 70], null, false, wc === 'N'); } catch (e) { this.note('probe ' + e.message); }   // ふつうは飛び込む打球の境目の 1〜3.5 m 手前(edgeN)
      tries++;
      if (c && !c.foul && (c.hm == null || c.hm >= 0) && !c.mk && c.dc === wc && !(j < (wc === 'N' ? 76 : 72) && M.plan.some((x) => x && x.kb === c.kb))) { pick = c; pick.j = j; pick.item = (it ? it.id : '') + '+c';   /* 前の球と同じ打ち方は、最後の 2 つまで避ける */ pick.bk = it ? it.band : sc.band; }
    }
    if (!pick && best && !(best.hm != null && best.hm < 0 && !(it && it.anyP)) && !best.mk) pick = best;   // 12/5 mikata1205 味方が絡む物も、下の何でもから探す   // 12/5 一番近い物も人が届かない時は、下の何でもから届く物を探す
    for (let j = 99; !pick && j < 104; j++) {   // 12/2 何でもから選ぶ時もファウルのゴロは使わない(5 本まで。最後は何でも)
      if (j > 99) yield;
      if (this.m !== M) return;
      const c = this.probe(d, { ...sc, cat: null }, candSeed(M.mid, i, j), null);
      if (c && ((!c.foul && (c.hm == null || c.hm >= 0) && !c.mk) || (j === 103 && !best))) { pick = c; pick.j = j; pick.item = ''; pick.bk = sc.band; }   // 12/5 人が届く物から
    }
    if (!pick) pick = best;
    if (this.m !== M) return;
    pick.band = pick.bk || sc.band;
    M.plan[i] = pick;
    this.note(`plan ${i} ${pick.band} ${pick.p} ${pick.j} ${pick.item || '-'} ${pick.want || '-'} ${pick.kb.replace(/ /g, '_')} ${tries}本 ${Math.round(performance.now() - t0)}ms max${Math.round(pmax)}ms`);
  }
  startScene(d, i) {
    this.waitBox(false);
    const M = this.m, pk = M.plan[i];
    M.cur.started = true;
    d.rng = mulberry(hash32(`live:${M.mid}:${i}`));   // 投げてから先の乱数も場面の種から(走者の判断の始めは 2 人で同じ)
    d._lastKinds = []; d._lastLabels = [];
    d.g.scenes = (d.g.scenes || 0) + 1;
    d.applyAlignment();
    d.showSituation();
    d.startPlay({ fielder: d.my, L: pk.L, by: 'bat', type: pk.type, make: pk.make, star: pk.star, kb: pk.kb, kind: pk.kind, sitT: SIT_T, randEV: true });
    if (i === 0) this.note(`first ${Date.now() - M.t0}ms`);
    this.renderHud();
  }
  // 打った瞬間の走者の判断(defense.js の contact が brain.js で決めた物)
  runLog(d, pl) {
    const L = (d.runners || []).map((r) => `${r.base}:${r.half ? 'half' : r.run ? 'go' + r.to : r.returning ? 'back' : r.frozen ? 'freeze' : 'stay'}`);
    this.note(`run ${pl._vs.i} ${L.join(' ') || '-'}`);
  }
  onPlay(d, pl) {
    const M = this.m, c = M.cur, K = this.K;
    let p = 0.5, raw = 0.5, dpR = null, v3 = false, bk = '', foul = false, z = null;
    try {
      if (K && K.outProb) { p = raw = K.outProb(d, pl); dpR = pl._carDpR != null ? pl._carDpR : null; }
      // 12/2 夜 新しい UZR: 箱の基準 p(career.js と同じ。?olduzr3=1 の時は前の形)
      if (K && K.uzrP && K.uzrBucket && K.outProbParts && K.uzrRange3 && !(K.OLDUZR3 && K.OLDUZR3())) {
        const pp = K.outProbParts(d, pl, (OFS.includes(M.pos) && K.UZR_OF_MODEL) || undefined); raw = pp.p;   // 12/3 外野は career.js と同じ見立て(UZR_OF_MODEL)で箱に分ける
        foul = !!(K.foulLand && K.foulLand(pl.batted)); bk = K.uzrBucket(pp, pl.batted && pl.batted.type, foul);   // 12/5 standin1205 1.2.10 から注釈の中に入っていて効いていなかった(箱の基準・ファウル 0.25・捕れず)
        p = K.uzrP(M.pos, bk, raw); v3 = true;
      }
      // 12/5 uzrreal1213 現実の UZR: 打球の形(区域・種類・速さ)と打者の左右・陣形から箱の基準を引く(乱数なし。2 人で同じ)。?olduzr4=1 で前の形
      if (K && K.UR && !(K.OLDUZR4 && K.OLDUZR4()) && pl.batted && pl.batted.path) {
        z = K.UR.baseFor(d, M.pos, pl.batted);   // 12/5 21時 区域は守備位置から見た形(届くまでの余り・時間・向き)
      }
    } catch (e) { console.warn('versus outProb', e); }
    const g = d.g || {};
    let sn = false; try { sn = !!(d.standNoReach && pl.batted && d.standNoReach(pl.batted.path)); } catch (e) { sn = false; }   // 12/5 standin1205 人が届かないスタンドイン
    const b = { p, raw, bk, foul, v3, v4: !!z, z, sn, dpR, r1: !!(g.bases && g.bases[0]), r23: !!(g.bases && (g.bases[1] || g.bases[2])), outs: g.outs || 0, type: pl.batted && pl.batted.type, plan: M.plan && M.plan[c.i] ? M.plan[c.i].p : null, band: M.plan && M.plan[c.i] ? M.plan[c.i].band : '' };
    pl._vs = { i: c.i };
    M.balls[c.i] = b;
    this.note(`ball ${c.i} ${b.type} p=${p.toFixed(3)} raw=${raw.toFixed(3)} ${bk} ${b.band} ${pl.kb || ''}${z ? ` z=${z.key || z.ex || '-'} m=${z.m} pt=${z.pt.toFixed(3)} px=${z.px.toFixed(3)} rv=${z.rv}` : ''}`);
    if (b.plan != null && Math.abs(b.plan - raw) > 0.002) this.note(`plan-diff ${c.i} ${b.plan} ${raw.toFixed(3)}`);   // 献立の見積もりは前の p(raw)のまま(打球の作り方は変えない)
    if (M.bot) this.botBall(c.i, b);
  }
  // ボット: 平均的な野手(普通の野手がアウトにする割合 p の 0.97 倍でアウト。失策 内野 3%・外野 1.5%・併殺は見込みどおり。外野は走者がいれば 15% で補殺)
  botBall(i, b) {
    const M = this.m, of = OFS.includes(M.pos), r = Math.random;
    let code;
    const zc = b.v4 && b.z && b.z.cnt && b.z.rv, u0 = zc ? r() : 0;   // 12/5 uzrreal1213 ボットは箱の平均の野手(自分の位置の割合 px でアウト、残りの全体の割合でほかの野手)
    if (zc && u0 >= b.z.px) code = u0 < b.z.pt ? 'T' : 'H';
    else if (zc || r() < b.p) {   // 12/2 夜 箱の基準 p が平均の野手の実際の割合なので、そのまま(前は見積もり p × 0.97)
      if (r() < (zc ? (of ? 0.005 : 0.008) : of ? 0.015 : 0.03)) code = 'E';
      else if (!of && (zc ? b.z.dp : b.dpR) != null && b.r1 && b.outs < 2 && r() < (zc ? b.z.dp : b.dpR)) code = 'D';
      else if (of && (b.r1 || b.r23) && b.outs < 2 && r() < 0.15) code = 'D';
      else code = b.p < 0.45 && r() < 0.75 ? 'F' : 'O';
    } else code = of && b.r23 && r() < 0.12 ? 'D' : 'H';
    // 出すのは 3〜7 秒後。ファウルで見送った球(自分の結果が「見送り」)はボットも見送り(自分の結果が出るまで待つ。12 秒まで)
    const t0 = Date.now(), at = 3200 + r() * 3500;
    const put = () => {
      if (this.m !== M || M.ended) return;
      if (M.my[i] == null && Date.now() - t0 < 12000) { setTimeout(put, 300); return; }
      const c = M.my[i] === 'N' ? 'N' : code;
      M.opp.r = (M.opp.r + '').padEnd(i, 'N') + c; this.oppShow(i, c); this.renderHud();
    };
    setTimeout(put, at);
  }
  ballDone(d, pl) {
    const M = this.m, i = pl._vs.i;
    const caught = pl.fieldedBy === 'me' && !pl.missed, ek = pl.evalKind, outs = pl.outs || 0, of = OFS.includes(M.pos), lt = pl.lastThrow, mine = !pl.notMine;
    // 12/1 夜 試合の形の記号(career.js の afterPlay と同じ見方): 失策 = 届く所まで来た球を捕れなかった・悪送球・落球。
    //   捕って(拾って)アウトが 1 つ以上 = アウト(内野の 2 つは併殺、外野は自分の送球で刺したら補殺 D)。捕っていなくてほかの野手がアウト = 味方。ほかは安打
    let code;
    if (!caught && M.balls[i] && M.balls[i].sn) code = 'N';   // 12/5 standin1205 持ち主「明らかに捕球できない打球がスタンドインしてUZRが減る」: 人が届かないスタンドイン(本塁打も)は「捕れない打球」(記号 N・UZR 0)
    else if (pl.label === 'ファウル' && !caught) code = M.plan[i] && String(M.plan[i].item || '').split('+')[0] === 'nbFoulF' ? 'H' : 'N';   // 12/5 standin1205 '+c'・'+h' の付いた物も(前は 'nbFoulF+c' が見送りになっていた)  12/2 深夜 壁際のファウルフライを落とした時は「捕れず」(範囲のマイナス。見送りにしない)
    else if ((ek === 'miss' && mine && !caught && pl.label !== '悪送球' && (pl.myMin ?? 99) < d.D.reach * 0.9) || (pl.label === '悪送球' && lt && !lt.self) || (pl.dropped && mine)) code = 'E';
    else if (caught && outs > 0 && of && pl.fly && pl.flyDropped && M.balls[i] && M.balls[i].z && this.K && this.K.UR && this.K.UR.airCatchable && this.K.UR.airCatchable(M.balls[i].z)) code = 'H';   // 12/18 uzr1218 レビュー③: 直接捕れた飛球をわざと落として拾い、封殺した → 捕らなかった安打(前は補殺 D で、捕るより UZR が高かった)
    else if (caught && outs > 0) code = of ? (pl._vsA ? 'D' : ek === 'fine' ? 'F' : 'O') : outs >= 2 ? 'D' : ek === 'fine' ? 'F' : 'O';
    else if (caught && outs === 0 && pl._noCover && !(of && pl.fly && pl.flyDropped) && this.K && this.K.UR && this.K.UR.isUz18 && this.K.UR.isUz18()) code = 'N';   // 12/18 uzr1218 レビュー②: 捕って投げたが、味方が塁に入っていなかった → 自分の UZR は 0(前は安打 H で引かれた)
    else if (!caught && outs > 0) code = 'T';
    else code = 'H';
    M.my[i] = code; M.myU[i] = toI(ballUZR(this.K, M.pos, M.balls[i], code));
    try { (M.rp || (M.rp = []))[i] = rpEnc(pl._vs); (M.bt || (M.bt = []))[i] = this.ballTrack(pl); } catch (e) { /* リプレイが無くても対戦は進む */ }
    try { (M.pv || (M.pv = []))[i] = Pov.enc(pl); (M.bp || (M.bp = []))[i] = Pov.keepPath(pl); } catch (e) { /* 目線の記録が無くても対戦は進む */ }   // 12/2 相手の目線のリプレイ(下の pushMine で pv として送る)
    M.doneAt[i] = Date.now(); M.i = i + 1; M.cur = null;
    const g = d.g || {};
    this.note(`done ${i} ${code} ${M.myU[i]} label=${pl.label} ek=${ek} outs=${outs} caught=${caught} A=${!!pl._vsA} after=${(g.bases || []).map((x) => (x ? 1 : 0)).join('')}/${g.outs}/${g.score ? g.score.them : ''}`);
    this.myShow(i, code, M.myU[i]);
    if (!M.bot) this.pushMine();
    this.renderHud();
    d.wait = 0;   // 次の場面は 0.3 秒後(defense.js の update: 野手が戻るのを待たない)
  }
  mineBody(z) {
    const M = this.m;
    const b = { t: { '.sv': 'timestamp' }, n: this.name(), p: this.rec.want || 'any', i: M.i, r: M.my.map((x) => x || 'N').join(''), u: M.myU.map((x) => x || 0).join(',') };
    if (z) b.z = z; else if (M.z) b.z = M.z;
    if (this.extM !== false && M.rp && M.rp.some(Boolean)) { let v = M.rp.map((x) => x || '').join('/'); if (v.length > 6000) v = v.slice(0, 6000).replace(/[^/]*$/, ''); b.v = v; }
    if (this.extPv !== false && M.pv && M.pv.some(Boolean)) { const o = {}; M.pv.forEach((x, k) => { if (x) o[k] = x; }); b.pv = o; }
    if (this.extCs !== false) { const c = myCos(true); if (Object.keys(c).length) b.cs = this.mon.csStr(c); }   // 12/2 夜 見た目(相手の画面の帯・結果に)   // 12/2 相手の目線(1 球 2,000 字まで。ルールが出る前に断られたら putM が外す)
    return b;
  }
  // 12/1 夜 m の書き込みは 1 本の列で、前の返事から 0.3 秒あける(ルールの 0.15 秒の決まり)。z を付けた物は断られても 5 回まで書き直す。true = 書けた
  //   now: 窓を閉じる時(quitBeacon)は列に並ばずすぐ送る
  pushMine(z, now) {
    const M = this.m; if (!M || M.bot) return Promise.resolve(false);
    const path = `m/${M.mid}/${M.me}`, body = this.mineBody(z);
    if (now) return this.putM(path, body).then(() => true, () => false);
    const run = async () => {
      for (let n = 0; ; n++) {
        const gap = M_GAP_MS - (Date.now() - (this._mT || 0)); if (gap > 0) await sleep(gap);
        try { await this.putM(path, body); this._mT = Date.now(); return true; }
        catch (e) { this._mT = Date.now(); this.note('push ' + (e.code || e.message) + (body.z ? ' z' + n : '')); if (!body.z || n >= 4) return false; await sleep(400 * (n + 1)); }
      }
    };
    const p = (this._mq || Promise.resolve()).then(run, run); this._mq = p.catch(() => false); return p;
  }
  // 12/2 相手の目線(pv)を付けた書き込みが断られたら(ルールが出る前)、pv を外して書き直す(対戦は止めない)。この起動の間は付けない(結果の画面のボタンは「準備中」)
  async putM(path, body) {
    if (!('cs' in body)) return this.putM0(path, body);
    try { const r = await this.putM0(path, body); this.extCs = true; return r; }
    catch (e) {   // 12/2 夜 cs が断られたら(ルールが出る前)外して書き直す。この起動の間は付けない
      if (e.code !== 'denied' || this.extCs === true) throw e;
      const b2 = { ...body }; delete b2.cs;
      const r = await this.putM0(path, b2); this.extCs = false; this.note('extCs off'); return r;
    }
  }
  async putM0(path, body) {
    if (!('pv' in body)) return this.putExt(path, body, 'extM', ['v']);
    try { const r = await this.putExt(path, body, 'extM', ['v']); this.extPv = true; return r; }
    catch (e) {
      if (e.code !== 'denied' || this.extPv === true) throw e;
      const b2 = { ...body }; delete b2.pv;
      const r = await this.putExt(path, b2, 'extM', ['v']);
      this.extPv = false; this.note('extPv off');
      return r;
    }
  }
  async poll() {
    const M = this.m; if (!M || M.bot) return;
    if (this._polling) return; this._polling = true;
    try {
      const j = await this.net.req(`m/${M.mid}/${M.opp.uid}`, 'GET');
      if (this.m !== M) return;
      if (j && typeof j === 'object') {
        const O = M.opp; O.joined = true; O.t = Date.now();
        const r = typeof j.r === 'string' ? j.r.replace(/[^FODEHTN]/g, '').slice(0, BALLS) : '';
        const u = typeof j.u === 'string' ? j.u.split(',').map((x) => Math.max(-300, Math.min(300, +x || 0))) : [];
        const sig = r + '|' + u.join(',') + '|' + (+j.i || 0) + '|' + (j.z ? 1 : 0), chg = sig !== O._sig || OLDHUD; if (sig !== O._sig) O.chgAt = Date.now(); O._sig = sig;   // 12/1 がくつき: 変わった時だけ帯を書き直す
        for (let k = O.r.length; k < r.length; k++) this.oppShow(k, r[k]);
        O.r = r; O.u = u; O.i = +j.i || 0; if (typeof j.v === 'string' && j.v.length <= 6000) O.v = j.v;
        if (j.pv && typeof j.pv === 'object') O.pv = Pov.fromDb(j.pv);
        if (typeof j.cs === 'string' && !Ugc.isHidden(O.uid) && !O._cs) { O._cs = 1; const c = this.mon.csOf(j.cs); if (Object.keys(c).length) { O.cos = { ...c, ...(O.cos || {}) }; this._hudKey = null; if (this._introOn) this.mon.topGlLate(M, this.introEl); } }   // 12/2 夜 待ち行列に無かった見た目(古いルール)   // 12/2 相手の目線
        if (j.z && typeof j.z === 'object') { const was = O.z; O.z = j.z; if (!was && j.z.o === 'q' && !M.ended) { this.note('opp quit'); this.finish(true); } }
        if (chg) this.renderHud();
      }
    } catch (e) { /* 次の回 */ } finally { this._polling = false; }
  }
  abortNoShow() {
    const M = this.m; if (!M || M.ended) return;
    M.ended = true; clearInterval(this.pollT);
    this.note('no show');
    this.net.req(`m/${M.mid}/${M.me}`, 'DELETE').catch(() => {});
    this.m = null; this.state = 'idle';
    try { this.d.stop(true); } catch (e) { /* */ }
    this.hudHide();
    this.state = 'menu'; this.search();
    setTimeout(() => { const f = this.el.querySelector('.vsFind b'); if (f) f.textContent = '相手が来なかったので、もう一度探しています'; }, 50);
  }
  // 相手の UZR: 自分の画面で出した同じ打球の p と相手の記号で計算し直す(無ければ相手の送った数)
  oppU(k) { const M = this.m, c = M.opp.r[k]; if (!c) return 0; return M.balls[k] ? toI(ballUZR(this.K, M.pos, M.balls[k], c)) : (M.opp.u[k] || 0); }
  // 12/5 uzrreal1213 5 球の UZR の内訳(範囲・失策・併殺・肩・期待アウト)。who 'me' は自分の記号、'opp' は相手の記号を自分の画面の同じ打球で数え直す
  partsOf(M, who) {
    const t = { rng: 0, err: 0, dpr: 0, arm: 0, xo: 0, v4: false };
    for (let k = 0; k < BALLS; k++) {
      const b = M.balls[k], c = who === 'me' ? M.my[k] : M.opp.r[k]; if (!b || !b.v4 || !c) continue;
      const r = ballParts4(this.K, M.pos, b, c); t.v4 = true;
      for (const q of ['rng', 'err', 'dpr', 'arm', 'xo']) t[q] += r[q];
    }
    return t;
  }
  // 戦績に内訳を足す(端末だけ。uzp: 範囲 r・失策 e・併殺 d・肩 a の合計 ×100、x: 期待アウト ×100、g: 新しい数え方の試合数、ps: 位置ごと)
  addParts(R, M) {
    try {
      const t = this.partsOf(M, 'me'); if (!t.v4) return;
      const P = R.uzp || (R.uzp = { r: 0, e: 0, d: 0, a: 0, x: 0, g: 0, ps: {} });
      P.r += toI(t.rng); P.e += toI(t.err); P.d += toI(t.dpr); P.a += toI(t.arm); P.x += toI(t.xo); P.g++;
      const Q = P.ps[M.pos] || (P.ps[M.pos] = { u: 0, x: 0, g: 0 }); Q.u += toI(t.rng + t.err + t.dpr + t.arm); Q.x += toI(t.xo); Q.g++;
    } catch (e) { /* 内訳が無くても戦績は残す */ }
  }
  // 結果の画面の内訳の 1 行(控えめに)
  partsHtml(M) {
    if (!M || !this.K || !this.K.UR) return '';
    const a = this.partsOf(M, 'me'), b = this.partsOf(M, 'opp'); if (!a.v4) return '';
    const f = (t) => `範囲 ${uTxt(toI(t.rng))}・失策 ${uTxt(toI(t.err))}・${OFS.includes(M.pos) ? '肩' : '併殺'} ${uTxt(toI(OFS.includes(M.pos) ? t.arm : t.dpr))}`;
    return `<div class="vsUzP"><div><span>あなた</span>${f(a)}</div>${b.v4 ? `<div><span>相手</span>${f(b)}</div>` : ''}</div>`;
  }
  totals() {
    const M = this.m;
    let a = 0, b = 0;
    for (let k = 0; k < BALLS; k++) { a += M.myU[k] || 0; b += this.oppU(k); }
    return { a, b };
  }
  async finish(oppQuit) {
    const M = this.m; if (!M || M.ended) return;
    M.ended = true;
    // 相手の最後の球を待つ(8 秒まで)
    let netLost = false, oppStall = false;
    if (!M.bot && !oppQuit && OFIX) {   // 12/8 夜 onlinefix1217 相手の行が 30 秒止まる(こちらは通っている)まで、または自分の通信が戻るのを 45 秒まで待つ
      const t0 = Date.now(), stale = () => Date.now() - (M.opp.chgAt || M.t0);
      while (M.opp.r.length < BALLS && !(M.opp.z && M.opp.z.o === 'q')) {
        const el = Date.now() - t0, mine = this.net.lostFor() > 0;
        if (el >= FINISH_CAP_MS || (!mine && el >= LAST_WAIT_MS && stale() >= OPP_STALL_MS)) break;
        this.renderHud(); this.waitBox(true, BALLS); await sleep(250);
      }
      oppQuit = !!(M.opp.z && M.opp.z.o === 'q');
      if (!oppQuit) {
        netLost = this.net.lostFor() > NETVOID_MS;
        if (!netLost && M.opp.r.length < BALLS && stale() >= OPP_STALL_MS) { oppQuit = true; oppStall = true; }
      }
      this.note(`finish wait ${Date.now() - t0} stale=${stale()} lost=${this.net.lostFor()} q=${oppQuit} st=${oppStall} nl=${netLost}`);
    }
    if (!M.bot && !oppQuit && !OFIX) {
      const t0 = Date.now();
      while (M.opp.r.length < BALLS && !(M.opp.z && M.opp.z.o === 'q') && Date.now() - t0 < LAST_WAIT_MS) { this.renderHud(); this.waitBox(true, BALLS); await sleep(250); }   // 12/1 夜 最後の球は 15 秒まで(8 秒で締めると相手の 5 球目が N になり、2 人の結果が食い違って数えられなかった)
      oppQuit = !!(M.opp.z && M.opp.z.o === 'q');
      // 返事が 20 秒以上来ず、5 球そろっていない相手も「切断」と見る
      if (!oppQuit && M.opp.r.length < BALLS && Date.now() - (M.opp.t || M.t0) > 20000) oppQuit = true;
    }
    this.waitBox(false);
    LS.set(LIVE_KEY, null);
    if (M.bot) { const t0 = Date.now(); while (M.opp.r.length < BALLS && Date.now() - t0 < 9000) await sleep(200); }
    const T = this.totals(), myC = M.my.map((x) => x || 'N').join('').padEnd(BALLS, 'N'), opC = M.opp.r.padEnd(BALLS, 'N');
    let o = T.a > T.b ? 'w' : T.a < T.b ? 'l' : 'd';
    if (oppQuit) o = 'w';
    if (netLost) o = 'x';   // 12/8 夜 onlinefix1217 自分の通信が切れた側は無効試合(勝ち負け・BP なし。ランキングに足さない)   // 12/3 持ち主「切断されたら勝ち」: 相手が途中で抜けたら残った側の勝ち(BP・勝ち越し・ランキングも。ルールは相手の z.o が 'q' なら勝ちを通す)。11/30 の「無効試合」は取り消し
    const z = { o, a: T.a, b: T.b, c: myC, e: opC };
    M.z = z;
    this.note(`finish ${o} ${T.a} ${T.b} ${myC} ${opC}`);
    clearInterval(this.pollT);
    try { const d = this.d; if (d && d.active) d.stop(true); } catch (e) { /* */ }
    try { const ui = this.ui; ui.playing(false); ui.board(null); } catch (e) { /* */ }
    this.hudHide();
    // 戦績・BP
    const R = this.rec, res = { o, T, myC, opC, bot: M.bot, oppQuit, netLost, oppStall, opp: M.opp.n, oppUid: M.bot ? null : M.opp.uid, oppRaw: M.opp.raw || M.opp.n, oppRec: M.opp.rec || null, oppCos: M.opp.cos || null, mid: M.mid, pos: M.pos, sec: Math.round((Date.now() - M.t0) / 100) / 10, agreed: null, rank: null };
    if (o === 'x') R.x = (R.x || 0) + 1; else if (M.bot) R['b' + o]++; else { R[o]++; R.uz = (R.uz || 0) + T.a; R.ug = (R.ug || 0) + 1; this.addParts(R, M); R.ks = o === 'w' ? (R.ks || 0) + 1 : 0; R.kb = Math.max(R.kb || 0, R.ks); }   // 12/1 連勝(ks: 今の連勝・kb: いちばん長い連勝。人との対戦だけ。引き分け・負けで 0)
    R.hist.unshift({ o, a: T.a, b: T.b, bot: M.bot, pos: M.pos, t: Date.now() }); R.hist = R.hist.slice(0, 30);
    LS.set(KEY, R);
    this.daily(M.bot);   // 12/2 夜 日ごとの集計
    try { res.bp = o === 'x' ? null : earnVs(o, M.bot); } catch (e) { res.bp = null; }
    let pe = null;
    if (!M.bot && o !== 'x') { pe = { mid: M.mid, opp: M.opp.uid, o, a: T.a, b: T.b, c: myC, e: opC, u: M.myU.map((x) => x || 0).join(','), t: Date.now(), ok: false, n: 0, liveT: Date.now(), pos: M.pos }; if (OFIX && oppQuit) pe.q = 1; R.pend.push(pe); LS.set(KEY, R); }   // 12/1 先に確定待ちへ(u: 自分の z を書き直す時に使う)
    this.mon.onFinish(M, res);   // 12/2 夜 端末に対戦と 1 球ずつの記録(成績表・分析・書き出し)
    this.state = 'result'; this.lastRes = res;
    this.renderResult(res);
    this.resultFx(res);
    try { window.dispatchEvent(new CustomEvent('bp:versus', { detail: res })); } catch (e) { /* */ }
    if (!M.bot && netLost) {   // 12/8 夜 onlinefix1217 自分の z は 'q'(抜けた)。今書けなければ覚えて、通信が戻った時に rankSweep で書く(相手の勝ちがランキングに入るように)
      const zq = { o: 'q', a: Math.min(0, T.a), b: T.b, c: myC, e: opC }; M.z = zq;
      const b = this.mineBody(zq); delete b.v; delete b.pv; delete b.cs;
      const R2 = this.rec; (R2.qfix || (R2.qfix = [])).push({ p: `m/${M.mid}/${M.me}`, b, t: Date.now() }); R2.qfix = R2.qfix.slice(-20); LS.set(KEY, R2);
      this.keepMine(M.mid, M.me);
      this.qfixSweep();
      return;
    }
    if (!M.bot) {
      const zOk = await this.pushMine(z); if (!zOk) this.note('push z failed ' + M.mid);   // 書けなくてもランキングの前(sendRank の zfix)で書き直す
      // 2 人の端末の結果がそろったか(12/1 から 25 秒まで待つ。前は 4 秒)。そろった対戦・相手が抜けた対戦だけランキングに数える
      let ok = false, Z = null;
      if (oppQuit) {   // 12/3 相手が抜けた: 相手の z.o = 'q' がそろえばすぐランキングへ。まだ無ければ確定待ち(相手が次に開いた時に 'q' が書かれる)
        Z = M.opp.z && typeof M.opp.z === 'object' && M.opp.z.o === 'q' ? M.opp.z : null;
        if (!Z) { try { const j = await this.net.req(`m/${M.mid}/${M.opp.uid}`, 'GET'); if (j && j.z && typeof j.z === 'object' && j.z.o === 'q') Z = M.opp.z = j.z; } catch (e) { /* 確定待ちへ */ } }
        ok = !!Z;
      }
      else {
        const t0 = Date.now();
        while (Date.now() - t0 < VERIFY_MS) {
          Z = M.opp.z && typeof M.opp.z === 'object' ? M.opp.z : null;   // 対戦中の読み(poll)で来ていればそれ
          if (!Z) { try { const j = await this.net.req(`m/${M.mid}/${M.opp.uid}`, 'GET'); if (j && j.z && typeof j.z === 'object') Z = M.opp.z = j.z; } catch (e) { /* 次の回 */ } }   // 「もう一戦」で次の対戦に移っても読み続ける
          if (Z) break;
          await sleep(700);
        }
        if (Z) ok = this.agree(Z, o, T.a, T.b, myC, opC);
      }
      this.keepMine(M.mid, M.me);   // 自分の m は 30 分残す(相手が確かめる・ランキングのルールが見る)
      res.agreed = ok;
      const R2 = this.rec, un = () => { R2.pend = R2.pend.filter((x) => x !== pe && x.mid !== pe.mid); LS.set(KEY, R2); };
      if (ok) { res.rank = await this.sendRank(M, o, T.a, pe); if (res.rank === 'ok') un(); else { pe.ok = true; delete pe.liveT; LS.set(KEY, R2); res.pend = R2.pend.includes(pe); } }
      else if (!Z) { delete pe.liveT; LS.set(KEY, R2); res.pend = true; this.note('pend ' + M.mid); }
      else if (Z.o === 'q') { un(); this.voidLocal(pe); res.void = true; }
      else { un(); R2.nc = (R2.nc || 0) + 1; LS.set(KEY, R2); }
      if (this.lastRes === res && this.state === 'result') this.resRefresh(res);   // 12/7 rpfix1216 リプレイを開いている間は描き直さない(閉じた後に)
      clearTimeout(this._swT); this._swT = setTimeout(() => this.rankSweep(), RANK_GAP_MS + 1000);
    }
  }
  // 12/2 夜 持ち主「日ごとの集計を足してOK」: d/{YYYYMMDD 日本時間}/{uid} = { t, g: その日の対戦数, h: 人との対戦, b: ボット戦 }(ルールの案 docs/rtdb_rules_daily_1202.json)。
  //   1 戦ごとに自分の行を読んで 1 つ足して書く(ルールは前から 2 秒あける・1 つずつ増やす)。名前は書かない。ルールが無い・通信が切れた時は黙って諦める(対戦は止めない)
  daily(bot) {
    const run = async () => {
      try {
        const gap = 2100 - (Date.now() - (this._dlyT || 0)); if (gap > 0) await sleep(gap);
        const uid = this.net.uid() || (await this.net.auth()).uid; if (!uid) return;
        const day = new Date(this.net.now() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, ''), p = `d/${day}/${uid}`;
        const o = (await this.net.req(p, 'GET')) || {};
        await this.net.req(p, 'PUT', { t: { '.sv': 'timestamp' }, g: (+o.g || 0) + 1, h: (+o.h || 0) + (bot ? 0 : 1), b: (+o.b || 0) + (bot ? 1 : 0) });
        this._dlyT = Date.now(); this.note('daily ' + day);
      } catch (e) { this.note('daily skip ' + ((e && e.code) || e)); }
    };
    this._dly = (this._dly || Promise.resolve()).then(run, run);
  }
  // 相手の z が自分の結果と食い違っていないか(2 人の 5 球の記号・UZR・勝ち負けが逆の形で同じ)
  //   12/1 夜 どちらかが相手の最後の球を待ちきれず「N」で締めた時は、記号の違いがその後ろの N だけなら、勝ち負けが逆の形でそろっていれば同じ結果と見る(UZR の合計は見ない)
  agree(Z, o, a, b, myC, opC) {
    if (Z && Z.o === 'q' && o === 'w') return true;   // 12/3 相手が抜けた対戦は残った側の勝ち
    if (!Z || Z.o !== ({ w: 'l', l: 'w', d: 'd' })[o]) return false;
    if (Z.c === opC && Z.e === myC && +Z.a === b && +Z.b === a) return true;
    const tailN = (x, y) => typeof x === 'string' && typeof y === 'string' && x.length === y.length && [...x].every((c, i) => c === y[i] || /^N*$/.test(x.slice(i)) || /^N*$/.test(y.slice(i)));
    return tailN(Z.c, opC) && tailN(Z.e, myC);
  }
  // 後から相手が抜けた(z.o = 'q')と分かった対戦は無効試合: 端末の数から戻す(ルールでも切断された側は数えない)
  voidLocal(p) {
    const R = this.rec;
    if (p.o === 'w' || p.o === 'l' || p.o === 'd') { R[p.o] = Math.max(0, (R[p.o] || 0) - 1); R.uz = (R.uz || 0) - (p.a || 0); R.ug = Math.max(0, (R.ug || 0) - 1); }
    R.x = (R.x || 0) + 1;
    const h = R.hist.find((x) => x && !x.bot && Math.abs((x.t || 0) - p.t) < 120000 && x.o === p.o); if (h) h.o = 'x';
    LS.set(KEY, R); this.note('void ' + p.mid);
  }
  // 自分の m/{mid}/{自分} を消す予定(30 分後)。消すのは rankSweep の中で(窓を閉じても次に開いた時に消える)
  keepMine(mid, me) {
    const R = this.rec; if (!mid || !me) return;
    if (!R.del.some((x) => x.p === `m/${mid}/${me}`)) R.del.push({ p: `m/${mid}/${me}`, t: Date.now() });
    R.del = R.del.slice(-40); LS.set(KEY, R);
    setTimeout(() => this.rankSweep(), KEEP_MS + 2000);
  }
  // ランキングの数(r/{自分})を読み直して、端末に覚えている数をそろえる(読むだけ。同じリセットの回 ep の時だけ)
  async rankRefresh() {
    try {
      const uid = this.net.uid() || (await this.net.auth()).uid; if (!uid) return;
      const j = await this.net.req(`r/${uid}`, 'GET');
      const R = this.rec;
      if (j && typeof j === 'object' && (+j.ep || 0) === (R.ep || 0)) {
        const rk = { w: +j.w || 0, l: +j.l || 0, d: +j.d || 0 };
        if (rk.w !== R.rk.w || rk.l !== R.rk.l || rk.d !== R.rk.d) { R.rk = rk; LS.set(KEY, R); this.recPaint(); }
      }
    } catch (e) { /* 読めなければ前の数 */ }
  }
  async rankHas(mid) { try { const uid = this.net.uid() || (await this.net.auth()).uid; const j = await this.net.req(`r/${uid}`, 'GET'); return !!(j && j.lm === mid); } catch (e) { return false; } }
  recPaint() { if ((this.state === 'menu' || this.state === 'result') && this.el && !this.el.classList.contains('hide')) { const x = this.el.querySelector('.vsRec'); if (x) x.outerHTML = this.recLine(); } }
  // 確定待ちの対戦を 1 件ずつランキングへ(ルールが 20 秒に 1 回)。相手の z がそろえば足す・食い違えば数えない・相手が抜けていれば無効試合・30 分たっても来なければあきらめる。
  //   30 分を過ぎた自分の m もここで消す(確定待ちが残っている対戦の分は残す)
  // 12/8 夜 onlinefix1217 通信が切れて無効試合にした対戦の自分の z('q')を書く。書けた・もう z がある(断られた)時は消す。3 日で諦める
  async qfixSweep() {
    if (NOQFIX() || this._qfixing) return; this._qfixing = true;
    try {
      const R = this.rec;
      for (const x of (R.qfix || []).slice()) {
        if (this.inMatch()) break;
        let done = false;
        try { await this.net.req(x.p, 'PUT', { ...x.b, t: { '.sv': 'timestamp' } }); done = true; this.note('qfix ok ' + x.p); }
        catch (e) { if (e.code === 'denied') { done = true; this.note('qfix denied ' + x.p); } else if (Date.now() - x.t > QFIX_KEEP_MS) done = true; }
        if (done) { R.qfix = (R.qfix || []).filter((y) => y !== x); LS.set(KEY, R); } else break;
      }
    } finally { this._qfixing = false; }
    if ((this.rec.qfix || []).length) { clearTimeout(this._qfT); this._qfT = setTimeout(() => this.qfixSweep(), 20000); }
  }
  async rankSweep() {
    this.qfixSweep();
    if (this._sweeping || !this.hooked) return; this._sweeping = true;
    let wrote = false;
    try {
      const R = this.rec, now = Date.now();
      for (const p of R.pend.slice()) {
        if (this.inMatch()) break;   // 対戦の最中は通信を増やさない
        if (p.liveT && now - p.liveT < VERIFY_MS + 60000) continue;   // 終わった直後の確かめ(finish)の最中
        const drop = (why) => { R.pend = R.pend.filter((x) => x !== p && x.mid !== p.mid); if (why === 'nc') R.nc = (R.nc || 0) + 1; LS.set(KEY, R); this.note(`pend ${why} ${p.mid}`); };
        if (!p.ok) {
          let j = null; try { j = await this.net.req(`m/${p.mid}/${p.opp}`, 'GET'); } catch (e) { continue; }
          const Z = j && j.z && typeof j.z === 'object' ? j.z : null;
          if (!Z) { if (now - p.t > KEEP_MS) drop('nc'); continue; }
          if (Z.o === 'q' && p.o !== 'w') { drop('void'); this.voidLocal(p); continue; }   // 12/3 勝ちの対戦は相手が抜けていても勝ちのまま数える
          if (!this.agree(Z, p.o, p.a, p.b, p.c, p.e)) { drop('nc'); continue; }
          p.ok = true; LS.set(KEY, R);
        }
        if ((R.done || []).includes(p.mid)) { drop('ok'); continue; }   // もう数えた対戦
        if (wrote) continue;   // 1 回に書くのは 1 件(次は 21 秒後)
        if (await this.rankHas(p.mid)) { drop('ok'); this.rankRefresh(); continue; }   // 書けた後、端末に覚える前に窓が閉じていた
        const r = await this.sendRank({ mid: p.mid, opp: { uid: p.opp } }, p.o, p.a, p); wrote = r !== 'noz' && r !== 'zbad';   // 12/1 夜 書かずに返した時は次の件へ
        if (r === 'ok') drop('ok');
        else if (r === 'zbad') drop('nc');
        else if (await this.rankHas(p.mid)) { drop('ok'); this.rankRefresh(); }   // 同じ対戦はもう入っていた(前の書き込みの答えだけが届かなかった)
        else { p.n = (p.n || 0) + 1; LS.set(KEY, R); if ((p.n >= 6 && !p.q) || now - p.t > KEEP_MS) drop('nc'); }   // 12/8 夜 onlinefix1217 相手が抜けた勝ち(q)は、相手の通信が戻って z に 'q' が書かれるのを 30 分まで待つ(前は 6 回 ≒ 3 分)
      }
      // 30 分を過ぎた自分の m を消す(確定待ちの対戦の分は残す)
      const keep = new Set(R.pend.map((x) => x.mid));
      for (const x of R.del.slice()) {
        if (now - x.t < KEEP_MS || keep.has(String(x.p).split('/')[1])) continue;
        try { await this.net.req(x.p, 'DELETE'); } catch (e) { if (now - x.t < 3 * 86400000) continue; }
        R.del = R.del.filter((y) => y !== x); LS.set(KEY, R);
      }
      this.recPaint();
    } catch (e) { this.note('sweep ' + e.message); } finally { this._sweeping = false; }
    if (this.rec.pend.length) { clearTimeout(this._swT); this._swT = setTimeout(() => this.rankSweep(), wrote ? RANK_GAP_MS + 1000 : 30000); }
  }
  // ランキングの行に 1 つ足す(k = 'w' | 'l' | 'd')。サーバーの今の行を読んでから足す(前の書き込みが失敗していても数がずれ続けない)。k が無ければ 0 に戻す(リセット)
  //   12/1 累計 UZR(uz = 合計×100、g = その試合数)と着せ替え(f・c・h)も送る。ルール(docs/rtdb_rules_vs_1130b.json)が出る前は外して送り直す
  //   a: この対戦の自分の UZR(×100)。ルールではプラスは m/{mid}/{自分}/z/a と同じで、相手の終わり(z)がある時だけ
  //   12/1 夜 書き込みは 1 本の列(終わった直後・確定待ちの送り直し・切断の負けが同時に 20 秒の決まりに当たらない)。zz: 自分の z の元(確定待ちの形 { o, a, b, c, e, u })。
  //   返す物: 'ok' / 'noz'(相手の z がまだ無い・もう無い。書いていない) / 'zbad'(z が合わない。数えない) / 断られた理由
  sendRank(M, k, a = 0, zz = null) {
    const run = () => this._sendRank(M, k, a, zz);
    const p = (this._rq || Promise.resolve()).then(run, run); this._rq = p.catch(() => null); return p;
  }
  async _sendRank(M, k, a, zz) {
    const R = this.rec;
    try {
      const uid = this.net.uid() || (await this.net.auth()).uid;
      let cur = { w: 0, l: 0, d: 0, ep: R.ep || 0, uz: 0, g: 0, k: 0 }, j = null;
      if (k) {
        // 勝ち・分け: ルールは m/{mid}/{相手}/z/o と m/{mid}/{自分}/z/o を見る。相手の z が無ければ書かない。自分の z が無ければ書いてから(zfix)
        if ((k === 'w' || k === 'd') && M && M.mid && M.opp && M.opp.uid) {
          const want = k === 'w' ? ['l', 'q'] : ['d'];
          const oz = await this.net.req(`m/${M.mid}/${M.opp.uid}/z`, 'GET').catch(() => undefined);
          if (oz === undefined) return 'offline';
          if (!oz || typeof oz !== 'object') { this.note('rank noz ' + M.mid); return 'noz'; }
          if (!want.includes(oz.o)) { this.note('rank zbad opp ' + oz.o + ' ' + M.mid); return 'zbad'; }
          const mz = await this.net.req(`m/${M.mid}/${uid}`, 'GET').catch(() => undefined);
          if (mz === undefined) return 'offline';
          const myz = mz && typeof mz === 'object' && mz.z && typeof mz.z === 'object' ? mz.z : null;
          if (myz && (myz.o !== k || +myz.a !== Math.round(+a || 0))) { this.note('rank zbad me ' + myz.o + ' ' + M.mid); return 'zbad'; }
          if (!myz) {
            if (!zz) { this.note('rank nomyz ' + M.mid); return 'noz'; }
            const z = { o: k, a: Math.round(+a || 0), b: Math.round(+zz.b || 0), c: String(zz.c || ''), e: String(zz.e || '') };
            const gap = M_GAP_MS - (Date.now() - (this._mT || 0)); if (gap > 0) await sleep(gap);
            const mb = { t: { '.sv': 'timestamp' }, n: this.name(), p: (mz && mz.p) || this.rec.want || 'any', i: BALLS, r: (mz && typeof mz.r === 'string' ? mz.r : z.c).slice(0, BALLS), u: mz && typeof mz.u === 'string' ? mz.u : String(zz.u || ''), z };
            if (mz && mz.pv && typeof mz.pv === 'object') mb.pv = mz.pv;   // 12/2 書き直しで相手の目線の記録を消さない
            try { await this.net.req(`m/${M.mid}/${uid}`, 'PUT', mb); this._mT = Date.now(); this.note('zfix ' + M.mid); }
            catch (e) { this._mT = Date.now(); this.note('zfix ' + (e.code || e.message) + ' ' + M.mid); return e.code || 'err'; }
          }
        }
        j = await this.net.req(`r/${uid}`, 'GET').catch(() => null);
        if (j && typeof j === 'object') cur = { w: +j.w || 0, l: +j.l || 0, d: +j.d || 0, ep: +j.ep || 0, uz: Number.isFinite(+j.uz) ? +j.uz : 0, g: +j.g || 0, k: +j.k || 0 };
        cur[k]++; cur.uz += Math.round(+a || 0); cur.g++; cur.k = k === 'w' ? cur.k + 1 : 0;
        // 20 秒に 1 回: サーバーの行の t(サーバーの時刻)から 20.5 秒・この端末で前に書いてから 21 秒
        const w = Math.max((R.rkT || 0) + RANK_GAP_MS - Date.now(), j && typeof j === 'object' && +j.t > 0 ? +j.t + 20500 - this.net.now() : 0);
        if (w > 0) await sleep(Math.min(w, RANK_GAP_MS + 1000));
      }
      const body = { n: this.name(), w: cur.w, l: cur.l, d: cur.d, s: cur.w - cur.l, t: { '.sv': 'timestamp' }, ep: cur.ep };
      if (M && k) { body.lm = M.mid; body.lo = M.opp.uid; }
      const keep = !!(j && typeof j === 'object' && j.g != null);   // 行にもう g がある(ルールが uz・g を求める)時は外さない
      if (this.extR !== false || keep) Object.assign(body, { uz: cur.uz, g: cur.g }, myCos());
      await this.putK(`r/${uid}`, body, cur.k, keep);
      R.rk = { w: cur.w, l: cur.l, d: cur.d }; R.rkT = Date.now();
      let pos = null;
      if (M && M.mid && k) {
        pos = M.pos || (zz && zz.pos) || this.histPos(zz);   // 12/2 守った位置ごとの通算(数えるのはランキングに入れた対戦だけ。同じ保存の中で)
        if (!(R.done || []).includes(M.mid) && pos) this.prof.countLocal(pos, k, a);
        R.pend = (R.pend || []).filter((x) => x.mid !== M.mid); R.done = [M.mid, ...(R.done || []).filter((x) => x !== M.mid)].slice(0, 40);   // 12/1 数えた対戦は同じ保存の中で確定待ちから外す(負けはルールに同じ対戦の確かめが無いので 2 度数えない)
      }
      LS.set(KEY, R);
      if (M && M.mid && k) { try { await this.mon.seasonPush(M, k); } catch (e) { /* 月のランキングは無くても */ } }   // 12/2 夜 今月のシーズン(s/{YYYYMM})
      if (pos) { try { const ps = await this.prof.pushStats(M.mid, pos, k, a, { w: cur.w, l: cur.l, d: cur.d, uz: 'uz' in body ? cur.uz : null, g: 'g' in body ? cur.g : null, k: this.extK === true ? cur.k : null }); this.note('ps ' + ps + ' ' + pos); } catch (e) { /* 位置ごとは端末に残っている */ } }
      return 'ok';
    } catch (e) { this.note('rank ' + (e.code || e.message)); return e.code || 'err'; }
  }
  // 12/2 確定待ちに位置が無い(前の版で覚えた)対戦は、端末の記録(hist)の同じ時刻の物から
  histPos(p) { if (!p || !p.t) return null; const h = (this.rec.hist || []).find((x) => x && !x.bot && Math.abs((+x.t || 0) - p.t) < 120000); return h && h.pos ? h.pos : null; }
  // 12/1 持ち主「相手の勝敗とか連勝とか映って」: ランキングの行に今の連勝の数 k を付けて書く。ルールの案は docs/rtdb_rules_live_after_vs_streak_1201.json
  //   (勝ちを 1 つ足す時だけ前の k + 1、ほかは 0)。ルールが出る前は断られるので、k だけ外して前の形(putExt)で書き直し、この起動の間は付けない
  //   12/1 夜 k が断られた時は k を外して書き、それが通った時だけ「k はまだ無い」と覚える。keep(行に g がある)の時は uz・g を外さない
  async putK(path, body, kv, keep) {
    const plain = () => (keep ? this.net.req(path, 'PUT', body).then((r) => { if ('uz' in body) this.extR = true; return r; }) : this.putExt(path, body, 'extR', ['uz', 'g', 'f', 'c', 'h']));
    if (this.extK === false || (this.extR === false && !keep)) return plain();
    try { const r = await this.net.req(path, 'PUT', { ...body, k: kv }); this.extK = true; if ('uz' in body) this.extR = true; return r; }
    catch (e) { if (e.code !== 'denied' || this.extK === true) throw e; }
    const r = await plain(); this.extK = false; this.note('extK off'); return r;
  }
  resetRec() {
    const R = this.rec;
    R.w = R.l = R.d = 0; R.bw = R.bl = R.bd = 0; R.uz = R.ug = 0; R.ks = R.kb = 0; R.rk = { w: 0, l: 0, d: 0 }; R.ep = (R.ep || 0) + 1; R.hist = []; R.pend = []; R.nc = 0;
    this.prof.resetStats();   // 12/2 位置ごとの通算も 0 から(自己紹介は残す)
    LS.set(KEY, R);
    this.sendRank(null, null);
  }
  // 途中で抜けた: 負け(端末の戦績とランキング)。相手には「抜けた」を書く
  leave() {
    if (this.state === 'search') { this.sid = (this.sid || 0) + 1; this.leaveQueue(); }
    if (this.inMatch() && !this.m.ended) {
      const M = this.m; M.ended = true; clearInterval(this.pollT);
      const T = this.totals();
      const qa = Math.min(0, T.a);   // 途中で抜けた人のプラスの UZR は数えない
      M.z = { o: 'q', a: qa, b: T.b, c: M.my.map((x) => x || 'N').join(''), e: M.opp.r };
      const R = this.rec; if (M.bot) R.bl++; else { R.l++; R.ks = 0; R.uz = (R.uz || 0) + qa; R.ug = (R.ug || 0) + 1; }
      LS.set(KEY, R);
      this.daily(M.bot);   // 12/2 夜 日ごとの集計(途中で抜けた負けも 1 つ)
      if (!M.bot) { const pe = { mid: M.mid, opp: M.opp.uid, o: 'l', a: qa, b: T.b, c: '', e: '', t: Date.now(), ok: true, n: 0, pos: M.pos }; this.pushMine(M.z).then(() => this.sendRank(M, 'l', qa)).then((r) => { if (r !== 'ok') { this.rec.pend.push(pe); LS.set(KEY, this.rec); } }); }   // 12/1 書けなかった負けも確定待ちへ
      LS.set(LIVE_KEY, null);
      this.note('quit');
    }
    this.m = null; this.hudHide();
    if (this.state !== 'idle') { this.state = 'idle'; this.hideScreen(); }
    this.goHome(true);
  }
  // 今日の球場へ替えていたら、タイトル・ふつうに遊ぶ時の球場は前の物に戻す(career.js と同じ形)
  // 12/1 昼 持っていない球場(鍵 shop/gate.js の __ippomeOpen が閉じている。ブラウザ版は浜風のほか全部)へ対戦のために移っていた時は、
  //   タイトルへ戻る時にすぐ前の球場へ読み直す(対戦の外では遊べないまま。持ち主「課金しなくてもオンライン対戦なら」)
  goHome(reload) {
    try {
      const h = sessionStorage.getItem(HOME_KEY), ui = this.ui;
      if (h && ui) {
        sessionStorage.removeItem(HOME_KEY);
        if (STADIUMS.some((s) => s.id === h)) {
          ui.sel.stadium = h; const s = JSON.parse(localStorage.getItem('r4walk.sel') || '{}') || {}; s.stadium = h; localStorage.setItem('r4walk.sel', JSON.stringify(s));
          const cur = ui.app.stadium, lock = typeof window.__ippomeOpen === 'function' && cur && !window.__ippomeOpen(cur);
          if (reload && lock && cur !== h && ui.app.setStadium) { this.note('home ' + h); ui.app.setStadium(h); }
        }
      }
    } catch (e) { /* */ }
  }
  quitBeacon() {
    const M = this.m; if (!this.inMatch() || M.ended || M.bot) return;
    try { const T = this.totals(); this.pushMine({ o: 'q', a: Math.min(0, T.a), b: T.b, c: M.my.join(''), e: M.opp.r }, true); } catch (e) { /* */ }
  }

  // 1 球のリプレイの記録(自分の位置・捕った時刻・投げた時刻と先)
  rpTick(d, pl) {
    const v = pl._vs, t = pl.t - pl.contactT; if (t > 10) return;
    if (!v.tr) { v.tr = []; v.nx = 0; }
    const me = d.ctx && d.ctx.player && d.ctx.player.pos;
    if (me && t >= v.nx) { v.tr.push([me.x, me.z]); v.nx += 0.1; }
    if (v.ct == null && (pl.holder === 'me' || pl.fieldedBy === 'me')) v.ct = t;
    if (v.th == null && pl.thrown && pl.thrown.from === 'me') {
      let q = BASE_XZ[pl.thrown.base] || null;
      if (!q) { const f = d.fig && d.fig[pl.thrown.to]; if (f && f.root) q = [f.root.position.x, f.root.position.z]; }
      v.th = [t, q ? q[0] : 0, q ? q[1] : 0];
    }
  }
  // 打球の道筋(上から見た図に描く。0.1 秒ごと・6 秒まで)
  ballTrack(pl) {
    const path = pl && pl.batted && pl.batted.path; if (!path || !path.pts) return null;
    const st = Math.max(1, Math.round(0.1 / (path.dt || 0.1))), out = [];
    for (let k = 0; k < path.n && out.length < 60; k += st) out.push([path.pts[k * 4], path.pts[k * 4 + 2], path.pts[k * 4 + 1]]);
    return out;
  }
  // ------------------------------------------------ リプレイ(結果の画面。上から見た図)
  showReplay(k) {
    const M = this.m; if (!M) return;
    const mine = M.rp ? rpDec(M.rp[k]) : null, opp = !M.bot && M.opp.v ? rpDec(M.opp.v.split('/')[k]) : null, ball = M.bt ? M.bt[k] : null;
    const old = this.el.querySelector('.vsRp'); if (old) old.remove();
    const box = document.createElement('div'); box.className = 'vsRp';
    box.innerHTML = `<div class="vsRpIn"><div class="vsRpH">${k + 1} 球目のプレー${M.scenes && M.scenes[k] ? `<small>${esc(sceneText(M.scenes[k]))}</small>` : ''}</div><canvas width="600" height="520"></canvas>
      <div class="vsRpLeg"><span class="b">打球</span><span class="me">あなた: ${codeT(M.my[k] || 'N', M.pos, false, !!(M.balls && M.balls[k] && M.balls[k].sn))}</span><span class="op">${esc(M.opp.n)}: ${opp ? codeT(M.opp.r[k] || 'N', M.pos, false, !!(M.balls && M.balls[k] && M.balls[k].sn)) : M.bot ? 'ボットは記録なし' : '記録なし'}</span></div>
      <div class="vsRpNote">○ 捕った所・点線 送球</div><div class="vsRpThr"></div>
      <div class="cRow2"><button class="cBtn" data-a="rpagain" data-k="${k}">もう一度</button><button class="cBtn vsGray" data-a="rpclose">閉じる</button></div></div>`;
    this.el.querySelector('.vsRes').append(box);
    box.scrollIntoView({ block: 'center' });
    const cv = box.querySelector('canvas'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    // 見える範囲: 3 つの線(打球・自分・相手)が入るように
    const pts = [[0, 0], [19.4, -19.4], [-19.4, -19.4], [0, -38.8]];
    for (const L of [ball, mine && mine.tr, opp && opp.tr]) if (L) for (const p of L) pts.push([p[0], p[1]]);
    let x0 = Math.min(...pts.map((p) => p[0])) - 8, x1 = Math.max(...pts.map((p) => p[0])) + 8, z0 = Math.min(...pts.map((p) => p[1])) - 8, z1 = Math.max(...pts.map((p) => p[1])) + 6;
    const sc = Math.min(W / (x1 - x0), H / (z1 - z0)), ox = (W - (x1 - x0) * sc) / 2, oy = (H - (z1 - z0) * sc) / 2;
    const P = (x, z) => [ox + (x - x0) * sc, H - oy - (z - z0) * sc - (H - 2 * oy - (z1 - z0) * sc)];
    const Q = (x, z) => [ox + (x - x0) * sc, oy + (z - z0) * sc];
    void P;
    // 12/5 持ち主「プレーを見るのところから見れるのはどこに送球したかも見れるようにして」(rpthrow1205): 送球は球が飛んでいく線で描き、行き先の塁の名前を線の先に出す。下の行にも 2 人の送球先
    const thrOf = (v) => { if (!v || !v.th) return null; const [t, x, z] = v.th; let nm = '', bd = 1e9; for (const [b, q] of Object.entries(BASE_XZ)) { const dd = Math.hypot(q[0] - x, q[1] - z); if (dd < bd) { bd = dd; nm = ['本塁', '一塁', '二塁', '三塁'][b]; } } const p = v.tr[Math.min(v.tr.length - 1, Math.round(t * 10))]; return { t, to: [x, z], from: p || [x, z], nm: bd <= 6 ? nm : '中継', fly: p ? Math.max(0.25, Math.hypot(p[0] - x, p[1] - z) / 30) : 0.3, after: v.ct != null ? t - v.ct : null }; };
    const thMe = thrOf(mine), thOp = thrOf(opp);
    { const tx = (who, th, v) => `<span class="${who}">${who === 'me' ? 'あなた' : esc(M.opp.n)}: ${th ? `${th.nm}へ送球${th.after != null && th.after >= 0 ? `(捕って${th.after.toFixed(1)}秒)` : ''}` : v && v.ct != null ? '送球なし' : '-'}</span>`; const el = box.querySelector('.vsRpThr'); if (el) el.innerHTML = `${tx('me', thMe, mine)}${opp || !M.bot ? tx('op', thOp, opp) : ''}`; }
    const T = Math.max(3, (ball ? ball.length : 0) / 10, mine ? mine.tr.length / 10 : 0, opp ? opp.tr.length / 10 : 0, thMe ? thMe.t + thMe.fly + 0.8 : 0, thOp ? thOp.t + thOp.fly + 0.8 : 0);
    const line = (L, n, col, w, dash) => { if (!L || n < 1) return; g.beginPath(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; L.slice(0, n).forEach((p, j) => { const [x, y] = Q(p[0], p[1]); if (j) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); };
    const dot = (p, col, r) => { if (!p) return; const [x, y] = Q(p[0], p[1]); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#061a46'; g.stroke(); };
    const field = () => {
      g.fillStyle = '#2f7d32'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#b5763f'; g.beginPath(); for (const [j, b] of [[0, 0], [19.4, -19.4], [0, -38.8], [-19.4, -19.4]].entries()) { const [x, y] = Q(b[0], b[1]); if (j) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); let [a1, b1] = Q(0, 0); g.moveTo(a1, b1); [a1, b1] = Q(90, -90); g.lineTo(a1, b1); [a1, b1] = Q(0, 0); g.moveTo(a1, b1); [a1, b1] = Q(-90, -90); g.lineTo(a1, b1); g.stroke();
      for (const b of Object.values(BASE_XZ)) { const [x, y] = Q(b[0], b[1]); g.fillStyle = '#fff'; g.fillRect(x - 4, y - 4, 8, 8); }
    };
    const play = (who, v, n, col, tt) => {
      if (!v) return;
      line(v.tr, n, col, 4); dot(v.tr[Math.min(n, v.tr.length) - 1], col, 7);
      if (v.ct != null && tt >= v.ct) { const p = v.tr[Math.min(v.tr.length - 1, Math.round(v.ct * 10))]; if (p) { const [x, y] = Q(p[0], p[1]); g.beginPath(); g.arc(x, y, 12, 0, 7); g.lineWidth = 3; g.strokeStyle = col; g.stroke(); } }
      const th = who === 'me' ? thMe : thOp;
      if (th && tt >= th.t) {
        const f = Math.min(1, (tt - th.t) / th.fly), hx = th.from[0] + (th.to[0] - th.from[0]) * f, hz = th.from[1] + (th.to[1] - th.from[1]) * f;
        line([th.from, [hx, hz]], 2, col, 3, [8, 6]);
        if (f < 1) dot([hx, hz], '#fff', 5);
        else { const [x, y] = Q(th.to[0], th.to[1]); g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(x - 9, y - 9, 18, 18); g.font = '700 17px sans-serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.55)'; const lx = x + (who === 'me' ? 14 : -14), ly = y + (who === 'me' ? -10 : 22); g.textAlign = who === 'me' ? 'left' : 'right'; g.strokeText(th.nm, lx, ly); g.fillStyle = col; g.fillText(th.nm, lx, ly); g.textAlign = 'left'; }
      }
    };
    const t0 = performance.now(); let raf = 0;
    const draw = () => {
      if (!box.isConnected) return;
      const tt = Math.min(T, (performance.now() - t0) / 1000), n = Math.floor(tt * 10) + 1;
      field();
      if (ball) { line(ball, n, 'rgba(255,240,150,.85)', 3, [4, 4]); const b = ball[Math.min(n, ball.length) - 1]; if (b) dot(b, '#fff', 5); }
      play('op', opp, n, '#6fc3ff', tt); play('me', mine, n, '#ffd23a', tt);
      g.fillStyle = '#fff'; g.font = '900 22px sans-serif'; g.fillText(tt.toFixed(1) + ' 秒', 12, 28);
      if (tt < T) raf = requestAnimationFrame(draw);
    };
    cancelAnimationFrame(this._rpRaf); this._rpRaf = raf = requestAnimationFrame(draw);
  }
  // ------------------------------------------------ 対戦中の札
  // 12/1 昼 持ち主「相手と競うボードとランナーとかアウトカウントの状況が被って良く分からない」: 右上の札が、点数板の下に出る状況の札(#sit)と重なっていた。
  //   画面のいちばん上の真ん中に細い帯でまとめる(左 = あなた・金、真ん中 = 何球目、右 = 相手・水色)。点数板・走者の図・状況の札・右上のボタンは
  //   帯の高さだけ下げる(body.vsBand と --vsBandH。状況の札は ui.js の layoutHud が点数板に合わせて動く)。スマホの縦は 1 人 2 段、横と PC は 1 段
  //   1 球ごとの結果(アウト・ヒット)は その人の側の段に 2.6 秒だけ重ねて出す
  renderHud() {
    const M = this.m, h = this.hud; if (!h) return;
    if (!M || this.state !== 'match') { this.hudHide(); return; }
    const side = (codes, us, name, me) => {
      let s = 0; const chips = [];
      for (let k = 0; k < BALLS; k++) {
        const c = codes[k], C = c ? CODE[c] : null, cur = M.cur && M.cur.i === k && !c;
        if (c) s += us(k);
        chips.push(`<i class="${C ? C.c : cur ? 'cur' : ''}">${C ? C.s : ''}</i>`);
      }
      const L = me ? null : cosLook(M.bot ? {} : M.opp.cos);   // 12/2 夜 相手の名前に枠・王冠
      return `<div class="vh ${me ? 'me' : 'op'}"><div class="l1"><span class="nm${L && L.cls ? ' vsmHudNm ' + L.cls : ''}">${me ? 'あなた' : `<small>相手</small>${L && L.crown ? CROWN : ''}${esc(name)}`}</span><span class="u ${s > 0 ? 'pos' : s < 0 ? 'neg' : ''}">${uTxt(s)}</span></div>`
        + `<span class="ch">${chips.join('')}</span><span class="fl" id="${me ? 'vsLastMe' : 'vsLastOp'}"></span></div>`;
    };
    const waitOpp = M.i >= BALLS || (!M.cur && M.i > 0 && !M.bot && M.opp.r.length < M.i);
    // 12/1 15:00 持ち主「オンライン対戦だけど 守備時画面がくがくになる」: 相手の様子を 0.5 秒ごとに読むたびに帯を作り直していた(中身が同じでも innerHTML・高さの読み直し)。
    //   中身・下の一言が前と同じなら何もしない(見た目は同じ)。?vsoldhud=1 で前の形
    const html = side(M.my, (k) => M.myU[k] || 0, 'あなた', true)
      + `<div class="vc"><b>${Math.min(BALLS, (M.cur ? M.cur.i : M.i) + 1)}</b><small>/${BALLS}球</small></div>`
      + side(M.opp.r, (k) => this.oppU(k), M.opp.n, false)
      + (this.soundOk() ? '' : '<div class="vsSnd">音が出ない時は画面を押してください</div>');
    const key = html + '|' + (waitOpp ? 1 : 0) + '|' + (this._last ? this._last.t : 0);
    if (key === this._hudKey && !OLDHUD && !h.classList.contains('hide') && h.isConnected) return;
    this._hudKey = key;
    h.innerHTML = html;
    h.classList.remove('hide');
    if (waitOpp) { const l = $('vsLastOp'); if (l) { l.textContent = '相手を待っています'; l.className = 'fl show wait'; } }
    if (this._last) { const l = $(this._last.who === 'op' ? 'vsLastOp' : 'vsLastMe'); if (l) { l.innerHTML = this._last.html; l.className = 'fl show'; } }
    this.bandOn();
  }
  // 帯の高さを測って、点数板・ボタンを下げる(高さが変わった時だけ書く)
  bandOn() {
    const h = this.hud, b = document.body; if (!h || !b) return;
    b.classList.add('vsBand');
    const px = Math.round(h.offsetHeight + 6) + 'px';
    if (px !== this._bandH) { this._bandH = px; b.style.setProperty('--vsBandH', px); }
  }
  lastLine(html, who) {
    this._last = { html, who: who || 'me', t: Date.now() };
    for (const id of ['vsLastMe', 'vsLastOp']) { const x = $(id); if (x && !x.classList.contains('wait')) x.className = 'fl'; }
    const l = $(who === 'op' ? 'vsLastOp' : 'vsLastMe'); if (l) { l.innerHTML = html; l.className = 'fl show'; }
    clearTimeout(this._lastT); this._lastT = setTimeout(() => { this._last = null; this._hudKey = null; for (const id of ['vsLastMe', 'vsLastOp']) { const x = $(id); if (x && !x.classList.contains('wait')) x.className = 'fl'; } }, 2600);
  }
  myShow(k, c, u) { const C = CODE[c]; this.lastLine(`<b class="${C.c}">${codeT(c, this.m && this.m.pos, this.m && this.m.balls[k] && this.m.balls[k].foul, this.m && this.m.balls[k] && this.m.balls[k].sn)}</b> ${uTxt(u)}`, 'me'); }
  oppShow(k, c) { const M = this.m, C = CODE[c]; if (!C || !M) return; this.lastLine(`<b class="${C.c}">${codeT(c, M.pos, M.balls[k] && M.balls[k].foul, M.balls[k] && M.balls[k].sn)}</b>`, 'op'); }
  // 12/1 持ち主「自分が先に処理終わった際は 相手の処理を待っています見たいな感じで出してください分かりやすいように」: 相手の球が終わるのを待つ間、画面の真ん中に札を出す
  waitBox(on, i) {
    let b = document.getElementById('vsWaitBox');
    if (!on) { if (b && b.classList.contains('show')) { b.classList.remove('show'); clearTimeout(b._h); b._h = setTimeout(() => { if (!b.classList.contains('show')) b.style.display = 'none'; }, 260); } return; }
    const M = this.m; if (!M || M.bot) return;
    if (!b) { b = document.createElement('div'); b.id = 'vsWaitBox'; b.setAttribute('role', 'status'); b.setAttribute('aria-live', 'polite'); document.body.appendChild(b); }
    const done = Math.min(BALLS, M.opp.r.length), last = i >= BALLS;
    let t = `<i class="sp"></i><b>相手の処理を待っています</b><span>${last ? 'あなたは5球とも守り終わりました。' : `あなたは${i}球目まで守り終わりました。`}</span><small>相手: ${done}/${BALLS}球 終わり</small>`;
    if (OFIX && this.net.lostFor() > 4000) t = `<i class="sp"></i><b>通信が不安定です</b><span>つながるのを待っています。つながらない時は無効試合になります</span><small>相手: ${done}/${BALLS}球 終わり</small>`;   // 12/8 onlinefix1217 自分の通信 / 相手の行が 20 秒変わらない(見せる文だけ。O.t は行が残っていれば毎回新しくなるので使わない)
    else if (OFIX && M.opp.joined && Date.now() - (M.opp.chgAt || M.t0) > 20000) t = `<i class="sp"></i><b>相手からの通信が止まっています</b><span>もう少し待ちます。来ない時は相手の切断として、あなたの勝ちになります</span><small>相手: ${done}/${BALLS}球 終わり</small>`;
    if (b._t !== t) { b.innerHTML = t; b._t = t; }
    clearTimeout(b._h); b.style.display = '';
    b.classList.add('show');
  }
  hudHide() { this.waitBox(false); if (this.hud) this.hud.classList.add('hide'); this._last = null; this._hudKey = null; try { document.body.classList.remove('vsBand'); } catch (e) { /* */ } window.__vsQuiet = false; }

  // ------------------------------------------------ 結果の画面
  // 12/1 夜 持ち主「勝ちに出来たときは派手に祝う感じでお願いします」: 勝ちは 2.6 秒の演出(光の筋・花火・紙吹雪・大きな WIN・画面の揺れ・勝ち越し +1・観客の大歓声)。
  //   押せばすぐ消える。負け・引き分けは見出しが静かに出るだけ(versus.css の .vsBig.fx)。無効試合は何もしない。
  //   紙吹雪・光の色は versus.css の --vs-cf1〜5・--vs-ray(着せ替えで替えられるように。あとで課金の品にする)
  resultFx(r) {
    if (!r || r._fxShown) return;
    r._fxShown = true;
    if (r.o !== 'w') return;
    const old = document.getElementById('vsFx'); if (old) old.remove();
    const fx = document.createElement('div'); fx.id = 'vsFx'; fx.className = 'vsFx';
    // 12/1 夜 勝ちの演出の色(着せ替え: 付けている枠・称号・勝ちの演出。js/cosmetics.js の winOf)。無ければ versus.css の今までの色
    let W = null; try { const C = Cos(); W = C && C.winOf ? C.winOf() : null; } catch (e) { W = null; }
    if (W) { W.cf.forEach((c, i) => fx.style.setProperty(`--vs-cf${i + 1}`, c)); fx.style.setProperty('--vs-ray', W.ray); fx.dataset.win = W.id; }
    const rnd = Math.random, cf = [], sp = [];
    for (let k = 0; k < 70; k++) cf.push(`<i class="vsCf" style="--x:${(rnd() * 100).toFixed(1)}vw;--w:${(6 + rnd() * 7).toFixed(1)}px;--c:var(--vs-cf${1 + (k % 5)});--t:${(1.6 + rnd() * 1.2).toFixed(2)}s;--d:${(rnd() * 0.5).toFixed(2)}s;--dx:${((rnd() - 0.5) * 30).toFixed(1)}vw;--rt:${Math.round((rnd() - 0.5) * 1440)}deg"></i>`);
    for (const [cx, cy, dl] of [[50, 36, 0.05], [22, 24, 0.45], [78, 26, 0.75], [34, 60, 1.05], [68, 58, 1.3]]) for (let k = 0; k < 14; k++) sp.push(`<i class="vsSp" style="left:${cx}%;top:${cy}%;--a:${Math.round(k * 360 / 14 + rnd() * 10)}deg;--l:${Math.round(70 + rnd() * 60)}px;--c:var(--vs-cf${1 + ((k + Math.round(cx)) % 5)});--d:${dl}s"></i>`);
    fx.innerHTML = `<div class="vsFxFl"></div><div class="vsFxRays"></div>${sp.join('')}${cf.join('')}<div class="vsFxWin">WIN<small>勝ち!</small></div>`;
    document.body.append(fx);
    const res = this.el && this.el.querySelector('.vsRes'); if (res) { res.classList.remove('vsShk'); void res.offsetWidth; res.classList.add('vsShk'); }
    const w = this.el && this.el.querySelector('.vsWin'); if (w) { w.classList.add('vsUp'); w.insertAdjacentHTML('beforeend', '<i class="vsPlus">+1</i>'); }
    try { const s = window.__app && window.__app.sound; if (s) { s.celebrate && s.celebrate(1, true); s.crowdEvent && s.crowdEvent('fine', 1); } } catch (e) { /* 音なし */ }
    const end = () => { clearTimeout(this._fxT); fx.classList.add('out'); setTimeout(() => fx.remove(), 260); };
    fx.addEventListener('pointerdown', (e) => { e.stopPropagation(); end(); }, { once: true });
    clearTimeout(this._fxT); this._fxT = setTimeout(end, 2600);
  }
  // 12/7 rpfix1216: 結果の画面の描き直し(相手と結果を確かめ終わった時・隠す/戻すの後)は show() で画面を丸ごと作り直し、上へ戻していた。
  //   「プレーを見る」の図(.vsRp)は結果の画面の中にあるので一緒に消え、画面もいちばん上へ戻る(= 戻された)。相手の目線・リプレイ(vs_pov.js)や札の後ろでも上へ戻っていた。
  //   開いている間は描き直さず覚えておき、閉じたら描き直す。描き直す時も見ていた所(scrollTop)のまま。?norpfix=1 で前の形
  rpOpen() { return !!(this.el && this.el.querySelector('.vsRp')) || !!Pov.player.on || !!(this.mon && this.mon.isOpen()) || !!(this.prof && this.prof.isOpen && this.prof.isOpen()) || !!Ugc.isOpen(); }
  rpBusy() { return !NORPFIX && this.state === 'result' && this.rpOpen(); }   // vs_mon.js の案内の札もこの間は出さない
  resRefresh(r) {
    if (NORPFIX) { this.renderResult(r); return; }
    if (this.rpOpen()) { this._resPend = r; this.note('res later'); this.rpWait(); return; }
    this.resKeep(r);
  }
  resKeep(r) { const el = this.el, st = el ? el.scrollTop : 0; this.renderResult(r); if (el) el.scrollTop = st; }
  rpWait() {
    if (this._rpWT) return;
    this._rpWT = setInterval(() => {
      const r = this._resPend;
      if (!r || this.state !== 'result' || this.lastRes !== r) { clearInterval(this._rpWT); this._rpWT = 0; this._resPend = null; return; }   // もう一戦・やめる で結果の画面を出た
      if (this.rpOpen()) return;
      clearInterval(this._rpWT); this._rpWT = 0; this._resPend = null; this.resKeep(r);
    }, 250);
  }
  // Android の戻るボタン(MainActivity から window.__bpBack())。開いている図・目線のリプレイを閉じたら true(アプリは閉じない)
  rpBack() {
    if (NORPFIX) return false;
    if (Pov.player.on) { Pov.player.close(); return true; }
    const x = this.el && this.state === 'result' ? this.el.querySelector('.vsRp') : null; if (x) { x.remove(); return true; }
    return false;
  }
  renderResult(r) {
    const M = this.m, P = vsParkOf(this.net.now());
    const big = { w: '勝ち!', l: '負け', d: '引き分け', x: '無効試合' }[r.o];
    const rows = [];
    for (let k = 0; k < BALLS; k++) {
      const a = r.myC[k], b = r.opC[k], A = CODE[a] || CODE.N, B = CODE[b] || CODE.N;
      const sc = M && M.scenes ? M.scenes[k] : null, sl = sc ? `${BASE_S(sc.bases).replace('走者', '')} ${sc.outs}死` : '';
      rows.push(`<tr><th>${k + 1}${sl ? `<small>${esc(sl)}</small>` : ''}</th><td class="${A.c}">${codeT(a || 'N', r.pos, M && M.balls[k] && M.balls[k].foul, M && M.balls[k] && M.balls[k].sn)}<small>${uTxt((M && M.myU[k]) || 0)}</small></td><td class="${B.c}">${codeT(b || 'N', r.pos, M && M.balls[k] && M.balls[k].foul, M && M.balls[k] && M.balls[k].sn)}<small>${uTxt(M ? this.oppU(k) : 0)}</small></td><td class="rp">${M && M.rp && M.rp[k] ? `<button type="button" data-rp="${k}">プレーを見る</button>` : ''}${Pov.btnHtml(this, k, this.mon.seenRow(r, k))}</td></tr>`);   // 12/5 monet1213
    }
    const bp = r.bp ? `<div class="vsBp">+${r.bp.bp} BP${r.bp.bot ? '<small>ボット戦は半分</small>' : r.bp.soft ? '<small>今日20戦を超えた分は半分</small>' : ''}${r.bp.mul > 1 ? `<small>イベント×${r.bp.mul}</small>` : ''}${window.__bpGear ? '<button type="button" class="cGearLk vsGacha" data-a="gacha">ガチャ ›</button>' : ''}</div>` : '';   // 12/1 夜 BP の使い道へ(押した時だけ。道具は対戦には効かない)
    const rk = r.o === 'x' && r.netLost ? 'ランキング・戦績には数えません' : r.o === 'x' ? '相手の通信が切れたので無効試合です(勝ち負け・BP なし)' : r.bot ? 'ボット戦はランキングに数えません' : r.oppQuit && r.pend ? '相手の通信が切れたので、あなたの勝ちです(ランキングには相手の切断が確かめられたら入ります)' : r.oppQuit && r.agreed && r.rank === 'ok' ? '相手の通信が切れたので、あなたの勝ちです(ランキングに入れました)' : r.pend ? '相手の結果を待っています。そろったらランキングに入ります(確定待ち)' : r.agreed == null ? '結果を相手と確かめています…' : r.agreed ? (r.rank === 'ok' ? 'ランキングに入れました' : 'ランキングは準備中です(戦績には入りました)') : '相手と結果がそろわなかったので、ランキングには数えません';
    this.show(`${this.bg(P.id)}<div class="carSheet vsSheet vsRes">
      <div class="vsBig ${r.o}${r._fxShown ? '' : ' fx'}">${big}</div>
      <div class="vsScore"><span>${uTxt(r.T.a)}</span><i>UZR</i><span>${uTxt(r.T.b)}</span></div>
      <div class="vsWho"><b>あなた</b><span>${esc(POS_L[r.pos] || '')}${r.netLost ? '・通信が切れました' : r.oppQuit ? '・相手が切断' : ''}</span><b>${r.oppUid ? (() => { const C2 = Ugc.isHidden(r.oppUid) ? {} : r.oppCos || {}, L = cosLook(C2); return `<button type="button" class="ugcName${L.cls ? ' vsmResNm ' + L.cls : ''}" data-ugc="opp" aria-label="${esc(this.oppShown(r.oppUid, r.oppRaw || r.opp))}: プロフィールを見る">${L.crown ? CROWN : ''}${esc(this.oppShown(r.oppUid, r.oppRaw || r.opp))}${this.mon.glChip(C2)}</button>`; })() : esc(r.opp)}</b></div>
      <table class="vsTbl"><tbody>${rows.join('')}</tbody></table>
      ${this.partsHtml(M)}
      ${rows.some((x) => x.includes('vsPovB')) ? this.mon.eyeFreeLine() : ''}
      ${this.mon.resultHtml(r)}
      ${bp}${this.mon.resultPromoHtml(r)}
      ${this.recLine()}
      ${r.netLost ? '<div class="vsNote vsNetLost">あなたの通信が切れたので、この対戦は無効試合です(勝ち負け・BP なし)</div>' : r.oppStall ? '<div class="vsNote vsNetLost">相手の通信が30秒止まったので、相手の切断としてあなたの勝ちです</div>' : ''}<div class="vsNote">${esc(rk)}</div>
      ${r.o === 'w' && !r.bot ? '<button class="cBtn vsBrag" data-a="brag">X で勝ちを自慢する</button>' : ''}
      <button class="cGo" data-a="again">もう一戦</button>
      <div class="cRow2"><button class="cBtn" data-a="menu">対戦の画面へ</button><button class="cBtn vsGray" data-a="quit">やめる</button></div>
    </div>`);
    this.mon.topGlAfter();   // 12/5 monet1213 VS の札で「上位100人のグラブ」を押していたら、シーズンの品のその品を開く
  }

  // 12/1 持ち主「オンライン対戦ですが勝ったら戦績を自慢できるようにツイートができる機能を入れてください」: 勝った結果の画面の「X で勝ちを自慢する」。
  //   結果の絵(1200x630)と文(位置・UZR・通算・連勝・順位・ハッシュタグ・URL)を作り、守備の試合と同じ共有の画面(share_x.js の sheet)で出す
  async brag() {
    const r = this.lastRes; if (!r || r.o !== 'w') return;
    let X; try { X = await import('./share_x.js?v=1128n'); } catch (e) { console.warn('share', e); return; }
    const R = this.rec, rk = R.rk || { w: 0, l: 0, d: 0 };
    const W = Math.max(rk.w || 0, 0), L = rk.l || 0, D = rk.d || 0, ks = R.ks || 0, rank = this._myRank || null;
    const P = vsParkOf(this.net.now()), st = STADIUMS.find((x) => x.id === P.id) || STADIUMS[0];
    const pos = POS_L[r.pos] || '', ua = uTxt(r.T.a), ub = uTxt(r.T.b);
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 630;
    const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 630); bg.addColorStop(0, '#14275e'); bg.addColorStop(1, '#070f2b'); g.fillStyle = bg; g.fillRect(0, 0, 1200, 630);
    g.strokeStyle = '#f2c94c'; g.lineWidth = 10; g.strokeRect(18, 18, 1164, 594);
    const F = '"Dela Gothic One","M PLUS Rounded 1c",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#9fd0ff'; g.font = `40px ${F}`; g.fillText('ぼくらのボールパーク オンライン対戦', 600, 80);
    g.font = `150px ${F}`; g.lineWidth = 14; g.strokeStyle = '#0a1638'; g.strokeText('勝ち!', 600, 210);
    const gold = g.createLinearGradient(0, 140, 0, 280); gold.addColorStop(0, '#fff7c8'); gold.addColorStop(1, '#f2b01e'); g.fillStyle = gold; g.fillText('勝ち!', 600, 210);
    g.fillStyle = '#fff'; g.font = `52px ${F}`; g.fillText(`UZR ${ua}  対  ${ub}`, 600, 330);
    g.font = `38px ${F}`; g.fillStyle = '#e6eeff'; g.fillText(`${pos}・${st.name || ''}`, 600, 395);
    const rec = `通算 ${W}勝${L}敗${D}分` + (ks >= 2 ? `・${ks}連勝中` : '') + (rank ? `・勝ち越し${rank}位` : '');
    g.font = `46px ${F}`; g.fillStyle = '#ffe28a'; g.fillText(rec, 600, 470);
    g.font = `30px ${F}`; g.fillStyle = '#9fd0ff'; g.fillText('同じ打球を2人で守って、UZRで勝負', 600, 545);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const body = `ぼくらのボールパークのオンライン対戦で勝ちました⚾\n${pos}で UZR ${ua} 対 ${ub}\n${rec}`;
    X.sheet({ blob, name: 'bokura_vs_win.png', text: X.withTags(body + '\n#オンライン対戦'), alt: '対戦の結果' });
  }

  // ------------------------------------------------ ランキング(勝ち越し数・12/2 累計 UZR)
  async openRank() {
    this.state = 'rank';
    const P = vsParkOf(this.net.now()), kind = this.rkKind || 's';
    const head = `${this.bg(P.id)}<div class="carSheet vsSheet"><div class="cTop"><button class="cBack" data-a="menu">戻る</button><h1 class="cLogo">ランキング</h1></div>${this.tabsHtml()}`;
    this.show(head + '<div class="vsNote">読み込み中…</div></div>');
    const B = await this.prof.board(kind);
    if (this.state !== 'rank' || (this.rkKind || 's') !== kind) return;
    this._rk = { head, rows: B.rows, why: B.why, kind };
    this.paintRank();
    Ugc.flush(this.ugcOpt()).catch(() => {});   // 12/1 送れなかった通報を送り直す(待たない)
  }
  paintRank() {
    if (this.state !== 'rank' || !this._rk) return;
    const { head, rows, why, kind } = this._rk, me = this.net.uid(), R = this.rec, top = this.el ? this.el.scrollTop : 0;
    const th = kind === 'uz' ? '<th>順位</th><th>名前</th><th>累計UZR</th><th>1試合</th><th>試合</th>' : '<th>順位</th><th>名前</th><th>勝ち越し</th><th>勝-敗-分</th><th>累計UZR</th>';
    const body = rows && rows.length ? `<table class="cRankT vsRankT vsRk-${kind}"><thead><tr>${th}</tr></thead><tbody>${rows.map((e, k) => this.rankRow(e, k, me, kind, 'rank')).join('')}</tbody></table>`
      : `<div class="vsNote">${esc(why || 'まだだれもいません')}</div>`;
    const s = R.rk.w - R.rk.l;
    this.show(head + body + `<div class="vsMyRk"></div><div class="vsNote">あなた(ランキングの数): 勝ち越し${s > 0 ? '+' : ''}${s}(${R.rk.w}-${R.rk.l}-${R.rk.d})・累計UZR ${uzTxt(R.uz || 0)}<br>2人の結果がそろった対戦だけを数えます(${MFIX ? '' : 'ボット戦・'}無効試合は数えません)。名前の枠・称号はロッカーの着せ替え(見た目だけ)。行を押すとプロフィールが開きます</div>${Ugc.unhideLinkHtml()}</div>`);
    if (this.el) this.el.scrollTop = top;
    this.paintMyRank(kind);
  }
}

let V = null;
if (!params.has('novs')) {
  V = new Versus();
  if (!NORPFIX) { const prev = window.__bpBack; window.__bpBack = () => { try { if (V.rpBack()) return true; } catch (e) { /* */ } return typeof prev === 'function' ? !!prev() : false; }; }   // 12/7 rpfix1216
  window.__vs = {
    get v() { return V; }, get prof() { return V.prof; }, get state() { return V.state; }, get m() { return V.m; }, get rec() { return V.rec; }, get log() { return V.log; }, get last() { return V.lastRes; }, get net() { return V.net.stats; },
    get mon() { return V.mon; }, rpBusy: () => V.rpBusy(), open: () => V.open(), go: () => V.go(), search: () => V.search(), setWant: (p) => { V.rec.want = p; LS.set(KEY, V.rec); }, vsParkOf, vsPool, pickPos, ballSeed, scenesOf, rpEnc, rpDec, BALLS, BANDS, candSeed, sceneText, myCos, menuOf, midVer, VS_VER, qTag, qVerOk,
  };
}
export default V;
// 12/3 戦績の数字を札の幅に収める: 勝・敗・分の大きな数字の行と、勝率などの右の値を、はみ出なくなるまで 1px ずつ小さくする(何桁でも 1 行のまま)
function fitRec(root) {
  try {
    for (const row of root.querySelectorAll('.vsRecBig')) {
      const sp = [...row.querySelectorAll('span')]; if (!sp.length) continue;
      const sm = [...row.querySelectorAll('small')];
      sp.forEach((x) => { x.style.fontSize = ''; }); sm.forEach((x) => { x.style.fontSize = ''; }); row.style.gap = '';
      let fs = parseFloat(getComputedStyle(sp[0]).fontSize) || 24, n = 0;
      while (row.scrollWidth > row.clientWidth + 1 && fs > 7 && n++ < 40) { fs -= 1; sp.forEach((x) => { x.style.fontSize = fs + 'px'; }); sm.forEach((x) => { x.style.fontSize = Math.max(7, Math.round(fs * 0.5)) + 'px'; }); if (fs < 14) row.style.gap = '2px'; }
    }
    for (const dd of root.querySelectorAll('.vsRecRows dd')) {
      dd.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(dd).fontSize) || 14, n = 0;
      while (dd.scrollWidth > dd.clientWidth + 1 && fs > 8 && n++ < 30) { fs -= 1; dd.style.fontSize = fs + 'px'; }
    }
  } catch (e) { /* */ }
}
