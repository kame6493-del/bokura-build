# 製品版の中身(3 つの球場・買い切り)を作って www に写し、npx cap sync ios する。python -I scripts/prepare_www.py
# 中身は Downloads/bokura_app_2026-11-18/tools/make_www.py --variant full(ゲームの site から写して、CDN を同梱・アプリの部品を差し込む)。
# 写したあと、iOS に入る物に試験用の道(__IPPOME_PURCHASES の仮の課金)・他の機種の言葉・外のネットの読み込みが無いかを見て、あれば止める(ios_review_check.md の 2-1・2-4)。
import os, shutil, subprocess, sys, re, glob
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
SHELL = r'C:\Users\yuichi1\Downloads\bokura_app_2026-11-18'
subprocess.run([sys.executable, '-I', os.path.join(SHELL, 'tools', 'make_www.py'), '--variant', 'full', '--used', os.path.join(SHELL, 'tools', 'used_full_1125ts.json')], check=True)
SRC = os.path.join(SHELL, 'www'); WWW = os.path.join(APP, 'www')
if os.path.exists(WWW): shutil.rmtree(WWW)
shutil.copytree(SRC, WWW)
cfg = open(os.path.join(WWW, 'shop', 'config.js'), encoding='utf-8').read()
if '"mode": "shop"' not in cfg or 'appl_' not in cfg: sys.exit('shop/config.js が製品版になっていない(mode=shop・iOS の公開キー)')
txt = ''.join(open(f, encoding='utf-8', errors='ignore').read() for f in glob.glob(os.path.join(WWW, '**', '*.js'), recursive=True) + glob.glob(os.path.join(WWW, '*.html')))
bad = [w for w in ['Google Play', 'Android', 'テスト版', 'cdn.jsdelivr', 'fonts.googleapis'] if w in txt]
if bad: print('注意: iOS に入る物に残っている言葉', bad)
subprocess.run('npx cap sync ios', shell=True, cwd=APP, check=True)
print('www を写して cap sync した')
