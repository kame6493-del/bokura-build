// 11/29 球場ごとのチャット(持ち主「チャット機能入れてください これ他の人とか 球場別でサーバーわける感じで」)。docs/アプリ化の引き継ぎ.md の「11/29 球場ごとのチャット」
// 自由に打てる文字。同じ球場にいる人だけが読める・書ける(部屋は js/online.js と同じ 12 球場)。球場めぐり・客席・観戦の間だけ(守備・打席・投げる・タイトルの間は出さない)。
// 仕組み: online.js と同じ Firebase(oekakirace)の Realtime Database を REST で。ログインも同じ(r4walk.rank.auth の匿名の uid)。
//   bokura_chat/v1/{球場}/{20 字の id} = { u: uid, n: 表示名, m: 本文(60 字まで), t: サーバーの時刻, r: { 通報した uid: 時刻 } }
//   bokura_chat_last/v1/{uid} = { t, i }  … 送る時に同じ 1 回の書き込みで書く(ルールで 1.5 秒に 1 回まで・1 回に 1 件まで)
//   bokura_chat_reports/v1/{球場}/{id}/{通報した uid} = { t, m, a, n } … 通報の控え(誰も読めない。コンソールで見る)
//   読む: 直近 50 件(orderBy t・limitToLast)を 1 本の EventSource で。24 時間より古い発言は出さず、見た人が消す(ルールで 24 時間より古い物は誰でも消せる)。
// 安全(Apple の審査 1.2): 送る前と受けた後の両方で 汚い言葉を伏せる・個人の情報(電話・メール・URL・SNS の ID)は送らない/出さない、
//   発言を押して「通報」(3 人の通報で全員の画面から隠す)・「見えなくする」(online.js の見えなくした人と同じ一覧。選手も発言も出ない)、
//   連投は端末とルールの両方で 1.5 秒に 1 回まで、一時停止に「チャット 表示する/表示しない」、初めて開く時に注意を 1 回。
// ?nochat=1 で入れない。試験は window.__chat。?chatdb=http://127.0.0.1:… で試験用のサーバー(手元の時だけ)。
import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const K_CHAT = 'r4walk.chat.v1';
const MAX_LEN = 60, LIMIT = 50, GAP_MS = 1500, OLD_MS = 86400000, HIDE_REPORTS = 3;
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せなくても使える */ } },
};
const O = () => window.__online || null;
const app = () => window.__app || null;

