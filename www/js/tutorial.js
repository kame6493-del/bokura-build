// 12/1 はじめての人むけのチュートリアル。持ち主(12/1 13:15)「初心者でも分かるようにチュートリアル入れてくださいチュートリアルはスキップしますか?みたいなのも入れて下さい」
//   初めて開いた人に「チュートリアルをやりますか?」(やる(約1分)・スキップする)。どちらかを選んだら r4walk.tut.v1 に覚えて、次からは出さない。
//   今まで遊んでいる人(下の PLAYED のどれかが残っている人)には自動では出さない。一時停止の「チュートリアルをもう一度見る」と、タイトルの下の帯の「あそびかた」からいつでも見られる。
//   段: (1) 守る (2) 投げる (3) やってみる(js/guide.js の守備の練習を、ノックの仕組みでそのまま使う) (4) 遊び方・UZR (5) ガチャと BP。どの段にも戻る・スキップ。
//   説明の絵は img/tut/*.jpg(ゲームの画面を撮った物。tools/tut_shots_1201.py)の上に、丸と矢印を CSS(tutorial.css)で重ねる。
//   defense.js には触らない。練習の打球・判定は guide.js のまま。この中で guide の 3 つの関数(tutSteps・tutBall・endTut)を、チュートリアルの練習の間だけ包む。
import { mkEv } from './mokuhyo_data.js';

const KEY = 'r4walk.tut.v1';   // 'done'(最後まで見た)/ 'skip'(スキップした)
// 遊んだ印(起動しただけでは書かれない物。12/1 空の保存で起動して確かめた: 起動で書かれるのは fp.gift2・fp.yen・alive・viewReset1・evcache.v1・sel だけ)
const PLAYED = ['r4walk.defTut', 'r4walk.knockBest', 'r4walk.career.v1', 'r4walk.career.hof.v1', 'r4walk.guideN', 'r4walk.catchHelp', 'r4walk.carTut',
  'r4walk.vs.v1', 'r4walk.hud.n', 'r4walk.mk.visited', 'r4walk.gear.v1', 'r4walk.guideAsk', 'r4walk.lapBest'];
const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 残せなくても遊べる */ } };
const VETERAN = PLAYED.some((k) => get(k) != null);
const touch = () => document.body.classList.contains('touch');

// ---------------------------------------------------------------- 絵の部品
const ARROW = '<svg viewBox="0 0 64 64"><path d="M32 4 L58 34 H42 V60 H22 V34 H6 Z" fill="#ffd34a" stroke="#5a3a00" stroke-width="4" stroke-linejoin="round"/></svg>';
const mk = (x, y, s, c = '') => `<i class="tuMk ${c}" style="left:${x}%;top:${y}%;width:${s}%"></i>`;
const lb = (x, y, t, c = '') => `<span class="tuLb ${c}" style="left:${x}%;top:${y}%">${t}</span>`;
const ar = (x, y, r) => `<span class="tuAr" style="left:${x}%;top:${y}%;--r:${r}deg">${ARROW}</span>`;
const shot = (n, marks, extra = '') => `<div class="tuPic img ${touch() ? 'sp' : ''} ${extra}"><img src="img/tut/${touch() ? 'sp' : 'pc'}_${n}.jpg?v=1201" alt="ゲームの画面">${marks}</div>`;

const STEPS = ['まもる', 'なげる', 'れんしゅう', 'あそびかた', 'ガチャ'];
const PRACTICE = ['うごく', 'フライをとる', 'ゴロをとる', '投げる'];

