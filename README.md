# ぼくらのボールパーク iOS ビルド用(11/18 用意)

ゲームの正本は Downloads/球場_歩く_R4_2026-11-17/site(ゲームの作業者が直している)。アプリの殻と中身の作り方は Downloads/bokura_app_2026-11-18(Android と同じ物)。ここは iOS の殻(Capacitor 8・RevenueCat の課金の部品入り)と、GitHub Actions のクラウド Mac で組み立てて TestFlight へ送る台本だけ。

1. `python -I scripts/prepare_www.py`(make_www.py --variant full → www、確かめ、cap sync ios)。3 つの球場入り、屋根の球場・杜ノ丘は買い切り(bokura_dome・bokura_park・bokura_all)
2. iOS の設定を直したい時は `python -I scripts/ios_setup.py`(アイコン・向き・iPhone だけ・版 1.0)
3. push して `gh workflow run ios-testflight.yml -R kame6493-del/bokura-build -f build_number=1`(シークレット4つは ios_release/set_secrets_bokura.sh を持ち主が流す)

まだやっていない事: App Store Connect のアプリの枠(jp.bokuranoballpark.app)が無い(作るのは持ち主の承認が要る)。枠ができるまで TestFlight には上げられない。iOS の審査への提出は 11/24 ごろまで止めている(ios_release の決まり)。
