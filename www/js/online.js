// 11/28 案3「球場にほかの人がいる」(持ち主 15 時「もっといい感じに進めて」)。docs/アプリ化の引き継ぎ.md の「11/28 球場にほかの人がいる」
// 球場めぐり(歩く)・客席・観戦の間だけ、同じ球場にいるほかの人の選手が見える。ユニフォーム・グラブ・カードの枠(名札の縁)・称号がそのまま見える。
// 決まったスタンプ 5 つと手を振る。11/29 から文字のチャットは js/chat.js(球場ごと。同じログイン・同じ見えなくした人の一覧を使う)。名前は短い表示名(使えない言葉は「名無しの野球好き」)。
// 仕組み: Firebase(らくがき運動会と同じ oekakirace)の Realtime Database を SDK なしの REST で使う(ブラウザ・iOS・Android で同じ)。
//   置き場所 bokura_online/v1/{球場}/{匿名ログインの uid} = { t: サーバーの時刻, x y z: 位置, h: 向き, a: 姿(0 立つ・歩く 1 座る), k: 列(x を 50 m ごと),
//                                                       n: 表示名, c: 見た目の id(グラブの色|柄|ユニフォーム|枠|称号), s: スタンプ, q: スタンプの番号, w: 手を振った番号 }
//   書く: 動いている間 2.5 秒に 1 回・止まっている間 15 秒に 1 回(PATCH、答えの中身なし)。スタンプ・手を振るはすぐ(ルールで 0.9 秒に 1 回まで)。
//   読む: 自分の列 ±1(左右 50〜100 m)の人だけを 1 本の流れ(EventSource)で受ける。列が替わったら読み直す。
//   消える: 閉じる・裏へ回す・守備を始める・タイトルへ戻る時に自分の行を消す(keepalive の DELETE)。消せずに落ちた時は、40 秒届かない人は出さず、
//          2 分より古い行は見た人が消す(ルールで 2 分より古い行だけは誰でも消せる)。
// 安全: 送るのは乱数の uid・位置・見た目の id・決まったスタンプの番号・表示名だけ。受けた名前も端末で汚い言葉を弾き直す。
//   迷惑な人は一時停止の「近くの人」から「見えなくする」(端末に覚える r4walk.online.v1 の hide)。一時停止で「ほかの人を表示しない」も選べる(表示しない時は送りもしない)。
// 軽さ: 近い順に PC 12 人・スマホ 8 人まで(50 m / 40 m の中)。近い人は 5 つの部品(体・手足)、22 m より遠い人は 1 つにまとめた軽い形。材質は全員で 1 つ。
// ?noonline=1 で入れない。試験は window.__online。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as Gear from './gear.js?v=1130a';   // 11/28 夜 道具ガチャ: 付けているグラブ(c の 6 つ目)の色とレア度の光

const API_KEY = 'AIzaSyC4yXnCeOvQZarFHz-0KKk5_szykky3yJk';   // 公開してよい識別子(js/ranking.js と同じ)
const DB = (() => { const d = new URLSearchParams(location.search).get('onlinedb'); return d && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(d) ? d : 'https://oekakirace-default-rtdb.asia-southeast1.firebasedatabase.app'; })();   // ?onlinedb= は手元の試験のサーバーだけ
const ROOT = 'bokura_online/v1';
const AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + API_KEY;
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token?key=' + API_KEY;
const K_AUTH = 'r4walk.rank.auth';   // js/ranking.js と同じ匿名ログインを使う(1 端末 1 つの uid)
const K_SET = 'r4walk.online.v1';
const params = new URLSearchParams(location.search);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const CELL = 50;                       // 列の幅(m)
// 11/29 すぐに近い動き(持ち主「リアルタイムに相手が動いているのとか見れるように」): 動いている間、近く(20 m)に人がいれば 0.25 秒・遠くにだけいれば 1 秒・
// 誰もいなければ 2.5 秒に 1 回。止まっている間は 15 秒に 1 回。ルールが前の形(0.9 秒に 1 回まで・新しい項目なし)の時は、断られたのを見て前の送り方に戻す(this.v2 = false)。
const MOVE_NEAR_MS = 200, MOVE_FAR_MS = 670, MOVE_MS = 2500, IDLE_MS = 15000, GAP_MS = 200, GAP_OLD_MS = 1000, NEAR_M = 20;
// 11/29 夕 アプリ(iOS・Android)は「殴る」を出さない・受けても見せない(年齢区分: Apple の表で「まれなアニメ・ファンタジーの暴力」は 9+。4+・IARC の一番下を保つ)。
// shop/config.js の noPunch(make_www.py が書く)か ?nopunch=1。ブラウザ版は今のまま。警備員はグラウンドの立ち入りでは来る。
export const NOPUNCH = (() => { try { return /[?&]nopunch=1/.test(location.search) || !!(window.IPPOME_APP && window.IPPOME_APP.noPunch); } catch (e) { return false; } })();
export const EMOTES = [   // 身ぶり(e の番号 = 並びの番号。0 は使わない)。tgt: 相手に向けてする物。near: 相手との距離の上限(m)
  null,
  { k: 'hifive', t: 'ハイタッチ', i: '✋', tgt: true, near: 3 },
  { k: 'shoulder', t: '肩を組む', i: '🤝', tgt: true, near: 3 },
  { k: 'clap', t: '拍手', i: '👏' },
  { k: 'point', t: '指さし', i: '👉', tgt: true, near: 30 },
  { k: 'bow', t: 'お辞儀', i: '🙇' },
  { k: 'guts', t: 'ガッツポーズ', i: '💪' },
  { k: 'cheer', t: '一緒に応援', i: '📣' },
  { k: 'punch', t: '殴る', i: '👊', tgt: true, near: 2.4, hidden: NOPUNCH },
  { k: 'catch', t: 'ボールを掲げる', i: '⚾', hidden: true },
  { k: 'fcatch', t: '打球を捕った', i: '⚾', hidden: true },     // 11/29 夜 グラウンドで打球を捕った(js/interfere.js。本人の試合ではアウト)
  { k: 'hrcatch', t: 'ホームランボール', i: '⚾', hidden: true },  // 11/29 夜 客席でホームランボールを捕った(記念ボール)
  { k: 'ticket', t: 'ボールを取る権利', i: '🎟️', hidden: true },   // 11/29 夜 券(ボールが飛んでくる権利)を使った。同じ球場の人の画面に場内放送の札(js/standcatch.js・social.js)
];
const STALE_MS = 40000, CLEAN_MS = 125000;
const DELAY_MS = 2800;                 // 前の送り方(2.5 秒に 1 回)の人は 2.8 秒遅れで。11/29 から届く間の長さに合わせて 0.35 秒から(Peer.delay)
const MAX_N = +(params.get('onlinemax') || (IS_TOUCH ? 8 : 12));
// 11/29 夜 持ち主「ルームは1つで」: 同じ球場の人は 1 つの部屋で、場所(列)に関係なく全員を読む・全員に届く。描くのは近い順に MAX_N 人だけ(距離の上限なし)。
//   ?colread=1 で前の形(自分の列 ±1 だけ読む・50 m / 40 m の中だけ描く)。ルールは変えなくてよい(部屋の .read は前から部屋全体を読める)
const ONE_ROOM = !params.has('colread');
const TERMS_V = 1, TERMS_URL = 'https://yurustudio.github.io/bokuranoballpark/play/terms_online.html';   // 11/29 夜 オンラインの決まり(版を上げるとまた同意を聞く)
const ROOM_CAP = Math.max(1, +(params.get('roomcap') || 20)), ROOM_MAX = 6;   // 11/29 夜 1 部屋 20 人まで・6 部屋まで
const RADIUS = ONE_ROOM ? Infinity : IS_TOUCH ? 40 : 50, FAR = 22, LABEL_FAR = 30;
const ROOMS = ['koshien', 'dome', 'park', 'ring', 'railside', 'bowl', 'north', 'roof', 'bay', 'shore', 'grove', 'canal'];
export const STAMPS = [
  { t: 'ナイス!', bg: '#ffd23a', fg: '#3a2300' },
  { t: '👏', bg: '#ffffff', fg: '#000' },
  { t: '⚾', bg: '#ffffff', fg: '#000' },
  { t: 'がんばれ!', bg: '#ff6b6b', fg: '#fff' },
  { t: 'ありがとう', bg: '#7fd4ff', fg: '#0b2a40' },
];
export const NONAME = '名無しの野球好き';
const BAD = /(死ね|しね|氏ね|殺す|ころす|ちんこ|ちんぽ|まんこ|セックス|せっくす|うんこ|きちがい|キチガイ|ガイジ|がいじ|fuck|shit|nigger|sex|porn|bitch|https?|www|\.com|line|ライン|ツイッター|インスタ|lineid)/i;
// 名前の小窓の確かめ(なりすまし・汚い言葉・個人の情報・記号)。通れば { ok, name }
const IMPERSONATE = /(運営|公式|管理人|管理者|スタッフ|ゆるすたじお|ユルスタジオ|yuru|official|admin|staff|gm|モデレーター|サポート)/i;
export function nameOk(v) {
  const raw = String(v || '').normalize('NFKC').trim();
  if (!raw) return { ok: false, why: 'ニックネームを入れてください' };
  if (/[@＠<>&"'`\/{}\[\]#:;=]|https?|www\.|\.com/i.test(raw)) return { ok: false, why: '記号や URL は使えません' };
  if (/\d{4,}/.test(raw)) return { ok: false, why: '数字の並び(電話番号など)は使えません' };
  if (IMPERSONATE.test(raw.replace(/\s/g, ''))) return { ok: false, why: '運営・公式などと まぎらわしい名前は使えません' };
  try { const C = window.__chat && window.__chat.checkOut; if (C) { const r = C(raw); if (!r.ok && (r.why === 'bad' || r.why === 'personal')) return { ok: false, why: r.why === 'bad' ? 'その言葉は使えません' : '個人の情報らしき物は使えません' }; } } catch (e) { /* */ }
  const n = cleanName(raw); if (n === NONAME) return { ok: false, why: 'その名前は使えません' };
  return { ok: true, name: n };
}
export function cleanName(n) {
  let s = String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} ー・-]/gu, '').replace(/\s+/g, ' ').trim();
  s = [...s].slice(0, 8).join('');
  if (!s || BAD.test(s.replace(/\s/g, '')) || /\d{4,}/.test(s)) return NONAME;   // 数字の並び(電話・ID)も出さない
  return s;
}

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても遊べる */ } },
};
const setting = () => Object.assign({ on: true, name: '', hide: [] }, LS.get(K_SET, {}));
const saveSetting = (s) => LS.set(K_SET, s);
const app = () => window.__app || null;
const cos = () => window.__bpCos || null;

export const stats = { writes: 0, writeFail: 0, events: 0, bytesIn: 0, bytesOut: 0, streams: 0, deletes: 0, cleaned: 0, t0: performance.now() };