// ---------------------------------------------------------------- ページ(1 画面に 2〜3 行)
function pages() {
  const T = touch();
  return [
    { s: 0, h: '自分の目で守る',
      pic: () => (T ? shot('chase', mk(48.5, 12.6, 13) + lb(70, 12.6, 'ボール') + mk(14, 56, 34) + lb(22, 43, '落ちる所', 'big') + ar(40, 50, -118))
        : shot('chase', mk(48.8, 53.8, 6) + lb(48.8, 44, 'ボール') + mk(23.5, 78.2, 24) + lb(23.5, 63, '落ちる所', 'big') + ar(39, 72, -110))),
      t: ['あなたは野手。自分の目で見て守ります。', 'ボールが飛んできたら、地面の<b>わっか</b>へ走ろう。そこが落ちる所。', 'わっかで止まって待てばとれる!'] },
    { s: 0, h: 'うごかしかた',
      pic: () => (T ? shot('chase', mk(21.5, 80.2, 38) + lb(21.5, 62, 'ここで走る', 'big') + mk(56.4, 61.7, 24, 'red') + mk(84.1, 63.1, 24, 'red') + mk(57.4, 85.6, 24, 'red') + lb(80, 47, 'とる時のボタン'))
        : shot('chase', mk(50, 64, 9) + lb(64, 64, 'この向きへ走る') + `<div class="tuKeys"><div class="kr"><span class="wasd"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>&nbsp;走る</div></div>`)),
      t: T ? ['左下の<b>スティック</b>で走る。金色の矢印の向きへ動かそう。', 'フライは「オーライ」。高い球は「ジャンプ」、遠い球は「飛び込む」。']
        : ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> で走る。マウスの右ボタンをおしたまま動かすと見回せる。', '<kbd>E</kbd> オーライ(フライ) ・ <kbd>Space</kbd> ジャンプ・ <kbd>F</kbd> 飛び込む'] },
    { s: 1, h: '投げる',
      pic: () => (T ? shot('throw', mk(53.3, 74.3, 21) + mk(70.8, 59, 19, 'red') + mk(88.2, 74.3, 19, 'red') + mk(70.8, 89.6, 19, 'red') + lb(28, 56, '光っているのがおすすめ', 'big') + ar(37, 74.3, 90))
        : shot('throw', mk(23, 30, 10) + lb(40, 30, '光る野手をクリック', 'big') + ar(33, 44, -40) + mk(88.1, 86.6, 7) + lb(78, 74, '数字キーでも OK'))),
      t: T ? ['とったら、下の<b>ボタン</b>で投げる先をえらぶ。', '本塁・一塁・二塁・三塁。外野の遠くからは「中継」へ。', '光っているボタンがおすすめ!']
        : ['とったら、光っている<b>野手</b>をクリック。', 'キーでも投げられる: <kbd>1</kbd>一塁 <kbd>2</kbd>二塁 <kbd>3</kbd>三塁 <kbd>4</kbd>本塁 <kbd>5</kbd>中継', '光っているのがおすすめ!'] },
    { s: 2, h: 'やってみよう!', kind: 'try',
      pic: () => shot('chase', '<i class="pl"></i>', 'tuTry'),
      t: ['やさしいフライとゴロをとって、投げてみよう。', 'うまくできなくてもだいじょうぶ。2回とれなかったら次へ進みます。'] },
    { s: 2, kind: 'done', h: '', pic: () => '', t: [] },   // 練習の結果(doneView で作る)
    { s: 3, h: '遊び方',
      pic: () => `<div class="tuPic art"><div class="tuModes"><div class="tuMode">守備の試合<span>1試合を守る</span></div><div class="tuMode red">守備のキャリア<span>上をめざす</span></div><div class="tuMode blue">オンライン対戦<span>ほかの人と勝負</span></div></div>
        <div class="tuLadder" style="margin-top:9px"><b>高校</b>→<b>社会人</b>→<b class="pro">プロ</b></div></div>`,
      t: ['<b>守備の試合</b>: 1試合を最後まで守る。', '<b>キャリア</b>: 高校 → 社会人 → プロと上がっていく。', '<b>オンライン対戦</b>: 同じ打球でほかの人と勝負!'] },
    { s: 3, h: 'UZR ってなに?',
      pic: () => `<div class="tuPic art"><div class="tuUzr"><div><span>ふつうの野手</span><i style="--w:50%"></i><b>0</b></div><div class="me"><span>あなた</span><i style="--w:76%"></i><b>+1.5</b></div>
        <span class="cap">ふつうの野手より 1.5点多く防いだ!</span></div></div>`,
      t: ['<b>UZR</b>は「ふつうの野手より何点多く防いだか」の数字。', 'むずかしい球をとるとプラス。エラーはマイナス。', 'キャリアのランキングと対戦は UZR できまる!'] },
    { s: 4, h: 'ガチャと BP',
      pic: () => `<div class="tuPic art"><div class="tuGacha"><div class="it"><span class="bp">+100</span>遊ぶとたまる</div><span class="to">›</span><div class="it"><span class="ch"></span>ガチャ</div><span class="to">›</span><div class="it"><span class="gl"></span>道具<span class="up">少し UP</span></div></div>
        <div class="tuSkill"><span>うでまえ</span><i style="--w:86%"></i></div><div class="tuSkill gear" style="margin-top:5px"><span>道具</span><i style="--w:14%"></i></div></div>`,
      t: ['遊ぶと<b>BP</b>がたまる。BP でガチャが引ける。', '道具で動きが少しだけ良くなる。いちばん大事なのは<b>うでまえ</b>!', 'ロッカーで見た目の着せかえもできるよ。'] },
  ];
}
const P_TRY = 3, P_DONE = 4;

// 練習(guide.js)の札の文。子どもでも読める言葉で(チュートリアルの練習の間だけ)
function kidSteps() {
  const T = touch();
  return [
    { h: '1/4 うごいてみよう', p: T ? '左下のスティックで、金色のわっかまで走ろう。' : 'W A S D キーで、金色のわっかまで走ろう。' },
    { h: '2/4 フライをとろう', p: T ? 'ボールが上がったらわっかへ。着いたら止まって「オーライ」をおす。' : 'ボールが上がったらわっかへ。着いたら止まって E キー(オーライ)。' },
    { h: '3/4 ゴロをとろう', p: 'ころがってくるボールの前へ。わっかで止まって待とう。' },
    { h: '4/4 投げよう', p: T ? 'とったら一塁へ。下の「一塁」ボタンをおす。' : 'とったら一塁へ。光る野手をクリック(1 キーでも OK)。' },
  ];
}

// ---------------------------------------------------------------- 状態と画面
const st = { i: 0, from: 'auto', phase: null, prac: null, t0: 0 };
let lay = null;
function ensure() {
  if (lay) return lay;
  lay = document.createElement('div'); lay.id = 'tutLay'; lay.className = 'hide';
  lay.setAttribute('role', 'dialog'); lay.setAttribute('aria-modal', 'true'); lay.setAttribute('aria-label', 'チュートリアル');
  document.body.appendChild(lay);
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu']) lay.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  lay.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    act(b.dataset.a);
  });
  addEventListener('keydown', (e) => {
    if (!lay || lay.classList.contains('hide')) return;
    e.stopPropagation();
    if (e.code === 'Escape') act(lay.querySelector('.tuAsk') ? 'askSkip' : 'skip');
    else if (e.code === 'ArrowRight' || e.code === 'Enter') { const b = lay.querySelector('[data-a].go'); if (b) act(b.dataset.a); }
    else if (e.code === 'ArrowLeft') { const b = lay.querySelector('[data-a="back"]'); if (b && !b.disabled) act('back'); }
  }, true);
  return lay;
}
function showLay(html, wide) {
  ensure();
  lay.innerHTML = `<div class="tuBox${wide ? ' wide' : ''}">${html}</div>`;
  lay.classList.remove('hide');
  try { lay.querySelector('.tuBox').scrollTop = 0; } catch (e) { /* */ }
}
function hideLay() { if (lay) { lay.classList.add('hide'); lay.innerHTML = ''; } }
const isOpen = () => !!(lay && !lay.classList.contains('hide'));

