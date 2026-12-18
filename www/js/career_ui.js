// 11/25 守備のキャリアの画面(キャリアの画面・試合の終わりの画面・試合の中の小さな札)。
// 見た目は ChatGPT の案(_chatgpt_career_1125/career_result_gpt_1125.png): 夜の球場と花火、紺と金の枠、緑のバー、赤い昇格の帯、緑の大きなボタン。
// 文字は全部 HTML(絵に焼かない)。飾りの花火だけ案の絵から切り出した(img/career_fw_l.webp・career_fw_r.webp)。
import { STADIUM_NAMES } from './stadiums.js';
import * as Gear from './gear.js?v=1130a';
import * as Points from './points.js?v=1130a';   // 11/30 夜 BP   // 11/28 夜 道具ガチャ(キャリアの画面の「道具」・結果の画面の 1 行・ランキングの行の道具)
import * as Ugc from './ugc_report.js?v=1201rp';   // 12/1 ほかの人の名前・自己紹介の「通報する」「この人を隠す」「隠した人を戻す」(Apple 1.2)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (id) => document.getElementById(id);
const ICON = {
  arm: '<svg viewBox="0 0 24 24"><path d="M5 19c1-5 3-8 6-9l1-4c.3-1.2 2-1.4 2.6-.3l.9 1.8c1.6.3 3 1.5 3.5 3.2.6 2.3-.6 4.6-2.8 5.6L11 19z" fill="currentColor"/></svg>',
  field: '<svg viewBox="0 0 24 24"><path d="M6 20c-2-2-2.5-6-1.5-9L6 6c.4-1.3 2.2-1.2 2.4.1L9 9l.7-5.2c.2-1.3 2-1.3 2.2 0l.4 4.7.9-4c.3-1.2 2-1.1 2.1.2l.2 4.6 1.4-2.6c.6-1.1 2.3-.6 2.1.7L18 14c-.6 3.6-3 6.4-6.5 6.8z" fill="currentColor"/></svg>',
};
const DIAMOND = '<svg class="cDia" viewBox="0 0 60 44"><path d="M30 41 4 17A36 36 0 0 1 56 17Z" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M30 38 18 26 30 14 42 26Z" fill="none" stroke="#fff" stroke-width="2"/><circle class="cDot" r="3.6" fill="#ffd23a"/></svg>';
const DOT = { '1B': [42, 26], '2B': [36, 15], SS: [24, 15], '3B': [18, 26], LF: [12, 9], CF: [30, 5], RF: [48, 9], P: [30, 26.5], C: [30, 38.5] };   // 11/26 投手・捕手の点も
// 11/26 持ち主「説明とかも入れてください 分からない人居ると思うので uzr の注釈として」: UZR の横の小さな「?」。押した時だけ短い注釈を出す
const Q = '<button type="button" class="cQ" data-act="uzrq" aria-label="UZR とは">?</button>';
// 11/28 持ち主「リアルの基準を徹底的に調べてそれに沿った採点に」: 本物の UZR(FanGraphs・Lichtman・DELTA)の基準と目安に合わせた
// 12/5 uzrreal1213 現実の UZR(FanGraphs・DELTA)の作りに合わせた説明。?olduzr4=1 の時も文は同じ
const UZR_HELP = ['同じ守備位置の「平均的な守備の選手」と比べて、何点ぶん失点を防いだかの数です(平均が0)。',
  '打球は、自分の守備位置から落ちる所までの距離と、使える時間(滞空時間・ゴロが来るまで)で分けます。走って届く余り・前/横/後ろ・ゴロは送球が間に合うか・ほかの野手も届くかで区域にします。',
  'その区域で平均的な選手がアウトにした割合と比べ、アウトにすると「1 − 割合」ぶんプラス、安打になるとその区域で自分が受け持つ割合ぶんマイナス。だれも届かない区域の安打は引きません。',
  'オンライン対戦は自分の位置へ向けた打球だけが来るので、その位置の平均的な選手が1人でその打球を捕る割合と比べます(捕ればプラス・捕れなければマイナス)。直接捕れたフライをわざと落として封殺した時は、安打と同じに数えます。',   // 12/18 uzr1218
  '内野はゴロ・ライナー・小フライ・ファウルフライ、外野はライナーとフライを数えます。本塁打とファウルのゴロは数えません。',
  '守備範囲・失策・併殺(内野)・肩(外野。捕手は盗塁)を足します。1つのアウトの重さは区域ごとの安打の値(単打0.45・二塁打0.78・三塁打1.14)+アウト0.26。',
  '本物の目安は UZR/150(1シーズン150試合ぶん): +15ゴールドグラブ級・+10上手い・+5平均より上・0平均・−10下手(FanGraphs)。'];
