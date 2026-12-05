/* 格物 SolidLab — labs: magnetism (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const MUB_K = 0.67171;              // μ_B/k_B in K/T
  const UP = '#ff9f6b', DN = '#5fb3ff';

  // Brillouin function B_J(x), x = gJμ_B B / k_B T
  function brillouin(J, x) {
    if (Math.abs(x) < 1e-4) return (J + 1) / (3 * J) * x;
    const a = (2 * J + 1) / (2 * J), b = 1 / (2 * J), coth = (z) => 1 / Math.tanh(z);
    return a * coth(a * x) - b * coth(b * x);
  }
  U.brillouin = brillouin;
  // spin arrow (2D), length l, angle from +y
  function spin(g, x, y, l, ang, c, lw) { const dx = Math.sin(ang) * l / 2, dy = -Math.cos(ang) * l / 2; g.arrow(x - dx, y - dy, x + dx, y + dy, c, lw || 2, 6); }
  U.spin = spin;

  /* ───── diamagnetism ───── */
  const DIA = [['He', 2, -1.9], ['Ne', 10, -7.2], ['Ar', 18, -19.4], ['Kr', 36, -28.0], ['Xe', 54, -43.0], ['Cu', 0, -5.46], ['H₂O', 0, -13.0], ['Bi', 0, -280]];
  L.define('diamagnetism', {
    params: [{ k: 'B', zh: '外磁场 B（示意放大）', en: 'Applied field B (exaggerated)', min: 0, max: 10, step: 0.1, def: 5, unit: 'T' }],
    init(S) { S.ph = [0, 0]; },
    step(S, dt, P) { const w0 = 2.2, wl = w0 * 0.18 * P.B / 10; S.ph[0] += (w0 + wl) * dt; S.ph[1] -= (w0 - wl) * dt; },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.5);
      const r = g.panel(6, 6, lw, h - 12, tr('外场 B（指向纸外 ⊙）使两种绕向的轨道一快一慢 → 净感应磁矩反向', 'Field B (out of page ⊙) speeds one orbit sense up and slows the other → net moment opposes B'));
      const wl = 0.18 * P.B / 10;
      [[0, 1, tr('逆时针电子', 'counter-clockwise e⁻')], [1, -1, tr('顺时针电子', 'clockwise e⁻')]].forEach(([i, s, lab]) => {
        const cx = r.x + r.w * (0.27 + 0.46 * i), cy = r.y + r.h * 0.45, R = Math.min(r.w * 0.19, r.h * 0.3);
        U.ball(ctx, cx, cy, 10, '#d9a066');
        ctx.strokeStyle = COL.grid; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
        const a = S.ph[i]; g.electron(cx + R * Math.cos(a), cy - R * Math.sin(a), 6);
        g.arrow(cx + R * Math.cos(a + s * 0.35) * 1.0, cy - R * Math.sin(a + s * 0.35), cx + R * Math.cos(a + s * 0.6), cy - R * Math.sin(a + s * 0.6), COL.e, 1.5, 6);
        g.text(lab, cx, cy + R + 22, { align: 'center', color: COL.dim, size: 11 });
        const dv = s * wl; g.text((dv >= 0 ? tr('加速 ', 'faster ') : tr('减速 ', 'slower ')) + `Δω = ${s > 0 ? '+' : '−'}ω_L`, cx, cy + R + 40, { align: 'center', color: dv >= 0 ? COL.a1 : COL.h, size: 11 });
      });
      // field symbols and net induced moment
      for (let i = 0; i < 6; i++) { const x = r.x + 30 + i * (r.w - 60) / 5, y = r.y + 34; ctx.strokeStyle = COL.field; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.stroke(); ctx.fillStyle = COL.field; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
      const by = r.y + r.h - 40, len = 20 + 60 * P.B / 10;
      g.text(tr('净感应磁矩 Δμ = −e²⟨ρ²⟩B/4m（⊗，与 B 反向）', 'Net induced moment Δμ = −e²⟨ρ²⟩B/4m (⊗, opposite to B)'), r.x + r.w / 2, by, { align: 'center', color: COL.h, size: 12, bold: true });
      g.line(r.x + r.w / 2 - len, by + 18, r.x + r.w / 2 + len, by + 18, COL.h, 3);
      // bars: measured molar susceptibility (log scale)
      const pr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('代表性摩尔磁化率 −χ_mol（10⁻⁶ cm³/mol，cgs，对数轴）', 'Representative molar susceptibility −χ_mol (10⁻⁶ cm³/mol, cgs, log axis)'));
      const x0 = pr.x + 60, x1 = pr.x + pr.w - 60, top = pr.y + 40, rowH = (pr.h - 70) / DIA.length;
      const sx = (v) => x0 + (Math.log10(v) - 0) / (Math.log10(400) - 0) * (x1 - x0);
      [1, 10, 100].forEach((v) => { g.line(sx(v), top - 6, sx(v), pr.y + pr.h - 26, COL.grid, 1, [3, 3]); g.text(String(v), sx(v), pr.y + pr.h - 16, { align: 'center', size: 10, color: COL.dim }); });
      DIA.forEach(([n, Z, chi], i) => {
        const y = top + i * rowH + rowH / 2, v = -chi;
        g.rect(x0, y - rowH * 0.3, sx(v) - x0, rowH * 0.6, Z ? COL.a4 : n === 'Bi' ? COL.a2 : COL.a3);
        g.text(n, x0 - 8, y, { align: 'right', bold: true });
        const rr = Z ? Math.sqrt(v / (0.79 * Z)) : 0;
        g.text(v.toFixed(v < 10 ? 1 : 0) + (Z ? tr(`  →  √⟨r²⟩ ≈ ${rr.toFixed(2)} a₀`, `  →  √⟨r²⟩ ≈ ${rr.toFixed(2)} a₀`) : ''), sx(v) + 6, y, { size: 11, color: COL.dim });
      });
    },
    caption(P) {
      const wl = 1.602e-19 * P.B / (2 * 9.109e-31);
      return [`B = ${P.B} T 时，轨道拉莫尔频率 ω_L = eB/2m = ${sci(wl, 3)} rad/s。束缚电子模型给出 χ = −μ₀nZe²⟨r²⟩/6m。惰性气体半径是从代表性磁化率反推的多电子有效均方根半径。铋的轨道抗磁响应涉及多条能带，也随晶向而变。`,
        `At B = ${P.B} T, the orbital Larmor frequency ω_L = eB/2m = ${sci(wl, 3)} rad/s. The bound-electron model gives χ = −μ₀nZe²⟨r²⟩/6m. The noble-gas radii are effective multi-electron rms radii inferred from representative susceptibilities. The orbital response of bismuth involves multiple bands and depends on crystal direction.`];
    },
  });

  /* ───── curie_paramagnetism ───── */
  const IONS = { s: { J: 0.5, n: 'S = 1/2', c: COL.a1 }, cr: { J: 1.5, n: 'Cr³⁺ (J = 3/2)', c: COL.a4 }, fe: { J: 2.5, n: 'Fe³⁺ (J = 5/2)', c: COL.a3 }, gd: { J: 3.5, n: 'Gd³⁺ (J = 7/2)', c: COL.a2 } };
  L.define('curie_paramagnetism', {
    choices: [{ k: 'ion', zh: '磁性离子（模型取 g = 2）', en: 'Magnetic ion (model assumes g = 2)', opts: [['s', 'S = 1/2', 'S = 1/2'], ['cr', 'Cr³⁺ 3/2', 'Cr³⁺ 3/2'], ['fe', 'Fe³⁺ 5/2', 'Fe³⁺ 5/2'], ['gd', 'Gd³⁺ 7/2', 'Gd³⁺ 7/2']], def: 'gd' }],
    params: [
      { k: 'B', zh: '磁场 B', en: 'Field B', min: 0, max: 8, step: 0.05, def: 2, unit: 'T' },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 1, max: 300, def: 4, log: true, unit: 'K' },
    ],
    resetOn: ['ion'],
    model(P) { const J = IONS[P.ion].J, x = 2 * J * MUB_K * P.B / P.T; return { J, x, m: brillouin(J, x) }; },
    init(S, P) { const J = IONS[P.ion].J; S.s = []; for (let i = 0; i < 60; i++) S.s.push({ m: J, ph: S.R() * 6.28 }); },
    step(S, dt, P, M) {
      const J = M.J, lev = []; for (let m = -J; m <= J + 1e-9; m++) lev.push(m);
      const wts = lev.map((m) => Math.exp(2 * MUB_K * P.B * m / P.T - 2 * MUB_K * P.B * J / P.T)), Z = wts.reduce((a, b) => a + b, 0);
      S.s.forEach((s) => { s.ph += dt * 2.5; if (S.R() < dt * 2) { let u = S.R() * Z; for (let i = 0; i < lev.length; i++) { u -= wts[i]; if (u <= 0) { s.m = lev[i]; break; } } } });
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.38), J = M.J;
      const r = g.panel(6, 6, lw, h - 12, tr('每个离子的磁矩只能取 2J+1 个投影 m_J（绕 B 进动）', 'Each ion’s moment takes only 2J+1 projections m_J (precessing about B)'));
      const cols = 6, rows = 10, cw = (r.w - 20) / cols, ch = (r.h - 70) / rows;
      S.s.forEach((s, i) => {
        const x = r.x + 10 + (i % cols + 0.5) * cw, y = r.y + 28 + (Math.floor(i / cols) + 0.5) * ch;
        const th = Math.acos(s.m / Math.sqrt(J * (J + 1))), sx = Math.sin(th) * Math.cos(s.ph);
        spin(g, x, y, ch * 0.9, Math.atan2(sx, Math.cos(th)), s.m > 0 ? UP : s.m < 0 ? DN : COL.dim, 1.8);
      });
      const avg = S.s.reduce((a, s) => a + s.m, 0) / S.s.length / J;
      g.text(tr(`样本平均 ⟨m_J⟩/J = ${avg.toFixed(2)}   理论 B_J(x) = ${M.m.toFixed(2)}`, `sample ⟨m_J⟩/J = ${avg.toFixed(2)}   theory B_J(x) = ${M.m.toFixed(2)}`), r.x + r.w / 2, r.y + r.h - 22, { align: 'center', color: COL.ef, size: 12 });
      g.arrow(r.x + r.w - 16, r.y + r.h - 40, r.x + r.w - 16, r.y + 40, COL.field, 2); g.text('B', r.x + r.w - 16, r.y + 30, { color: COL.field, bold: true, align: 'center' });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [0, 4], y: [0, 1.08], xl: 'B/T (T/K)', yl: '⟨μ⟩ / gJμ_B', title: tr('布里渊函数 B_J(gJμ_B B/k_BT)：低场线性（居里定律），高场饱和', 'Brillouin function B_J(gJμ_B B/k_BT): linear at low field (Curie law), saturating at high field') });
      Object.keys(IONS).forEach((k) => { const Jj = IONS[k].J; Pp.fn((bt) => brillouin(Jj, 2 * Jj * MUB_K * bt), IONS[k].c, k === P.ion ? 2.6 : 1.2, k === P.ion ? null : [5, 3]); });
      Pp.fn((bt) => (J + 1) / (3 * J) * 2 * J * MUB_K * bt, COL.dim, 1, [2, 3]);
      Pp.dot(P.B / P.T, M.m, COL.ef, 6);
      g.legend(pr.x + 60, pr.y + pr.h - 50, Object.keys(IONS).map((k) => [IONS[k].c, IONS[k].n, k === P.ion ? 'line' : 'dash']).concat([[COL.dim, tr('居里极限', 'Curie limit'), 'dash']]), pr.w - 80);
    },
    caption(P, M) {
      const J = M.J, peff = 2 * Math.sqrt(J * (J + 1));
      return [`x = gJμ_B B/k_BT = ${M.x.toFixed(2)}，⟨μ⟩ = gJμ_B·B_J(x) = ${M.m.toFixed(3)} × ${(2 * J).toFixed(0)} μ_B。x ≪ 1 时 M = CB/μ₀T，居里常数 C = μ₀Np²μ_B²/3k_B，有效磁子数 p = g√(J(J+1)) = ${peff.toFixed(2)}。曲线给出理想独立磁矩模型中的结果。实际离子的 g 值和磁响应可能受晶场或相互作用影响。`,
        `x = gJμ_B B/k_BT = ${M.x.toFixed(2)}, ⟨μ⟩ = gJμ_B·B_J(x) = ${M.m.toFixed(3)} × ${(2 * J).toFixed(0)} μ_B. For x ≪ 1, M = CB/μ₀T with Curie constant C = μ₀Np²μ_B²/3k_B and effective magneton number p = g√(J(J+1)) = ${peff.toFixed(2)}. The curves are for ideal independent moments. Crystal fields and interactions can affect real-ion g factors and magnetic response.`];
    },
  });

  /* ───── pauli_paramagnetism ───── */
  L.define('pauli_paramagnetism', {
    choices: [{ k: 'm', zh: '金属', en: 'Metal', opts: [['na', 'Na', 'Na'], ['k', 'K', 'K'], ['cu', 'Cu', 'Cu'], ['al', 'Al', 'Al']], def: 'na' }],
    params: [{ k: 'b', zh: 'μ_B B / E_F（示意放大）', en: 'μ_B B / E_F (exaggerated)', min: 0, max: 0.15, step: 0.005, def: 0.08 }],
    init(S) { S.f = []; for (let i = 0; i < 14; i++) S.f.push({ p: S.R(), y: S.R() }); },
    step(S, dt) { S.f.forEach((f) => { f.p += dt * 0.5; if (f.p > 1) { f.p = 0; f.y = S.R(); } }); },
    model(P) {
      const m = U.MET[P.m], EF = m.EF, n = m.ne * 1e28, mu0 = 4e-7 * Math.PI, muB = 9.274e-24, EFJ = EF * 1.602e-19;
      const chiP = 1.5 * n * mu0 * muB * muB / EFJ;
      return { m, EF, chiP, chiC: (T) => n * mu0 * muB * muB / (1.380649e-23 * T) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.5);
      const r = g.panel(6, 6, lw, h - 12, tr('自旋分辨态密度：B 把 ↑、↓ 两半能带反向平移 ∓μ_B B', 'Spin-resolved DOS: B shifts the ↑ and ↓ halves by ∓μ_B B'));
      const cx = r.x + r.w / 2, yb = r.y + r.h - 40, yt = r.y + 50, sE = (yb - yt) / 1.4, sx = (r.w / 2 - 30) / Math.sqrt(1.4);
      const Y = (E) => yb - E * sE, sh = P.b;
      const half = (sgn, d, fillTo, col) => {   // sgn: −1 left(↑), +1 right(↓); band bottom at d
        ctx.beginPath(); ctx.moveTo(cx, Y(d));
        for (let E = d; E <= fillTo; E += 0.005) ctx.lineTo(cx + sgn * sx * Math.sqrt(Math.max(0, E - d)), Y(E));
        ctx.lineTo(cx, Y(fillTo)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = COL.axis; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let E = d; E <= 1.4; E += 0.005) { const x = cx + sgn * sx * Math.sqrt(Math.max(0, E - d)); E === d ? ctx.moveTo(x, Y(E)) : ctx.lineTo(x, Y(E)); } ctx.stroke();
      };
      half(-1, -sh, 1, 'rgba(255,159,107,0.35)'); half(1, sh, 1, 'rgba(95,179,255,0.35)');
      // highlight the transferred slices
      ctx.fillStyle = 'rgba(255,209,102,0.55)'; ctx.beginPath(); ctx.moveTo(cx, Y(1 - sh));
      for (let E = 1 - sh; E <= 1; E += 0.003) ctx.lineTo(cx - sx * Math.sqrt(E + sh), Y(E)); ctx.lineTo(cx, Y(1)); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.setLineDash([3, 3]); ctx.beginPath();
      for (let E = 1; E <= 1 + sh; E += 0.003) ctx.lineTo(cx + sx * Math.sqrt(E - sh), Y(E)); ctx.stroke(); ctx.setLineDash([]);
      g.line(r.x + 10, Y(1), r.x + r.w - 10, Y(1), COL.ef, 1.5, [6, 4]); g.text('E_F', r.x + r.w - 12, Y(1) - 10, { color: COL.ef, align: 'right', bold: true });
      g.line(cx, yb + 10, cx, yt - 20, COL.axis, 1);
      g.text(tr('↑ 自旋（磁矩平行 B）', '↑ spin (moment ∥ B)'), cx - 20, yt - 22, { align: 'right', color: UP, bold: true });
      g.text(tr('↓ 自旋（磁矩反平行）', '↓ spin (moment antiparallel)'), cx + 20, yt - 22, { color: DN, bold: true });
      g.arrow(cx + 8, Y(-sh) + 2, cx + 8, Y(sh) - 2, COL.field, 1.5, 5); g.text('2μ_B B', cx + 14, Y(0), { size: 10, color: COL.field });
      S.f.forEach((f) => { const E = 1 + sh * 0.5 - f.y * sh, xA = cx + sx * Math.sqrt(Math.max(0, E - sh)), xB = cx - sx * Math.sqrt(E + sh) * 1.0; if (sh > 0.005) g.electron(xA + (xB - xA) * f.p, Y(E) - 3 + 6 * f.y * 0, 3.2, 1 - Math.abs(f.p - 0.5)); });
      g.text(tr('只有费米面附近 ~μ_B B 的电子（金色）能翻转自旋', 'Only electrons within ~μ_B B of E_F (gold) can flip'), cx, r.y + r.h - 18, { align: 'center', color: COL.ef, size: 11 });
      const Q = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [1, 1000], y: [1e-7, 1], logx: true, logy: true, xl: 'T (K)', yl: tr('χ（SI，无量纲）', 'χ (SI, dimensionless)'), title: tr(`${M.m.n}：泡利 χ 与独立自旋 ½ 磁矩的比较`, `${M.m.n}: Pauli χ vs independent spin-½ moments`) });
      Q.fn((T) => M.chiC(T), COL.h, 2, [5, 3]); Q.hline(M.chiP, COL.a1, [1, 0]);
      Q.label(2, M.chiP * 2.2, tr(`χ_P = 3nμ₀μ_B²/2E_F = ${sci(M.chiP, 2)}`, `χ_P = 3nμ₀μ_B²/2E_F = ${sci(M.chiP, 2)}`), COL.a1);
      Q.label(30, M.chiC(30) * 2.5, tr('居里 nμ₀μ_B²/k_BT', 'Curie nμ₀μ_B²/k_BT'), COL.h);
      Q.vline(300, COL.dim, [3, 3], '300 K');
    },
    caption(P, M) {
      const ratio = M.chiP / M.chiC(300);
      return [`弱场下，费米面附近的电子贡献泡利磁化率 χ_P = μ₀μ_B²g(E_F)。300 K 时，${M.m.n} 的模型值是同密度独立自旋 ½ 磁矩居里值的 ${(ratio * 100).toFixed(1)}%。只有理想自由电子气的朗道抗磁项等于 −χ_P/3。实际金属还受能带和交换作用影响。`,
        `In weak fields, electrons near the Fermi surface give χ_P = μ₀μ_B²g(E_F). At 300 K the model value for ${M.m.n} is ${(ratio * 100).toFixed(1)}% of the Curie value for independent spin-½ moments at the same density. The Landau term −χ_P/3 applies to the ideal free-electron gas. Bands and exchange also influence real metals.`];
    },
  });

  /* ───── exchange ───── */
  function exPair(d, sym, N) {
    const lo = -d / 2 - 3.2, hi = d / 2 + 3.2, dx = (hi - lo) / N, ph = (x, c) => Math.exp(-((x - c) ** 2) / 2);
    const rho = new Float64Array(N * N); let nrm = 0, U = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x1 = lo + (i + 0.5) * dx, x2 = lo + (j + 0.5) * dx;
      const v = ph(x1, -d / 2) * ph(x2, d / 2) + sym * ph(x1, d / 2) * ph(x2, -d / 2), p = v * v;
      rho[i * N + j] = p; nrm += p; U += p / Math.sqrt((x1 - x2) ** 2 + 0.25);
    }
    return { rho, U: U / nrm, max: rho.reduce((a, b) => Math.max(a, b), 0), lo, hi };
  }
  L.define('exchange', {
    choices: [{ k: 'st', zh: '两电子态', en: 'Two-electron state', opts: [['s', '单重态：空间对称 + 自旋反平行', 'Singlet: symmetric space + antiparallel spins'], ['t', '三重态：空间反对称 + 自旋平行', 'Triplet: antisymmetric space + parallel spins']], def: 't' }],
    params: [{ k: 'd', zh: '两轨道中心距离 d（轨道宽度单位）', en: 'Orbital separation d (in orbital widths)', min: 0.3, max: 4, step: 0.05, def: 1.2 }],
    model(P) {
      const cur = exPair(P.d, P.st === 's' ? 1 : -1, 64), ds = [], dU = [];
      for (let d = 0.3; d <= 4.001; d += 0.1) { ds.push(d); dU.push(exPair(d, 1, 36).U - exPair(d, -1, 36).U); }
      return { cur, ds, dU, dUc: exPair(P.d, 1, 48).U - exPair(P.d, -1, 48).U };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.36) + 20, sz = Math.min(h - 112, lw - 20);
      const r = g.panel(6, 6, lw, h - 12, tr('|ψ(x₁, x₂)|²：两个电子坐标的联合概率', '|ψ(x₁, x₂)|²: joint probability of the two electron positions'));
      const N = 64, c = M.cur, px = sz / N, ox = r.x + (r.w - sz) / 2, oy = r.y + 26;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = c.rho[i * N + j] / c.max; ctx.fillStyle = `rgba(${Math.round(80 + 175 * v)},${Math.round(60 + 150 * v)},${Math.round(140 + 60 * v)},${0.15 + 0.85 * v})`; ctx.fillRect(ox + i * px, oy + (N - 1 - j) * px, px + 0.6, px + 0.6); }
      g.line(ox, oy + sz, ox + sz, oy, P.st === 't' ? COL.h : COL.ef, 1.5, [5, 4]);
      g.text('x₁', ox + sz - 8, oy + sz + 12, { color: COL.dim }); g.text('x₂', ox - 2, oy + 6, { color: COL.dim, align: 'right' });
      g.text(P.st === 't' ? tr('对角线 x₁ = x₂ 上 ψ = 0：两电子互相回避', 'ψ = 0 on the diagonal x₁ = x₂: the electrons avoid each other') : tr('对角线上概率不为零：两电子可以相遇', 'Non-zero on the diagonal: the electrons can meet'), r.x + r.w / 2, oy + sz + 30, { align: 'center', size: 11, color: P.st === 't' ? COL.h : COL.ef, maxW: r.w - 20 });
      g.text(tr(`排斥能 ≈ ${c.U.toFixed(3)}（软化库仑，任意单位）`, `Repulsion ≈ ${c.U.toFixed(3)} (softened Coulomb, arb.)`), r.x + r.w / 2, oy + sz + 62, { align: 'center', size: 11, color: COL.dim, maxW: r.w - 20 });
      const x2 = r.x + r.w + 8, w2 = (w - x2 - 12) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: w2, h: h * 0.55 }, { x: [0.3, 4], y: [0, Math.max(...M.dU) * 1.15], xl: 'd', yl: 'U_S − U_T', title: tr('库仑排斥之差：三重态总是更低', 'Repulsion difference: triplet always lower') });
      Pp.curve(M.ds, M.dU, COL.a3, 2.2); Pp.dot(P.d, M.dUc, COL.ef, 6);
      // two-spin Heisenberg levels
      const lr = g.panel(x2, h * 0.55 + 12, w2, h * 0.45 - 18, tr('海森堡形式 H = −2J S₁·S₂', 'Heisenberg form H = −2J S₁·S₂'));
      const ly = (e) => lr.y + lr.h / 2 + 10 - e * 40;
      [[-0.75, tr('单重态 S=0（×1）', 'singlet S=0 (×1)'), COL.ef], [0.25, tr('三重态 S=1（×3）', 'triplet S=1 (×3)'), COL.h]].forEach(([s, lab, col]) => { const e = -2 * 1 * s; g.line(lr.x + 30, ly(e), lr.x + lr.w * 0.5, ly(e), col, 3); g.text(lab, lr.x + lr.w * 0.5 + 8, ly(e), { color: col, size: 11 }); });
      g.text(tr('J > 0：三重态（平行）低 → 铁磁', 'J > 0: triplet (parallel) lower → ferromagnet'), lr.x + 12, lr.y + lr.h - 30, { size: 11, color: COL.dim });
      g.text(tr('J < 0：单重态（反平行）低 → 反铁磁', 'J < 0: singlet (antiparallel) lower → antiferromagnet'), lr.x + 12, lr.y + lr.h - 14, { size: 11, color: COL.dim });
      // Bethe–Slater curve (qualitative)
      const Q = g.plot({ x: x2 + w2 + 6, y: 6, w: w2, h: h - 12 }, { x: [1.2, 3.4], y: [-1, 1.2], xl: tr('原子间距 / 3d 壳层半径', 'interatomic distance / 3d-shell radius'), yl: 'J', zeroY: true, title: tr('贝特–斯莱特曲线（定性）', 'Bethe–Slater curve (qualitative)') });
      const bs = (x) => 9 * (x - 1.5) * Math.exp(-Math.abs(x - 1.5) / 0.3);
      Q.fn(bs, COL.a2, 2);
      [['Mn', 1.47], ['Fe', 1.63], ['Co', 1.82], ['Ni', 1.97]].forEach(([n, x]) => { Q.dot(x, bs(x), bs(x) > 0 ? COL.a1 : COL.h, 5); Q.label(x, bs(x) + 0.13, n, COL.text, { align: 'center', bold: true }); });
    },
    caption(P, M) {
      return [`泡利原理要求总波函数交换反对称：自旋平行（三重态）⇒ 空间部分反对称，x₁ = x₂ 处为零，两电子平均距离更大，库仑排斥小 ${M.dUc.toFixed(3)}（d = ${P.d}）。这是纯量子效应：磁有序的能量来自静电，而非磁偶极（后者弱约千倍）。原子内这使三重态更低（洪德规则）；H₂ 中两个核的吸引让成键单重态更低，J < 0。`,
        `The Pauli principle makes the total wavefunction antisymmetric: parallel spins (triplet) ⇒ an antisymmetric spatial part that vanishes at x₁ = x₂, so the electrons stay further apart and repel less by ${M.dUc.toFixed(3)} (d = ${P.d}). It is purely quantum: the energy behind magnetic order is electrostatic, not magnetic-dipolar (which is ~1000× weaker). Inside an atom this favours the triplet (Hund’s rule); in H₂ the attraction to both nuclei makes the bonding singlet lower, J < 0.`];
    },
  });

  /* ───── weiss_ferromagnet ───── */
  const solveM = (t, hh) => root.SolidPhys.mag.weiss({ J: 0.5, Tc: 1, T: t, B_T: hh / MUB_K }).m;
  function weissBranches(t, h) {
    // t·atanh(m) − m − h is monotone between its stationary points.
    const turn = Math.sqrt(Math.max(0, 1 - t)), bounds = t < 1 ? [-1, -turn, turn, 1] : [-1, 1];
    const residual = (m) => t * Math.atanh(m) - m - h;
    const roots = [];
    for (let i = 1; i < bounds.length; i++) {
      let lo = bounds[i - 1], hi = bounds[i], fLo = residual(lo), fHi = residual(hi);
      if (Math.abs(fHi) < 1e-14) roots.push(hi);
      if (Math.abs(fLo) < 1e-14 || Math.abs(fHi) < 1e-14 || Math.sign(fLo) === Math.sign(fHi)) continue;
      for (let j = 0; j < 55; j++) {
        const mid = (lo + hi) / 2, f = residual(mid);
        if (f === 0) { lo = hi = mid; break; }
        if (Math.sign(f) === Math.sign(fLo)) lo = mid;
        else hi = mid;
      }
      roots.push((lo + hi) / 2);
    }
    return roots;
  }
  L.define('weiss_ferromagnet', {
    params: [
      { k: 't', zh: '约化温度 T/T_C', en: 'Reduced temperature T/T_C', min: 0.05, max: 2, step: 0.01, def: 0.8 },
      { k: 'h', zh: '外场 μB/k_BT_C', en: 'Applied field μB/k_BT_C', min: 0, max: 0.3, step: 0.005, def: 0 },
    ],
    model(P) {
      const roots = weissBranches(P.t, P.h), m = roots[roots.length - 1], ts = [], ms = [], chi = [];
      for (let i = 1; i <= 200; i++) { const t = i * 2 / 200; ts.push(t); ms.push(solveM(t, P.h)); const mT = ms[ms.length - 1]; chi.push(t >= 1 ? t / (1 - mT * mT) - 1 : null); }
      return { m, ts, ms, chi, roots };
    },
    init(S) { S.s = []; for (let i = 0; i < 96; i++) S.s.push({ u: S.R() < 0.5 ? 1 : -1, a: 0 }); },
    step(S, dt, P, M) { const pu = (1 + M.m) / 2; S.s.forEach((s) => { if (S.R() < dt * 4) s.u = S.R() < pu ? 1 : -1; s.a += (s.u > 0 ? 0 : Math.PI) - s.a > 0 ? Math.min(dt * 12, (s.u > 0 ? 0 : Math.PI) - s.a) : Math.max(-dt * 12, (s.u > 0 ? 0 : Math.PI) - s.a); }); },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, a = Math.round(w * 0.3), b = Math.round(w * 0.33);
      const Pp = g.plot({ x: 6, y: 6, w: a, h: h - 12 }, { x: [-1.3, 1.3], y: [-1.3, 1.3], xl: 'm', yl: 'y', zeroY: true, title: tr('图解自洽方程 m = tanh[(m + h)T_C/T]', 'Graphical solution of m = tanh[(m + h)T_C/T]') });
      Pp.fn((m) => m, COL.dim, 1.5, [4, 3]); Pp.fn((m) => Math.tanh((m + P.h) / P.t), COL.a2, 2.2);
      M.roots.forEach((m) => {
        const slope = (1 - m * m) / P.t;
        Pp.dot(m, m, slope > 1 + 1e-9 ? COL.h : Math.abs(slope - 1) <= 1e-9 ? COL.dim : m === M.m || P.h === 0 ? COL.ef : COL.a4, 5);
      });
      Pp.label(-1.2, 1.1, P.h > 0 ? tr('外场打破 ±m 对称性', 'Applied field breaks the ±m symmetry') : P.t < 1 ? tr('T < T_C：斜率 T_C/T > 1，出现非零解', 'T < T_C: slope T_C/T > 1, non-zero roots') : tr('T ≥ T_C：只有 m = 0', 'T ≥ T_C: only m = 0'), COL.text, { size: 11 });
      const r = g.panel(a + 12, 6, b, h - 12, tr('自旋：每个都感受到邻居的“分子场” λM', 'Spins: each feels the neighbours’ “molecular field” λM'));
      const cols = 12, rows = 8, cw = (r.w - 20) / cols, ch = (r.h - 70) / rows;
      S.s.forEach((s, i) => spin(g, r.x + 10 + (i % cols + 0.5) * cw, r.y + 30 + (Math.floor(i / cols) + 0.5) * ch, ch * 0.8, s.a, Math.cos(s.a) > 0 ? UP : DN, 1.8));
      g.text(`m = ${M.m.toFixed(3)}`, r.x + r.w / 2, r.y + r.h - 24, { align: 'center', color: COL.ef, bold: true, size: 14 });
      const Q = g.plot({ x: a + b + 18, y: 6, w: w - a - b - 24, h: h - 12 }, { x: [0, 2], y: [0, 1.1], xl: 'T/T_C', yl: tr('m　/　χ⁻¹（任意单位）', 'm / χ⁻¹ (arb.)'), title: tr('磁化 m(T) 与微分磁化率的倒数 χ⁻¹', 'Magnetisation m(T) and inverse differential susceptibility χ⁻¹') });
      Q.curve(M.ts, M.ms, COL.a1, 2.2); Q.curve(M.ts.filter((t) => t >= 1), M.chi.filter((c) => c != null), COL.a3, 2, [5, 3]); Q.vline(1, COL.dim, [3, 3], 'T_C'); Q.dot(P.t, M.m, COL.ef, 6);
      g.legend(a + b + 70, h - 60, [[COL.a1, 'm(T)', 'line'], [COL.a3, 'χ⁻¹', 'dash']], 200);
    },
    caption(P, M) {
      return [`外斯假设每个磁矩感到正比于平均磁化的内场 B_E = λM。自洽解：T < T_C 时即使 B = 0 也有 m ≠ 0（自发磁化），近 T_C 处 m ∝ (1 − T/T_C)^{1/2}；零场线性响应在 T > T_C 时为 χ = C/(T − T_C)。铁的 T_C = 1043 K 对应 B_E ≈ k_BT_C/μ_B ≈ 1500 T——远超磁偶极场，只有量子交换作用（J）能提供。当前 m = ${M.m.toFixed(3)}。`,
        `Weiss assumed each moment feels an internal field B_E = λM proportional to the mean magnetisation. Self-consistently, below T_C m ≠ 0 even at B = 0 (spontaneous magnetisation), with m ∝ (1 − T/T_C)^{1/2} near T_C; above T_C, the zero-field linear response is χ = C/(T − T_C). Iron’s T_C = 1043 K implies B_E ≈ k_BT_C/μ_B ≈ 1500 T — far beyond any dipolar field; only quantum exchange (J) can supply it. Current m = ${M.m.toFixed(3)}.`].map((s, i) => s + [' 交点颜色：黄为平衡，蓝为亚稳，红为不稳定，灰为斜率等于 1。', ' Root markers: yellow for equilibrium, blue for metastability, red for instability and grey for unit slope.'][i]);
    },
  });

  /* ───── antiferromagnetism / ferrimagnetism ───── */
  L.define('antiferromagnetism', {
    choices: [{ k: 'type', zh: '类型', en: 'Type', opts: [['afm', '反铁磁 μ_A = μ_B', 'Antiferromagnet μ_A = μ_B'], ['ferri', '亚铁磁 μ_A = 2μ_B', 'Ferrimagnet μ_A = 2μ_B']], def: 'afm' }],
    params: [{ k: 't', zh: '约化温度 T/T_N 或 T/T_C', en: 'Reduced temperature T/T_N or T/T_C', min: 0.05, max: 2.5, step: 0.01, def: 0.6 }],
    model(P) {
      const a = 1, b = P.type === 'afm' ? 1 : 0.5;
      const ts = [], mag = [], ichi = [], chiPar = [];
      const chiOf = (t) => {
        const m = solveM(t, 0), d = 1 - m * m;
        if (a === b) return d / (t + d);
        const v = d / (t + d), w = t === 1 ? 0 : d / (t - d);
        return (a + b) ** 2 * v / 4 + (a - b) ** 2 * w / 4;
      };
      for (let i = 1; i <= 120; i++) { const t = i * 2.5 / 120; ts.push(t); const m = solveM(t, 0); mag.push(Math.abs(a - b) * m / (a + b)); const c = chiOf(t); ichi.push(t === 1 && a !== b ? 0 : c > 0 ? 1 / c : null); chiPar.push(c); }
      const A = solveM(P.t, 0), B = -A;
      return { a, b, A, B, ts, mag, ichi, chiPar, net: (a * A + b * B) / (a + b) };
    },
    init(S) { S.s = []; for (let i = 0; i < 80; i++) S.s.push(1); },
    step(S, dt, P, M) { S.s.forEach((v, i) => { const isA = (i % 10 + Math.floor(i / 10)) % 2 === 0, m = isA ? M.A : M.B; if (S.R() < dt * 4) S.s[i] = S.R() < (1 + m) / 2 ? 1 : -1; }); },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('两套子晶格 A（亮）、B（暗）：邻居倾向反平行', 'Two sublattices A (bright) and B (dim): neighbours prefer antiparallel'));
      const cw = (r.w - 20) / 10, ch = (r.h - 80) / 8;
      S.s.forEach((v, i) => { const isA = (i % 10 + Math.floor(i / 10)) % 2 === 0, l = ch * 0.62 * (isA ? M.a : M.b); spin(g, r.x + 10 + (i % 10 + 0.5) * cw, r.y + 30 + (Math.floor(i / 10) + 0.5) * ch, l, v > 0 ? 0 : Math.PI, isA ? (v > 0 ? UP : DN) : (v > 0 ? '#b9785a' : '#4a7fb0'), isA ? 2.2 : 1.6); });
      g.text(`m_A = ${M.A.toFixed(2)}   m_B = ${M.B.toFixed(2)}   ${tr('净磁化', 'net M')} = ${M.net.toFixed(2)}`, r.x + r.w / 2, r.y + r.h - 26, { align: 'center', color: COL.ef, bold: true });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const tc = P.type === 'afm' ? 'T_N' : 'T_C';
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 2.5], y: [0, 1.1], xl: `T/${tc}`, yl: P.type === 'afm' ? '|m_A|' : 'M_net', title: P.type === 'afm' ? tr('子晶格磁化：T_N 以下有序，但总磁化为零', 'Sublattice order below T_N, yet zero net moment') : tr('亚铁磁：两子晶格磁矩不等 → 净自发磁化', 'Ferrimagnet: unequal sublattice moments → net spontaneous moment') });
      Pp.curve(M.ts, P.type === 'afm' ? M.ts.map((t) => Math.abs(solveM(t, 0))) : M.mag, COL.a1, 2.2); Pp.vline(1, COL.dim, [3, 3], tc); Pp.dot(P.t, P.type === 'afm' ? Math.abs(M.A) : Math.abs(M.net), COL.ef, 6);
      const ymax = P.type === 'afm' ? 4 : 5;
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 2.5], y: [P.type === 'afm' ? 0 : -1, ymax], xl: `T/${tc}`, yl: '1/χ', zeroY: P.type !== 'afm', title: P.type === 'afm' ? tr('1/χ：高温居里–外斯 θ = −T_N（外推到负温度）', '1/χ: high-T Curie–Weiss with θ = −T_N (extrapolates to negative T)') : tr('亚铁磁逆磁化率：χ 在 T_C 发散', 'Ferrimagnet: χ diverges at T_C') });
      Q.curve(M.ts.filter((_, i) => M.ichi[i] != null), M.ichi.filter((v) => v != null), COL.a3, 2.2);
      if (P.type === 'afm') { Q.fn((t) => t + 1, COL.dim, 1, [4, 3]); Q.fn((t) => Math.max(2, t + 1), COL.a4, 1.2, [6, 3]); Q.label(0.15, 2.1, '1/χ⊥', COL.a4); Q.label(0.1, 0.4, tr('χ∥ → 0（T → 0）', 'χ∥ → 0 (T → 0)'), COL.a3); }
    },
    caption(P, M) {
      if (P.type === 'afm') return [`反铁磁：两个子晶格各自有序（m_A = −m_B = ${Math.abs(M.A).toFixed(2)}），宏观磁矩为零；中子衍射可通过磁布拉格峰直接看到有序结构，Shull 与 Smart 于 1949 年报告了 MnO 的结果。高温 χ = C/(T + T_N)（C 为总居里常数），比铁磁的 C/(T − T_C) 多出“负的”θ；T_N 处 χ 出现尖峰；以下平行易轴的 χ∥ 随 T→0 消失，垂直方向 χ⊥ 保持常数。`,
        `Antiferromagnet: each sublattice orders (m_A = −m_B = ${Math.abs(M.A).toFixed(2)}) but the net moment vanishes. Neutron magnetic Bragg peaks reveal the order directly, as Shull and Smart showed for MnO in 1949. At high T, χ = C/(T + T_N), with C the total Curie constant, a “negative” θ compared with a ferromagnet’s C/(T − T_C); χ peaks at T_N; below it χ∥ along the easy axis vanishes as T → 0 while χ⊥ stays constant.`];
      return [`这个交换对称的亚铁磁模型取反平行子晶格和不等磁矩，得到净磁化 M = μ_A m_A + μ_B m_B = ${M.net.toFixed(2)}（归一化）。真实铁氧体可有多种交换作用，也可能在 T_C 以下出现净磁化为零的补偿点。`,
        `This exchange-symmetric ferrimagnet model has antiparallel sublattices with unequal moments, giving net M = μ_A m_A + μ_B m_B = ${M.net.toFixed(2)} (normalised). Real ferrites can have several exchange couplings and compensation points where net M vanishes below T_C.`];
    },
  });

  /* ───── ising ───── */
  const NX = 96, NY = 60;
  const ISING_TC = 2 / Math.log(1 + Math.SQRT2);
  const onsager = (T) => (T < ISING_TC ? Math.pow(1 - Math.pow(Math.sinh(2 / T), -4), 0.125) : 0);
  L.define('ising', {
    params: [
      { k: 'T', zh: '温度 k_BT/J', en: 'Temperature k_BT/J', min: 0.5, max: 5, step: 0.01, def: 2.27 },
      { k: 'h', zh: '外场 h/J', en: 'Field h/J', min: -0.5, max: 0.5, step: 0.01, def: 0 },
    ],
    choices: [{ k: 'ini', zh: '初态', en: 'Start', opts: [['rand', '随机（淬火）', 'Random (quench)'], ['up', '全部向上', 'All up']], def: 'rand' }],
    resetOn: ['ini'],
    init(S, P) { S.s = new Int8Array(NX * NY); for (let i = 0; i < NX * NY; i++) S.s[i] = P.ini === 'up' ? 1 : S.R() < 0.5 ? 1 : -1; S.hist = []; S.acc = 0; S.sw = 0; },
    step(S, dt, P) {
      S.acc += dt * 30; const s = S.s, R = S.R;
      const ex = {}; [-8, -4, 0, 4, 8].forEach((d) => { ex[d] = [Math.exp(-(d + 2 * P.h) / P.T), Math.exp(-(d - 2 * P.h) / P.T)]; });
      while (S.acc >= 1) {
        S.acc -= 1;
        for (let n = 0; n < NX * NY; n++) {
          const i = (R() * NX) | 0, j = (R() * NY) | 0, k = j * NX + i, si = s[k];
          const nb = s[j * NX + (i + 1) % NX] + s[j * NX + (i + NX - 1) % NX] + s[((j + 1) % NY) * NX + i] + s[((j + NY - 1) % NY) * NX + i];
          const dE = 2 * si * nb; // + 2 h si handled in table
          const p = ex[dE][si > 0 ? 0 : 1];
          if (dE + 2 * P.h * si <= 0 || R() < p) s[k] = -si;
        }
        S.sw++; let m = 0; for (let k = 0; k < NX * NY; k++) m += s[k]; S.hist.push(m / (NX * NY)); if (S.hist.length > 300) S.hist.shift();
      }
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, cell = Math.min((w * 0.55 - 20) / NX, (h - 50) / NY);
      const r = g.panel(6, 6, NX * cell + 20, h - 12, tr(`二维伊辛模型（${NX}×${NY}，梅特罗波利斯，周期边界）`, `2D Ising model (${NX}×${NY}, Metropolis, periodic)`));
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { ctx.fillStyle = S.s[j * NX + i] > 0 ? '#e9895f' : '#2c5d8f'; ctx.fillRect(r.x + 10 + i * cell, r.y + 26 + j * cell, cell + 0.3, cell + 0.3); }
      g.text(tr(`已扫描 ${S.sw} 次（每个自旋平均尝试翻转一次 = 一次扫描）`, `${S.sw} sweeps (one sweep = one flip attempt per spin)`), r.x + 12, r.y + r.h - 12, { size: 11, color: COL.dim });
      const x2 = r.x + r.w + 6, ww = w - x2 - 6, hh = (h - 18) / 2;
      const m = S.hist.length ? S.hist[S.hist.length - 1] : 0;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 300], y: [-1, 1], xl: tr('采样点（每次更新后记录）', 'Samples (one per update)'), yl: 'm', zeroY: true, title: tr('有限晶格的磁化取样', 'Magnetisation samples on a finite lattice') });
      Pp.curve(S.hist.map((_, i) => i), S.hist, COL.a1, 1.6);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0.5, 5], y: [0, 1.05], xl: 'k_BT/J', yl: '|m|', title: tr('零场无限晶格：杨振宁精确解与平均场', 'Infinite lattice, zero field: Yang vs mean field') });
      Q.fn(onsager, COL.a2, 2.2, null, 400); Q.fn((T) => (T < 4 ? solveM(T / 4, 0) : 0), COL.dim, 1.2, [4, 3]);
      Q.vline(ISING_TC, COL.a2, [3, 3], 'T_c = 2.269'); Q.vline(4, COL.dim, [3, 3], tr('平均场 4', 'MF 4')); if (P.h === 0) Q.dot(P.T, Math.abs(m), COL.ef, 6);
    },
    caption(P, S) {
      return ['有限晶格的短程取样可显示团簇和磁化涨落，结果也受初态和取样时长影响。外场 h 会偏向一个方向。关联长度发散和自发磁化指零场无限晶格的平衡极限，昂萨格给出 T_c = 2.269 J/k_B，杨振宁给出 β = 1/8。',
        'A short run on a finite lattice can show clusters and magnetisation fluctuations. The initial state and sampling duration affect the trace. Applied h favours one orientation. Diverging correlation length and spontaneous magnetisation describe the infinite-lattice equilibrium limit at zero field, with Onsager’s T_c = 2.269 J/k_B and Yang’s β = 1/8.'];
    },
  });

  /* ───── magnons ───── */
  L.define('magnons', {
    params: [
      { k: 'k', zh: '波矢 ka/π', en: 'Wavevector ka/π', min: 0, max: 1, step: 0.01, def: 0.25 },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 0, max: 400, step: 1, def: 150, unit: 'K' },
    ],
    init(S) { S.ph = 0; },
    step(S, dt, P) { S.ph += dt * (0.6 + 3.2 * (1 - Math.cos(Math.PI * P.k)) / 2); },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.5);
      const r = g.panel(6, 6, w - 12, top - 6, tr('自旋波：每个自旋绕 z 轴进动，相邻自旋相位差 ka（倾角已放大）', 'Spin wave: every spin precesses about z, neighbours differ in phase by ka (tilt exaggerated)'));
      const N = 18, V = U.view3(r.x + r.w / 2, r.y + r.h * 0.8, (r.w - 80) / N, 0.25, 0.35), th = 0.45, kap = Math.PI * P.k;
      const tips = [];
      for (let n = 0; n < N; n++) {
        const x = n - (N - 1) / 2, ph = kap * n - S.ph;
        const b = V(x, 0, 0), t = V(x + Math.sin(th) * Math.cos(ph) * 0.9, Math.sin(th) * Math.sin(ph) * 0.9, Math.cos(th) * 1.5);
        ctx.strokeStyle = 'rgba(135,150,168,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
        for (let a = 0; a <= 6.3; a += 0.2) { const c = V(x + Math.sin(th) * Math.cos(a) * 0.9, Math.sin(th) * Math.sin(a) * 0.9, Math.cos(th) * 1.5); a ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]); } ctx.stroke();
        U.ball(ctx, b[0], b[1], 5, '#9aa4b1'); g.arrow(b[0], b[1], t[0], t[1], UP, 2.2, 7); tips.push(t);
      }
      ctx.strokeStyle = COL.a2; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); tips.forEach((t, i) => (i ? ctx.lineTo(t[0], t[1]) : ctx.moveTo(t[0], t[1]))); ctx.stroke(); ctx.setLineDash([]);
      const lw = Math.round(w * 0.5);
      const Pp = g.plot({ x: 6, y: top + 6, w: lw, h: h - top - 12 }, { x: [-1, 1], y: [0, 4.25], xl: 'ka/π', yl: 'ħω / JS', title: tr('铁磁体磁振子色散 ħω = 2JS(1 − cos ka)：小 k 时 ∝ k²', 'Ferromagnetic magnon dispersion ħω = 2JS(1 − cos ka): ∝ k² at small k') });
      Pp.fn((x) => 2 * (1 - Math.cos(Math.PI * x)), COL.a2, 2.2); Pp.fn((x) => (Math.PI * x) ** 2, COL.dim, 1, [4, 3]);
      Pp.dot(P.k, 2 * (1 - Math.cos(Math.PI * P.k)), COL.ef, 6); Pp.label(-0.95, 3.8, tr('虚线：小波矢极限 ħω ≈ JS(ka)²', 'dashed: small-wavevector limit ℏω ≈ JS(ka)²'), COL.dim, { size: 10 });
      const Q = g.plot({ x: lw + 12, y: top + 6, w: w - lw - 18, h: h - top - 12 }, { x: [0, 400], y: [0.9, 1.002], xl: 'T (K)', yl: 'M(T)/M(0)', title: tr('三维低温布洛赫定律（示例外推）', '3D low-T Bloch law (illustrative extrapolation)') });
      Q.fn((T) => 1 - 7.5e-6 * T ** 1.5, COL.a3, 2.2); Q.fn((T) => 1 - 3.4e-6 * T ** 1.5, COL.a4, 2.2);
      Q.dot(P.T, 1 - 7.5e-6 * P.T ** 1.5, COL.a3, 5); Q.dot(P.T, 1 - 3.4e-6 * P.T ** 1.5, COL.a4, 5);
      g.legend(lw + 70, h - 50, [[COL.a3, 'Ni  A = 7.5×10⁻⁶ K^{-3/2}', 'line'], [COL.a4, 'Fe  A = 3.4×10⁻⁶ K^{-3/2}', 'line']], w - lw - 80);
    },
    caption(P) {
      return [`一维链在 ka = ${P.k.toFixed(2)}π 时有 ħω = ${(2 * (1 - Math.cos(Math.PI * P.k))).toFixed(2)} JS。右图另用三维低温关系 ΔM/M(0) ≈ A T^{3/2}。Fe 和 Ni 的 A 是示例值，取决于样品和拟合区间。曲线外推至 400 K。`,
        `For the 1D chain at ka = ${P.k.toFixed(2)}π, ħω = ${(2 * (1 - Math.cos(Math.PI * P.k))).toFixed(2)} JS. The right plot uses the 3D low-temperature law ΔM/M(0) ≈ A T^{3/2}. The Fe and Ni coefficients are illustrative and depend on the sample and fit interval. The curves extrapolate to 400 K.`];
    },
  });

  /* ───── magnetic_domains: zero-T random-field Ising model, driven loop ───── */
  const DX = 110, DY = 64;
  L.define('magnetic_domains', {
    params: [
      { k: 'sig', zh: '无序强度 σ/J（缺陷、晶粒）', en: 'Disorder σ/J (defects, grains)', min: 0.8, max: 3.5, step: 0.05, def: 2.2 },
      { k: 'spd', zh: '扫场速度', en: 'Sweep speed', min: 0.2, max: 2, step: 0.05, def: 1 },
    ],
    resetOn: ['sig'],
    init(S, P) {
      S.s = new Int8Array(DX * DY).fill(-1); S.f = new Float32Array(DX * DY);
      for (let i = 0; i < DX * DY; i++) S.f[i] = U.gauss(S.R) * P.sig;
      S.ph = -Math.PI / 2; S.H = -(4 + P.sig); S.tr = []; S.jump = 0;
    },
    step(S, dt, P) {
      const Hm = 4 + 1.6 * P.sig; S.ph += dt * P.spd * 0.6; S.H = Hm * Math.sin(S.ph);
      const s = S.s, f = S.f, nb = (k) => { const i = k % DX, j = (k / DX) | 0; return s[j * DX + (i + 1) % DX] + s[j * DX + (i + DX - 1) % DX] + s[((j + 1) % DY) * DX + i] + s[((j + DY - 1) % DY) * DX + i]; };
      const q = []; for (let k = 0; k < DX * DY; k++) { const hl = nb(k) + f[k] + S.H; if (hl * s[k] < 0) q.push(k); }
      let flips = 0;
      while (q.length) {
        const k = q.pop(); const hl = nb(k) + f[k] + S.H; if (hl * s[k] >= 0) continue;
        s[k] = -s[k]; flips++;
        const i = k % DX, j = (k / DX) | 0; q.push(j * DX + (i + 1) % DX, j * DX + (i + DX - 1) % DX, ((j + 1) % DY) * DX + i, ((j + DY - 1) % DY) * DX + i);
      }
      if (flips > 25) S.jump = 0.4; S.jump = Math.max(0, S.jump - dt);
      let m = 0; for (let k = 0; k < DX * DY; k++) m += s[k]; m /= DX * DY;
      S.tr.push([S.H, m]); if (S.tr.length > 1600) S.tr.shift(); S.m = m;
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, cell = Math.min((w * 0.55 - 20) / DX, (h - 60) / DY);
      const r = g.panel(6, 6, DX * cell + 20, h - 12, tr('磁化翻转类比：橙色向上，蓝色向下', 'Reversal analogy: orange up, blue down'));
      for (let j = 0; j < DY; j++) for (let i = 0; i < DX; i++) { ctx.fillStyle = S.s[j * DX + i] > 0 ? '#e9895f' : '#2c5d8f'; ctx.fillRect(r.x + 10 + i * cell, r.y + 26 + j * cell, cell + 0.3, cell + 0.3); }
      if (S.jump > 0) g.text(tr('巴克豪森跳变！', 'Barkhausen jump!'), r.x + r.w - 14, r.y + r.h - 14, { align: 'right', color: COL.ef, bold: true });
      g.text(`H = ${S.H.toFixed(2)} J`, r.x + 14, r.y + r.h - 14, { color: COL.field, bold: true });
      const Hm = 4 + 1.6 * P.sig;
      const Pp = g.plot({ x: r.x + r.w + 6, y: 6, w: w - r.x - r.w - 12, h: h - 12 }, { x: [-Hm, Hm], y: [-1.1, 1.1], xl: 'H / J', yl: 'M / M_s', zeroY: true, title: tr('磁滞回线（零温随机场伊辛模型）', 'Hysteresis loop (zero-T random-field Ising model)') });
      Pp.curve(S.tr.map((p) => p[0]), S.tr.map((p) => p[1]), COL.a3, 1.8); Pp.vline(0, COL.grid, [2, 2]);
      Pp.dot(S.H, S.m ?? -1, COL.ef, 6);
    },
    caption(P) {
      return [`随机场强度 σ = ${P.sig}。扫场时自旋翻转可成批扩散，类比巴克豪森跳变。模型省略长程偶极作用，图样只表示扫场中的翻转。扫场步数和翻转计数并非微观时间。`,
        `The random-field strength is σ = ${P.sig}. Spins can flip in avalanches during the sweep, analogous to Barkhausen jumps. The model omits long-range dipolar interactions and shows reversal during the sweep. Sweep steps and flip counts do not measure microscopic time.`];
    },
  });

  /* ───── magnetic_resonance (Bloch equations, rotating frame) ───── */
  L.define('magnetic_resonance', {
    choices: [{ k: 'kind', zh: '体系', en: 'System', opts: [['nmr', 'NMR（质子）', 'NMR (proton)'], ['esr', 'ESR（自由电子）', 'ESR (free electron)']], def: 'nmr' }],
    params: [
      { k: 'B0', zh: '静磁场 B₀', en: 'Static field B₀', min: 0.1, max: 12, step: 0.1, def: 1.5, unit: 'T' },
      { k: 'det', zh: '失谐 (ω − ω₀)/ω₁', en: 'Detuning (ω − ω₀)/ω₁', min: -4, max: 4, step: 0.05, def: 0 },
      { k: 'rel', zh: '弛豫 1/(ω₁T₂)', en: 'Relaxation 1/(ω₁T₂)', min: 0, max: 1, step: 0.01, def: 0.08 },
    ],
    resetOn: ['det', 'kind'],
    init(S) { S.M = [0, 0, 1]; S.hist = []; S.tr = []; S.lab = 0; S.tt = 0; },
    step(S, dt, P) {
      const W1 = 2 * Math.PI * 0.2, Wd = P.det * W1, g2 = P.rel * W1, g1 = g2 / 2, n = 6, h = dt / n;
      for (let s = 0; s < n; s++) {
        const [x, y, z] = S.M;   // dM/dt = Ω × M − relaxation, Ω = (ω₁, 0, Δ)
        const omega = Math.hypot(W1, Wd), a = W1 / omega, b = Wd / omega;
        const c = Math.cos(omega * h), si = Math.sin(omega * h), dot = a * x + b * z;
        const d2 = Math.exp(-g2 * h), d1 = Math.exp(-g1 * h);
        S.M = [(x * c - b * y * si + a * dot * (1 - c)) * d2,
          (y * c + (b * x - a * z) * si) * d2,
          1 + (z * c + a * y * si + b * dot * (1 - c) - 1) * d1];
      }
      S.tt += dt; S.lab += dt * 5;
      S.hist.push([S.tt, S.M[2]]); if (S.hist.length > 500) S.hist.shift();
      const c = Math.cos(S.lab), si = Math.sin(S.lab); S.tr.push([S.M[0] * c - S.M[1] * si, S.M[0] * si + S.M[1] * c, S.M[2]]); if (S.tr.length > 260) S.tr.shift();
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42);
      const r = g.panel(6, 6, lw, h - 12, tr('实验室系：磁化 M 绕 B₀ 快速进动，同时被 B₁ 慢慢“扳倒”', 'Lab frame: M precesses fast about B₀ while B₁ slowly tips it over'));
      const V = U.view3(r.x + r.w / 2, r.y + r.h * 0.55, Math.min(r.w, r.h) * 0.33, 0.6, 0.35);
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1; [0].forEach(() => { ctx.beginPath(); for (let a = 0; a <= 6.3; a += 0.1) { const p = V(Math.cos(a), Math.sin(a), 0); a ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); ctx.beginPath(); for (let a = 0; a <= 6.3; a += 0.1) { const p = V(Math.cos(a), 0, Math.sin(a)); a ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); });
      const o = V(0, 0, 0), zt = V(0, 0, 1.35); g.arrow(o[0], o[1], zt[0], zt[1], COL.field, 2); g.text('B₀', zt[0] + 8, zt[1], { color: COL.field, bold: true });
      const b1 = V(Math.cos(S.lab) * 0.6, Math.sin(S.lab) * 0.6, 0); g.arrow(o[0], o[1], b1[0], b1[1], COL.a4, 2); g.text('B₁(t)', b1[0] + 6, b1[1] + 10, { color: COL.a4, size: 11 });
      ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); S.tr.forEach((p, i) => { const q = V(p[0], p[1], p[2]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.stroke();
      const t = S.tr.length ? S.tr[S.tr.length - 1] : [0, 0, 1], tp = V(t[0], t[1], t[2]); g.arrow(o[0], o[1], tp[0], tp[1], COL.ef, 3, 9); g.text('M', tp[0] + 8, tp[1] - 6, { color: COL.ef, bold: true });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const t1 = S.tt;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [Math.max(0, t1 - 15), Math.max(15, t1)], y: [-1.1, 1.1], xl: tr('时间（ω₁ 演示单位：拉比周期 5 s）', 'time (demo units: Rabi period 5 s)'), yl: 'M_z', zeroY: true, title: tr('拉比振荡：共振且无弛豫时 M_z 在 +1 与 −1 之间翻转', 'Rabi oscillation: on resonance without relaxation, M_z swings between +1 and −1') });
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.ef, 2);
      const G = Math.max(0.02, P.rel);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [-4, 4], y: [0, 1.1], xl: '(ω − ω₀)/ω₁', yl: tr('吸收（归一）', 'absorption (norm.)'), title: tr('弱探测洛伦兹线形（无功率展宽）', 'Weak-probe Lorentzian (no power broadening)') });
      Q.fn((d) => G * G / (G * G + d * d) , COL.a2, 2.2, null, 400); Q.dot(P.det, G * G / (G * G + P.det * P.det), COL.ef, 6);
    },
    caption(P) {
      const gam = P.kind === 'nmr' ? 42.577e6 : 28.025e9, f = gam * P.B0;
      const fs = f >= 1e9 ? (f / 1e9).toFixed(2) + ' GHz' : (f / 1e6).toFixed(1) + ' MHz';
      return [`磁矩在 B₀ 中以拉莫尔频率 f₀ = (γ/2π)B₀ 进动：${P.kind === 'nmr' ? '质子 42.58 MHz/T' : '电子 28.0 GHz/T'}，B₀ = ${P.B0} T 时 f₀ = ${fs}（${P.kind === 'nmr' ? '射频' : '微波'}）。加一个与进动同步旋转的弱场 B₁，在旋转坐标系里它是静场，能把 M 扳倒——只有频率对上才行（共振）。失谐时 M 只画小圆锥；T₂ 让横向分量衰减，决定谱线宽。MRI 正是用梯度磁场把 f₀ 变成位置编码。`,
        `A moment in B₀ precesses at the Larmor frequency f₀ = (γ/2π)B₀: ${P.kind === 'nmr' ? 'proton 42.58 MHz/T' : 'electron 28.0 GHz/T'}, so at B₀ = ${P.B0} T, f₀ = ${fs} (${P.kind === 'nmr' ? 'radio-frequency' : 'microwave'}). A weak field B₁ rotating in step with the precession is static in the rotating frame and can tip M over — only if the frequency matches (resonance). Off resonance M only traces a small cone; T₂ kills the transverse part and sets the linewidth. MRI uses field gradients to turn f₀ into a position code.`].map((s, i) => s + [' 吸收图仅作弱探测参考，半高半宽最小取 0.02 个 ω₁。', ' The absorption plot is a weak-probe reference, with a minimum half-width of 0.02 in units of ω₁.'][i]);
    },
  });

  /* ───── gmr ───── */
  L.define('gmr', {
    params: [
      { k: 'H', zh: '外场 H/H_sat', en: 'Field H/H_sat', min: -1.2, max: 1.2, step: 0.01, def: 0 },
      { k: 'al', zh: '自旋散射比 α = ρ↓/ρ↑', en: 'Spin asymmetry α = ρ↓/ρ↑', min: 1, max: 10, step: 0.1, def: 4 },
      { k: 'tcr', zh: '隔离层 Cr 厚度', en: 'Cr spacer thickness', min: 0.5, max: 5, step: 0.05, def: 0.9, unit: 'nm' },
    ],
    model(P) {
      const J = (t) => -Math.cos(2 * Math.PI * (t - 0.9) / 1.8) / (t * t);     // RKKY-like, Fe/Cr long period ≈ 1.8 nm
      const afc = J(P.tcr) < 0, th = afc ? 2 * Math.acos(clamp(Math.abs(P.H), 0, 1)) : 0;
      const r = 1, R = P.al, RP = 2 * r * R / (r + R), RAP = (r + R) / 2, Rth = RP + (RAP - RP) * (1 - Math.cos(th)) / 2;
      return { J, afc, th, RP, RAP, R: Rth, gmr: (RAP - RP) / RP };
    },
    init(S) { S.e = []; for (let i = 0; i < 46; i++) S.e.push({ x: S.R(), y: S.R(), s: i % 2 ? 1 : -1, fl: 0, vy: 0 }); },
    step(S, dt, P, M) {
      const m1 = 0, m2 = M.th;
      S.e.forEach((e) => {
        const lay = e.x < 0.4 ? m1 : e.x > 0.6 ? m2 : null;
        let p = 0.3;
        if (lay != null) { const mis = (1 - e.s * Math.cos(lay)) / 2; p = 0.4 + mis * (P.al - 1) * 1.2; }
        if (S.R() < p * dt * 2) { e.fl = 0.18; e.vy = (S.R() - 0.5) * 2; }
        e.fl = Math.max(0, e.fl - dt); e.x += dt * 0.12 / (1 + p * 0.6); e.y = clamp(e.y + e.vy * dt * 0.2, 0.02, 0.98); e.vy *= 0.95;
        if (e.x > 1) { e.x = 0; e.y = S.R(); }
      });
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.42);
      const r = g.panel(6, 6, w - 12, top, tr('Fe | Cr | Fe 三层膜：↑ 自旋（橙）与 ↓ 自旋（蓝）电子在各层受到的散射不同', 'Fe | Cr | Fe trilayer: ↑-spin (orange) and ↓-spin (blue) electrons scatter differently in each layer'));
      const bx = r.x + 30, bw = r.w - 60, by = r.y + 30, bh = r.h - 44;
      [[0, 0.4, '#3a2c22', 0], [0.4, 0.6, '#2a2f38', null], [0.6, 1, '#3a2c22', M.th]].forEach(([a, b, c, ang]) => {
        g.rect(bx + a * bw, by, (b - a) * bw, bh, c, '#445');
        const cx = bx + (a + b) / 2 * bw, cy = by + bh / 2;
        if (ang != null) { ctx.globalAlpha = 0.5; spin(g, cx, cy, bh * 0.7, ang, '#ffd8a8', 6); ctx.globalAlpha = 1; g.text('Fe', cx, by + 10, { align: 'center', color: COL.dim, bold: true }); }
        else g.text('Cr', cx, by + 10, { align: 'center', color: COL.dim, bold: true });
      });
      S.e.forEach((e) => { const x = bx + e.x * bw, y = by + e.y * bh; if (e.fl) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); } ctx.fillStyle = e.s > 0 ? UP : DN; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill(); });
      g.arrow(bx - 22, by + bh / 2, bx - 4, by + bh / 2, COL.text, 1.5); g.text('I', bx - 26, by + bh / 2 - 10, { color: COL.text });
      const y2 = top + 12, h2 = h - y2 - 6, c1 = Math.round(w * 0.3), c2 = Math.round(w * 0.35);
      const nr = g.panel(6, y2, c1, h2, tr('双电流模型（莫特）：两种自旋并联', 'Two-current model (Mott): spin channels in parallel'));
      const res = (x, y, lab, big) => { g.rect(x, y - 8, big ? 46 : 22, 16, big ? 'rgba(255,107,107,0.6)' : 'rgba(126,231,135,0.6)', COL.axis); g.text(lab, x + (big ? 23 : 11), y, { size: 10, align: 'center', color: '#000' }); };
      const yA = nr.y + 50, yB = nr.y + 95, x0 = nr.x + 30;
      const bigUp1 = false, bigUp2 = Math.cos(M.th) < 0;
      g.text('↑', x0 - 14, yA, { color: UP, bold: true }); g.line(x0, yA, x0 + 170, yA, COL.axis); res(x0 + 20, yA, bigUp1 ? 'R' : 'r', bigUp1); res(x0 + 100, yA, bigUp2 ? 'R' : 'r', bigUp2);
      g.text('↓', x0 - 14, yB, { color: DN, bold: true }); g.line(x0, yB, x0 + 170, yB, COL.axis); res(x0 + 20, yB, 'R', true); res(x0 + 100, yB, bigUp2 ? 'r' : 'R', !bigUp2);
      g.text(`R_P = 2rR/(r+R) = ${M.RP.toFixed(2)} r`, nr.x + 12, nr.y + nr.h - 56, { size: 11 });
      g.text(`R_AP = (r+R)/2 = ${M.RAP.toFixed(2)} r`, nr.x + 12, nr.y + nr.h - 38, { size: 11 });
      g.text(`GMR = (α−1)²/4α = ${(M.gmr * 100).toFixed(0)}%`, nr.x + 12, nr.y + nr.h - 18, { size: 12, bold: true, color: COL.ef });
      const Pp = g.plot({ x: c1 + 12, y: y2, w: c2, h: h2 }, { x: [-1.2, 1.2], y: [M.RP * 0.97, M.RAP * 1.03 + 0.01], xl: 'H/H_sat', yl: 'R / r', title: M.afc ? tr('R(H)：零场反平行 → 高阻；饱和场平行 → 低阻', 'R(H): antiparallel at zero field → high R; saturated → low R') : tr('该厚度下层间铁磁耦合：始终平行，无 GMR', 'Ferromagnetic coupling at this thickness: always parallel, no GMR') });
      Pp.fn((H) => { const th = M.afc ? 2 * Math.acos(clamp(Math.abs(H), 0, 1)) : 0; return M.RP + (M.RAP - M.RP) * (1 - Math.cos(th)) / 2; }, COL.a3, 2.2); Pp.dot(P.H, M.R, COL.ef, 6);
      const Q = g.plot({ x: c1 + c2 + 18, y: y2, w: w - c1 - c2 - 24, h: h2 }, { x: [0.5, 5], y: [-4.5, 4.5], xl: tr('Cr 厚度 (nm)', 'Cr thickness (nm)'), yl: 'J_inter', zeroY: true, title: tr('Fe/Cr 层间耦合的长周期分量（示意）', 'Fe/Cr long-period coupling component (schematic)') });
      Q.fn(M.J, COL.a2, 2, null, 300); Q.dot(P.tcr, clamp(M.J(P.tcr), -4.4, 4.4), M.afc ? COL.h : COL.a1, 6); Q.label(0.6, -3.8, tr('J < 0：反铁磁耦合', 'J < 0: antiferro coupling'), COL.h, { size: 10 });
    },
    caption(P, M) {
      return [`铁磁金属中 ↑、↓ 自旋电子的态密度不同，散射率也不同（ρ↓/ρ↑ = α = ${P.al}）。两层磁化平行时，“多数自旋”电子在两层都畅通，构成短路通道 → 低阻；反平行时每种自旋都在某一层被强散射 → 高阻。层间夹角 θ = ${(M.th * 180 / Math.PI).toFixed(0)}°，R = ${M.R.toFixed(2)} r。1988 年费尔与格林贝格尔在 Fe/Cr 中发现，2007 年获诺贝尔奖；该效应后来用于高灵敏度硬盘读头。`,
        `In a ferromagnetic metal ↑ and ↓ electrons see different densities of states and scattering rates (ρ↓/ρ↑ = α = ${P.al}). With parallel layers the majority-spin electrons pass both layers easily — a short circuit → low R; antiparallel, every spin is strongly scattered in one layer → high R. Current angle θ = ${(M.th * 180 / Math.PI).toFixed(0)}°, R = ${M.R.toFixed(2)} r. Discovered by Fert and Grünberg in Fe/Cr in 1988 (Nobel 2007), it was later used in sensitive hard-disk read heads.`].map((s, i) => s + [' H 按当前构型的 H_sat 归一。曲线只示意约 1.8 nm 的长周期分量，短周期成分可随生长条件和取向变化。', ' H is scaled by the saturation field of the current configuration. The curve shows only the roughly 1.8 nm component. Shorter periods can depend on growth and orientation.'][i]);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
