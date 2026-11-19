"""App Store の写真を iOS の www(浜風だけ)から撮る。iPhone 6.9 インチの横 2868x1320(956x440 の 3 倍)。
値段・持っているお金は ?noprice=1 で出さない。python -I tools/ios_shots.py → store_shots_ios/
借りた物: bokura_app_2026-11-18/tools/store_shots.py(守備の場面)・ゲームの tools/_intrshots.py(乱入の先回り)。"""
import functools, http.server, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE); WWW = os.path.join(APP, "www")
OUT = os.path.join(APP, "store_shots_ios"); os.makedirs(OUT, exist_ok=True)
BOT = open(r"C:\Users\yuichi1\Downloads\球場_歩く_R4_2026-11-17\tools\bot.js", encoding="utf-8").read()
T = {".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".wasm": "application/wasm",
     ".mp3": "audio/mpeg", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ttf": "font/ttf", ".html": "text/html; charset=utf-8", ".md": "text/plain; charset=utf-8", ".bin": "application/octet-stream"}
class H(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path): return T.get(os.path.splitext(path)[1].lower(), "application/octet-stream")
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=WWW)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ONLY = sys.argv[1:]
def ev(pg, js): return pg.evaluate("() => { const a = window.__app; " + js + " }")
def run_until(pg, cond, maxsec=20): ev(pg, f"let t=0; while(!({cond}) && t < {maxsec}) t += window.__bot.run(1/60);")
LOOK = "const d=a.defense, s=a.state(); if (d.ballPos) { const dx=d.ballPos.x-s.x, dz=d.ballPos.z-s.z, dy=d.ballPos.y-(s.y+1.6); a.look(Math.atan2(-dx,-dz), Math.atan2(dy, Math.hypot(dx,dz))); }"
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    def page(time_="day", q="std"):
        ctx = b.new_context(viewport={"width": 956, "height": 440}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1&noprice=1&q={q}&time={time_}&seed=9")
        pg.wait_for_function("window.__app && window.__app.ready", timeout=240000)
        pg.add_script_tag(content=BOT); ev(pg, "a.manual = true;")
        return ctx, pg
    def shot(pg, name):
        ev(pg, "a.render(2);"); pg.screenshot(path=os.path.join(OUT, name + ".png")); print("shot", name, flush=True)
    def go(pg, pos, view, mode="game"):
        ev(pg, "a.toTitle(); a.ui.show('title', true);")
        pg.evaluate(f"() => {{ const u = window.__app.ui; u.sel.view = '{view}'; u.sel.pos = '{pos}'; }}")
        pg.click(f'#modes .mode[data-mode="{mode}"]'); time.sleep(0.3)
        pg.click(f'#field .posbtn[data-pos="{pos}"]'); pg.click("#posNext"); time.sleep(0.3)
        g = pg.locator("#setGo"); g.scroll_into_view_if_needed(); g.click(); time.sleep(0.5)
    def game(pg, pos, view, name, L=0.25, bases="[true,false,false]", look=True, after=0.5, throw=False):
        go(pg, pos, view)
        ev(pg, f"""const d=a.defense; d.g.inning=7; d.g.outs=1; d.g.bases={bases}; d.layRunners(); d.wait=99;
          d.startPlay({{fielder:'{pos}', L:{L}, by:'bat'}});""")
        run_until(pg, f"a.defense.play && a.defense.play.phase==='live' && a.defense.play.t > a.defense.play.contactT + {after}")
        if look: ev(pg, LOOK)
        shot(pg, name)
        if throw:
            run_until(pg, "a.defense.play && a.defense.play.choiceOpen", 12); shot(pg, name + "_throw")
        ev(pg, "a.defense.stop(true);")
    want = lambda k: not ONLY or k in ONLY
    ctx, pg = page()
    shot(pg, "00_title")
    if want("game"):
        game(pg, "SS", "1p", "10_ss_1p", throw=True)
        game(pg, "CF", "1p", "11_cf_1p", L=0.6, after=1.2)
        game(pg, "2B", "3p", "12_2b_3p", after=0.4)
    if want("watch"):
        # 観戦は画面のボタンから(人と同じ道)。球場の外のチケット売り場から始まる
        ctx.close(); ctx, pg = page(); ev(pg, "a.manual = false;")
        pg.click('#modes .mode[data-mode="watch"]'); time.sleep(0.5)
        g = pg.locator("#setGo"); g.scroll_into_view_if_needed(); g.click(); time.sleep(8)
        shot(pg, "20_watch_outside")
        # 試合の途中でグラウンドに降りる: 遊撃の後ろに立って本塁の方を見る(試合は止まらない)
        for k, (x, z) in enumerate([(-7, -30), (9, -27)]):
            ev(pg, f"a.place({x}, 0.2, {z}, Math.atan2({x}, {z}), 0.02); a.step(0.2);")
            r = ev(pg, """const d = a.defense; for (let i = 0; i < 60 * 40; i++) { const pl = d.play; if (pl && pl.batted && pl.phase === 'live' && pl.t > pl.contactT + 0.25) return 'hit'; a.step(1 / 60); } return null;""")
            print("降りた", k, r); shot(pg, f"21_watch_onfield_{k}")
    ctx.close()
    if want("night"):
        ctx, pg = page("night")
        game(pg, "SS", "3p", "30_night_ss_3p", after=0.4)
        game(pg, "RF", "1p", "31_night_rf_1p", L=0.6, after=1.2)
        ctx.close()
    b.close()
srv.shutdown()
