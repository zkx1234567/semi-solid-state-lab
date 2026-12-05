/* 格物 SolidLab — ported from 能带 BandLab — labs: low-dimensional & quantum effects (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, eng, clamp, tr } = U;
  const HB = 0.0380998, KT = (T) => 8.617333e-5 * T;

  /* finite square well: bound states (energies eV, L nm) by bisection on the even/odd conditions */
  function finiteWell(V0, Lw, m) {
    const z0 = (Lw / 2) * Math.sqrt(m * V0 / HB), out = [];
    const f = (z, par) => (par ? Math.tan(z) - Math.sqrt(Math.max(z0 * z0 / (z * z) - 1, 0)) : -1 / Math.tan(z) - Math.sqrt(Math.max(z0 * z0 / (z * z) - 1, 0)));
    for (let n = 0; n * Math.PI / 2 < z0; n++) {
      const par = n % 2 === 0, a = n * Math.PI / 2 + 1e-9, b = Math.min((n + 1) * Math.PI / 2 - 1e-9, z0 - 1e-12);
      if (b <= a) break; let lo = a, hi = b;
      if (f(lo, par) * f(hi, par) > 0) continue;
      for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (f(lo, par) * f(c, par) <= 0) hi = c; else lo = c; }
      const z = (lo + hi) / 2, E = HB * Math.pow(2 * z / Lw, 2) / m; out.push({ E, z, par, k: 2 * z / Lw, kap: Math.sqrt(Math.max(0, m * (V0 - E) / HB)) });
    }
    return { levels: out, z0 };
  }
  /* transfer matrix on (ψ, ψ'/m) through piecewise-constant regions {V eV, w nm, m}; leads at V=0 (left) and VR (right) → transmission */
  function transfer(regions, E, mOut, VR) {
    VR = VR || 0; if (E <= 0 || E <= VR) return 0;
    let t00 = 1, t01 = 0, t10 = 0, t11 = 1;
    for (const r of regions) {
      const x = r.m * (E - r.V) / HB; let a, b, c, d;
      if (x > 1e-12) { const k = Math.sqrt(x), cs = Math.cos(k * r.w), sn = Math.sin(k * r.w); a = cs; b = r.m / k * sn; c = -k / r.m * sn; d = cs; }
      else if (x < -1e-12) { const k = Math.sqrt(-x), kw = Math.min(k * r.w, 300), ch = Math.cosh(kw), sh = Math.sinh(kw); a = ch; b = r.m / k * sh; c = k / r.m * sh; d = ch; }
      else { a = 1; b = r.m * r.w; c = 0; d = 1; }
      const n00 = a * t00 + b * t10, n01 = a * t01 + b * t11, n10 = c * t00 + d * t10, n11 = c * t01 + d * t11;
      t00 = n00; t01 = n01; t10 = n10; t11 = n11;
    }
    const ka = Math.sqrt(mOut * E / HB) / mOut, kb = Math.sqrt(mOut * (E - VR) / HB) / mOut;
    const re = ka * kb * t01 - t10, im = kb * t00 + ka * t11;
    return clamp(4 * ka * kb / (re * re + im * im), 0, 1);
  }
  root.SolidX = root.SolidX || {}; Object.assign(root.SolidX, { finiteWell, transfer });

  /* ───── superlattice ───── */
  function slBands(Lw, Lb, V0, m) {
    const d = Lw + Lb, Emax = V0 * 1.6;
    const f = (E) => { const a = Math.sqrt(m * E / HB);
      if (E < V0) { const b = Math.sqrt(m * (V0 - E) / HB), bb = Math.min(b * Lb, 40); return Math.cos(a * Lw) * Math.cosh(bb) + (b * b - a * a) / (2 * a * b) * Math.sin(a * Lw) * Math.sinh(bb); }
      const b = Math.sqrt(Math.max(m * (E - V0) / HB, 1e-12)); return Math.cos(a * Lw) * Math.cos(b * Lb) - (a * a + b * b) / (2 * a * b) * Math.sin(a * Lw) * Math.sin(b * Lb); };
    const g1 = (E) => Math.abs(f(E)) - 1;   // ≤ 0 inside an allowed band
    const bis = (g, lo, hi) => { let glo = g(lo); for (let k = 0; k < 60; k++) { const c = (lo + hi) / 2, gc = g(c); if (glo * gc <= 0) hi = c; else { lo = c; glo = gc; } } return (lo + hi) / 2; };
    // every band crosses f = 0 once (f runs from ±1 to ∓1), so a band can hide between grid points only together with a sign change of f
    const NG = 3000, E = (i) => 1e-6 + (Emax - 1e-6) * i / NG, edges = [];
    let open = g1(E(0)) <= 0 ? E(0) : null, fp = f(E(0)), gp = g1(E(0));
    for (let i = 1; i <= NG; i++) {
      const e0 = E(i - 1), e1 = E(i), fc = f(e1), gc = Math.abs(fc) - 1;
      if (gp > 0 && gc > 0 && fp * fc < 0) {   // a whole (narrow) band between two grid points
        const c = bis(f, e0, e1); edges.push([bis(g1, e0, c), bis(g1, c, e1)]);
      } else {
        if (open === null && gc <= 0) open = bis(g1, e0, e1);
        if (open !== null && gc > 0) { edges.push([open, bis(g1, e0, e1)]); open = null; }
      }
      fp = fc; gp = gc;
    }
    if (open !== null) edges.push([open, Emax]);
    const bands = edges.map(([lo, hi]) => { const pts = []; for (let i = 0; i <= 80; i++) { const e = lo + (hi - lo) * i / 80; pts.push([Math.acos(clamp(f(e), -1, 1)) / Math.PI, e]); } return { lo, hi, pts }; });
    return { bands, d };
  }

  /* ───── quantum_dot ───── */
  const QD = { cdse: ['CdSe', 1.74, 0.13, 0.45, 10.6], inp: ['InP', 1.34, 0.08, 0.6, 12.5], pbs: ['PbS', 0.41, 0.085, 0.085, 17.2], si: ['Si', 1.12, 0.26, 0.39, 11.7] };
  function wl2rgb(nm) { let r = 0, gg = 0, b = 0; if (nm < 440) { r = (440 - nm) / 60; b = 1; } else if (nm < 490) { gg = (nm - 440) / 50; b = 1; } else if (nm < 510) { gg = 1; b = (510 - nm) / 20; } else if (nm < 580) { r = (nm - 510) / 70; gg = 1; } else if (nm < 645) { r = 1; gg = (645 - nm) / 65; } else if (nm < 781) r = 1; const f = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (780 - nm) / 80 : 1; return `rgb(${Math.round(255 * r * f)},${Math.round(255 * gg * f)},${Math.round(255 * b * f)})`; }
  L.define('quantum_confinement', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(QD).map((k) => [k, QD[k][0], QD[k][0]]), def: 'cdse' }],
    params: [{ k: 'R', zh: '量子点半径 R', en: 'Dot radius R', min: 1, max: 8, step: 0.05, def: 2.5, unit: 'nm' }],
    model(P) {
      const [n, Eg, me, mh, er] = QD[P.m], conf = (R) => HB * Math.PI * Math.PI / (R * R) * (1 / me + 1 / mh), brus = (R) => Eg + conf(R) - 1.786 * 1.44 / (er * R);
      const E = brus(P.R), lam = 1239.84 / E, aB = 0.0529 * er * (1 / me + 1 / mh);
      // effective-mass (parabolic band) picture is trusted only while the confinement energy stays below ~1 eV
      const Rema = Math.sqrt(HB * Math.PI * Math.PI * (1 / me + 1 / mh) / 1.0), ext = E - Eg > 1;
      return { n, Eg, brus, E, lam, aB, Rema, ext, indirect: P.m === 'si' };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.5);
      const r = g.panel(6, 6, lw, h - 12, tr('不同尺寸的量子点溶液（同一材料！）', 'Vials of dots of different sizes (same material!)'));
      const sizes = [1.6, 2, 2.5, 3.2, 4.2, 6].map((x) => x * (P.m === 'pbs' ? 1.5 : 1));
      sizes.forEach((R, i) => {
        const E = M.brus(R), lam = 1239.84 / E, x = r.x + 30 + i * (r.w - 60) / 5, y0 = r.y + 60, vis = lam > 380 && lam < 780 && !M.indirect;
        const col = vis ? wl2rgb(lam) : '#3a3f4a';
        g.ctx.fillStyle = col; g.ctx.globalAlpha = M.indirect ? 0.35 : 0.85; g.ctx.fillRect(x - 16, y0 + 40, 32, 110); g.ctx.globalAlpha = 1;
        g.rect(x - 18, y0, 36, 152, null, '#9aa4b1');
        g.text(`${R.toFixed(1)} nm`, x, y0 + 168, { size: 10.5, align: 'center', color: COL.dim });
        // spectral hue only as a swatch; the numeral itself stays high-contrast
        if (vis) { g.ctx.fillStyle = col; g.ctx.fillRect(x - 15, y0 + 178, 6, 6); }
        g.text(lam > 780 ? 'IR' : lam < 380 ? 'UV' : lam.toFixed(0), x + (vis ? 4 : 0), y0 + 184, { size: 10.5, align: 'center', color: COL.text });
        if (vis) for (let k = 0; k < 3; k++) { const a = S.t * 2 + k * 2 + i; g.ctx.fillStyle = col; g.ctx.globalAlpha = 0.5 + 0.5 * Math.sin(a); g.ctx.beginPath(); g.ctx.arc(x - 8 + k * 8, y0 + 70 + 25 * Math.sin(a * 0.7), 2 + R * 0.3, 0, 7); g.ctx.fill(); g.ctx.globalAlpha = 1; }
      });
      g.text(M.indirect ? tr('（Si 是间接带隙：发光需声子协助，极弱；数字只是跃迁能对应的波长）', '(Si is indirect: emission needs a phonon and is very weak; numbers are the transition wavelength)') : tr('（紫外灯下的荧光颜色；>780 nm 为红外，肉眼不可见）', '(fluorescence under UV; > 780 nm is infrared, invisible)'), r.x + 12, r.y + r.h - 16, { size: 11, color: COL.dim, maxW: r.w - 24 });
      const ymax = Math.max(4, M.E * 1.1);
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [1, 8], y: [0, ymax], title: tr('Brus：E = E_g + ħ²π²/2R²·(1/m_e+1/m_h) − 1.8e²/4πεR', 'Brus: E = E_g + ħ²π²/2R²·(1/m_e+1/m_h) − 1.8e²/4πεR'), xl: 'R (nm)', yl: 'E (eV)' });
      if (M.Rema > 1) { const xr = Math.min(M.Rema, 8); g.ctx.fillStyle = 'rgba(255,123,114,0.10)'; g.ctx.fillRect(Pp.X0, Pp.Y1, Pp.sx(xr) - Pp.X0, Pp.Y0 - Pp.Y1); Pp.label(1.05, ymax * 0.06, tr('有效质量外推', 'EMA extrapolated'), COL.ev, { size: 10 }); }
      Pp.fn((R) => M.brus(R), COL.a1, 2.4); Pp.hline(M.Eg, COL.dim, [3, 3], tr('体材料 E_g', 'bulk E_g')); Pp.vline(M.aB, COL.a2, [2, 3], tr('激子玻尔半径', 'exciton Bohr radius'));
      Pp.dot(P.R, M.E, COL.ef, 7);
    },
    caption(P, M) {
      const zx = M.ext ? `注意：限制能已超过 1 eV（R < ${M.Rema.toFixed(1)} nm），抛物线有效质量模型在此只是外推，真实值偏低，需原子尺度计算。` : '', ex = M.ext ? `Caution: confinement exceeds 1 eV (R < ${M.Rema.toFixed(1)} nm); the parabolic effective-mass model is extrapolated here and overestimates — atomistic methods are needed.` : '';
      const zs = M.indirect ? `Si 为间接带隙，${M.E.toFixed(2)} eV 是跃迁能（对应 ${M.lam.toFixed(0)} nm），发光需声子参与、效率很低。` : `发光 ${M.lam.toFixed(0)} nm。`, es = M.indirect ? `Si is indirect: ${M.E.toFixed(2)} eV is the transition energy (${M.lam.toFixed(0)} nm); emission needs a phonon and is inefficient.` : `emission at ${M.lam.toFixed(0)} nm.`;
      return [`${M.n} 量子点 R = ${P.R} nm：带隙 ${M.E.toFixed(2)} eV（体材料 ${M.Eg} eV），${zs}R 小于激子玻尔半径（${M.aB.toFixed(1)} nm）进入强限制区，能级 ∝ 1/R²：只改尺寸就能调出整条光谱——QLED 显示器和生物荧光标记靠的就是这个（2023 年诺贝尔化学奖）。${zx}`, `${M.n} dot R = ${P.R} nm: gap ${M.E.toFixed(2)} eV (bulk ${M.Eg} eV), ${es} Below the exciton Bohr radius (${M.aB.toFixed(1)} nm) we are in strong confinement and levels scale as 1/R²: size alone tunes the colour — the basis of QLED displays and bio-labels (Nobel Prize in Chemistry 2023). ${ex}`];
    },
  });

  /* ───── landau_levels ───── */
  // spin splitting is taken as 0.25ħω_c (exchange-enhanced; effective |g*| ≈ 7.5 in GaAs). Bare g = −0.44 would give only ~0.08 meV at 3 T.
  const SPIN = 0.25;
  function landau(o) {   // 2DEG: ns (cm⁻²), m*, Γ (meV), T (K) → EF(B), ρxx proxy, σxy (e²/h)
    const { ns, m, G, T } = o, hb = 1.054571817e-34, q = 1.602176634e-19, m0 = 9.1093837015e-31;
    const dos0 = m * m0 / (Math.PI * hb * hb) * q * 1e-4 * 1e-3;   // states / (cm²·meV), spin-degenerate
    const at = (B) => {
      const wc = B > 0 ? hb * q * B / (m * m0) / q * 1000 : 0, nL = 2 * q * B / (2 * Math.PI * hb) * 1e-4;   // meV, states per LL (spin-deg.) cm⁻²
      // weak field: Landau levels unresolved (ħω_c ≪ Γ) → continuum DOS, classical Hall limit σxy = ν e²/h
      if (B < 0.05) { const EF = ns / dos0, nu = B > 0 ? ns / nL * 2 : Infinity; return { EF, wc, nu, dosEF: dos0, sxy: B > 0 ? nu : 0, dos0 }; }
      const DS = SPIN * wc;
      const occ = (EF) => { let s = 0; const kT = Math.max(KT(T) * 1000, 0.01); for (let j = 0; j < 800; j++) { const En = wc * ((j >> 1) + 0.5) + ((j & 1) ? 0.5 : -0.5) * DS; if (En > EF + 12 * G + 20 * kT) break; const N = 12; for (let i = 0; i < N; i++) { const x = (i + 0.5) / N * 8 - 4, E = En + x * G, wgt = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * 8 / N; s += nL / 2 * wgt / (1 + Math.exp((E - EF) / kT)); } } return s; };
      let lo = 0, hi = ns / dos0 * 3 + 5 * wc; for (let i = 0; i < 36; i++) { const c = (lo + hi) / 2; if (occ(c) > ns) hi = c; else lo = c; }
      const EF = (lo + hi) / 2;
      let d = 0, sx = 0; const kT = Math.max(KT(T) * 1000, 0.01), w = Math.max(0.15 * G, 0.6 * kT);
      for (let j = 0; j < 800; j++) { const En = wc * ((j >> 1) + 0.5) + ((j & 1) ? 0.5 : -0.5) * DS; if (En > EF + 12 * G + 20 * kT) break; d += Math.exp(-((EF - En) ** 2) / (2 * G * G)) / (G * Math.sqrt(2 * Math.PI)) / 2; sx += 1 / (1 + Math.exp(-(EF - En) / w)); }
      return { EF, wc, nu: ns / nL * 2, dosEF: d * nL, sxy: sx, dos0 };
    };
    return at;
  }
  root.SolidX.landau = landau;
  L.define('landau_levels', {
    params: [
      { k: 'B', zh: '磁场 B', en: 'Magnetic field B', min: 0, max: 10, step: 0.02, def: 3, unit: 'T' },
      { k: 'G', zh: '能级展宽 Γ（无序）', en: 'Level broadening Γ (disorder)', min: 0.1, max: 2, step: 0.05, def: 0.4, unit: 'meV' },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 0.3, max: 20, step: 0.1, def: 1.5, unit: 'K' },
    ],
    model(P) {
      const ns = 3e11, m = 0.067, at = landau({ ns, m, G: P.G, T: P.T }), cur = at(P.B);
      const curve = []; for (let i = 1; i <= 220; i++) { const B = 0.3 + 9.7 * i / 220; curve.push([B, at(B).dosEF]); }
      const per = 2 * 1.602e-19 / (6.626e-34 * ns * 1e4);   // Δ(1/B) in 1/T (spin-degenerate)
      // DOS in units of the B = 0 continuum m*/πħ²: each spin sub-level carries eB/h states, i.e. area ħω_c/2 in these units
      const Emax = Math.max(cur.EF * 2.2, 20), N = 400, ys = [], xs = [];
      for (let i = 0; i <= N; i++) { const E = Emax * i / N; let d = 0;
        if (P.B < 0.05) d = 1; else for (let j = 0; j < 800; j++) { const En = cur.wc * ((j >> 1) + 0.5) + ((j & 1) ? 0.5 : -0.5) * SPIN * cur.wc; if (En > Emax + 6 * P.G) break; d += cur.wc / 2 * Math.exp(-((E - En) ** 2) / (2 * P.G * P.G)) / (P.G * Math.sqrt(2 * Math.PI)); }
        xs.push(d); ys.push(E); }
      const xmax = Math.max(1.3, Math.max(...xs) * 1.08), resolved = P.B >= 0.05 && cur.wc * SPIN > Math.max(2 * P.G, 3 * KT(P.T) * 1000), lres = P.B >= 0.05 && cur.wc > 2.5 * P.G;
      return { ns, cur, curve, per, Emax, xs, ys, xmax, resolved, lres };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.42);
      const EF = M.cur.EF, Emax = M.Emax;
      const Pd = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0, M.xmax], y: [0, Emax], title: tr('态密度：连续的 m*/πħ² 塌缩成朗道能级', 'DOS: the flat m*/πħ² collapses into Landau levels'), xl: tr('g(E) / (m*/πħ²)', 'g(E) / (m*/πħ²)'), yl: 'E (meV)' });
      const N = M.xs.length - 1;
      g.ctx.fillStyle = 'rgba(78,168,255,0.35)'; g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(Pd.X0, Pd.Y1, Pd.X1 - Pd.X0, Pd.Y0 - Pd.Y1); g.ctx.clip(); g.ctx.beginPath(); g.ctx.moveTo(Pd.sx(0), Pd.sy(0)); for (let i = 0; i <= N; i++) g.ctx.lineTo(Pd.sx(M.ys[i] <= EF ? M.xs[i] : 0), Pd.sy(M.ys[i])); g.ctx.lineTo(Pd.sx(0), Pd.sy(Emax)); g.ctx.fill(); g.ctx.restore();
      Pd.curve(M.xs, M.ys, COL.a4, 1.8); Pd.vline(1, COL.dim, [2, 3], tr('B = 0', 'B = 0')); Pd.hline(EF, COL.ef, [6, 4], 'E_F');
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0.3, 10], y: [0, Math.max(...M.curve.map((p) => p[1])) * 1.1], title: tr('E_F 处态密度（ρ_xx 的替代量）：SdH 振荡', 'DOS at E_F (a ρ_xx proxy): SdH oscillations'), xl: 'B (T)', yl: 'g(E_F)', yticks: false });
      Pp.curve(M.curve.map((p) => p[0]), M.curve.map((p) => p[1]), COL.a1, 2); Pp.vline(P.B, COL.ef, [4, 3]);
      // cyclotron orbit inset (no orbit at B = 0: straight-line motion)
      const cx = Pp.X0 + 60, cy = Pp.Y1 + 50;
      if (P.B > 0) { const R = clamp(30 / Math.sqrt(Math.max(P.B, 0.3)), 8, 40);
        for (let n = 0; n < 3; n++) { g.ctx.strokeStyle = COL.grid; g.ctx.beginPath(); g.ctx.arc(cx, cy, R * Math.sqrt(2 * n + 1) / 1.7, 0, 7); g.ctx.stroke(); }
        const om = 3 * Math.min(1, P.B / 1); g.electron(cx + R / 1.7 * Math.cos(S.t * om), cy + R / 1.7 * Math.sin(S.t * om), 4); }
      else { const f = (S.t * 0.4) % 1; g.electron(cx - 40 + 80 * f, cy, 4); }
    },
    caption(P, M) {
      if (P.B === 0) return ['B = 0：二维电子气的态密度是常数 m*/πħ²，没有回旋轨道。', 'B = 0: the 2DEG density of states is the constant m*/πħ², and there is no cyclotron orbit.'];
      const c = M.cur, nu = c.nu.toFixed(c.nu > 100 ? 0 : 2);
      if (!M.lres) return [`B = ${P.B.toFixed(2)} T：ħω_c = ${c.wc.toFixed(2)} meV 与展宽 Γ = ${P.G} meV 相当或更小，朗道能级重叠成近乎连续的态密度；填充因子 ν = n_s h/(eB) = ${nu}，霍尔响应回到经典 ρ_xy = B/(n_s e)。`, `B = ${P.B.toFixed(2)} T: ħω_c = ${c.wc.toFixed(2)} meV is comparable to or below the broadening Γ = ${P.G} meV, so the Landau levels overlap into a near-continuum; filling ν = n_s h/(eB) = ${nu}, and the Hall response is the classical ρ_xy = B/(n_s e).`];
      const zsp = M.resolved ? `自旋子能级已分开，振荡周期减半为 e/(hn_s)。` : `自旋未分辨时周期 Δ(1/B) = 2e/(hn_s) = ${M.per.toFixed(3)} T⁻¹——由此可直接读出 n_s。`, esp = M.resolved ? `Spin sub-levels are resolved here, halving the period to e/(hn_s).` : `With spin unresolved the period is Δ(1/B) = 2e/(hn_s) = ${M.per.toFixed(3)} T⁻¹ — reading off n_s directly.`;
      return [`B = ${P.B.toFixed(2)} T：ħω_c = ${c.wc.toFixed(2)} meV，填充因子 ν = n_s h/(eB) = ${nu}。每个朗道能级每个自旋容纳 eB/h 个态/面积；B 增大，能级一个个穿过 E_F，ρ_xx 随 1/B 周期振荡。${zsp}（自旋劈裂取 0.25ħω_c，相当于交换增强的 |g*| ≈ 7.5；GaAs 裸 g 因子给出的劈裂小得多。）`, `B = ${P.B.toFixed(2)} T: ħω_c = ${c.wc.toFixed(2)} meV, filling ν = n_s h/(eB) = ${nu}. Each Landau level holds eB/h states per area per spin; as B rises levels sweep through E_F one by one, and ρ_xx oscillates periodically in 1/B. ${esp} (Spin splitting is taken as 0.25ħω_c, i.e. an exchange-enhanced |g*| ≈ 7.5; the bare GaAs g-factor would give a much smaller splitting.)`];
    },
  });

  /* ───── quantum_hall ───── */
  L.define('quantum_hall', {
    params: [
      { k: 'B', zh: '磁场 B', en: 'Magnetic field B', min: 0.5, max: 14, step: 0.02, def: 6.2, unit: 'T' },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 0.05, max: 20, def: 1.5, unit: 'K', log: true },
    ],
    model(P) {
      const ns = 3e11, at = landau({ ns, m: 0.067, G: 0.35, T: P.T }), RK = 25812.807;
      const sweep = []; for (let i = 0; i <= 260; i++) { const B = 0.5 + 13.5 * i / 260, r = at(B); sweep.push([B, B / (ns * 1e4 * 1.602176634e-19), RK / Math.max(r.sxy, 0.5), r.dosEF]); }
      const c = at(P.B), mx = Math.max(...sweep.map((s) => s[3])), nu = Math.max(1, Math.round(c.sxy));
      // on a plateau: σxy within 2% of an integer and E_F in a gap (DOS at E_F ≪ its peak value)
      const plateau = Math.abs(c.sxy - Math.round(c.sxy)) < 0.02 && c.dosEF / mx < 0.03 && Math.round(c.sxy) >= 1;
      return { sweep, cur: c, rxy: RK / Math.max(c.sxy, 0.5), mx, RK, nu, plateau };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('霍尔条：边缘态单向导电', 'Hall bar: one-way edge states'));
      const x0 = r.x + 20, x1 = r.x + r.w - 20, y0 = r.y + 60, y1 = r.y + r.h - 80;
      g.rect(x0, y0, x1 - x0, y1 - y0, '#1f2d3d', '#4a5a70');
      const nu = M.nu, nd = Math.min(nu, 4);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) { const cx = x0 + 30 + i * (x1 - x0 - 60) / 6, cy = y0 + 30 + j * (y1 - y0 - 60) / 4, R = 8; g.ctx.strokeStyle = '#3a6c9a'; g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.stroke(); g.electron(cx + R * Math.cos(S.t * 4 + i + j), cy + R * Math.sin(S.t * 4 + i + j), 2.5); }
      for (let e = 0; e < nd; e++) {
        const off = 6 + e * 5;
        for (let k = 0; k < 6; k++) { const f = ((S.t * 0.15 + k / 6) % 1); g.electron(x0 + f * (x1 - x0), y0 + off, 3); g.electron(x1 - f * (x1 - x0), y1 - off, 3); }
      }
      g.arrow(x0 + 20, y0 - 12, x1 - 20, y0 - 12, COL.a1, 1.5); g.arrow(x1 - 20, y1 + 12, x0 + 20, y1 + 12, COL.a1, 1.5);
      const chan = nu > 4 ? tr(`ν ≈ ${nu}：${nu} 条边缘通道（示意只画 4 条）`, `ν ≈ ${nu}: ${nu} edge channels (4 drawn)`) : tr(`ν = ${nu}：${nu} 条边缘通道`, `ν = ${nu}: ${nu} edge channel(s)`);
      g.text(chan, r.x + 12, r.y + r.h - 50, { size: 12, color: COL.ef, maxW: r.w - 24 });
      g.text(M.plateau ? tr('平台上：E_F 在局域态里，背散射需跨越整个样品 → ρ_xx = 0', 'On a plateau: E_F in localised states; backscattering would cross the whole width → ρ_xx = 0') : tr('平台之间：E_F 落在扩展态中，边缘可互相散射 → ρ_xx ≠ 0', 'Between plateaus: E_F in extended states, edges can scatter → ρ_xx ≠ 0'), r.x + 12, r.y + r.h - 30, { size: 11, color: COL.dim, maxW: r.w - 24 });
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0.5, 14], y: [0, 28000], title: tr('ρ_xy 平台 = h/(νe²)，n_s = 3×10¹¹ cm⁻²', 'ρ_xy plateaus = h/(νe²), n_s = 3×10¹¹ cm⁻²'), xl: 'B (T)', yl: 'ρ_xy (Ω)' });
      Pp.curve(M.sweep.map((s) => s[0]), M.sweep.map((s) => s[1]), COL.dim, 1.2, [4, 3]);
      Pp.curve(M.sweep.map((s) => s[0]), M.sweep.map((s) => s[2]), COL.a1, 2.4);
      Pp.curve(M.sweep.map((s) => s[0]), M.sweep.map((s) => s[3] / M.mx * 9000), COL.a3, 1.6);
      [1, 2, 3, 4, 6].forEach((n) => { Pp.hline(M.RK / n, COL.grid, [2, 3]); Pp.label(14, M.RK / n + 700, `h/${n}e²`, COL.dim, { size: 10, align: 'right' }); });
      Pp.vline(P.B, COL.ef, [4, 3]); Pp.dot(P.B, M.rxy, COL.ef, 6);
      g.legend(Pp.X0 + 10, Pp.Y1 + 12, [[COL.a1, 'ρ_xy', 'line'], [COL.a3, tr('ρ_xx 替代量（E_F 处态密度）', 'ρ_xx proxy (DOS at E_F)'), 'line'], [COL.dim, tr('经典 B/(n_s e)', 'classical B/(n_s e)'), 'dash']], Pp.X1 - Pp.X0 - 18);
    },
    caption(P, M) {
      const s = M.plateau ? [`E_F 落在两个朗道能级之间的局域态中，ρ_xy 锁定在 h/(${M.nu}e²) = ${(M.RK / M.nu).toFixed(1)} Ω，且 ρ_xx = 0。实验中这一平台精度优于 10⁻⁹，与材料、尺寸无关（von Klitzing 1980，1985 年诺奖），如今被用来复现（realize）国际单位制中的欧姆。`, `E_F sits in localised states between Landau levels, so ρ_xy locks to h/(${M.nu}e²) = ${(M.RK / M.nu).toFixed(1)} Ω and ρ_xx = 0. Experimentally such plateaus are flat to better than 10⁻⁹, independent of material or size (von Klitzing 1980, Nobel 1985), and the quantum Hall effect is now used to realize the SI ohm.`] : [`此处不在平台上：E_F 位于扩展态，ρ_xy 在平台之间过渡，ρ_xx ≠ 0。升温或增大无序都会把平台抹平。`, `Not on a plateau here: E_F lies in extended states, ρ_xy is between plateaus and ρ_xx ≠ 0. Heating or more disorder washes the plateaus out.`];
      return [`B = ${P.B.toFixed(2)} T，T = ${P.T.toFixed(2)} K：ρ_xy ≈ ${M.rxy.toFixed(0)} Ω。${s[0]}（模型假设与朗道能级实验相同的交换增强自旋劈裂 0.25ħω_c，因此奇数平台也出现。）`, `B = ${P.B.toFixed(2)} T, T = ${P.T.toFixed(2)} K: ρ_xy ≈ ${M.rxy.toFixed(0)} Ω. ${s[1]} (The model assumes the same exchange-enhanced spin splitting of 0.25ħω_c as the Landau-level lab, so odd plateaus appear too.)`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
