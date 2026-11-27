// 試験用の「自動の選手」: 球の来る所へ走り、捕ったら正しい塁(または指定の塁)を選ぶ。カバーの場面では印の所へ走る。
window.__app.noKeys = true;
window.__bot = {
  on: true, pick: 'correct',
  step(dt) {
    const a = window.__app, d = a.defense, P = d.ctx.player;
    const pl = d.play;
    let tgt = null;
    if (pl && pl.phase !== 'pre') {
      if (pl.holder === 'me' && pl.choiceOpen && (this.pick == null || this.pick === -1 || this.pick === 'none')) {
        // 撮影用: 投げずに待つ
      } else if (pl.holder === 'me' && pl.choiceOpen && pl.t - pl.caughtT < (this.react ?? 0.55)) {
        // 人と同じく、捕ってから少し(持ちかえて構える間)待ってから投げる
        a.setInput({ f: 0, r: 0, run: false }); return;
      } else if (pl.holder === 'me' && pl.choiceOpen) {
        const cb = d.correctBase(pl);
        const pick = this.pick === 'correct' ? cb[0] : this.pick === 'wrong' ? [1, 2, 3, 0].find((b) => !cb.includes(b)) : this.pick;
        d.chooseBase(pick);
      } else if (d.ball && !pl.thrown && pl.opt.fielder === d.my) {
        // 自分が走って間に合う一番早い点(打った瞬間に 1 回決めて、まっすぐ走る。straight=false で毎こま決め直す)
        const path = d.ball.path, tb = pl.t - d.ball.t0, n = path.n;
        if (this.straight !== false && this._tg && this._tg.path === path) tgt = this._tg.p;
        else for (let i = Math.floor(tb / path.dt); i < n; i += 4) {
          const x = path.pts[i * 4], y = path.pts[i * 4 + 1], z = path.pts[i * 4 + 2];
          // フェンス際(フェンスの 1 m 手前まで)は高くても(跳んで届く 3.9 m まで)狙う
          const ang = Math.atan2(x, -z) * 57.2958, nearF = Math.abs(ang) <= 45 && d.fenceInfo && d.fenceInfo(ang).dist - Math.hypot(x, z) < 1.0 && d.fenceInfo(ang).dist - Math.hypot(x, z) > 0.2;
          if (y - P.pos.y > 2.0 && !(nearF && y < 3.9)) continue;
          const need = Math.hypot(x - P.pos.x, z - P.pos.z) / 8.6;
          if (need * 1.08 + 0.12 <= i * path.dt - tb) { tgt = [x, z]; break; }
        }
        // 走って届く所が無い(飛び込む・跳ぶ・抜ける打球): 一番惜しい所(低い球で、間に合わない時間が一番少ない所)へ走る。11/20 前は道筋の終わり(止まる所)へ走っていた
        if (!tgt && this.acts) {
          const rF = Math.hypot(d.homeOf(d.my).x, d.homeOf(d.my).z), ofp = ['LF', 'CF', 'RF'].includes(d.my), evs = path.events, b1 = (evs.find((e) => e.type === 'bounce' || e.type === 'roll' || e.type === 'wall') || {}).t ?? 1e9;
          let best = 1e9;
          for (let i = Math.floor(tb / path.dt); i < n; i += 2) {
            const x = path.pts[i * 4], y = path.pts[i * 4 + 1], z = path.pts[i * 4 + 2], tt = i * path.dt;
            if (ofp && b1 < 1e9 && evs[0] && Math.hypot(evs[0].p.x, evs[0].p.z) > rF - 25 && tt > b1) break;   // 外野の飛球: 落ちた後は捕れない
            if (Math.hypot(x, z) > rF + 5 && tt > b1) break;
            if (y - P.pos.y > 1.2) continue;   // 飛び込んで届く低い球だけ(跳ぶ球は上の走って届く所の探し方で、跳べる高さまで入っている)
            const lack = Math.hypot(x - P.pos.x, z - P.pos.z) / 8.3 - (tt - tb);
            if (lack < best) { best = lack; tgt = [x, z]; }
          }
        }
        if (!tgt) { const i = n - 1; tgt = [path.pts[i * 4], path.pts[i * 4 + 2]]; }
        if (!this._tg || this._tg.path !== path) this._tg = { path, p: tgt };
        // 跳ぶ・飛び込む(this.acts が true の時だけ。0.3〜0.45 秒先に手の届く所を通る球)
        if (this.acts && !d.meAct) {
          const R = d.D.reach;
          for (let i = Math.floor(tb / path.dt); i < n && i * path.dt - tb < 0.5; i++) {
            const x = path.pts[i * 4], y = path.pts[i * 4 + 1], z = path.pts[i * 4 + 2], ahead = i * path.dt - tb;
            const dh = Math.hypot(x - P.pos.x, z - P.pos.z), hb = y - P.pos.y;
            if (ahead > 0.22 && ahead < 0.36 && dh < R && hb > 2.3 && (hb < 3.3 || (d.nearFence && d.nearFence() < 1.4 && hb < 3.95))) { d.jump(); break; }   // フェンス際は高くても跳ぶ
            const sl = 8.2 * (ahead - ahead * ahead);   // 飛び込んで体が前へ出る分(defense.js の updateAct)
            if (ahead > 0.06 && ahead < 0.32 && dh > R * 0.9 && dh < 2.9 + sl - 0.25 && hb < 1.2 && Math.random() < (this.diveP ?? 0.5)) {   // 飛び込んで届くのは体の 0.95 m 前から R+0.55 m(defense.js の myReachHit)。11/20 球の 0.06〜0.32 秒前に飛ぶ
              const dv = new d.ctx.THREE.Vector3(x - P.pos.x, 0, z - P.pos.z); d.dive(dv); break;
            }
          }
        }
      } else if (pl.coverSpot && !pl.coverDone) tgt = [pl.coverSpot.p.x, pl.coverSpot.p.z];
      else if (pl.thrown && pl.thrown.to === 'me' && d.ball) { const e = d.ball.path; const i = e.n - 1; tgt = [pl.coverSpot ? pl.coverSpot.p.x : P.pos.x, pl.coverSpot ? pl.coverSpot.p.z : P.pos.z]; }
      else if (d.ball && pl.loosePick && pl.opt.fielder === d.my) { const e = d.ball.path; tgt = [e.pts[0], e.pts[2]]; }
    }
    if (tgt) {
      const dx = tgt[0] - P.pos.x, dz = tgt[1] - P.pos.z, dist = Math.hypot(dx, dz);
      if (dist > 0.25) { P.yaw = Math.atan2(-dx, -dz); a.setInput({ f: 1, r: 0, run: dist > 1.5 }); }
      else a.setInput({ f: 0, r: 0, run: false });
    } else a.setInput({ f: 0, r: 0, run: false });
  },
  run(sec, sub = 1 / 60) {
    const a = window.__app;
    let t = 0;
    while (t < sec) { if (this.on) this.step(sub); a.step(sub, sub); t += sub; if (!a.defense.active) break; }
    return t;
  },
};
