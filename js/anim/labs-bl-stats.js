/* 格物 SolidLab — ported from 能带 BandLab — labs: carrier statistics (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const KT = (T) => 8.617333e-5 * T;
  const MATS = {   // Eg(T) Varshni [Eg0, α, β], Nc, Nv at 300 K, DOS masses
    si: { n: 'Si', v: [1.17, 4.73e-4, 636], Nc: 2.86e19, Nv: 3.10e19 * 0.335, mn: 1.08, mp: 0.81 },
    ge: { n: 'Ge', v: [0.7437, 4.774e-4, 235], Nc: 1.04e19, Nv: 6.0e18, mn: 0.55, mp: 0.37 },
    gaas: { n: 'GaAs', v: [1.519, 5.405e-4, 204], Nc: 4.7e17, Nv: 9.0e18, mn: 0.067, mp: 0.48 },
    gan: { n: 'GaN', v: [3.507, 9.09e-4, 830], Nc: 2.3e18, Nv: 4.6e19, mn: 0.2, mp: 1.4 },
  };
  const Eg = (m, T) => m.v[0] - m.v[1] * T * T / (T + m.v[2]);
  const ni = (m, T) => m === MATS.si ? root.SolidPhys.ni('si', T) : Math.sqrt(m.Nc * m.Nv) * Math.pow(T / 300, 1.5) * Math.exp(-Eg(m, T) / (2 * KT(T)));
  root.SolidX = root.SolidX || {}; Object.assign(root.SolidX, { STATMATS: MATS, EgT: Eg, niT: ni });

  /* Fermi–Dirac integral 𝓕½(η) normalised (→ e^η for η ≪ 0) */
  function F12(eta) { return root.SolidPhys.stats.F12(eta); }
  root.SolidX.F12 = root.SolidX.F12 || F12;

  /* ───── intrinsic ───── */
  L.define('intrinsic_semi', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(MATS).map((k) => [k, MATS[k].n, MATS[k].n]), def: 'si' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 150, max: 800, step: 5, def: 300, unit: 'K' }],
    model(P) {
      const m = MATS[P.m], eg = Eg(m, P.T), kT = KT(P.T);
      const Ei = eg / 2 + 0.5 * kT * Math.log(m.Nv / m.Nc);   // above Ev
      return { m, eg, kT, Ei, ni: ni(m, P.T) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.55), kT = M.kT, eg = M.eg;
      // left: g(E), f(E), n(E) classic figure, E vertical
      const r = g.panel(6, 6, lw, h - 12, tr('态密度 × 占据几率 = 载流子分布（能量竖直向上）', 'DOS × occupation = carrier distribution (energy up)'));
      const ep = 0.25, Emin = -ep, Emax = eg + ep, sy = (E) => r.y + r.h - 20 - (E - Emin) / (Emax - Emin) * (r.h - 46);
      const c1 = r.x + 20, c2 = r.x + r.w * 0.36, c3 = r.x + r.w * 0.68, cw = r.w * 0.28;
      g.text('g(E)', c1 + cw / 2, r.y + 32, { size: 12, color: COL.dim, align: 'center' }); g.text('f(E)', c2 + cw / 2, r.y + 32, { size: 12, color: COL.dim, align: 'center' }); g.text('n(E), p(E)', c3 + cw / 2, r.y + 32, { size: 12, color: COL.dim, align: 'center' });
      [c1, c2, c3].forEach((c) => { g.line(c, sy(Emin), c, sy(Emax), COL.axis); });
      [[eg, COL.ec, 'E_c'], [0, COL.ev, 'E_v'], [M.Ei, COL.ef, 'E_F = E_i']].forEach(([E, c, s]) => { g.line(c1 - 6, sy(E), c3 + cw, sy(E), c, 1, E === M.Ei ? [6, 4] : [2, 3]); g.text(s, c3 + cw, sy(E) - 8, { size: 10.5, color: c, align: 'right' }); });
      const dosScale = Math.max(M.m.Nc, M.m.Nv) * Math.sqrt(ep);
      const gc = (E) => M.m.Nc / dosScale * Math.sqrt(Math.max(E - eg, 0));
      const gv = (E) => M.m.Nv / dosScale * Math.sqrt(Math.max(-E, 0));
      const f = (E) => 1 / (1 + Math.exp((E - M.Ei) / kT));
      const pathX = (fn, x0, sc) => { g.ctx.beginPath(); for (let i = 0; i <= 200; i++) { const E = Emin + (Emax - Emin) * i / 200; const x = x0 + clamp(fn(E) * sc, 0, cw); i ? g.ctx.lineTo(x, sy(E)) : g.ctx.moveTo(x, sy(E)); } g.ctx.stroke(); };
      g.ctx.lineWidth = 2; g.ctx.strokeStyle = COL.ec; pathX(gc, c1, cw * 0.75); g.ctx.strokeStyle = COL.ev; pathX(gv, c1, cw * 0.75);
      g.ctx.strokeStyle = COL.ef; pathX(f, c2, cw);
      // n(E), p(E) scaled for visibility
      const nE = (E) => gc(E) * f(E), pE = (E) => gv(E) / (1 + Math.exp((M.Ei - E) / kT));
      let mx = 1e-300; for (let i = 0; i <= 200; i++) { const E = Emin + (Emax - Emin) * i / 200; mx = Math.max(mx, nE(E), pE(E)); }
      g.ctx.fillStyle = 'rgba(78,168,255,0.55)'; g.ctx.strokeStyle = COL.e; pathX((E) => nE(E) / mx, c3, cw * 0.95);
      g.ctx.strokeStyle = COL.h; pathX((E) => pE(E) / mx, c3, cw * 0.95);
      g.text(tr(`（右栏放大 ${sci(1 / mx, 1)} 倍）`, `(right column ×${sci(1 / mx, 1)})`), c3 + cw / 2, r.y + r.h - 8, { size: 10, color: COL.dim, align: 'center' });
      // dots of carriers
      for (let i = 0; i < 10; i++) { const E = eg + kT * (0.5 + 1.5 * ((i * 0.618 + S.t * 0.05) % 1)); g.electron(c3 + 6 + ((i * 37) % 40), sy(E), 3.5); const Eh = -kT * (0.5 + 1.5 * ((i * 0.382 + S.t * 0.05) % 1)); g.hole(c3 + 6 + ((i * 53) % 40), sy(Eh), 3.5); }
      // right: ni vs 1000/T
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [1.2, 6.7], y: [-40, 20], title: tr('本征载流子浓度 nᵢ(T)', 'Intrinsic density nᵢ(T)'), xl: '1000 / T (K⁻¹)', yl: 'log₁₀(nᵢ / cm⁻³)' });
      const cols = { si: COL.a4, ge: COL.a1, gaas: COL.a3, gan: COL.a2 };
      Object.keys(MATS).forEach((k) => { Pp.fn((x) => Math.log10(ni(MATS[k], 1000 / x)), cols[k], k === P.m ? 2.4 : 1.2, k === P.m ? null : [4, 3]); });
      g.legend(Pp.X1 - 58, Pp.Y1 + 14, Object.keys(MATS).map((k) => [cols[k], MATS[k].n, 'line']));
      Pp.dot(1000 / P.T, Math.log10(M.ni), COL.ef, 6);
    },
    caption(P, M) {
      const shift = ((M.Ei - M.eg / 2) * 1000).toFixed(1), n = sci(M.ni, 3);
      return [`${M.m.n}，${P.T} K：E_g = ${M.eg.toFixed(3)} eV，nᵢ = ${n} cm⁻³。本征能级相对带隙中点偏移 ${shift} meV，按 (kT/2)ln(N_v/N_c) 计算。曲线采用非简并抛物线能带近似，Si 的 nᵢ 在 300 K 校准至 9.65×10⁹ cm⁻³。`,
        `${M.m.n}, ${P.T} K: E_g = ${M.eg.toFixed(3)} eV and nᵢ = ${n} cm⁻³. The intrinsic level is shifted ${shift} meV from midgap by (kT/2)ln(N_v/N_c). The curves use nondegenerate parabolic bands, with Si nᵢ calibrated to 9.65×10⁹ cm⁻³ at 300 K.`];
    },
  });

})(typeof window !== 'undefined' ? window : globalThis);
