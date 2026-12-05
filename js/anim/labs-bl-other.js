/* 格物 SolidLab — ported from 能带 BandLab — labs: thermoelectric, magnetoresistance, piezoresistance, amorphous (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const kB = 8.617333e-5;

  /* unnormalised Fermi integral ∫₀^∞ x^j/(1+e^{x−η}) dx (j ≥ 0) */
  function Fj(j, eta) { const top = Math.max(eta, 0) + 40, N = 600, h = top / N; let s = 0; for (let i = 0; i < N; i++) { const x = (i + 0.5) * h; s += Math.pow(x, j) / (1 + Math.exp(clamp(x - eta, -700, 700))); } return s * h; }

  /* ───── seebeck ───── */
  function seebeck(N, T, r) {   // n-Si, returns S (V/K, negative), eta
    const Nc = 2.8e19 * Math.pow(T / 300, 1.5), target = N / Nc * Math.sqrt(Math.PI) / 2;
    let lo = -40, hi = 40; for (let i = 0; i < 60; i++) { const c = (lo + hi) / 2; if (Fj(0.5, c) > target) hi = c; else lo = c; }
    const eta = (lo + hi) / 2, S = -kB * ((r + 2.5) * Fj(r + 1.5, eta) / ((r + 1.5) * Fj(r + 0.5, eta)) - eta);
    return { S, eta };
  }

  /* ───── magnetoresistance ───── */
  function twoBand(B, ne, mue, nh, muh) {   // cm⁻³, m²/Vs → ρxx, ρxy (rel.)
    const se = ne * mue, sh = nh * muh, xe = mue * B, xh = muh * B;
    const sxx = se / (1 + xe * xe) + sh / (1 + xh * xh), sxy = -se * xe / (1 + xe * xe) + sh * xh / (1 + xh * xh);
    return { rxx: sxx / (sxx * sxx + sxy * sxy), rxy: sxy / (sxx * sxx + sxy * sxy) };
  }
  L.define('magnetoresistance', {
    choices: [{ k: 'geo', zh: '几何', en: 'Geometry', opts: [['bar', '长霍尔条', 'long Hall bar'], ['corb', '科尔比诺圆盘', 'Corbino disk']], def: 'corb' }],
    params: [
      { k: 'B', zh: '磁场 B', en: 'Magnetic field B', min: 0, max: 1, step: 0.005, def: 0.2, unit: 'T' },
      { k: 'mu', zh: '电子迁移率 μ_n', en: 'Electron mobility μ_n', min: 1000, max: 80000, def: 70000, unit: 'cm²/V·s', log: true },
      { k: 'ph', zh: '空穴/电子浓度比 p/n', en: 'Hole/electron ratio p/n', min: 0, max: 2, step: 0.01, def: 0 },
    ],
    model(P) {
      const mue = P.mu * 1e-4, muh = mue / 20, cv = [];
      // ideal Corbino: radial current, no Hall field → ρ ∝ 1/σ_rr summed over both carriers
      const srr = (B) => mue / (1 + (mue * B) ** 2) + P.ph * muh / (1 + (muh * B) ** 2), corbMR = (B) => srr(0) / srr(B) - 1;
      const barMR = (B) => (P.ph === 0 ? 0 : twoBand(B, 1, mue, P.ph, muh).rxx / twoBand(0, 1, mue, P.ph, muh).rxx - 1);
      for (let i = 0; i <= 200; i++) { const B = i / 200; cv.push([B, corbMR(B) * 100, barMR(B) * 100]); }
      return { mue, cv, corb: corbMR(P.B), phys: barMR(P.B), th: Math.atan(mue * P.B) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.42);
      const r = g.panel(6, 6, lw, h - 12, P.geo === 'corb' ? tr('科尔比诺圆盘：霍尔角无法抵消', 'Corbino disk: Hall angle never cancelled') : tr('长霍尔条：霍尔场抵消洛伦兹力', 'Long Hall bar: Hall field cancels Lorentz force'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10;
      if (P.geo === 'corb') {
        const R0 = 22, R1 = Math.min(r.w, r.h) / 2 - 30;
        g.ctx.fillStyle = '#1f2d3d'; g.ctx.beginPath(); g.ctx.arc(cx, cy, R1, 0, 7); g.ctx.fill(); g.ctx.fillStyle = '#9aa4b1'; g.ctx.beginPath(); g.ctx.arc(cx, cy, R0, 0, 7); g.ctx.fill();
        g.ctx.strokeStyle = '#9aa4b1'; g.ctx.lineWidth = 5; g.ctx.beginPath(); g.ctx.arc(cx, cy, R1, 0, 7); g.ctx.stroke(); g.ctx.lineWidth = 1;
        const tth = Math.tan(M.th);
        for (let k = 0; k < 10; k++) {
          const a0 = k * Math.PI / 5; g.ctx.strokeStyle = 'rgba(78,168,255,0.35)'; g.ctx.beginPath();
          for (let i = 0; i <= 60; i++) { const rr = R0 + (R1 - R0) * i / 60, a = a0 + tth * Math.log(rr / R0); i ? g.ctx.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)) : g.ctx.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } g.ctx.stroke();
          const f = (S.t * 0.25 + k * 0.13) % 1, rr = R0 + (R1 - R0) * f, a = a0 + tth * Math.log(rr / R0); g.electron(cx + rr * Math.cos(a), cy + rr * Math.sin(a), 3.5);
        }
        g.text(tr(`电子路径变长：ρ(B)/ρ₀ = σ_rr(0)/σ_rr(B) = ${(1 + M.corb).toFixed(2)}${P.ph > 0 ? '（含空穴）' : ' = 1 + (μB)²'}`, `electron paths lengthen: ρ(B)/ρ₀ = σ_rr(0)/σ_rr(B) = ${(1 + M.corb).toFixed(2)}${P.ph > 0 ? ' (incl. holes)' : ' = 1 + (μB)²'}`), r.x + 12, r.y + r.h - 18, { size: 12, color: COL.ef, maxW: r.w - 24 });
      } else {
        const x0 = r.x + 20, x1 = r.x + r.w - 20, y0 = cy - 50, y1 = cy + 50;
        g.rect(x0, y0, x1 - x0, y1 - y0, '#1f2d3d', '#4a5a70');
        const sh = clamp(M.th / 1.4, 0, 1);
        for (let i = 0; i < 6; i++) { const yy = y0 + 12 + i * 15; g.text('−', x0 + 8 + i * ((x1 - x0) / 6), y0 - 6, { size: 12, color: COL.e, alpha: sh }); g.text('+', x0 + 8 + i * ((x1 - x0) / 6), y1 + 14, { size: 12, color: COL.h, alpha: sh }); }
        for (let i = 0; i < 14; i++) { const f = (S.t * 0.2 + i * 0.071) % 1, yy = y0 + 10 + (i % 7) * 13 + (P.ph > 0 ? 4 * Math.sin(S.t * 8 + i) * sh : 0); g.electron(x1 - f * (x1 - x0), yy, 3.5); }
        g.text(tr(P.ph > 0 ? `两种载流子：霍尔场只能平均抵消，ρ 增大 ${(M.phys * 100).toFixed(1)}%` : '单一载流子：Δρ = 0（无几何磁阻）', P.ph > 0 ? `two carrier types: the Hall field only cancels on average, ρ rises ${(M.phys * 100).toFixed(1)}%` : 'single carrier: Δρ = 0 (no geometric MR)'), r.x + 12, r.y + r.h - 18, { size: 12, color: COL.ef, maxW: r.w - 24 });
      }
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0, 1], y: [0.01, 1e5], logy: true, title: tr('Δρ/ρ₀（%，对数坐标）', 'Δρ/ρ₀ (%, log scale)'), xl: 'B (T)', yl: 'Δρ/ρ₀ (%)' });
      Pp.curve(M.cv.map((c) => c[0]), M.cv.map((c) => c[1]), COL.a1, 2.2);
      Pp.curve(M.cv.map((c) => c[0]), M.cv.map((c) => c[2]), COL.a3, 2.2);
      Pp.vline(P.B, COL.ef, [4, 3]);
      g.legend(Pp.X0 + 10, Pp.Y1 + 12, P.ph > 0 ? [[COL.a1, tr('科尔比诺', 'Corbino'), 'line'], [COL.a3, tr('霍尔条（两种载流子）', 'Hall bar (two carriers)'), 'line']] : [[COL.a1, tr('科尔比诺 (μB)²', 'Corbino (μB)²'), 'line'], [COL.dim, tr('霍尔条：恒为 0（不在对数轴上）', 'Hall bar: exactly 0 (off the log axis)'), 'dash']], Pp.X1 - Pp.X0 - 20);
    },
    caption(P, M) { return [`μ_n = ${P.mu.toFixed(0)} cm²/V·s，B = ${P.B} T：霍尔角 θ = arctan(μB) = ${(M.th * 180 / Math.PI).toFixed(1)}°。磁阻的大小由 μB 决定——所以高迁移率的 InSb、石墨烯做磁传感器。单一载流子+长样品时 Δρ = 0；真实材料的正磁阻来自多种载流子或速度分布（τ 依赖能量）。此处：科尔比诺 +${(M.corb * 100).toPrecision(3)}%，霍尔条 +${(M.phys * 100).toPrecision(3)}%。`, `μ_n = ${P.mu.toFixed(0)} cm²/V·s, B = ${P.B} T: Hall angle θ = arctan(μB) = ${(M.th * 180 / Math.PI).toFixed(1)}°. MR is set by μB — hence high-mobility InSb and graphene in magnetic sensors. With one carrier in a long bar Δρ = 0; real positive MR comes from several carrier types or a spread of velocities (energy-dependent τ). Here: Corbino +${(M.corb * 100).toPrecision(3)}%, Hall bar +${(M.phys * 100).toPrecision(3)}%.`]; },
  });

  /* ───── piezoresistance ───── */
  const PI = { n: [-102.2, 53.4, -13.6], p: [6.6, -1.1, 138.1] };   // Smith 1954, 10⁻¹¹ Pa⁻¹
  const piL = (c, th) => c[0] - 2 * (c[0] - c[1] - c[2]) * Math.cos(th) ** 2 * Math.sin(th) ** 2;
  const piT = (c, th) => c[1] + 2 * (c[0] - c[1] - c[2]) * Math.cos(th) ** 2 * Math.sin(th) ** 2;

})(typeof window !== 'undefined' ? window : globalThis);
