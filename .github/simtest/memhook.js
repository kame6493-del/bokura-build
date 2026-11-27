// 記憶の測り物(ページの前に入れる): WebGL のテクスチャ・バッファ・レンダーバッファの確保を数える。canvas と ImageBitmap の生きている数と大きさも。
(() => {
  const M = window.__mem = { stk: new WeakMap(), diag: /[?&]memdiag=1/.test(location.search), where: () => { const L = (new Error().stack || '').split(String.fromCharCode(10)).slice(2).filter((l) => !/memhook|<anonymous>|createElement/.test(l)); return L.slice(0, 2).map((l) => l.replace(/^\s*at\s*/, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?v=\d+/, '')).join(' < '); }, tex: new Map(), buf: new Map(), rb: new Map(), canv: [], bmp: [], texN: 0, lost: 0 };
  const BPP = (fmt, type) => {
    const t = { 5121: 1, 5126: 4, 5131: 2, 36193: 2, 5125: 4, 5123: 2, 34042: 4, 33640: 4 }[type] || 1;   // UNSIGNED_BYTE, FLOAT, HALF_FLOAT x2, UINT, USHORT, 24_8, 2_10_10_10
    const c = { 6408: 4, 6407: 3, 6403: 1, 33319: 2, 6406: 1, 6409: 1, 6410: 2, 6402: 1, 34041: 1, 36249: 4, 33320: 2, 36244: 1 }[fmt] || 4;   // RGBA RGB RED RG ...
    return type === 34042 || type === 33640 ? 4 : t * c;
  };
  for (const P of [window.WebGL2RenderingContext && WebGL2RenderingContext.prototype, window.WebGLRenderingContext && WebGLRenderingContext.prototype]) {
    if (!P) continue;
    const unit = new WeakMap(), bound = new WeakMap(), bbuf = new WeakMap(), brb = new WeakMap();
    const B = (gl) => { let m = bound.get(gl); if (!m) bound.set(gl, (m = {})); return m; };
    const U = (gl) => unit.get(gl) || 0;
    const wrap = (name, f) => { const o = P[name]; if (!o) return; P[name] = function (...a) { try { f.call(this, a); } catch (e) { /* 数えるだけ */ } return o.apply(this, a); }; };
    wrap('activeTexture', function (a) { unit.set(this, a[0]); });
    wrap('bindTexture', function (a) { B(this)[U(this) + ':' + a[0]] = a[1]; });
    const cur = (gl, target) => { const tt = (target >= 34069 && target <= 34074) ? 34067 : target; return B(gl)[U(gl) + ':' + tt]; };
    const add = (tex, key, bytes) => { if (!tex) return; let e = M.tex.get(tex); if (!e) { e = { lv: {}, mip: 0 }; M.tex.set(tex, e); } e.lv[key] = bytes; };
    wrap('texImage2D', function (a) {
      let w, h, fmt, type;
      if (a.length >= 8) { w = a[3]; h = a[4]; fmt = a[6]; type = a[7]; } else { const s = a[5]; w = s && (s.naturalWidth || s.videoWidth || s.width); h = s && (s.naturalHeight || s.videoHeight || s.height); fmt = a[3]; type = a[4]; }
      add(cur(this, a[0]), a[0] + ':' + a[1], (w || 0) * (h || 0) * BPP(fmt, type)); const e0 = M.tex.get(cur(this, a[0])); if (e0 && a[1] === 0) e0.dim = w + 'x' + h + (a.length >= 8 ? ':raw' + type : ':' + (a[5] && a[5].constructor && a[5].constructor.name));
    });
    wrap('texImage3D', function (a) { const w = a[3], h = a[4], d = a[5]; add(cur(this, a[0]), a[0] + ':' + a[1], w * h * d * BPP(a[7], a[8])); });
    wrap('texStorage2D', function (a) { const [target, levels, ifmt, w, h] = a; const bpp = { 32856: 4, 32849: 3, 34842: 8, 34836: 16, 33326: 4, 33325: 2, 33321: 1, 33323: 2, 35907: 4, 36012: 4, 33190: 3, 35056: 4, 33189: 2, 36168: 1 }[ifmt] || 4;
      const faces = target === 34067 ? 6 : 1; add(cur(this, target), 'st', w * h * bpp * faces * (levels > 1 ? 1.333 : 1)); const e0 = M.tex.get(cur(this, target)); if (e0) e0.dim = w + 'x' + h + ':st' + ifmt + 'L' + levels + 'F' + faces; });
    wrap('texStorage3D', function (a) { const [target, levels, ifmt, w, h, d] = a; add(cur(this, target), 'st', w * h * d * 4 * (levels > 1 ? 1.333 : 1)); });
    wrap('compressedTexImage2D', function (a) { const d = a[a.length - 1]; add(cur(this, a[0]), a[0] + ':' + a[1], d && d.byteLength || 0); });
    wrap('generateMipmap', function (a) { const t = cur(this, a[0]); const e = t && M.tex.get(t); if (e) e.mip = 1; });
    wrap('deleteTexture', function (a) { M.tex.delete(a[0]); });
    wrap('bindBuffer', function (a) { let m = bbuf.get(this); if (!m) bbuf.set(this, (m = {})); m[a[0]] = a[1]; });
    wrap('bufferData', function (a) { const m = bbuf.get(this) || {}; const b = m[a[0]]; if (!b) return; const s = typeof a[1] === 'number' ? a[1] : (a[1] && a[1].byteLength) || 0; M.buf.set(b, s); });
    wrap('deleteBuffer', function (a) { M.buf.delete(a[0]); });
    wrap('bindRenderbuffer', function (a) { brb.set(this, a[1]); });
    wrap('renderbufferStorage', function (a) { const r = brb.get(this); if (r) M.rb.set(r, a[2] * a[3] * 4); });
    wrap('renderbufferStorageMultisample', function (a) { const r = brb.get(this); if (r) M.rb.set(r, a[3] * a[4] * 4 * Math.max(1, a[1])); });
    wrap('deleteRenderbuffer', function (a) { M.rb.delete(a[0]); });
  }
  // canvas と ImageBitmap(生きている物だけ。WeakRef)
  const oc = Document.prototype.createElement;
  Document.prototype.createElement = function (n, ...r) { const e = oc.call(this, n, ...r); if (String(n).toLowerCase() === 'canvas') { M.canv.push(new WeakRef(e)); if (M.diag) M.stk.set(e, M.where()); } return e; };
  if (window.OffscreenCanvas) { const O = window.OffscreenCanvas; window.OffscreenCanvas = function (w, h) { const e = new O(w, h); M.canv.push(new WeakRef(e)); return e; }; window.OffscreenCanvas.prototype = O.prototype; }
  if (window.createImageBitmap) { const cb = window.createImageBitmap; window.createImageBitmap = function (...a) { const w = M.diag ? M.where() : ''; return cb.apply(this, a).then((b) => { M.bmp.push(new WeakRef(b)); if (M.diag) M.stk.set(b, w); return b; }); }; }
  M.aud = [];
  for (const AC of [window.AudioContext, window.webkitAudioContext, window.OfflineAudioContext]) { if (!AC || !AC.prototype.decodeAudioData) continue; const od = AC.prototype.decodeAudioData;
    AC.prototype.decodeAudioData = function (data, ok, ng) { const w = M.diag ? M.where() : ''; if (ok) { const ok0 = ok; ok = (b) => { if (M.diag) M.stk.set(b, w + ' #' + (data && data.byteLength)); ok0(b); }; } const p = od.call(this, data, ok && ((b) => { M.aud.push(new WeakRef(b)); ok(b); }), ng); if (p && p.then) return p.then((b) => { if (b && !M.aud.some((r) => r.deref() === b)) M.aud.push(new WeakRef(b)); return b; }); return p; }; }
  addEventListener('webglcontextlost', () => { M.lost++; }, true);
  M.groups = () => { const g = {}; const addg = (kind, o, bytes) => { const k = kind + ' ' + (M.stk.get(o) || '?'); const e = g[k] || (g[k] = [0, 0]); e[0] += bytes; e[1]++; };
    for (const r of M.canv) { const c = r.deref(); if (c && c.width) addg('canvas', c, c.width * c.height * 4); }
    for (const r of M.bmp) { const b = r.deref(); if (b && b.width) addg('bitmap', b, b.width * b.height * 4); }
    for (const r of M.aud) { const b = r.deref(); if (b) addg('audio', b, b.length * b.numberOfChannels * 4); }
    return Object.entries(g).map(([k, v]) => [Math.round(v[0] / 1048576 * 10) / 10, v[1], k]).sort((a, b) => b[0] - a[0]).slice(0, 40); };
  M.dims = () => { const g = {}; for (const [, e] of M.tex) { let s = 0; for (const k in e.lv) s += e.lv[k]; if (e.mip && !('st' in e.lv)) s *= 1.333; const k = e.dim || '?'; const x = g[k] || (g[k] = [0, 0]); x[0] += s; x[1]++; } return Object.entries(g).map(([k, v]) => [Math.round(v[0] / 1048576 * 10) / 10, v[1], k]).sort((a, b) => b[0] - a[0]).slice(0, 25); };
  M.sum = () => {
    let tex = 0, n = 0, big = [];
    for (const [, e] of M.tex) { let s = 0; for (const k in e.lv) s += e.lv[k]; if (e.mip && !('st' in e.lv)) s *= 1.333; tex += s; n++; big.push(s); }
    let buf = 0; for (const [, s] of M.buf) buf += s;
    let rb = 0; for (const [, s] of M.rb) rb += s;
    let cv = 0, cvn = 0; M.canv = M.canv.filter((r) => { const c = r.deref(); if (!c) return false; const s = (c.width || 0) * (c.height || 0) * 4; if (s > 0) { cv += s; cvn++; } return true; });
    let bm = 0, bmn = 0; M.bmp = M.bmp.filter((r) => { const b = r.deref(); if (!b) return false; if (b.width) { bm += b.width * b.height * 4; bmn++; } return true; });
    let au = 0, aun = 0; M.aud = M.aud.filter((r) => { const b = r.deref(); if (!b) return false; au += b.length * b.numberOfChannels * 4; aun++; return true; });
    big.sort((a, b) => b - a);
    const MB = (x) => Math.round(x / 1048576 * 10) / 10;
    return { texMB: MB(tex), texN: n, tex4MBplus: big.filter((x) => x >= 4 * 1048576).length, top5MB: big.slice(0, 5).map(MB), bufMB: MB(buf), bufN: M.buf.size, rbMB: MB(rb), canvasMB: MB(cv), canvasN: cvn, bitmapMB: MB(bm), bitmapN: bmn, audioMB: MB(au), audioN: aun, lost: M.lost };
  };
})();