function act(a) {
  if (a === 'askGo') { set(KEY, 'skip'); open(0, 'auto'); }   // 選んだ時点で「次からは出さない」(最後まで見たら done に書き換える)
  else if (a === 'askSkip') { set(KEY, 'skip'); note(); }
  else if (a === 'noteOk') hideLay();
  else if (a === 'skip') { if (get(KEY) !== 'done') set(KEY, 'skip'); note(); }
  else if (a === 'next') go(st.i + 1);
  else if (a === 'back') {
    if (st.i === 0) { if (st.from === 'auto') askView(); else hideLay(); return; }
    if (st.i === P_DONE + 1 && !st.prac) { go(P_TRY); return; }
    go(st.i - 1);
  }
  else if (a === 'try') startPractice();
  else if (a === 'tryLater') { st.prac = { ok: [false, false, false, false], skipped: true, none: true }; go(P_DONE); }
  else if (a === 'end') { set(KEY, 'done'); hideLay(); }
}

// 初めの「やりますか?」
function askView() {
  showLay(`<div class="tuAsk"><div class="gl" aria-hidden="true"></div><div class="hi">ようこそ!</div>
    <p>はじめての人むけに、遊び方をしょうかいします。</p><p class="q">チュートリアルをやりますか?</p>
    <div class="col"><button type="button" class="tuB go" data-a="askGo">やる<small>約1分</small></button><button type="button" class="tuB" data-a="askSkip">スキップする</button></div></div>`);
  lay.querySelector('.tuBox').classList.add('tuAsk');
}
// スキップした人への 1 行
function note() {
  showLay(`<div class="tuAsk"><p class="note">あとで設定からいつでも見られます</p><div class="col"><button type="button" class="tuB go" data-a="noteOk">OK</button></div></div>`);
  lay.querySelector('.tuBox').classList.add('tuAsk');
  clearTimeout(st.noteT); st.noteT = setTimeout(() => { if (lay && lay.querySelector('[data-a="noteOk"]')) hideLay(); }, 3200);
}

