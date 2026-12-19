// 12/1 夕 持ち主「オプション設定を追加してください」(作業 opt1201): 今ある設定を 1 か所に集めた「オプション」の画面。
//   入口: タイトルの下の帯(ロッカー・コレクション・あそびかた の右)と、一時停止の「オプション」。
//   新しい設定は作らない。中の値はそれぞれの仕組みの物をそのまま使う(二重に持たない):
//     画質 = main.js の setQualPref(r4walk.q4)/ 音 = 一時停止の棒(#volAll など)と 入・切(#bgmBtn・#voiceBtn・#soundBtn)を押したのと同じ /
//     ガイド・落下点・画面に出すもの = js/hudprefs.js / 視点 = ui.sel.view / チュートリアル = js/tutorial.js / 公式SNS = js/sns.js /
//     クレジット = ui.credits() / 不具合・要望 = js/discord.js の案内の画面(12/5 discord1205。前は #supportLink = js/review_ask.js の窓口の頁)/ ユーザーネーム = オンライン対戦の画面(js/versus.js の名前の欄を開く)
//   ?noopt=1 で入れない。試験は window.__bpOpt。
const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const A = () => window.__app;
const TERMS_URL = 'https://yurustudio.github.io/bokuranoballpark/play/terms_online.html';
const PRIVACY_URL = 'https://yurustudio.github.io/bokuranoballpark/privacy.html';
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
// 12/5 ext1205 外の URL は 1 つの仕組みだけで開く。アプリ(iOS・Android)は location だけ(Capacitor がページを動かさずに外のブラウザ・アプリへ渡す)。ブラウザ版は新しいタブだけ。
//   前は window.open(…, 'noopener') が開けても null を返すので、アプリでは location も走って 2 回開いていた
function openUrl(url) { if (isNative()) { location.href = url; return; } try { window.open(url, '_blank', 'noopener'); } catch (e) { /* 開けない */ } }
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 一時停止の棒と同じ並び(ui.js が r4walk.vol.* に覚える)
const VOLS = [['volAll', '全体', 100], ['volBgm', 'BGM', 150], ['volSfx', '効果音', 150], ['volVoice', '実況', 100], ['volAmb', '球場の音', 100], ['volSong', '応援歌', 150], ['volCrowd', '歓声', 150]];
// 画面に出すもの(js/hudprefs.js の ITEMS と同じ名前。ガイド・落下点は「守備」の段に出す)
const HUD = [
  { g: '歩く・過ごす時', items: [['wallet', 'お金'], ['bag', '持ち物(袋)'], ['goal', '目標と道案内'], ['map', '小さな地図']] },
  { g: '守備の時', items: [['carPop', 'プレーの札(UZRなど)']] },
  { g: 'どちらも', items: [['board', '点数板'], ['help', '操作の説明', 'pc']] },
];

let el = null, from = 'title';
// 12/8 padflip1217 塁のボタンの並び(js/ui.js の pad() が r4walk.padflip を読む)。?nopadflip=1 で行ごと出さない
const PADFLIP = !Q.has('nopadflip');
const padFlipOn = () => { try { return localStorage.getItem('r4walk.padflip') === '1'; } catch (e) { return false; } };
// 12/20 silent1220 iPhone・iPad(アプリもブラウザも)は、本体の消音(マナーモード)の間、ゲームの音(Web Audio)が全部消える(WebKit は Web Audio だけの時 ambient のカテゴリにする)。
//   音の段の下に案内を1行だけ出す。?nosilenthint=1 で出さない・?silenthint=1 で iOS でなくても出す(試験用)
const isIOSLike = () => { try { const C = window.Capacitor; if (C && C.getPlatform && C.getPlatform() === 'ios') return true; } catch (e) { /* */ } const ua = navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1); };
const SILENT_HINT = !Q.has('nosilenthint') && (Q.has('silenthint') || isIOSLike());