// ---------------------------------------------------------------- 匿名ログイン(ranking.js と同じ形で覚える)
// 12/8 onlinefix1217(Discord「オンラインがエラーになると、読み込みが長く、アプリを立ち上げ直さないといけない」): ログインの通信に時間の上限が無かった。
//   電波が弱い・つながっているのに通らない時は、返事が来ないまま iOS で 60 秒・Android ではもっと長く待ち、その間はこの 1 本(tokP)を
//   オンライン対戦・ランキング・球場のほかの人・チャットのすべてが待っていた。→ 10 秒で打ち切って失敗にする(次に呼んだ時にまた取り直す)。?noonlinefix=1 で前の形
const OFIX = !params.has('noonlinefix'), AUTH_MS = 10000;
let tokP = null;
function token(force) { if (!tokP) tokP = token0(force).finally(() => { tokP = null; }); return tokP; }
async function post(url, body, json) {
  const ac = OFIX ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), AUTH_MS) : 0;
  let r;
  try {
    try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': json ? 'application/json' : 'application/x-www-form-urlencoded' }, body, signal: ac ? ac.signal : undefined }); }
    catch (e) { if (!OFIX) throw e; throw Object.assign(new Error(ac.signal.aborted ? 'auth timeout' : 'auth offline'), { code: 'offline' }); }
    if (!r.ok) throw new Error('auth ' + r.status);
    try { return await r.json(); } catch (e) { if (OFIX && ac.signal.aborted) throw Object.assign(new Error('auth timeout'), { code: 'offline' }); throw e; }
  } finally { clearTimeout(tm); }
}
async function token0(force) {
  let a = LS.get(K_AUTH, null);
  if (!force && a && a.idToken && a.exp > Date.now() + 120000) return a;
  if (a && a.refreshToken) {
    try {
      const j = await post(TOKEN_URL, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refreshToken));
      a = { uid: j.user_id || a.uid, idToken: j.id_token, refreshToken: j.refresh_token || a.refreshToken, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
      LS.set(K_AUTH, a); return a;
    } catch (e) { if (OFIX && e && e.code === 'offline') throw e; /* 作り直す */ }   // 12/8 onlinefix1217 つながらない・時間切れの時は作り直さない(新しい uid になって戦績・ランキングの行と離れないように)
  }
  const j = await post(AUTH_URL, JSON.stringify({ returnSecureToken: true }), true);
  a = { uid: j.localId, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 };
  LS.set(K_AUTH, a);
  return a;
}

// ---------------------------------------------------------------- 見た目(着せ替えの id から色)
const DEF_UNI = { jersey: 0xf2f2ee, pants: 0xf2f2ee, under: 0x1b2a4e, sock: 0x1b2a4e, belt: 0x1b2a4e, pipe: 0x1b2a4e };
const FRAMES = {   // 名札の縁(locker.css の .bpFr-* と同じ色)
  basic: { g: ['#f6c437', '#fff3b0', '#b07a10'], b: '#082a72' }, wood: { g: ['#8a5a2b', '#c98f55', '#8a5a2b'], b: '#2a1a10' },
  silver: { g: ['#6d7684', '#f4f7fb', '#8d97a5', '#ffffff'], b: '#1a2230' }, gold: { g: ['#a8761a', '#ffe08a', '#c9971f', '#fff6c8'], b: '#2a1a02' },
  night: { g: ['#ffe9a3', '#3a7bff', '#0b1630'], b: '#050a18' }, field: { g: ['#2f7d32', '#4caf50', '#2f7d32'], b: '#1f3a12' },
  rainbow: { g: ['#ff4b4b', '#ffd23a', '#39d353', '#4fb3ff', '#b05cff'], b: '#0b0a30' }, snow: { g: ['#ffffff', '#bcd7ff', '#6f9ad8', '#ffffff'], b: '#061430' },
  newyear: { g: ['#c7202c', '#e9b923', '#ffffff', '#e9b923', '#c7202c'], b: '#3a0508' }, camp: { g: ['#9fd0ff', '#ffffff', '#7ea84a', '#4e7a2a'], b: '#1f4a20' },
  pass: { g: ['#4b1f7a', '#e9b923', '#b48cff', '#e9b923'], b: '#160828' }, ball: { g: ['#ffffff', '#c8102e', '#ffffff'], b: '#0b2160' },
  hof: { g: ['#1a1a1a', '#e9b923', '#5a4510', '#e9b923'], b: '#0a0806' },
};
function lookOf(c) {
  const [gc, gp, uni, fr, ti, gr] = String(c || '').split('|');
  const C = cos(), get = (id, kind) => { const x = C && C.get(id); return x && x.kind === kind ? x : null; };
  let g = get(gc, 'gcolor') || { c: 0x8a5528, st: 0xf3ecdb }; const p = get(gp, 'gpat') || { p: 0 }, u = get(uni, 'uni'), t = get(ti, 'title');
  // 11/28 夜 道具ガチャのグラブ: 着せ替えのグラブの色が初めの茶色なら、道具の色にする。SR・SSR は手元が光る
  const gi = Gear.BY_ID[gr] && Gear.BY_ID[gr].slot === 'glove' ? Gear.BY_ID[gr] : null;
  if (gi && (!gc || gc === 'gc_brown')) g = { c: parseInt(gi.col.slice(1), 16), st: g.st };
  const frame = FRAMES[String(fr || '').replace(/^frame_/, '')] ? String(fr).replace(/^frame_/, '') : 'basic';
  return { glove: g.c, stitch: g.st, pat: p.p ? (p.pc === -1 || p.pc == null ? null : p.pc) : null, patId: p.p || 0, uni: Object.assign({}, DEF_UNI, (u && u.u) || {}), frame, title: t && t.id !== 'title_none' ? t.name : '', gearRar: gi ? gi.rar : '' };
}
// 自分の見た目(持っている物だけ。持っていない物は初めの物)
function myLook() {
  const C = cos(); if (!C) return 'gc_brown|gp_plain|uni_home|frame_basic|title_none';
  const e = C.eq(), ok = (id, d) => { try { return id && C.get(id) && C.owned(id) ? id : d; } catch (er) { return d; } };
  let gr = ''; try { const S = Gear.load(); gr = S.eq.glove && S.own[S.eq.glove] ? S.eq.glove : ''; } catch (er) { /* なし */ }
  return [ok(e.gcolor, 'gc_brown'), ok(e.gpat, 'gp_plain'), ok(e.uni, 'uni_home'), ok(e.frame, 'frame_basic'), ok(e.title, 'title_none')].join('|') + (gr ? '|' + gr : '');
}

// ---------------------------------------------------------------- 選手の形(簡単な形。色は頂点の色、材質は全員で 1 つ)
let MAT = null;
const mat = () => { if (!MAT) { MAT = new THREE.MeshLambertMaterial({ vertexColors: true }); MAT.color.setScalar(1.25); MAT.emissive.setHex(0x202020); } return MAT; };   // 逆光でも服の色が分かるよう少し明るく
const SKIN = 0xe0ac84;
function paint(geo, hex, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
  const n = g.attributes.position.count, col = new Uint8Array(n * 3), c = new THREE.Color(), p = g.attributes.position;   // 色は 1 色 1 バイト(記憶を小さく)
  for (let i = 0; i < n; i += 3) {
    let h = hex;
    if (fn) { const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; h = fn(cx, cy, cz, hex); }
    c.setHex(h).convertSRGBToLinear();
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r * 255; col[(i + k) * 3 + 1] = c.g * 255; col[(i + k) * 3 + 2] = c.b * 255; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const at = (g, x, y, z, rx = 0) => { if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };
function legGeo(L, side) {
  const u = L.uni;
  return mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 6, 1, true), 0, -0.25, 0), u.pants),
    paint(at(new THREE.CylinderGeometry(0.07, 0.06, 0.36, 6, 1, true), 0, -0.67, 0), u.sock),
    paint(at(new THREE.BoxGeometry(0.11, 0.08, 0.25), 0, -0.88, -0.05), 0x161616),
  ]);
}
function armGeo(L, side, glove) {
  const u = L.uni, parts = [
    paint(at(new THREE.CylinderGeometry(0.068, 0.06, 0.26, 6, 1, true), 0, -0.12, 0), u.jersey),
    paint(at(new THREE.CylinderGeometry(0.048, 0.042, 0.3, 6, 1, true), 0, -0.4, 0), SKIN),
    paint(at(new THREE.SphereGeometry(0.05, 6, 4), 0, -0.58, 0), SKIN),
  ];
  if (glove) {   // グラブ(手に持つ)。柄は帯と点で
    const gg = new THREE.SphereGeometry(0.11, 8, 6); gg.scale(0.62, 1.15, 1); gg.translate(side * 0.04, -0.64, -0.02);
    const pat = L.pat, pid = L.patId;
    parts.push(paint(gg, L.glove, (x, y, z, h) => {
      if (pid && pat != null) {
        const ly = y + 0.64, lz = z + 0.02;
        if (pid === 6 && Math.abs((lz * 60) % 1) < 0.35) return pat;               // 縦じま
        if (pid === 7 && ((Math.floor(ly * 30) + Math.floor(lz * 30)) & 1)) return pat;   // 市松
        if (pid === 9 && lz < 0) return pat;                                       // 2 色
        if ((pid === 1 || pid === 2 || pid === 4 || pid === 8 || pid === 10) && Math.abs(Math.sin(ly * 90) * Math.cos(lz * 80)) > 0.82) return pat;   // 散らした柄
        if (pid === 5 && Math.sin(ly * 40 + lz * 30) > 0.3) return pat;           // 迷彩
      }
      if (pid === 3 && y < -0.66) return 0xff7a18;   // 炎
      return Math.abs(y + 0.64) < 0.012 ? L.stitch : h;   // 真ん中の糸
    }));
  }
  return mergeGeometries(parts);
}
function bodyGeo(L) {
  const u = L.uni, stripe = u.stripe;
  return mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.17, 0.165, 0.2, 10, 1, true), 0, 0.98, 0), u.pants),
    paint(at(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 10, 1, true), 0, 1.09, 0), u.belt),
    paint(at(new THREE.CylinderGeometry(0.21, 0.175, 0.5, 20, 1), 0, 1.36, 0), u.jersey, stripe != null ? (x, y, z, h) => (Math.abs(Math.atan2(x, z) * 20 / Math.PI) % 2 < 0.5 ? stripe : h) : null),
    paint(at(new THREE.CylinderGeometry(0.215, 0.215, 0.04, 12, 1, true), 0, 1.6, 0), u.pipe),
    paint(at(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 6, 1, true), 0, 1.65, 0), SKIN),
    paint(at(new THREE.SphereGeometry(0.12, 10, 7), 0, 1.76, 0), SKIN),
    paint(at(new THREE.SphereGeometry(0.128, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.79, 0), u.under),
    paint(at(new THREE.BoxGeometry(0.2, 0.018, 0.13), 0, 1.8, -0.15), u.under),
  ]);
}
const HIP = 0.92, SH_Y = 1.55, SH_X = 0.255;
function buildFigure(L) {
  const root = new THREE.Group(), near = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo(L), mat());
  const mk = (geo, x, y) => { const m = new THREE.Mesh(geo, mat()); m.position.set(x, y, 0); return m; };
  const legL = mk(legGeo(L, -1), -0.09, HIP), legR = mk(legGeo(L, 1), 0.09, HIP);
  const armL = mk(armGeo(L, -1, true), -SH_X, SH_Y), armR = mk(armGeo(L, 1, false), SH_X, SH_Y);
  near.add(body, legL, legR, armL, armR);
  // 遠い時の 1 つにまとめた形(手足は下ろしたまま)
  const place = (g, x, y) => { const c = g.clone(); c.translate(x, y, 0); return c; };
  const farGeo = mergeGeometries([body.geometry, place(legL.geometry, -0.09, HIP), place(legR.geometry, 0.09, HIP), place(armL.geometry, -SH_X, SH_Y), place(armR.geometry, SH_X, SH_Y)]);
  const far = new THREE.Mesh(farGeo, mat()); far.visible = false;
  root.add(near, far);
  // 11/28 夜 SR・SSR のグラブは手元に小さな光(絵はレア度ごとに 1 枚を全員で使う。近い時だけ)
  if (L.gearRar === 'SR' || L.gearRar === 'SSR') { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(L.gearRar), depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })); s.scale.setScalar(L.gearRar === 'SSR' ? 0.55 : 0.42); s.position.set(-0.04, -0.64, -0.02); armL.add(s); }
  // 11/29 夜 捕った球(グラブの中の白い球。掲げる身ぶりの間だけ)
  const ballM = new THREE.Mesh(paint(new THREE.SphereGeometry(0.037, 8, 6), 0xffffff), mat()); ballM.position.set(0.02, -0.7, -0.09); ballM.visible = false; armL.add(ballM);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.matrixAutoUpdate = true; } });
  return { root, near, far, body, legL, legR, armL, armR, ballM };
}
const GLOW_TX = {};
function glowTex(r) {
  if (GLOW_TX[r]) return GLOW_TX[r];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  const c = r === 'SSR' ? '255,200,60' : '190,110,255'; gr.addColorStop(0, `rgba(${c},0.95)`); gr.addColorStop(0.35, `rgba(${c},0.45)`); gr.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.userData.shared = true; GLOW_TX[r] = tx;
  return tx;
}
function disposeFigure(F) { F.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); if (o.isSprite) { if (o.material.map && !o.material.map.userData.shared) o.material.map.dispose(); o.material.dispose(); } }); }

