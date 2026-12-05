/* 格物 SolidLab — labs: dielectrics, ferroelectrics & optics (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const C0 = 2.99792458e8;
  // complex helpers [re, im]
  const cx = { mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sqrt: (a) => { const r = Math.hypot(a[0], a[1]), re = Math.sqrt((r + a[0]) / 2), im = Math.sqrt(Math.max(0, (r - a[0]) / 2)) * (a[1] < 0 ? -1 : 1); return [re, im]; }, abs2: (a) => a[0] * a[0] + a[1] * a[1] };
  U.cx = cx;
  const lor = (w, w0, gm, s) => cx.div([s * w0 * w0, 0], [w0 * w0 - w * w, -gm * w]);   // s·ω0²/(ω0² − ω² − iγω)
  // E-field profile at normal incidence: vacuum (x<0) → medium (x>0) with complex n; returns draw fn
  function waveProfile(g, r, n, phase, o) {
    const ctx = g.ctx, xm = r.x + r.w * (o && o.split || 0.35), yc = r.y + r.h / 2, A = r.h * 0.2, k = 2 * Math.PI / (r.w * 0.22);
    const rr = cx.div([1 - n[0], -n[1]], [1 + n[0], n[1]]), tt = cx.div([2, 0], [1 + n[0], n[1]]);
    g.rect(xm, r.y + 22, r.x + r.w - xm - 6, r.h - 28, 'rgba(120,140,170,0.12)');
    ctx.lineWidth = 2;
    const seg = (x0, x1, f, col) => { ctx.strokeStyle = col; ctx.beginPath(); for (let x = x0; x <= x1; x += 2) { const y = yc - A * f(x - xm); x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); };
    // incident + reflected (vacuum), transmitted (medium): Re[ E e^{−iωt} ]
    seg(r.x + 8, xm, (x) => Math.cos(k * x - phase) + (rr[0] * Math.cos(-k * x - phase) - rr[1] * Math.sin(-k * x - phase)), COL.photon);
    seg(xm, r.x + r.w - 8, (x) => Math.exp(-n[1] * k * x) * (tt[0] * Math.cos(n[0] * k * x - phase) - tt[1] * Math.sin(n[0] * k * x - phase)), COL.a4);
    g.line(xm, r.y + 22, xm, r.y + r.h - 6, COL.axis, 1);
    return { R: cx.abs2(rr) };
  }
  U.waveProfile = waveProfile;

  /* ───── dielectric_polarization ───── */
  const WAT = { de: 0.77, fe: 2.5e15, di: 3.2, fi: 1.5e13, dor: 72.8, tau: 8.3e-12 };   // water-like (ε∞ ≈ 1.77, ε(0) ≈ 78)
  const epsW = (f) => { const w = 2 * Math.PI * f, e = lor(w, 2 * Math.PI * WAT.fe, 0.3 * 2 * Math.PI * WAT.fe, WAT.de), i = lor(w, 2 * Math.PI * WAT.fi, 0.4 * 2 * Math.PI * WAT.fi, WAT.di), o = cx.div([WAT.dor, 0], [1, -w * WAT.tau]); return { tot: [1 + e[0] + i[0] + o[0], e[1] + i[1] + o[1]], e, i, o }; };
  L.define('dielectric_polarization', {
    params: [{ k: 'lf', zh: '交变电场频率 log₁₀(f/Hz)', en: 'AC field frequency log₁₀(f/Hz)', min: 3, max: 17, step: 0.05, def: 6 }],
    init(S) { S.ph = 0; S.d = []; for (let i = 0; i < 12; i++) S.d.push(S.R() * 6.28); },
    step(S, dt) { S.ph += dt * 3; S.d = S.d.map((a) => a + (S.R() - 0.5) * dt * 3); },
    model(P) { const e = epsW(Math.pow(10, P.lf)); const amp = (z) => Math.hypot(z[0], z[1]), ph = (z) => Math.atan2(z[1], z[0]); return { e, ae: amp(e.e) / WAT.de, ai: amp(e.i) / WAT.di, ao: amp(e.o) / WAT.dor, pe: ph(e.e), pi: ph(e.i), po: ph(e.o) }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42), ph = S.ph;
      const rows = [[tr('电子极化：电子云相对原子核位移（~10¹⁵ Hz 仍跟得上）', 'Electronic: cloud shifts vs nucleus (keeps up to ~10¹⁵ Hz)'), M.ae, M.pe], [tr('离子极化：正负离子相对位移（~10¹³ Hz 红外）', 'Ionic: cations vs anions (~10¹³ Hz, infrared)'), M.ai, M.pi], [tr('取向极化：永久偶极子转向（~10¹⁰ Hz 微波）', 'Orientational: permanent dipoles rotate (~10¹⁰ Hz, microwave)'), M.ao, M.po]];
      const rh = (h - 18) / 3, Ef = Math.cos(ph);
      rows.forEach(([title, a, p], k) => {
        const r = g.panel(6, 6 + k * (rh + 3), lw, rh, title), resp = a * Math.cos(ph - p) * clamp(1, 0, 1), cy = r.y + r.h / 2 + 8;
        g.arrow(r.x + r.w - 30 - 16 * Ef, r.y + 22, r.x + r.w - 30 + 16 * Ef, r.y + 22, COL.field, 2, 5);
        for (let i = 0; i < 7; i++) {
          const x = r.x + 30 + i * (r.w - 80) / 6;
          if (k === 0) { const gr = ctx.createRadialGradient(x - resp * 7, cy, 1, x - resp * 7, cy, 16); gr.addColorStop(0, 'rgba(78,168,255,0.7)'); gr.addColorStop(1, 'rgba(78,168,255,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x - resp * 7, cy, 16, 0, 7); ctx.fill(); U.ball(ctx, x, cy, 3.5, '#d9a066'); }
          else if (k === 1) { const s = i % 2 ? -1 : 1; U.ball(ctx, x + s * resp * 6, cy, s > 0 ? 7 : 10, s > 0 ? '#e9895f' : '#5fb3ff'); g.text(s > 0 ? '+' : '−', x + s * resp * 6, cy, { align: 'center', size: 10, color: '#000', bold: true }); }
          else { const wg = Math.min(1, Math.abs(resp)) * 0.85, th = S.d[i] * (1 - wg) + (resp >= 0 ? 0 : Math.PI) * wg, dx = Math.cos(th) * 12, dy = Math.sin(th) * 12; g.line(x - dx, cy - dy, x + dx, cy + dy, COL.dim, 2); U.ball(ctx, x + dx, cy + dy, 5, '#e9895f'); U.ball(ctx, x - dx, cy - dy, 5, '#5fb3ff'); }
        }
        g.text(tr(`响应幅度 ${(a * 100).toFixed(0)}%   相位滞后 ${(p * 180 / Math.PI).toFixed(0)}°`, `response ${(a * 100).toFixed(0)}%   phase lag ${(p * 180 / Math.PI).toFixed(0)}°`), r.x + 12, r.y + r.h - 12, { size: 11, color: a > 0.5 ? COL.a1 : COL.h });
      });
      const x2 = lw + 12, ww = w - x2 - 6, hh = Math.round((h - 18) * 0.58);
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [1e3, 1e17], y: [0.5, 200], logx: true, logy: true, xl: 'f (Hz)', yl: 'ε', title: tr('水（示意）的介电谱：每越过一个机制的特征频率，ε′ 就掉一级台阶', 'Dielectric spectrum of water (schematic): ε′ steps down past each mechanism'), margin: { l: 44 } });
      const xs = [], e1 = [], e2 = []; for (let i = 0; i <= 500; i++) { const lf = 3 + 14 * i / 500, e = epsW(Math.pow(10, lf)).tot; xs.push(Math.pow(10, lf)); e1.push(e[0]); e2.push(e[1]); }
      Pp.curve(xs, e1, COL.a4, 2.2); Pp.curve(xs, e2, COL.h, 1.6, [5, 3]); Pp.dot(Math.pow(10, P.lf), M.e.tot[0], COL.ef, 6);
      [[2.45e9, tr('微波炉 2.45 GHz', 'microwave oven 2.45 GHz')], [3e13, tr('红外', 'IR')], [5e14, tr('可见光', 'visible')]].forEach(([f, l]) => Pp.vline(f, COL.dim, [2, 3], l));
      g.legend(x2 + 56, hh - 22, [[COL.a4, 'ε′', 'line'], [COL.h, tr('ε″（损耗）', 'ε″ (loss)'), 'dash']], ww - 70);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: h - hh - 18 }, { x: [0, 1], y: [1, 12], xl: 'Nα / 3ε₀', yl: 'ε_r', title: tr('克劳修斯–莫索提：(ε−1)/(ε+2) = Nα/3ε₀，在 1 处“极化灾变”', 'Clausius–Mossotti: (ε−1)/(ε+2) = Nα/3ε₀, “polarisation catastrophe” at 1') });
      Q.fn((x) => (1 + 2 * x) / (1 - x), COL.a2, 2.2, null, 400); Q.fn((x) => 1 + 3 * x, COL.dim, 1, [4, 3]);
      Q.label(0.05, 9, tr('虚线：忽略局域场 ε = 1 + Nα/ε₀', 'dashed: no local field, ε = 1 + Nα/ε₀'), COL.dim, { size: 10 });
    },
    caption(P, M) {
      const f = Math.pow(10, P.lf), e = M.e.tot;
      return [`f = ${sci(f, 2)} Hz：ε′ = ${e[0].toFixed(1)}，ε″ = ${e[1].toFixed(2)}。极化 P = ε₀χE 来自三种机制，越重的“部件”越跟不上快速变化的场。损耗 ε″ 在每个机制的特征频率附近最大——微波炉正是利用水分子转向的损耗加热。局域场 E_loc = E + P/3ε₀ 让极化相互加强，得到克劳修斯–莫索提关系。`,
        `f = ${sci(f, 2)} Hz: ε′ = ${e[0].toFixed(1)}, ε″ = ${e[1].toFixed(2)}. Polarisation P = ε₀χE has three sources; the heavier the moving part, the earlier it falls behind a fast field. The loss ε″ peaks near each characteristic frequency — a microwave oven heats food through the orientational loss of water. The local field E_loc = E + P/3ε₀ lets dipoles reinforce one another, giving the Clausius–Mossotti relation.`];
    },
  });

  /* ───── lorentz_oscillator ───── */
  L.define('lorentz_oscillator', {
    params: [
      { k: 'w', zh: '驱动频率 ω/ω₀', en: 'Drive frequency ω/ω₀', min: 0.1, max: 3, step: 0.01, def: 0.8 },
      { k: 'gm', zh: '阻尼 γ/ω₀', en: 'Damping γ/ω₀', min: 0.02, max: 1, step: 0.01, def: 0.1 },
      { k: 'wp', zh: '振子强度 ω_p/ω₀', en: 'Oscillator strength ω_p/ω₀', min: 0.2, max: 2, step: 0.01, def: 1.2 },
    ],
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 2.5; },
    model(P) {
      const eps = (w) => { const z = lor(w, 1, P.gm, P.wp * P.wp); return [1 + z[0], z[1]]; };
      const e = eps(P.w), n = cx.sqrt(e), x = lor(P.w, 1, P.gm, 1);
      return { eps, e, n, amp: Math.hypot(x[0], x[1]), lag: Math.atan2(x[1], x[0]), wL: Math.sqrt(1 + P.wp * P.wp) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42), top = Math.round(h * 0.46);
      const r = g.panel(6, 6, lw, top, tr('束缚电子 = 弹簧上的带电小球，被光的电场驱动', 'Bound electron = charged ball on a spring, driven by the light’s E-field'));
      const cy = r.y + r.h / 2 + 6, x0 = r.x + r.w / 2, E = Math.cos(S.ph), xd = clamp(M.amp * 0.4, 0, 2.5) * Math.cos(S.ph - M.lag) * 28;
      U.ball(ctx, r.x + 40, cy, 12, '#d9a066');
      ctx.strokeStyle = COL.dim; ctx.lineWidth = 1.5; ctx.beginPath(); const sx0 = r.x + 52, sx1 = x0 + xd - 8; for (let i = 0; i <= 24; i++) { const x = sx0 + (sx1 - sx0) * i / 24, y = cy + (i % 2 ? -7 : 7) * (i > 0 && i < 24 ? 1 : 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      g.electron(x0 + xd, cy, 8);
      g.arrow(x0 - 40 * E, r.y + 32, x0 + 40 * E, r.y + 32, COL.field, 2.5); g.text('E(t)', x0 + 52, r.y + 32, { color: COL.field });
      g.text(tr(`振幅 ∝ ${M.amp.toFixed(2)}，滞后 ${(M.lag * 180 / Math.PI).toFixed(0)}°`, `amplitude ∝ ${M.amp.toFixed(2)}, lag ${(M.lag * 180 / Math.PI).toFixed(0)}°`), r.x + 12, r.y + r.h - 14, { size: 11, color: COL.ef });
      waveProfile(g, g.panel(6, top + 12, lw, h - top - 18, tr('光入射到介质表面：黄 = 真空中（入射+反射），蓝 = 介质内', 'Light hitting the medium: yellow = vacuum (incident + reflected), blue = inside')), M.n, S.ph);
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 3], y: [-6, 10], xl: 'ω/ω₀', yl: 'ε', zeroY: true, title: tr('ε(ω) = 1 + ω_p²/(ω₀² − ω² − iγω)', 'ε(ω) = 1 + ω_p²/(ω₀² − ω² − iγω)') });
      Pp.fn((x) => M.eps(x)[0], COL.a4, 2.2, null, 500); Pp.fn((x) => M.eps(x)[1], COL.h, 2, [5, 3], 500);
      Pp.vline(M.wL, COL.a2, [3, 3], 'ω_L (γ=0)'); Pp.dot(P.w, M.e[0], COL.ef, 5);
      g.legend(x2 + 56, hh - 20, [[COL.a4, 'ε₁', 'line'], [COL.h, 'ε₂', 'dash']], 200);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 3], y: [0, 4], xl: 'ω/ω₀', yl: 'n, κ, R', title: tr('折射率 n、消光系数 κ、反射率 R', 'Refractive index n, extinction κ, reflectance R') });
      const nk = (x) => cx.sqrt(M.eps(x)), Rf = (x) => { const m = nk(x); return ((m[0] - 1) ** 2 + m[1] ** 2) / ((m[0] + 1) ** 2 + m[1] ** 2); };
      Q.fn((x) => nk(x)[0], COL.a1, 2, null, 500); Q.fn((x) => nk(x)[1], COL.a3, 2, [5, 3], 500); Q.fn((x) => 3 * Rf(x), COL.a2, 2, null, 500);
      Q.dot(P.w, 3 * Rf(P.w), COL.ef, 5);
      g.legend(x2 + 56, hh + 34, [[COL.a1, 'n', 'line'], [COL.a3, 'κ', 'dash'], [COL.a2, tr('R（×3 绘制）', 'R (×3)'), 'line']], ww - 70);
    },
    caption(P, M) {
      const n = M.n, R = ((n[0] - 1) ** 2 + n[1] ** 2) / ((n[0] + 1) ** 2 + n[1] ** 2);
      const lag = (M.lag * 180 / Math.PI).toFixed(0);
      const reg = M.e[0] < 0 ? ['介电函数实部为负，场在介质中快速衰减；反射率取决于阻尼。', 'Negative real permittivity gives rapid field decay in the medium. Reflectance depends on damping.'] : [`振子响应滞后 ${lag}°，消光系数 κ 决定介质内的场衰减。`, `The oscillator lags by ${lag}°. The extinction coefficient κ sets field attenuation inside the medium.`];
      return [`ω/ω₀ = ${P.w}：ε = ${M.e[0].toFixed(2)} + ${M.e[1].toFixed(2)}i，n = ${n[0].toFixed(2)}，κ = ${n[1].toFixed(2)}，R = ${(R * 100).toFixed(0)}%。${reg[0]}。`,
        `ω/ω₀ = ${P.w}: ε = ${M.e[0].toFixed(2)} + ${M.e[1].toFixed(2)}i, n = ${n[0].toFixed(2)}, κ = ${n[1].toFixed(2)}, R = ${(R * 100).toFixed(0)}%. ${reg[1]}.`];
    },
  });

  /* ───── kramers_kronig ───── */
  L.define('kramers_kronig', {
    choices: [{ k: 'shape', zh: '吸收谱 ε₂(ω) 的形状', en: 'Absorption ε₂(ω) shape', opts: [['lor', '洛伦兹振子', 'Lorentz oscillator'], ['two', '两个振子', 'Two oscillators'], ['box', '矩形吸收带', 'Box-shaped band']], def: 'lor' }],
    params: [
      { k: 'w0', zh: '中心频率 ω₀', en: 'Centre ω₀', min: 1, max: 3, step: 0.01, def: 2 },
      { k: 'gm', zh: '宽度 γ', en: 'Width γ', min: 0.05, max: 1, step: 0.01, def: 0.25 },
    ],
    model(P) {
      const N = 1200, wmax = 8, dw = wmax / N, ws = [], e2 = [];
      const lz = (w, w0, gm, s) => lor(w, w0, gm, s);
      const e2f = (w) => P.shape === 'lor' ? lz(w, P.w0, P.gm, 1.5)[1] : P.shape === 'two' ? lz(w, P.w0, P.gm, 1)[1] + lz(w, P.w0 * 1.7, P.gm, 0.8)[1] : (Math.abs(w - P.w0) < P.gm * 2 ? 1.5 : 0);
      for (let i = 0; i < N; i++) { const w = (i + 0.5) * dw; ws.push(w); e2.push(e2f(w)); }
      // ε₁(ω) − 1 = (2/π) P∫ ω′ε₂(ω′)/(ω′² − ω²) dω′, evaluated on the staggered grid ω = i·dw (no singular point)
      const wx = [], e1 = [];
      for (let i = 1; i < N; i += 2) { const w = i * dw; let s = 0; for (let j = 0; j < N; j++) s += ws[j] * e2[j] / (ws[j] * ws[j] - w * w); wx.push(w); e1.push(1 + 2 / Math.PI * s * dw); }
      const exact = P.shape === 'box' ? null : (w) => 1 + (P.shape === 'lor' ? lz(w, P.w0, P.gm, 1.5)[0] : lz(w, P.w0, P.gm, 1)[0] + lz(w, P.w0 * 1.7, P.gm, 0.8)[0]);
      return { ws, e2, wx, e1, exact };
    },
    init(S) { S.t = 0; },
    step(S, dt) { S.t = (S.t + dt * 0.25) % 1; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.36);
      const tt = -2 + 14 * S.t;
      const impulse = (t, w0, s) => { const wd = Math.sqrt(w0 * w0 - P.gm * P.gm / 4); return s * w0 * w0 / wd * Math.exp(-P.gm * t / 2) * Math.sin(wd * t); };
      const resp = (t) => t < 0 ? 0 : P.shape === 'two' ? impulse(t, P.w0, 1) + impulse(t, P.w0 * 1.7, 0.8) : impulse(t, P.w0, 1.5);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [-2, 12], y: [-3 * P.w0, 3 * P.w0], xl: tr('时间 t', 'time t'), yl: 'χ(t)', zeroY: true, title: tr('因果性：t = 0 受冲击之前，介质不可能有响应', 'Causality: no response before the kick at t = 0') });
      if (P.shape !== 'box') { const xs = [], ys = []; for (let t = -2; t <= tt; t += 0.02) { xs.push(t); ys.push(resp(t)); } Pp.curve(xs, ys, COL.a1, 2); }
      else Pp.label(0.5, 1.2, tr('（矩形吸收带的因果响应为带 sinc 包络的振荡）', '(the box absorption band gives a causal oscillation with a sinc envelope)'), COL.dim, { size: 10 });
      Pp.vline(0, COL.field, [3, 3], tr('脉冲 δ(t)', 'pulse δ(t)')); Pp.vline(tt, COL.ef, [1, 2]);
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Q = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 7], y: [0, Math.max(...M.e2) * 1.15 + 0.1], xl: 'ω', yl: 'ε₂', title: tr('已知：吸收谱 ε₂(ω)', 'Given: the absorption spectrum ε₂(ω)') });
      Q.curve(M.ws, M.e2, COL.h, 2.2);
      const R = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 7], y: [Math.min(-1, ...M.e1) - 0.5, Math.max(3, ...M.e1) + 0.5], xl: 'ω', yl: 'ε₁', zeroY: true, title: tr('推出：ε₁(ω) = 1 + (2/π) P∫ ω′ε₂(ω′)/(ω′² − ω²) dω′', 'Derived: ε₁(ω) = 1 + (2/π) P∫ ω′ε₂(ω′)/(ω′² − ω²) dω′') });
      R.curve(M.wx, M.e1, COL.a4, 2.4); if (M.exact) R.fn(M.exact, COL.ef, 1.4, [5, 3], 500); R.hline(1, COL.dim, [2, 3]);
      g.legend(x2 + 60, h - 40, [[COL.a4, tr('数值 KK 积分', 'numerical KK integral'), 'line']].concat(M.exact ? [[COL.ef, tr('解析 ε₁（检验）', 'analytic ε₁ (check)'), 'dash']] : []), ww - 80);
    },
    caption(P) {
      return [`响应函数 χ(t) 在 t < 0 必须为零（结果不能先于原因）。数学上这意味着 χ(ω) 在上半复平面解析，于是实部与虚部互为希尔伯特变换：只要测出全频段吸收 ε₂，就能算出色散 ε₁（反之亦然）。图中蓝线是对左侧 ε₂ 做数值积分的结果${P.shape === 'box' ? '；矩形吸收带两侧 ε₁ 出现对数尖峰' : '，与解析式（虚线）接近，差值来自截断和离散化'}。实验上常用它从反射谱提取光学常数。`,
        `The response χ(t) must vanish for t < 0 (effect cannot precede cause). Mathematically χ(ω) is then analytic in the upper half-plane, so its real and imaginary parts are Hilbert transforms of each other: measure the absorption ε₂ over all frequencies and the dispersion ε₁ follows (and vice versa). The blue curve is the numerical integral of ε₂${P.shape === 'box' ? '; a box band gives logarithmic spikes in ε₁ at its edges' : ', close to the analytic curve (dashed), with finite-window and discretisation error'}. Experimentally it is used to extract optical constants from reflectance spectra.`];
    },
  });

  /* ───── phonon_polariton ───── */
  const POL = { nacl: { n: 'NaCl', T: 4.92, L: 7.91, ei: 2.25, g: 0.03 }, lif: { n: 'LiF', T: 9.17, L: 19.76, ei: 1.96, g: 0.04 }, gaas: { n: 'GaAs', T: 8.03, L: 8.75, ei: 10.9, g: 0.008 } };
  L.define('phonon_polariton', {
    choices: [{ k: 'm', zh: '晶体', en: 'Crystal', opts: Object.keys(POL).map((k) => [k, POL[k].n, POL[k].n]), def: 'nacl' }],
    params: [{ k: 'f', zh: '光频率 f', en: 'Light frequency f', min: 0.5, max: 25, step: 0.05, def: 6, unit: 'THz' }],
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 4; },
    model(P) {
      const m = POL[P.m], eps = (f) => { const z = cx.div([m.L * m.L - f * f, -m.g * m.T * f], [m.T * m.T - f * f, -m.g * m.T * f]); return [m.ei * z[0], m.ei * z[1]]; };
      const e = eps(P.f), n = cx.sqrt(e), e0 = m.ei * (m.L / m.T) ** 2;
      return { m, eps, e, n, e0 };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, m = M.m, lw = Math.round(w * 0.44), top = Math.round(h * 0.42);
      const wp = waveProfile(g, g.panel(6, 6, lw, top, tr(`${m.n} 表面：剩余射线带内电场只是指数衰减，不能传播`, `${m.n} surface: inside the reststrahlen band the field only decays`)), M.n, S.ph);
      const fmax = Math.max(25, m.L * 1.4);
      const Pp = g.plot({ x: 6, y: top + 12, w: lw, h: h - top - 18 }, { x: [0, fmax], y: [0, 1.05], xl: 'f (THz)', yl: 'R', title: tr('红外反射率：ω_T 到 ω_L 之间接近全反射', 'IR reflectance: near-total between ω_T and ω_L') });
      Pp.fill([m.T, m.L], [1.05, 1.05], 0, 'rgba(255,209,102,0.10)');
      Pp.fn((f) => { const n = cx.sqrt(M.eps(f)); return ((n[0] - 1) ** 2 + n[1] ** 2) / ((n[0] + 1) ** 2 + n[1] ** 2); }, COL.a2, 2.2, null, 600);
      Pp.vline(m.T, COL.a3, [3, 3], 'ν_T'); Pp.vline(m.L, COL.a1, [3, 3], 'ν_L'); Pp.dot(P.f, wp.R, COL.ef, 6);
      const x2 = lw + 12, ww = w - x2 - 6;
      const kmax = fmax * 1.3;   // ck in THz units
      const Q = g.plot({ x: x2, y: 6, w: ww, h: h - 12 }, { x: [0, kmax], y: [0, fmax], xl: 'ck/2π (THz)', yl: 'f (THz)', title: tr('极化激元色散 c²k² = ω²ε(ω)：光子与横光学声子强耦合、互相排斥', 'Polariton dispersion c²k² = ω²ε(ω): photon and TO phonon couple and repel') });
      Q.fill([0, kmax], [m.L, m.L], m.T, 'rgba(255,209,102,0.10)');
      const lo = [], hi = [], kl = [], kh = [];
      for (let i = 0; i <= 400; i++) { const f = m.T * 0.999 * i / 400, e = M.m.ei * (m.L * m.L - f * f) / (m.T * m.T - f * f); kl.push(f * Math.sqrt(e)); lo.push(f); }
      for (let i = 0; i <= 400; i++) { const f = m.L + (fmax - m.L) * i / 400, e = M.m.ei * (m.L * m.L - f * f) / (m.T * m.T - f * f); kh.push(f * Math.sqrt(Math.max(0, e))); hi.push(f); }
      Q.curve(kl, lo, COL.a4, 2.4); Q.curve(kh, hi, COL.a4, 2.4);
      Q.fn((k) => k / Math.sqrt(M.e0), COL.dim, 1, [4, 3]); Q.fn((k) => k / Math.sqrt(m.ei), COL.dim, 1, [4, 3]);
      Q.hline(m.T, COL.a3, [3, 3], tr('TO', 'TO')); Q.hline(m.L, COL.a1, [3, 3], 'LO');
      Q.label(kmax * 0.55, (m.T + m.L) / 2, tr('禁带：剩余射线带', 'gap: reststrahlen band'), COL.ef, { size: 11 });
      Q.label(kmax * 0.02, M.m.T * 0.5, `c/√ε(0)`, COL.dim, { size: 10 }); Q.label(kmax * 0.55, Math.min(fmax * 0.95, kmax * 0.6 / Math.sqrt(m.ei)), `c/√ε(∞)`, COL.dim, { size: 10 });
      const n = M.n; if (n[0] > n[1]) Q.dot(P.f * n[0], P.f, COL.ef, 6); else Q.hline(P.f, COL.ef, [1, 3]);
    },
    caption(P, M) {
      const m = M.m, inside = P.f > m.T && P.f < m.L;
      return [`${m.n}：ν_T = ${m.T} THz，ν_L = ${m.L} THz，ε(∞) = ${m.ei}。LST 关系 ω_L²/ω_T² = ε(0)/ε(∞) 给出 ε(0) = ${M.e0.toFixed(1)}。离子晶体中红外光与横光学声子都带横向电场，两者在 ω_T 附近强烈混合，不再分得清谁是光、谁是振动——这就是声子极化激元。${inside ? '无损模型在此频段给出 ε < 0 与倏逝场；有阻尼时折射率为复数，场仍快速衰减（“剩余射线”：多次反射后只剩这一频段，曾用作远红外滤光）。' : `当前 n = ${M.n[0].toFixed(2)}，光可以传播。`}`,
        `${m.n}: ν_T = ${m.T} THz, ν_L = ${m.L} THz, ε(∞) = ${m.ei}. The LST relation ω_L²/ω_T² = ε(0)/ε(∞) gives ε(0) = ${M.e0.toFixed(1)}. In an ionic crystal infrared light and the TO phonon both carry a transverse field, so near ω_T they mix so strongly that neither is “light” nor “vibration” — a phonon polariton. ${inside ? 'The lossless model gives ε < 0 and an evanescent field here. With damping the refractive index is complex and the field attenuates strongly (“reststrahlen”: after many reflections only this band remains — once used as a far-IR filter).' : `Here n = ${M.n[0].toFixed(2)}, so light propagates.`}`];
    },
  });

  /* ───── ferroelectricity ───── */
  L.define('ferroelectricity', {
    choices: [{ k: 'ord', zh: '相变类型', en: 'Transition order', opts: [['2', '二级（连续）', 'Second order (continuous)'], ['1', '一级（BaTiO₃ 型）', 'First order (BaTiO₃-like)']], def: '2' }],
    params: [
      { k: 't', zh: '约化温度 T/T₀', en: 'Reduced temperature T/T₀', min: 0.3, max: 1.6, step: 0.01, def: 0.6 },
      { k: 'E0', zh: '交变电场幅度', en: 'AC field amplitude', min: 0, max: 1.2, step: 0.01, def: 0.6 },
    ],
    resetOn: ['ord'],
    model(P) {
      const b = P.ord === '2' ? 1 : -1, c = P.ord === '2' ? 0 : 1;
      const F = (p, E) => (P.t - 1) * p * p + b * p ** 4 + c * p ** 6 - E * p, dF = (p, E) => 2 * (P.t - 1) * p + 4 * b * p ** 3 + 6 * c * p ** 5 - E;
      const Ps = (t) => { let best = 0, fb = 0; for (let p = 0; p <= 1.5; p += 0.002) { const f = (t - 1) * p * p + b * p ** 4 + c * p ** 6; if (f < fb - 1e-12) { fb = f; best = p; } } return best; };
      return { F, dF, Ps };
    },
    init(S) { S.p = 0.3; S.ph = 0; S.tr = []; },
    step(S, dt, P, M) {
      S.ph += dt * 0.9; const E = P.E0 * Math.sin(S.ph);
      for (let i = 0; i < 10; i++) { S.p -= M.dF(S.p, E) * dt * 0.4 + (S.R() - 0.5) * 0.002; S.p = clamp(S.p, -1.6, 1.6); }
      S.E = E; S.tr.push([E, S.p]); if (S.tr.length > 600) S.tr.shift();
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, a = Math.round(w * 0.28), b = Math.round(w * 0.36);
      const r = g.panel(6, 6, a, h - 12, tr('BaTiO₃ 晶胞：Ti⁴⁺ 偏离中心 → 自发电偶极矩', 'BaTiO₃ cell: Ti⁴⁺ off-centre → spontaneous dipole'));
      const cx0 = r.x + r.w / 2, cy0 = r.y + r.h / 2 - 10, s = Math.min(r.w, r.h) * 0.3;
      g.rect(cx0 - s, cy0 - s, 2 * s, 2 * s, null, COL.grid);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i, j]) => U.ball(ctx, cx0 + i * s, cy0 + j * s, 13, '#7ee787'));
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([i, j]) => U.ball(ctx, cx0 + i * s, cy0 + j * s - (j === 0 ? 0 : 0) - S.p * 4, 9, '#ff6b6b'));
      U.ball(ctx, cx0, cy0 - S.p * 18, 8, '#7ee0ff');
      g.text('Ba²⁺', cx0 - s, cy0 - s - 20, { align: 'center', size: 11, color: COL.a1 }); g.text('O²⁻', cx0 + s + 18, cy0, { size: 11, color: COL.h }); g.text('Ti⁴⁺', cx0 + 14, cy0 - S.p * 18, { size: 11, color: COL.efn });
      if (Math.abs(S.p) > 0.05) g.arrow(cx0 - 40, cy0 + S.p * 30, cx0 - 40, cy0 - S.p * 30, COL.ef, 2.5); g.text('P', cx0 - 54, cy0, { color: COL.ef, bold: true });
      g.arrow(r.x + r.w - 24, cy0 + 30 * (S.E || 0), r.x + r.w - 24, cy0 - 30 * (S.E || 0), COL.field, 2); g.text('E', r.x + r.w - 14, cy0, { color: COL.field });
      const Pp = g.plot({ x: a + 12, y: 6, w: b, h: h - 12 }, { x: [-1.4, 1.4], y: [-0.5, 0.8], xl: 'P', yl: 'F(P) − EP', title: P.ord === '2' ? tr('朗道自由能 F = a(T−T₀)P² + bP⁴', 'Landau free energy F = a(T−T₀)P² + bP⁴') : tr('一级：F = a(T−T₀)P² − |b|P⁴ + cP⁶', 'First order: F = a(T−T₀)P² − |b|P⁴ + cP⁶') });
      Pp.fn((p) => M.F(p, S.E || 0), COL.a2, 2.2, null, 300); Pp.fn((p) => M.F(p, 0), COL.dim, 1, [4, 3], 300);
      Pp.dot(S.p, M.F(S.p, S.E || 0), COL.ef, 7);
      const Q = g.plot({ x: a + b + 18, y: 6, w: w - a - b - 24, h: h - 12 }, { x: [-1.25, 1.25], y: [-1.3, 1.3], xl: 'E', yl: 'P', zeroY: true, title: tr('电滞回线 P–E', 'Hysteresis loop P–E') });
      Q.curve(S.tr.map((q) => q[0]), S.tr.map((q) => q[1]), COL.a3, 1.8); Q.vline(0, COL.grid, [2, 2]); Q.dot(S.E || 0, S.p, COL.ef, 6);
    },
    caption(P, M) {
      const ps = M.Ps(P.t), tc = P.ord === '2' ? 1 : 1.25;
      return [`T/T₀ = ${P.t}：平衡自发极化 P_s = ${ps.toFixed(2)}。${P.t < tc ? '自由能有两个对称的极小——极化可朝上或朝下；外加电场把一个谷压低，翻转需要越过势垒，所以 P–E 回线有矫顽场与剩余极化（铁电存储器 FeRAM 正是用这两个状态存 0/1）。' : '高于转变温度，零场下 P = 0 是平衡态（顺电相）；一级模型在转变点附近还可有亚稳极小值。'}${P.ord === '1' ? '一级相变在 T_C = 1.25 T₀ 处 P_s 突然跳到非零，且存在热滞。' : ''} 顺电相 ε ∝ 1/(T − T₀)（居里–外斯），近 T₀ 处介电常数可达上万——多层陶瓷电容正是靠它。`,
        `T/T₀ = ${P.t}: equilibrium spontaneous polarisation P_s = ${ps.toFixed(2)}. ${P.t < tc ? 'The free energy has two symmetric minima — polarisation up or down; a field lowers one well, but switching must cross a barrier, so the P–E loop shows a coercive field and remanent polarisation (FeRAM stores 0/1 in these two states).' : 'Above the transition P = 0 is the zero-field equilibrium (paraelectric). The first-order model can retain metastable minima near the transition.'}${P.ord === '1' ? ' A first-order transition at T_C = 1.25 T₀ makes P_s jump discontinuously, with thermal hysteresis.' : ''} In the paraelectric phase ε ∝ 1/(T − T₀) (Curie–Weiss), reaching tens of thousands near T₀ — the basis of multilayer ceramic capacitors.`];
    },
  });

  /* ───── piezoelectricity ───── */
  L.define('piezoelectricity', {
    choices: [
      { k: 'lat', zh: '晶体结构', en: 'Structure', opts: [['hex', '无对称中心（石英型六元环）', 'No inversion centre (quartz-like ring)'], ['sq', '有对称中心（NaCl 型）', 'Centrosymmetric (NaCl-like)']], def: 'hex' },
      { k: 'mode', zh: '加载', en: 'Loading', opts: [['osc', '交变应力', 'Oscillating stress'], ['st', '静态（滑块）', 'Static (slider)']], def: 'osc' },
    ],
    params: [{ k: 's', zh: '应变 ε_xx（压为负）', en: 'Strain ε_xx (compressive < 0)', min: -0.15, max: 0.15, step: 0.005, def: -0.1 }],
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 2; },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.62);
      const s = P.mode === 'osc' ? Math.abs(P.s) * Math.sin(S.ph) : P.s;
      const r = g.panel(6, 6, lw, h - 12, P.lat === 'hex' ? tr('沿 x 挤压六元环：轴上离子比斜向离子移动得多 → 正负电荷中心分离', 'Squeezing the ring along x: on-axis ions move more than oblique ones → charge centres separate') : tr('有对称中心：任何均匀形变都保持反演对称，偶极矩为零', 'With an inversion centre: any uniform strain keeps the symmetry, so no dipole'));
      const cell = P.lat === 'hex' ? 118 : 100, nx = 3, ny = 2, ox = r.x + 130, oy = r.y + 120;
      let dip = 0;
      const ion = (x, y, q) => { U.ball(ctx, x, y, q > 0 ? 8 : 11, q > 0 ? '#e9895f' : '#5fb3ff'); };
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cxp = ox + i * cell * (1 + s) * 1.15, cyp = oy + j * cell * (1 - 0.3 * s) * 0.95;
        if (P.lat === 'hex') {
          const R0 = cell * 0.36; let d = 0;
          const pts = [];
          for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, onAx = k === 0 || k === 3, x = Math.cos(a) * R0 * (1 + (onAx ? s : s / 2)), y = Math.sin(a) * R0 * (1 - 0.3 * s); const q = k % 2 ? -1 : 1; pts.push([cxp + x, cyp + y, q]); d += q * x; }
          ctx.strokeStyle = '#56657a'; ctx.lineWidth = 2; ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.stroke();
          pts.forEach((p) => ion(p[0], p[1], p[2])); dip += d / R0;
          const cp = [0, 0], cn = [0, 0]; pts.forEach((p) => { const c = p[2] > 0 ? cp : cn; c[0] += (p[0] - cxp) / 3; c[1] += (p[1] - cyp) / 3; });
          const X = (v) => cxp + v * 8; ctx.fillStyle = '#e9895f'; ctx.fillRect(X(cp[0]) - 3, cyp - 3, 6, 6); ctx.fillStyle = '#5fb3ff'; ctx.fillRect(X(cn[0]) - 3, cyp - 3, 6, 6);
          if (Math.abs(cp[0] - cn[0]) > 0.2) g.arrow(X(cn[0]), cyp, X(cp[0]), cyp, COL.ef, 2, 5);
        } else {
          const a0 = cell * 0.3;
          [[-1, -1, 1], [1, -1, -1], [1, 1, 1], [-1, 1, -1]].forEach(([u, v, q]) => ion(cxp + u * a0 * (1 + s), cyp + v * a0 * (1 - 0.3 * s), q));
        }
      }
      const pol = P.lat === 'hex' ? dip / (nx * ny) : 0;   // = s per ring (analytic: Σqx = R0·s)
      const top = r.y + 34, bot = r.y + r.h - 40, left = ox - 50, right = ox + (nx - 1) * cell * (1 + s) * 1.15 + 50;
      g.rect(left - 14, top, 8, bot - top, 'rgba(200,200,200,0.4)'); g.rect(right + 6, top, 8, bot - top, 'rgba(200,200,200,0.4)');
      const nq = Math.round(Math.abs(pol) * 60);
      for (let k = 0; k < nq; k++) { const y = top + 10 + k * (bot - top - 20) / Math.max(1, nq - 1); g.text(pol > 0 ? '+' : '−', right + 22, y, { color: pol > 0 ? '#e9895f' : '#5fb3ff', bold: true }); g.text(pol > 0 ? '−' : '+', left - 22, y, { color: pol > 0 ? '#5fb3ff' : '#e9895f', bold: true, align: 'right' }); }
      g.arrow(r.x + 14, r.y + r.h / 2, r.x + 34 - 30 * Math.min(0, s) * 3, r.y + r.h / 2, s < 0 ? COL.field : COL.dim, 2); g.arrow(r.x + r.w - 14, r.y + r.h / 2, r.x + r.w - 34 + 30 * Math.min(0, s) * 3, r.y + r.h / 2, s < 0 ? COL.field : COL.dim, 2);
      g.text(tr(`电压表：${(pol * 1000).toFixed(0)} mV（示意）`, `Voltmeter: ${(pol * 1000).toFixed(0)} mV (schematic)`), r.x + r.w / 2, r.y + r.h - 16, { align: 'center', color: COL.ef, bold: true });
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [-0.16, 0.16], y: [-0.18, 0.18], xl: tr('应变 ε_xx', 'strain ε_xx'), yl: tr('极化 P（任意单位）', 'polarisation P (arb.)'), zeroY: true, title: tr('线性压电响应 P = d·σ', 'Linear piezo response P = d·σ') });
      Pp.fn((x) => x, COL.a3, 2.2); Pp.fn(() => 0, COL.a4, 2, [5, 3]); Pp.dot(s, pol, COL.ef, 6);
      g.legend(lw + 70, h - 44, [[COL.a3, tr('无对称中心', 'non-centrosymmetric'), 'line'], [COL.a4, tr('有对称中心', 'centrosymmetric'), 'dash']], w - lw - 80);
    },
    caption(P) {
      return [P.lat === 'hex' ? '石英这类晶体缺少反演中心：受压时正负离子的“重心”沿不同路径移动，产生净偶极矩和表面电荷（正压电效应）；反过来加电压会形变（逆压电效应）。石英 d₁₁ ≈ 2.3 pC/N，频率极其稳定，用作钟表与手机的晶振；PZT 陶瓷 d₃₃ 可达 300–600 pC/N，用于超声探头和打火器。' : '在有反演中心的晶体里，把 r → −r 后晶体不变，而极化 P 必须变号——唯一可能是 P = 0。所以 32 种晶体点群中只有缺少反演中心的 21 种点群缺少反演中心，其中 20 种可以压电，432 点群例外。',
        P.lat === 'hex' ? 'Crystals such as quartz lack an inversion centre: under stress the “centres of gravity” of the positive and negative ions move differently, producing a net dipole and surface charge (direct piezo effect); conversely an applied voltage deforms the crystal (converse effect). Quartz has d₁₁ ≈ 2.3 pC/N and is extremely stable — the oscillator in watches and phones; PZT ceramics reach d₃₃ ≈ 300–600 pC/N for ultrasound probes and gas lighters.' : 'With an inversion centre the crystal is unchanged by r → −r, while the polarisation must flip sign — so P = 0. Of the 32 crystal point groups 21 lack inversion symmetry. Of these, 20 are piezoelectric, with 432 the exception.'];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