function stepsBar(s) { return `<div class="tuSteps">${STEPS.map((n, k) => `<i class="${k < s ? 'ok' : k === s ? 'on' : ''}">${n}</i>`).join('')}</div>`; }
function go(i) {
  const P = pages(); st.i = Math.max(0, Math.min(P.length - 1, i));
  const p = P[st.i], last = st.i === P.length - 1;
  if (p.kind === 'done') { doneView(p); return; }
  const nav = p.kind === 'try'
    ? `<div class="tuNav"><button type="button" class="tuB" data-a="back">戻る</button><button type="button" class="tuB go" data-a="try">やってみる<small>約30秒</small></button></div><button type="button" class="tuLink" data-a="tryLater">練習はとばす</button>`
    : `<div class="tuNav"><button type="button" class="tuB" data-a="back">戻る</button>${last ? '<button type="button" class="tuB go" data-a="end">はじめる!</button>' : '<button type="button" class="tuB go" data-a="next">次へ</button>'}</div>`;
  showLay(`<div class="tuTop">${stepsBar(p.s)}<button type="button" class="tuSkip" data-a="skip">スキップ</button></div>
    <div class="tuBody"><div class="tuL"><h2>${p.h}</h2>${p.pic()}</div><div class="tuR"><ul class="tuTxt">${p.t.map((x) => `<li>${x}</li>`).join('')}</ul>${nav}</div></div>`, !touch());
}
function doneView() {
  const r = st.prac || { ok: [false, false, false, false], skipped: true, none: true };
  const n = r.ok.filter(Boolean).length, all = n === 4;
  const h = r.none ? '練習はあとで' : all ? 'よくできました!' : 'おつかれさま!';
  const t = r.none ? ['練習は<b>ノック</b>でいつでもできます。', '試合で守るうちに、すぐじょうずになるよ。']
    : all ? ['これで守備のきほんはバッチリ!', 'もっと練習したい時は<b>ノック</b>へ。']
      : ['できなかった所も、遊ぶうちにじょうずになります。', '<b>ノック</b>でいつでも練習できます。'];
  const rows = PRACTICE.map((x, k) => `<div class="${r.ok[k] ? 'ok' : ''}"><b>${r.ok[k] ? '✓' : '−'}</b>${x}</div>`).join('');
  showLay(`<div class="tuTop">${stepsBar(2)}<button type="button" class="tuSkip" data-a="skip">スキップ</button></div>
    <div class="tuBody"><div class="tuL"><h2>${h}</h2><div class="tuPic art"><div class="tuDone">${all ? '<span class="star">ナイス!</span>' : ''}${rows}</div></div></div>
    <div class="tuR"><ul class="tuTxt">${t.map((x) => `<li>${x}</li>`).join('')}</ul><div class="tuNav"><button type="button" class="tuB" data-a="back">戻る</button><button type="button" class="tuB go" data-a="next">次へ</button></div></div></div>`, !touch());
  st.i = P_DONE;
}
// 外から開く(from: 'auto' 初めの案内から / 'settings' 一時停止から / 'title' タイトルの「あそびかた」から)
function open(i = 0, from = 'title') { st.from = from; st.prac = null; go(i); }