// 名札(カードの枠の色の縁・名前・称号)
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function nameSprite(name, L) {
  const W = 256, H = L.title ? 92 : 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = FRAMES[L.frame] || FRAMES.basic;
  const gr = g.createLinearGradient(0, 0, W, H); F.g.forEach((c, i) => gr.addColorStop(i / Math.max(1, F.g.length - 1), c));
  roundRect(g, 2, 2, W - 4, H - 4, 16); g.fillStyle = gr; g.fill();
  roundRect(g, 9, 9, W - 18, H - 18, 11); g.fillStyle = F.b; g.globalAlpha = 0.92; g.fill(); g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.font = '900 28px "Dela Gothic One", "Hiragino Sans", "Yu Gothic", sans-serif';
  g.fillText(name, W / 2, L.title ? 34 : H / 2 + 1, W - 30);
  if (L.title) { g.font = '700 19px "Hiragino Sans", "Yu Gothic", sans-serif'; g.fillStyle = '#ffd65a'; g.fillText(L.title, W / 2, 66, W - 30); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthWrite: false, transparent: true }));
  sp.scale.set(0.95, 0.95 * H / W, 1); sp.position.y = 2.12 + (L.title ? 0.05 : 0); sp.renderOrder = 5; sp.userData.ar = H / W;
  return sp;
}
// スタンプの絵(種類ごとに 1 枚、全員で使う)
const STAMP_TX = [];
function stampTex(i) {
  if (STAMP_TX[i]) return STAMP_TX[i];
  const S = STAMPS[i], cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  roundRect(g, 6, 6, 244, 100, 40); g.fillStyle = S.bg; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke();
  g.beginPath(); g.moveTo(112, 104); g.lineTo(128, 124); g.lineTo(144, 104); g.closePath(); g.fillStyle = S.bg; g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = S.fg;
  const emo = /\p{Extended_Pictographic}/u.test(S.t);
  g.font = emo ? '64px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif' : '900 40px "Dela Gothic One", "Hiragino Sans", "Yu Gothic", sans-serif';
  g.fillText(S.t, 128, 58, 220);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  tx.userData.shared = true;
  return (STAMP_TX[i] = tx);
}
const WAVE_I = -1;   // 手を振った時の吹き出し(👋)
let WAVE_TX = null;
const EMO_TX = {};
function emoTex(e) {   // 身ぶりの吹き出し(絵文字 1 つ)。種類ごとに 1 枚を全員で使う
  if (EMO_TX[e]) return EMO_TX[e];
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = EMOTES[e].k === 'punch' ? '#ffe1d6' : '#ffffff'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.font = '72px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(EMOTES[e].i, 64, 70);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.userData.shared = true; EMO_TX[e] = tx; return tx;
}
// 身ぶりの形(近い人の 5 つの部品を動かす)。E.t は始めてからの秒
export function poseEmote(F, E) {
  const k = EMOTES[E.e].k, t = E.t, s = Math.sin(t * 12);
  if (k === 'hifive') { const up = Math.min(1, t * 5); F.armR.rotation.x = -2.9 * up; F.armR.rotation.z = 0.15; }
  else if (k === 'shoulder') { F.armR.rotation.z = 1.75; F.armR.rotation.x = -0.3; }
  else if (k === 'clap') { F.armL.rotation.x = -1.2; F.armR.rotation.x = -1.2; F.armL.rotation.z = -0.35 - s * 0.3; F.armR.rotation.z = 0.35 + s * 0.3; }
  else if (k === 'point') { F.armR.rotation.x = -1.6; F.armR.rotation.z = 0.1; }
  else if (k === 'bow') { F.near.rotation.x = 0.42 * Math.sin(Math.min(Math.PI, t * 1.6)); }
  else if (k === 'guts') { F.armR.rotation.x = -2.6 - Math.max(0, Math.sin(t * 8)) * 0.4; F.armR.rotation.z = 0.5; }
  else if (k === 'cheer') { F.armL.rotation.z = -2.6 - s * 0.25; F.armR.rotation.z = 2.6 + s * 0.25; F.armL.rotation.x = 0; F.armR.rotation.x = 0; }
  else if (k === 'catch' || k === 'fcatch' || k === 'hrcatch') { F.armL.rotation.z = -2.7; F.armL.rotation.x = 0; if (F.ballM) F.ballM.visible = true; }   // 捕った球(グラブ)を高く掲げる。グラブに白い球
  else if (k === 'punch') { const th = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.4); F.armR.rotation.x = -1.55 * th; F.armL.rotation.x = -1.3 * th; F.near.rotation.x = 0.15 * th; }   // 両手で突き飛ばす形(痛い表現は出さない)
}
function waveTex() {
  if (WAVE_TX) return WAVE_TX;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '84px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.fillText('👋', 64, 70);
  WAVE_TX = new THREE.CanvasTexture(cv); WAVE_TX.colorSpace = THREE.SRGBColorSpace; WAVE_TX.userData.shared = true; return WAVE_TX;
}

// ---------------------------------------------------------------- ほかの人 1 人
const _v = new THREE.Vector3();
const hashJit = (a, b) => { let h = 7; for (const ch of String(a) + String(b)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) % 40000; };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
class Peer {
  constructor(uid) { this.uid = uid; this.d = {}; this.buf = []; this.gapAvg = 2500; this.emo = null; this.hit = 0; this.F = null; this.phase = Math.random() * 6; this.wave = 0; this.bub = null; this.bubT = 0; this.seenQ = null; this.seenW = null; this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.dist = 1e9; this.lastRecv = 0; this.lt = 0; }
  apply(d, now, off) {
    const first = this.d.t == null;
    Object.assign(this.d, d);
    const D = this.d; this.lastRecv = now;
    if (!Number.isFinite(D.x) || !Number.isFinite(D.z)) return;
    const lt = Number.isFinite(D.t) && off != null ? D.t - off : now;   // サーバーの時刻を端末の時刻へ
    const prev = this.buf[this.buf.length - 1];
    if (!prev || lt > prev.lt + 1) {
      if (D.j != null && this.gapAvg > 400) this.gapAvg = 400;   // 11/29 からの人(j を送る)は細かく送ってくる
      if (prev && (lt - prev.lt < 1500 || D.j == null) && lt - prev.lt < 4000) this.gapAvg += (Math.min(3000, lt - prev.lt) - this.gapAvg) * 0.3;   // 動いている間の届く間の長さ(止まっている間の 15 秒は数えない)
      this.buf.push({ lt, x: D.x, y: +D.y || 0, z: D.z, h: +D.h || 0, a: D.a | 0 });
    }
    if (this.buf.length > 16) this.buf.shift();
    this.lt = lt;
    // スタンプ・手を振る(初めて見た時の値は昔の物なので出さない)
    if (first) { this.seenQ = D.q; this.seenW = D.w; }
    else {
      if (D.q != null && D.q !== this.seenQ) { this.seenQ = D.q; if (D.s >= 0 && D.s < STAMPS.length) this.pending = D.s; }
      if (D.w != null && D.w !== this.seenW) { this.seenW = D.w; this.pendingWave = true; }
      if (D.es != null && D.es !== this.seenEs && typeof D.ev === 'string') { this.seenEs = D.es; this.newEv = D.ev; }
      if (D.eq != null && D.eq !== this.seenE && D.e >= 1 && D.e < EMOTES.length) { this.seenE = D.eq; if (!(NOPUNCH && EMOTES[D.e].k === 'punch')) this.newEmo = { e: D.e, o: D.o || '' }; }
    }
    if (first) { this.seenE = D.eq; this.seenEs = D.es; }
  }
  // 11/29 夜 持ち主「オンラインの人はリアルタイムで良い感じに動いているのが見れるように」: 新しい送り方(0.2〜0.25 秒ごと)の人は 0.2〜0.3 秒遅れでつなぎ、足りない所は速さで先読み
  delay() { return this.d.j != null && !params.has('oldlerp') ? 200 : Math.max(350, Math.min(DELAY_MS, this.gapAvg * 1.35 + 80)); }   // 新しい送り方の人は 0.2 秒遅れ + 速さで先読み
  sample(now) {
    const B = this.buf, rt = now - this.delay();
    if (!B.length) return null;
    // 届いた一番新しい位置より先: 前の速さで少し先を読む(0.5 秒まで)
    if (B.length >= 2 && rt > B[B.length - 1].lt) {
      const a = B[B.length - 2], b = B[B.length - 1], dt = (b.lt - a.lt) / 1000, ahead = Math.min(this.d.j != null ? Math.min(1.0, this.gapAvg / 1000 + 0.25) : 0.5, (rt - b.lt) / 1000);   // 先読みは 届く間 + 0.25 秒まで(その先は止まって待つ。次が届けば なめらかにつなぐ)
      // 11/30 次の行が来るはずの間(届く間の平均の 2 倍+0.5 秒)を過ぎても来ない = 止まった: 先読みをやめて最後の位置へ戻す
      //   (前は止まった人を先読みの分だけ先に置いたままにしていた。瞬間移動の後に 3 m ずれて止まり、ハイタッチの距離 3 m に届かなかった)
      const stale = !params.has('nostale') && rt - b.lt > (this.gapAvg || 250) * 2 + 500;   // 遅れて届く時に止まって見えないよう、届く間の 2 倍+0.5 秒まで待つ
      if (dt > 0 && dt < 3.5 && !stale) {
        const vx = (b.x - a.x) / dt, vz = (b.z - a.z) / dt, v = Math.hypot(vx, vz);
        if (v > 0.3 && v < 12) return { x: b.x + vx * ahead, y: b.y, z: b.z + vz * ahead, h: Math.atan2(-vx, -vz), a: b.a, v };
      }
      return { ...b, v: 0 };
    }
    if (rt <= B[0].lt || B.length === 1) return { ...B[0], v: 0 };
    for (let i = B.length - 1; i > 0; i--) {
      const a = B[i - 1], b = B[i];
      if (rt >= a.lt) {
        if (rt >= b.lt) return { ...b, v: 0 };
        const k = (rt - a.lt) / Math.max(1, b.lt - a.lt), dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz), dt = (b.lt - a.lt) / 1000;
        const v = dt > 0 ? dist / dt : 0;
        return { x: a.x + dx * k, y: a.y + (b.y - a.y) * k, z: a.z + dz * k, h: v > 0.4 ? Math.atan2(-dx, -dz) : a.h + angDiff(b.h, a.h) * k, a: k < 0.5 ? a.a : b.a, v: v > 12 ? 0 : v };
      }
    }
    return { ...B[B.length - 1], v: 0 };
  }
}