function build() {
  if (el) return el;
  el = document.createElement('section'); el.id = 'optScreen'; el.className = 'screen hide'; el.setAttribute('aria-label', 'オプション');
  const touch = !!(A() && A().state && A().state().touch) || document.body.classList.contains('touch') || matchMedia('(pointer:coarse)').matches;
  const seg2 = (key, a, b) => `<div class="seg oSeg" data-o="${key}"><button type="button" data-v="1">${a}</button><button type="button" data-v="0">${b}</button></div>`;
  const row = (lab, html, sub) => `<div class="oRow"><div class="oLab">${lab}${sub ? `<small>${sub}</small>` : ''}</div>${html}</div>`;
  const tiers = (A() && A().qualTiers) || ['lite', 'std', 'high'];
  const QD = { lite: ['軽量', '', '古いスマホ・動きが重い時に。影を消し、細かさを下げて軽く動かします'], std: ['標準', '', '見た目と動きのちょうど良い形です(はじめはこれ)'], high: ['高画質', '(重め)', 'きれいに描きます。動きが重くなったり、古いスマホでは落ちることがあります'] };   // 12/1 16:30 持ち主「高画質も入れてください ただし重めと付けてください」
  const sns = (window.__bpSns && window.__bpSns.SNS) || [];
  el.innerHTML = `<div class="bgArt"></div>
  <div class="sheet oSheet">
    <div class="head"><button class="back" type="button" data-o="back" aria-label="戻る">戻る</button><h2>オプション</h2></div>
    <div class="opt" id="oQual"><div class="lab">画質</div>
      <div class="oQual">${tiers.map((k) => `<button type="button" data-qual="${k}"><b>${QD[k] ? QD[k][0] : k}${QD[k] && QD[k][1] ? `<em>${QD[k][1]}</em>` : ''}</b><small>${QD[k] ? QD[k][2] : ''}</small></button>`).join('')}</div>
      <div class="oNote" data-qualnote></div></div>
    <div class="opt" id="oSound"><div class="lab">音</div>
      ${row('BGM', seg2('bgm', '入', '切'))}
      ${row('実況', seg2('voice', '入', '切'))}
      ${row('音(全部)', seg2('sound', '入', '切'), '切にすると、すべての音を出しません')}
      <div class="oVols">${VOLS.map(([id, t, max]) => `<label class="vol"><span>${t}</span><input type="range" min="0" max="${max}" data-vol="${id}" aria-label="${t}の音量"></label>`).join('')}</div>
      ${SILENT_HINT ? '<small class="oHint" data-o="silentHint">音が出ない時は、本体の消音モード(マナーモード)を切ってみてください</small>' : ''}</div>
    <div class="opt" id="oDef"><div class="lab">守備</div>
      ${row('ガイド', seg2('guide', '有り', '無し'), '捕る場所への矢印と、声の案内')}
      ${row('落下点', seg2('fall', '出す', '出さない'), 'ボールが落ちる所の輪')}</div>
    <div class="opt" id="oCtl"><div class="lab">操作</div>
      ${row('視点', '<div class="seg oSeg" data-o="view"><button type="button" data-v="3p">後ろから</button><button type="button" data-v="1p">自分の目</button></div>')}
      ${PADFLIP ? row('塁のボタン', '<div class="seg oSeg" data-o="padflip"><button type="button" data-v="0">いつもの</button><button type="button" data-v="1">本塁が下</button></div>', '「本塁が下」は一塁が右・二塁が上・三塁が左(捕手の時はいつもこの並び)') : ''}</div>
    <div class="opt" id="oHud"><div class="lab">画面に出すもの</div>
      ${HUD.map((g) => { const its = g.items.filter((x) => !(x[2] === 'pc' && touch)); return its.length ? `<div class="oSub">${g.g}</div><div class="oChecks">${its.map(([k, t]) => `<button type="button" data-hud="${k}">${t}</button>`).join('')}</div>` : ''; }).join('')}
      <small class="oHint">出さない物も、一時停止の画面からいつでも開けます</small></div>
    <div class="opt" id="oHelp"><div class="lab">あそびかた</div>
      <button type="button" class="oWide" data-o="tut">チュートリアルをもう一度見る</button></div>
    <div class="opt" id="oBug"><div class="lab">不具合・ご意見</div>
      <button type="button" class="oWide" data-o="bug">Discord で教える</button>
      <small class="oHint">うまく動かない時や、こうしてほしい所があれば(版の番号と、書いてほしいことも出ます)</small></div>
    ${sns.length ? `<div class="opt" id="oSns"><div class="lab">公式SNS</div><div class="oSnsRow">${sns.map((s) => `<button type="button" class="oSnsB" data-sns="${s.k}"><i style="background:${s.bg};color:${s.fg}" aria-hidden="true">${s.t}</i>${esc(s.name)}</button>`).join('')}</div><small class="oHint">最新の動画・お知らせ</small></div>` : ''}
    <div class="opt" id="oData"><div class="lab">データ</div>
      ${row('ユーザーネーム', '<button type="button" class="oSmall" data-o="name">変える</button>', '<span data-o="nameNow"></span>')}
      <small class="oHint" data-o="nameHint"></small></div>
    <div class="opt" id="oAbout"><div class="lab">このアプリについて</div>
      <div class="oLinks">
        <button type="button" data-o="cred">クレジット</button>
        <button type="button" data-o="terms">利用規約(オンライン)</button>
        <button type="button" data-o="privacy">プライバシーポリシー</button>
        <button type="button" data-o="support">不具合・要望を送る</button>
      </div></div>
    <button type="button" class="go oBack" data-o="back">もどる</button>
  </div>`;
  document.body.appendChild(el);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('keydown', (e) => e.stopPropagation());
  el.addEventListener('click', onClick);
  el.querySelectorAll('[data-vol]').forEach((inp) => {
    inp.addEventListener('input', () => { const src = $(inp.dataset.vol); if (!src) return; src.value = inp.value; src.dispatchEvent(new Event('input', { bubbles: true })); });
  });
  return el;
}

