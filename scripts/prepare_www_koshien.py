# iOS 1.0 用(浜風だけ・課金なし)の中身を作って www に写し、npx cap sync ios する。python -I scripts/prepare_www_koshien.py
# 中身は Downloads/bokura_app_2026-11-18/tools/make_www.py --variant koshien。ゲームの site は触らない(写した先の www だけ直す)。
# iOS の写した先で直す所(11/19):
#  - js/stadiums.js を浜風だけにする(鍵の付いた「近日追加」のカードを審査に見せない。2.1 の作りかけに見えないように)
#  - 球場の札の「無料」を出さない(写真と審査で値段の話に見えないように)
#  - shop/config.js が koshien_only で、RevenueCat の鍵が入っていない(本物のお金で買う入口が無い)ことを確かめる
import os, shutil, subprocess, sys, re, glob
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
SHELL = r'C:\Users\yuichi1\Downloads\bokura_app_2026-11-18'
if '--skip-make' not in sys.argv:
    subprocess.run([sys.executable, '-I', os.path.join(SHELL, 'tools', 'make_www.py'), '--variant', 'koshien'], check=True)
SRC = os.path.join(SHELL, 'www'); WWW = os.path.join(APP, 'www')
if os.path.exists(WWW): shutil.rmtree(WWW)
shutil.copytree(SRC, WWW)

cfg = open(os.path.join(WWW, 'shop', 'config.js'), encoding='utf-8').read()
if '"mode": "koshien_only"' not in cfg: sys.exit('shop/config.js が koshien_only になっていない')
cfg = re.sub(r'"rcKeys":\s*\{[^}]*\}', '"rcKeys": {}', cfg)   # iOS 1.0 は課金なし。鍵は入れない
open(os.path.join(WWW, 'shop', 'config.js'), 'w', encoding='utf-8').write(cfg)

sp = os.path.join(WWW, 'js', 'stadiums.js'); st = open(sp, encoding='utf-8').read()
lines = st.split('\n'); keep = []
for ln in lines:
    m = re.match(r"\s*\{ id: '([a-z0-9_]+)'", ln)
    if m and m.group(1) != 'koshien': continue
    keep.append(ln)
st2 = '\n'.join(keep)
assert "id: 'koshien'" in st2 and len(re.findall(r"\{ id: '", st2)) == 1, '浜風だけにできなかった'
open(sp, 'w', encoding='utf-8').write(st2)

ip = os.path.join(WWW, 'index.html'); h = open(ip, encoding='utf-8').read()
css = '<style id="iosOnly">.stFree{display:none!important}</style>'
if css not in h:
    h = h.replace('</head>', css + '\n</head>', 1); assert css in h
open(ip, 'w', encoding='utf-8').write(h)

# 試験用の仮の課金の道(window.__IPPOME_PURCHASES)は iOS に入れない(ios_review_check.md 2-1)
sj = os.path.join(WWW, 'shop', 'shop.js'); s = open(sj, encoding='utf-8').read()
s = re.sub(r'^//[^\n]*__IPPOME_PURCHASES[^\n]*\n', '', s, flags=re.M)
s = s.replace('  if (window.__IPPOME_PURCHASES) return window.__IPPOME_PURCHASES;\n', '')
s = s.replace('(!window.__IPPOME_PURCHASES && !/^(goog|appl)_/.test(key))', '!/^(goog|appl)_/.test(key)')
open(sj, 'w', encoding='utf-8').write(s)

txt = ''.join(open(f, encoding='utf-8', errors='ignore').read() for f in glob.glob(os.path.join(WWW, '**', '*.js'), recursive=True) + glob.glob(os.path.join(WWW, '*.html')))
bad = [w for w in ['__IPPOME_PURCHASES', 'cdn.jsdelivr', 'fonts.googleapis', 'appl_', 'goog_'] if w in txt]
if bad: sys.exit(f'iOS に入れられない物が残っている {bad}')
warn = [w for w in ['Google Play', 'Android', 'テスト版'] if w in txt]
if warn: print('注意: 残っている言葉(画面に出るかを目で見る)', warn)
if '--no-sync' not in sys.argv:
    subprocess.run('npx cap sync ios', shell=True, cwd=APP, check=True)
size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(WWW) for f in fs)
print(f'iOS の www を作った(浜風だけ・課金なし) {size/1e6:.1f} MB')