// ---------------------------------------------------------------- 本体
class Online {
  constructor() {
    this.S = setting();
    this.peers = new Map();
    this.group = new THREE.Group(); this.group.name = 'online';
    this.active = false; this.room = null; this.col = null; this.es = null; this.uid = null;
    this.off = null;            // サーバーの時刻 − 端末の時刻
    this.last = { t: 0, x: 0, z: 0, h: 0, a: -1, c: '', n: '' };
    this.q = 0; this.w = 0; this.eq = 0; this.v2 = null; this.sendBusy = false; this.queued = null; this.backoff = 0; this.retryAt = 0; this.cleanT = 0;
    this.shown = [];
    this.myWave = 0;
    this.css(); this.hud();
    const tryUi = () => { if (document.querySelector('#panel .sheet') && app() && app().ui) this.injectPause(); else setTimeout(tryUi, 300); };
    tryUi();
    addEventListener('pagehide', () => this.leave(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.leave(true); });
    addEventListener('keydown', (e) => this.onKey(e), true);
    const C = () => { if (cos() && cos().onChange) cos().onChange(() => { this.forceSend = true; }); else setTimeout(C, 500); };
    C();
    let lastT = performance.now();
    const loop = () => { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { this.tick(dt); } catch (e) { if (!this._warned) { this._warned = true; console.warn('online', e); } } };
    requestAnimationFrame(loop);
  }
  name() { const n = cleanName(this.S.name); return n; }
  // いま出してよいか: 球場めぐり・客席・観戦(歩く・座る・乗り物・休む)の最中だけ。守備・打席・タイトルの間は出さない
  want() { if (!(!!this.S.on && this.place())) return false; if (!this.termsOk()) { this.askTerms(); return false; } if (!this.nameReady()) { this.askName(); return false; } return true; }
  // 11/29 夜 持ち主「最初にニックネーム必須にしてください」: 使える名前(既定の「名無しの野球好き」は不可)を決めるまでオンラインに入らない
  nameReady() { if (params.has('noaskname')) return true; const n = this.S.name; return !!n && nameOk(n).ok; }
  // 11/29 夜 持ち主「オンラインは参加するうえで利用規約とかも出すようにしてください 一回書けば大丈夫です」: 初めてオンラインに入る時に 1 回だけ、
  //   オンラインの決まりの要点と全文(terms_online.html)へのつなぎ・「同意して入る」。同意は端末に残し(版 TERMS_V を上げた時だけまた出す)、
  //   同意しない時はこの間オンラインに入らない(1 人の球場で遊べる)。チャットも online.js の place を見るので同じ。アプリ(noPunch)では殴るの項目を出さない
  termsOk() { return params.has('noterms') || this.S.termsV === TERMS_V; }
  askTerms() {
    if (this.declined || document.getElementById('onlTerms')) return;
    const el = document.createElement('div'); el.id = 'onlTerms';
    const items = ['悪口・いやがらせ・性的な発言・差別はしない', '名前・住所・電話・学校・SNS の ID など 個人の情報を書かない', 'ほかのサイト・アプリ・SNS へ誘わない', '運営・公式・ほかの人に なりすまさない',
      'チャットは同じ球場の人 だれでも読めます', '困った時は 発言を押して「通報する」「この人を見えなくする」。一時停止で「表示しない」もできます', '決まりを破った発言は消し、くり返す人は使えなくすることがあります',
      ...(NOPUNCH ? [] : ['殴る・奪う・警備員などは ゲームの中の演出です(本当の暴力・盗みを すすめる物ではありません)']), '18 歳未満の人は 保護者の人と読んでから使ってください'];
    el.innerHTML = '<div class="bx"><b>オンラインの決まり</b><p class="s">同じ球場のほかの人と いっしょに過ごす前に読んでください。</p><ul>' + items.map((t) => `<li>${t}</li>`).join('') + '</ul>'
      + `<a class="full" href="${TERMS_URL}" target="_blank" rel="noopener">決まりの全文を読む(日本語・English・한국어)</a>`
      + '<button type="button" class="ok">同意して入る</button><button type="button" class="ng">同意しない(1 人で遊ぶ)</button></div>';
    const st = document.createElement('style'); st.textContent = `#onlTerms{position:fixed;inset:0;z-index:71;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
#onlTerms .bx{width:min(380px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);-webkit-overflow-scrolling:touch;overflow:auto;background:#0d1a33;color:#fff;border:2px solid #d9b84a;border-radius:16px;padding:16px;font:600 13px/1.6 "Hiragino Sans","Yu Gothic",sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#onlTerms b{display:block;text-align:center;font:900 17px/1.4 "Hiragino Sans","Yu Gothic",sans-serif;color:#ffd65a}#onlTerms .s{margin:4px 0 8px;color:#cfd8ea;font-size:12px;text-align:center}
#onlTerms ul{margin:0 0 10px;padding-left:1.2em}#onlTerms li{margin:0 0 4px}#onlTerms .full{display:block;text-align:center;color:#9fd2ff;font-size:12px;margin-bottom:10px}
#onlTerms .ok{width:100%;height:42px;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 15px sans-serif;cursor:pointer}
#onlTerms .ng{display:block;margin:8px auto 0;background:none;border:0;color:#9fb2d4;font-size:12px;text-decoration:underline;cursor:pointer}`;
    el.appendChild(st); document.body.appendChild(el);
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'keyup']) el.addEventListener(ev, (e) => e.stopPropagation(), ev === 'touchstart' ? { passive: true } : undefined);
    const fp = app() && app().freeplay; try { if (fp && fp.h && fp.h.setOverlay) fp.h.setOverlay(true); if (fp && fp.h && fp.h.releasePointer) fp.h.releasePointer(); } catch (e) { /* */ }
    const close = () => { el.remove(); try { if (fp && fp.h && fp.h.setOverlay) fp.h.setOverlay(false); } catch (e) { /* */ } };
    el.querySelector('.ok').addEventListener('click', (e) => { e.stopPropagation(); this.S.termsV = TERMS_V; this.S.termsAt = Date.now(); saveSetting(this.S); close(); });
    el.querySelector('.ng').addEventListener('click', (e) => { e.stopPropagation(); this.declined = true; close(); });
  }
  // 11/29 チャット(js/chat.js)も使う: 「表示する」の設定を見ずに、いまが球場めぐり・客席・観戦の場面か
  place() {
    const A = app(); if (!A || !A.ui || !A.player) return false;
    if (document.hidden || params.has('noonline')) return false;
    if (this.declined) return false;   // 決まりに同意しなかった(この間はオンラインもチャットも無し)
    if (navigator.onLine === false) return false;
    const ui = A.ui, m = ui && ui.app ? ui.app.mode : null;
    if (!/^(walk|sit|fprest)$/.test(m || '')) return false;   // 11/29 夜 乗り物(リリーフカーの仕事)の間は送らない(ほかの画面で、車なしの人がマウンドへ走って立って見えていた)
    if (!document.body.classList.contains('playing')) return false;   // タイトル・結果・選ぶ画面へ戻った(ui.playing(false))
    const title = document.getElementById('title'); if (title && !title.classList.contains('hide')) return false;
    if (A.replay && A.replay.on) return false;
    // 11/30 キャリアの結果の画面の間も遊ぶ形は walk のままで、ここが通ってオンラインに入って(ほかの人の姿を出し)、決まりの窓まで出ていた。
    //   次の試合を始めた時にその姿を片付けるのが絵の準備(main.js の modeWarm)と重なり、「第〇戦」の後に 20 秒固まっていた。キャリアの間(試合・結果・キャリアの画面)は出さない
    try { const C = window.__career; if (C && (C.active || C.booting || (C.ui && C.ui.isOpen && C.ui.isOpen()))) return false; } catch (e) { /* キャリアが無い */ }
    for (const id of ['carRes', 'carHub', 'result']) { const e = document.getElementById(id); if (e && !e.classList.contains('hide')) return false; }
    const room = ui.app.stadium || 'koshien'; if (!ROOMS.includes(room)) return false;
    return true;
  }
  mode() { const A = app(); return A && A.ui && A.ui.app ? A.ui.app.mode : null; }
  tick(dt) {
    const A = app(); if (!A || !A.scene) return;
    if (this.group.parent !== A.scene) A.scene.add(this.group);
    const want = this.want();
    if (want && !this.active) this.enter();
    else if (!want && this.active) this.leave();
    this.group.visible = this.active;
    this.paintHud();
    if (!this.active) return;
    const now = Date.now();
    this.maybeSend(now);
    if (!this.es && !this.listening && now > this.retryAt && this.uid) this.listen();
    else if (this.es && !ONE_ROOM) { const k = this.colOf(A.player.pos.x); if (k !== this.col && Math.abs(A.player.pos.x - (this.col * CELL + CELL / 2)) > CELL / 2 + 5) this.listen(); }
    this.render(dt, now);
  }
  colOf(x) { return Math.max(-100, Math.min(100, Math.floor(x / CELL))); }
  // 11/29 夜 持ち主「入る時名前を入力するようにしてください」: 名前がまだ無い人に、初めて球場に入った時 1 回だけ名前の小窓を出す(とばすも小さく残す)。
  //   決まり: 8 字まで・記号なし(cleanName)・汚い言葉と個人の情報(チャットと同じ確かめ)・なりすまし(運営・公式・YURU など)は使えない。あとで一時停止の「ほかの人」から変えられる
  askName() {
    if (this.nameReady() || this.declined || document.getElementById('onlNameAsk')) return;
    const el = document.createElement('div'); el.id = 'onlNameAsk';
    el.innerHTML = '<div class="bx"><b>ニックネームを決めてください</b><p>オンラインに入るには ニックネームが要ります。同じ球場のほかの人に、頭の上・チャット・場内放送で見える名前です(8 字まで・記号や URL・電話番号・運営/公式などは使えません)。</p>'
      + '<input type="text" maxlength="8" placeholder="例: ハル" aria-label="ニックネーム" enterkeyhint="done" autocomplete="off"><div class="er"></div>'
      + '<button type="button" class="ok">この名前で入る</button><button type="button" class="sk">やめる(1 人で遊ぶ)</button></div>';
    const st = document.createElement('style'); st.textContent = `#onlNameAsk{position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding-top:max(60px,12vh)}
#onlNameAsk .bx{width:min(340px,calc(100vw - 32px));max-height:calc(100dvh - 24px - max(60px,12vh));overflow:auto;background:#0d1a33;color:#fff;border:2px solid #d9b84a;border-radius:16px;padding:16px;font:600 14px/1.6 "Hiragino Sans","Yu Gothic",sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#onlNameAsk b{font:900 17px/1.4 "Hiragino Sans","Yu Gothic",sans-serif;color:#ffd65a}#onlNameAsk p{margin:6px 0 10px;font-size:12.5px;color:#cfd8ea}
#onlNameAsk input{width:100%;box-sizing:border-box;height:42px;border-radius:10px;border:2px solid #7fa3d9;padding:0 10px;font:700 17px sans-serif}
#onlNameAsk .er{min-height:18px;color:#ff9a9a;font-size:12px;margin:4px 0}
#onlNameAsk .ok{width:100%;height:42px;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 15px sans-serif;cursor:pointer}
#onlNameAsk .sk{margin-top:8px;background:none;border:0;color:#9fb2d4;font-size:12px;text-decoration:underline;cursor:pointer}`;
    el.appendChild(st); document.body.appendChild(el);
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'keyup']) el.addEventListener(ev, (e) => e.stopPropagation(), ev === 'touchstart' ? { passive: true } : undefined);
    const inp = el.querySelector('input'), er = el.querySelector('.er');
    const fp = app() && app().freeplay; try { if (fp && fp.h && fp.h.setOverlay) fp.h.setOverlay(true); if (fp && fp.h && fp.h.releasePointer) fp.h.releasePointer(); } catch (e) { /* */ }
    const close = () => { el.remove(); this.S.askedName = true; saveSetting(this.S); try { if (fp && fp.h && fp.h.setOverlay) fp.h.setOverlay(false); } catch (e) { /* */ } };
    const ok = () => { const r = nameOk(inp.value); if (!r.ok) { er.textContent = r.why; return; } this.setName(r.name); close(); };
    el.querySelector('.ok').addEventListener('click', (e) => { e.stopPropagation(); ok(); });
    el.querySelector('.sk').addEventListener('click', (e) => { e.stopPropagation(); this.declined = true; close(); });   // オンラインには入らない(決まりの「同意しない」と同じ)
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    setTimeout(() => { try { inp.focus(); } catch (e) { /* */ } }, 50);
  }
  async enter() {
    const base = app().ui.app.stadium || 'koshien';
    this.active = true; this.room = base; this.picking = true;
    this.last.t = 0; this.forceSend = true;
    try { const a = await token(); const r = await this.pickRoom(base, a); if (this.active) this.room = r; this.uid = a.uid; } catch (e) { this.retryAt = Date.now() + 30000; this.uid = null; setTimeout(() => { if (this.active && !this.uid) { this.active = false; } }, 30000); }
    finally { this.picking = false; }
  }
  // 11/29 夜 持ち主「1部屋は20人まで」: 同じ球場で 20 人(40 秒の中に書いた行)を超えたら 2 つ目の部屋(koshien~2)・3 つ目…へ。
  //   空きのある一番若い部屋に入る。人が減っても、この球場にいる間は部屋を替えない(追い出さない)。
  //   ルールが ~2 を通さない時(公開前)は 1 つ目の部屋。前の版のアプリは 1 つ目の部屋に入る(?roomcap=1 で試験)
  async pickRoom(base, a) {
    if (this.roomPick && this.roomPick.base === base) return this.roomPick.room;
    let pick = base;
    for (let n = 1; n <= ROOM_MAX; n++) {
      const name = n === 1 ? base : `${base}~${n}`;
      let rows = null;
      try { const r = await fetch(`${DB}/${ROOT}/${name}.json?auth=${a.idToken}`); if (!r.ok) break; rows = (await r.json()) || {}; } catch (e) { break; }
      const sn = this.serverNow(), cnt = Object.entries(rows).filter(([k, v]) => k !== a.uid && v && Number.isFinite(v.t) && v.t > sn - 40000).length;
      stats.roomCounts = (stats.roomCounts || []).concat([[name, cnt]]).slice(-8);
      pick = name;
      if (cnt < ROOM_CAP) break;
    }
    this.roomPick = { base, room: pick };
    return pick;
  }
  leave(hard) {
    if (!this.active && !hard) return;
    const wasActive = this.active;
    this.active = false;
    if (this.es) { try { this.es.close(); } catch (e) { /* 閉じた */ } this.es = null; }
    for (const p of this.peers.values()) if (p.F) { this.group.remove(p.F.root); disposeFigure(p.F); }
    this.peers.clear(); this.shown = [];
    if (wasActive && this.uid && this.room) {   // 自分の行を消す(閉じる時も届くように keepalive)
      const a = LS.get(K_AUTH, null);
      if (a && a.idToken) { try { fetch(`${DB}/${ROOT}/${this.room}/${this.uid}.json?auth=${a.idToken}&print=silent`, { method: 'DELETE', keepalive: true }).catch(() => {}); stats.deletes++; } catch (e) { /* 消せなくても 40 秒で出なくなる */ } }
    }
    this.last.t = 0;
  }
  // ---------------------------------------------------------- 送る
  state() {
    const A = app(), P = A.player, m = this.mode();
    return { x: Math.round(P.pos.x * 10) / 10, y: Math.round(P.pos.y * 10) / 10, z: Math.round(P.pos.z * 10) / 10, h: Math.round((((P.yaw % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 100) / 100, a: m === 'sit' ? 1 : 0 };
  }
  // 投げた・捨てた(js/mischief.js から)。kind 't' = 投げた(始点 p・速さ v)・'d' = 捨てた(落ちた所 p)
  itemEvent(kind, id, p, v) {
    if (!/^[a-z0-9_]{1,16}$/.test(id || '')) return false;
    const r = (n) => Math.round(n * 10) / 10;
    const ev = kind === 't' ? `t|${id}|${r(p.x)}|${r(p.y)}|${r(p.z)}|${r(v.x)}|${r(v.y)}|${r(v.z)}` : `d|${id}|${r(p.x)}|${r(p.y)}|${r(p.z)}`;
    this.evSeq = ((this.evSeq || Math.floor(Math.random() * 1000)) + 1) % 999999; this.evQ = { ev, es: this.evSeq };
    this.forceSend = true; return true;
  }
  maybeSend(now, extra) {
    if (!this.uid || this.sendBusy || now < (this.sendAt || 0)) { if (extra) this.queued = Object.assign(this.queued || {}, extra); return; }
    const s = this.state(), L = this.last;
    if (this.evQ && this.v2 === true && this.itemsOk !== false) this.forceSend = true;
    { const sp = app().player.speedNow || 0; if ((this._spd || 0) > 1 && sp < 0.2 && this.v2 !== false) this.forceSend = true; this._spd = sp; }   // 止まった時は すぐ 1 回送る(受ける側の先読みが行き過ぎたままにならないよう)
    if (this.v2 === true && this.itemsOk !== false) { const fpH = app() && app().freeplay, hiNow = fpH && fpH.held && /^[a-z0-9_]{1,16}$/.test(fpH.held.id) ? fpH.held.id : ''; if (hiNow !== (L.hi ?? '')) this.forceSend = true; }   // 手の物が替わったらすぐ
    const moved = Math.hypot(s.x - L.x, s.z - L.z) > 0.25 || Math.abs(angDiff(s.h, L.h)) > 0.35 || s.a !== L.a || Math.abs((s.y || 0) - (L.y || 0)) > 0.3;   // 11/29 夜 その場のジャンプも送る
    const ex = extra || this.queued;
    const SO = window.__social, j = SO && SO.chased ? 1 : 0;
    // 近くの人が多いほど間をあける(受ける量は 人数 × 回数。混んだ所で通信量が増えすぎないように): 4 人まで 0.25 秒・8 人 0.4 秒・14 人 0.6 秒・それより多いと 0.8 秒
    let nNear = 0; for (const p of this.peers.values()) if (p.dist < NEAR_M && now - p.lastRecv < STALE_MS) nNear++;   // 出している人(上限 12・8 人)より多くても数える
    const any = this.shown.length > 0;
    const nearMs = nNear <= 4 ? MOVE_NEAR_MS : nNear <= 8 ? 400 : nNear <= 14 ? 600 : 800;
    const moveMs = this.v2 === false ? MOVE_MS : nNear ? nearMs : any ? MOVE_FAR_MS : MOVE_MS;
    const due = !L.t || this.forceSend || ex || (j !== (L.j | 0) && this.v2 !== false) ? true : now - L.t >= (moved ? moveMs : IDLE_MS);
    if (!due || now - L.t < (this.v2 === false ? GAP_OLD_MS : GAP_MS)) return;
    this.queued = null;
    const c = myLook(), n = this.name(), k = this.colOf(s.x);
    const full = !L.t;
    const body = { t: { '.sv': 'timestamp' }, x: s.x, z: s.z, h: s.h };
    if (full || Math.abs(s.y - (L.y || 0)) > 0.05) body.y = s.y;   // 変わった項目だけ送る
    if (full || s.a !== L.a) body.a = s.a;
    if (full || k !== L.k) body.k = k;
    if (this.v2 !== false && (full || j !== (L.j | 0))) body.j = j;
    if (full || c !== L.c) body.c = c;
    if (full || n !== L.n) body.n = n;
    if (full) { body.c = c; body.n = n; }
    if (ex) Object.assign(body, ex);
    // 11/29 夜 持ち主「手に持った物・投げた物・捨てた物をほかの人の画面にも出す」: hi = 手の物の種類、ev = 投げた・捨てた 出来事(es が番号)。
    //   新しい送り方(v2)と分かった後だけ・ルールが受ける間だけ送る(ルールの公開前は断られるので、この 3 つだけやめて ほかは今まで通り)
    let hi = L.hi;
    if (this.v2 === true && this.itemsOk !== false) {
      const fp = app() && app().freeplay; hi = fp && fp.held && /^[a-z0-9_]{1,16}$/.test(fp.held.id) ? fp.held.id : '';
      if (hi !== (L.hi ?? '')) body.hi = hi;
      if (this.evQ) { body.ev = this.evQ.ev; body.es = this.evQ.es; }
    }
    if (this.v2 === false) { delete body.e; delete body.eq; delete body.o; delete body.j; }
    this.write(body, full, now, { ...s, c, n, k, j, hi });
  }
  async write(body, full, now, snap) {
    this.sendBusy = true; this.forceSend = false;
    const room = this.room, uid = this.uid;
    try {
      const a = await token();
      const url = `${DB}/${ROOT}/${room}/${uid}.json?auth=${a.idToken}` + (full ? '' : '&print=silent');
      const txt = JSON.stringify(body); stats.bytesOut += txt.length;
      const t0 = Date.now();
      const r = await fetch(url, { method: full ? 'PUT' : 'PATCH', headers: { 'Content-Type': 'application/json' }, body: txt });
      const hasItems = body.hi != null || body.ev != null;
      if (hasItems && this.v2 === true && (r.status === 400 || r.status === 401 || r.status === 403)) {
        const tx = await r.text().catch(() => '');
        if (r.status !== 401 || /Permission denied/i.test(tx)) { this.itemsOk = false; stats.itemsDenied = (stats.itemsDenied || 0) + 1; this.evQ = null; throw new Error('items-denied'); }   // ルールの公開前: 手の物・出来事だけやめる
        await token(true); throw new Error('401');
      }
      if (r.status === 401) {
        // Realtime Database はルールで断った時も 401(Permission denied)。ログインの切れ(Auth token is expired 等)と分ける
        const tx = await r.text().catch(() => '');
        if (/Permission denied/i.test(tx) && this.v2 !== true) { this.v2 = false; throw new Error('old-rules'); }
        await token(true); throw new Error('401');
      }
      if (!r.ok) {
        // 新しい項目(身ぶり・追われている印)や細かい送り方をルールが受けない(前のルールのまま)なら、前の送り方に戻す
        if ((r.status === 400 || r.status === 403) && this.v2 !== true) { this.v2 = false; throw new Error('old-rules'); }
        throw new Error('http ' + r.status);
      }
      if (this.v2 == null && body.j != null) this.v2 = true;
      if (hasItems) { this.itemsOk = true; if (body.ev != null && this.evQ && this.evQ.es === body.es) this.evQ = null; }
      if (full) { const j = await r.json(); if (j && Number.isFinite(j.t)) this.off = j.t - (t0 + Date.now()) / 2; }
      stats.writes++;
      if (this.active && this.room === room) { Object.assign(this.last, snap, { t: Date.now() }); this.backoff = 0; }
    } catch (e) {
      stats.writeFail++;
      if (e && e.message === 'items-denied') { this.sendAt = Date.now() + 300; return; }
      if (e && e.message === 'old-rules') { stats.oldRules = (stats.oldRules || 0) + 1; this.sendAt = Date.now() + GAP_OLD_MS; this.last.t = 0; this.last.c = ''; return; }
      this.backoff = Math.min(60000, (this.backoff || 1000) * 2);
      this.sendAt = Date.now() + this.backoff;   // 少し待ってから、行を丸ごと書き直す(消されていた時も戻る)
      this.last.t = 0; this.last.c = '';
      if (body.eq != null && this.v2 !== false) this.queued = Object.assign(this.queued || {}, { e: body.e, eq: body.eq, o: body.o });
      if (body.q != null || body.w != null) this.queued = Object.assign(this.queued || {}, body.q != null ? { s: body.s, q: body.q } : {}, body.w != null ? { w: body.w } : {});
    } finally { this.sendBusy = false; }
  }
  stamp(i) {
    if (!this.active || !(i >= 0 && i < STAMPS.length)) return false;
    if (this._stampT && Date.now() - this._stampT < 1500) return false;   // 1.5 秒に 1 回まで
    this._stampT = Date.now();
    this.q = (Date.now() % 1000000000);
    this.maybeSend(Date.now(), { s: i, q: this.q });
    this.flash(STAMPS[i].t + ' を送りました');
    return true;
  }
  // 11/29 身ぶり(ハイタッチ・肩を組む・拍手・指さし・お辞儀・ガッツポーズ・一緒に応援・殴る・ボールを掲げる)。o は相手の uid(いない時は '')
  emote(e, o) {
    if (!this.active || !(e >= 1 && e < EMOTES.length)) return false;
    if (NOPUNCH && EMOTES[e].k === 'punch') return false;
    if (this._emoT && Date.now() - this._emoT < 800) return false;
    this._emoT = Date.now();
    this.eq = (Date.now() % 1000000000);
    if (this.v2 === false) return true;   // 前のルールのまま: 自分の画面だけ
    this.maybeSend(Date.now(), { e, eq: this.eq, o: String(o || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40) });
    return true;
  }
  waveHand() {
    if (!this.active) return false;
    if (this._waveT && Date.now() - this._waveT < 1500) return false;
    this._waveT = Date.now();
    this.w = (Date.now() % 1000000000);
    this.maybeSend(Date.now(), { w: this.w });
    this.flash('手を振りました');
    return true;
  }
  // ---------------------------------------------------------- 受ける(自分の列 ±1 だけ)
  async listen() {
    if (this.es) { try { this.es.close(); } catch (e) { /* */ } this.es = null; }
    const A = app(); if (!A || !this.uid || this.listening) return;
    this.listening = true;
    let a; try { a = await token(); } catch (e) { this.retryAt = Date.now() + 30000; return; } finally { this.listening = false; }
    if (!this.active || this.es) return;
    this.col = this.colOf(A.player.pos.x);
    const url = ONE_ROOM ? `${DB}/${ROOT}/${this.room}.json?auth=${a.idToken}` : `${DB}/${ROOT}/${this.room}.json?auth=${a.idToken}&orderBy=%22k%22&startAt=${this.col - 1}&endAt=${this.col + 1}`;
    const es = new EventSource(url); this.es = es; stats.streams++;
    const on = (ev) => (e) => { if (this.es !== es) return; stats.events++; stats.bytesIn += (e.data || '').length + 20; try { this.onEvent(ev, JSON.parse(e.data)); } catch (er) { /* 壊れた知らせは捨てる */ } };
    es.addEventListener('put', on('put')); es.addEventListener('patch', on('patch'));
    es.addEventListener('keep-alive', () => { stats.bytesIn += 30; });
    const again = (ms) => { if (this.es === es) { es.close(); this.es = null; this.retryAt = Date.now() + ms; } };
    es.addEventListener('auth_revoked', () => { token(true).catch(() => {}); again(500); });
    es.addEventListener('cancel', () => again(60000));
    es.onerror = () => { this.backoffR = Math.min(60000, (this.backoffR || 2500) * 2); again(this.backoffR); };
    es.onopen = () => { this.backoffR = 0; };
  }
  onEvent(kind, msg) {
    const now = Date.now(), path = String(msg.path || '/'), data = msg.data;
    const upd = (uid, d, patch) => {
      if (uid === this.uid) { if (d && Number.isFinite(d.t) && this.off == null) this.off = d.t - now; return; }
      if (d == null) { this.drop(uid); return; }
      if (typeof d !== 'object') return;
      let p = this.peers.get(uid);
      if (!p) { if (!patch) { p = new Peer(uid); this.peers.set(uid, p); } else return; }
      else if (!patch) { p.d = {}; }
      p.apply(sanitize(d), now, this.off);
      if (p.newEv) { const ev = p.newEv; p.newEv = null; if (!(this.S.hide || []).includes(p.uid)) try { this.peerEvent(p, ev); } catch (er) { /* 見た目だけ */ } }
      if (p.newEmo) { const E = p.newEmo; p.newEmo = null; p.emoQ = E; try { if (window.__social && window.__social.onEmote) window.__social.onEmote(p, E.e, E.o); } catch (er) { /* 受け手の誤りで止めない */ } }
    };
    if (path === '/') {
      if (kind === 'put') { const seen = new Set(); for (const [u, d] of Object.entries(data || {})) { seen.add(u); upd(u, d, false); } for (const u of [...this.peers.keys()]) if (!seen.has(u)) this.drop(u); }
      else for (const [u, d] of Object.entries(data || {})) upd(u, d, true);
    } else {
      const seg = path.split('/').filter(Boolean);
      if (seg.length === 1) upd(seg[0], data, kind === 'patch');
      else if (seg.length === 2) upd(seg[0], { [seg[1]]: data }, true);
    }
  }
  // ほかの人の手の物(行の hi)。freeplay の物の形を右手に持たせる
  heldOf(p) {
    const id = /^[a-z0-9_]{1,16}$/.test(p.d.hi || '') ? p.d.hi : '';
    if (p.heldKey === id && (!p.heldM || p.heldM.parent === (p.F && p.F.armR))) return;
    if (p.heldM && p.heldM.parent) p.heldM.parent.remove(p.heldM); p.heldM = null; p.heldKey = id;
    const fp = app() && app().freeplay; if (!id || !p.F || !p.F.armR || !fp || !fp.makeHeld) return;
    try { const m = fp.makeHeld(id); m.traverse((o) => { if (o.isMesh) { o.renderOrder = 0; if (o.material) { o.material.depthTest = true; o.material.depthWrite = true; } } }); m.position.set(0, -0.62, -0.06); m.rotation.x = -0.4; p.F.armR.add(m); p.heldM = m; } catch (e) { /* 形が作れない物は出さない */ }
  }
  // ほかの人が投げた物(飛んで落ちて 60 秒残る)・捨てた物(90 秒残る)。見た目だけ(自分は拾えない = 取り合いにならない)
  peerEvent(p, ev) {
    const fp = app() && app().freeplay, A = app(); if (!fp || !fp.makeHeld || !A || !A.scene) return;
    const q = String(ev).split('|'), id = q[1]; if (!/^[a-z0-9_]{1,16}$/.test(id || '')) return;
    const n = q.slice(2).map(Number); if (n.some((v) => !Number.isFinite(v))) return;
    let m; try { m = fp.makeHeld(id); } catch (e) { return; }
    m.traverse((o) => { if (o.isMesh && o.material) { o.renderOrder = 0; o.material.depthTest = true; o.material.depthWrite = true; } });
    const it = { m, t: 0, life: q[0] === 't' ? 60 : 90, pos: new THREE.Vector3(n[0], n[1], n[2]), v: q[0] === 't' ? new THREE.Vector3(n[3], n[4], n[5]) : null, id };
    if (!it.v) { const g = A.groundAt(n[0], n[2], n[1] + 1); it.pos.y = (g ?? n[1]) + 0.03; if (id !== 'ball' && id !== 'bat') m.rotation.z = Math.PI / 2; }
    m.position.copy(it.pos); A.scene.add(m); (this.items = this.items || []).push(it); stats.peerItems = (stats.peerItems || 0) + 1;
    while (this.items.length > 20) { const o = this.items.shift(); A.scene.remove(o.m); }
  }
  stepItems(dt) {
    const A = app(); if (!this.items || !A) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt;
      if (it.v) { it.v.y -= 9.8 * dt; it.pos.addScaledVector(it.v, dt); it.m.rotation.x += dt * 6; const g = A.groundAt(it.pos.x, it.pos.z, it.pos.y + 0.5); if (g != null && it.pos.y <= g + 0.04 && it.v.y < 0) { it.pos.y = g + 0.04; it.v = null; if (it.id !== 'ball' && it.id !== 'bat') it.m.rotation.set(0, 0, Math.PI / 2); } if (it.t > 6 && it.v) it.v = null; it.m.position.copy(it.pos); }
      if (it.t > it.life) { A.scene.remove(it.m); this.items.splice(i, 1); }
    }
  }
  drop(uid) { const p = this.peers.get(uid); if (!p) return; if (p.F) { this.group.remove(p.F.root); disposeFigure(p.F); } this.peers.delete(uid); }
  serverNow() { return Date.now() + (this.off || 0); }
  // ---------------------------------------------------------- 描く
  render(dt, now) {
    try { this.stepItems(dt); } catch (e) { /* 見た目だけ */ }
    const A = app(), me = A.player.pos, hide = new Set(this.S.hide || []), sn = this.serverNow(), cam = A.camera;
    const gameOnNow = !params.has('moundshow') && (() => { const W = A.watch; return !!(W && W.on && W.d && W.d.g && !W.d.g.over); })();
    const cand = [];
    for (const p of this.peers.values()) {
      const D = p.d;
      if (!Number.isFinite(D.t)) continue;
      const age = this.off != null ? sn - D.t : now - p.lastRecv;
      if (age > CLEAN_MS + (p.jit != null ? p.jit : (p.jit = hashJit(this.uid, p.uid)))) this.clean(p);   // 見た人みんなが同時に消しに行かないよう、人ごとに 0〜40 秒ずらす
      if (age > STALE_MS || now - p.lastRecv > STALE_MS + IDLE_MS) { if (p.F) p.F.root.visible = false; continue; }
      if (!ONE_ROOM && Number.isFinite(D.k) && Math.abs(D.k - this.col) > 1) { if (p.F) p.F.root.visible = false; continue; }   // 読む列から出た人(前の形だけ)
      if (hide.has(p.uid)) { if (p.F) p.F.root.visible = false; continue; }
      const s = p.sample(now); if (!s) continue;
      // 11/29 夜 持ち主「ピッチャーあたりに変なのが立っていることある」: 位置がおかしい人(数でない・原点ちょうど)と、
      //   自分の観戦の試合の最中にマウンド(半径 3.2 m)・本塁(打者と捕手の所、半径 2.6 m)に立っている人は描かない(試合の投手・打者と重なるため。少し離れれば見える)
      if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.y) || (Math.abs(s.x) < 0.01 && Math.abs(s.z) < 0.01)) { if (p.F) p.F.root.visible = false; continue; }
      if (gameOnNow && s.y < 1.6 && (Math.hypot(s.x, s.z + 18.4) < 3.2 || Math.hypot(s.x, s.z) < 2.6)) { if (p.F) p.F.root.visible = false; p.onMound = true; continue; }
      p.onMound = false;
      p.s = s; p.dist = Math.hypot(s.x - me.x, s.z - me.z);
      if (p.dist <= RADIUS) cand.push(p); else if (p.F) p.F.root.visible = false;
    }
    cand.sort((a, b) => a.dist - b.dist);
    const show = cand.slice(0, MAX_N);
    for (const p of cand.slice(MAX_N)) if (p.F) p.F.root.visible = false;
    // 長く出ていない人の形は捨てる(記憶)
    for (const p of this.peers.values()) if (p.F && !p.F.root.visible && !show.includes(p) && now - (p.hidAt || (p.hidAt = now)) > 8000) { this.group.remove(p.F.root); disposeFigure(p.F); p.F = null; p.hidAt = 0; }
    this.shown = show;
    let built = 0;
    for (const p of show) {
      p.hidAt = 0;
      const cKey = (p.d.c || '') + '#' + (p.d.n || '');
      if (!p.F || p.cKey !== cKey) {
        if (built >= 1) { if (!p.F) continue; }   // 1 こまで 1 人ずつ作る(作り直しの間は前の形のまま)
        else {
          built++;
          if (p.F) { this.group.remove(p.F.root); disposeFigure(p.F); }
          const L = lookOf(p.d.c); p.F = buildFigure(L); p.cKey = cKey;
          p.F.label = nameSprite(cleanName(p.d.n), L); p.F.root.add(p.F.label);
          this.group.add(p.F.root);
          p.pos.set(p.s.x, p.s.y, p.s.z); p.yaw = p.s.h;
        }
      }
      if (!p.F) continue;
      const F = p.F, s = p.s;
      F.root.visible = true;
      // なめらかに(届いた位置の間をつなぐ。急に遠くへ飛んだ時(ワープ)はそのまま移す)
      _v.set(s.x, s.y, s.z);
      if (p.pos.distanceTo(_v) > 12) p.pos.copy(_v);
      else p.pos.lerp(_v, Math.min(1, dt * 10));
      p.yaw += angDiff(s.h, p.yaw) * Math.min(1, dt * 8);
      const sit = s.a === 1;
      F.root.position.set(p.pos.x, p.pos.y + (sit ? -0.42 : 0), p.pos.z);
      F.root.rotation.y = p.yaw;
      const cd = cam ? _v.set(p.pos.x, p.pos.y + 1.2, p.pos.z).distanceTo(cam.position) : 9;
      if (cd < 1.3) { F.root.visible = false; continue; }   // カメラのすぐ前を通る人で画面をふさがない
      const nearOne = p.dist < FAR;
      F.near.visible = nearOne; F.far.visible = !nearOne;
      if (F.label) { F.label.visible = p.dist < LABEL_FAR && cd > 3.2; const ls = 1.15 * Math.max(1, Math.min(2.4, p.dist / 7)); F.label.scale.set(ls, ls * F.label.userData.ar, 1); F.label.position.y = 2.1 + ls * F.label.userData.ar * 0.5; }   // 遠くても名前が読める大きさに
      if (nearOne) {
        const v = sit ? 0 : s.v; p.speed += (v - p.speed) * Math.min(1, dt * 5);
        p.phase += dt * (2.2 + p.speed * 1.6);
        const sw = Math.min(1, p.speed / 3) * 0.62;
        F.legL.rotation.x = sit ? -1.45 : Math.sin(p.phase) * sw; F.legR.rotation.x = sit ? -1.45 : -Math.sin(p.phase) * sw;
        F.armL.rotation.x = sit ? -0.5 : -Math.sin(p.phase) * sw * 0.7; F.armR.rotation.x = sit ? -0.5 : Math.sin(p.phase) * sw * 0.7;
        F.armR.rotation.z = 0; F.armL.rotation.z = 0; F.near.rotation.x = 0; F.near.position.z = 0; if (F.ballM) F.ballM.visible = false;
        if (p.wave > 0) { F.armR.rotation.z = 2.6 + Math.sin(p.wave * 13) * 0.35; F.armR.rotation.x = 0; }
        if (p.emo) poseEmote(F, p.emo);
        if (p.hit > 0) { const k = p.hit / 0.7; F.near.rotation.x = -0.4 * Math.sin(k * Math.PI); F.armL.rotation.z = -1.1 * k; F.armR.rotation.z = 1.1 * k; F.near.position.z = (1 - k) * 0.6; }   // 押されてよろける(後ろへ)
      }
      if (p.hit > 0) p.hit = Math.max(0, p.hit - dt);
      this.heldOf(p);
      if (p.emoQ) {
        const E = p.emoQ; p.emoQ = null; p.emo = { e: E.e, o: E.o, t: 0, dur: EMOTES[E.e].k === 'punch' ? 0.7 : /catch$/.test(EMOTES[E.e].k) ? 3.0 : 2.4 }; this.bubble(p, 'e' + E.e);
        if (EMOTES[E.e].k === 'punch') { const v = this.peers.get(E.o); if (v) v.hit = 0.7; }
      }
      if (p.emo) {
        p.emo.t += dt;
        const tq = p.emo.o ? (p.emo.o === this.uid ? A.player.pos : (this.peers.get(p.emo.o) && this.peers.get(p.emo.o).F ? this.peers.get(p.emo.o).pos : null)) : null;
        if (tq) p.yaw += angDiff(Math.atan2(-(tq.x - p.pos.x), -(tq.z - p.pos.z)), p.yaw) * Math.min(1, dt * 12);   // 相手の方を向く
        if (p.emo.t > p.emo.dur) p.emo = null;
      }
      if (p.wave > 0) p.wave = Math.max(0, p.wave - dt);
      if (p.pendingWave) { p.pendingWave = false; p.wave = 2.2; this.bubble(p, WAVE_I); }
      if (p.pending != null) { const i = p.pending; p.pending = null; this.bubble(p, i); }
      if (p.bub) {
        p.bubT += dt; const k = p.bubT;
        const pop = k < 0.18 ? k / 0.18 * 1.15 : k < 0.3 ? 1.15 - (k - 0.18) / 0.12 * 0.15 : 1;
        const w = p.bub.userData.w;
        const ds = 1.25 * Math.max(1, Math.min(2.2, p.dist / 7)), bh = w * 0.5 * pop * ds * (p.bub.userData.sq ? 2 : 1);
        p.bub.scale.set(w * pop * ds, bh, 1);
        p.bub.position.y = (F.label && F.label.visible ? F.label.position.y + F.label.scale.y / 2 : 2.05) + 0.12 + bh / 2;   // 名札の上
        p.bub.material.opacity = k > 2.3 ? Math.max(0, 1 - (k - 2.3) / 0.4) : 1;
        if (k > 2.7) { F.root.remove(p.bub); p.bub.material.dispose(); p.bub = null; }
      }
    }
    // スタンプが届いたのに出ていない人(遠い・見えなくした)は捨てる
    for (const p of this.peers.values()) if (!show.includes(p)) { p.pending = null; p.pendingWave = false; }
  }
  bubble(p, i) {
    const F = p.F; if (!F) return;
    if (p.bub) { F.root.remove(p.bub); p.bub.material.dispose(); }
    const emo = typeof i === 'string' && i[0] === 'e', sq = i === WAVE_I || emo;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emo ? emoTex(+i.slice(1)) : sq ? waveTex() : stampTex(i), depthWrite: false, transparent: true, depthTest: false }));
    sp.userData.w = sq ? 0.55 : 1.0; sp.userData.sq = sq;
    sp.position.y = 2.62; sp.renderOrder = 6; sp.scale.set(0.01, 0.01, 1);
    F.root.add(sp); p.bub = sp; p.bubT = 0;
    // 11/29 夜 持ち主「ポン!って音おかしいから全部なくして」: ほかの人のスタンプ・身ぶりの吹き出しで鳴らしていた高い「ポン」(tick を 1.4 倍)はやめた
  }
  clean(p) {   // 2 分より古い行(落ちて消せなかった人)を消す。30 秒に 2 件まで
    const now = Date.now();
    if (p.cleaning || now - this.cleanT < 15000) return;
    this.cleanT = now; p.cleaning = true;
    const a = LS.get(K_AUTH, null); if (!a || !a.idToken) return;
    fetch(`${DB}/${ROOT}/${this.room}/${p.uid}.json?auth=${a.idToken}&print=silent`, { method: 'DELETE' }).then((r) => { if (r.ok) { stats.cleaned++; this.drop(p.uid); } }).catch(() => {});
  }
  // ---------------------------------------------------------- 画面(スタンプ・手を振る・人数)
  css() {
    if (document.getElementById('onlCss')) return;
    const st = document.createElement('style'); st.id = 'onlCss';
    st.textContent = `
#onl{position:fixed;right:12px;top:50%;transform:translateY(-50%);z-index:30;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;font-family:"Hiragino Sans","Yu Gothic",sans-serif}
#onl.hide{display:none}
#onl .ob{pointer-events:auto;width:48px;height:48px;border-radius:50%;border:2px solid rgba(255,255,255,.85);background:rgba(10,22,48,.72);color:#fff;font:700 22px/44px sans-serif;text-align:center;padding:0;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.35);position:relative}
#onl .ob small{position:absolute;right:-4px;bottom:-6px;font:800 10px/14px sans-serif;background:#ffd65a;color:#3a2300;border-radius:7px;padding:0 4px}
#onl .cnt{pointer-events:none;background:rgba(10,22,48,.72);color:#fff;border-radius:12px;padding:3px 9px;font:700 12px/18px sans-serif;border:1px solid rgba(255,255,255,.4)}
#onl .pal{pointer-events:auto;display:flex;gap:6px;background:rgba(10,22,48,.82);padding:6px;border-radius:14px;border:2px solid rgba(255,255,255,.6)}
#onl .pal.hide{display:none}
#onl .pal button{border:0;border-radius:10px;min-width:48px;height:40px;padding:0 8px;font:900 15px/40px "Dela Gothic One","Hiragino Sans",sans-serif;cursor:pointer;position:relative}
#onl .pal button i{position:absolute;left:3px;top:1px;font:700 9px/10px sans-serif;font-style:normal;opacity:.6}
#onl .msg{background:rgba(0,0,0,.6);color:#fff;border-radius:10px;padding:4px 10px;font:700 12px/18px sans-serif;opacity:0;transition:opacity .3s}
#onl .msg.on{opacity:1}
body.touch #onl{top:38%}
body.touch #onl .ob{width:44px;height:44px;font-size:20px;line-height:40px}
body.replayOn #onl,body.photo #onl{display:none!important}
/* 11/29 夜 持ち主「途切れているところあるので修正して」: スマホの横向き(高さが低い)は、右の列(投げる・しまう・捨てる・ジャンプ)に身ぶりのボタンと人数の札が重なって字が隠れていた。
   身ぶり・人数は 右上の 視点/一時停止 の左に横 1 列で。チャットは左上の点数板に重なっていたので小さな地図の右へ。お金の札は左の目標の札に重なっていたので下の左(スティックの右)へ */
@media (orientation:landscape) and (max-height:520px){
  body.touch #onl{top:calc(max(8px,env(safe-area-inset-top)) + 40px);transform:none;right:calc(max(12px,env(safe-area-inset-right)) + 136px);flex-direction:row;align-items:center;gap:6px}
  body.touch #onl .ob{width:40px;height:40px;font-size:18px;line-height:36px}
  body.touch #chat{left:calc(max(8px,env(safe-area-inset-left)) + 124px)!important;top:calc(max(8px,env(safe-area-inset-top)) + 104px)!important}
  body.touch #fpWallet.fpLow{left:calc(max(20px,env(safe-area-inset-left)) + 150px);bottom:max(12px,env(safe-area-inset-bottom))}
}
#onlOpt .row{display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap}
#onlOpt input{flex:1;min-width:120px;height:38px;border-radius:10px;border:2px solid #8fb2e8;background:#fff;color:#12305e;padding:0 10px;font:700 15px sans-serif}
#onlOpt .who{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid rgba(18,48,94,.18);font:700 14px sans-serif;color:#12305e}
#onlOpt .who button,#onlOpt .row button{height:36px;padding:0 14px;border-radius:18px;border:2px solid #cfe0ff;background:linear-gradient(#24529e,#123a7a);color:#fff;font:800 13px sans-serif;cursor:pointer;box-shadow:0 2px 0 rgba(0,0,0,.25)}
#onlOpt .who button{background:linear-gradient(#8a2b2b,#5e1414);border-color:#f3c3c3}
#onlOpt .row button.hide{display:none}
#onlOpt .list:empty::before{content:"いま この部屋に ほかの人はいません";display:block;padding:6px 0;font:700 13px sans-serif;color:#4a6390}
#onlOpt small{display:block;margin-top:8px;font-size:11.5px;color:#2c4878;line-height:1.5}
`;
    document.head.appendChild(st);
  }
  hud() {
    const el = document.createElement('div'); el.id = 'onl'; el.className = 'hide';
    el.innerHTML = '<div class="cnt"></div><div class="pal hide"></div><button class="ob" data-o="stamp" aria-label="スタンプ">⚾<small>X</small></button><button class="ob" data-o="wave" aria-label="手を振る">👋<small>Z</small></button><div class="msg"></div>';
    const pal = el.querySelector('.pal');
    STAMPS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.s = i; b.style.background = s.bg; b.style.color = s.fg; b.innerHTML = `<i>${i + 1}</i>${s.t}`; pal.appendChild(b); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.o === 'stamp') pal.classList.toggle('hide');
      else if (b.dataset.o === 'wave') this.waveHand();
      else if (b.dataset.s != null) { this.stamp(+b.dataset.s); pal.classList.add('hide'); }
    });
    document.body.appendChild(el); this.el = el;
    if (IS_TOUCH) el.querySelectorAll('.ob small,.pal i').forEach((x) => x.remove());
  }
  paintHud() {
    const el = this.el; if (!el) return;
    const A = app(), overlay = A && A.overlay;
    const on = this.active && !overlay;
    el.classList.toggle('hide', !on);
    if (!on) { el.querySelector('.pal').classList.add('hide'); return; }
    // 11/29 夜 持ち主「近くに〇にんとかじゃなくてこの部屋に居る人が何人かって言った感じのカウントにしてね」: 部屋全体の 40 秒の中に届いた人 + 自分
    const sn = this.serverNow(); let n = 0; for (const p of this.peers.values()) { const t = p.d && p.d.t; if (Number.isFinite(t) ? sn - t < 40000 : Date.now() - (p.lastRecv || 0) < 40000) n++; }   // 行の最後の書き込み(サーバーの時刻)が 40 秒の中の人 = 今つながっている人(止まっている人も 15 秒ごとに書く。前の版のアプリの人も同じ部屋に書く)
    const L = (navigator.language || 'ja').slice(0, 2);
    const t = L === 'en' ? (n ? `In this room: ${n + 1} (incl. you)` : 'Only you in this room') : L === 'ko' ? (n ? `이 방 ${n + 1}명 (나 포함)` : '이 방에는 나뿐') : (n ? `この部屋 ${n + 1} 人(あなたを含む)` : 'この部屋はあなただけ');
    const c = el.querySelector('.cnt'); if (c.textContent !== t) c.textContent = t;
  }
  flash(t) { const m = this.el && this.el.querySelector('.msg'); if (!m) return; m.textContent = t; m.classList.add('on'); clearTimeout(this._fl); this._fl = setTimeout(() => m.classList.remove('on'), 1600); }
  onKey(e) {
    if (!this.active || e.repeat) return;
    const A = app(); if (A && A.overlay) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const pal = this.el.querySelector('.pal');
    if (e.code === 'KeyZ') { this.waveHand(); return; }
    if (e.code === 'KeyX') { pal.classList.toggle('hide'); return; }
    if (!pal.classList.contains('hide') && /^Digit[1-5]$/.test(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); this.stamp(+e.code.slice(5) - 1); pal.classList.add('hide'); }
  }
  // ---------------------------------------------------------- 一時停止の段「ほかの人(オンライン)」
  injectPause() {
    if (this.opt) return;
    const sheet = document.querySelector('#panel .sheet'); if (!sheet) return;
    const o = document.createElement('div'); o.className = 'opt'; o.id = 'onlOpt';
    o.innerHTML = '<div class="lab"><i class="li li-eye"></i>ほかの人(オンライン)</div><div class="seg"><button type="button" data-v="on">表示する</button><button type="button" data-v="off">表示しない</button></div>'
      + '<div class="row"><input type="text" maxlength="8" placeholder="' + NONAME + '" aria-label="表示名"><button type="button" data-a="name">名前を決める</button></div>'
      + '<div class="list"></div><div class="row"><button type="button" data-a="unhide" class="hide">見えなくした人を戻す</button></div>'
      + '<small>送るのは 位置・見た目・スタンプ・表示名(8 字まで)だけで、端末ごとの乱数の番号を使います。守備の試合の間は出ません。表示しない を選ぶと、自分も送りません。見えなくした人は チャットの発言も出ません。</small>';
    const hud = document.getElementById('hudOpt');
    if (hud && hud.parentNode === sheet) hud.after(o); else { const tm = document.getElementById('times'), at = tm && tm.closest('.opt'); sheet.insertBefore(o, at && at.parentNode === sheet ? at : null); }
    const inp = o.querySelector('input');
    inp.value = this.S.name || '';
    for (const ev of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Enter') this.setName(inp.value); });
    o.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.v) { this.S.on = b.dataset.v === 'on'; saveSetting(this.S); if (!this.S.on) this.leave(); }
      else if (b.dataset.a === 'name') this.setName(inp.value);
      else if (b.dataset.a === 'unhide') { this.S.hide = []; saveSetting(this.S); }
      else if (b.dataset.hide) { const h = new Set(this.S.hide || []); h.add(b.dataset.hide); this.S.hide = [...h].slice(-200); saveSetting(this.S); const p = this.peers.get(b.dataset.hide); if (p && p.F) p.F.root.visible = false; }
      this.paintPause();
    });
    this.opt = o;
    const ui = app().ui, pz = ui.pause.bind(ui);
    ui.pause = (...a) => { const r = pz(...a); try { this.paintPause(); } catch (er) { /* 段が無い */ } return r; };
    this.paintPause();
  }
  setName(v) {
    const raw = String(v || '').trim();
    const n = raw ? cleanName(raw) : NONAME;
    this.S.name = n === NONAME ? '' : n; saveSetting(this.S);
    const inp = this.opt && this.opt.querySelector('input'); if (inp) inp.value = this.S.name;
    this.forceSend = true;
    this.flashOpt(raw && n === NONAME ? 'その名前は使えないので「' + NONAME + '」にしました' : '表示名を「' + n + '」にしました');
  }
  flashOpt(t) { const sm = this.opt && this.opt.querySelector('small'); if (!sm) return; const keep = sm.dataset.keep || sm.textContent; sm.dataset.keep = keep; sm.textContent = t; clearTimeout(this._fo); this._fo = setTimeout(() => { sm.textContent = keep; }, 2500); }
  paintPause() {
    const o = this.opt; if (!o) return;
    const m = this.mode(); o.classList.toggle('hide', m === 'defense' || m === 'bat' || m === 'pitch');
    for (const b of o.querySelectorAll('.seg button')) { const on = (b.dataset.v === 'on') === !!this.S.on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    const list = o.querySelector('.list'); list.innerHTML = '';
    for (const p of this.shown.slice(0, 8)) {
      const r = document.createElement('div'); r.className = 'who';
      const nm = document.createElement('span'); nm.textContent = `${cleanName(p.d.n)}(${Math.round(p.dist)} m)`;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.hide = p.uid; b.textContent = '見えなくする';
      r.append(nm, b); list.appendChild(r);
    }
    const n = (this.S.hide || []).length, ub = o.querySelector('[data-a="unhide"]');
    ub.classList.toggle('hide', !n); ub.textContent = `見えなくした人を戻す(${n} 人)`;
  }
}
// 受けた行は決まった形だけ残す(ルールで弾いているが、念のため)
function sanitize(d) {
  const o = {}, num = (k, lo, hi) => { if (d[k] != null && Number.isFinite(+d[k]) && +d[k] >= lo && +d[k] <= hi) o[k] = +d[k]; };
  num('t', 0, 1e14); num('x', -2000, 2000); num('y', -300, 600); num('z', -2000, 2000); num('h', -7, 7); num('a', 0, 3); num('k', -100, 100); num('s', 0, STAMPS.length - 1); num('q', 0, 1e9); num('w', 0, 1e9); num('e', 0, 15); num('eq', 0, 1e9); num('j', 0, 1);
  if (typeof d.o === 'string' && /^[A-Za-z0-9]{0,40}$/.test(d.o)) o.o = d.o;
  if (typeof d.n === 'string') o.n = d.n.slice(0, 10);
  if (typeof d.c === 'string' && /^[a-z0-9_|]{0,80}$/.test(d.c)) o.c = d.c;
  if (typeof d.hi === 'string' && /^[a-z0-9_]{0,16}$/.test(d.hi)) o.hi = d.hi;   // 11/29 夜 手の物・投げた/捨てた
  if (typeof d.ev === 'string' && /^[td][|][a-z0-9_]{1,16}([|]-?[0-9]+([.][0-9]+)?){3,6}$/.test(d.ev)) o.ev = d.ev;
  num('es', 0, 1e6);
  return o;
}