function onClick(e) {
  e.stopPropagation();
  const b = e.target.closest && e.target.closest('button'); if (!b || !el.contains(b)) return;
  const app = A(), ui = app && app.ui;
  if (b.dataset.sns) return;   // js/sns.js が開く
  if (b.dataset.qual) { if (app && app.setQualPref) app.setQualPref(b.dataset.qual); paint(); return; }
  if (b.dataset.hud) { const h = app && app.hudPrefs; if (h) h.set(b.dataset.hud, !h.get(b.dataset.hud)); paint(); return; }
  const seg = b.closest('.oSeg');
  if (seg) {
    const k = seg.dataset.o, on = b.dataset.v === '1';
    if (k === 'bgm' || k === 'voice' || k === 'sound') { const id = { bgm: 'bgmBtn', voice: 'voiceBtn', sound: 'soundBtn' }[k], src = $(id); if (src && src.classList.contains('on') !== on) src.click(); }
    else if (k === 'guide' || k === 'fall') { const h = app && app.hudPrefs; if (h) h.set(k, on); }
    else if (k === 'padflip') { try { if (on) localStorage.setItem('r4walk.padflip', '1'); else localStorage.removeItem('r4walk.padflip'); } catch (er) { /* */ } }
    else if (k === 'view' && ui) { ui.sel.view = b.dataset.v; try { app.store('r4walk.sel', ui.sel); } catch (er) { /* */ } if (from === 'pause' && app.setView) app.setView(b.dataset.v); try { ui.refresh(); } catch (er) { /* */ } }
    setTimeout(paint, 30); return;
  }
  const k = b.dataset.o;
  if (k === 'back') { close(); return; }
  if (k === 'tut') {
    const wasPause = from === 'pause';
    close(true);
    if (wasPause) { const t = $('pzTut'); if (t) t.click(); }
    else if (window.__tut && window.__tut.open) window.__tut.open(0, 'title');
    return;
  }
  if (k === 'cred') { if (ui && ui.credits) ui.credits(); return; }
  if (k === 'terms') { openUrl(TERMS_URL); return; }
  if (k === 'privacy') { openUrl(PRIVACY_URL); return; }
  if (k === 'bug' || k === 'support') { const G = window.__bpBug; if (G && G.open && G.open()) return; const s = $('supportLink'); if (s) s.click(); return; }   // 12/5 discord1205 案内の画面(js/discord.js)。無い時は前の窓口の頁
  if (k === 'name') {
    if (from !== 'title') return;
    const V = window.__vs, vb = document.querySelector('#modes .mode[data-mode="versus"]');
    close(true);
    if (vb) vb.click(); else if (V && V.open) V.open();
    setTimeout(() => { try { const v = V && V.v; if (v && v.state === 'menu') { v.editName = true; v.nameErr = ''; v.renderMenu(); const i = v.el && v.el.querySelector('.vsName input'); if (i) i.focus(); } } catch (er) { /* 対戦の画面がまだ */ } }, 150);
  }
}