// ---------------------------------------------------------------- 言葉の見張り(送る前・受けた後の両方)
// かなは ひらがなにそろえ、全角・半角を NFKC でそろえてから見る。間に記号や空白を入れた書き方(し ね・し.ね)も詰めて見る。
const kana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const norm = (s) => kana(String(s || '').normalize('NFKC').toLowerCase());
const squash = (s) => s.replace(/[\s　._\-ー―‐・,、。!?!?~〜*＊'"`^|/\\()（）[\]「」『』【】<>:;=+]/g, '');
// 1 つずつ正規表現の切れ端(ひらがな・小文字で書く)。ふつうの言葉に当たらないよう、ばかり・しねま などは外す
const BAD_WORDS = [
  'しね(?!ま)', '死ね', '氏ね', '市ね', 'ころす', '殺す', 'ころしてやる', 'きえろ', '消えろ', 'くたばれ', 'じさつしろ', '自殺しろ',
  'ばか(?!り|す|ず|ぜ)', '馬鹿', 'あほ(?!う?どり)', '阿呆', 'まぬけ', 'ぶす(?!っ)', 'でぶ', 'きもい', 'きしょい', 'うざい', 'ざこ(?!ば)', '雑魚',
  'きちがい', '気違い', '基地外', 'がいじ', '池沼', 'しょうがいじ', '障害児', 'めくら', 'つんぼ', 'かたわ',
  'ちんこ', 'ちんぽ', 'ちんちん', 'まんこ', 'せっくす', 'えっち', 'えろい', 'えろ(?![うぁ-ん])', 'おっぱい', 'ちくび', '乳首', 'おなに', 'ふぇら', 'れいぷ', '強姦', '犯す', 'やらせろ', 'ぱんつ', 'はだか',
  'しなじん', '支那', 'ちゃんころ', 'くろんぼ', '黒んぼ', 'にがー',
  'fuck', 'fck', 'shit', 'bitch', 'nigg', 'cunt', 'dick', 'pussy', 'porn', 'sex', 'rape', 'kys', 'faggot', 'retard', 'asshole', 'slut', 'whore', 'penis', 'boobs', 'nude',
];
const BAD_RE = new RegExp('(' + BAD_WORDS.join('|') + ')', 'g');
// 個人の情報らしき物: URL・メール・@・数字 5 つ以上の並び(電話・ID)・SNS や連絡先の名前・住所や電話の言葉
const PII_RE = /(https?|www|\.(com|net|org|jp|io|me|ly|tv|gg|app|xyz|info|co)\b|[@＠]|どっと|ドット|(^|[^a-z])(line|id|insta|ig|tiktok|twitter|discord|kakao|mail|gmail|skype|snap|telegram)([^a-z]|$)|らいん|いんすた|ついった|てぃっくとっく|でぃすこ|かかお|めーる|めあど|めるあど|電話|でんわ|住所|じゅうしょ|本名|ほんみょう|郵便|〒|番地|丁目|ばんち|ちょうめ)/;
const DIGITS_RE = /[0-9０-９〇一二三四五六七八九零壱弐参]{5,}/;
function badWord(s) { const n = norm(s); BAD_RE.lastIndex = 0; if (BAD_RE.test(n)) return true; BAD_RE.lastIndex = 0; return BAD_RE.test(squash(n)); }
function personal(s) { const n = norm(s), q = squash(n); return PII_RE.test(n) || PII_RE.test(q) || DIGITS_RE.test(q); }
// 送る前: 使えない言葉・個人の情報があれば送らない(理由を返す)
export function checkOut(s) {
  const t = String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, why: 'empty' };
  if (t.length > MAX_LEN) return { ok: false, why: 'long' };
  if (personal(t)) return { ok: false, why: 'personal' };
  if (badWord(t)) return { ok: false, why: 'bad' };
  return { ok: true, text: t };
}
// 受けた後: 個人の情報らしき物は丸ごと出さない(null)。汚い言葉は伏せ字(詰めないと分からない書き方は全部を伏せる)
export function cleanIn(s) {
  let t = String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').slice(0, MAX_LEN);
  if (!t.trim() || personal(t)) return null;
  const n = norm(t);
  if (n.length === t.length) {   // 字の数が変わらない時は、その場所だけ伏せる
    let out = '', last = 0; BAD_RE.lastIndex = 0; let m;
    while ((m = BAD_RE.exec(n))) { out += t.slice(last, m.index) + '＊'.repeat(m[0].length); last = m.index + m[0].length; }
    t = out + t.slice(last);
  } else if (badWord(t)) return '＊＊＊';
  if (badWord(t)) return '＊＊＊';
  return t;
}

// ---------------------------------------------------------------- 送る id(時刻 8 字 + 乱数 12 字。Firebase の push id と同じ形)
const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
function pushId(now) {
  let s = ''; let t = now;
  for (let i = 0; i < 8; i++) { s = PUSH.charAt(t % 64) + s; t = Math.floor(t / 64); }
  const r = new Uint8Array(12); crypto.getRandomValues(r);
  for (let i = 0; i < 12; i++) s += PUSH.charAt(r[i] % 64);
  return s;
}

// ---------------------------------------------------------------- 頭の上の吹き出し(本文の先頭 14 字)
function bubbleTex(text) {
  const cv = document.createElement('canvas'), W = 512, H = 112; cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.font = '700 40px "Hiragino Sans","Yu Gothic","Meiryo",sans-serif';
  const s = [...text].length > 14 ? [...text].slice(0, 13).join('') + '…' : text;
  const w = Math.min(W - 8, Math.max(120, g.measureText(s).width + 44));
  const x = (W - w) / 2;
  g.fillStyle = 'rgba(255,255,255,0.96)'; g.strokeStyle = '#2b4f8f'; g.lineWidth = 5;
  g.beginPath(); const r = 26, y = 6, h = 80;
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.lineTo(W / 2 + 12, y + h); g.lineTo(W / 2, y + h + 18); g.lineTo(W / 2 - 12, y + h);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#10264d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, W / 2, y + h / 2 + 2);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  return tx;
}

export const stats = { sent: 0, sendFail: 0, refused: 0, events: 0, reports: 0, cleaned: 0, streams: 0 };

class Chat {
  constructor() {
    this.S = Object.assign({ on: true, agreed: false, rep: [], mine: [] }, LS.get(K_CHAT, {}));
    this.msgs = {};          // id → { u, n, m, t, r }
    this.room = null; this.es = null; this.uid = null; this.active = false; this.avail = null;   // avail: false = サーバーが受け付けない(ルールがまだ等)
    this.open = false; this.unread = 0; this.lastSend = 0; this.pending = []; this.bubs = []; this.seenIds = new Set(); this.loadedAt = 0; this.menuFor = null;
    this.DB = (() => { const d = params.get('chatdb'); return d && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(d) ? d : null; })();
    this.css(); this.ui();
    const tryPause = () => { if (document.getElementById('onlOpt') && app() && app().ui) this.injectPause(); else setTimeout(tryPause, 400); };
    tryPause();
    addEventListener('pagehide', () => this.stop());
    addEventListener('keydown', (e) => this.onKey(e), true);
    let lastT = performance.now();
    const loop = () => { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { this.tick(dt); } catch (e) { if (!this._warned) { this._warned = true; console.warn('chat', e); } } };
    requestAnimationFrame(loop);
  }
  db() { return this.DB || O().DB; }
  save() { this.S.rep = (this.S.rep || []).slice(-300); this.S.mine = (this.S.mine || []).slice(-100); LS.set(K_CHAT, this.S); }
  want() {
    const o = O(); if (!o || !o.inst || params.has('nochat')) return false;
    if (!this.S.on || navigator.onLine === false) return false;
    return o.place() && (!o.termsOk || o.termsOk()) && (!o.nameReady || o.nameReady());   // 11/29 夜 ニックネームを決めてから   // 11/29 夜 オンラインの決まりに同意してから
  }
  hiddenSet() { const o = O(); return o && o.hidden ? o.hidden() : new Set(); }
  serverNow() { const o = O(); const off = o && o.off != null ? o.off : (this.off || 0); return Date.now() + off; }
  tick(dt) {
    const want = this.want();
    // 11/29 夜 1 部屋 20 人まで: チャットも online.js が選んだ部屋(koshien・koshien~2 …)ごと。部屋を選んでいる間は待つ
    const On = O(), oi = On && On.inst;
    if (want && oi && oi.active && oi.picking) { this.paint(); return; }
    const room = want ? ((oi && oi.active && oi.uid && oi.room) || app().ui.app.stadium || 'koshien') : null;
    if (want && (!this.active || room !== this.room)) this.start(room);
    else if (!want && this.active) this.stop();
    else if (this.active && !this.es && !this.connecting && Date.now() >= (this.retryAt || 0)) this.listen();   // 切れた時のやり直し
    this.paint();
    this.tickBubbles(dt);
  }
  async start(room) {
    if (this.active && this.room !== room) this.stop();
    this.active = true;
    if (this.room !== room) { this.msgs = {}; this.seenIds = new Set(); this.unread = 0; this.room = room; this.drawList(); }
    if (!this.es && !this.connecting && Date.now() >= (this.retryAt || 0)) this.listen();
  }
  stop() {
    this.active = false;
    if (this.es) { try { this.es.close(); } catch (e) { /* 閉じた */ } this.es = null; }
    for (const b of this.bubs) { if (b.sp.parent) b.sp.parent.remove(b.sp); b.sp.material.map.dispose(); b.sp.material.dispose(); }
    this.bubs = [];
    this.setOpen(false);
  }
  // ---------------------------------------------------------- 受ける(直近 50 件)
  async listen() {
    this.connecting = true;
    let a; try { a = await O().token(); this.uid = a.uid; } catch (e) { this.retryAt = Date.now() + 30000; this.connecting = false; return; }
    this.connecting = false;
    if (!this.active || this.es) return;
    const room = this.room;
    const url = `${this.db()}/bokura_chat/v1/${room}.json?auth=${a.idToken}&orderBy=%22t%22&limitToLast=${LIMIT}`;
    const es = new EventSource(url); this.es = es; stats.streams++;
    const on = (kind) => (e) => { if (this.es !== es) return; stats.events++; try { this.onEvent(kind, JSON.parse(e.data)); } catch (er) { /* 壊れた知らせは捨てる */ } };
    es.addEventListener('put', on('put')); es.addEventListener('patch', on('patch'));
    const again = (ms) => { if (this.es === es) { es.close(); this.es = null; this.retryAt = Date.now() + ms; } };
    es.addEventListener('auth_revoked', () => { O().token(true).catch(() => {}); again(500); });
    es.addEventListener('cancel', () => { this.avail = false; again(120000); this.drawList(); });   // 読む権利が無い(ルールがまだ)
    es.onopen = () => { this.backoff = 0; };
    es.onerror = () => {
      if (this.es !== es) return;
      // 落ちた時は、読む権利があるかを 1 回だけ普通の読みで確かめる。断られる(ルールがまだ)時はチャットを出さず、10 分ごとに確かめ直す
      this.backoff = Math.min(120000, (this.backoff || 3000) * 2); again(this.backoff);
      fetch(`${this.db()}/bokura_chat/v1/${room}.json?auth=${a.idToken}&orderBy=%22t%22&limitToLast=1`).then((r) => {
        if (r.status === 401 || r.status === 403) { this.avail = false; this.retryAt = Date.now() + 600000; this.drawList(); if (r.status === 401) O().token(true).catch(() => {}); }
      }).catch(() => {});
    };
  }
  onEvent(kind, msg) {
    const path = String(msg.path || '/').split('/').filter(Boolean), data = msg.data;
    const first = path.length === 0 && kind === 'put';
    if (first) { this.msgs = {}; this.avail = true; this.fails = 0; }
    const setAt = (segs, v) => {
      if (!segs.length) { this.msgs = v && typeof v === 'object' ? { ...v } : {}; return; }
      let o = this.msgs;
      for (let i = 0; i < segs.length - 1; i++) { if (!o[segs[i]] || typeof o[segs[i]] !== 'object') { if (v == null) return; o[segs[i]] = {}; } o = o[segs[i]]; }
      const k = segs[segs.length - 1];
      if (v == null) delete o[k]; else o[k] = v;
    };
    if (kind === 'put') setAt(path, data);
    else for (const [k, v] of Object.entries(data || {})) setAt([...path, ...k.split('/').filter(Boolean)], v);
    // 新しく来た発言(読み込んだ時にあった物は「新しい」に数えない)
    const now = Date.now();
    for (const [id, m] of Object.entries(this.msgs)) {
      if (!m || typeof m !== 'object') { delete this.msgs[id]; continue; }
      if (this.seenIds.has(id)) continue;
      this.seenIds.add(id);
      if (m.u === this.uid) { this.pending = this.pending.filter((p) => p.id !== id); if (Number.isFinite(m.t) && this.sentAt && this.sentAt[id]) this.off = m.t - this.sentAt[id]; continue; }
      if (!this.loadedAt || !(Number.isFinite(m.t) && Math.abs(this.serverNow() - m.t) < 60000)) continue;   // 読み込んだ時にあった物・古い物は知らせない
      const v = this.view(id, m); if (!v) continue;
      if (!this.open) this.unread++;
      this.ticker(v);
      this.headBubble(m.u, v.text);
    }
    if (first) this.loadedAt = now;
    this.cleanOld();
    this.drawList();
  }
  // 1 件を出してよい形に(出さない時は null)
  view(id, m) {
    if (!m || typeof m.m !== 'string' || typeof m.u !== 'string') return null;
    if (this.hiddenSet().has(m.u)) return null;
    if ((this.S.rep || []).includes(id)) return null;
    const reps = m.r && typeof m.r === 'object' ? Object.keys(m.r).filter((k) => k !== m.u).length : 0;
    if (reps >= HIDE_REPORTS) return null;
    if (Number.isFinite(m.t) && this.serverNow() - m.t > OLD_MS) return null;
    const text = cleanIn(m.m); if (text == null) return null;
    return { id, u: m.u, name: O().cleanName(m.n), text, t: +m.t || 0, mine: m.u === this.uid };
  }
  list() {
    const out = [];
    for (const [id, m] of Object.entries(this.msgs)) { const v = this.view(id, m); if (v) out.push(v); }
    out.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    for (const p of this.pending) if (!this.msgs[p.id]) out.push({ ...p, pending: true });
    return out.slice(-LIMIT);
  }
  // 24 時間より古い発言を消す(ルールで誰でも消せる)。1 回に 5 件まで・1 分に 1 回
  cleanOld() {
    const now = Date.now(); if (now - (this.cleanT || 0) < 60000 || !this.uid) return;
    const sn = this.serverNow(), old = Object.entries(this.msgs).filter(([, m]) => m && Number.isFinite(m.t) && sn - m.t > OLD_MS + 60000).slice(0, 5);
    if (!old.length) return;
    this.cleanT = now;
    const body = {}; for (const [id] of old) body[`bokura_chat/v1/${this.room}/${id}`] = null;
    this.patchRoot(body).then((r) => { if (r.ok) stats.cleaned += old.length; }).catch(() => {});
  }
  async patchRoot(body) {
    let a = await O().token();
    let r = await fetch(`${this.db()}/.json?auth=${a.idToken}&print=silent`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 401) { a = await O().token(true); r = await fetch(`${this.db()}/.json?auth=${a.idToken}&print=silent`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    return r;
  }
  // ---------------------------------------------------------- 送る
  async send(raw) {
    if (!this.active || !this.S.agreed) return { ok: false, why: 'off' };
    const wait = GAP_MS - (Date.now() - this.lastSend);
    if (wait > 0) { this.note(`あと ${Math.ceil(wait / 1000)} 秒で送れます`); return { ok: false, why: 'rate' }; }
    const c = checkOut(raw);
    if (!c.ok) {
      stats.refused++;
      this.note(c.why === 'personal' ? '電話番号・メール・URL・SNS の ID・住所などは送れません' : c.why === 'bad' ? 'その言葉は送れません' : c.why === 'long' ? `${MAX_LEN} 字までです` : '');
      return c;
    }
    let a; try { a = await O().token(); this.uid = a.uid; } catch (e) { this.note('つながっていません。少し待ってからもう一度'); return { ok: false, why: 'auth' }; }
    const now = Date.now(), id = pushId(this.serverNow()), n = O().cleanName(O().inst.S.name), room = this.room;
    this.lastSend = now;
    this.pending.push({ id, u: a.uid, name: n, text: c.text, t: this.serverNow(), mine: true });
    (this.sentAt = this.sentAt || {})[id] = now;
    this.drawList();
    const body = { [`bokura_chat/v1/${room}/${id}`]: { u: a.uid, n, m: c.text, t: { '.sv': 'timestamp' } }, [`bokura_chat_last/v1/${a.uid}`]: { t: { '.sv': 'timestamp' }, i: id } };
    try {
      const r = await this.patchRoot(body);
      if (!r.ok) throw new Error('http ' + r.status);
      stats.sent++; this.S.mine = [...(this.S.mine || []), id]; this.save();
      return { ok: true, id };
    } catch (e) {
      stats.sendFail++;
      this.pending = this.pending.filter((p) => p.id !== id); this.drawList();
      this.note(this.avail === false ? 'チャットは準備中です' : '送れませんでした。少し待ってからもう一度');
      return { ok: false, why: String(e.message || e) };
    }
  }
  async report(id) {
    const m = this.msgs[id]; if (!m || !this.uid || m.u === this.uid) return false;
    this.S.rep = [...(this.S.rep || []), id]; this.save();   // 自分の画面からはすぐ消す
    this.drawList();
    const body = {
      [`bokura_chat/v1/${this.room}/${id}/r/${this.uid}`]: { '.sv': 'timestamp' },
      [`bokura_chat_reports/v1/${this.room}/${id}/${this.uid}`]: { t: { '.sv': 'timestamp' }, m: m.m, a: m.u, n: m.n },
    };
    try { const r = await this.patchRoot(body); if (r.ok) stats.reports++; this.note('通報しました。この発言は見えなくしました'); return r.ok; } catch (e) { this.note('通報しました(送れなかったので、あとでもう一度届けます)'); return false; }
  }
  block(uid) {
    const o = O(); if (!o || !uid || uid === this.uid) return;
    o.hideUid(uid);
    this.note('この人を見えなくしました(選手も発言も出ません。戻すのは 一時停止の「ほかの人」から)');
    this.drawList();
  }
  async remove(id) {
    const m = this.msgs[id]; if (!m || m.u !== this.uid) return false;
    try { const r = await this.patchRoot({ [`bokura_chat/v1/${this.room}/${id}`]: null }); return r.ok; } catch (e) { return false; }
  }
  // ---------------------------------------------------------- 頭の上の吹き出し(その人の選手が近くに出ている時だけ。5 秒)
  headBubble(uid, text) {
    const o = O(); const p = o && o.inst && o.inst.peers.get(uid);
    if (!p || !p.F || !p.F.root.visible || !(p.dist < 30)) return;
    const old = this.bubs.find((b) => b.uid === uid); if (old) this.dropBub(old);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(text), depthWrite: false, depthTest: false, transparent: true }));
    sp.renderOrder = 7; sp.scale.set(0.01, 0.01, 1);
    p.F.root.add(sp);
    this.bubs.push({ uid, sp, t: 0, p });
    if (this.bubs.length > 6) this.dropBub(this.bubs[0]);
  }
  dropBub(b) { if (b.sp.parent) b.sp.parent.remove(b.sp); if (b.sp.material.map) b.sp.material.map.dispose(); b.sp.material.dispose(); this.bubs = this.bubs.filter((x) => x !== b); }
  tickBubbles(dt) {
    for (const b of [...this.bubs]) {
      b.t += dt; const F = b.p.F;
      if (b.t > 5 || !F || b.sp.parent !== F.root || !this.S.on) { this.dropBub(b); continue; }
      const k = b.t, pop = k < 0.18 ? k / 0.18 : 1, ds = 1.1 * Math.max(1, Math.min(2.2, (b.p.dist || 7) / 7));
      const w = 2.3 * pop * ds, h = w * 112 / 512;
      b.sp.scale.set(w, h, 1);
      const top = F.label && F.label.visible ? F.label.position.y + F.label.scale.y / 2 : 2.05;
      const stamp = b.p.bub ? b.p.bub.scale.y + 0.1 : 0;
      b.sp.position.y = top + 0.1 + stamp + h / 2;
      b.sp.material.opacity = k > 4.5 ? Math.max(0, 1 - (k - 4.5) / 0.5) : 1;
    }
  }
  // ---------------------------------------------------------- 画面
  css() {
    if (document.getElementById('chatCss')) return;
    const st = document.createElement('style'); st.id = 'chatCss';
    st.textContent = `
#chat{position:fixed;left:12px;bottom:40px;z-index:31;font-family:"Hiragino Sans","Yu Gothic","Meiryo",sans-serif;display:flex;flex-direction:column-reverse;align-items:flex-start;gap:6px;pointer-events:none}
#chat.hide{display:none}
#chat .cb{pointer-events:auto;position:relative;width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.85);background:rgba(10,22,48,.72);color:#fff;font:700 21px/42px sans-serif;text-align:center;padding:0;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.35)}
#chat .cb small{position:absolute;right:-6px;bottom:-6px;font:800 9px/14px sans-serif;background:#ffd65a;color:#3a2300;border-radius:7px;padding:0 4px}
#chat .cb b{position:absolute;right:-5px;top:-5px;min-width:18px;height:18px;border-radius:9px;background:#ff4b4b;color:#fff;font:800 11px/18px sans-serif;padding:0 4px}
#chat .cb b:empty{display:none}
#chat .tk{pointer-events:none;max-width:300px;display:flex;flex-direction:column;gap:3px}
#chat .tk div{background:rgba(0,0,0,.55);color:#fff;border-radius:9px;padding:3px 9px;font:600 12.5px/18px sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .5s}
#chat .tk div i{font-style:normal;color:#ffd65a;margin-right:6px}
#chat .pn{pointer-events:auto;width:330px;max-width:calc(100vw - 24px);background:rgba(8,20,44,.86);border:2px solid rgba(255,255,255,.55);border-radius:14px;box-shadow:0 6px 20px rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden;color:#fff}
#chat .pn.hide,#chat .tk.hide{display:none}
#chat .hd{display:flex;align-items:center;justify-content:space-between;padding:5px 8px 5px 12px;font:800 13px/22px sans-serif;background:rgba(255,255,255,.08)}
#chat .hd button{border:0;background:transparent;color:#fff;font:800 18px/22px sans-serif;cursor:pointer;padding:0 6px}
#chat .ls{height:200px;overflow-y:auto;padding:6px 10px;display:flex;flex-direction:column;gap:3px;overscroll-behavior:contain}
#chat .ln{font:500 13.5px/1.45 sans-serif;word-break:break-word;border-radius:6px;padding:1px 4px;cursor:pointer}
#chat .ln:hover{background:rgba(255,255,255,.08)}
#chat .ln b{color:#8fd0ff;margin-right:6px;font-weight:800}
#chat .ln.me b{color:#ffd65a}
#chat .ln.pd{opacity:.55}
#chat .mn{display:flex;gap:6px;padding:3px 0 5px 4px;flex-wrap:wrap}
#chat .mn button{height:30px;padding:0 12px;border-radius:15px;border:1.5px solid rgba(255,255,255,.6);background:#20457f;color:#fff;font:800 12px sans-serif;cursor:pointer}
#chat .mn button.rp{background:#8a2b2b}
#chat .em{color:#b9c8e6;font:600 12.5px/1.6 sans-serif;padding:10px 2px}
#chat form{display:flex;gap:6px;padding:7px;border-top:1px solid rgba(255,255,255,.18)}
#chat input{flex:1;min-width:0;height:36px;border-radius:10px;border:2px solid #8fb2e8;background:#fff;color:#12305e;padding:0 9px;font:600 15px sans-serif}
#chat form button{height:36px;padding:0 13px;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 14px sans-serif;cursor:pointer}
#chat .nt{min-height:0;font:700 12px/1.4 sans-serif;color:#ffd65a;padding:0 10px}
#chat .nt:empty{display:none}
#chat .nt:not(:empty){padding:3px 10px 6px}
#chat .ag{padding:12px;font:600 13px/1.6 sans-serif}
#chat .ag p{margin:0 0 8px}
#chat .ag button{height:38px;width:100%;border-radius:10px;border:0;background:linear-gradient(#ffd65a,#f0a91a);color:#3a2300;font:900 15px sans-serif;cursor:pointer}
body.replayOn #chat,body.photo #chat{display:none!important}
body.touch #chat{left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));bottom:auto;flex-direction:column}
body.touch #chat .cb{width:42px;height:42px;font-size:19px;line-height:38px}
body.touch #chat .pn{width:min(250px,calc(100vw - 150px))}
body.touch #chat .ls{height:150px}
body.touch #chat .tk{max-width:min(240px,calc(100vw - 150px))}
#chatOpt small{display:block;margin-top:8px;font-size:11.5px;color:#2c4878;line-height:1.5}
`;
    document.head.appendChild(st);
  }
  ui() {
    const el = document.createElement('div'); el.id = 'chat'; el.className = 'hide';
    el.innerHTML = '<button type="button" class="cb" aria-label="チャット">💬<b></b><small>Enter</small></button>'
      + '<div class="tk"></div>'
      + '<div class="pn hide" role="dialog" aria-label="この球場のチャット"><div class="hd"><span class="tt">この球場のチャット</span><button type="button" data-a="close" aria-label="とじる">×</button></div>'
      + '<div class="ag hide"><p>同じ球場にいる人と文字で話せます。</p><p>・名前・電話番号・住所・学校・SNS の ID など、自分やほかの人の情報は書かないでください(送れません)。<br>・いやな発言は、押すと「通報」「この人を見えなくする」ができます。<br>・一時停止の「チャット」で表示しないにもできます。</p><button type="button" data-a="agree">わかった</button></div>'
      + '<div class="ls" aria-live="polite"></div><div class="nt"></div>'
      + `<form autocomplete="off"><input type="text" maxlength="${MAX_LEN}" placeholder="この球場の人に送る(${MAX_LEN} 字まで)" enterkeyhint="send" aria-label="送る文"><button type="submit">送る</button></form></div>`;
    if (IS_TOUCH) el.querySelector('.cb small').remove();
    const stop = (e) => e.stopPropagation();
    for (const ev of ['pointerdown', 'mousedown', 'wheel']) el.addEventListener(ev, stop);
    el.addEventListener('touchstart', stop, { passive: true }); el.addEventListener('touchmove', stop, { passive: true });
    const inp = el.querySelector('input');
    for (const ev of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ev, (e) => {
      e.stopPropagation();
      if (ev === 'keydown' && e.key === 'Escape') { e.preventDefault(); inp.blur(); this.setOpen(false); }
    });
    el.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const v = inp.value; if (!v.trim()) return;
      const r = await this.send(v);
      if (r.ok) inp.value = '';
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('button');
      if (b && b.classList.contains('cb')) { this.setOpen(!this.open); return; }
      if (b && b.dataset.a === 'close') { this.setOpen(false); return; }
      if (b && b.dataset.a === 'agree') { this.S.agreed = true; this.save(); this.drawList(); if (!IS_TOUCH) inp.focus(); return; }
      if (b && b.dataset.m) {
        const id = b.dataset.id, uid = (this.msgs[id] || {}).u;
        if (b.dataset.m === 'report') this.report(id);
        else if (b.dataset.m === 'block') this.block(uid);
        else if (b.dataset.m === 'del') this.remove(id);
        this.menuFor = null; this.drawList(); return;
      }
      const ln = e.target.closest('.ln');
      if (ln && !ln.classList.contains('pd')) { this.menuFor = this.menuFor === ln.dataset.id ? null : ln.dataset.id; this.drawList(); }
    });
    document.body.appendChild(el); this.el = el;
  }
  setOpen(v) {
    v = !!v && this.active;
    if (this.open === v) return;
    this.open = v; this.menuFor = null;
    const el = this.el; if (!el) return;
    el.querySelector('.pn').classList.toggle('hide', !v);
    if (v) { this.unread = 0; this.drawList(); const inp = el.querySelector('input'); if (!IS_TOUCH && this.S.agreed) setTimeout(() => inp.focus(), 0); }
    else { const inp = el.querySelector('input'); if (document.activeElement === inp) inp.blur(); }
  }
  paint() {
    const el = this.el; if (!el) return;
    const A = app(), on = this.active && this.avail !== false && !(A && A.overlay);
    el.classList.toggle('hide', !on);
    if (!on) return;
    const b = el.querySelector('.cb b'), t = this.unread ? String(Math.min(99, this.unread)) : '';
    if (b.textContent !== t) b.textContent = t;
    el.querySelector('.tk').classList.toggle('hide', this.open);
    this.place();
  }
  // 11/29 夜 スマホの縦: 左上の「はじめの案内・目標」の札(js/mokuhyo.js の #mkCard)と重ならないよう、その札の下へ置く(横向き・PC は今のまま)
  place() {
    const el = this.el; if (!IS_TOUCH || !el) return;
    const now = performance.now(); if (this._plT && now - this._plT < 250) return; this._plT = now;
    let top = '';
    if (innerHeight > innerWidth) {
      const c = document.getElementById('mkCard');
      if (c && !c.classList.contains('hide') && getComputedStyle(c).display !== 'none') {
        const r = c.getBoundingClientRect();
        if (r.width && r.height && r.left < 120 && r.top < innerHeight * 0.5) top = Math.round(r.bottom + 8) + 'px';
      }
    }
    if (el.style.top !== top) el.style.top = top;
  }
  ticker(v) {
    const tk = this.el && this.el.querySelector('.tk'); if (!tk || this.open) return;
    const d = document.createElement('div'); const i = document.createElement('i'); i.textContent = v.name; d.append(i, document.createTextNode(v.text));
    tk.appendChild(d); while (tk.children.length > 2) tk.firstChild.remove();
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 600); }, 6000);
  }
  note(t) {
    const n = this.el && this.el.querySelector('.nt'); if (!n) return;
    n.textContent = t; clearTimeout(this._nt); this._nt = setTimeout(() => { n.textContent = ''; }, 3500);
    if (!this.open && t) { const tk = this.el.querySelector('.tk'); const d = document.createElement('div'); d.textContent = t; tk.appendChild(d); setTimeout(() => d.remove(), 3500); }
  }
  drawList() {
    const el = this.el; if (!el) return;
    const ls = el.querySelector('.ls'), ag = el.querySelector('.ag'), form = el.querySelector('form');
    ag.classList.toggle('hide', !!this.S.agreed);
    ls.classList.toggle('hide', !this.S.agreed); form.classList.toggle('hide', !this.S.agreed || this.avail === false);
    if (!this.S.agreed) return;
    const atEnd = ls.scrollHeight - ls.scrollTop - ls.clientHeight < 30;
    ls.innerHTML = '';
    const L = this.list();
    if (this.avail === false) { const d = document.createElement('div'); d.className = 'em'; d.textContent = 'チャットは準備中です。'; ls.appendChild(d); }
    else if (!L.length) { const d = document.createElement('div'); d.className = 'em'; d.textContent = 'まだ発言はありません。この球場にいる人に あいさつしてみよう。'; ls.appendChild(d); }
    for (const v of L) {
      const d = document.createElement('div'); d.className = 'ln' + (v.mine ? ' me' : '') + (v.pending ? ' pd' : ''); d.dataset.id = v.id;
      const b = document.createElement('b'); b.textContent = v.name; d.append(b, document.createTextNode(v.text)); ls.appendChild(d);
      if (this.menuFor === v.id) {
        const mn = document.createElement('div'); mn.className = 'mn';
        const mk = (m, t, cls) => { const x = document.createElement('button'); x.type = 'button'; x.dataset.m = m; x.dataset.id = v.id; x.textContent = t; if (cls) x.className = cls; mn.appendChild(x); };
        if (v.mine) mk('del', '消す'); else { mk('report', '通報する', 'rp'); mk('block', 'この人を見えなくする'); }
        mk('none', 'とじる');
        ls.appendChild(mn);
      }
    }
    if (atEnd || this._stick !== false) ls.scrollTop = ls.scrollHeight;
  }
  onKey(e) {
    if (!this.active || e.repeat) return;
    const A = app(); if (A && A.overlay) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const m = O() && O().inst && O().inst.mode();
      if (m === 'defense') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.setOpen(true);
      if (this.S.agreed) this.el.querySelector('input').focus();
    }
  }
  // ---------------------------------------------------------- 一時停止の段「チャット」(online.js の「ほかの人」の段の下)
  injectPause() {
    if (this.opt) return;
    const after = document.getElementById('onlOpt'); if (!after) return;
    const o = document.createElement('div'); o.className = 'opt'; o.id = 'chatOpt';
    o.innerHTML = '<div class="lab"><i class="li li-eye"></i>チャット(この球場)</div><div class="seg"><button type="button" data-v="on">表示する</button><button type="button" data-v="off">表示しない</button></div>'
      + `<small>同じ球場にいる人と文字で話せます(${MAX_LEN} 字まで)。電話番号・メール・URL・SNS の ID・住所などは送れません。いやな発言は押して「通報」「この人を見えなくする」。見えなくした人を戻すのは 上の「ほかの人」から。表示しない を選ぶと 読みも送りもしません。</small>`;
    after.after(o);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.v) { this.S.on = b.dataset.v === 'on'; this.save(); if (!this.S.on) this.stop(); }
      this.paintPause();
    });
    this.opt = o;
    const ui = app().ui, pz = ui.pause.bind(ui);
    ui.pause = (...a) => { const r = pz(...a); try { this.paintPause(); } catch (er) { /* 段が無い */ } return r; };
    this.paintPause();
  }
  paintPause() {
    const o = this.opt; if (!o) return;
    const m = O() && O().inst ? O().inst.mode() : null; o.classList.toggle('hide', m === 'defense' || m === 'bat' || m === 'pitch');
    for (const b of o.querySelectorAll('.seg button')) { const on = (b.dataset.v === 'on') === !!this.S.on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }
}

