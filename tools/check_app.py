"""www(アプリの中身)をスマホ相当の headless Chrome で確かめる。外のネットに出ない・404 が無い・浜風の球場で試合が始まる・鍵の球場は選べない。
--variant full のときは、RevenueCat の代わりの物(window.__IPPOME_PURCHASES)で、買う・復元・全部パックの出し分けを確かめる。
使い方: python -I tools/check_app.py [--variant koshien|full] [--shots 出力フォルダ]"""
import functools, http.server, json, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE); WWW = os.path.join(APP, "www")
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
VARIANT = arg("--variant", "koshien"); SHOTS = arg("--shots", os.path.join(APP, "check_shots", VARIANT)); os.makedirs(SHOTS, exist_ok=True)
T = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json",
     ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".html": "text/html; charset=utf-8", ".md": "text/plain; charset=utf-8", ".bin": "application/octet-stream"}
class H(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path): return T.get(os.path.splitext(path)[1].lower(), "application/octet-stream")
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=WWW)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

MOCK = """
window.__mockState = { ents: {}, buys: [] };
const P8 = ['bokura_dome','bokura_park','bokura_ring','bokura_kiteki','bokura_minato','bokura_kanran','bokura_shirakaba','bokura_shionagi'];
const pk = (id, price, v) => ({ identifier: id, packageType: 'CUSTOM', product: { identifier: id, priceString: price, price: v } });
const ci = () => ({ customerInfo: { entitlements: { active: Object.fromEntries(Object.keys(window.__mockState.ents).map(k => [k, { identifier: k }])) } } });
window.__IPPOME_PURCHASES = {
  configure: async () => ({}),
  getOfferings: async () => ({ current: { availablePackages: [...P8.map(id => pk(id, '¥800', 800)), pk('bokura_all', '¥4,000', 4000)] }, all: {} }),
  getCustomerInfo: async () => ci(),
  purchasePackage: async ({ aPackage }) => { const id = aPackage.product.identifier; window.__mockState.buys.push(id); window.__mockState.ents[id] = 1; return ci(); },
  restorePurchases: async () => ci(),
};
"""
bad, ext, errs = [], [], []
ok = True
def check(name, cond, info=""):
    global ok
    print(("OK  " if cond else "NG  ") + name, info); ok = ok and bool(cond)
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("response", lambda r: bad.append(r.url) if r.status >= 400 else None)
    pg.on("request", lambda r: ext.append(r.url) if not r.url.startswith(f"http://127.0.0.1:{PORT}") and not r.url.startswith("data:") and not r.url.startswith("blob:") else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    if VARIANT == "full":
        pg.add_init_script("if (sessionStorage.getItem('mock_owned')) {} ")
        pg.add_init_script(MOCK + "try { const s = JSON.parse(sessionStorage.getItem('mock_ents') || '{}'); Object.assign(window.__mockState.ents, s); } catch (e) {}"
                           + "setInterval(() => sessionStorage.setItem('mock_ents', JSON.stringify(window.__mockState.ents)), 200);")
    # 前の選択が屋根の球場でも、浜風に戻ること
    pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1")
    pg.evaluate("() => { localStorage.setItem('r4walk.sel', JSON.stringify({ mode: 'game', pos: 'SS', stadium: 'dome' })); }")
    pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1&stadium=dome")
    pg.wait_for_function("(window.__app && window.__app.ready) || /失敗/.test(document.getElementById('loadtxt').textContent)", timeout=240000)
    check("読み込み", pg.evaluate("() => window.__app.ready"), pg.evaluate("() => document.getElementById('loadtxt').textContent"))
    check("鍵の球場の URL でも浜風で起動", pg.evaluate("() => window.__app.ui.app.stadium") == "koshien", pg.evaluate("() => location.search"))
    pg.screenshot(path=os.path.join(SHOTS, "01_title.png"))
    # 守備の試合 → 守る所 → 設定の画面 → 球場を選ぶ画面(11/19 絵のカードの画面。決定の時に __ippomeOpen を見る)
    def to_picker():
        if pg.evaluate("() => !document.querySelector('#title').classList.contains('hide')"):
            pg.click('#modes .mode[data-mode="game"]'); time.sleep(0.5); pg.click("#posNext"); time.sleep(0.5)
        b = pg.locator("#stadiumPickBtn"); b.scroll_into_view_if_needed(); b.click(); time.sleep(0.6)
    def decide(sid):
        c = pg.locator(f'#stadiumScreen .stCard[data-id="{sid}"]'); c.scroll_into_view_if_needed(); c.click(); time.sleep(0.3)
        g = pg.locator("#stadiumScreen .stGo"); g.scroll_into_view_if_needed(); g.click(); time.sleep(0.8)
    if VARIANT == "koshien":
        # 11/20 持ち主「他の球場は使えるようにしないで」: stadiums.js のどの球場を ?stadium= と localStorage で指定しても、浜風しか読み込まれない
        import re as _re
        ids = _re.findall(r"\{ id: '([a-z0-9_]+)'", open(os.path.join(WWW, "js", "stadiums.js"), encoding="utf-8").read())
        got = {}
        for sid in list(dict.fromkeys(ids + ["shore", "grove", "canal", "dome2", "zzz"])):
            pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1")
            pg.evaluate("(sid) => { localStorage.setItem('r4walk.sel', JSON.stringify({ mode: 'game', pos: 'SS', stadium: sid })); localStorage.setItem('ippome.owned', JSON.stringify({ all: true, [sid]: true })); }", sid)
            pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1&stadium={sid}")
            pg.wait_for_function("(window.__app && window.__app.ready) || /失敗/.test(document.getElementById('loadtxt').textContent)", timeout=240000)
            got[sid] = pg.evaluate("() => window.__app.ui.app.stadium")
        check(f"どの球場を指定しても浜風しか読み込まれない({len(ids)} 球場 + 知らない名前)", all(v == "koshien" for v in got.values()), got)
        check("自由に遊べる仕組みが入っている(11/19 持ち主「入れて良い」)", pg.evaluate("() => !!window.__app.freeplay"))
        pg.evaluate("() => { localStorage.removeItem('ippome.owned'); }")
    to_picker(); pg.screenshot(path=os.path.join(SHOTS, "02_picker.png"))
    locks = pg.evaluate("() => [...document.querySelectorAll('#stadiumScreen .stCard')].map(b => [b.dataset.id, b.classList.contains('locked')])")
    print("  球場のカード", locks)
    if VARIANT == "koshien":   # iOS 1.0: 選ぶ画面は浜風のカード 1 枚だけ(鍵・「近日追加」・「無料」の札を見せない)
        check("球場のカードは浜風 1 枚だけで開いている", locks == [["koshien", False]], locks)
        check("「無料」の札が見えない", pg.evaluate("() => [...document.querySelectorAll('#stadiumScreen .stFree')].every(e => getComputedStyle(e).display === 'none')"))
        check("課金の入口が無い", pg.evaluate("() => !document.querySelector('#ippomeShop [data-buy]') && !/購入|復元/.test(document.body.innerText)"))
        decide("koshien")
    if VARIANT == "full":
        shop = pg.evaluate("() => [...document.querySelectorAll('#ippomeShop [data-buy]')].map(b => [b.dataset.buy, b.textContent])")
        print("  買う画面", shop)
        check("何も持っていない時: 選んだ球場・全部パック・ほかの 7 つ", [k for k, _ in shop][:2] == ["dome", "all"] and len(shop) == 9 and dict(shop)["all"] == "¥4,000", [k for k, _ in shop])
        pg.locator('#ippomeShop [data-buy="dome"]').click(); time.sleep(0.3)
        pg.screenshot(path=os.path.join(SHOTS, "04_bought.png"))
        for _ in range(20):
            time.sleep(1)
            try: print("  待つ", pg.url[-40:], pg.evaluate("() => [window.__app && window.__app.ready, window.__app && window.__app.ui && window.__app.ui.app.stadium, (document.getElementById('loadtxt')||{}).textContent, sessionStorage.getItem('r4walk.go')]"))
            except Exception as e: print("  待つ(読み直し中)", str(e)[:60])
            if "stadium=dome" in pg.url and pg.evaluate("() => !!(window.__app && window.__app.ready)"): break
        pg.wait_for_function("() => window.__app && window.__app.ready && window.__app.ui.app.stadium === 'dome'", timeout=240000); time.sleep(3)
        st = pg.evaluate("() => ({ stadium: window.__app.ui.app.stadium, def: !!(window.__app.defense && window.__app.defense.active) })")
        check("屋根の球場を買うと屋根の球場でそのまま始まる", st["stadium"] == "dome" and st["def"], st)
        pg.screenshot(path=os.path.join(SHOTS, "05_dome.png"))
        pg.evaluate("() => window.__app.toTitle()"); pg.evaluate("() => window.__app.ui.show && window.__app.ui.show('title')"); time.sleep(0.5)
        to_picker()
        locks = dict(pg.evaluate("() => [...document.querySelectorAll('#stadiumScreen .stCard')].map(b => [b.dataset.id, b.classList.contains('locked')])"))
        check("買った屋根の球場は鍵が外れる", locks.get("dome") is False and locks.get("park") is True, locks)
        decide("park")
        shop = pg.evaluate("() => [...document.querySelectorAll('#ippomeShop [data-buy]')].map(b => b.dataset.buy)")
        check("1 つ持っていても、残り 7 つより安いので全部パックを出す", shop[:2] == ["park", "all"] and "dome" not in shop, shop)
        pg.screenshot(path=os.path.join(SHOTS, "06_shop_after_one.png"))
        pg.evaluate("() => { localStorage.removeItem('ippome.owned'); for (const k in window.__ippomeOwned) delete window.__ippomeOwned[k]; }")
        pg.locator("#ippomeShop .ipRestore").click(); time.sleep(0.5)
        check("購入を復元", pg.evaluate("() => window.__ippomeShop.owned()").get("dome") is True, pg.evaluate("() => document.querySelector('#ippomeShop .ipMsg').textContent"))
        pg.locator('#ippomeShop [data-buy="all"]').click(); time.sleep(0.3)
        pg.wait_for_function("() => window.__app && window.__app.ready && window.__app.ui.app.stadium === 'park'", timeout=240000); time.sleep(2)
        op = pg.evaluate("() => ['ring','railside','bowl','north','roof','bay','park'].map(k => window.__ippomeOpen(k))")
        check("全部パックで、ほかの球場もすべて開く", all(op) and pg.evaluate("() => window.__app.ui.app.stadium") == "park", op)
        pg.screenshot(path=os.path.join(SHOTS, "07_park_all.png"))
        pg.evaluate("() => window.__app.toTitle()"); pg.evaluate("() => window.__app.ui.show && window.__app.ui.show('title')"); time.sleep(0.5)
        to_picker(); decide("koshien")
        pg.wait_for_function("() => window.__app && window.__app.ready && window.__app.ui.app.stadium === 'koshien'", timeout=240000); time.sleep(1)
    # 浜風の球場で守備の試合を始めて、少し進める(bot なしで時間だけ)
    if not pg.evaluate("() => !!(window.__app.defense && window.__app.defense.active)"):
        if pg.evaluate("() => document.querySelector('#title') && !document.querySelector('#title').classList.contains('hide')"):
            pg.click('#modes .mode[data-mode="game"]'); time.sleep(0.4); pg.click("#posNext"); time.sleep(0.4)
        if pg.evaluate("() => !document.querySelector('#stadiumScreen').classList.contains('hide')"):
            g = pg.locator("#stadiumScreen .stGo")
        else:
            g = pg.locator("#setGo")
        g.scroll_into_view_if_needed(); g.click()
    time.sleep(8)
    pg.screenshot(path=os.path.join(SHOTS, "08_game.png"))
    st = pg.evaluate("() => ({ mode: window.__app.state().mode, def: !!(window.__app.defense && window.__app.defense.active), stadium: window.__app.ui.app.stadium })")
    check("浜風の球場で試合が動く", st["def"] and st["stadium"] == "koshien", st)
    if VARIANT == "full":
        # 全部パックを持っている状態で、9 球場すべてが読み込めること(模型の版の取りこぼしが無いか)
        for sid in pg.evaluate("() => ['dome','park','ring','railside','bowl','north','roof','bay']"):
            pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1&stadium={sid}")
            try: pg.wait_for_function("(window.__app && window.__app.ready) || /失敗/.test(document.getElementById('loadtxt').textContent)", timeout=240000)
            except Exception: pass
            r = pg.evaluate("() => [!!(window.__app && window.__app.ready), window.__app && window.__app.ui && window.__app.ui.app.stadium, (document.getElementById('loadtxt')||{}).textContent]")
            check(f"球場 {sid} が読み込める", r[0] and r[1] == sid, r)
            if sid in ("bay", "railside"): pg.screenshot(path=os.path.join(SHOTS, f"09_{sid}.png"))
    mem = pg.evaluate("() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null")
    print("  JS のメモリ(MB)", mem)
    b.close()
check("404 なし", not bad, bad[:5]); check("外のネットに出ない", not ext, ext[:5]); check("ページのエラーなし", not errs, errs[:3])
srv.shutdown(); print("ALL OK" if ok else "NG あり")
