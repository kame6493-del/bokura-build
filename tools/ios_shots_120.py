"""iOS 1.2.0 の App Store の写真の案(新しい遊び方が分かる物)。iOS の www から撮る。iPhone 6.9 インチの横 2868x1320(956x440 の 3 倍)。
値段・持っているお金は ?noprice=1 で出さない。課金の球場は撮らない(浜風だけ)。文字は画面の物だけで、上に重ねない。
python -I tools/ios_shots_120.py [career|stand|dive|watch|game] → Downloads/bokura_app_2026-11-18/store/ios/1.2.0/shots_raw/
借りた物: tools/ios_shots.py(1.0 の写真)・ゲームの tools/careertest.py・standcatch_1125.py。"""
import functools, http.server, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE); WWW = os.path.join(APP, "www")
OUT = r"C:\Users\yuichi1\Downloads\bokura_app_2026-11-18\store\ios\1.2.0\shots_raw"; os.makedirs(OUT, exist_ok=True)
BOT = open(r"C:\Users\yuichi1\Downloads\球場_歩く_R4_2026-11-17\tools\bot.js", encoding="utf-8").read()
T = {".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".wasm": "application/wasm",
     ".mp3": "audio/mpeg", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ttf": "font/ttf", ".woff2": "font/woff2", ".html": "text/html; charset=utf-8", ".md": "text/plain; charset=utf-8", ".bin": "application/octet-stream"}
class H(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path): return T.get(os.path.splitext(path)[1].lower(), "application/octet-stream")
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=WWW)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ONLY = sys.argv[1:]
want = lambda k: not ONLY or k in ONLY
def ev(pg, js): return pg.evaluate("() => { const a = window.__app; " + js + " }")
def run_until(pg, cond, maxsec=20): ev(pg, f"let t=0; while(!({cond}) && t < {maxsec}) t += window.__bot.run(1/60);")
LOOK = "const d=a.defense, s=a.state(); if (d.ballPos) { const dx=d.ballPos.x-s.x, dz=d.ballPos.z-s.z, dy=d.ballPos.y-(s.y+1.6); a.look(Math.atan2(-dx,-dz), Math.atan2(dy, Math.hypot(dx,dz))); }"
CAREER = """localStorage.setItem('r4walk.defTut', 'true');
  const C = window.__career; C.reset(); C.setName('ハマカゼ'); C.setNum(6); const D = C.data; D.pos = 'SS'; D.stage = 1; D.stageGames = [6, 4, 0];
  D.ab = { arm: 64, field: 71, sure: 58 }; D.xp = { arm: 3, field: 6, sure: 2 }; D.pass = [[true, false, true, true], [true, false, true], []]; D.best = 'S';
  D.tot = { games: 10, po: 22, a: 31, e: 1, uzr: 4.6, wins: 6 };
  D.hist = [['B', 0.4, 2, 3, 0], ['A', 1.2, 3, 4, 0], ['S', 2.1, 2, 5, 0], ['C', -0.6, 1, 2, 1], ['A', 0.9, 3, 3, 0]].map(([rank, uzr, po, a, e], i) => ({ stage: i < 2 ? 0 : 1, pos: 'SS', po, a, e, uzr, rank, won: true, t: Date.now() }));
  C.save();"""
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    def page(time_="day", q="std", extra=""):
        ctx = b.new_context(viewport={"width": 956, "height": 440}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.goto(f"http://127.0.0.1:{PORT}/index.html?mute=1&noprice=1&q={q}&time={time_}&seed=9{extra}")
        pg.wait_for_function("window.__app && window.__app.ready", timeout=240000)
        pg.add_script_tag(content=BOT); ev(pg, "a.manual = true;")
        return ctx, pg
    def shot(pg, name, render=True):
        if render: ev(pg, "a.render(2);")
        pg.screenshot(path=os.path.join(OUT, name + ".png")); print("shot", name, flush=True)
    if want("career"):
        ctx, pg = page()
        ev(pg, CAREER)
        ev(pg, "a.toTitle(); a.ui.show('title', true);"); time.sleep(2.5)
        ev(pg, "window.__career.ui.openHub();"); time.sleep(0.6)
        shot(pg, "c1_career_hub", render=False)
        ev(pg, "window.__career.ui.openCard();"); time.sleep(0.6)
        shot(pg, "c2_player_card", render=False)
        ev(pg, "document.getElementById('carCard').scrollTop = 99999;"); time.sleep(0.3)
        shot(pg, "c2_player_card_b", render=False)
        # 試合の終わり(社会人 → プロへ昇格)
        ev(pg, """const C = window.__career; C.ui.closeCard(); C.data.stage = 1; C.data.stageGames[1] = 5; C.data.pass[1] = [true, false, true];
          C.game = { po: 4, a: 5, e: 0, uzr: 1.9, chances: 7, xp: { arm: 0, field: 0, sure: 0 }, xpPlay: { arm: 0, field: 0, sure: 0 }, ups: { arm: 2, field: 3, sure: 2 }, ab0: { ...C.data.ab }, plays: 10, stage: 1, pos: 'SS' };
          C.onResult({ kind: 'game', stopped: false, ev: { n: 7, rank: 'A', score: 88 }, g: { score: { us: 5, them: 3 } } });""")
        time.sleep(3.2)
        shot(pg, "c3_career_promo", render=False)
        ctx.close()
    if want("dive"):
        # ノックで「飛び込む」打球だけを出し、自動の選手(飛び込みあり)が飛び込んだ 0.3 秒後を撮る(ゲームの tools/_dive_1125.py と同じ出し方)
        ctx, pg = page()
        ev(pg, "localStorage.setItem('r4walk.defTut','true'); a.toTitle(); a.setView('3p'); a.defense.begin({mode:'knock', pos:'SS', count:12, diff:'std'}); const d=a.defense; const o=Object.getPrototypeOf(d).varietyBall.bind(d); d.varietyBall=(c)=>o(c,'dive');")
        n = 0
        for step in range(60 * 200):
            r = ev(pg, "const d=a.defense; window.__bot.run(1/60); const A=d.meAct; return {active: d.active, dive: A && A.kind==='dive' ? A.t : null};")
            if r["dive"] is not None and 0.28 <= r["dive"] < 0.30 + 1/60:
                shot(pg, f"d1_dive_{n}"); n += 1
                if n >= 3: break
            if not r["active"]: break
        print("飛び込み", n)
        ctx.close()
    if want("game"):
        ctx, pg = page()
        ev(pg, "a.toTitle(); a.ui.show('title', true);")
        ev(pg, """a.startMode({ mode: 'game', pos: 'CF', count: 10, diff: 'easy', time: 'day', view: '1p' }); const d = a.defense; d.g.inning = 7; d.g.outs = 1; d.g.bases = [true, false, false]; d.layRunners(); d.wait = 99;
          d.startPlay({ fielder: 'CF', L: 0.6, by: 'bat' });""")
        run_until(pg, "a.defense.play && a.defense.play.phase==='live' && a.defense.play.t > a.defense.play.contactT + 1.2")
        ev(pg, LOOK); shot(pg, "g1_cf_1p")
        ctx.close()
    if want("stand"):
        ctx, pg = page(extra="")
        ev(pg, "a.manual = false; a.toTitle(); a.ui.show('title', true);"); time.sleep(1)
        ev(pg, "const S = window.__standCatch; S.openPick();"); time.sleep(1.2)
        shot(pg, "s0_stand_pick", render=False)
        ev(pg, "const S = window.__standCatch; const z = S.zones.filter((z) => z.ok).map((z) => z.k); S.begin(z.includes('1b') ? '1b' : z[0]);")
        pg.wait_for_function("() => !document.getElementById('loadScreen') || document.getElementById('loadScreen').classList.contains('hide')", timeout=120000)
        BOTS = """window.__sbot = setInterval(() => { const a = window.__app; const S = window.__standCatch, C = S && S.cur, P = a.player; if (!C || C.t == null || C.caught || C.missed) return;
          const T = C.plan.T, dx = T.x - P.pos.x, dz = T.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 0.35) { a.setInput({ f: 0, r: 0, run: false }); return; }
          P.yaw = Math.atan2(-dx, -dz); a.setInput({ f: Math.min(1, d / 1.2), r: 0, run: d > 1.5 }); }, 50);"""
        pg.evaluate("() => { " + BOTS + " }")
        got = 0
        for _ in range(400):
            time.sleep(0.1)
            r = pg.evaluate("() => { const S = window.__standCatch, C = S && S.cur; if (!C || C.t == null || C.caught || C.missed) return null; return { t: C.t, T: C.plan && C.plan.tHit } }")
            if r and r.get("T") and r["t"] > r["T"] * 0.6:
                # 打球の方を見る
                pg.evaluate("() => { const a = window.__app, S = window.__standCatch, C = S.cur, T = C.plan.T, P = a.player; const dx = T.x - P.pos.x, dz = T.z - P.pos.z; a.look && a.look(Math.atan2(-dx, -dz), 0.45); }")
                time.sleep(0.15)
                shot(pg, f"s1_stand_{got}", render=False); got += 1
                time.sleep(4)
                if got >= 2: break
        print("スタンド", got)
        ctx.close()
    if want("watch"):
        ctx, pg = page()
        ev(pg, "a.manual = false;")
        pg.click('#modes .mode[data-mode="watch"]'); time.sleep(0.5)
        g = pg.locator("#setGo"); g.scroll_into_view_if_needed(); g.click(); time.sleep(10)
        shot(pg, "w1_watch_outside", render=False)
        ctx.close()
    b.close()
srv.shutdown()
