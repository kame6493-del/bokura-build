# 試験の回だけ: 直し(11/27 球場替えを読み直しに・スコアボードを小さく・買ってすぐ遊ぶ時も読み直し)を www に当てる。配る版の www は変えない。
import shutil, os
p = 'www/main.js'
s = open(p, encoding='utf-8').read()
OLD = "  setStadium: (k) => { if (k === STADIUM) return; const u = new URL(location.href); u.searchParams.set('stadium', k); memg.release(); location.href = u.toString(); },   // 11/26 読み直す前に描く所と音を片付ける"
NEW = "  // 11/26 読み直す前に描く所と音を片付ける。11/27 location.href への移動だと、iOS の WKWebView は前の球場のページを丸ごと「戻る」用に残し(back-forward cache)、\n  // 球場を替えるたびに記憶が積み上がった(シミュレーターで WebContent が 1 つ目 650MB → 2 つ目 1.1GB → 3 つ目 1.5GB → 2.1GB。実機は 1.5〜2GB で落ちてタイトルに戻る)。\n  // URL を replaceState で書き換えてから読み直す(読み直しは back-forward cache に入らない)。?hrefswitch=1 で前の形\n  setStadium: (k) => { if (k === STADIUM) return; const u = new URL(location.href); u.searchParams.set('stadium', k); memg.release();\n    if (params.has('hrefswitch')) { location.href = u.toString(); return; }\n    try { history.replaceState(history.state, '', u.toString()); location.reload(); } catch (e) { location.replace(u.toString()); } },"
assert OLD in s, 'main.js の setStadium の行が見つからない'
s = s.replace(OLD, NEW, 1)
open(p, 'w', encoding='utf-8').write(s)
here = os.path.dirname(os.path.abspath(__file__))
for rel in ['js/scoreboard.js', 'js/memguard.js', 'shop/shop.js']:
    shutil.copyfile(os.path.join(here, 'fix_1127', rel), os.path.join('www', rel))
print('fix_1127 applied')
