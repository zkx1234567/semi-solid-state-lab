/* 格物 SolidLab — labs: bonding, cohesion & elasticity (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;

  /* ───── vdw_lj ───── */
  const RG = { ne: ['Ne', 0.0031, 0.274, 20.18], ar: ['Ar', 0.0104, 0.340, 39.95], kr: ['Kr', 0.0140, 0.365, 83.8], xe: ['Xe', 0.0200, 0.398, 131.3] };   // Kittel table 3.3: ε (eV), σ (nm)
  L.define('vdw_lj', {
    choices: [{ k: 'g', zh: '惰性气体晶体', en: 'Rare-gas crystal', opts: Object.keys(RG).map((k) => [k, RG[k][0], RG[k][0]]), def: 'ar' }],
    params: [{ k: 'r', zh: '两原子间距 r', en: 'Separation r', min: 0.9, max: 2.6, step: 0.005, def: 1.3, unit: 'σ' }],
    model(P) {
      const [n, eps, sig] = RG[P.g];
      const U2 = (x) => 4 * (Math.pow(x, -12) - Math.pow(x, -6)), F2 = (x) => 24 * (2 * Math.pow(x, -13) - Math.pow(x, -7));
      // fcc lattice sums (Kittel): A12 = 12.13188, A6 = 14.45392 → per atom U = 2ε[A12(σ/R)^12 − A6(σ/R)^6]
      const A12 = 12.13188, A6 = 14.45392, Ux = (x) => 2 * (A12 * Math.pow(x, -12) - A6 * Math.pow(x, -6));
      const x0 = Math.pow(2 * A12 / A6, 1 / 6), U0 = Ux(x0);                    // 1.09, −8.6
      const B = root.SolidPhys.bond.ljCrystal({ eps_eV: eps, sigma_nm: sig, lattice: 'fcc' }).B_GPa;
      return { n, eps, sig, U2, F2, Ux, x0, U0, B };
    },
    init(S, P) { S.x = P.r; S.v = 0; S.target = P.r; },
    step(S, dt, P, M) {                 // kick–drift in reduced units, with reflecting walls
      if (Math.abs(S.target - P.r) > 1e-9) { S.x = P.r; S.v = 0; S.target = P.r; }
      const h = dt * 2; for (let i = 0; i < 8; i++) { const a = M.F2(S.x); S.v += a * h / 8; S.x += S.v * h / 8; if (S.x < 0.85) { S.x = 0.85; S.v = Math.abs(S.v); } if (S.x > 3) { S.x = 3; S.v = -Math.abs(S.v); } }
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.6);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 120 }, { x: [0.85, 2.6], y: [-9.5, 3], xl: 'r / σ', yl: 'U / ε', zeroY: true, title: tr('LJ 势：U = 4ε[(σ/r)¹² − (σ/r)⁶]', 'LJ potential: U = 4ε[(σ/r)¹² − (σ/r)⁶]') });
      Pp.fn((x) => 4 * Math.pow(x, -12), COL.h, 1.2, [4, 3]); Pp.fn((x) => -4 * Math.pow(x, -6), COL.e, 1.2, [4, 3]);
      Pp.fn(M.U2, COL.ef, 2.2); Pp.fn(M.Ux, COL.a1, 2.2);
      Pp.dot(S.x, M.U2(S.x), COL.ef, 6);
      Pp.vline(Math.pow(2, 1 / 6), COL.ef, [2, 3], '2^{1/6}σ'); Pp.dot(M.x0, M.U0, COL.a1, 5);
      Pp.label(M.x0 + 0.05, M.U0, tr(`fcc 晶体：R₀ = ${M.x0.toFixed(3)}σ，U₀ = ${M.U0.toFixed(2)}ε/原子`, `fcc crystal: R₀ = ${M.x0.toFixed(3)}σ, U₀ = ${M.U0.toFixed(2)}ε/atom`), COL.a1, { size: 11 });
      g.legend(60, h - 104, [[COL.h, tr('泡利排斥 ∝ r⁻¹²', 'Pauli repulsion ∝ r⁻¹²'), 'dash'], [COL.e, tr('范德瓦耳斯吸引 ∝ −r⁻⁶', 'van der Waals ∝ −r⁻⁶'), 'dash'], [COL.ef, tr('一对原子', 'one pair'), 'line'], [COL.a1, tr('fcc 晶格求和（每原子）', 'fcc lattice sum (per atom)'), 'line']], lw - 60);
      // pair animation
      const ar = g.panel(6, h - 82, lw, 76, tr('两原子（位移按 σ 比例）', 'Two atoms (to scale in σ)'));
      const px = 80, cy = ar.y + 46, scl = 52;
      U.ball(g.ctx, ar.x + px, cy, scl * 0.45, '#9fc5e8', 1); U.ball(g.ctx, ar.x + px + scl * S.x, cy, scl * 0.45, '#9fc5e8', 1);
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, `${M.n}：ε = ${(M.eps * 1000).toFixed(1)} meV, σ = ${M.sig.toFixed(3)} nm`);
      let y = ir.y + 40; const x = ir.x + 14;
      const rows = [
        [tr('最近邻距离 R₀', 'NN distance R₀'), `${(M.x0 * M.sig).toFixed(3)} nm`],
        [tr('结合能（理论）', 'Cohesive energy (theory)'), `${(-M.U0 * M.eps * 1000).toFixed(0)} meV/atom`],
        [tr('体弹模量 B ≈ 94ε/σ³', 'Bulk modulus B ≈ 94ε/σ³'), `${M.B.toFixed(1)} GPa`],
        [tr('当前 r 处的力', 'Force at current r'), `${M.F2(P.r).toFixed(2)} ε/σ`],
      ];
      rows.forEach(([a, b]) => { g.text(a, x, y, { size: 12, color: COL.dim }); g.text(b, x, y + 18, { size: 14, bold: true }); y += 46; });
      g.text(tr('经典理论与实验的偏差：Ne 最大（~30%），因为零点振动 ½ħω 把原子推开；Xe 只差几个百分点。', 'Deviation from experiment is largest for Ne (~30%) because zero-point motion ½ħω pushes atoms apart; for Xe it is a few per cent.'), x, y + 6, { size: 11.5, maxW: ir.w - 28, color: COL.dim });
    },
    caption(P, M) {
      const x = P.r, f = M.F2(x);
      return [`r = ${x.toFixed(2)}σ：${x < Math.pow(2, 1 / 6) ? '排斥区（电子云重叠，泡利原理）' : '吸引区（涨落偶极子间的范德瓦耳斯力）'}，F = ${f.toFixed(2)} ε/σ。晶体中每个原子有 12 个近邻，晶格求和把平衡距离从 1.122σ 压到 1.090σ、结合能放大到 8.6ε。`,
        `r = ${x.toFixed(2)}σ: ${x < Math.pow(2, 1 / 6) ? 'repulsive (overlapping electron clouds, Pauli)' : 'attractive (van der Waals between fluctuating dipoles)'}, F = ${f.toFixed(2)} ε/σ. In the crystal each atom has 12 neighbours; the lattice sum shifts the equilibrium from 1.122σ to 1.090σ and deepens the well to 8.6ε.`];
    },
  });

  /* ───── ionic_madelung ───── */
  function madelungPartial(kind, n) {   // Evjen: charge-neutral cube of half-width n (NaCl) with fractional weights on faces/edges/corners
    let s = 0;
    if (kind === 'chain') { for (let i = 1; i <= n; i++) s += (i === n ? 1 : 2) * Math.pow(-1, i + 1) / i; return s; }
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
      if (!i && !j && !k) continue;
      const wgt = (Math.abs(i) === n ? 0.5 : 1) * (Math.abs(j) === n ? 0.5 : 1) * (Math.abs(k) === n ? 0.5 : 1);
      s += wgt * -Math.pow(-1, i + j + k) / Math.hypot(i, j, k);
    }
    return s;
  }
  L.define('ionic_madelung', {
    choices: [{ k: 'kind', zh: '体系', en: 'System', opts: [['nacl', 'NaCl（三维，Evjen 中性立方）', 'NaCl (3D, Evjen neutral cubes)'], ['chain', '一维 ±± 离子链', '1D ± ion chain']], def: 'nacl' }],
    params: [
      { k: 'n', zh: '求和范围（壳层 n）', en: 'Summation range (shell n)', min: 1, max: 12, step: 1, def: 3 },
      { k: 'rho', zh: 'Born–Mayer 排斥长度 ρ', en: 'Born–Mayer repulsion range ρ', min: 0.02, max: 0.05, step: 0.001, def: 0.0321, unit: 'nm' },
    ],
    model(P) {
      const part = []; for (let n = 1; n <= 12; n++) part.push(madelungPartial(P.kind, n));
      const naive = []; for (let n = 1; n <= 12; n++) { let s = 0; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) { if (!i && !j && !k) continue; s += -Math.pow(-1, i + j + k) / Math.hypot(i, j, k); } naive.push(s); }
      const alphaNaCl = 1.747565, alpha = P.kind === 'chain' ? 2 * Math.LN2 : alphaNaCl;
      // Born–Mayer for NaCl: U(R) = N[zλe^{−R/ρ} − αq²/R]; λ fixed by equilibrium at R0 = 0.282 nm
      const e2 = 1.43996, R0 = 0.2820, z = 6, lam = alphaNaCl * e2 / (R0 * R0) * P.rho / z * Math.exp(R0 / P.rho);
      const Ur = (R) => z * lam * Math.exp(-R / P.rho) - alphaNaCl * e2 / R;
      const U0 = Ur(R0);
      return { part, naive, alpha, alphaNaCl, Ur, U0, R0 };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.32);
      const r = g.panel(6, 6, lw, h - 12, P.kind === 'nacl' ? tr('参考离子（金）周围的中性立方，n = ' + P.n, 'Neutral cube around the reference ion (gold), n = ' + P.n) : tr('一维离子链', '1D ion chain'));
      if (P.kind === 'nacl') {
        const nn = Math.min(P.n, 5), cell = Math.min(r.w, r.h - 40) / (2 * nn + 1.6), cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, grow = clamp(S.t / 2, 0, 1);
        for (let i = -nn; i <= nn; i++) for (let j = -nn; j <= nn; j++) {
          const d = Math.max(Math.abs(i), Math.abs(j)); if (d > nn * grow + 0.01) continue;
          const pos = (i + j) % 2 === 0, edge = d === nn, wgt = (Math.abs(i) === nn ? 0.5 : 1) * (Math.abs(j) === nn ? 0.5 : 1);
          ctx.globalAlpha = edge ? 0.45 + 0.4 * wgt : 1;
          U.ball(ctx, cx + i * cell, cy + j * cell, cell * (pos ? 0.28 : 0.42), !i && !j ? COL.ef : pos ? '#b48ef0' : '#7ee787', ctx.globalAlpha);
          ctx.globalAlpha = 1;
          if (edge && cell > 22) g.text(wgt === 0.5 ? '½' : '¼', cx + i * cell, cy + j * cell, { size: 10, align: 'center', color: '#0f141b', bold: true });
        }
        g.text(tr('（截面 z = 0；边界离子只计 ½、¼、⅛ 电荷 → 每个立方体电中性）', '(slice z = 0; boundary ions count ½, ¼, ⅛ → every cube is neutral)'), r.x + 10, r.y + r.h - 14, { size: 10.5, color: COL.dim, maxW: r.w - 20 });
      } else {
        const cy = r.y + r.h / 2, n = 9, sp = (r.w - 30) / (n - 1);
        for (let i = 0; i < n; i++) { const k = i - 4; U.ball(ctx, r.x + 15 + i * sp, cy, sp * 0.3, !k ? COL.ef : k % 2 ? '#7ee787' : '#b48ef0', 1); }
        g.text('α = 2(1 − ½ + ⅓ − ¼ + …) = 2 ln 2', r.x + 10, cy + 60, { size: 13, color: COL.ef });
      }
      const pr = { x: lw + 12, y: 6, w: (w - lw - 24) / 2, h: h - 12 };
      const Pp = g.plot(pr, { x: [1, 12], y: [P.kind === 'nacl' ? 0 : 0.9, P.kind === 'nacl' ? 3 : 2.1], xl: tr('壳层 n', 'shell n'), yl: tr('部分和 α_n', 'partial sum α_n'), title: tr('马德隆常数的收敛', 'Convergence of the Madelung constant') });
      Pp.hline(M.alpha, COL.ef, [4, 3], `α = ${M.alpha.toFixed(4)}`);
      const ns = M.part.map((_, i) => i + 1);
      Pp.curve(ns, M.part, COL.a1, 2); ns.forEach((n, i) => Pp.dot(n, M.part[i], n === P.n ? COL.ef : COL.a1, n === P.n ? 5 : 3));
      if (P.kind === 'nacl') { Pp.curve(ns, M.naive.map((v) => clamp(v, -1, 4)), COL.h, 1.2, [4, 3]); g.legend(pr.x + 54, pr.y + pr.h - 50, [[COL.a1, tr('Evjen 中性立方', 'Evjen neutral cubes'), 'line'], [COL.h, tr('朴素立方截断（发散振荡）', 'naive cube (oscillates)'), 'dash']], pr.w - 60); }
      const qr = { x: lw + 18 + pr.w, y: 6, w: pr.w, h: h - 12 };
      const Q = g.plot(qr, { x: [0.2, 0.5], y: [-12, 6], xl: 'R (nm)', yl: tr('U (eV/离子对)', 'U (eV/pair)'), zeroY: true, title: tr('NaCl：Born–Mayer 势', 'NaCl: Born–Mayer energy') });
      Q.fn(M.Ur, COL.a1, 2); Q.fn((R) => -M.alphaNaCl * 1.43996 / R, COL.e, 1.2, [4, 3]);
      Q.dot(M.R0, M.U0, COL.ef, 5); Q.label(M.R0 + 0.01, M.U0 - 0.8, `U₀ = ${M.U0.toFixed(2)} eV`, COL.ef);
    },
    caption(P, M) {
      const an = M.part[P.n - 1];
      if (P.kind === 'chain') return [`一维链的端点半权部分和 ${an.toFixed(4)} → 2 ln 2 = 1.3863：交替级数收敛得很慢。`, `1D chain partial sum with half-weight endpoints ${an.toFixed(4)} → 2 ln 2 = 1.3863: the alternating series converges slowly.`];
      return [`中性立方 n = ${P.n}：α ≈ ${an.toFixed(4)}（精确值 1.7476）。库仑能 −αe²/4πε₀R₀ = −8.92 eV，加上排斥后 NaCl 结合能 ${(-M.U0).toFixed(2)} eV/离子对（实验 7.9 eV）。`, `Neutral cube n = ${P.n}: α ≈ ${an.toFixed(4)} (exact 1.7476). Coulomb energy −αe²/4πε₀R₀ = −8.92 eV; with repulsion NaCl binds by ${(-M.U0).toFixed(2)} eV/pair (experiment 7.9 eV).`];
    },
  });

  /* ───── covalent_bond ───── */
  // LCAO H2+: overlap S, Coulomb J, exchange K integrals (hartree, a0) — textbook closed forms
  function h2p(R) {             // E± = E₁ₛ + 1/R − (J ± K)/(1 ± S), J = 1/R − e^{−2R}(1 + 1/R), K = e^{−R}(1 + R); hartree & a₀
    const S = Math.exp(-R) * (1 + R + R * R / 3), J = 1 / R - Math.exp(-2 * R) * (1 + 1 / R), K = Math.exp(-R) * (1 + R);
    return { S, Eb: (1 / R - (J + K) / (1 + S)) * 27.2114, Ea: (1 / R - (J - K) / (1 - S)) * 27.2114 };   // eV relative to H + H⁺
  }
  L.define('covalent_bond', {
    choices: [{ k: 'view', zh: '视图', en: 'View', opts: [['h2', 'H₂⁺：成键与反键', 'H₂⁺: bonding & antibonding'], ['sp3', 'sp³ 杂化 → 能带', 'sp³ hybrids → bands']], def: 'h2' }],
    params: [
      { k: 'R', zh: '核间距 R', en: 'Separation R', min: 0.6, max: 6, step: 0.02, def: 2.0, unit: 'a₀', hidden: (P) => P.view !== 'h2' },
      { k: 'Vh', zh: '杂化轨道间耦合 V₂（成键强度）', en: 'Hybrid coupling V₂ (bond strength)', min: 0, max: 6, step: 0.1, def: 4.0, unit: 'eV', hidden: (P) => P.view !== 'sp3' },
      { k: 'V1', zh: '同原子杂化间耦合 V₁（展宽）', en: 'Same-atom coupling V₁ (broadening)', min: 0, max: 2.5, step: 0.05, def: 1.5, unit: 'eV', hidden: (P) => P.view !== 'sp3' },
    ],
    model(P) {
      const cur = h2p(P.R);
      let Rmin = 2, Emin = 0; for (let R = 1; R < 4; R += 0.01) { const e = h2p(R).Eb; if (e < Emin) { Emin = e; Rmin = R; } }
      return { cur, Rmin, Emin };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx;
      if (P.view === 'h2') {
        const lw = Math.round(w * 0.48);
        const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0.6, 6], y: [-3.5, 8], xl: 'R (a₀)', yl: tr('E − E(H + H⁺)  (eV)', 'E − E(H + H⁺)  (eV)'), zeroY: true, title: tr('H₂⁺ 的 LCAO 能量曲线', 'LCAO energy curves of H₂⁺') });
        Pp.fn((R) => h2p(R).Eb, COL.a1, 2.2); Pp.fn((R) => h2p(R).Ea, COL.h, 2.2);
        Pp.vline(P.R, COL.ef, [3, 3]); Pp.dot(P.R, M.cur.Eb, COL.a1, 5); Pp.dot(P.R, M.cur.Ea, COL.h, 5);
        Pp.dot(M.Rmin, M.Emin, COL.ef, 4); Pp.label(M.Rmin + 0.1, M.Emin - 0.4, tr(`LCAO：R₀ = ${M.Rmin.toFixed(2)} a₀，D = ${(-M.Emin).toFixed(2)} eV（固定核精确解约 2.00 a₀，2.79 eV）`, `LCAO: R₀ = ${M.Rmin.toFixed(2)} a₀, D = ${(-M.Emin).toFixed(2)} eV (exact fixed-nuclei values ≈ 2.00 a₀, 2.79 eV)`), COL.ef, { size: 10.5 });
        g.legend(60, h - 46, [[COL.a1, tr('成键 ψ₊ = φ_A + φ_B', 'bonding ψ₊ = φ_A + φ_B'), 'line'], [COL.h, tr('反键 ψ₋ = φ_A − φ_B', 'antibonding ψ₋ = φ_A − φ_B'), 'line']], lw - 60);
        // wavefunctions along the axis
        const wr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
        const half = P.R / 2, X = [-6, 6];
        const phi = (x, c) => Math.exp(-Math.abs(x - c));
        const Q = g.plot(wr, { x: X, y: [-1.6, 2.2], xl: tr('沿键轴 x (a₀)', 'along the bond x (a₀)'), yl: 'ψ', zeroY: true, title: tr('分子轨道与电子密度（沿键轴）', 'Molecular orbitals & density along the axis') });
        const n = (s) => 1 / Math.sqrt(2 * (1 + s * M.cur.S));
        Q.fn((x) => n(1) * (phi(x, -half) + phi(x, half)), COL.a1, 2); Q.fn((x) => n(-1) * (phi(x, -half) - phi(x, half)), COL.h, 2);
        Q.fn((x) => (n(1) * (phi(x, -half) + phi(x, half))) ** 2, COL.a1, 1, [3, 3]); Q.fn((x) => (n(-1) * (phi(x, -half) - phi(x, half))) ** 2, COL.h, 1, [3, 3]);
        [-half, half].forEach((c) => { Q.dot(c, 0, COL.ef, 4); });
        Q.label(0, 1.9, tr(`重叠积分 S = ${M.cur.S.toFixed(2)}`, `overlap S = ${M.cur.S.toFixed(2)}`), COL.ef, { align: 'center' });
        return;
      }
      // sp3 → bonding/antibonding → bands (Harrison bond-orbital picture)
      const Es = -13.55, Ep = -6.52, Eh = (Es + 3 * Ep) / 4, V2 = P.Vh, V1 = P.V1;   // Si (Harrison)
      const lv = [[Es, 'Es'], [Ep, 'Ep']];
      const cols = [80, 260, 440, 650];
      const sy = (E) => 50 + (E + 22) * -((h - 90) / -24) * -1 * -1;
      const yy = (E) => h - 40 - (E + 22) * (h - 90) / 24;
      g.panel(6, 6, w - 12, h - 12, tr('Si：原子能级 → sp³ 杂化 → 成键/反键 → 能带（Harrison 键轨道模型）', 'Si: atomic levels → sp³ hybrids → bonding/antibonding → bands (Harrison bond-orbital model)'));
      const lev = (x, E, c, lab, wdt) => { g.line(x - (wdt || 40), yy(E), x + (wdt || 40), yy(E), c, 2.5); if (lab) g.text(lab, x + (wdt || 40) + 6, yy(E), { size: 11, color: c }); };
      lev(cols[0], Es, COL.a4, 'ns'); lev(cols[0], Ep, COL.a2, tr('np ×3', 'np ×3'));
      lev(cols[1], Eh, COL.ef, tr('sp³ ×4', 'sp³ ×4'));
      [[cols[0] + 40, Es], [cols[0] + 40, Ep]].forEach(([x, E]) => g.line(x, yy(E), cols[1] - 40, yy(Eh), COL.dim, 1, [3, 3]));
      const Eb = Eh - V2, Ea = Eh + V2;
      const crowded = yy(Eb) - yy(Ea) < 14;
      if (Ea === Eb) lev(cols[2], Eb, COL.ef);
      else {
        lev(cols[2], Eb, COL.a1, crowded ? '' : tr('成键 σ', 'bonding σ'));
        lev(cols[2], Ea, COL.h, crowded ? '' : tr('反键 σ*', 'antibonding σ*'));
      }
      if (crowded) g.text('σ / σ*', cols[2] + 46, yy(Eh), { size: 11, color: COL.ef });
      g.line(cols[1] + 40, yy(Eh), cols[2] - 40, yy(Eb), COL.dim, 1, [3, 3]); g.line(cols[1] + 40, yy(Eh), cols[2] - 40, yy(Ea), COL.dim, 1, [3, 3]);
      // bands of width ~ 4V1 (metallic energy broadens bond orbitals)
      const bw = 4 * V1;
      ctx.fillStyle = 'rgba(126,231,135,0.35)'; ctx.fillRect(cols[3] - 60, yy(Eb + bw / 2), 120, yy(Eb - bw / 2) - yy(Eb + bw / 2));
      ctx.fillStyle = 'rgba(255,123,114,0.35)'; ctx.fillRect(cols[3] - 60, yy(Ea + bw / 2), 120, yy(Ea - bw / 2) - yy(Ea + bw / 2));
      if (!bw) { lev(cols[3], Eb, Ea === Eb ? COL.ef : COL.a1, '', 60); if (Ea !== Eb) lev(cols[3], Ea, COL.h, '', 60); }
      const gap = Math.max(0, 2 * V2 - bw);
      if (crowded) g.text(tr('价带 / 导带', 'valence / conduction'), cols[3] + 66, yy(Eh), { size: 11, color: COL.ef });
      else {
        g.text(gap > 0 ? tr('价带（填满）', 'valence band (full)') : tr('价带', 'valence band'), cols[3] + 66, yy(Eb), { size: 11, color: COL.a1 });
        g.text(gap > 0 ? tr('导带（空）', 'conduction band (empty)') : tr('导带', 'conduction band'), cols[3] + 66, yy(Ea), { size: 11, color: COL.h });
      }
      if (gap > 0) { g.arrow(cols[3], yy(Eb + bw / 2), cols[3], yy(Ea - bw / 2), COL.ef, 1.4, 6); g.text(`Eg ≈ ${gap.toFixed(1)} eV`, cols[3] + 8, (yy(Eb + bw / 2) + yy(Ea - bw / 2)) / 2, { size: 13, bold: true, color: COL.ef }); }
      else g.text(bw > 2 * V2 ? tr('能带重叠', 'bands overlap') : tr('带隙闭合', 'gap closes'), cols[3], h - 46, { size: 13, bold: true, color: COL.ef, align: 'center' });
      ['', tr('杂化', 'hybridise'), tr('相邻原子的杂化轨道成键', 'pair hybrids on neighbours'), tr('键间耦合展宽成带', 'bond–bond coupling broadens')].forEach((s, i) => g.text(s, cols[i], h - 22, { size: 11, color: COL.dim, align: 'center' }));
      void sy; void lv;
    },
    caption(P, M) {
      if (P.view === 'sp3') {
        const gap = Math.max(0, 2 * P.Vh - 4 * P.V1);
        return [`成键–反键分裂 2V₂ = ${(2 * P.Vh).toFixed(1)} eV，展宽 4V₁ = ${(4 * P.V1).toFixed(1)} eV。模型带隙约为 ${gap.toFixed(1)} eV。实际材料中，金刚石有宽带隙，α-Sn 是半金属，β-Sn 是金属。`, `Bonding–antibonding splitting is 2V₂ = ${(2 * P.Vh).toFixed(1)} eV and broadening is 4V₁ = ${(4 * P.V1).toFixed(1)} eV. The model gap is about ${gap.toFixed(1)} eV. In real materials, diamond has a wide gap, α-Sn is a semimetal and β-Sn is a metal.`];
      }
      return [`R = ${P.R.toFixed(2)} a₀：两个 1s 轨道重叠 S = ${M.cur.S.toFixed(2)}。同相组合在两核之间堆积电子（成键，能量 ${M.cur.Eb.toFixed(2)} eV），反相组合在中点有节点（反键，${M.cur.Ea.toFixed(2)} eV）。`, `R = ${P.R.toFixed(2)} a₀: the 1s orbitals overlap by S = ${M.cur.S.toFixed(2)}. The in-phase sum piles charge between the nuclei (bonding, ${M.cur.Eb.toFixed(2)} eV); the out-of-phase one has a node at the midpoint (antibonding, ${M.cur.Ea.toFixed(2)} eV).`];
    },
  });

  /* ───── metallic_bond ───── */
  L.define('metallic_bond', {
    params: [{ k: 'rs', zh: '电子气参数 r_s（每电子球半径）', en: 'Electron-gas parameter r_s', min: 1.5, max: 6.5, step: 0.01, def: 3.93, unit: 'a₀' }],
    model(P) {
      // energy per electron (Ry) of jellium + ion cores (Wigner–Seitz / Ashcroft empty-core estimate):
      // E = 2.21/rs² (kinetic) − 0.916/rs (exchange) − 0.115 + 0.031 ln rs (correlation, Wigner/Nozières–Pines) − 1.8/rs (electrostatic, WS sphere) + 3 rc²/rs³ (empty core)
      const rc = 1.7;
      const parts = (rs) => ({ kin: 2.21 / (rs * rs), ex: -0.916 / rs, cor: -0.115 + 0.031 * Math.log(rs), es: -1.8 / rs, core: 3 * rc * rc / (rs * rs * rs) });
      const tot = (rs) => { const p = parts(rs); return p.kin + p.ex + p.cor + p.es + p.core; };
      let rmin = 3, emin = 0; for (let r = 1.5; r < 8; r += 0.005) { const e = tot(r); if (e < emin) { emin = e; rmin = r; } }
      return { parts, tot, rmin, emin, cur: parts(P.rs) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.62);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [1.5, 6.5], y: [-0.9, 1.0], xl: 'r_s (a₀)', yl: tr('每电子能量 (Ry)', 'Energy per electron (Ry)'), zeroY: true, title: tr('金属键的简化估算：电子气与离子实', 'Toy estimate of metallic bonding: electron gas and ion cores') });
      Pp.fn((r) => M.parts(r).kin, COL.h, 1.4, [4, 3]); Pp.fn((r) => M.parts(r).ex + M.parts(r).cor, COL.e, 1.4, [4, 3]);
      Pp.fn((r) => M.parts(r).es + M.parts(r).core, COL.a3, 1.4, [4, 3]); Pp.fn(M.tot, COL.a1, 2.4);
      Pp.vline(P.rs, COL.ef, [3, 3]); Pp.dot(M.rmin, M.emin, COL.ef, 5);
      [['Na', 3.93], ['K', 4.86], ['Al', 2.07], ['Cu', 2.67], ['Cs', 5.62]].forEach(([n, r], i) => { Pp.vline(r, COL.dim, [1, 4]); Pp.label(r, 0.9 - (i % 2) * 0.1, n, COL.dim, { size: 10, align: 'center' }); });
      g.legend(60, h - 46, [[COL.h, tr('动能 2.21/r_s²（泡利）', 'kinetic 2.21/r_s² (Pauli)'), 'dash'], [COL.e, tr('交换 + 关联', 'exchange + correlation'), 'dash'], [COL.a3, tr('静电（电子–离子）+ 离子实', 'electrostatic (e–ion) + core'), 'dash'], [COL.a1, tr('总和', 'total'), 'line']], lw - 60);
      // jellium picture
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('“正离子浸在电子海里”', '“Positive ions in a sea of electrons”'));
      const ctx = g.ctx, n = 5, box = Math.min(ir.w - 30, 240), sp = box / n, x0 = ir.x + (ir.w - box) / 2, y0 = ir.y + 40;
      ctx.fillStyle = 'rgba(78,168,255,0.12)'; ctx.fillRect(x0, y0, box, box);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) U.ball(ctx, x0 + (i + 0.5) * sp, y0 + (j + 0.5) * sp, sp * 0.16 * 1.7 / P.rs * 2.5, '#d9a066', 1);
      for (let k = 0; k < 40; k++) { const t = S.t * 0.6 + k * 1.7, x = x0 + box * (0.5 + 0.48 * Math.sin(t * 1.3 + k)), y = y0 + box * (0.5 + 0.48 * Math.sin(t * 0.9 + 2 * k)); g.electron(x, y, 3); }
      let y = y0 + box + 24;
      g.text(tr(`当前 r_s = ${P.rs.toFixed(2)} a₀：E = ${M.tot(P.rs).toFixed(3)} Ry/e`, `r_s = ${P.rs.toFixed(2)} a₀: E = ${M.tot(P.rs).toFixed(3)} Ry/e`), ir.x + 14, y, { size: 12.5, bold: true, color: COL.ef }); y += 22;
      g.text(tr(`模型平衡点 r_s = ${M.rmin.toFixed(2)} a₀，结合能 ≈ ${(-M.emin * 13.6).toFixed(1)} eV/电子（相对孤立离子 + 电子；Na 实验 r_s = 3.93）`, `Model minimum r_s = ${M.rmin.toFixed(2)} a₀, binding ≈ ${(-M.emin * 13.6).toFixed(1)} eV/electron (vs. free ions + electrons; Na: r_s = 3.93)`), ir.x + 14, y, { size: 11.5, maxW: ir.w - 28, color: COL.dim });
    },
    caption(P, M) {
      const c = M.cur;
      return [`压缩会提高动能，膨胀会削弱静电吸引。采用固定离子实半径和近似关联能时，模型在 r_s ≈ ${M.rmin.toFixed(1)} a₀ 达到最低能量。当前各项（Ry）：动能 ${c.kin.toFixed(2)}，交换关联 ${(c.ex + c.cor).toFixed(2)}，静电和离子实 ${(c.es + c.core).toFixed(2)}。`,
        `Compression raises the kinetic energy and expansion weakens electrostatic attraction. With a fixed ion-core radius and approximate correlation energy, the model has a minimum at r_s ≈ ${M.rmin.toFixed(1)} a₀. Current terms (Ry) are kinetic ${c.kin.toFixed(2)}, exchange and correlation ${(c.ex + c.cor).toFixed(2)}, and electrostatic plus core ${(c.es + c.core).toFixed(2)}.`];
    },
  });

  /* ───── elastic_constants ───── */
  const ELC = { cu: 'Cu', al: 'Al', si: 'Si', w: 'W', nacl: 'NaCl', fe: 'Fe' };
  L.define('elastic_constants', {
    choices: [
      { k: 'm', zh: '立方晶体', en: 'Cubic crystal', opts: Object.entries(ELC).map(([k, n]) => [k, n, n]), def: 'cu' },
      { k: 'mode', zh: '加载方式', en: 'Loading', opts: [['uni', '[100] 单轴拉伸', 'uniaxial [100]'], ['shear', '剪切 ε_xy', 'shear ε_xy'], ['hydro', '静水压', 'hydrostatic']], def: 'uni' },
    ],
    params: [{ k: 'eps', zh: '应变幅度（示意放大）', en: 'Strain amplitude (exaggerated)', min: 0, max: 0.15, step: 0.005, def: 0.08 }],
    model(P) {
      const n = ELC[P.m], { C11, C12, C44, rho_kgm3: rho } = root.SolidPhys.elastic.cubic(P.m);
      const B = (C11 + 2 * C12) / 3, A = 2 * C44 / (C11 - C12);
      const S11 = (C11 + C12) / ((C11 - C12) * (C11 + 2 * C12)), S12 = -C12 / ((C11 - C12) * (C11 + 2 * C12));
      const E100 = 1 / S11, nu = -S12 / S11;
      return { n, C11, C12, C44, rho, B, A, E100, nu };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.5);
      const r = g.panel(6, 6, lw, h - 12, tr('线弹性形变（应变放大）', 'Linear elastic deformation (strain exaggerated)'));
      const e = P.eps * (0.5 - 0.5 * Math.cos(S.t * 1.6));
      let exx = 0, eyy = 0, exy = 0;
      if (P.mode === 'uni') { exx = e; eyy = -M.nu * e; }
      if (P.mode === 'shear') exy = e;
      if (P.mode === 'hydro') { exx = eyy = -e / 2; }
      const n = 7, sp = Math.min(r.w, r.h - 40) / (n + 2), cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10;
      const pos = (i, j) => { const x = (i - (n - 1) / 2) * sp, y = (j - (n - 1) / 2) * sp; return [cx + x * (1 + exx) + y * exy, cy + y * (1 + eyy) + x * exy]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = pos(i, j); if (i < n - 1) { const b = pos(i + 1, j); g.line(a[0], a[1], b[0], b[1], '#3f556d', 1.4); } if (j < n - 1) { const b = pos(i, j + 1); g.line(a[0], a[1], b[0], b[1], '#3f556d', 1.4); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = pos(i, j); U.ball(ctx, a[0], a[1], sp * 0.2, '#9fc5e8', 1); }
      // force arrows
      const half = (n - 1) / 2 * sp + sp * 0.8;
      if (P.mode === 'uni') { g.arrow(cx + half, cy, cx + half + 40, cy, COL.h, 2.2); g.arrow(cx - half, cy, cx - half - 40, cy, COL.h, 2.2); }
      if (P.mode === 'shear') { g.arrow(cx - 40, cy - half, cx + 40, cy - half, COL.h, 2.2); g.arrow(cx + 40, cy + half, cx - 40, cy + half, COL.h, 2.2); }
      if (P.mode === 'hydro') [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => g.arrow(cx + a * (half + 40), cy + b * (half + 40), cx + a * half, cy + b * half, COL.h, 2.2));
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr(`${M.n}：立方晶体只有 3 个独立弹性常数`, `${M.n}: a cubic crystal has only 3 independent constants`));
      let y = ir.y + 42; const x = ir.x + 14;
      g.text('σ_i = Σ_j C_ij ε_j', x, y, { size: 14, color: COL.ef, bold: true }); y += 30;
      const mat = [[M.C11, M.C12, M.C12, 0, 0, 0], [M.C12, M.C11, M.C12, 0, 0, 0], [M.C12, M.C12, M.C11, 0, 0, 0], [0, 0, 0, M.C44, 0, 0], [0, 0, 0, 0, M.C44, 0], [0, 0, 0, 0, 0, M.C44]];
      const cw = Math.min(52, (ir.w - 28) / 6);
      mat.forEach((row, i) => row.forEach((v, j) => g.text(v ? v.toFixed(0) : '0', x + j * cw + cw - 6, y + i * 18, { size: 11, align: 'right', color: !v ? '#465669' : i === j && i < 3 ? COL.a4 : i < 3 && j < 3 ? COL.a2 : COL.a3 })));
      y += 6 * 18 + 16;
      const lines = [
        [tr('体弹模量 B = (C₁₁+2C₁₂)/3', 'Bulk modulus B = (C₁₁+2C₁₂)/3'), `${M.B.toFixed(1)} GPa`],
        [tr('[100] 杨氏模量 E', 'Young’s modulus E[100]'), `${M.E100.toFixed(1)} GPa`],
        [tr('泊松比 ν[100]', 'Poisson ratio ν[100]'), M.nu.toFixed(3)],
        [tr('各向异性 A = 2C₄₄/(C₁₁−C₁₂)', 'Anisotropy A = 2C₄₄/(C₁₁−C₁₂)'), `${M.A.toFixed(2)} ${Math.abs(M.A - 1) < 0.05 ? tr('（≈ 各向同性）', '(≈ isotropic)') : ''}`],
      ];
      lines.forEach(([a, b]) => { g.text(a, x, y, { size: 11.5, color: COL.dim }); g.text(b, ir.x + ir.w - 14, y, { size: 12.5, bold: true, align: 'right' }); y += 22; });
      g.text(tr('（单位 GPa，Voigt 记号 1 = xx, 4 = yz …）', '(GPa, Voigt notation 1 = xx, 4 = yz …)'), x, y + 4, { size: 10.5, color: COL.dim });
    },
    caption(P, M) {
      const what = { uni: ['沿 [100] 拉伸：横向按泊松比 ν 收缩', 'pulling along [100]: the sides contract by Poisson’s ratio ν'], shear: ['纯剪切：方格变成菱形，刚度由 C₄₄ 决定', 'pure shear: squares become rhombi, stiffness set by C₄₄'], hydro: ['静水压：体积均匀缩小，刚度由 B 决定', 'hydrostatic pressure: uniform shrinkage, stiffness set by B'] }[P.mode];
      return [`${what[0]}。${M.n}：C₁₁ = ${M.C11}，C₁₂ = ${M.C12}，C₄₄ = ${M.C44} GPa。${M.A > 1.5 ? '各向异性很强：[111] 比 [100] 硬得多。' : ''}`, `${what[1]}. ${M.n}: C₁₁ = ${M.C11}, C₁₂ = ${M.C12}, C₄₄ = ${M.C44} GPa.${M.A > 1.5 ? ' Strongly anisotropic: [111] is much stiffer than [100].' : ''}`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