// ---------------------------------------------------------------- (3) やってみる: guide.js の守備の練習をノックで
function hookGuide(A) {
  const d = A.defense, g = d && d.guide; if (!g || g.__tuHooked) return g;
  g.__tuHooked = true;
  const oSteps = g.tutSteps.bind(g), oEnd = g.endTut.bind(g), oBall = g.tutBall.bind(g);
  g.tutSteps = () => (st.phase === 'practice' ? kidSteps() : oSteps());
  // 2 球とれなかったら、その段は「だいじょうぶ」で次へ(できなくても先へ進める)
  g.tutBall = () => {
    const tu = g.tut;
    if (st.phase !== 'practice' || !tu) return oBall();
    if (tu.okT == null && tu.i >= 1) {
      if (tu._ti !== tu.i) { tu._ti = tu.i; tu._n = 0; }
      if (tu._n >= 2) {
        tu.i++; tu._ti = tu.i; tu._n = 0; g._cardKey = null; cardNote('だいじょうぶ! 次へいこう');
        if (tu.i >= 4) { g.endTut(false); return true; }
        d.wait = 0.8; return true;
      }
    }
    const before = d.play, r = oBall();
    if (d.play && d.play !== before && tu.i >= 1) tu._n = (tu._n || 0) + 1;
    return r;
  };
  // 練習が終わったら(とばしても)、選んだ設定の守備を始めずに、チュートリアルの続きへ
  g.endTut = (skipped) => {
    if (st.phase !== 'practice') return oEnd(skipped);
    const tu = g.tut; if (!tu) return;
    const ok = tu.ok.slice();
    g.ctx.store('r4walk.defTut', true);
    g.tut = null; d.tut = null; g._cardKey = null;
    g.card.classList.remove('show', 'tuMine'); g.spot.visible = false; g.hide();
    g.lastTut = { skipped: !!skipped, ok };
    if (!skipped) { try { mkEv('def_tut'); } catch (e) { /* */ } }
    g.askPend = true;   // guide.js と同じ: 練習の後に 1 回だけ「ガイドはまだ必要ですか?」(次に守った時)
    st.phase = null; st.prac = { ok, skipped: !!skipped };
    backToTitle(A);
    setTimeout(() => go(P_DONE), 250);
  };
  // 練習の札に戻る・スキップを足す(guide.js の「とばす」はこの間だけ隠す)
  const px = document.createElement('div'); px.className = 'tuPx';
  px.innerHTML = '<button type="button" data-x="back">戻る</button><button type="button" data-x="skip">練習をスキップ</button>';
  const hit = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (st.phase !== 'practice') return;
    if (b.dataset.x === 'skip') g.endTut(true); else abortPractice(A, P_TRY);
  };
  px.addEventListener('click', hit); px.addEventListener('touchstart', hit, { passive: false });
  for (const ev of ['pointerdown', 'mousedown']) px.addEventListener(ev, (e) => e.stopPropagation());
  const nt = document.createElement('p'); nt.className = 'tuNote'; nt.style.display = 'none';
  g.card.appendChild(nt); g.card.appendChild(px); g.__tuNote = nt;
  return g;
}
function cardNote(t) {
  const A = window.__app, g = A && A.defense && A.defense.guide, nt = g && g.__tuNote; if (!nt) return;
  nt.textContent = t; nt.style.display = '';
  clearTimeout(st.cnT); st.cnT = setTimeout(() => { nt.style.display = 'none'; }, 2200);
}
function backToTitle(A) { try { A.toTitle(); A.ui.show('title', true); } catch (e) { console.warn('チュートリアル: タイトルへ', e); } }
function abortPractice(A, toPage) {
  const d = A.defense, g = d.guide;
  st.phase = null;
  g.tut = null; d.tut = null; g._cardKey = null; g.card.classList.remove('show', 'tuMine'); g.spot.visible = false; g.hide();
  backToTitle(A);
  setTimeout(() => go(toPage), 200);
}
function startPractice() {
  const A = window.__app;
  if (!A || !A.ready || !A.defense || !A.defense.guide || !A.startMode) { act('tryLater'); return; }
  const g = hookGuide(A), d = A.defense;
  hideLay();
  st.phase = 'practice'; st.prac = null; st.t0 = performance.now();
  g.forceTut = true;
  const sel = { ...((A.ui && A.ui.sel) || {}), mode: 'knock', pos: 'SS', count: 10, view: '1p' };   // 練習は遊撃(ゴロもフライも来る)。球場は今の球場のまま(読み直さない)
  try { A.startMode(sel); } catch (e) { console.warn('チュートリアルの練習', e); st.phase = null; backToTitle(A); go(P_DONE); return; }
  if (!g.tut) { st.phase = null; backToTitle(A); st.prac = { ok: [false, false, false, false], skipped: true, none: true }; go(P_DONE); return; }
  g.card.classList.add('tuMine');
}
// 練習の途中で一時停止から「タイトルへ」などで抜けた時: 練習の結果のページから続ける
setInterval(() => {
  if (st.phase !== 'practice') return;
  const A = window.__app, d = A && A.defense;
  if (performance.now() - st.t0 < 1500) return;
  if (d && d.active && d.guide && d.guide.tut) return;
  st.phase = null;
  try { d.guide.card.classList.remove('tuMine'); } catch (e) { /* */ }
  const ok = (d && d.guide && d.guide.lastTut && d.guide.lastTut.ok) || [false, false, false, false];
  st.prac = { ok, skipped: true };
  const t = $('title');
  if (t && !t.classList.contains('hide')) go(P_DONE);
}, 500);