const WEBLIM = (() => { try { const C = window.Capacitor; if ((window.IPPOME_APP && !window.IPPOME_APP.web) || (C && C.isNativePlatform && C.isNativePlatform())) return false; } catch (e) { /* */ } return !new URLSearchParams(location.search).has('webfull'); })();   // 12/4 持ち主「ブラウザ版は機能を限定」: アプリでない時はオンラインの機能を止める(?webfull=1 で試験)
let inst = null;
const boot = () => {
  if (params.has('nochat') || params.has('noonline') || WEBLIM) return;   // 1204weblim
  if (!window.__online || !window.__online.inst || !window.__online.place) { setTimeout(boot, 300); return; }
  inst = new Chat();
  window.__chat = {
    get inst() { return inst; }, stats, checkOut, cleanIn, pushId,
    get active() { return inst.active; }, get room() { return inst.room; }, get avail() { return inst.avail; }, get open() { return inst.open; },
    list: () => inst.list().map((v) => ({ id: v.id, u: v.u, name: v.name, text: v.text, mine: !!v.mine, pending: !!v.pending })),
    raw: () => JSON.parse(JSON.stringify(inst.msgs)),
    send: (s) => inst.send(s), report: (id) => inst.report(id), block: (u) => inst.block(u), remove: (id) => inst.remove(id),
    setOpen: (v) => inst.setOpen(v), agree: () => { inst.S.agreed = true; inst.save(); inst.drawList(); },
    setOn: (v) => { inst.S.on = !!v; inst.save(); if (!v) inst.stop(); }, setting: () => ({ ...inst.S }),
    bubbles: () => inst.bubs.map((b) => ({ uid: b.uid, t: b.t })), resetRate: () => { inst.lastSend = 0; },
  };
};
boot();
export default null;