// 11/29 夜: PC で決まり/名前の窓が出ている間に画面がマウスを捕まえる(pointer lock)と、矢印が消えて「同意して入る」が押せず先へ進めない。
//   窓が出ている間は捕まえを外す
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && (document.getElementById('onlTerms') || document.getElementById('onlNameAsk'))) { try { document.exitPointerLock(); } catch (e) { /* */ } } });
setInterval(() => { if (document.pointerLockElement && (document.getElementById('onlTerms') || document.getElementById('onlNameAsk'))) { try { document.exitPointerLock(); } catch (e) { /* */ } } }, 500);
// 1204weblim
const WEBLIM = (() => { try { const C = window.Capacitor; if ((window.IPPOME_APP && !window.IPPOME_APP.web) || (C && C.isNativePlatform && C.isNativePlatform())) return false; } catch (e) { /* */ } return !new URLSearchParams(location.search).has('webfull'); })();   // 12/4 持ち主「ブラウザ版は機能を限定」: アプリでない時はオンラインの機能を止める(?webfull=1 で試験)
let inst = null;
if (!params.has('noonline') && !WEBLIM) {
  inst = new Online();
  window.__online = { get inst() { return inst; }, stats, STAMPS, cleanName, lookOf, myLook, buildFigure,
    peers: () => [...inst.peers.values()].map((p) => ({ uid: p.uid, n: cleanName(p.d.n), c: p.d.c, dist: Math.round(p.dist * 10) / 10, shown: inst.shown.includes(p), visible: !!(p.F && p.F.root.visible), near: !!(p.F && p.F.near.visible), bub: !!p.bub, wave: p.wave > 0, a: p.d.a })),
    get active() { return inst.active; }, get uid() { return inst.uid; }, get room() { return inst.room; }, get roomPick() { return inst.roomPick; }, get picking() { return !!inst.picking; }, ROOM_CAP,
    // 11/29 夜 球場を選ぶ画面の「今 n 人」: 球場の部屋の行の数を shallow で数える(行の中身は読まない。2 分より古い行も入ることがある)。20 人以上なら 2 つ目の部屋も
    countRoom: async (base) => { if (!ROOMS.includes(base)) return 0; const a = await token(); let n = 0;
      for (let k = 1; k <= ROOM_MAX; k++) { const name = k === 1 ? base : `${base}~${k}`; let c = 0; try { const r = await fetch(`${DB}/${ROOT}/${name}.json?auth=${a.idToken}&shallow=true`); if (!r.ok) break; const j = await r.json(); c = j ? Object.keys(j).length : 0; } catch (e) { break; } n += c; if (c < ROOM_CAP) break; }
      return n; }, get col() { return inst.col; }, get off() { return inst.off; },
    setting: () => ({ ...inst.S }), setOn: (v) => { inst.S.on = !!v; saveSetting(inst.S); if (!v) inst.leave(); }, setName: (n) => inst.setName(n), hideUid: (u) => { inst.S.hide = [...new Set([...(inst.S.hide || []), u])]; saveSetting(inst.S); }, unhideAll: () => { inst.S.hide = []; saveSetting(inst.S); },
    stamp: (i) => inst.stamp(i), wave: () => inst.waveHand(), get group() { return inst.group; },
    // 11/29 チャット(js/chat.js)が同じログイン・同じ見えなくした人の一覧・同じ場面の判定を使う
    token: (force) => token(force), DB, ROOMS, NONAME, place: () => inst.place(), hidden: () => new Set(inst.S.hide || []),
    itemEvent: (k, id, p, v) => inst.itemEvent(k, id, p, v), get itemsOk() { return inst.itemsOk; }, peerItems: () => (inst.items || []).map((it) => ({ id: it.id, x: +it.pos.x.toFixed(1), y: +it.pos.y.toFixed(1), z: +it.pos.z.toFixed(1), fly: !!it.v })),
    nameOk, askName: () => inst.askName(), termsOk: () => inst.termsOk(), nameReady: () => inst.nameReady(), get declined() { return !!inst.declined; }, TERMS_V, EMOTES, NOPUNCH, emote: (e, o) => inst.emote(e, o), get v2() { return inst.v2; }, flash: (t) => inst.flash(t), poseEmote };
}
export default inst;
