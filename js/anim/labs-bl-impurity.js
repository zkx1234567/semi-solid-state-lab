/* 格物 SolidLab — ported from 能带 BandLab — labs: impurities & defect levels (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const KT = (T) => 8.617333e-5 * T;

  /* ───── hydrogenic_donor ───── */
  const HD = {
    sip: { n: 'Si:P', m: 0.26, er: 11.7, meas: 45, d: 1, host: 'Si', dop: 'P', a: 0.543 },
    sias: { n: 'Si:As', m: 0.26, er: 11.7, meas: 54, d: 1, host: 'Si', dop: 'As', a: 0.543 },
    sib: { n: 'Si:B', m: 0.39, er: 11.7, meas: 45, d: -1, host: 'Si', dop: 'B', a: 0.543 },
    geas: { n: 'Ge:As', m: 0.12, er: 16, meas: 12.7, d: 1, host: 'Ge', dop: 'As', a: 0.566 },
    gaas: { n: 'GaAs:Si', m: 0.067, er: 12.9, meas: 5.8, d: 1, host: 'GaAs', dop: 'Si', a: 0.565 },
  };
  L.define('doping', {
    choices: [{ k: 'm', zh: '杂质', en: 'Impurity', opts: Object.keys(HD).map((k) => [k, HD[k].n + (HD[k].d < 0 ? tr('（受主）', ' (acceptor)') : ''), HD[k].n + (HD[k].d < 0 ? ' (acceptor)' : '')]), def: 'sip' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 10, max: 400, step: 1, def: 60, unit: 'K' }],
    model(P) {
      const v = HD[P.m], E = 13.6057 * v.m / (v.er * v.er) * 1000, a = 0.0529177 * v.er / v.m;
      const donor = v.d > 0, material = v.host.toLowerCase(), N = 1e16;
      const dos = donor ? root.SolidPhys.Nc(material, P.T) : root.SolidPhys.Nv(material, P.T);
      // Single dopant, Boltzmann majority carriers, negligible minority carriers.
      const K = dos / (donor ? 2 : 4) * Math.exp(-v.meas / 1000 / KT(P.T));
      const n = 2 * N / (1 + Math.sqrt(1 + 4 * N / K));
      return { v, E, a, ion: n / N, cells: a / v.a };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.56);
      const r = g.panel(6, 6, lw, h - 12, tr(`${M.v.host} 晶格中的${M.v.d > 0 ? '施主' : '受主'} ${M.v.dop}：多出的${M.v.d > 0 ? '电子' : '空穴'}在大轨道上"绕核"`, `${M.v.d > 0 ? 'Donor' : 'Acceptor'} ${M.v.dop} in ${M.v.host}: the extra ${M.v.d > 0 ? 'electron' : 'hole'} orbits on a large orbit`));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sp = 26;
      g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 49); g.ctx.clip();
      for (let i = -12; i <= 12; i++) for (let j = -8; j <= 8; j++) {
        const x = cx + i * sp, y = cy + j * sp; if (i < 12) g.line(x, y, x + sp, y, '#2d3a4a', 2); if (j < 8) g.line(x, y, x, y + sp, '#2d3a4a', 2);
        if (i || j) U.ball(g.ctx, x, y, 5, '#6c8db0');
      }
      U.ball(g.ctx, cx, cy, 8, M.v.d > 0 ? COL.donor : COL.acceptor);
      g.text(M.v.d > 0 ? '+' : '−', cx, cy, { size: 12, bold: true, color: '#0b1a2b', align: 'center' });
      const R = M.cells * sp * 0.92;   // orbit radius in lattice spacings (a/√… schematic: one square = one lattice constant)
      const ionised = ((S.t * 0.15) % 1) < M.ion;
      g.ctx.strokeStyle = M.v.d > 0 ? 'rgba(78,168,255,0.35)' : 'rgba(255,107,107,0.35)'; g.ctx.setLineDash([5, 4]); g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.stroke(); g.ctx.setLineDash([]);
      const ang = S.t * 1.6;
      if (!ionised) { M.v.d > 0 ? g.electron(cx + R * Math.cos(ang), cy + R * Math.sin(ang), 6) : g.hole(cx + R * Math.cos(ang), cy + R * Math.sin(ang), 6); }
      else { const x = cx + R + ((S.t * 60) % (r.w / 2)); M.v.d > 0 ? g.electron(x, cy - 40, 6) : g.hole(x, cy - 40, 6); g.text(tr('已电离 → 自由载流子', 'ionised → free carrier'), cx + R + 8, cy - 60, { size: 11, color: COL.ef }); }
      g.ctx.restore();
      g.text(tr(`轨道半径 a* ≈ ${M.a.toFixed(2)} nm ≈ ${M.cells.toFixed(1)} 个晶格常数（一格 = a）`, `orbit radius a* ≈ ${M.a.toFixed(2)} nm ≈ ${M.cells.toFixed(1)} lattice constants (one square = a)`), r.x + 10, r.y + r.h - 14, { size: 11.5, color: COL.ef });
      // energy diagram
      const er = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('能级', 'Energy levels'));
      const yC = er.y + 70, yV = er.y + er.h - 60, x0 = er.x + 20, x1 = er.x + er.w - 20;
      g.rect(x0, er.y + 30, x1 - x0, yC - er.y - 30, 'rgba(95,179,255,0.18)'); g.line(x0, yC, x1, yC, COL.ec, 2); g.text('E_c', x1 - 4, yC - 10, { color: COL.ec, align: 'right' });
      g.rect(x0, yV, x1 - x0, er.y + er.h - 30 - yV, 'rgba(255,123,114,0.18)'); g.line(x0, yV, x1, yV, COL.ev, 2); g.text('E_v', x1 - 4, yV + 12, { color: COL.ev, align: 'right' });
      const pxPerMeV = (yV - yC) / 1120 * 6;   // stretched ×6 so shallow levels are visible
      const yl = M.v.d > 0 ? yC + M.v.meas * pxPerMeV : yV - M.v.meas * pxPerMeV, ym = M.v.d > 0 ? yC + M.E * pxPerMeV : yV - M.E * pxPerMeV;
      for (let x = x0 + 10; x < x1 - 10; x += 22) g.line(x, yl, x + 12, yl, M.v.d > 0 ? COL.donor : COL.acceptor, 2.5);
      g.line(x0 + 10, ym, x1 - 10, ym, COL.dim, 1, [2, 3]);
      const color = M.v.d > 0 ? COL.donor : COL.acceptor, mid = (yC + yV) / 2;
      const rows = [
        [yl, mid - 31, color, tr(`实测束缚能 ${M.v.meas} meV`, `Measured binding energy ${M.v.meas} meV`)],
        [ym, mid - 10, COL.dim, tr(`类氢估计 ${M.E.toFixed(1)} meV`, `Hydrogenic estimate ${M.E.toFixed(1)} meV`)],
      ];
      rows.forEach(([level, y, c, label], i) => {
        const x = x0 + 8 + i * 9;
        g.line(x, level, x, y, c, 1); g.line(x, y, x0 + 29, y, c, 1);
        g.text(label, x0 + 33, y, { size: 12, color: c });
      });
      g.text(tr('带边附近能量间距放大 6×', 'Near-edge spacing magnified ×6'), x0 + 33, mid + 16, { size: 11, color: COL.dim });
      g.text(tr(`N = 10¹⁶ cm⁻³，T = ${P.T} K：电离 ${(M.ion * 100).toFixed(1)}%`, `N = 10¹⁶ cm⁻³, T = ${P.T} K: ${(M.ion * 100).toFixed(1)}% ionised`), x0 + 33, mid + 39, { size: 12, color: COL.ef, bold: true });
    },
    caption(P, M) { return [`把氢原子公式中 m₀ → m*、ε₀ → ε_rε₀：E = 13.6 eV × (m*/m₀)/ε_r² = ${M.E.toFixed(1)} meV，a* = 0.053 nm × ε_r/(m*/m₀) = ${M.a.toFixed(2)} nm。实测 ${M.v.meas} meV。电离率采用孤立杂质和玻尔兹曼近似。差别来自杂质核附近的"中心胞修正"（化学位移），所以 Si 中 P、As、Sb 能级不同。`, `Hydrogen with m₀ → m* and ε₀ → ε_rε₀: E = 13.6 eV × (m*/m₀)/ε_r² = ${M.E.toFixed(1)} meV, a* = 0.053 nm × ε_r/(m*/m₀) = ${M.a.toFixed(2)} nm. Measured binding energy is ${M.v.meas} meV. The ionisation estimate uses isolated dopants and Boltzmann statistics. the difference is the central-cell (chemical) shift, which is why P, As and Sb levels in Si differ.`]; },
  });

  /* ───── deep_levels ───── */
  const DL = [['au_a', 'Au（受主）', 'Au (acceptor)', 1.12 - 0.54], ['au_d', 'Au（施主）', 'Au (donor)', 0.35], ['fe', 'Fe_i（施主）', 'Fe_i (donor)', 0.39], ['pt', 'Pt（受主）', 'Pt (acceptor)', 1.12 - 0.23], ['cu', 'Cu', 'Cu', 0.52], ['zn', 'Zn（受主）', 'Zn (acceptor)', 0.31]];

})(typeof window !== 'undefined' ? window : globalThis);