// 11/27 ランキングの点(早さ+守備)の「?」。式は ranking.js の rankPts
const PQ = '<button type="button" class="cQ" data-act="ptsq" aria-label="点の出し方">?</button>';
// 11/28 課金の誘い(持ち主「全部入れてください」・「くどくならないか」の歯止め)。数え方は docs/アプリ化の引き継ぎ.md の 11/28 の節
//   アプリ版: 結果の画面の案内(2 試合あける)・昇格に届かなかった時の「あと N 試合」(間をあけない)・キャリアを始めた時(その選手で 1 回)
//   ブラウザ版: アプリへの誘い(結果の画面とキャリアの画面。2 試合あける。値段なし。アプリ版には出さない)
//   歯止め: どの案内も合わせて 1 日 3 回まで / × を続けて 2 回で 5 試合あける(買う・案内を押すと戻る)/ ブラウザ版の誘いは × でその日おしまい
//   ?nudgecap=0 は歯止めを外す(回数を比べる試験だけ)
// 12/1 夜 持ち主「課金圧ですが良い感じになるようにしてください」: 同じ案内は 1 日 1 回まで(結果の画面の案内は種類ごと = ns.kd、ブラウザ版のアプリへの誘いは結果とキャリアの画面を合わせて = ns.webDay)。
//   1 日 3 回・× 2 回で 5 試合あける は今のまま。成長ブーストの案内が 2 試合ごとに 1 日 3 回出ることは無くなる
const NKEY = 'r4walk.nudge.v1', DAY_MAX = 3, GAP = 2, GAP_COOL = 5, WEB_GAP = 2;
const APPSTORE = 'https://apps.apple.com/jp/app/id6837152603';
const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const capsOn = () => { try { return new URLSearchParams(location.search).get('nudgecap') !== '0'; } catch (e) { return true; } };
function nst() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(NKEY) || '{}') || {}; } catch (e) { /* 新しく */ }
  s = { n: 0, xs: 0, cool: false, open: false, web: -99, webOff: false, ...s };
  if (s.day !== dayNow()) { s.day = dayNow(); s.n = 0; s.webOff = false; }
  return s;
}
const nsave = (s) => { try { localStorage.setItem(NKEY, JSON.stringify(s)); } catch (e) { /* 残せなくても遊べる */ } };
// 出した: 前に出した案内を × で閉じずに過ぎたなら、× の続きは切れる
const nShown = (s) => { if (s.open) s.xs = 0; s.open = true; s.n++; nsave(s); };
const nClosed = () => { const s = nst(); s.open = false; s.xs++; if (s.xs >= 2) s.cool = true; nsave(s); };
const nReset = () => { const s = nst(); s.xs = 0; s.cool = false; s.open = false; nsave(s); };
const isApp = () => { try { if (window.IPPOME_APP) return true; const C = window.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform()); } catch (e) { return false; } };
const devKind = () => { const u = navigator.userAgent || ''; if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'ios'; if (/Android/i.test(u)) return 'android'; return 'pc'; };
let hubSeen = false;   // この起動で キャリアの画面を開いたか(歯止めを外した時の「開いた最初」)
const noPrice = () => { try { return new URLSearchParams(location.search).has('noprice'); } catch (e) { return false; } };   // ストアの写真を撮る時は値段を出さない
// 能力の文字(S 90〜・A 80〜・B 70〜・C 60〜・D 50〜・E 40〜・F 20〜・G 1〜)。色は career.css の .cLetter.gS〜gG
export const GRADE = (v) => (v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : v >= 20 ? 'F' : 'G');
// 試合の中の小さな札を出すか(一時停止の「画面に出すもの」の「プレーの札」。初めは出さない。js/hudprefs.js と同じ r4walk.hud)
// 12/1 演出の統一: 昇格・キャリア完了の紙吹雪の色は ui_renew.css の --fx-conf を読む(無ければ前の色)
const CONF0 = ['#ffd23a', '#ff4b4b', '#39d353', '#4fb3ff', '#fff'];
let CONF_ = null;
const CONF = () => { if (CONF_) return CONF_; try { const v = getComputedStyle(document.documentElement).getPropertyValue('--fx-conf').split(',').map((x) => x.trim()).filter(Boolean); CONF_ = v.length >= 3 ? v : CONF0; } catch (e) { CONF_ = CONF0; } return CONF_; };
const popsOn = () => { try { const v = JSON.parse(localStorage.getItem('r4walk.hud') || '{}'); return !!(v && v.carPop); } catch (e) { return false; } };
const POS7 = ['P', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF'];   // 11/25 投手・捕手を足した(名前は前のまま)
const POS_SHORT = { '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '左', CF: '中', RF: '右', P: '投', C: '捕' };
// 11/26 キャリアの説明(チュートリアル)を見たか
const TUT_KEY = 'r4walk.carTut';
const tutSeen = () => { try { return !!localStorage.getItem(TUT_KEY); } catch (e) { return true; } };
const ADJ_NOTE = '位置の補正あり: 守る位置で打球の数や難しさがちがうので、どの位置でも同じ物差しになるよう均した値です';

// 11/26 着せ替え(js/cosmetics.js・js/locker.js): 選手カードの枠・ユニフォームの絵・称号。無い時(読み込み前)は今まで通り
const cosFr = (id) => { try { return window.__bpCos.frameClass(id); } catch (e) { return ''; } };
const cosTtl = () => { try { return window.__bpCos.titleText(); } catch (e) { return ''; } };
const cosCap = (n) => { try { return Math.max(window.__bpCos.hofCap(), n); } catch (e) { return 50; } };
const cosArt = () => { try { const u = window.__bpCos.eq().uni, m = window.__bpLocker && window.__bpLocker.artNow(u); return m ? ` style="background-image:url('${m}')"` : ''; } catch (e) { return ''; } };

export class CareerUI {
  constructor(C) { this.C = C; this.built = false; }
  get K() { return this.C.K; }
  build(ui) {
    this.built = true; this.appUI = ui;
    // タイトルのボタン(守備の試合のすぐ下)
    const modes = $('modes');
    if (modes && !modes.querySelector('[data-mode="career"]')) {
      const b = document.createElement('button');
      b.className = 'mode'; b.dataset.mode = 'career';
      b.innerHTML = '<span class="ic ic-career"></span><b>守備のキャリア</b>';
      const g = modes.querySelector('[data-mode="game"]');
      if (g) g.after(b); else modes.prepend(b);
      b.addEventListener('click', (e) => { e.stopPropagation(); this.openHub(); });
      const n = [...modes.querySelectorAll('.mode')].filter((x) => !x.classList.contains('hide')).length;
      modes.dataset.n = String(n);
    }
    // 画面
    const hub = document.createElement('section'); hub.id = 'carHub'; hub.className = 'carScreen hide';
    const res = document.createElement('section'); res.id = 'carRes'; res.className = 'carScreen hide';
    const pop = document.createElement('div'); pop.id = 'carPops';
    const intro = document.createElement('div'); intro.id = 'carIntro';
    document.body.append(hub, res, pop, intro);
    this.hub = hub; this.res = res; this.pops = pop; this.introEl = intro;
    hub.addEventListener('click', (e) => this.onHubClick(e));
    res.addEventListener('click', (e) => this.onResClick(e));
    for (const el of [hub, res]) { el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('mousedown', (e) => e.stopPropagation()); }
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.hub.classList.contains('hide')) { e.stopPropagation(); this.backToTitle(); } }, true);
    // 11/27 成長の品を買った・使った時(js/career.js の boostSave、アプリの shop.js)は、キャリアの画面を描き直す
    addEventListener('bp:boost', () => {
      // 11/28 買った(チケット・特訓が増えた・店を開いている間にブーストが有効になった)ら、案内の間を元に戻す
      try { const n = this.buySig(), o = this._buy || n, shop = document.querySelector('#bpShop:not(.hide)'); if (n.train > o.train || n.abup > o.abup || (shop && n.own > o.own)) nReset(); this._buy = n; } catch (e) { /* */ }
      if (this.hub && !this.hub.classList.contains('hide')) this.renderHub();
    });
    this._buy = this.buySig();
    const tick = () => { try { this.placePops(); } catch (e) { /* 飾り */ } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  isOpen() { return !!this.hub && (!this.hub.classList.contains('hide') || !this.res.classList.contains('hide') || [this.card, this.rankEl, this.tutEl, this.profEl].some((x) => x && !x.classList.contains('hide'))); }
  hide() { if (!this.hub) return; this._movePark = null; this.hub.classList.add('hide'); this.res.classList.add('hide'); for (const x of [this.card, this.rankEl, this.tutEl, this.profEl]) if (x) x.classList.add('hide'); }
  bg() {
    const st = this._movePark || (window.__app && window.__app.ui && window.__app.ui.app && window.__app.ui.app.stadium) || 'koshien';
    return `<div class="carBg" style="--st:url('img/stadium_thumbs/${esc(st)}.jpg')"><i class="fwL"></i><i class="fwR"></i></div>`;
  }
  ladder(cur, lit) {
    return `<div class="cLadder">${this.K.STAGES.map((s, i) => `<span class="cStep${i === cur ? ' on' : ''}${i < cur ? ' done' : ''}${i === lit ? ' lit' : ''}">${esc(s.name)}</span>${i < 2 ? '<i class="cArrow"></i>' : ''}`).join('')}</div>`;
  }
  posRow(pos) {
    const [x, y] = DOT[pos] || DOT.SS;
    return `<div class="cPosRow">${DIAMOND.replace('class="cDot"', `class="cDot" cx="${x}" cy="${y}"`)}<div class="cPosPill">守備位置: <b>${esc(this.K.POS_NAME[pos] || pos)}</b></div></div>`;
  }
  abRows(ab, ups, xp) {
    const K = this.K;
    return K.AB_KEYS.map((k) => {   // 11/27 肩・守備の 2 つ(エラー回避は外した)
      const v = ab[k], w = Math.round(100 * v / K.AB_MAX), up = ups && ups[k];
      const nx = xp ? (v >= K.AB_MAX ? '最高' : `次まで${Math.max(1, Math.ceil(K.xpNeed(v) - xp[k] - 1e-6))}`) : '';
      const g = GRADE(v);
      return `<div class="cAb${up ? ' upd' : ''}"><span class="cAbName">${ICON[k]}${esc(K.AB_NAME[k])}</span><span class="cBar"><i style="--w:${w}%"></i></span>`
        + `<span class="cAbG"><b class="cLetter g${g}">${g}</b><small class="cAbV">${v}</small></span>${up ? `<span class="cPlus">+${up}</span>` : '<span class="cPlus none"></span>'}${nx ? `<small class="cNext">${nx}</small>` : ''}</div>`;
    }).join('');
  }
  table(rows) { return `<table class="cTable">${rows.map(([k, v, cls]) => `<tr><th>${k === 'UZR' ? 'UZR' + Q : esc(k)}</th><td class="${cls || ''}">${v}</td></tr>`).join('')}</table>`; }

  // ------------------------------------------------ キャリアの画面
  openHub() {
    const ui = this.appUI; if (!ui) return;
    this._movePark = null;
    ui.hideAll(); ui.app.setOverlay(true);
    this.res.classList.add('hide');
    this.pickHubNudge(false);
    this.renderHub();
    this.hub.classList.remove('hide');
    this.hub.scrollTop = 0;
    if (!this.C.data.name) this.openCard(true);   // 初めは名前を決める
  }
  // 11/28 夜 キャリアの球場へ替えて読み直す間(読み直した後の読み込み・絵の準備の間も)は、読み込みの画面でなくキャリアの画面を出す(背景は次の球場)
  showHub(park) {
    const ui = this.appUI; if (!ui) return;
    try { ui.hideAll(); ui.app.setOverlay(true); } catch (e) { /* */ }
    this.res.classList.add('hide');
    this._movePark = park || null;
    this.renderHub();
    this.hub.classList.remove('hide');
    this.hub.scrollTop = 0;
  }
  renderHub() {
    const C = this.C, D = C.data, K = this.K, st = C.stage, T = D.tot;
    const need = st.need ? { ...st.need, uzr: K.needUzr(D.stage, D.pos) } : null;   // 12/5 夜 UZR の基準は今の守備位置ごと
    const nextName = need ? K.STAGES[D.stage + 1].name : '';
    const left = K.FINAL_GAMES - D.stageGames[2];
    const fe = K.finalEval(D);
    const abN = need && need.abAvg ? `(能力の平均${need.abAvg}以上なら${need.rankAb}以上。いま${K.abAvg(D.ab)})` : '';
    const tp = D.toPro || (D.stageGames[0] + D.stageGames[1]);
    const goal = need
      ? `<div class="cGoal"><b>${esc(nextName)}へ上がる条件</b><span>評価${need.rank}以上${abN}か UZR${Q} ${K.uzrText(need.uzr)}以上を、直近3試合のうち2試合(${esc(st.name)}で${st.min}試合以上)</span>${this.progress(K.promoInfo(D))}</div>`
      : D.done ? '' : `<div class="cGoal"><b>キャリア完了まで</b><span>プロであと${Math.max(0, left)}試合${left === 2 ? '(次は優勝のかかった試合)' : left === 1 ? '(次が最終戦)' : ''}</span><small class="cProg">プロまで${tp}試合。高校・社会人・プロそれぞれの UZR${Q}でランキングを競います</small></div>`;
    const fin = T.games ? `<div class="cPanel cLight cFinal${D.final ? ' fixed' : ''}"><div class="cRibbon">${D.final ? 'キャリアの最終評価' : 'いまの守備の評価(通算)'}</div>`
      + `<div class="cFinRow"><div class="cStamp sm r${fe.grade}"><span>${fe.grade}</span></div><div><div class="cFinTitle">${esc(fe.title)}</div><div class="cFinSub">${fe.score}/100・UZR/150 ${K.uzr150Text(K.uzr150All(D))}・守備率${K.fpctText(T.po, T.a, T.e)}</div></div></div></div>` : '';
    const ready = !!(window.__app && window.__app.ready);
    const done = D.done ? `<div class="cPanel cDark cDoneP"><div class="cDoneHead">キャリア完了</div>${this.miniCard(D.done)}
        <div class="cNote">この選手の記録は殿堂に残りました。新しい選手で、もう一度最高の守備職人を目指せます。</div>
        <button class="cGo" data-act="new">新しい選手で始める</button></div>` : '';
    const nH = C.hof().length;
    const menu = `<div class="cRow3"><button class="cBtn" data-act="rank">ランキング</button><button class="cBtn" data-act="tut">キャリアの説明</button><button class="cBtn" data-act="hof">殿堂${nH ? ` <small>${nH}</small>` : ''}</button></div>`;
    this.hub.innerHTML = this.bg() + `<div class="carSheet">
      <div class="cTop"><button class="cBack" data-act="back">戻る</button><h1 class="cLogo">守備のキャリア</h1></div>
      ${done}<div class="cPanel cDark">${this.ladder(D.stage)}${this.posRow(D.pos)}${goal}</div>
      ${this.hubNudgeHtml()}
      ${menu}
      <button class="cCardBtn" data-act="card"><span class="cCardNo">${esc(D.num)}</span><span class="cCardTx"><b>${esc(D.name || '名前を決める')}</b><small>自分の選手カード</small></span></button>
      ${this.bioHtml()}
      <div class="cPanel cLight"><div class="cRibbon">能力</div>${this.abRows(D.ab, null, D.xp)}
        <div class="cNote">肩: 送球の速さ・正確さ / 守備: 一歩目・走る速さ・グラブの届く幅・飛び込み。段が上がるほど動きが良くなります</div></div>
      ${this.growHtml()}
      ${this.gearHtml()}
      <div class="cPanel cLight"><div class="cRibbon">通算成績</div>${this.statSide(D, T)}${this.recent()}${T.games ? '<button class="cBtn cRecBtn" data-act="rec">守った記録</button>' : ''}</div>
      ${fin}
      ${D.done ? '' : `<div class="cPanel cDark cPick"><div class="cPickHead">守る所</div><div class="cPosBtns">${POS7.map((p) => `<button data-pos="${p}" class="${p === D.pos ? 'on' : ''}" aria-label="${esc(K.POS_NAME[p])}">${POS_SHORT[p]}</button>`).join('')}</div>
        <div class="cNote">どこを守っても、その位置の普通の野手と比べて UZR を出します。替えても能力・通算成績・段はそのまま(位置ごとの成績は選手カードに)。</div></div>
      ${this._movePark ? `<button class="cGo" disabled>${esc(STADIUM_NAMES[this._movePark] || '')}で試合を始めます</button>` : `<button class="cGo" data-act="go"${ready ? '' : ' disabled'}>${ready ? `${esc(st.name)}の試合へ` : '読み込み中…'}</button>`}`}
      <button class="cReset" data-act="reset">記録を消して最初から</button>
    </div>`;
    if (!ready && !this._movePark) { clearTimeout(this._rt); this._rt = setTimeout(() => { if (!this.hub.classList.contains('hide')) this.renderHub(); }, 800); }
  }
  // 昇格の進み具合(小さく): 直近 3 試合の ○× と、最短であと何試合
  progress(P) {
    if (!P) return '';
    const marks = [0, 1, 2].map((i) => { const v = P.last3[P.last3.length - 3 + i]; return v === undefined ? '<i class="pm">-</i>' : v ? '<i class="pm ok">○</i>' : '<i class="pm ng">×</i>'; }).join('');
    return `<small class="cProg">直近3試合${marks}・${P.played}/${P.min}試合・昇格まで最短あと${P.left}試合</small>`;
  }
  // 12/1 持ち主「成績ですけど UZR 横に見れるようにして」(守備のキャリア): 通算成績を横の表にし、段ごとの行で UZR を刺殺・補殺・失策の横に並べる
  statSide(D, T) {
    const K = this.K, ST = Array.isArray(D.stageTot) ? D.stageTot : [];
    const u = (v) => `<td class="${v >= 0 ? 'pos' : 'neg'}">${K.uzrText(v)}</td>`;
    const row = (nm, S, cls) => `<tr class="${cls || ''}"><th>${nm}</th><td>${S.games || 0}</td><td>${S.po || 0}</td><td>${S.a || 0}</td><td>${S.e || 0}</td><td>${K.fpctText(S.po || 0, S.a || 0, S.e || 0)}</td>${u(S.uzr || 0)}</tr>`;
    const names = ['高校', '社会人', 'プロ'];
    const rows = names.map((n, i) => (ST[i] && ST[i].games ? row(n, ST[i]) : '')).join('');
    const u150 = T.games ? K.uzr150All(D) : null;
    return `<div class="cStatSide"><table class="pcTable cStatT"><tr><th></th><th>試合</th><th>刺殺</th><th>補殺</th><th>失策</th><th>守備率</th><th>UZR</th></tr>${rows}${row('通算', T, 'cStatTot')}</table>`
      + (u150 != null ? `<div class="cStatU150">UZR/150 <b class="${u150 >= 0 ? 'pos' : 'neg'}">${K.uzr150Text(u150)}</b>・守備機会${T.po + T.a + T.e}</div>` : '') + '</div>';
  }
  recent() {
    const H = this.C.data.hist.slice(-5).reverse(); if (!H.length) return '';
    return `<div class="cRecent"><div class="cRecentHead">最近の試合</div>${H.map((h) => `<div class="cRc"><span class="cRcSt">${esc(this.K.STAGES[h.stage].name)}</span><span class="cRcPos">${POS_SHORT[h.pos] || ''}</span><span class="cRk r${h.rank}">${esc(h.rank)}</span><span class="cRcU ${h.uzr >= 0 ? 'pos' : 'neg'}">UZR ${this.K.uzrText(h.uzr)}</span><span class="cRcS">${h.po}刺${h.a}補${h.e}失</span></div>`).join('')}</div>`;
  }
  onHubClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.pos) { this.C.setPos(b.dataset.pos); this.renderHub(); return; }
    // 11/27 成長: 能力アップの特訓を使う・特訓チケットを使うか・ショップ
    if (b.dataset.abup) { const k = b.dataset.abup, n = this.C.useAbUp(k); this._abMsg = n ? `能力アップの特訓: ${this.K.AB_NAME[k]} +${n}` : ''; this.renderHub(); return; }
    const a = b.dataset.act;
    if (a === 'uzrq') { this.uzrHelp(); return; }
    if (a === 'ptsq') { this.ptsHelp(); return; }
    if (a === 'rec') { this.recHelp(); return; }
    if (a === 'bio') { this.editBio(); return; }
    if (a === 'usetrain') { this.C.setUseTrain(!this.K.boostState().useTrain); this.renderHub(); return; }
    if (a === 'growshop') { if (b.closest('.cNudge')) { nReset(); this._hubN = null; } this.openGrowShop(); return; }
    if (a === 'gacha') { this.openGacha(); return; }
    if (a === 'nudgex') { nClosed(); this._hubN = null; this.renderHub(); return; }
    if (a === 'webx') { const s = nst(); s.webOff = true; s.open = false; nsave(s); this._hubN = null; this.renderHub(); return; }
    if (a === 'back') this.backToTitle();
    else if (a === 'card') this.openCard();
    else if (a === 'rank') this.openRank();
    else if (a === 'hof') this.openRank('hof');
    else if (a === 'tut') this.openTut();
    else if (a === 'new') this.startNew();
    else if (a === 'go') { if (!this.C.start()) this.renderHub(); }
    else if (a === 'reset') {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'もう一度押すと消えます'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = '記録を消して最初から'; } }, 3000); return; }
      this.C.reset(); this.renderHub();
    }
  }
  backToTitle() {
    this.hide(); this.C.leave();
    const ui = this.appUI; if (ui) ui.show('title', true);
  }

  // ------------------------------------------------ 試合の終わりの画面
  result(r) {
    const K = this.K, C = this.C, D = C.data;
    this.lastRes = r;   // 11/27 X でシェアの絵と文
    const cur = r.stage, nextName = r.promoted ? K.STAGES[cur + 1].name : '';
    const vs = r.score2 ? `${r.won ? '勝ち' : r.score2.us === r.score2.them ? '引き分け' : '負け'} ${r.score2.us}-${r.score2.them}` : '';
    let band;
    if (r.promoted) band = `<div class="cBand promo"><i class="lw"></i><b>${esc(nextName)}へ昇格!</b><i class="lw r"></i></div>`;
    else if (r.need) {
      const abS = r.need.abAvg && r.abAvg < r.need.abAvg ? `(能力の平均${r.need.abAvg}で評価${r.need.rankAb}でも可。いま${r.abAvg})` : '';
      const why = !r.enough ? '守る機会が少なかった' : r.passed ? 'この試合は基準クリア' : `基準は評価${r.needRank || r.need.rank}以上か UZR ${K.uzrText(r.need.uzr)}以上${abS}`;
      band = `<div class="cBand stay"><b>${esc(K.STAGES[cur].name)}で続ける</b><small>${esc(why)}</small>${this.progress(r.prog)}</div>`;
    } else band = `<div class="cBand stay pro"><b>プロ${r.game}試合目</b><small>${r.final ? '' : r.proLeft === 2 ? '次は優勝のかかった試合' : r.proLeft === 1 ? '次が最終戦' : `キャリア完了まであと${Math.max(0, K.FINAL_GAMES - D.stageGames[2])}試合`}</small></div>`;
    if (r.done) { this.doneScreen(r); return; }
    const fin = r.final ? `<div class="cPanel cLight cFinal fixed"><div class="cRibbon">${r.finalFirst ? 'キャリアの最終評価' : '最終評価(更新)'}</div><div class="cFinRow"><div class="cStamp sm r${r.final.grade}"><span>${r.final.grade}</span></div><div><div class="cFinTitle">${esc(r.final.title)}</div><div class="cFinSub">${r.final.score}/100・通算${r.final.games}試合・UZR ${K.uzrText(r.final.uzr)}・守備率${K.fpctText(D.tot.po, D.tot.a, D.tot.e)}</div></div></div></div>` : '';
    const anyUp = Object.values(r.ups).some(Boolean);
    this.res.innerHTML = this.bg() + `<div class="carSheet res${r.promoted ? ' promoted' : ''}">
      <h1 class="cLogo">守備のキャリア</h1>
      <div class="cPanel cDark">${this.ladder(cur, r.promoted ? cur + 1 : -1)}${this.posRow(r.pos)}<div class="cGame">${esc(K.STAGES[cur].long)}第${r.game}戦・${esc(vs)}</div></div>
      <div class="cPanel cLight cMain">
        <div class="cRibbon green">守備評価</div>
        <div class="cRankBox"><div class="cShine"></div><div class="cStamp r${esc(r.rank)}"><span>${esc(r.rank)}</span></div>
          <div class="cScore">${r.score != null ? `<b data-to="${r.score}">0</b><small>/ 100</small>` : '<small>守る機会がありませんでした</small>'}</div></div>
        ${this.table([['刺殺', r.po], ['補殺', r.a], ['失策', r.e], ['守備率', K.fpctText(r.po, r.a, r.e)], ['UZR', K.uzrText(r.uzr), r.uzr >= 0 ? 'pos' : 'neg'], ...(r.parts && r.xo != null ? [['内訳', this.partsTxt(r.parts, r.pos)]] : []), ...(r.nr ? [['捕れない打球', `${r.nr}<small>(UZRに数えない)</small>`]] : []), ...(r.tp ? [['トリプルプレー', r.tp, 'pos']] : [])])}
      </div>
      <div class="cPanel cLight cAbP"><div class="cAbs">${this.abRows(r.ab, r.ups, null)}${anyUp ? '' : '<div class="cNote">能力は上がらなかった(経験は少しずつたまっています)</div>'}${this.xpBadge(r)}</div></div>
      ${this.nudge(r)}${this.gearLine(r)}${band}${fin}
      <button class="cGo" data-act="next">次の試合へ</button>
      <div class="cRow2"><button class="cBtn" data-act="hub">キャリアの画面へ</button><button class="cBtn" data-act="title">タイトルへ</button></div>
      ${window.__bpShareX ? '<button class="cBtn cShareBtn xShareBtn" data-act="xgame">X でシェア</button>' : ''}
      ${r.promoted ? '<div class="cConf">' + Array.from({ length: 36 }, (_, i) => `<i style="--x:${(i * 37) % 100};--d:${(i % 7) * 0.12}s;--c:${CONF()[i % CONF().length]};--r:${(i * 53) % 360}deg"></i>`).join('') + '</div>' : ''}
    </div>`;
    this.hub.classList.add('hide');
    const ui = this.appUI; if (ui) { ui.hideAll(); ui.app.setOverlay(true); }
    this.res.classList.remove('hide'); this.res.scrollTop = 0;
    // 点数を数え上げてから判子を押す
    const b = this.res.querySelector('.cScore b'), stamp = this.res.querySelector('.cMain .cStamp');
    const to = b ? +b.dataset.to : 0, t0 = performance.now();
    const step = (t) => { const u = Math.min(1, (t - t0) / 900); if (b) b.textContent = Math.round(to * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(step); else { stamp && stamp.classList.add('stamp'); this.res.querySelector('.carSheet').classList.add('shown'); } };
    requestAnimationFrame(step);
  }
  onResClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    const a = b.dataset.act, ui = this.appUI;
    if (a === 'uzrq') { this.uzrHelp(); return; }
    if (a === 'ptsq') { this.ptsHelp(); return; }
    if (a === 'nudgex') { const n = b.closest('.cNudge'); if (n) n.remove(); nClosed(); return; }
    if (a === 'webx') { const n = b.closest('.cNudge'); if (n) n.remove(); const s = nst(); s.webOff = true; s.open = false; nsave(s); return; }
    if (a === 'growshop') { if (b.closest('.cNudge')) nReset(); this.openGrowShop(); return; }
    if (a === 'gacha') { Gear.open({}); return; }
    if (a === 'share') { try { window.__bpLocker.share(this.C.data.done || this.C.data); } catch (er) { /* なし */ } return; }
    // 11/27 X でシェア(js/share_x.js): 試合の結果の絵・キャリア完了の絵(最終評価・称号・UZR・選手カード)
    if (a === 'xgame') { try { window.__bpShareX.careerGame(this.lastRes); } catch (er) { /* なし */ } return; }
    if (a === 'xdone') { try { window.__bpShareX.careerDone(this.C.data.done || (this.lastRes && this.lastRes.done)); } catch (er) { /* なし */ } return; }
    if (a === 'next') { this.res.classList.add('hide'); this.C.start(); }
    else if (a === 'rank') this.openRank();
    else if (a === 'new') { ui.app.toTitle(); this.openHub(); this.startNew(); }
    else if (a === 'hub') { ui.app.toTitle(); this.openHub(); }
    else if (a === 'title') { ui.app.toTitle(); this.hide(); ui.show('title', true); }
  }

  // ------------------------------------------------ 自分の選手カード(ChatGPT の案 _chatgpt_career_1125/player_card_gpt_1125.png。後ろ姿の絵は案から切り出し、背番号と文字は HTML)
  openCard(edit) {
    this._pick = this.C.data.pos;
    if (!this.card) {
      const el = document.createElement('section'); el.id = 'carCard'; el.className = 'carScreen hide';
      document.body.appendChild(el); this.card = el;
      el.addEventListener('click', (e) => this.onCardClick(e));
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('mousedown', (e) => e.stopPropagation());
      el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') this.saveName(); });
      addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.card && !this.card.classList.contains('hide')) { e.stopPropagation(); this.closeCard(); } }, true);
    }
    this.renderCard(!!edit);
    this.card.classList.remove('hide'); this.card.scrollTop = 0;
    if (edit) setTimeout(() => { const i = this.card.querySelector('#cNameIn'); if (i) i.focus(); }, 60);
  }
  closeCard() { if (this.card) this.card.classList.add('hide'); if (!this.hub.classList.contains('hide')) this.renderHub(); }
  renderCard(edit) {
    const C = this.C, D = C.data, K = this.K, T = D.tot;
    const ready = !!(window.__app && window.__app.ready);
    const [dx, dy] = DOT[D.pos] || DOT.SS;
    const pickPos = edit === 'pos' || (edit && !D.name);   // 11/26 初めてのカードと「守備位置を変える」で、図から守る所を選ぶ
    const picker = pickPos ? `<div class="cPanel cDark pcPick"><div class="cPickHead">守備位置を選ぶ</div>${this.posPicker(this._pick || D.pos)}
         <div class="cNote">${D.name ? '替えても能力・通算成績・段はそのまま。位置ごとの成績は分けて残ります' : 'あとからキャリアの画面かこのカードで替えられます'}</div>
         ${edit === 'pos' ? '<button class="cBtn pcSave" data-act="savepos">この位置にする</button>' : ''}</div>` : '';
    const nameBox = edit === 'pos' ? picker : edit
      ? `<div class="pcEdit"><label class="pcL1">名前<input id="cNameIn" maxlength="10" autocomplete="off" value="${esc(D.name)}" placeholder="10文字まで"></label>
         <label class="pcL2">背番号<input id="cNumIn" type="number" inputmode="numeric" min="0" max="99" value="${esc(D.num)}"></label>
         <button class="cBtn pcSave" data-act="save">決める</button></div>${picker}`
      : '';
    this.card.innerHTML = this.bg() + `<div class="carSheet pc">
      <div class="cTop"><button class="cBack" data-act="close">戻る</button><h1 class="cLogo">守備のキャリア</h1></div>
      <div class="pcHead">自分の選手カード</div>
      <div class="pcCard ${cosFr()}"><div class="pcTag">PLAYER CARD</div>
        <div class="pcArt"${cosArt()}><span class="pcNum">${esc(D.num)}</span></div>
        <div class="pcInfo">
          <div class="pcBox"><i>名前</i><b class="pcName">${esc(D.name || '(未設定)')}</b>${cosTtl() ? `<small class="pcTtl">${esc(cosTtl())}</small>` : ''}</div>
          <div class="pcBox dark"><i>守備位置</i><b class="pcPos">${esc(K.POS_NAME[D.pos] || D.pos)}</b>${DIAMOND.replace('class="cDot"', `class="cDot" cx="${dx}" cy="${dy}"`)}</div>
          <div class="pcBox"><i>今の段</i><b>${esc(C.stage.name)}</b></div>
        </div>
      </div>
      ${nameBox}
      <div class="cPanel cLight pcAbs">${this.abRows(D.ab, null, null)}</div>
      <div class="cPanel cDark pcStats"><div class="pcStatHead">成績</div>
        <table class="pcTable"><tr><th></th><th>試合</th><th>刺殺</th><th>補殺</th><th>失策</th><th>守備率</th><th>UZR${Q}</th></tr>
        ${[[`${POS_SHORT[D.pos] || ''}`, C.posStats(D.pos), 'pcRowPos'], ['通算', T, '']].map(([nm, S, cls]) => `<tr class="${cls}"><th>${esc(nm)}</th><td>${S.games}</td><td>${S.po}</td><td>${S.a}</td><td>${S.e}</td><td>${K.fpctText(S.po, S.a, S.e)}</td><td class="${S.uzr >= 0 ? 'pos' : 'neg'}">${K.uzrText(S.uzr)}</td></tr>`).join('')}</table>
        <div class="pcBestRow">最高評価${D.best ? `<b class="pcBest r${esc(D.best)}">${esc(D.best)}</b>` : '-'}・上の行は今の位置(${esc(K.POS_NAME[D.pos] || D.pos)})の分</div></div>
      ${D.done ? '<button class="cGo blue" data-act="close">キャリアの画面へ</button>' : `<button class="cGo" data-act="go"${ready && D.name ? '' : ' disabled'}>${D.name ? (ready ? '次の試合へ' : '読み込み中…') : '名前を決めてください'}</button>`}
      ${edit || D.done ? '' : '<div class="cRow2"><button class="cBtn" data-act="edit">名前を変える</button><button class="cBtn" data-act="pos">守備位置を変える</button></div>'}
      ${edit ? '' : '<div class="cRow2"><button class="cBtn" data-act="locker">着せ替え(ロッカー)</button><button class="cBtn" data-act="share">カードの絵を X に出す</button></div>'}
    </div>`;
  }
  saveName() {
    const i = this.card.querySelector('#cNameIn'), n = this.card.querySelector('#cNumIn');
    const v = i ? i.value : '';
    if (!String(v).trim()) { if (i) { i.classList.add('bad'); i.focus(); } return; }
    const first = !this.C.data.name;
    this.C.setName(v); if (n) this.C.setNum(n.value);
    if (this._pick) this.C.setPos(this._pick);
    this.renderCard(false);
    // 11/26 初めて選手カードを作った時は、キャリアの説明を出す(飛ばせる。キャリアの画面の「キャリアの説明」から見返せる)
    if (first && !tutSeen()) this.openTut(true);
  }
  onCardClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    const a = b.dataset.act;
    if (b.dataset.pick) { this._pick = b.dataset.pick; for (const x of this.card.querySelectorAll('[data-pick]')) x.classList.toggle('on', x === b); const t = this.card.querySelector('.pcPickName'); if (t) t.textContent = this.K.POS_NAME[this._pick]; return; }
    if (a === 'uzrq') { this.uzrHelp(); return; }
    if (a === 'pos') { this._pick = this.C.data.pos; this.renderCard('pos'); return; }
    if (a === 'savepos') { this.C.setPos(this._pick); this.renderCard(false); return; }
    if (a === 'locker') { try { window.__bpLocker.open('frame', () => this.renderCard(false)); } catch (er) { /* なし */ } return; }
    if (a === 'share') { try { window.__bpLocker.share(this.C.data.done || this.C.data); } catch (er) { /* なし */ } return; }
    if (a === 'close') this.closeCard();
    else if (a === 'edit') this.renderCard(true);
    else if (a === 'save') this.saveName();
    else if (a === 'go') { if (!this.C.data.name) return; this.card.classList.add('hide'); if (!this.C.start()) this.openCard(); }
  }

  // 11/26 守る所を図で選ぶ(9 つ)。点の位置は DIAMOND と同じ座標(60x44)を広げた物
  posPicker(cur) {
    const K = this.K;
    return `<div class="pcField"><svg viewBox="0 0 60 44" aria-hidden="true"><path d="M30 41 4 17A36 36 0 0 1 56 17Z" fill="rgba(40,140,60,.55)" stroke="#fff" stroke-width=".8"/><path d="M30 38 18 26 30 14 42 26Z" fill="rgba(190,130,70,.55)" stroke="#fff" stroke-width=".6"/></svg>`
      + POS7.map((p) => { const [x, y] = DOT[p]; return `<button type="button" class="pcPosBtn${p === cur ? ' on' : ''}" data-pick="${p}" style="left:${(x / 60 * 100).toFixed(1)}%;top:${(y / 44 * 100).toFixed(1)}%" aria-label="${esc(K.POS_NAME[p])}">${POS_SHORT[p]}</button>`; }).join('')
      + `</div><div class="pcPickNow">選んだ位置: <b class="pcPickName">${esc(K.POS_NAME[cur] || cur)}</b></div>`;
  }
  uzrHelp() { this.help('UZR とは', UZR_HELP); }
  // 11/27 ランキングの点の出し方(式は ranking.js の rankPts)
  ptsHelp() {
    const R = this.K.Rank, co = this.K.STAGES[1].need, ex = R.rankPts(R.TO_PRO_MIN + 2, 1.5);
    this.help('ランキングの点', ['点 = 早さ+ 守備の合計です。',
      `早さ: プロに上がるまでの試合(高校と社会人)が少ないほど高い点。最短の${R.TO_PRO_MIN}試合で100点、1試合多いごとに−5点(${R.TO_PRO_MIN + 20}試合以上で0点)。`,
      '守備: 50 + プロ5試合の UZR(位置の補正あり)×20。UZR +1.0で70点、−1.0で30点。位置の補正は守る位置の違いと、11/28に UZR を少し甘くした分(1機会約0.02)を引いて、前の記録と同じ物差しにしています。',
      `能力が高いほど守れる範囲が広がり、評価と UZR が上がりやすくなります。社会人は能力の平均${co.abAvg}以上で評価${co.rankAb}でも基準を超えます。`,
      `れい: プロまで${R.TO_PRO_MIN + 2}試合・UZR +1.5→早さ${ex.speed} + 守備${ex.def} = ${ex.total}点`]);
  }
  // 12/5 uzrreal1213 UZR の内訳(範囲・失策・内野は併殺/外野と捕手は肩)。結果の画面と守った記録に小さく出す
  partsTxt(P, pos) {
    const K = this.K, s = (v) => `<span class="${v >= 0 ? 'pos' : 'neg'}">${K.uzrText(v || 0)}</span>`, of = ['LF', 'CF', 'RF', 'C'].includes(pos);
    return `<small class="cUzP">範囲 ${s(P.rng)}・失策 ${s(P.err)}・${of ? '肩' : '併殺'} ${s(of ? P.arm : P.dpr)}</small>`;
  }
  // 11/28 持ち主「何試合どこどこで守ったみたいなの キャリアモード残して」: この選手の 守備位置ごと(試合・刺殺・補殺・失策・UZR)と 球場ごとの試合数。押した時だけ開く
  recHelp() {
    const D = this.C.data, K = this.K;
    const pos = Object.entries(D.byPos || {}).filter(([, s]) => s && s.games > 0).sort((x, y) => y[1].games - x[1].games);
    const park = Object.entries(D.byPark || {}).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
    const t1 = pos.length ? `<table class="cRecT"><tr><th>位置</th><th>試合</th><th>刺殺</th><th>補殺</th><th>失策</th><th>UZR</th></tr>${pos.map(([p, s]) => `<tr><th>${esc(K.POS_NAME[p] || p)}</th><td>${s.games}</td><td>${s.po}</td><td>${s.a}</td><td>${s.e}</td><td class="${s.uzr >= 0 ? 'pos' : 'neg'}">${K.uzrText(s.uzr)}</td></tr>`).join('')}</table>` : '<p>まだ試合がありません</p>';
    // 12/5 uzrreal1213 現実の数え方の試合だけの内訳と UZR/150(守備試合数 = 期待アウト ÷ この位置の 1 試合の期待アウト)
    const p4 = pos.filter(([, s]) => s.u4 && s.u4.g > 0);
    const t4 = p4.length && K.UR ? `<table class="cRecT"><tr><th>位置</th><th>試合</th><th>範囲</th><th>失策</th><th>併殺</th><th>肩</th><th>UZR/150</th></tr>${p4.map(([p, s]) => { const Q = s.u4, c = (v) => `<td class="${v >= 0 ? 'pos' : 'neg'}">${K.uzrText(v)}</td>`, u = K.UR.uzr150(p, Q.uzr, Q.xo); return `<tr><th>${esc(K.POS_NAME[p] || p)}</th><td>${Q.g}</td>${c(Q.rng)}${c(Q.err)}${c(Q.dpr)}${c(Q.arm)}<td class="${u >= 0 ? 'pos' : 'neg'}">${Q.xo > 0.5 ? K.uzr150Text(u) : '-'}</td></tr>`; }).join('')}</table>` : '';
    const t2 = park.length ? `<table class="cRecT park">${park.map(([id, n]) => `<tr><th>${esc(STADIUM_NAMES[id] || id)}</th><td>${n}試合</td></tr>`).join('')}</table>` : '';
    const note = D.parkFrom > 0 ? `<p class="cRecNote">球場はこの版から数えています(前の${D.parkFrom}試合は球場の記録がありません)</p>` : '';
    this.help('守った記録', [], `<div class="cRecSub">守備位置</div>${t1}${t4 ? `<div class="cRecSub">UZRの内訳(12月の数え方から)</div>${t4}` : ''}${park.length || note ? `<div class="cRecSub">球場</div>${t2}${note}` : ''}`);
  }
  help(title, lines, html) {
    let el = $('carHelp');
    if (!el) {
      el = document.createElement('div'); el.id = 'carHelp'; el.className = 'hide';
      el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === el || e.target.closest('[data-x]')) el.classList.add('hide'); });
      for (const t of ['touchstart', 'mousedown', 'keydown']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
      document.body.appendChild(el);
    }
    el.innerHTML = `<div class="chBox" role="dialog" aria-label="${esc(title)}"><b>${esc(title)}</b>${lines.map((t) => `<p>${esc(t)}</p>`).join('')}${html || ''}<button type="button" class="cBtn" data-x="1">閉じる</button></div>`;
    el.classList.remove('hide');
  }

  // ------------------------------------------------ 11/27 成長(アプリの課金: 成長ブースト・特訓チケット・能力アップの特訓)
  // 11/28 夜 道具(付けている 4 つ・無料の券・ガチャへ)
  gearHtml() {
    const S = Gear.load(), B = Gear.bonus(S);
    return `<div class="cPanel cDark cGear"><div class="cGrowHead">道具</div>
      <div class="cGearRow">${Gear.SLOT_KEYS.map((k) => { const id = S.eq[k], o = id && S.own[id]; return `<div class="cGearS">${id ? Gear.iconHtml(id, o.lv) : '<i class="gcIc empty"><i class="gcArt"></i></i>'}<small>${esc(Gear.SLOTS[k].name)}</small><small class="v">${B[Gear.SLOTS[k].eff] ? '+' + B[Gear.SLOTS[k].eff] : '-'}</small></div>`; }).join('')}</div>
      <button class="cBtn cGearGo" data-act="gacha">ガチャ・イベント・付け替え <small>${Points.balance().toLocaleString()} BP${S.free > 0 ? `・券${S.free}枚` : ''}${S.ten > 0 ? `・10回の券${S.ten}` : ''}</small></button></div>`;
  }
  openGacha() { Gear.open({ onClose: () => { if (this.hub && !this.hub.classList.contains('hide')) this.renderHub(); } }); }
  // 結果の画面の 1 行(無料の券をもらった時と、アプリで 4 試合に 1 回だけ。押し付けない)
  gearLine(r) {
    // 11/30 夜 BP(試合ごと)・課題・イベントのメダル
    let bpL = '';
    if (r.bp && r.bp.bp > 0) {
      const mis = (r.bp.mis || []).map((m) => `課題「${esc(m.name)}」${m.tix ? `券+${m.tix}` : '+' + m.bp}`).join('・');   // 12/1 毎週の課題は券
      const med = (r.medals || []).map((m) => `${esc(m.name)} +${m.n}`).join('・');
      bpL = `<div class="cGearLine bp"><span><b>+${r.bp.bp} BP</b>${r.bp.mul > 1 ? ` <small>(イベント×${r.bp.mul})</small>` : ''}${r.bp.soft ? ' <small>(今日20試合を超えた分は半分)</small>' : ''}${mis ? `<br><small>${mis}</small>` : ''}${med ? `<br><small>${med}</small>` : ''}</span><button class="cGearLk" data-act="gacha">ガチャ ›</button></div>`;
    }
    return bpL + this.gearLine0(r);
  }
  gearLine0(r) {
    const S = Gear.load(), st = !!(window.__bpStore && window.__bpStore.gacha);
    if (r.gearFree > 0) return `<div class="cGearLine"><span>ガチャの券+${r.gearFree}枚</span><button class="cGearLk" data-act="gacha">引く ›</button></div>`;
    if (r.bp || (!st && !S.free)) return '';
    if (((this.C.data.tot && this.C.data.tot.games) || 0) % 4 !== 0) return '';
    const tag = Gear.parseTag(Gear.bestTag(S));
    return `<div class="cGearLine sub"><span>${tag ? `道具${esc(tag.item.rar)} ${esc(tag.item.name)} Lv${tag.lv}` : '守備の道具で動きを少し良くできます'}</span><button class="cGearLk" data-act="gacha">道具ガチャ ›</button></div>`;
  }
  openGrowShop() { try { window.__bpStore.openShop('grow'); } catch (e) { /* ブラウザ版には売り場が無い */ } }
  // キャリアの画面の「成長」の枠(アプリ版か、持っている品がある時だけ)
  growHtml() {
    const K = this.K, D = this.C.data, bs = K.boostState(), store = K.storeOn();
    if (!store && !bs.train && !bs.abup) return '';
    const own = K.boostOwned();
    // 11/29 はじめてパックの成長ブースト(日数つき)の時は「ずっと」と書かない
    let tU = 0; try { tU = (window.__bpStore && window.__bpStore.boostUntil && window.__bpStore.boostUntil()) || 0; } catch (e) { tU = 0; }
    const tLeft = tU ? Math.max(1, Math.ceil((tU - Date.now()) / 3600000)) : 0;
    const ownTxt = tU ? `経験値×1.5(あと${tLeft >= 48 ? `${Math.floor(tLeft / 24)}日` : `${tLeft}時間`})` : '経験値ずっと×1.5';
    const abBtns = bs.abup > 0 && !D.done ? `<div class="cAbUp">${K.AB_KEYS.map((k) => { const v = D.ab[k], full = v >= K.AB_MAX; return `<button class="cBtn" data-abup="${k}"${full ? ' disabled' : ''}>${esc(K.AB_NAME[k])} ${full ? '最高' : '+' + Math.min(K.AB_MAX - v, K.BOOST.abUp(v))}</button>`; }).join('')}</div>` : '';
    const msg = this._abMsg; this._abMsg = '';
    return `<div class="cPanel cDark cGrow"><div class="cGrowHead">成長</div>
      <div class="cGrowRow"><b>成長ブースト</b><span>${own ? ownTxt : 'キャリアの経験値がずっと×1.5'}</span>${own ? '<em class="cOn">有効</em>' : ''}</div>
      <div class="cGrowRow"><b>特訓チケット${bs.train}枚</b><span>1枚で次の1試合の経験値×2${own ? '(ブーストと重ねて×3)' : ''}</span>${bs.train > 0 && !D.done ? `<button class="cTog${bs.useTrain ? ' on' : ''}" data-act="usetrain">${bs.useTrain ? '次の試合で使う' : '使わない'}</button>` : ''}</div>
      <div class="cGrowRow"><b>能力アップの特訓${bs.abup}回</b><span>選んだ能力がすぐ+3(70から+2)</span></div>${abBtns}
      ${msg ? `<div class="cGrowMsg">${esc(msg)}</div>` : ''}${store ? '<button class="cBtn cGrowShop" data-act="growshop">成長の品を見る</button>' : ''}</div>`;
  }
  // 結果の画面: この試合の経験値の倍率
  xpBadge(r) {
    const B = r.boost; if (!B || B.mult <= 1) return '';
    return `<div class="cXpMul">経験値×${B.mult}<small>${[B.owned ? '成長ブースト' : '', B.train ? '特訓チケット' : ''].filter(Boolean).join('・')}</small></div>`;
  }
  buySig() { const bs = this.K.boostState(); return { own: this.K.boostOwned() ? 1 : 0, train: +bs.train || 0, abup: +bs.abup || 0 }; }
  priceOf(pid) { try { return noPrice() ? '' : (window.__bpStore.price && window.__bpStore.price(pid)) || ''; } catch (e) { return ''; } }
  nudgeBox(what, line, why, pid, cls) {
    const price = this.priceOf(pid);
    return `<div class="cNudge${cls ? ' ' + cls : ''}" role="note" data-nudge="${esc(cls || 'res')}"><button type="button" class="cNudgeX" data-act="nudgex" aria-label="閉じる">×</button><b class="cNudgeH">${esc(what)}</b><p>${line}</p>${why ? `<small>${esc(why)}</small>` : ''}<button type="button" class="cBtn cNudgeGo" data-act="growshop">ショップで見る${price ? ` <i>${esc(price)}</i>` : ''}</button></div>`;
  }
  // 11/29 昇格の手前の 1 行の計算: この試合に特訓チケット(経験値 ×2)を使っていたら昇格していたか。
  //   社会人(能力の平均 abAvg で評価の基準が rankAb に下がる段)だけ。チケットを使った試合・もう基準を超えた試合・守る機会が少ない試合は出さない。
  //   伸びは career.js の boostRes(ifTrain = 試合の始めの能力と経験値に、この試合の経験値の ×2 を足した伸び)。昇格は career.js の onResult と同じ決まり(段の最低の試合数・直近 3 試合で 2 つ)
  ticketMiss(r) {
    const K = this.K, B = r.boost, need = r.need, D = this.C.data;
    if (!B || B.train || !B.ifTrain || !need || !need.abAvg || r.promoted || r.passed || !r.enough) return null;
    if (!(r.abAvg < need.abAvg)) return null;
    const RL = ['S', 'A', 'B', 'C', 'D'], ri = RL.indexOf(r.rank);
    if (ri < 0 || ri > RL.indexOf(need.rankAb)) return null;   // 下がった基準(評価 B)にも届かない評価なら、チケットでも届かない
    const alt = {}, abAlt = {};
    for (const k of K.AB_KEYS) { alt[k] = B.ifTrain[k] || 0; abAlt[k] = Math.min(K.AB_MAX, (r.ab[k] - (r.ups[k] || 0)) + alt[k]); }
    const avg = K.abAvg(abAlt);
    if (avg < need.abAvg) return null;
    const st = K.STAGES[r.stage], P = ((D.pass || [])[r.stage] || []).slice();
    if (!P.length) return null;
    P[P.length - 1] = true;
    if (!((D.stageGames[r.stage] || 0) >= st.min && P.slice(-3).filter(Boolean).length >= 2)) return null;
    return { alt, avg };
  }
  // 11/29 伸び悩みの 1 行: 失策した・UZR がマイナスの試合の後(1 日 1 回)。上げるのは守備(99 なら肩)
  abupMiss(r, ns) {
    const K = this.K, S = window.__bpStore;
    if (!(r.e > 0 || r.uzr < 0) || ns.abDay === dayNow()) return null;
    if (!S || !(S.price && S.price('bp_abup_1'))) return null;
    const ab = r.ab || this.C.data.ab, k = ab.field < K.AB_MAX ? 'field' : ab.arm < K.AB_MAX ? 'arm' : null;
    if (!k) return null;
    return { k, v: ab[k], add: Math.min(K.AB_MAX - ab[k], K.BOOST.abUp(ab[k])) };
  }
  // 11/28 ブラウザ版: アプリへの誘いを今出せるか(出せるなら数える)。結果の画面は 2 試合目から
  webOK(where) {
    if (isApp() || this.C.data.done) return false;
    const caps = capsOn(), s = nst(), g = this.C.data.tot.games;
    if (where === 'res' && g < 2) return false;
    if (caps && (s.n >= DAY_MAX || s.webOff)) return false;
    if (g - (s.web ?? -99) < WEB_GAP) return false;
    if (caps && s.webDay === dayNow()) return false;   // 12/1 夜 同じ誘いは 1 日 1 回
    s.web = g; s.webDay = dayNow(); nShown(s); return true;
  }
  // ブラウザ版の誘い(値段は出さない。ブラウザ版では買えない)。iPhone は App Store、Android は「近日公開」だけ、PC は App Store と「iPhone で」
  webHtml(where) {
    const d = devKind();
    const foot = d === 'android' ? '<small class="cNudgeSoon">Android 版は近日公開です</small>'
      : `<a class="cBtn cNudgeGo" data-act="webgo" href="${APPSTORE}" target="_blank" rel="noopener">${d === 'pc' ? 'App Store で見る(iPhone)' : 'App Store で見る'}</a>`;
    const body = d === 'pc' ? 'iPhone のアプリ版は成長ブーストでキャリアの経験値がずっと×1.5。能力が早く伸びて早くプロへ上がれます'
      : 'アプリ版は成長ブーストでキャリアの経験値がずっと×1.5。能力が早く伸びて早くプロへ上がれます';
    return `<div class="cNudge web ${where}" role="note" data-nudge="web"><button type="button" class="cNudgeX" data-act="webx" aria-label="閉じる">×</button><b class="cNudgeH">アプリなら早く上がれる</b><p class="sm">${esc(body)}</p>${foot}</div>`;
  }
  // 11/28 案 1: キャリアを始めた時の案内(アプリ版・ブーストを持っていない人・その選手で 1 回)。ブラウザ版は誘い(2 試合あける)
  pickHubNudge(fresh) {
    if (fresh && this._hubN) { if (this._hubN === 'start') { this.C.data.startNudge = true; this.C.save(); } return; }   // 開いてすぐ新しい選手にした時、同じ案内を 2 回数えない
    this._hubN = null;
    const D = this.C.data, K = this.K, S = window.__bpStore;
    if (D.done) return;
    if (S && S.grow) {
      const first = !hubSeen; hubSeen = true;
      if (K.boostOwned()) return;
      const caps = capsOn(), s = nst();
      const want = caps ? !D.startNudge && s.n < DAY_MAX : (fresh || first);
      if (!want) return;
      D.startNudge = true; this.C.save(); nShown(s); this._hubN = 'start';
    } else if (this.webOK('hub')) this._hubN = 'web';
  }
  hubNudgeHtml() {
    if (this._hubN === 'web') return this.webHtml('hub');
    if (this._hubN !== 'start') return '';
    const co = this.K.STAGES[1].need;
    return this.nudgeBox('成長ブースト', 'キャリアの経験値がずっと <b>×1.5</b>。能力が早く伸びるほど評価と UZR が上がりやすく、早くプロへ上がれます',
      `社会人は能力の平均${co.abAvg}以上なら評価${co.rankAb}でも基準クリア`, 'bp_boost_xp', 'hub');
  }
  // 結果の画面の案内。アプリ版: ふつうは 2 試合あけて、伸び悩み・昇格が近い・ブーストで +2 以上多い時。昇格に届かなかった時は「あと N 試合」を間をあけずに
  //   (同じ試合で 2 回は出さない。1 日 3 回・× 2 回で 5 試合あける の歯止めは守る)。ブラウザ版はアプリへの誘い
  nudge(r) {
    const K = this.K, S = window.__bpStore, B = r.boost;
    if (!B || r.final || r.done) return '';
    if (!S || !S.grow) return this.webOK('res') ? this.webHtml('res') : '';
    const caps = capsOn(), ns = nst(), bs = K.boostState(), g = this.C.data.tot.games;
    if (caps && ns.n >= DAY_MAX) return '';
    const since = g - (bs.nudge ?? -99);
    if (caps && ns.cool && since < GAP_COOL) return '';
    const kd = ns.kd && ns.kd.day === dayNow() ? ns.kd : (ns.kd = { day: dayNow() });   // 12/1 夜 今日出した案内の種類
    const once = (k) => !caps || !kd[k];
    const shown = (html, k) => { if (k) kd[k] = 1; bs.nudge = g; K.boostSave(bs); nShown(ns); return html; };
    // 11/29 課金圧の見直し(docs/課金圧_1129.md の 2・3)
    // 昇格の手前: 社会人で、この試合に特訓チケットを使っていれば 能力の平均が基準に届き、この試合で昇格していた時だけ(本当の計算。試合の始めの能力と経験値から)
    const tk = this.ticketMiss(r);
    if (tk && once('tk')) {
      const left = r.prog && r.prog.left ? `昇格まであと${r.prog.left}試合。` : '';
      const ups = K.AB_KEYS.map((k) => `${esc(K.AB_NAME[k])} +${r.ups[k]}→<b>+${tk.alt[k]}</b>`).join('・');
      return shown(this.nudgeBox('特訓チケット', `${left}特訓チケットならこの試合で <b>${esc(K.STAGES[r.stage + 1].name)}へ</b>届いていました(${ups})`,
        `能力の平均${r.abAvg}→${tk.avg}(${r.need.abAvg}以上で評価${r.need.rankAb}でも基準クリア。この試合の評価${r.rank})`, 'bp_train_1', 'tk'), 'tk');
    }
    // 伸び悩み: 失策した・UZR がマイナスの試合の後に「能力アップの特訓」(1 日 1 回)
    const ab = this.abupMiss(r, ns);
    if (ab) {
      ns.abDay = dayNow();
      return shown(this.nudgeBox('能力アップの特訓', `${esc(K.AB_NAME[ab.k])} <b>+${ab.add}</b> すぐ上がります(${esc(K.AB_NAME[ab.k])} ${ab.v}→${ab.v + ab.add})`,
        `${r.e > 0 ? `この試合は失策${r.e}` : `この試合の UZR ${K.uzrText(r.uzr)}`}。${ab.k === 'field' ? '守備が上がると届く幅と一歩目が良くなります' : '肩が上がると送球が速く・それにくくなります'}`, 'bp_abup_1', 'ab'));
    }
    // 案 2: 昇格に届かなかった試合の後(career.js の promoSim。今のままより早く上がれる時だけ)
    const sim = r.sim;
    if (sim && r.need && !r.promoted && (sim.what === 'boost' ? !B.owned : B.owned) && once('sim_' + sim.what)) {
      const now = sim.now == null ? 'いまのままだとこの守りでは届きません' : `いまのままだとあと${sim.now}試合`;
      const nx = esc(K.STAGES[r.stage + 1].name);
      if (sim.what === 'boost') return shown(this.nudgeBox('成長ブースト', `成長ブーストならあと <b>${sim.alt}試合</b>で${nx}へ昇格`, `この試合と同じ守りを続けた時の数(${now})`, 'bp_boost_xp', 'sim'), 'sim_boost');
      return shown(this.nudgeBox('特訓チケット', `特訓チケットを毎試合使えばあと <b>${sim.alt}試合</b>で${nx}へ昇格`, `この試合と同じ守りを続けた時の数(${now})`, 'bp_train_5', 'sim'), 'sim_train');
    }
    if (g < 2 || since < GAP) return '';
    const sum = (o) => (o ? o.arm + o.field : 0), got = sum(r.ups);
    let what = '', alt = null, pid = '';
    if (!B.owned) { what = '成長ブースト'; alt = B.ifBoost; pid = 'bp_boost_xp'; }
    else if (!B.train && (!caps || (r.need && !r.promoted))) { what = '特訓チケット'; alt = B.ifTrain; pid = 'bp_train_1'; }   // 歯止め: 特訓チケットは昇格に届かなかった時だけ
    const near = !!(r.need && !r.promoted && r.prog && r.prog.left <= 2);
    const abShort = !!(r.need && r.need.abAvg && r.abAvg < r.need.abAvg);
    const slump = got <= 1, more = alt ? sum(alt) - got : 0;
    if (!(near || slump || more >= 2)) return '';
    if (!alt || more <= 0) { if (!slump) return ''; what = '能力アップの特訓'; alt = null; pid = 'bp_abup_1'; }
    if (!once('g_' + pid)) return '';   // 12/1 夜 同じ品の案内は 1 日 1 回
    const line = alt ? `${esc(what)}があればこの試合の伸び${K.AB_KEYS.map((k) => `${esc(K.AB_NAME[k])} +${r.ups[k]}→<b>+${alt[k]}</b>`).join('・')}` : '選んだ能力がすぐ+3(70から+2)';
    const why = near && abShort ? `社会人は能力の平均${r.need.abAvg}以上なら評価${r.need.rankAb}でも基準クリア(いま${r.abAvg})`
      : near ? `昇格まで最短あと${r.prog.left}試合。能力が高いほど評価と UZR が上がりやすくなります`
      : slump ? `この試合の伸びは合計+${got}。能力は高くなるほど次の1に経験が要ります`
      : '能力が高いほど評価と UZR が上がりやすくなります';
    return shown(this.nudgeBox(what, line, why, pid, ''), 'g_' + pid);
  }

  // ------------------------------------------------ 11/26 キャリア完了・殿堂・ランキング・キャリアの説明
  miniCard(c) {
    const K = this.K;
    return `<div class="cMini ${cosFr(c.fr)}"><div class="cMiniArt"><span>${esc(c.num)}</span></div><div class="cMiniTx"><b>${esc(c.name || '(名前なし)')}</b>`
      + `<small>${esc(K.POS_NAME[c.pos] || c.pos)}・${esc(c.title || '')}</small><small>プロ${c.pro ? c.pro.games : 0}試合・UZR(位置の補正あり) <em class="${c.pro && c.pro.adj >= 0 ? 'pos' : 'neg'}">${K.uzrText(c.pro ? c.pro.adj : 0)}</em></small></div>`
      + `<div class="cStamp sm r${esc(c.grade || 'C')}"><span>${esc(c.grade || '-')}</span></div></div>`;
  }
  startNew() {
    this.C.newCareer();
    this.pickHubNudge(true);
    this.renderHub();
    this.openCard(true);   // 新しい選手の名前・背番号・守備位置
  }
  // プロ 5 試合目の後: キャリア完了の画面(プロ通算の成績・UZR・評価・選手カード)
  doneScreen(r) {
    const K = this.K, c = r.done, P = c.pro;
    this.res.innerHTML = this.bg() + `<div class="carSheet res done">
      <h1 class="cLogo">キャリア完了</h1>
      <div class="cPanel cDark"><div class="cGame">プロ野球最終戦・${esc(r.score2 ? `${r.won ? '勝ち' : r.score2.us === r.score2.them ? '引き分け' : '負け'} ${r.score2.us}-${r.score2.them}` : '')}・この試合 UZR ${K.uzrText(r.uzr)}</div></div>
      <div class="cPanel cLight cMain"><div class="cRibbon green">最終評価</div>
        <div class="cRankBox"><div class="cShine"></div><div class="cStamp r${esc(c.grade)}"><span>${esc(c.grade)}</span></div><div class="cDoneTitle">${esc(c.title)}</div><div class="cScore"><b data-to="${c.score}">0</b><small>/ 100</small></div></div>
        <div class="cSubHead">プロ通算(${P.games}試合)</div>
        ${this.table([['アウトを取った数(刺殺)', P.po], ['送球でアウト(補殺)', P.a], ['エラー(失策)', P.e], ['守備率', K.fpctText(P.po, P.a, P.e)], ['UZR', K.uzrText(P.uzr), P.uzr >= 0 ? 'pos' : 'neg'],
          ...(P.games ? [['UZR/150', K.uzr150Text(K.uzr150(c.pos, P.uzr, P.games)), P.uzr >= 0 ? 'pos' : 'neg']] : []),
          ['UZR(位置の補正あり)', K.uzrText(P.adj), P.adj >= 0 ? 'pos' : 'neg']])}
        <div class="cNote dk">${esc(ADJ_NOTE)}</div>
        <div class="cPts"><b>ランキング(プロ)の UZR ${K.uzrText(P.adj)}${Q}</b><small>プロ5試合の UZR(位置の補正あり)で競います</small></div></div>
      <div class="cPanel cDark cDoneP"><div class="cDoneHead">殿堂入りした選手カード</div>${this.miniCard(c)}<div class="cRankSt" id="cSendSt">ランキングに送っています…</div><button class="cBtn cShareBtn${window.__bpShareX ? ' xShareBtn' : ''}" data-act="${window.__bpShareX ? 'xdone' : 'share'}">${window.__bpShareX ? 'X でシェア' : 'カードの絵を X に出す'}</button></div>
      <button class="cGo" data-act="rank">ランキングを見る</button>
      <div class="cRow2"><button class="cBtn" data-act="new">新しい選手で始める</button><button class="cBtn" data-act="title">タイトルへ</button></div>
      <div class="cConf">${Array.from({ length: 36 }, (_, i) => `<i style="--x:${(i * 37) % 100};--d:${(i % 7) * 0.12}s;--c:${CONF()[i % CONF().length]};--r:${(i * 53) % 360}deg"></i>`).join('')}</div>
    </div>`;
    this.hub.classList.add('hide');
    const ui = this.appUI; if (ui) { ui.hideAll(); ui.app.setOverlay(true); }
    this.res.classList.remove('hide'); this.res.scrollTop = 0;
    const b = this.res.querySelector('.cScore b'), stamp = this.res.querySelector('.cMain .cStamp'), to = b ? +b.dataset.to : 0, t0 = performance.now();
    const step = (t) => { const u = Math.min(1, (t - t0) / 1100); if (b) b.textContent = Math.round(to * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(step); else { stamp && stamp.classList.add('stamp'); const s = this.res.querySelector('.carSheet'); s && s.classList.add('shown'); } };
    requestAnimationFrame(step);
    const st = (t) => { const el = this.res.querySelector('#cSendSt'); if (el) el.textContent = t; };
    Promise.resolve(this.C.lastSend).then((R) => {
      const a = Array.isArray(R) ? R[0] : R;
      if (!a) st('この端末の記録に残しました');
      else if (a.ok) st('ランキングに載せました(プロの UZR)');
      else if (a.why === 'implausible') st('ありえない値だったので、ランキングには送りませんでした');
      else st('いまはランキングに送れないので、この端末に残しました(あとで送ります)');
    });
  }

  // ランキングと殿堂
  // 11/30 夜 持ち主「ランキングは UZR だけ」「高校生、社会人、プロでわけて」「ポジション別 UZR は残して」「選手名をタップしたら能力、カード…装備品…自己紹介」:
  //   タブ 高校(season_hs)・社会人(season_corp)・プロ(season_pro)・守備位置(pos_<位置>。プロ 5 試合の UZR)・殿堂。点(早さ+守備)は出さない。
  //   名前を押すと 選手の詳しい画面(openProf)。見た目は career.css の「11/30 夜 ランキング」の節(絵を差し替える所は --rk-art・--pf-art)
  defBoard() { const D = this.C.data; return D.done ? 'season_pro' : (this.K.Rank.STAGE_BOARDS[D.stage] || 'season_hs'); }
  openRank(board) {
    if (!this.rankEl) {
      const el = document.createElement('section'); el.id = 'carRank'; el.className = 'carScreen hide';
      document.body.appendChild(el); this.rankEl = el;
      el.addEventListener('click', (e) => this.onRankClick(e));
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('mousedown', (e) => e.stopPropagation());
      addEventListener('keydown', (e) => { if (e.code === 'Escape' && !Ugc.isOpen() && this.rankEl && !this.rankEl.classList.contains('hide') && !(this.profEl && !this.profEl.classList.contains('hide'))) { e.stopPropagation(); this.closeRank(); } }, true);
    }
    const ui = this.appUI; if (ui && this.hub.classList.contains('hide') && this.res.classList.contains('hide')) { ui.hideAll(); ui.app.setOverlay(true); }
    this.board = !board || board === 'pro5' ? this.defBoard() : board;   // 前の呼び方(pro5)は 今の段の表へ
    this.rankEl.classList.remove('hide'); this.rankEl.scrollTop = 0;
    this.renderRank(null);
    if (this.board !== 'hof') this.loadRank(this.board);
  }
  closeRank() {
    Ugc.close();
    this.rankEl.classList.add('hide');
    if (this.res.classList.contains('hide') && this.hub.classList.contains('hide')) this.openHub();
    else if (!this.hub.classList.contains('hide')) this.renderHub();
  }
  async loadRank(board) {
    const R = this.K.Rank, seq = (this._rseq = (this._rseq || 0) + 1);
    try { await R.flush(); } catch (e) { /* 送れなくても表は出す */ }
    Ugc.flush().catch(() => {});   // 12/1 送れなかった通報を送り直す(待たない)
    let res; try { res = await R.top(board); } catch (e) { res = { rows: [], from: 'mine', why: 'error' }; }
    if (seq !== this._rseq || this.board !== board || this.rankEl.classList.contains('hide')) return;
    this.renderRank(res);
  }
  renderRank(res) {
    const K = this.K, R = K.Rank, b = this.board;
    this._rres = res;   // 12/1 隠す・戻すの後に描き直す
    const SB = { season_hs: ['高校', '高校野球'], season_corp: ['社会人', '社会人野球'], season_pro: ['プロ', 'プロ野球'] };
    const tab = b === 'hof' ? 'hof' : R.posBoard(b) ? 'pos' : b;
    const tabs = [['season_hs', '高校'], ['season_corp', '社会人'], ['season_pro', 'プロ'], ['pos', '守備位置'], ['hof', '殿堂']]
      .map(([k, t]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('');
    let sub = '', cap = '', capS = '';
    if (tab === 'pos') {
      sub = `<div class="cChips pos">${POS7.map((p) => `<button class="${'pos_' + p === b ? 'on' : ''}" data-board="pos_${p}" aria-label="${esc(K.POS_NAME[p])}">${POS_SHORT[p]}</button>`).join('')}</div>`;
      cap = `${esc(K.POS_NAME[b.slice(4)] || '')}の UZR`; capS = 'プロ5試合をその位置で終えた選手';
    } else if (SB[tab]) { cap = `${SB[tab][1]}の UZR`; capS = (tab === 'season_pro' ? 'プロ5試合(1シーズン)の UZR' : `${SB[tab][0]}で守った1シーズン(上がるまでの全試合)の UZR`) + `・${this.K.Rank.SEASON.name}`; }   // 12/5 21時 シーズンで区切る(ranking.js の SEASON)
    let body;
    if (tab === 'hof') {
      const H = this.C.hof().slice().reverse();
      body = H.length ? `<div class="cHof">${H.map((c) => this.miniCard(c) + `<div class="cHofDay">${esc(new Date(c.t).toLocaleDateString('ja-JP'))}${c.migrated ? '・前の数え方' : ''}</div>`).join('')}</div>`
        : '<div class="cEmpty">まだいません。プロで5試合を終えた選手が、ここに残ります。</div>';
      cap = '殿堂'; capS = `この端末でキャリアを終えた選手(${H.length} / ${cosCap(H.length)}人まで)`;
    } else if (!res) body = '<div class="cEmpty">読み込み中…</div>';
    else {
      const why = { closed: 'ランキングの準備中のため、自分の記録だけ出しています', busy: '混み合っているので、前に読んだ表を出しています', offline: 'ネットにつながらないので、自分の記録だけ出しています', limit: '読みすぎないよう、前に読んだ表を出しています' };
      const note = res.from === 'net' || res.from === 'cache' ? 'みんなの記録(30分ごとに新しくなります)' : (res.from === 'stale' ? (why[res.why] || '前に読んだ表を出しています') : (why[res.why] || why.offline));
      const rows = (res.rows || []).filter((r) => r && Number.isFinite(R.sortVal(b, r)));
      this._rows = rows;
      const gearChip = (g) => { const t = Gear.parseTag(g); return t ? `<span class="cRkGear" title="${esc(t.item.name)} Lv${t.lv}">${Gear.iconHtml(t.id, 0, 'xs')}<b class="r${esc(t.item.rar)}">${esc(t.item.rar)}</b></span>` : ''; };
      const live = res.from === 'net' || res.from === 'cache';
      const rowH = (r, i) => {
        const v = R.sortVal(b, r), g = Number.isInteger(+r.games) && +r.games > 0 ? +r.games : 0, ranked = !r.local || live, n = ranked ? i + 1 : '-';
        const hid = !r.own && !r.local && Ugc.isHidden(r.uid);
        const per = g ? `・1試合${K.uzrText(v / g)}` : '';
        return `<tr class="${r.own ? 'own' : ''}${ranked && i < 3 ? ' top' + (i + 1) : ''}"><td class="n"><span>${n}</span></td>`
          + (hid ? `<td class="pl"><span class="cRkName ugcHid" aria-label="隠した人"><i>${esc(r.num)}</i><b>${esc(Ugc.HIDDEN_NAME)}</b></span>`   // 12/1 隠した人: 名前を出さず、選手の記録も開かない
            : `<td class="pl"><button type="button" class="cRkName" data-prof="${i}" aria-label="${esc(r.name)}の記録を見る"><i class="${r.own ? cosFr() : ''}">${esc(r.num)}</i><b>${esc(r.name)}</b>${r.own ? '<em>あなた</em>' : ''}${gearChip(r.gear)}</button>`)
          + `<small class="cRkSub">${g ? `${g}試合` : ''}${per}</small></td>`
          + `<td class="ps">${esc(POS_SHORT[r.pos] || '')}</td><td class="u ${v >= 0 ? 'pos' : 'neg'}">${K.uzrText(v)}</td><td class="d">${esc(String(r.day || '').slice(5).replace('-', '/'))}</td></tr>`;
      };
      body = `<div class="cRankNote">${esc(note)}</div>` + (rows.length ? `<table class="cRankT uzr"><tr><th>順位</th><th>選手</th><th>位置</th><th>UZR${Q}</th><th>日付</th></tr>${rows.map(rowH).join('')}</table><div class="cRkTap">名前を押すと能力・道具・自己紹介が見られます</div>`
        : '<div class="cEmpty">まだ記録がありません。最初の1人になろう。</div>');
    }
    this.rankEl.innerHTML = this.bg() + `<div class="carSheet rk">
      <div class="cTop"><button class="cBack" data-act="close">戻る</button><h1 class="cLogo">ランキング</h1></div>
      <div class="cTabs n5">${tabs}</div>${sub}
      <div class="cPanel cLight cRankP"><div class="cRankHead"><i class="cRkArt" aria-hidden="true"></i><div class="cRankCap">${cap}<small>${esc(capS)}</small></div></div>${body}</div>
      ${tab === 'hof' ? '' : `<div class="cNote">${esc(ADJ_NOTE)}。送るのは名前・背番号・守備位置・UZR・試合数・日付・能力・各段の UZR・付けている道具・ユニフォームと枠・自己紹介だけです。</div>`}
      ${tab === 'hof' ? '' : Ugc.unhideLinkHtml()}
    </div>`;
  }
  onRankClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.act === 'uzrq') { this.uzrHelp(); return; }
    if (b.dataset.act === 'close') { this.closeRank(); return; }
    if (b.dataset.ugc === 'unhide') { Ugc.openUnhide(() => this.renderRank(this._rres)); return; }
    if (b.dataset.prof != null) { const r = (this._rows || [])[+b.dataset.prof]; if (r && !(!r.own && !r.local && Ugc.isHidden(r.uid))) this.openProf(r, this.board); return; }
    const t = b.dataset.tab, bd = b.dataset.board;
    const next = bd || (t === 'pos' ? 'pos_' + (this.C.data.pos || 'SS') : t || null);
    if (!next || next === this.board) return;
    this.board = next; this.renderRank(null);
    if (next !== 'hof') this.loadRank(next);
  }

  // ------------------------------------------------ 11/30 夜 選手の詳しい画面(ランキングの名前を押した時)
  // 能力(肩・守備)・選手カード(枠・ユニフォームの絵・背番号・称号)・各段の UZR と守備位置・付けている道具 4 つ・ユニフォーム・自己紹介。
  // 送られた記録に欄が無い(前の形・今のルールで欄を外して送った)時は、分かる物だけ出す。自分の行は この端末の記録で埋める
  profData(r, board) {
    const R = this.K.Rank, P = R.profParse(r);
    if (r.own) {   // 自分: 送った時の姿(mine に残る)に無い欄は 今の選手で埋める
      const L = R.profParse(this.C.profile());
      for (const k of ['ab', 'st', 'eq', 'cos']) if (!P[k]) P[k] = L[k];
      if (P.bio == null && !r.bio) P.bio = L.bio;
    }
    // 各段の UZR が無い記録は、この表の段の分だけ出す
    if (!P.st) {
      P.st = [null, null, null];
      const si = R.STAGE_BOARDS.indexOf(board);
      if (si >= 0) P.st[si] = { pos: r.pos, uzr: +r.val }; else if (R.posBoard(board) && r.uzr != null) P.st[2] = { pos: r.pos, uzr: +r.uzr };
    }
    return P;
  }
  openProf(r, board) {
    if (!this.profEl) {
      const el = document.createElement('section'); el.id = 'carProf'; el.className = 'carScreen hide';
      document.body.appendChild(el); this.profEl = el;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
        if (b.dataset.act === 'uzrq') this.uzrHelp(); else if (b.dataset.act === 'close') this.closeProf();
        else if (b.dataset.ugc) this.profUgc(b.dataset.ugc);
      });
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('mousedown', (e) => e.stopPropagation());
      addEventListener('keydown', (e) => { if (e.code === 'Escape' && !Ugc.isOpen() && this.profEl && !this.profEl.classList.contains('hide')) { e.stopPropagation(); this.closeProf(); } }, true);
    }
    this._prof = { r, board, tries: 0 };
    this.renderProf();
    this.profEl.classList.remove('hide'); this.profEl.scrollTop = 0;
  }
  closeProf() { Ugc.close(); if (this.profEl) this.profEl.classList.add('hide'); this._prof = null; }
  // 12/1 選手の記録(ほかの人の時だけ)の「通報する」「この人を隠す」。隠したら記録を閉じて、ランキングの行を「(非表示)」に
  canUgc(r) { return !!(r && !r.own && !r.local && typeof r.uid === 'string' && r.uid); }
  profUgc(a) {
    const P = this._prof; if (!P || !this.canUgc(P.r)) return;
    const r = P.r, board = P.board, after = () => { this.closeProf(); if (this.rankEl && !this.rankEl.classList.contains('hide')) this.renderRank(this._rres); };
    if (a === 'report') Ugc.openReport({ uid: r.uid, name: r.name, bio: typeof r.bio === 'string' ? r.bio : '', k: 'rank', x: board, onHide: after });
    else if (a === 'hide') Ugc.confirmHide({ uid: r.uid, name: r.name, what: 'ランキングでこの人の名前と自己紹介を出さなくします(球場の選手・チャット・対戦の名前も)。', onHide: after });
  }
  renderProf() {
    const K = this.K, R = K.Rank, { r, board } = this._prof, P = this.profData(r, board);
    const cosCall = (fn, id) => { try { return id ? window.__bpCos[fn](id) : ''; } catch (e) { return ''; } };
    const C = P.cos || { uni: 'uni_home', frame: 'frame_basic', title: 'title_none' };
    let art = null; try { art = window.__bpLocker && window.__bpLocker.artNow(C.uni); } catch (e) { art = null; }
    let uniName = ''; try { const u = window.__bpCos.get(C.uni); uniName = u ? u.name : ''; } catch (e) { /* なし */ }
    const ttl = cosCall('titleText', C.title), frame = cosCall('frameClass', C.frame) || cosFr();
    const v = R.sortVal(board, r), tabName = { season_hs: '高校', season_corp: '社会人', season_pro: 'プロ' }[board] || `${K.POS_NAME[board.slice(4)] || ''}(プロ)`;
    const bio = P.bio || R.BIO_DEFAULT;
    const stRows = K.STAGES.map((st, i) => { const x = P.st && P.st[i]; return `<tr><th>${esc(st.name)}</th><td>${x ? esc(K.POS_NAME[x.pos] || x.pos) : '-'}</td><td class="${x ? (x.uzr >= 0 ? 'pos' : 'neg') : ''}">${x ? K.uzrText(x.uzr) : '-'}</td></tr>`; }).join('');
    let eqH = '';
    if (P.eq) {
      eqH = Gear.SLOT_KEYS.map((k, i) => { const x = P.eq[i], ok = x && Gear.BY_ID[x.id]; return `<div class="cGearS">${ok ? Gear.iconHtml(x.id, x.lv) : '<i class="gcIc empty"><i class="gcArt"></i></i>'}<small>${esc(Gear.SLOTS[k].name)}</small><small class="v">${ok ? esc(Gear.BY_ID[x.id].name) : 'なし'}</small></div>`; }).join('');
    } else {
      const t = Gear.parseTag(r.gear);
      if (t) eqH = `<div class="cGearS">${Gear.iconHtml(t.id, t.lv)}<small>${esc(Gear.SLOTS[t.item.slot] ? Gear.SLOTS[t.item.slot].name : '')}</small><small class="v">${esc(t.item.name)}</small></div>`;
    }
    const gearNote = P.eq ? '' : eqH ? '<div class="cNote">一番いい道具だけ残っています(前の版で送られた記録)</div>' : '<div class="cNote">道具の記録はありません</div>';
    this.profEl.innerHTML = this.bg() + `<div class="carSheet pf">
      <div class="cTop"><button class="cBack" data-act="close">戻る</button><h1 class="cLogo">選手の記録</h1></div>
      <div class="pfHead"><i class="pfArt" aria-hidden="true"></i><span>${esc(tabName)}の UZR</span><b class="${v >= 0 ? 'pos' : 'neg'}">${Number.isFinite(v) ? K.uzrText(v) : '-'}</b>${Q}${r.own ? '<em>あなた</em>' : ''}</div>
      <div class="pcCard ${frame}"><div class="pcTag">PLAYER CARD</div>
        <div class="pcArt"${art ? ` style="background-image:url('${esc(art)}')"` : ''}><span class="pcNum">${esc(r.num)}</span></div>
        <div class="pcInfo">
          <div class="pcBox"><i>名前</i><b class="pcName">${esc(r.name)}</b>${ttl ? `<small class="pcTtl">${esc(ttl)}</small>` : ''}</div>
          <div class="pcBox dark"><i>守備位置</i><b class="pcPos">${esc(K.POS_NAME[r.pos] || r.pos || '-')}</b></div>
          <div class="pcBox"><i>ユニフォーム</i><b class="pfUni">${esc(uniName || '-')}</b></div>
        </div>
      </div>
      <div class="cPanel cLight pfBio"><div class="cRibbon">自己紹介</div><p class="${P.bio ? '' : 'def'}">${esc(bio)}</p></div>
      ${this.canUgc(r) ? '<div class="ugcAct"><button type="button" class="rp" data-ugc="report">通報する</button><button type="button" data-ugc="hide">この人を隠す</button></div>' : ''}
      <div class="cPanel cLight pcAbs pfAb"><div class="cRibbon">能力</div>${P.ab ? this.abRows(P.ab, null, null) : '<div class="cNote dk">この記録には能力が残っていません(前の版で送られた記録)</div>'}</div>
      <div class="cPanel cDark pfSt"><div class="pcStatHead">各段の UZR</div><table class="pfStT"><tr><th></th><th>守備位置</th><th>UZR${Q}</th></tr>${stRows}</table><div class="cNote">${esc(ADJ_NOTE)}</div></div>
      <div class="cPanel cDark cGear pfGear"><div class="cGrowHead">付けている道具</div>${eqH ? `<div class="cGearRow${P.eq ? '' : ' one'}">${eqH}</div>` : ''}${gearNote}</div>
      <button class="cGo blue" data-act="close">ランキングへ戻る</button>
    </div>`;
    // ユニフォームの絵は あとから出来る(locker.js の artNow)。出来たら描き直す(3 回まで)
    if (!art && C.uni !== 'uni_home' && this._prof.tries < 3) { this._prof.tries++; const me = this._prof; setTimeout(() => { if (this._prof === me && this.profEl && !this.profEl.classList.contains('hide')) this.renderProf(); }, 500); }
  }

  // ------------------------------------------------ 11/30 夜 自己紹介(キャリアの画面の欄。40 字まで。悪い言葉・URL は断る)
  bioHtml() {
    const R = this.K.Rank, b = this.C.data.bio, show = b ? (R.bioShow(b) || R.BIO_DEFAULT) : R.BIO_DEFAULT;
    return `<div class="cPanel cLight cBio"><div class="cRibbon">自己紹介</div><p class="${b ? '' : 'def'}">${esc(show)}</p>`
      + `<button class="cBtn cBioBtn" data-act="bio">${b ? '書き直す' : '書く'}</button><small class="cBioNote">ランキングで名前を押した人に見えます(${R.BIO_MAX}字まで。何も書かないと「${esc(R.BIO_DEFAULT)}」)</small></div>`;
  }
  editBio() {
    const R = this.K.Rank, max = R.BIO_MAX;
    this.help('自己紹介', [], `<div class="cBioEd"><textarea id="cBioIn" maxlength="${max}" rows="2" placeholder="${esc(R.BIO_DEFAULT)}">${esc(this.C.data.bio || '')}</textarea>
      <div class="cBioCnt"><span id="cBioMsg"></span><small id="cBioN">0 / ${max}</small></div>
      <small class="cBioRule">悪い言葉・URL・メール・電話番号などは書けません。空にすると「${esc(R.BIO_DEFAULT)}」が出ます</small>
      <button type="button" class="cBtn cBioSave" data-bio="save">決める</button></div>`);
    const el = $('carHelp'), ta = el && el.querySelector('#cBioIn'), msg = el && el.querySelector('#cBioMsg'), cnt = el && el.querySelector('#cBioN');
    if (!ta) return;
    const W = { long: `${max}字までです`, url: 'URL・メールは書けません', personal: '電話番号・SNS の ID・住所などは書けません', bad: 'その言葉は使えません' };
    const save = () => {
      const r = this.C.setBio(ta.value);
      if (!r.ok) { msg.textContent = W[r.why] || '書けない言葉があります'; msg.className = 'bad'; ta.focus(); return; }
      el.classList.add('hide');
      if (this.hub && !this.hub.classList.contains('hide')) this.renderHub();
    };
    const upd = () => { const n = [...ta.value].length; cnt.textContent = `${n} / ${max}`; cnt.classList.toggle('over', n > max); };
    ta.addEventListener('input', upd); upd();
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
    el.querySelector('[data-bio="save"]').addEventListener('click', (e) => { e.stopPropagation(); save(); });
    setTimeout(() => { try { ta.focus(); } catch (e) { /* */ } }, 60);
  }

  // キャリアの説明(初めてカードを作った時・キャリアの画面の「キャリアの説明」から)
  tutPages() {
    const K = this.K, S = K.STAGES, [hs, co] = S, fieldPic = this.posPicker(this.C.data.pos || 'SS').replace(/<button /g, '<span ').replace(/<\/button>/g, '</span>').replace(/data-pick=/g, 'data-p=');
    const abPic = `<div class="cAbs tutAb">${this.abRows({ arm: 72, field: 93 }, null, null)}</div>`;
    const D = this.C.data;
    const card = `<div class="tutCard"><div class="pcArt"><span class="pcNum">${esc(D.num ?? 6)}</span></div><div><b>${esc(D.name || 'あなた')}</b><small>${esc(K.POS_NAME[D.pos] || '')}</small></div></div>`;
    return [
      { h: '最高の守備職人を目指そう', pic: card + this.ladder(0),
        t: ['高校→社会人→プロと上がっていきます。', 'プロで5試合を終えるとキャリア完了。', '高校・社会人・プロそれぞれの UZR(守備の上手さの数)でランキングを競います。'] },
      { h: '守る位置は自由', pic: `<div class="tutField">${fieldPic}</div>`,
        t: ['投手から右翼まで、9つの位置から好きに選べます。', '途中で替えても大丈夫。能力と成績はそのまま続きます。', 'どこを守っても、その位置の「平均の選手」と比べます。'] },
      { h: '上がる条件', pic: `<div class="tutPromo"><div><b>${esc(hs.name)}</b><span>${hs.min}試合以上</span><span>評価${hs.need.rank}以上か UZR が位置ごとの基準以上</span></div><i></i><div><b>${esc(co.name)}</b><span>${co.min}試合以上</span><span>評価${co.need.rank}以上か UZR が位置ごとの基準以上</span><span>能力の平均${co.need.abAvg}以上なら評価${co.need.rankAb}でも可</span></div><i></i><div class="pro"><b>プロ</b><span>${K.FINAL_GAMES}試合で完了</span></div></div>`,
        t: [`${hs.name}は${hs.min}試合以上、${co.name}は${co.min}試合以上守ります。`, '最近の3試合のうち2試合で上の基準を超えたら、次へ上がります(評価は S が一番上、A・B・C・D)。', 'UZR の基準は守る位置ごとに違います(ふつうの人の上位1割くらい。内野は +0.07 前後、外野は +0.3〜0.4)。', `${co.name}は能力の平均が${co.need.abAvg}以上になると、評価${co.need.rankAb}でも基準を超えます。`] },
      { h: '能力と S〜G', pic: abPic,
        t: ['肩は送球の速さと正確さ、守備は一歩目・走る速さ・届く幅。', '強さは S(一番上)から G までの文字で出ます。段が上がるほど動きが目に見えて良くなります。', `試合で守るほど経験がたまって伸びていきます。${K.storeOn() ? '成長ブースト・特訓でも早く伸ばせます。' : ''}`] },
      { h: '成績の言葉', pic: `<div class="tutWords"><div><b>刺殺</b><span>自分で捕ったりタッチしたりしてアウトにした数</span></div><div><b>補殺</b><span>送球してアウトを手伝った数</span></div><div><b>失策</b><span>エラー(捕り損ね・悪い送球)</span></div><div><b>守備率</b><span>エラーをしなかった割合</span></div></div>`,
        t: ['結果の画面に出る言葉です。', '覚えなくても大丈夫。いちばん大事なのは次のページの UZR です。'] },
      { h: 'UZR とは', pic: `<div class="tutUzr"><div><span>平均の選手</span><i style="--w:50%"></i><b>0</b></div><div class="me"><span>あなた</span><i style="--w:72%"></i><b>+0.35</b></div></div>`,
        t: ['同じ位置の平均の選手と比べて、何点ぶん失点を防いだかの数です(本物の UZR と同じ数え方)。', '難しい打球を捕る・併殺を取るとプラス、易しい打球を落とす・エラーでマイナス。', '1試合では小さな数です。本物の目安は UZR/150で+15がゴールドグラブ級。'] },
      { h: 'プロ5試合とランキング', pic: `<div class="tutPro">${[1, 2, 3, 4, 5].map((n) => `<span class="${n === 4 ? 'v' : n === 5 ? 'f' : ''}">${n}<small>${n === 4 ? '優勝が<br>かかる' : n === 5 ? '最終戦' : '試合'}</small></span>`).join('')}</div><div class="tutPts">ランキング = 高校・社会人・プロそれぞれの1シーズンの UZR</div>`,
        t: ['プロは5試合。4試合目は優勝のかかった試合、5試合目が最終戦です。', '終えると選手カードが殿堂に残り、新しい選手で始め直せます。', 'ランキングは UZR(位置の補正あり)だけ。高校・社会人は上がった時に、プロは5試合を終えた時に載ります。守備位置ごとの表もあります。'] },
    ];
  }
  openTut(first) {
    if (!this.tutEl) {
      const el = document.createElement('div'); el.id = 'carTut'; el.className = 'hide';
      document.body.appendChild(el); this.tutEl = el;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('button'); if (!b) return;
        const a = b.dataset.t, n = this.tutPages().length;
        if (a === 'skip' || a === 'end') this.closeTut();
        else if (a === 'next') { this.tutI = Math.min(n - 1, this.tutI + 1); this.renderTut(); }
        else if (a === 'prev') { this.tutI = Math.max(0, this.tutI - 1); this.renderTut(); }
        else if (b.dataset.i != null) { this.tutI = +b.dataset.i; this.renderTut(); }
      });
      for (const t of ['touchstart', 'mousedown']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
      addEventListener('keydown', (e) => {
        if (!this.tutEl || this.tutEl.classList.contains('hide')) return;
        if (e.code === 'Escape') { e.stopPropagation(); this.closeTut(); }
        else if (e.code === 'ArrowRight') { e.stopPropagation(); this.tutI = Math.min(this.tutPages().length - 1, this.tutI + 1); this.renderTut(); }
        else if (e.code === 'ArrowLeft') { e.stopPropagation(); this.tutI = Math.max(0, this.tutI - 1); this.renderTut(); }
      }, true);
    }
    this.tutI = 0; this.tutFirst = !!first;
    this.renderTut();
    this.tutEl.classList.remove('hide');
  }
  closeTut() {
    if (!this.tutEl) return;
    this.tutEl.classList.add('hide');
    try { localStorage.setItem(TUT_KEY, '1'); } catch (e) { /* */ }
  }
  renderTut() {
    const P = this.tutPages(), i = this.tutI, p = P[i], last = i === P.length - 1;
    this.tutEl.innerHTML = `<div class="tutBox" role="dialog" aria-label="キャリアの説明">
      <div class="tutTop"><span class="tutNo">${i + 1} / ${P.length}</span><b>キャリアの説明</b><button type="button" class="tutSkip" data-t="skip">${this.tutFirst ? '飛ばす' : '閉じる'}</button></div>
      <h2>${esc(p.h)}</h2><div class="tutPic">${p.pic}</div>
      <ul>${p.t.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="tutDots">${P.map((_, k) => `<button type="button" class="${k === i ? 'on' : ''}" data-i="${k}" aria-label="${k + 1}枚目"></button>`).join('')}</div>
      <div class="tutNav"><button type="button" class="cBtn" data-t="prev"${i ? '' : ' disabled'}>前へ</button>${last ? '<button type="button" class="cBtn go" data-t="end">はじめる</button>' : '<button type="button" class="cBtn go" data-t="next">次へ</button>'}</div>
    </div>`;
  }

  // ------------------------------------------------ 試合の中の小さな札(UZR +0.4・肩 +1・お手玉)
  // 左上の点数板と走者の図の下(打つ前の札 #sit が左の列に来ている時はその下)。押せない・1.6 秒で消える・3 つまで
  pop(text, kind) {
    if (!this.pops || !popsOn()) return;   // 11/25 夜 持ち主「出す出さないは設定で」: 初めは出さない(成績と UZR は記録して結果の画面に出す)
    const d = document.createElement('div'); d.className = 'cPop ' + (kind || ''); d.textContent = text;
    this.pops.appendChild(d);
    while (this.pops.children.length > 3) this.pops.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 1500); setTimeout(() => d.remove(), 1900);
  }
  placePops() {
    const el = this.pops; if (!el || !el.children.length) return;
    const vis = (x) => x && !x.classList.contains('hide') && x.offsetWidth > 0;
    const board = $('board'), map = $('runMap'), sit = $('sit');
    let left = 12, top = 12;
    if (vis(board)) { const r = board.getBoundingClientRect(); left = r.left; top = r.bottom + 8; }
    if (vis(map)) { const r = map.getBoundingClientRect(); top = Math.max(top, r.bottom + 8); }
    if (sit && sit.classList.contains('show')) { const r = sit.getBoundingClientRect(); if (r.left < left + 150 && r.bottom > top - 4 && r.top < top + 90) top = r.bottom + 8; }
    el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px';
  }
  intro(head, sub, ms) {
    const el = this.introEl; if (!el) return;
    el.innerHTML = `<b>${esc(head)}</b><span>${esc(sub)}</span>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._it); this._it = setTimeout(() => el.classList.remove('show'), ms || 2200);
    el.classList.toggle('big', (ms || 0) > 2200);
  }
}
