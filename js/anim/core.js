/*
 * 格物 SolidLab — animation core (Claude).
 * A "lab" = one canvas + parameter sliders + caption, driven by a spec registered with SolidLabs.define(id, spec).
 *
 * spec = {
 *   params:  [{ k, zh, en, min, max, step, def, unit, log, fmt }]       // sliders (log: slider moves in log10 space)
 *   choices: [{ k, zh, en, opts: [[value, zh, en], ...], def }]          // segmented buttons
 *   height:  CSS px (default 460)
 *   init(S, P)            // once, and on restart: create particles etc. in state S
 *   model(P)              // pure: recomputed only when params change → M (use SolidPhys here)
 *   step(S, dt, P, M)     // advance animation state (dt in s, already multiplied by speed)
 *   draw(g, S, P, M)      // draw a frame; g = drawing helper (see makeG)
 *   caption(P, M, S)      // → [zh, en] current explanation line
 * }
 */
(function (root) {
  const LABS = {};
  let LANG = 'zh';
  const tr = (zh, en) => (LANG === 'en' ? en : zh);

  /* ───────── palette (dark theme, matches FabPath) ───────── */
  const COL = {
    bg: '#0f141b', panel: '#151c25', grid: '#253141', axis: '#7f8ea3', text: '#d7e0ea', dim: '#8796a8',
    ec: '#5fb3ff', ev: '#ff7b72', ef: '#ffd166', efn: '#7ee0ff', efp: '#ffa3c4', ei: '#8b949e',
    e: '#4ea8ff', h: '#ff6b6b', donor: '#6fd08c', acceptor: '#f2a65a', photon: '#ffe066',
    n: '#2b4a6f', p: '#6f2b35', i: '#3a3f4a', dep: 'rgba(255,255,255,0.05)', metal: '#9aa4b1', ox: '#c7a46b',
    si: '#3b4757', field: '#c792ea', a1: '#7ee787', a2: '#d2a8ff', a3: '#ffa657', a4: '#79c0ff',
  };

  /* ───────── number formatting ───────── */
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v, d) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    let e = Math.floor(Math.log10(Math.abs(v)));
    if (e >= -2 && e <= 3) return (+v.toPrecision(d || 3)).toString();
    let m = v / Math.pow(10, e);
    const dig = d == null ? 1 : Math.max(0, d - 2);
    if (Math.abs(+m.toFixed(dig)) >= 10) { e += 1; m /= 10; }
    return (Math.abs(m - 1) < 1e-9 ? '' : m.toFixed(d == null ? 1 : Math.max(0, d - 2)) + '×') + '10' + String(e).split('').map((c) => SUP[c]).join('');
  }
  function eng(v, unit, d) {           // 3.2e-5 'A' → '32 µA'
    if (!isFinite(v)) return '—';
    if (v === 0) return '0 ' + unit;
    const P = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']];
    const a = Math.abs(v);
    for (const [f, s] of P) if (a >= f * 0.9995) return (+(v / f).toPrecision(d || 3)) + ' ' + s + unit;
    return sci(v, d) + ' ' + unit;
  }
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* deterministic PRNG so restarts look the same */
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function gauss(R) { const u = Math.max(1e-9, R()), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /* ───────── drawing helper ───────── */
  function makeG(ctx, w, h, t) {
    const g = { ctx, w, h, t, COL, tr, sci, eng };
    g.font = (px, weight) => { ctx.font = `${weight || ''} ${px}px "Segoe UI", "Microsoft YaHei", system-ui, sans-serif`; };
    g.clear = () => { ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, w, h); };
    g.text = (s, x, y, o) => {
      o = o || {}; g.font(o.size || 12, o.bold ? '600' : '');
      ctx.fillStyle = o.color || COL.text; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'middle';
      if (o.bg) { const m = ctx.measureText(s), pw = m.width + 6, ph = (o.size || 12) + 4;
        const x0 = o.align === 'center' ? x - pw / 2 : o.align === 'right' ? x - pw + 3 : x - 3;
        ctx.fillStyle = o.bg; ctx.fillRect(x0, y - ph / 2, pw, ph); ctx.fillStyle = o.color || COL.text; }
      if (o.maxW && ctx.measureText(s).width > o.maxW) {   // wrap (words, or single CJK characters)
        const tok = String(s).match(/[⺀-鿿＀-￯]|[^\s⺀-鿿＀-￯]+\s*|\s+/g) || [];
        const lines = []; let cur = '';
        tok.forEach((t) => { if (cur && ctx.measureText(cur + t).width > o.maxW) { lines.push(cur.trimEnd()); cur = t.trimStart(); } else cur += t; });
        if (cur) lines.push(cur);
        const lh = (o.size || 12) * 1.3; lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lh)); return lines.length;
      }
      ctx.fillText(s, x, y);
      if (o.bar) {   // overline (complement / inverted signal); fonts render the combining U+0305 unreliably
        const wd = ctx.measureText(s).width, x0 = ctx.textAlign === 'center' ? x - wd / 2 : ctx.textAlign === 'right' ? x - wd : x;
        const sz = o.size || 12, yt = ctx.textBaseline === 'middle' ? y - sz * 0.55 : ctx.textBaseline === 'top' ? y - 1 : ctx.textBaseline === 'bottom' ? y - sz * 1.05 : y - sz * 0.85;
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0, yt); ctx.lineTo(x0 + wd, yt); ctx.stroke();
      }
      return 1;
    };
    g.line = (x1, y1, x2, y2, c, lw, dash) => {
      ctx.strokeStyle = c || COL.axis; ctx.lineWidth = lw || 1; ctx.setLineDash(dash || []);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
    };
    g.rect = (x, y, rw, rh, fill, stroke) => {
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, rw, rh); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, rw - 1, rh - 1); }
    };
    g.arrow = (x1, y1, x2, y2, c, lw, head) => {
      const a = Math.atan2(y2 - y1, x2 - x1), hd = head || 7;
      g.line(x1, y1, x2, y2, c, lw || 1.5);
      ctx.fillStyle = c || COL.axis; ctx.beginPath(); ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - hd * Math.cos(a - 0.4), y2 - hd * Math.sin(a - 0.4));
      ctx.lineTo(x2 - hd * Math.cos(a + 0.4), y2 - hd * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
    };
    g.panel = (x, y, pw, ph, title) => {
      ctx.fillStyle = COL.panel; ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = '#222d3a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);
      if (title) {   // shrink to fit the panel, then ellipsize — never spill into the neighbour
        const room = pw - 16; let sz = 12; g.font(sz, '600');
        while (sz > 9.5 && ctx.measureText(title).width > room) { sz -= 0.5; g.font(sz, '600'); }
        let t = String(title); if (ctx.measureText(t).width > room) { while (t.length > 1 && ctx.measureText(t + '…').width > room) t = t.slice(0, -1); t += '…'; }
        g.text(t, x + 8, y + 11, { size: sz, color: COL.dim, bold: true });
      }
      return { x, y, w: pw, h: ph };
    };
    /* carriers: electron = filled blue with '−', hole = hollow red with '+' */
    g.electron = (x, y, r, alpha) => {
      r = r || 4; ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.fillStyle = COL.e; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (r >= 4) { ctx.strokeStyle = '#0b1a2b'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x + r * 0.5, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
    };
    g.hole = (x, y, r, alpha) => {
      r = r || 4; ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.strokeStyle = COL.h; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
      if (r >= 4) { ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x + r * 0.5, y); ctx.moveTo(x, y - r * 0.5); ctx.lineTo(x, y + r * 0.5); ctx.stroke(); }
      ctx.globalAlpha = 1;
    };
    g.ion = (x, y, sign, r) => {        // fixed ionised dopant: donor ⊕ (green), acceptor ⊖ (orange)
      r = r || 5; const c = sign > 0 ? COL.donor : COL.acceptor;
      ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x + r * 0.55, y);
      if (sign > 0) { ctx.moveTo(x, y - r * 0.55); ctx.lineTo(x, y + r * 0.55); }
      ctx.stroke();
    };
    g.photon = (x1, y1, x2, y2, phase, c) => {   // wavy arrow
      const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1);
      ctx.save(); ctx.translate(x1, y1); ctx.rotate(a);
      ctx.strokeStyle = c || COL.photon; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let s = 0; s <= L - 6; s += 1) { const yy = 4 * Math.sin(s * 0.45 - (phase || 0)); s ? ctx.lineTo(s, yy) : ctx.moveTo(s, yy); }
      ctx.stroke(); ctx.fillStyle = c || COL.photon; ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L - 7, -4); ctx.lineTo(L - 7, 4); ctx.fill();
      ctx.restore();
    };
    g.legend = (x, y, items, maxW) => {       // items: [[color, label, 'line'|'dot'|'dash']]; wraps to new rows past maxW
      g.font(11); let cx = x; const right = x + (maxW || (w - 8 - x));
      for (const [c, s, kind] of items) {
        g.font(11); if (cx > x && cx + 18 + ctx.measureText(s).width > right) { cx = x; y += 15; }
        if (kind === 'dot') { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx + 5, y, 4, 0, 7); ctx.fill(); }
        else g.line(cx, y, cx + 14, y, c, 2, kind === 'dash' ? [4, 3] : null);
        g.text(s, cx + 18, y, { size: 11, color: COL.dim });
        cx += 26 + ctx.measureText(s).width;
      }
    };
    g.plot = (r, o) => makePlot(g, r, o);
    return g;
  }

  /* ───────── plots ───────── */
  function nice(span, n) {
    const raw = span / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function makePlot(g, r, o) {
    const ctx = g.ctx, m = Object.assign({ l: 48, r: 10, t: 22, b: 30 }, o.margin || {});
    const X0 = r.x + m.l, X1 = r.x + r.w - m.r, Y0 = r.y + r.h - m.b, Y1 = r.y + m.t;
    const lx = !!o.logx, ly = !!o.logy;
    let [xa, xb] = o.x, [ya, yb] = o.y;
    const fx = (v) => (lx ? Math.log10(Math.max(v, 1e-300)) : v), fy = (v) => (ly ? Math.log10(Math.max(v, 1e-300)) : v);
    const xA = fx(xa), xB = fx(xb), yA = fy(ya), yB = fy(yb);
    const P = {
      r, X0, X1, Y0, Y1,
      sx: (v) => X0 + ((fx(v) - xA) / (xB - xA)) * (X1 - X0),
      sy: (v) => Y0 - ((fy(v) - yA) / (yB - yA)) * (Y0 - Y1),
      ix: (px) => { const u = xA + ((px - X0) / (X1 - X0)) * (xB - xA); return lx ? Math.pow(10, u) : u; },
    };
    if (o.panel !== false) g.panel(r.x, r.y, r.w, r.h, o.title);
    // grid + ticks
    g.font(10); ctx.textBaseline = 'top';
    const ticks = (a, b, log, n) => {
      const out = [];
      if (log) { for (let e = Math.ceil(a); e <= Math.floor(b) + 1e-9; e += Math.max(1, Math.round((b - a) / n))) out.push(Math.pow(10, e)); return out; }
      const st = nice(b - a, n); for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-6; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
      return out;
    };
    const tf = o.tickFmt || ((v, log) => (log ? sci(v, 1) : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? sci(v, 2) : +v.toPrecision(4) + ''));
    if (o.xticks !== false) for (const v of ticks(xA, xB, lx, o.nx || 5)) {
      const px = P.sx(v); g.line(px, Y0, px, Y1, COL.grid, 1);
      g.text(tf(v, lx), px, Y0 + 4, { size: 10, color: COL.dim, align: 'center', base: 'top' });
    }
    if (o.yticks !== false) for (const v of ticks(yA, yB, ly, o.ny || 4)) {
      const py = P.sy(v); g.line(X0, py, X1, py, COL.grid, 1);
      g.text(tf(v, ly), X0 - 4, py, { size: 10, color: COL.dim, align: 'right' });
    }
    g.line(X0, Y0, X1, Y0, COL.axis); g.line(X0, Y0, X0, Y1, COL.axis);
    if (o.zeroX && xA < 0 && xB > 0) g.line(P.sx(0), Y0, P.sx(0), Y1, COL.axis, 1, [3, 3]);
    if (o.zeroY && yA < 0 && yB > 0) g.line(X0, P.sy(0), X1, P.sy(0), COL.axis, 1, [3, 3]);
    if (o.xl) g.text(o.xl, (X0 + X1) / 2, Y0 + 17, { size: 11, color: COL.dim, align: 'center', base: 'top' });
    if (o.yl) { ctx.save(); ctx.translate(r.x + 11, (Y0 + Y1) / 2); ctx.rotate(-Math.PI / 2); g.text(o.yl, 0, 0, { size: 11, color: COL.dim, align: 'center' }); ctx.restore(); }
    P.clip = (fn) => { ctx.save(); ctx.beginPath(); ctx.rect(X0, Y1 - 2, X1 - X0, Y0 - Y1 + 4); ctx.clip(); fn(); ctx.restore(); };
    P.curve = (xs, ys, c, lw, dash) => P.clip(() => {
      ctx.strokeStyle = c; ctx.lineWidth = lw || 2; ctx.setLineDash(dash || []); ctx.beginPath(); let pen = false;
      for (let i = 0; i < xs.length; i++) {
        const yv = ys[i]; if (!isFinite(yv) || (ly && yv <= 0)) { pen = false; continue; }
        const px = P.sx(xs[i]), py = clamp(P.sy(yv), Y1 - 1e4, Y0 + 1e4);
        pen ? ctx.lineTo(px, py) : ctx.moveTo(px, py); pen = true;
      }
      ctx.stroke(); ctx.setLineDash([]);
    });
    P.fn = (f, c, lw, dash, n) => { const xs = [], ys = [], N = n || 200; for (let i = 0; i <= N; i++) { const v = lx ? Math.pow(10, xA + (xB - xA) * i / N) : xA + (xB - xA) * i / N; xs.push(v); ys.push(f(v)); } P.curve(xs, ys, c, lw, dash); };
    P.fill = (xs, ys, base, c) => P.clip(() => {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(P.sx(xs[0]), P.sy(base));
      for (let i = 0; i < xs.length; i++) ctx.lineTo(P.sx(xs[i]), P.sy(ys[i]));
      ctx.lineTo(P.sx(xs[xs.length - 1]), P.sy(base)); ctx.closePath(); ctx.fill();
    });
    // markers & labels never leave the plot: off-scale values are pinned to the edge and drawn hollow / with an arrow
    const inX = (px) => px >= X0 - 0.5 && px <= X1 + 0.5, inY = (py) => py >= Y1 - 0.5 && py <= Y0 + 0.5;
    P.dot = (x, y, c, rr) => {
      if (!isFinite(y) || !isFinite(x)) return;
      // a non-positive value on a log axis has no position: mark it at the low edge with a hollow dot and "≤0"
      const ny = ly && y <= 0, nx = lx && x <= 0;
      const px = nx ? X0 : P.sx(x), py = ny ? Y0 : P.sy(y), off = nx || ny || !inX(px) || !inY(py);
      const cx = clamp(px, X0, X1), cy = clamp(py, Y1, Y0), col = c || COL.ef;
      ctx.beginPath(); ctx.arc(cx, cy, rr || 4, 0, 7);
      if (off) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = col; ctx.fill(); }
      if (nx || ny) { g.text('≤0', cx + 7, cy - 8, { size: 9, color: col }); return; }
      // off-scale: same arrow as vline/hline, pointing where the true value lies
      if (off) { const dx = px < X0 ? -1 : px > X1 ? 1 : 0, dy = py < Y1 ? -1 : py > Y0 ? 1 : 0, n = Math.hypot(dx, dy) || 1; edgeArrow(cx + (dx / n) * 6, cy + (dy / n) * 6, dx / n, dy / n, col); }
    };
    const edgeArrow =(px, py, dx, dy, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(px + dx * 7, py + dy * 7); ctx.lineTo(px - dy * 5, py + dx * 5); ctx.lineTo(px + dy * 5, py - dx * 5); ctx.fill(); };
    P.vline = (x, c, dash, lab) => {
      if (!isFinite(x) || (lx && x <= 0)) return;
      const px = P.sx(x);
      if (inX(px)) { g.line(px, Y0, px, Y1, c, 1, dash || [4, 3]); if (lab) { const right = px > (X0 + X1) / 2; g.text(lab, px + (right ? -3 : 3), Y1 + 8, { size: 10, color: c, align: right ? 'right' : 'left' }); } }
      else { const ex = px < X0 ? X0 + 4 : X1 - 4, d = px < X0 ? -1 : 1; edgeArrow(ex, Y1 + 8, d, 0, c); if (lab) g.text(lab + (d < 0 ? ' ←' : ' →'), ex - d * 10, Y1 + 8, { size: 10, color: c, align: d < 0 ? 'left' : 'right' }); }
    };
    P.hline = (y, c, dash, lab) => {
      if (!isFinite(y) || (ly && y <= 0)) return;
      const py = P.sy(y);
      if (inY(py)) { g.line(X0, py, X1, py, c, 1, dash || [4, 3]); if (lab) { const low = py > Y1 + 14; g.text(lab, X1 - 3, py + (low ? -7 : 8), { size: 10, color: c, align: 'right' }); } }
      else { const ey = py < Y1 ? Y1 + 4 : Y0 - 4, d = py < Y1 ? -1 : 1; edgeArrow(X1 - 6, ey, 0, d, c); if (lab) g.text(lab + (d < 0 ? ' ↑' : ' ↓'), X1 - 14, ey - d * 6, { size: 10, color: c, align: 'right' }); }
    };
    P.label = (x, y, s, c, o2) => {
      o2 = Object.assign({ size: 11, color: c }, o2 || {}); g.font(o2.size, o2.bold ? '600' : '');
      const wd = ctx.measureText(s).width, al = o2.align || 'left';
      let px = P.sx(x); const lo = X0 + 3 + (al === 'center' ? wd / 2 : al === 'right' ? wd : 0), hi = X1 - 3 - (al === 'center' ? wd / 2 : al === 'left' ? wd : 0);
      px = hi >= lo ? clamp(px, lo, hi) : lo;
      const py = clamp(P.sy(y), Y1 + o2.size * 0.6, Y0 - o2.size * 0.6);
      return g.text(s, isFinite(px) ? px : X0 + 3, isFinite(py) ? py : (Y0 + Y1) / 2, o2);
    };
    return P;
  }

  /* band diagram helper: x in any unit, E in eV (higher = up). bands = {Ec, Ev, EF | EFn & EFp, Ei} */
  function bandDiagram(g, r, x, b, o) {
    o = o || {};
    let lo = Infinity, hi = -Infinity;
    for (const k of ['Ec', 'Ev', 'EF', 'EFn', 'EFp']) if (b[k]) for (const v of b[k]) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (o.yr) { lo = o.yr[0]; hi = o.yr[1]; }
    const pad = (hi - lo) * 0.12 || 0.5;
    const P = g.plot(r, Object.assign({ x: [x[0], x[x.length - 1]], y: [lo - pad, hi + pad], yl: 'E (eV)', margin: { l: 42, b: o.xl ? 30 : 16 } }, o));
    if (o.fill !== false) {   // shade bands
      const top = lo + 9999, bot = lo - 9999;
      g.ctx.globalAlpha = 0.18; P.fill(x, b.Ec, hi + pad * 2, COL.ec); P.fill(x, b.Ev, lo - pad * 2, COL.ev); g.ctx.globalAlpha = 1; void top; void bot;
    }
    P.curve(x, b.Ec, COL.ec, 2); P.curve(x, b.Ev, COL.ev, 2);
    if (b.Ei && o.ei !== false) P.curve(x, b.Ei, COL.ei, 1, [2, 4]);
    if (b.EF) P.curve(x, b.EF, COL.ef, 1.6, [6, 4]);
    if (b.EFn) P.curve(x, b.EFn, COL.efn, 1.6, [6, 4]);
    if (b.EFp) P.curve(x, b.EFp, COL.efp, 1.6, [6, 4]);
    // end labels sit at the right edge of the VISIBLE range (o.x may crop the sampled profile)
    let n = x.length - 1; if (o.x) while (n > 0 && x[n] > o.x[1]) n--;
    const xe = x[n];
    if (o.labels !== false) {
      P.label(xe, b.Ec[n], 'E꜀', COL.ec, { align: 'right', base: 'bottom' });
      P.label(xe, b.Ev[n], 'Eᵥ', COL.ev, { align: 'right', base: 'top' });
      if (b.EF) P.label(x[0], b.EF[0], ' E_F', COL.ef, { base: 'bottom' });
      if (b.EFn) P.label(x[0], b.EFn[0], ' E_Fn', COL.efn, { base: 'bottom' });
      if (b.EFp) P.label(xe, b.EFp[n], 'E_Fp ', COL.efp, { align: 'right', base: 'top' });
    }
    return P;
  }

  /* 3D → screen: z is up; yaw rotates about z, pitch tilts towards the viewer. Returns [sx, sy, depth] (larger depth = farther). */
  function view3(cx, cy, scale, yaw, pitch) {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return (x, y, z) => { const X = x * cyw - y * syw, Y = x * syw + y * cyw; return [cx + scale * X, cy - scale * (z * cp - Y * sp), Y * cp + z * sp]; };
  }
  /* shaded sphere (atom) */
  function ball(ctx, x, y, r, col, alpha) {
    const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, col); gr.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }

  /* ───────── lab runtime ───────── */
  function define(id, spec) { LABS[id] = spec; }

  function el(tag, cls, parent, text) {
    const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e;
  }

  function createLab(container, id, opts) {
    const spec = LABS[id]; if (!spec) return null;
    if (opts && opts.lang) LANG = opts.lang;
    container.innerHTML = '';
    const wrap = el('div', 'dl-lab', container);
    const cv = el('canvas', 'dl-canvas', wrap);
    cv.style.width = '100%'; cv.style.height = (spec.height || 460) + 'px'; cv.style.display = 'block';
    const bar = el('div', 'dl-bar', wrap);
    const cap = el('div', 'dl-cap', wrap);
    const ctrl = el('div', 'dl-ctrl', wrap);

    const P = {}, inputs = {};
    (spec.params || []).forEach((p) => { P[p.k] = p.def; });
    (spec.choices || []).forEach((c) => { P[c.k] = c.def != null ? c.def : c.opts[0][0]; });
    let M = null, dirty = true, S = {}, playing = true, speed = 1, raf = 0, last = 0, T = 0, destroyed = false;

    const fmtVal = (p, v) => (p.fmt ? p.fmt(v) : (p.log ? sci(v, 2) : +(+v).toPrecision(3) + '')) + (p.unit ? ' ' + p.unit : '');
    function buildControls() {
      ctrl.innerHTML = '';
      (spec.choices || []).forEach((c) => {
        const row = el('div', 'dl-row dl-choice', ctrl);
        el('span', 'dl-lbl', row, tr(c.zh, c.en));
        const seg = el('div', 'dl-seg', row);
        c.opts.forEach(([v, zh, en]) => {
          const b = el('button', P[c.k] === v ? 'on' : '', seg, tr(zh, en)); b.type = 'button';
          b.onclick = () => { P[c.k] = v; dirty = true; seg.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); if (spec.resetOn && spec.resetOn.includes(c.k)) restart(); };
        });
      });
      (spec.params || []).forEach((p) => {
        if (p.hidden && p.hidden(P)) return;
        const row = el('label', 'dl-row', ctrl);
        el('span', 'dl-lbl', row, tr(p.zh, p.en));
        const inp = el('input', '', row); inp.type = 'range';
        // log sliders run on integer notches 0…N so keyboard Home/End and drag reach both endpoints exactly
        const N = 400, l0 = p.log ? Math.log10(p.min) : 0, l1 = p.log ? Math.log10(p.max) : 0;
        const toS = (v) => (p.log ? Math.round((N * (Math.log10(v) - l0)) / (l1 - l0)) : v), fromS = (s) => (p.log ? Math.pow(10, l0 + ((l1 - l0) * s) / N) : s);
        inp.min = toS(p.min); inp.max = toS(p.max); inp.step = p.log ? 1 : (p.step || (p.max - p.min) / 200); inp.value = toS(P[p.k]);
        const val = el('span', 'dl-val', row, fmtVal(p, P[p.k]));
        inp.oninput = () => { let v = fromS(+inp.value); if (p.log && p.snap !== false) v = +v.toPrecision(2); const half = (+inp.step || 0) * 0.51; if (+inp.value >= +inp.max - half) v = p.max; if (+inp.value <= +inp.min + half) v = p.min; /* floating steps may stop one notch short */ P[p.k] = v; val.textContent = fmtVal(p, v); dirty = true; if (spec.resetOn && spec.resetOn.includes(p.k)) restart(); };
        inputs[p.k] = { inp, val, p };
      });
    }
    function buildBar() {
      bar.innerHTML = '';
      const bp = el('button', 'dl-btn', bar, playing ? '❚❚' : '▶'); bp.type = 'button'; bp.title = tr('播放/暂停', 'Play/Pause');
      bp.onclick = () => { playing = !playing; bp.textContent = playing ? '❚❚' : '▶'; };
      const br = el('button', 'dl-btn', bar, '↺'); br.type = 'button'; br.title = tr('重新开始', 'Restart'); br.onclick = () => restart();
      const sp = el('select', 'dl-speed', bar);
      [0.25, 0.5, 1, 2, 4].forEach((s) => { const o = el('option', '', sp, s + '×'); o.value = s; if (s === speed) o.selected = true; });
      sp.onchange = () => { speed = +sp.value; };
      const rs = el('button', 'dl-btn dl-reset', bar, tr('恢复默认', 'Defaults')); rs.type = 'button';
      rs.onclick = () => { (spec.params || []).forEach((p) => { P[p.k] = p.def; }); (spec.choices || []).forEach((c) => { P[c.k] = c.def != null ? c.def : c.opts[0][0]; }); buildControls(); dirty = true; restart(); };
      if (spec.note) el('span', 'dl-note', bar, tr(spec.note[0], spec.note[1]));
    }
    function restart() { S = { t: 0, R: rng(12345) }; T = 0; if (spec.init) spec.init(S, P, ensureModel()); }
    function ensureModel() { if (dirty || !M) { try { M = spec.model ? spec.model(P, S) : {}; } catch (e) { console.error('[SolidAnim]', id, e); M = { error: e }; } dirty = false; } return M; }

    // Labs are laid out for a canvas of at least MIN_W logical px. A narrower canvas draws the same picture scaled by k < 1
    // (and shrinks its CSS height to match), so nothing clips; text gets smaller instead.
    const MIN_W = 940, H0 = spec.height || 460;
    let W = 0, H = 0, dpr = 1, k = 1;
    function resize() {
      const r = cv.getBoundingClientRect(); dpr = Math.min(2, root.devicePixelRatio || 1);
      const cssW = Math.max(1, Math.round(r.width));
      k = Math.min(1, cssW / MIN_W); W = Math.round(cssW / k); H = H0;
      const cssH = Math.round(H0 * k);
      if (cv.style.height !== cssH + 'px') cv.style.height = cssH + 'px';
      cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { resize(); }) : null;
    if (ro) ro.observe(cv);

    let lastCap = '';
    function frame(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      if (!W) resize();
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      const prevDirty = dirty;
      const m = ensureModel();
      if (prevDirty && spec.onModel) spec.onModel(S, P, m);
      if (playing) { T += dt * speed; S.t = T; if (spec.step && !m.error) spec.step(S, dt * speed, P, m); }
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      const g = makeG(ctx, W, H, T);
      g.clear();
      if (m.error) { g.text('model error: ' + m.error.message, 12, 20, { color: COL.h }); return; }
      try { spec.draw(g, S, P, m); } catch (e) { console.error('[SolidAnim]', id, e); playing = false; g.text('draw error: ' + e.message, 12, 20, { color: COL.h }); }
      if (spec.caption) {
        const c = spec.caption(P, m, S); const s = c ? tr(c[0], c[1]) : '';
        if (s !== lastCap) { lastCap = s; cap.textContent = s; if (lab.onCaption) lab.onCaption(s); }
      }
    }
    const lab = {
      id, play() { playing = true; buildBar(); }, pause() { playing = false; buildBar(); }, restart,
      destroy() { destroyed = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); container.innerHTML = ''; },
      set(k, v) { P[k] = v; dirty = true; buildControls(); },
      seek(t) { const m = ensureModel(); if (spec.onModel) spec.onModel(S, P, m); while (T < t) { T += 1 / 30; S.t = T; if (spec.step && !m.error) spec.step(S, 1 / 30, P, m); } last = 0; frame(performance.now()); },   // dev / review: jump the animation to time t
      get params() { return Object.assign({}, P); }, onCaption: null,
    };
    buildBar(); buildControls(); restart();
    raf = requestAnimationFrame(frame);
    return lab;
  }

  /* static preview (no DOM controls): draws one frame at t = 2 s with default params */
  function thumbnail(canvas, id) {
    const spec = LABS[id]; if (!spec) return false;
    const P = {}; (spec.params || []).forEach((p) => { P[p.k] = p.def; }); (spec.choices || []).forEach((c) => { P[c.k] = c.def != null ? c.def : c.opts[0][0]; });
    const S = { t: 0, R: rng(12345) }; let M = {};
    try { M = spec.model ? spec.model(P, S) : {}; if (spec.init) spec.init(S, P, M); if (spec.onModel) spec.onModel(S, P, M); for (let i = 0; i < 60; i++) { S.t += 1 / 30; if (spec.step) spec.step(S, 1 / 30, P, M); } } catch (e) { return false; }
    const r = canvas.getBoundingClientRect(), W = Math.round(r.width || canvas.width), H = Math.round(r.height || canvas.height), sc = 0.5;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    const g = makeG(ctx, W / sc, H / sc, S.t); g.clear();
    try { spec.draw(g, S, P, M); } catch (e) { return false; }
    return true;
  }

  root.SolidLabs = { define, LABS, createLab, thumbnail, setLang: (l) => { LANG = l === 'en' ? 'en' : 'zh'; }, lang: () => LANG,
    util: { COL, sci, eng, clamp, lerp, rng, gauss, bandDiagram, makePlot, makeG, tr, view3, ball } };
})(typeof window !== 'undefined' ? window : globalThis);
