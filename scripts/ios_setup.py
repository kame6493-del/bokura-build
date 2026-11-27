# ぼくらのボールパークの iOS 側だけの設定(何度流してもよい): アイコン 1024・起動画面・Info.plist(向き・暗号化申告・表示名)・iPhone だけ・版 1.1.0(11/25 課金の球場)
# アイコンは Play と同じ絵(bokura_app_2026-11-18/art/final/icon_1024.png、ChatGPT の絵)。python -I scripts/ios_setup.py
from PIL import Image, ImageDraw
import os, glob, re, plistlib
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
IOS = os.path.join(APP, 'ios', 'App')
ICON = r'C:\Users\yuichi1\Downloads\bokura_app_2026-11-18\art\final\icon_1024.png'
icon = Image.open(ICON).convert('RGB')  # App Store のアイコンは透明なし
icon.resize((1024, 1024), Image.LANCZOS).save(os.path.join(IOS, 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'))
BG = (15, 61, 46)  # #0f3d2e(capacitor.config の backgroundColor・Android の起動画面と同じ)
for p in glob.glob(os.path.join(IOS, 'App', 'Assets.xcassets', 'Splash.imageset', '*.png')):
    w, h = Image.open(p).size
    im = Image.new('RGB', (w, h), BG); s = int(min(w, h) * 0.32)
    f = icon.resize((s, s), Image.LANCZOS); m = Image.new('L', (s, s), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.2), fill=255)
    im.paste(f, ((w - s) // 2, (h - s) // 2), m); im.save(p)
pl = os.path.join(IOS, 'App', 'Info.plist')
d = plistlib.load(open(pl, 'rb'))
d['CFBundleDisplayName'] = 'ぼくらのボールパーク'
d['CFBundleDevelopmentRegion'] = 'ja'
# 3D の守備のゲームは横持ち・縦持ちのどちらでも遊べる(Android と同じ)
d['UISupportedInterfaceOrientations'] = ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']
d.pop('UISupportedInterfaceOrientations~ipad', None)
d['UIRequiresFullScreen'] = True
d['UIStatusBarHidden'] = True
d['UIViewControllerBasedStatusBarAppearance'] = False
d['ITSAppUsesNonExemptEncryption'] = False
d['UIRequiredDeviceCapabilities'] = ['arm64', 'metal']
# 11/27 シェア(@capacitor/share)の共有シートの「画像を保存」「ビデオを保存」で要る。無いと落ちる
d['NSPhotoLibraryAddUsageDescription'] = 'シェアの絵や動画を写真に保存するために使います。'
plistlib.dump(d, open(pl, 'wb'))
pb = os.path.join(IOS, 'App.xcodeproj', 'project.pbxproj')
s = open(pb, encoding='utf-8').read()
s = s.replace('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;')
s = re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = 1.2.2;', s)
open(pb, 'w', encoding='utf-8', newline='\n').write(s)
print('ios setup ok')
