"""www(アプリの中身)を PC とスマホ相当で開き、浜風の守備の試合・ノック・観戦・歩くを 1 回ずつ通す。
コンソールの赤・404・止まり(進まない)が無いこと。画面を撮る(作りかけの機能の跡が無いかを目で見る)。
使い方: python -I tools/smoke_app.py   → check_shots/smoke/"""
import functools, http.server, json, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE); WWW = os.path.join(APP, "www")
SHOTS = os.path.join(APP, "check_shots", "smoke"); os.makedirs(SHOTS, exist_ok=True)
T = {".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg",
     ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ttf": "font/ttf", ".html": "text/html; charset=utf-8", ".md": "text/plain; charset=utf-8", ".bin": "application/octet-stream"}
class H(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path): return T.get(os.path.splitext(path)[1].lower(), "application/octet-stream")
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=WWW)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond, info=""):
    global ok
    print(("OK  " if cond else "NG  ") + name, info, flush=True); ok = ok and bool(cond)
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    for lab, kw in [("pc", dict(viewport={"width": 1280, "height": 720})), ("sp", dict(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True))]:
        ctx = b.new_context(**kw); pg = ctx.new_page(); bad, errs = [], []
        pg.on("response", lambda r: bad.append(r.url) if r.status >= 400 else None)
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.on("requestfailed", lambda r: print("   読めなかった", r.url[:160], r.failure))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1")
        pg.wait_for_function("(window.__app && window.__app.ready) || /失敗/.test(document.getElementById('loadtxt').textContent)", timeout=240000)
        check(f"{lab} 読み込み", pg.evaluate("() => window.__app.ready"))
        pg.evaluate("() => window.__app.start && window.__app.start()"); time.sleep(1)
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_0title.jpg"), type="jpeg", quality=75)
        # 守備の試合: 15 秒で打席が進む
        pg.evaluate("() => { window.__app.ui.hideAll(); window.__app.startMode({ mode: 'game', pos: 'SS', count: 10, diff: 'easy', time: 'day', view: '1p' }); }")
        g0 = pg.evaluate("() => window.__app.defense.g.pa + window.__app.defense.g.outs * 0"); time.sleep(20)
        g1 = pg.evaluate("() => ({ pa: window.__app.defense.g.pa, active: window.__app.defense.active, inn: window.__app.defense.g.inning, plays: (window.__app.defense.stats.ev.pts || []).length })")
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_1game.jpg"), type="jpeg", quality=75)
        check(f"{lab} 守備の試合が進む", g1["active"] and (g1["pa"] > g0 or g1["inn"] > 1), g1)
        # ノック
        pg.evaluate("() => { window.__app.toTitle(); window.__app.ui.hideAll(); window.__app.startMode({ mode: 'knock', pos: 'SS', count: 10, diff: 'easy', time: 'night', view: '1p' }); }")
        time.sleep(20)
        k = pg.evaluate("() => ({ n: window.__app.defense.knock.n, active: window.__app.defense.active, phase: window.__app.defense.play && window.__app.defense.play.phase })")
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_2knock.jpg"), type="jpeg", quality=75)
        check(f"{lab} ノックが進む(打球が飛んでいる・本数が進む)", k["active"] and (k["n"] >= 1 or k["phase"] in ("live", "steal")), k)
        # 観戦して歩く
        pg.evaluate("() => { window.__app.toTitle(); window.__app.ui.hideAll(); window.__app.startMode({ mode: 'watch', time: 'day', view: '1p' }); }")
        p0 = pg.evaluate("() => window.__watch.summary().stats.pitches"); time.sleep(25)
        p1 = pg.evaluate("() => window.__watch.summary().stats.pitches")
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_3watch.jpg"), type="jpeg", quality=75)
        check(f"{lab} 観戦が進む", p1 > p0, [p0, p1])
        # 球場を歩く
        pg.evaluate("() => { window.__app.toTitle(); window.__app.ui.hideAll(); window.__app.startMode({ mode: 'walk', time: 'night', view: '1p' }); }")
        s0 = pg.evaluate("() => window.__app.state()")
        pg.mouse.click(640 if lab == "pc" else 420, 200); pg.keyboard.down("KeyW"); time.sleep(3); pg.keyboard.up("KeyW")
        s1 = pg.evaluate("() => window.__app.state()")
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_4walk.jpg"), type="jpeg", quality=75)
        check(f"{lab} 歩ける", abs(s1["x"] - s0["x"]) + abs(s1["z"] - s0["z"]) > 1, [round(s1["x"] - s0["x"], 1), round(s1["z"] - s0["z"], 1)])
        pg.evaluate("() => window.__app.ui.pause && window.__app.ui.pause()"); time.sleep(0.8)
        pg.screenshot(path=os.path.join(SHOTS, f"{lab}_5pause.jpg"), type="jpeg", quality=75)
        check(f"{lab} 404 なし", not bad, bad[:5]); check(f"{lab} コンソールの赤なし", not errs, errs[:5])
        check(f"{lab} 自由に遊べる仕組みが入っている", pg.evaluate("() => !!window.__app.freeplay"))
        ctx.close()
    b.close()
srv.shutdown(); print("ALL OK" if ok else "NG あり")
