/* 格物 SolidLab — ported from 能带 BandLab — labs: optical properties (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, eng, clamp, tr } = U;
  const KT = (T) => 8.617333e-5 * T, HC = 1239.84;

  /* Airy Ai(x): power series for |x| ≤ 5, asymptotics beyond (enough for plotting) */
  function airy(x) {
    if (x > 5) { const z = (2 / 3) * Math.pow(x, 1.5); return Math.exp(-z) / (2 * Math.sqrt(Math.PI) * Math.pow(x, 0.25)) * (1 - 5 / (72 * z)); }
    if (x < -6) { const ax = -x, z = (2 / 3) * Math.pow(ax, 1.5); return (Math.sin(z + Math.PI / 4) - 5 / (72 * z) * Math.cos(z + Math.PI / 4)) / (Math.sqrt(Math.PI) * Math.pow(ax, 0.25)); }
    const c1 = 0.355028053887817, c2 = 0.258819403792807; let f = 1, g = x, s = 1, t = x, k = 1;
    for (let n = 1; n < 60; n++) { f *= x * x * x / ((3 * n - 1) * (3 * n)); g *= x * x * x / ((3 * n) * (3 * n + 1)); s += f; t += g; if (Math.abs(f) + Math.abs(g) < 1e-16) break; k++; }
    void k; return c1 * s - c2 * t;
  }
  function airyP(x) { const h = 1e-4; return (airy(x + h) - airy(x - h)) / (2 * h); }
  // prefer SolidPhys's Airy pair (continuous analytic derivative across its branch points); keep the local series as fallback
  const BPA = root.SolidPhys && root.SolidPhys.optics && root.SolidPhys.optics.airy;
  const AiAip = (x) => { if (BPA) { const r = BPA(x); return [r.Ai, r.Aip]; } return [airy(x), airyP(x)]; };
  root.SolidX = root.SolidX || {}; root.SolidX.airy = airy;

  /* ───── optical_constants ───── */
  const NK = {   // λ (nm), n, k — rounded literature values (Green 2008 for Si; Aspnes for GaAs, Ge)
    // Si: κ from Green 2008 α(λ) every 50 nm (κ = αλ/4π)
    si: [[300, 5.0, 4.13], [350, 5.48, 2.9], [400, 5.57, 0.303], [450, 4.67, 0.0913], [500, 4.30, 0.0442], [550, 4.08, 0.028], [600, 3.94, 0.0198], [650, 3.85, 0.0145], [700, 3.78, 0.0106], [750, 3.73, 0.0078], [800, 3.68, 0.0054], [850, 3.65, 0.0036], [900, 3.62, 0.0022], [950, 3.60, 0.0012], [1000, 3.57, 0.0005], [1050, 3.56, 0.000136], [1100, 3.54, 3.1e-5], [1150, 3.53, 2.8e-6], [1200, 3.52, 1e-8]],
    gaas: [[300, 3.6, 2.0], [350, 3.5, 2.1], [400, 4.37, 2.15], [450, 4.73, 0.8], [500, 4.38, 0.48], [600, 3.94, 0.23], [700, 3.77, 0.11], [800, 3.68, 0.075], [850, 3.65, 0.03], [870, 3.6, 0.005], [900, 3.55, 1e-6], [1200, 3.45, 1e-8]],
    ge: [[300, 3.9, 3.4], [400, 4.1, 2.2], [500, 4.3, 2.4], [600, 5.6, 2.2], [700, 5.4, 1.1], [800, 5.0, 0.65], [1000, 4.6, 0.37], [1200, 4.4, 0.25], [1400, 4.3, 0.12], [1550, 4.27, 0.006], [1800, 4.2, 1e-5]],
  };
  const interpNK = (m, lam) => { const t = NK[m]; if (lam <= t[0][0]) return t[0].slice(1); for (let i = 1; i < t.length; i++) if (lam <= t[i][0]) { const a = t[i - 1], b = t[i], f = (lam - a[0]) / (b[0] - a[0]); return [a[1] + f * (b[1] - a[1]), Math.exp(Math.log(a[2]) + f * (Math.log(b[2]) - Math.log(a[2])))]; } return t[t.length - 1].slice(1); };

  /* ───── exciton ───── */
  // GaAs: isotropic average hole mass for the exciton (gives the measured 4.2 meV)
  const EXC = { gaas: ['GaAs', 1.519, 0.067, 0.22, 12.9], gan: ['GaN', 3.50, 0.20, 1.0, 9.5], zno: ['ZnO', 3.44, 0.24, 0.59, 8.1], cu2o: ['Cu₂O', 2.17, 0.99, 0.69, 7.5], si: ['Si', 1.17, 0.26, 0.39, 11.4] };
  L.define('exciton', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(EXC).map((k) => [k, EXC[k][0], EXC[k][0]]), def: 'gaas' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 2, max: 400, step: 1, def: 10, unit: 'K' }],
    model(P) {
      const [n, Eg, me, mh, er] = EXC[P.m], mu = me * mh / (me + mh), Rx = 13.6057 * mu / (er * er) * 1000, aX = 0.0529177 * er / mu;
      const G = 0.4 + 0.035 * P.T + (P.T > 50 ? 2.5 * (P.T / 300) ** 2 : 0);   // broadening meV (schematic: phonon)
      const NC = Math.max(90, Math.ceil(9 * Rx / (G / 3))), DE = 9 * Rx / NC;
      const alpha = (E) => {   // Elliott formula, E in meV relative to Eg
        let s = 0; for (let k = 1; k <= 8; k++) { const Ek = -Rx / (k * k); s += (4 * Math.PI / k ** 3) * Math.exp(-((E - Ek) ** 2) / (2 * G * G)) * Rx / (G * Math.sqrt(2 * Math.PI)) * 0.25; }
        // continuum samples spaced ≤ G/3 so the Gaussian convolution stays smooth; only samples within ±6G of E contribute
        let c = 0; const i0 = Math.max(0, Math.floor((E - 6 * G) / DE)), i1 = Math.min(NC - 1, Math.ceil((E + 6 * G) / DE)); for (let i = i0; i <= i1; i++) { const e = (i + 0.5) * DE + 0.01; const x = Math.PI / Math.sqrt(e / Rx); const somm = x / (1 - Math.exp(-x)) * Math.sqrt(e / Rx); c += somm * Math.exp(-((E - e) ** 2) / (2 * G * G)) / (G * Math.sqrt(2 * Math.PI)) * DE * (2 / 3); }
        return s + c;
      };
      const free = (E) => (E > 0 ? Math.sqrt(E / Rx) : 0) * 1;   // without Coulomb attraction (×arbitrary)
      return { n, Eg, Rx, aX, G, alpha, free, ion: KT(P.T) * 1000 / Rx };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.34);
      const r = g.panel(6, 6, lw, h - 12, tr('电子–空穴的"氢原子"', 'An electron–hole "hydrogen atom"'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 - 10, R = clamp(M.aX * 5, 25, r.w * 0.4), a = S.t * 1.5;
      const diss = ((S.t * 0.3) % 1) < Math.min(0.95, Math.exp(-1 / Math.max(M.ion, 1e-3)) * 1.2);
      g.ctx.strokeStyle = COL.grid; g.ctx.setLineDash([4, 4]); g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.stroke(); g.ctx.setLineDash([]);
      if (!diss) { g.electron(cx + R * Math.cos(a), cy + R * Math.sin(a), 6); g.hole(cx - R * Math.cos(a) * 0.4, cy - R * Math.sin(a) * 0.4, 6); }
      else { g.electron(cx + R * 1.4 + 20 * Math.sin(S.t), cy - 30, 6); g.hole(cx - R * 1.4, cy + 30 + 10 * Math.cos(S.t), 6); g.text(tr('热离解', 'thermally dissociated'), cx, cy + R + 30, { size: 11, color: COL.h, align: 'center' }); }
      const rows = [[tr('激子里德伯 R_X', 'exciton Rydberg R_X'), M.Rx.toFixed(1) + ' meV'], [tr('激子玻尔半径 a_X', 'exciton Bohr radius a_X'), M.aX.toFixed(1) + ' nm'], ['kT', (KT(P.T) * 1000).toFixed(1) + ' meV']];
      rows.forEach(([k, v], i) => { g.text(k, r.x + 12, r.y + r.h - 76 + i * 22, { size: 12, color: COL.dim }); g.text(v, r.x + r.w - 12, r.y + r.h - 76 + i * 22, { size: 12.5, align: 'right', bold: true }); });
      const E0 = -3 * M.Rx, E1 = 6 * M.Rx;
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [E0, E1], y: [0, 1.15], title: tr('吸收谱：分立激子峰 + 库仑增强的连续谱（Elliott 公式）', 'Absorption: discrete exciton lines + Coulomb-enhanced continuum (Elliott)'), xl: 'E − E_g (meV)', yl: tr('α（相对）', 'α (rel.)') });
      let mx = 1e-9; for (let i = 0; i <= 200; i++) mx = Math.max(mx, M.alpha(E0 + (E1 - E0) * i / 200));
      Pp.fn((E) => M.alpha(E) / mx, COL.a1, 2.2, null, 400); Pp.fn((E) => M.free(E) * (M.alpha(4 * M.Rx) / mx) / Math.sqrt(4) * 0.6, COL.dim, 1.2, [4, 3], 200);
      Pp.vline(-M.Rx, COL.ef, [3, 3], 'n = 1'); Pp.vline(-M.Rx / 4, COL.a3, [2, 3]); Pp.vline(0, COL.dim, [2, 3]);
      Pp.label(-M.Rx / 4, 0.86, 'n = 2', COL.a3, { size: 10, align: 'right' }); Pp.label(0, 0.78, 'E_g', COL.dim, { size: 10 });
    },
    caption(P, M) { const si = P.m === 'si' ? ['（Si 是间接带隙：真实吸收需要声子参与，激子"峰"实际是台阶状的边，这里只演示直接带边的 Elliott 形状。）', ' (Si is indirect: real absorption needs phonons and the exciton shows up as a step-like edge; only the direct-edge Elliott shape is shown here.)'] : P.m === 'gaas' ? ['（实测 4.2 ± 0.3 meV）', ' (measured 4.2 ± 0.3 meV)'] : ['', ''];
      return [`${M.n}：R_X = 13.6 eV·μ/ε_r² = ${M.Rx.toFixed(1)} meV${si[0]}，a_X = ${M.aX.toFixed(1)} nm。激子能级 E_n = E_g − R_X/n² 在带隙下方形成吸收峰；连续谱也被库仑吸引放大（Sommerfeld 因子）。kT ${M.ion > 1 ? '> ' : '< '}R_X：${M.ion > 1 ? '热离解使峰被抹平' : '激子稳定'}——ZnO（60 meV）、GaN（25 meV）在室温仍可见激子。`, `${M.n}: R_X = 13.6 eV·μ/ε_r² = ${M.Rx.toFixed(1)} meV${si[1]}, a_X = ${M.aX.toFixed(1)} nm. Exciton levels E_n = E_g − R_X/n² give peaks below the gap; the continuum is enhanced by the same attraction (Sommerfeld factor). kT ${M.ion > 1 ? '>' : '<'} R_X: ${M.ion > 1 ? 'thermal dissociation washes the peaks out' : 'excitons are stable'} — ZnO (60 meV) and GaN (25 meV) show excitons at room temperature.`]; },
  });

})(typeof window !== 'undefined' ? window : globalThis);