// ---------------------------------------------------------------- 入口: 一時停止の「もう一度見る」・タイトルの「あそびかた」
function fromSettings() {
  const A = window.__app; if (!A || !A.ui) return;
  backToTitle(A);
  setTimeout(() => open(0, 'settings'), 120);
}
function addEntrances() {
  const cred = $('credBtn');
  if (cred && !$('pzTut')) {
    const b = document.createElement('button'); b.id = 'pzTut'; b.type = 'button'; b.className = 'btn'; b.textContent = 'チュートリアルをもう一度見る';
    b.addEventListener('click', (e) => { e.stopPropagation(); fromSettings(); });
    cred.before(b);
  }
  { const b = $('pzTut'); if (b) b.classList.toggle('hide', st.phase === 'practice'); }
  const dock = $('bpDock');
  if (dock && !dock.querySelector('[data-act="tut"]')) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.act = 'tut'; b.innerHTML = '<i aria-hidden="true">?</i>あそびかた';
    b.addEventListener('click', (e) => { e.stopPropagation(); open(0, 'title'); });
    dock.appendChild(b);
  }
}
setInterval(() => { try { addEntrances(); } catch (e) { /* 飾り */ } }, 1000);

// ---------------------------------------------------------------- 初めて開いた人に 1 回
function autoAsk() {
  if (get(KEY) != null && !Q.has('tutask')) return;
  if (VETERAN && !Q.has('tutask')) return;   // 今まで遊んでいる人には自動では出さない
  if (Q.has('shot') || Q.has('autostart') || Q.has('notut')) return;
  let calm = 0;
  const tick = () => {
    const A = window.__app, t = $('title'), ls = $('loadScreen');
    const ok = A && A.ready && t && !t.classList.contains('hide') && (!ls || ls.classList.contains('hide')) && document.visibilityState === 'visible' && !isOpen()
      && !document.querySelector('#carTut:not(.hide),#carHub:not(.hide)');
    calm = ok ? calm + 1 : 0;
    if (calm >= 3) { st.from = 'auto'; askView(); return; }   // タイトルが落ち着いてから(ボタンの出る演出の後)
    setTimeout(tick, 400);
  };
  setTimeout(tick, 600);
}
autoAsk();

window.__tut = { open, ask: askView, get state() { return { ...st, open: isOpen(), key: get(KEY), veteran: VETERAN }; }, go, act };