function paint() {
  if (!el) return;
  const app = A(), h = app && app.hudPrefs, ui = app && app.ui;
  const q = app && app.qual ? app.qual.q : 'std';
  el.querySelectorAll('[data-qual]').forEach((b) => { const on = b.dataset.qual === q; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  const nt = el.querySelector('[data-qualnote]'); if (nt) nt.textContent = app && app.qualNote ? app.qualNote() : '';
  const st = {
    bgm: !!($('bgmBtn') && $('bgmBtn').classList.contains('on')),
    voice: !!($('voiceBtn') && $('voiceBtn').classList.contains('on')),
    sound: !!($('soundBtn') && $('soundBtn').classList.contains('on')),
    guide: h ? h.get('guide') : true, fall: h ? h.get('fall') : true,
  };
  el.querySelectorAll('.oSeg').forEach((seg) => {
    const k = seg.dataset.o;
    seg.querySelectorAll('button').forEach((b) => { const on = k === 'view' ? (ui && ui.sel ? (ui.sel.view || '3p') : '3p') === b.dataset.v : k === 'padflip' ? (b.dataset.v === '1') === padFlipOn() : (b.dataset.v === '1') === !!st[k]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  });
  el.querySelectorAll('[data-hud]').forEach((b) => { const on = h ? h.get(b.dataset.hud) : true; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  el.querySelectorAll('[data-vol]').forEach((inp) => { const src = $(inp.dataset.vol); if (src) inp.value = src.value; });
  // ユーザーネーム(オンライン対戦の名前)
  let n = ''; try { const v = window.__vs && window.__vs.v; n = v && v.savedName ? v.savedName() : ''; } catch (e) { n = ''; }
  const nn = el.querySelector('[data-o="nameNow"]'); if (nn) nn.textContent = n ? `いま: ${n}` : 'まだ決めていません';
  const nb = el.querySelector('[data-o="name"]'), hint = el.querySelector('[data-o="nameHint"]');
  if (nb) { nb.disabled = from !== 'title'; nb.textContent = n ? '変える' : '決める'; }
  if (hint) hint.textContent = from === 'title' ? 'オンライン対戦で使う名前です' : 'タイトルに戻ってから変えられます(オンライン対戦の名前)';
  // 12/1 夜 アプリ版だけ: 購入の年齢の区分と今月の上限(shop/shop.js の __bpStore.agePaint が行を足す・描き直す)
  try { const B = window.__bpStore, box = el.querySelector('#oData'); if (B && B.agePaint && box) B.agePaint(box); } catch (e) { /* ブラウザ版は無し */ }
}

function open(f) {
  if (Q.has('noopt')) return;
  build();
  from = f === 'pause' ? 'pause' : 'title';
  if (from === 'pause') { const p = $('panel'); if (p) p.classList.add('hide'); }
  paint();
  el.classList.remove('hide');
  document.body.classList.add('optOn');
  el.scrollTop = 0; { const sh = el.querySelector('.sheet'); if (sh) sh.scrollTop = 0; }
}
// quiet: 次の画面(チュートリアル・対戦)へ行くので、一時停止には戻さない
function close(quiet) {
  if (!el || el.classList.contains('hide')) return;
  el.classList.add('hide');
  document.body.classList.remove('optOn');
  const app = A();
  if (from === 'pause' && !quiet) { const p = $('panel'); if (p) p.classList.remove('hide'); }
  try { if (app && app.hudPrefs && app.hudPrefs.paint) app.hudPrefs.paint(); } catch (e) { /* */ }
  try { const g = app && app.defense && app.defense.guide; if (g && g.syncButtons) g.syncButtons(); } catch (e) { /* */ }
  try { if (app && app.ui && app.ui.refresh) app.ui.refresh(); } catch (e) { /* */ }
}
document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && el && !el.classList.contains('hide') && ($('credits') ? $('credits').classList.contains('hide') : true)) { e.stopImmediatePropagation(); e.preventDefault(); close(); } }, true);

// ---------------------------------------------------------------- 入口
function addEntrances() {
  if (Q.has('noopt')) return;
  const dock = $('bpDock');
  if (dock) {
    let b = dock.querySelector('[data-act="opt"]');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.dataset.act = 'opt';
      b.innerHTML = '<i aria-hidden="true"></i>オプション';
      b.addEventListener('click', (e) => { e.stopPropagation(); open('title'); });
    }
    if (dock.lastElementChild !== b) dock.appendChild(b);   // いつも右の端(あそびかた の右)
    dock.dataset.n = String(dock.children.length);
  }
  const rs = $('pzResume');
  if (rs && !$('pzOpt')) {
    const b = document.createElement('button'); b.id = 'pzOpt'; b.type = 'button'; b.className = 'btn';
    b.textContent = 'オプション'; b.title = '画質・音・表示・あそびかた・データ';
    b.addEventListener('click', (e) => { e.stopPropagation(); open('pause'); });
    const r2 = rs.parentNode.querySelector('.row2');
    (r2 || rs).after(b);
  }
}
addEntrances();
setInterval(() => { try { addEntrances(); } catch (e) { /* 飾り */ } }, 500);
// 画質の札などを外から変えた時も合わせる
setInterval(() => { if (el && !el.classList.contains('hide')) paint(); }, 1000);

window.__bpOpt = { open, close, paint, get el() { return el; }, get sheet() { return el && el.querySelector('.sheet'); }, get from() { return from; } };
