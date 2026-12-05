/* 格物 SolidLab — ported from 能带 BandLab — labs: band theory (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const HB = 0.0380998;        // ħ²/2m₀ in eV·nm²
  const KT = (T) => 8.617333e-5 * T;

  /* symmetric eigen-solver (cyclic Jacobi), returns ascending eigenvalues (and vectors if asked) */
  function eigSym(A, vecs) {
    const n = A.length, a = A.map((r) => r.slice()), v = vecs ? A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0))) : null;
    for (let sweep = 0; sweep < 60; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
      if (off < 1e-20) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-14) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        if (v) for (let k = 0; k < n; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
      }
    }
    const idx = a.map((_, i) => i).sort((i, j) => a[i][i] - a[j][j]);
    return { val: idx.map((i) => a[i][i]), vec: v ? idx.map((i) => v.map((r) => r[i])) : null };
  }
  root.SolidX = root.SolidX || {}; root.SolidX.eigSym = eigSym;

  /* ───── free_electron ───── */
  const METALS = [['na', 'Na', 2.65e22], ['al', 'Al', 18.1e22], ['cu', 'Cu', 8.47e22], ['k', 'K', 1.40e22], ['si', 'n-Si 10¹⁹ (m₀ toy)', 1e19]];
  L.define('free_electron_gas', {
    params: [
      { k: 'N', zh: '二维盒中电子数 N', en: 'Electrons in the 2D box N', min: 2, max: 400, step: 2, def: 120 },
      { k: 'T', zh: '温度（以 E_F 为单位）kT/E_F', en: 'Temperature kT/E_F', min: 0, max: 0.3, step: 0.005, def: 0.04 },
    ],
    choices: [{ k: 'met', zh: '三维材料（右下读数）', en: '3D material (readout)', opts: METALS.map((m) => [m[0], m[1], m[1]]), def: 'cu' }],
    model(P) {
      // 2D box, periodic BC: k = (2π/L)(nx, ny), spin 2 → fill lowest N/2 orbitals
      const pts = []; for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) pts.push([i, j, i * i + j * j]);
      pts.sort((a, b) => a[2] - b[2]);
      const nOrb = P.N / 2, kF = Math.sqrt(nOrb / Math.PI);          // area πkF² = N/2 states (units 2π/L)
      const n = METALS.find((m) => m[0] === P.met)[2], kF3 = Math.cbrt(3 * Math.PI * Math.PI * n) * 1e-7;  // nm⁻¹
      const EF3 = HB * kF3 * kF3, vF = 1.0546e-34 * kF3 * 1e9 / 9.109e-31, TF = EF3 / 8.617333e-5;
      const inside = 2 * pts.filter((p) => p[2] <= kF * kF).length;   // states actually inside the drawn circle (shell effect)
      return { pts, kF, nOrb, EF: kF * kF, n, kF3, EF3, vF, TF, inside };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(h - 12);
      const r = g.panel(6, 6, lw, h - 12, tr('k 空间：每个允许态占 (2π/L)²，自旋简并 2', 'k-space: each allowed state occupies (2π/L)², spin degeneracy 2'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = (r.h - 50) / 2 / 13;
      const kTE = P.T * M.EF;
      for (const [i, j, k2] of M.pts) {
        if (Math.abs(i) > 13 || Math.abs(j) > 13) continue;
        const f = kTE > 1e-9 ? 1 / (1 + Math.exp(clamp((k2 - M.EF) / kTE, -60, 60))) : (k2 <= M.EF ? 1 : 0);
        const x = cx + i * sc, y = cy - j * sc;
        g.ctx.globalAlpha = 0.25 + 0.75 * f; g.ctx.fillStyle = f > 0.5 ? COL.e : '#3a4656';
        g.ctx.beginPath(); g.ctx.arc(x, y, Math.max(1.2, sc * 0.28 * (0.6 + 0.4 * f)), 0, 7); g.ctx.fill(); g.ctx.globalAlpha = 1;
      }
      g.ctx.strokeStyle = COL.ef; g.ctx.lineWidth = 2; g.ctx.setLineDash([6, 4]); g.ctx.beginPath(); g.ctx.arc(cx, cy, M.kF * sc, 0, 7); g.ctx.stroke(); g.ctx.setLineDash([]);
      { const s = tr('费米圆（3D 中为费米球）', 'Fermi circle (Fermi sphere in 3D)'); g.font(11); const wd = g.ctx.measureText(s).width; g.text(s, clamp(cx + M.kF * sc * 0.72, r.x + 6, r.x + r.w - 6 - wd), Math.max(r.y + 30, cy - M.kF * sc * 0.72 - 10), { size: 11, color: COL.ef }); }
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: Math.round(h * 0.58) };
      const Emax = Math.max(M.EF * 1.6, 10);
      const Pp = g.plot(pr, { x: [-Math.sqrt(Emax), Math.sqrt(Emax)], y: [0, Emax], title: tr('E = ħ²k²/2m 与占据（亮点 = 占据）', 'E = ħ²k²/2m and occupation (bright = filled)'), xl: 'k_x (2π/L)', yl: 'E (ħ²/2m·(2π/L)²)' });
      Pp.fn((k) => k * k, COL.a4, 2);
      for (let i = -13; i <= 13; i++) { const E = i * i; if (E > Emax) continue; const f = kTE > 1e-9 ? 1 / (1 + Math.exp(clamp((E - M.EF) / kTE, -60, 60))) : (E <= M.EF ? 1 : 0); Pp.dot(i, E, f > 0.5 ? COL.e : '#3a4656', 3); }
      Pp.hline(M.EF, COL.ef, [6, 4], 'E_F');
      const ir = g.panel(pr.x, pr.y + pr.h + 6, pr.w, h - pr.h - 18, tr('三维自由电子气：', '3D free-electron gas: ') + METALS.find((m) => m[0] === P.met)[1]);
      const rows = [['n', sci(M.n, 3) + ' cm⁻³'], ['k_F = (3π²n)^{1/3}', M.kF3.toFixed(2) + ' nm⁻¹'], ['E_F = ħ²k_F²/2m', (M.EF3 < 0.1 ? (M.EF3 * 1000).toFixed(1) + ' meV' : M.EF3.toFixed(2) + ' eV')], ['v_F', sci(M.vF, 2) + ' m/s'], ['T_F = E_F/k', sci(M.TF, 2) + ' K']];
      rows.forEach(([k, v], i) => { const col = i % 2, row = Math.floor(i / 2); g.text(k, ir.x + 12 + col * ir.w / 2, ir.y + 34 + row * 22, { size: 12, color: COL.dim }); g.text(v, ir.x + (col + 1) * ir.w / 2 - 12, ir.y + 34 + row * 22, { size: 12.5, align: 'right', bold: true }); });
    },
    caption(P, M) {
      const sh = M.inside !== P.N ? [`（有限网格上圆内恰有 ${M.inside} 个态——壳层效应，N 越大越接近连续）`, ` (on the finite grid the circle holds ${M.inside} states — a shell effect that fades as N grows)`] : ['', ''];
      return [`N = ${P.N} 个电子按面积 πk_F² 定出费米圆${sh[0]}；kT = ${P.T.toFixed(2)} E_F 时只有费米面附近 ~kT 宽的一层被"抹开"——这就是金属电子热容很小的原因。金属 T_F ~ 10⁴–10⁵ K，室温电子气高度简并。`,
        `${P.N} electrons set the Fermi circle through its area πk_F²${sh[1]}; at kT = ${P.T.toFixed(2)} E_F only a shell ~kT wide at the Fermi surface is smeared — which is why the electronic heat capacity of metals is small. In metals T_F ~ 10⁴–10⁵ K: the electron gas is highly degenerate at room temperature.`];
    },
  });

  /* ───── bloch_theorem ───── */
  L.define('bloch_theorem', {
    params: [
      { k: 'k', zh: '波矢 k', en: 'Wavevector k', min: -1, max: 1, step: 0.01, def: 0.3, unit: 'π/a' },
      { k: 'V', zh: '周期势强度', en: 'Periodic potential strength', min: 0, max: 1, step: 0.01, def: 0.6 },
    ],
    choices: [{ k: 'show', zh: '显示', en: 'Show', opts: [['re', 'Re ψ 与 u_k', 'Re ψ and u_k'], ['abs', '|ψ|²（每个原胞都相同）', '|ψ|² (same in every cell)'], ['G', 'k 与 k + 2π/a 等价', 'k and k + 2π/a are equivalent']], def: 're' }],
    model(P) { return {}; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, N = 6, kk = P.k * Math.PI;
      const u = (x) => 1 + P.V * 0.8 * Math.cos(2 * Math.PI * x) + P.V * 0.25 * Math.cos(4 * Math.PI * x);   // periodic part, x in units of a
      const pot = g.panel(6, 6, w - 12, 84, tr('周期势 V(x + a) = V(x)：离子实', 'Periodic potential V(x + a) = V(x): ion cores'));
      const sx = (x) => pot.x + 30 + (x / N) * (pot.w - 60);
      for (let i = 0; i <= N; i++) { U.ball(g.ctx, sx(i), pot.y + 50, 9, '#7fb3e6'); }
      g.ctx.strokeStyle = COL.dim; g.ctx.beginPath(); for (let i = 0; i <= 400; i++) { const x = i / 400 * N, y = pot.y + 34 + 36 * P.V * Math.exp(-((x - Math.round(x)) ** 2) / 0.02); i ? g.ctx.lineTo(sx(x), y) : g.ctx.moveTo(sx(x), y); } g.ctx.stroke();
      const ph = -S.t * 1.5;
      const pr = { x: 6, y: 96, w: w - 12, h: h - 102 };
      if (P.show === 'abs') {
        const Pp = g.plot(pr, { x: [0, N], y: [0, 3.6], title: tr('|ψ_k(x)|² = |u_k(x)|²：概率密度与晶格同周期，电子不属于任何一个原子', '|ψ_k(x)|² = |u_k(x)|²: lattice-periodic probability — the electron belongs to no single atom'), xl: 'x / a', yl: '|ψ|²' });
        Pp.fn((x) => u(x) ** 2, COL.ef, 2, null, 400); return;
      }
      const Pp = g.plot(pr, { x: [0, N], y: [-2.4, 2.4], title: P.show === 'G' ? tr('同一个态：e^{ikx}u_k(x) = e^{i(k+G)x}·[e^{−iGx}u_k(x)]（G = 2π/a）', 'The same state: e^{ikx}u_k(x) = e^{i(k+G)x}·[e^{−iGx}u_k(x)] (G = 2π/a)') : tr('布洛赫波 ψ_k(x) = e^{ikx}·u_k(x)：平面波 × 晶格周期函数', 'Bloch wave ψ_k(x) = e^{ikx}·u_k(x): plane wave × lattice-periodic function'), xl: 'x / a', yl: 'Re ψ', zeroY: true });
      Pp.fn((x) => u(x) * Math.cos(kk * x + ph), COL.e, 2.2, null, 500);
      Pp.fn((x) => Math.cos(kk * x + ph), COL.a1, 1.2, [5, 4], 300);
      Pp.fn((x) => u(x), COL.dim, 1, [2, 3], 300);
      if (P.show === 'G') { const k2 = kk + 2 * Math.PI; Pp.fn((x) => Math.cos(k2 * x + ph), COL.a3, 1.2, [5, 4], 500); }
      g.legend(pr.x + 60, pr.y + pr.h - 40, P.show === 'G' ? [[COL.e, 'Re ψ', 'line'], [COL.a1, 'cos kx', 'dash'], [COL.a3, 'cos (k+2π/a)x', 'dash']] : [[COL.e, 'Re ψ_k', 'line'], [COL.a1, tr('包络 cos kx', 'envelope cos kx'), 'dash'], [COL.dim, 'u_k(x)', 'dash']]);
    },
    caption(P) {
      const lam = Math.abs(P.k) < 1e-6 ? '∞' : (2 / Math.abs(P.k)).toFixed(2) + ' a';
      return [`k = ${P.k.toFixed(2)} π/a：包络波长 2π/|k| = ${lam}。从一个原胞到下一个，ψ 只多一个相位因子 e^{ika}；k 只需取第一布里渊区 [−π/a, π/a]。`, `k = ${P.k.toFixed(2)} π/a: envelope wavelength 2π/|k| = ${lam}. From one cell to the next ψ only picks up the phase e^{ika}; k need only range over the first Brillouin zone [−π/a, π/a].`];
    },
  });

  /* ───── nearly_free ───── */
  function nfe(a, V1, V2, nG, kpts) {          // 1D plane-wave Hamiltonian, energies in eV, a in nm
    const G = []; for (let m = -nG; m <= nG; m++) G.push(m);
    const VG = (d) => (Math.abs(d) === 1 ? -V1 : Math.abs(d) === 2 ? -V2 : 0);
    const bands = []; const ks = [];
    for (let i = 0; i <= kpts; i++) {
      const k = -1 + 2 * i / kpts; ks.push(k);
      const H = G.map((m, r) => G.map((n, c) => (r === c ? HB * ((k + 2 * m) * Math.PI / a) ** 2 : VG(m - n))));
      const e = eigSym(H).val; e.forEach((E, b) => { (bands[b] = bands[b] || []).push(E); });
    }
    return { ks, bands };
  }
  L.define('nearly_free', {
    params: [
      { k: 'V1', zh: '傅里叶分量 V₁ (G = 2π/a)', en: 'Fourier component V₁ (G = 2π/a)', min: 0, max: 1.5, step: 0.01, def: 0.5, unit: 'eV' },
      { k: 'V2', zh: '傅里叶分量 V₂ (G = 4π/a)', en: 'Fourier component V₂ (G = 4π/a)', min: 0, max: 1.5, step: 0.01, def: 0.3, unit: 'eV' },
    ],
    choices: [{ k: 'zone', zh: '布里渊区图式', en: 'Zone scheme', opts: [['ext', '扩展区', 'extended'], ['red', '简约区', 'reduced']], def: 'ext' }],
    model(P) {
      const a = 0.5, r = nfe(a, P.V1, P.V2, 4, 200), E1 = HB * (Math.PI / a) ** 2;
      const g1 = [r.bands[0][0], r.bands[1][0]], g2 = [r.bands[1][100], r.bands[2][100]];
      return { a, r, E1, gap1: g1[1] - g1[0], gap2: g2[1] - g2[0], g1, g2 };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.6), Emax = 5 * M.E1;
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: P.zone === 'ext' ? [-3, 3] : [-1, 1], y: [0, Emax], title: tr('近自由电子：在 k = nπ/a 处打开能隙（一阶 ≈ 2|V_G|）', 'Nearly free electrons: gaps open at k = nπ/a (≈ 2|V_G| to first order)'), xl: 'k (π/a)', yl: 'E (eV)' });
      Pp.fn((k) => HB * (k * Math.PI / M.a) ** 2, COL.dim, 1, [3, 4]);
      const cols = [COL.a4, COL.a2, COL.a1, COL.a3, COL.a4];
      M.r.bands.slice(0, 5).forEach((E, b) => {
        if (P.zone === 'red') { Pp.curve(M.r.ks, E, cols[b], 2.2); return; }
        // unfold band b to |k| in [b, b+1] (π/a units)
        const xs = [], ys = [];
        M.r.ks.forEach((k, i) => { const kk = Math.abs(k); const ke = b % 2 === 0 ? b + kk : b + 1 - kk; xs.push(ke); ys.push(E[i]); });
        const o = xs.map((x, i) => [x, ys[i]]).sort((p, q) => p[0] - q[0]);
        Pp.curve(o.map((p) => p[0]), o.map((p) => p[1]), cols[b], 2.2); Pp.curve(o.map((p) => -p[0]), o.map((p) => p[1]), cols[b], 2.2);
      });
      [[M.g1, 1], [M.g2, 2]].forEach(([gp, n]) => { g.ctx.fillStyle = 'rgba(255,209,102,0.12)'; g.ctx.fillRect(Pp.X0, Pp.sy(gp[1]), Pp.X1 - Pp.X0, Pp.sy(gp[0]) - Pp.sy(gp[1])); Pp.label(P.zone === 'ext' ? -2.95 : -0.95, (gp[0] + gp[1]) / 2, tr(`第 ${n} 能隙 ${(gp[1] - gp[0]).toFixed(2)} eV`, `gap ${n}: ${(gp[1] - gp[0]).toFixed(2)} eV`), COL.ef, { size: 10 }); });
      // right: standing waves at the zone boundary
      const rr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('k = π/a 处的两个驻波', 'The two standing waves at k = π/a'));
      const P2 = g.plot({ x: rr.x, y: rr.y + 20, w: rr.w, h: rr.h - 80 }, { panel: false, x: [0, 3], y: [0, 2.2], xl: 'x / a', yl: '|ψ|²' });
      for (let i = 0; i <= 3; i++) { const px = P2.sx(i); U.ball(g.ctx, px, P2.Y0 - 6, 6, '#7fb3e6'); }
      P2.fn((x) => 2 * Math.cos(Math.PI * x) ** 2, COL.ev, 2, null, 300);
      P2.fn((x) => 2 * Math.sin(Math.PI * x) ** 2, COL.ec, 2, null, 300);
      g.legend(rr.x + 12, rr.y + rr.h - 48, [[COL.ev, tr('ψ₋ ∝ cos：电子堆在离子上 → 能量低', 'ψ₋ ∝ cos: piles on ions → lower E'), 'line']]);
      g.legend(rr.x + 12, rr.y + rr.h - 28, [[COL.ec, tr('ψ₊ ∝ sin：电子在离子之间 → 能量高', 'ψ₊ ∝ sin: between ions → higher E'), 'line']]);
    },
    caption(P, M) { return [`数值对角化：第一能隙 ${M.gap1.toFixed(3)} eV，第二能隙 ${M.gap2.toFixed(3)} eV；一阶微扰只给出 2V₁ = ${(2 * P.V1).toFixed(2)}、2V₂ = ${(2 * P.V2).toFixed(2)} eV——V 越大、越偏离（高阶耦合，V₂ = 0 时第二能隙也不为零）。在区边界，前进波被布拉格反射成驻波，两种驻波的势能不同——这就是能隙的来源。`, `Exact diagonalisation: gap 1 = ${M.gap1.toFixed(3)} eV, gap 2 = ${M.gap2.toFixed(3)} eV; first-order theory gives only 2V₁ = ${(2 * P.V1).toFixed(2)} and 2V₂ = ${(2 * P.V2).toFixed(2)} eV — the larger V, the bigger the deviation (higher-order coupling; even V₂ = 0 leaves a second gap). At the zone boundary travelling waves are Bragg-reflected into standing waves with different potential energy — that is where gaps come from.`]; },
  });

  /* ───── kronig_penney ───── */
  function kpRHS(E, V0, w, b) {      // cos(ka) = f(E); energies eV, lengths nm
    const al = Math.sqrt(Math.max(E, 1e-12) / HB);
    if (E < V0) { const be = Math.sqrt((V0 - E) / HB), bb = Math.min(be * b, 40); return Math.cos(al * w) * Math.cosh(bb) + (be * be - al * al) / (2 * al * be) * Math.sin(al * w) * Math.sinh(bb); }
    if (Math.abs(E - V0) < 1e-9) E += 1e-9;
    const bp = Math.sqrt((E - V0) / HB); return Math.cos(al * w) * Math.cos(bp * b) - (al * al + bp * bp) / (2 * al * bp) * Math.sin(al * w) * Math.sin(bp * b);
  }
  L.define('kronig_penney', {
    params: [
      { k: 'V0', zh: '势垒高度 V₀', en: 'Barrier height V₀', min: 0, max: 10, step: 0.05, def: 3, unit: 'eV' },
      { k: 'b', zh: '势垒宽度 b（< a）', en: 'Barrier width b (< a)', min: 0.02, max: 0.24, step: 0.005, def: 0.1, unit: 'nm' },
      { k: 'a', zh: '周期 a', en: 'Period a', min: 0.3, max: 1, step: 0.01, def: 0.5, unit: 'nm' },
    ],
    model(P) {
      const b = Math.min(P.b, P.a * 0.8), w = P.a - b, Emax = 8, N = 1600, E = [], f = [];
      for (let i = 0; i <= N; i++) { const e = 0.002 + Emax * i / N; E.push(e); f.push(kpRHS(e, P.V0, w, b)); }
      const bands = []; let cur = null;
      // band edges: bisect |f(E)| = 1 between grid points; a band still open at Emax is flagged as truncated
      const g1 = (e) => Math.abs(kpRHS(e, P.V0, w, b)) - 1, edge = (lo, hi) => { for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; if (g1(lo) * g1(c) <= 0) hi = c; else lo = c; } return (lo + hi) / 2; };
      for (let i = 0; i <= N; i++) {
        const ok = Math.abs(f[i]) <= 1;
        if (ok && !cur) cur = [i ? edge(E[i - 1], E[i]) : E[i], E[i], false];
        if (ok) cur[1] = E[i];
        if (!ok && cur) { cur[1] = edge(E[i - 1], E[i]); bands.push(cur); cur = null; }
      }
      if (cur) { cur[2] = true; bands.push(cur); }
      return { E, f, bands, b, w, Emax };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.5);
      const top = g.panel(6, 6, w - 12, 70, tr('一维周期方势阱：阱宽 w = a − b，势垒 V₀ × b', '1D periodic square wells: well w = a − b, barriers V₀ × b'));
      const sx = (x) => top.x + 20 + x / (4 * P.a) * (top.w - 40), yb = top.y + 62, yt = top.y + 28;
      g.ctx.strokeStyle = COL.a4; g.ctx.lineWidth = 2; g.ctx.beginPath(); g.ctx.moveTo(sx(0), yb);
      for (let c = 0; c < 4; c++) { const x0 = c * P.a; g.ctx.lineTo(sx(x0 + M.w), yb); g.ctx.lineTo(sx(x0 + M.w), yt); g.ctx.lineTo(sx(x0 + P.a), yt); g.ctx.lineTo(sx(x0 + P.a), yb); }
      g.ctx.stroke();
      const Pf = g.plot({ x: 6, y: 82, w: lw, h: h - 88 }, { x: [-4, 4], y: [0, M.Emax], title: tr('图解法：|f(E)| ≤ 1 的能量才允许', 'Graphical solution: only energies with |f(E)| ≤ 1 are allowed'), xl: 'f(E) = cos ka', yl: 'E (eV)' });
      M.bands.forEach(([lo, hi]) => { g.ctx.fillStyle = 'rgba(95,179,255,0.14)'; g.ctx.fillRect(Pf.X0, Pf.sy(hi), Pf.X1 - Pf.X0, Pf.sy(lo) - Pf.sy(hi)); });
      g.ctx.fillStyle = 'rgba(255,209,102,0.10)'; g.ctx.fillRect(Pf.sx(-1), Pf.Y1, Pf.sx(1) - Pf.sx(-1), Pf.Y0 - Pf.Y1);
      Pf.curve(M.f, M.E, COL.ef, 1.8); Pf.vline(1, COL.dim, [3, 3]); Pf.vline(-1, COL.dim, [3, 3]); Pf.hline(P.V0, COL.a4, [4, 3], 'V₀');
      const Pk = g.plot({ x: lw + 12, y: 82, w: w - lw - 18, h: h - 88 }, { x: [-1, 1], y: [0, M.Emax], title: tr('E(k)：允许带（简约区）', 'E(k): allowed bands (reduced zone)'), xl: 'k (π/a)', yl: 'E (eV)' });
      M.bands.forEach(([lo, hi], bi) => { g.ctx.fillStyle = 'rgba(95,179,255,0.08)'; g.ctx.fillRect(Pk.X0, Pk.sy(hi), Pk.X1 - Pk.X0, Pk.sy(lo) - Pk.sy(hi)); void bi; });
      const ks = [], Es = []; M.E.forEach((e, i) => { if (Math.abs(M.f[i]) <= 1) { ks.push(Math.acos(M.f[i]) / Math.PI); Es.push(e); } else { ks.push(NaN); Es.push(NaN); } });
      Pk.curve(ks, Es, COL.a4, 2); Pk.curve(ks.map((k) => -k), Es, COL.a4, 2);
      Pk.fn((k) => HB * (k * Math.PI / P.a) ** 2, COL.dim, 1, [3, 4]);
    },
    caption(P, M) {
      const b = M.bands.slice(0, 3).map(([lo, hi, cut]) => `${lo.toFixed(2)}–${cut ? '>' : ''}${hi.toFixed(2)}`).join('，');
      return [`允许带（eV）：${b}…。势垒越高越厚，阱间耦合越弱 → 带越窄、隙越宽（紧束缚极限）；V₀ → 0 回到自由电子抛物线。`, `Allowed bands (eV): ${b.replace(/，/g, ', ')}… Higher / thicker barriers weaken coupling between wells → narrower bands, wider gaps (tight-binding limit); V₀ → 0 recovers the free-electron parabola.`];
    },
  });

  /* ───── tight_binding ───── */
  L.define('tight_binding', {
    params: [
      { k: 'N', zh: '原子数 N', en: 'Number of atoms N', min: 1, max: 40, step: 1, def: 8 },
      { k: 't', zh: '跃迁积分 t（交叠强度）', en: 'Hopping t (overlap)', min: 0.05, max: 1.5, step: 0.01, def: 0.6, unit: 'eV' },
      { k: 'd', zh: 'A/B 位能差 Δ（双原子链）', en: 'Site-energy difference Δ (diatomic)', min: 0, max: 2, step: 0.02, def: 0, unit: 'eV' },
      { k: 'sel', zh: '查看第几个态', en: 'State index shown', min: 1, max: 40, step: 1, def: 1 },
    ],
    model(P) {
      const N = P.N, H = [];
      for (let i = 0; i < N; i++) { H.push(new Array(N).fill(0)); H[i][i] = (i % 2 ? 1 : -1) * P.d / 2; }
      for (let i = 0; i < N - 1; i++) { H[i][i + 1] = -P.t; H[i + 1][i] = -P.t; }
      const r = eigSym(H, true), sel = Math.min(P.sel, N) - 1;
      return { E: r.val, vec: r.vec[sel], sel };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.36);
      const Emax = 2 * 1.5 + 1.2;
      const Pl = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0, 1], y: [-Emax, Emax], xticks: false, title: tr(`${P.N} 个原子 → ${P.N} 个能级`, `${P.N} atoms → ${P.N} levels`), yl: 'E − E₀ (eV)' });
      M.E.forEach((E, i) => { const on = i === M.sel; g.line(Pl.sx(0.2), Pl.sy(E), Pl.sx(0.8), Pl.sy(E), on ? COL.ef : COL.a4, on ? 2.5 : 1.3); });
      // band limits for infinite chain
      const half = Math.sqrt(P.d * P.d / 4 + 4 * P.t * P.t);
      g.ctx.fillStyle = 'rgba(95,179,255,0.08)';
      if (P.d > 0) { g.ctx.fillRect(Pl.X0, Pl.sy(half), Pl.X1 - Pl.X0, Pl.sy(P.d / 2) - Pl.sy(half)); g.ctx.fillRect(Pl.X0, Pl.sy(-P.d / 2), Pl.X1 - Pl.X0, Pl.sy(-half) - Pl.sy(-P.d / 2)); }
      else g.ctx.fillRect(Pl.X0, Pl.sy(2 * P.t), Pl.X1 - Pl.X0, Pl.sy(-2 * P.t) - Pl.sy(2 * P.t));
      Pl.label(0.5, Emax * 0.92, tr('阴影：N → ∞ 的能带范围', 'shaded: band range for N → ∞'), COL.dim, { size: 10, align: 'center' });
      // middle: E(k) for infinite chain
      const mw = Math.round(w * 0.28);
      const Pk = g.plot({ x: lw + 10, y: 6, w: mw, h: h - 12 }, { x: [-1, 1], y: [-Emax, Emax], title: 'E(k), N → ∞', xl: 'k (π/a)' });
      if (P.d > 0) { Pk.fn((k) => Math.sqrt(P.d * P.d / 4 + 4 * P.t * P.t * Math.cos(k * Math.PI / 2) ** 2), COL.ec, 2); Pk.fn((k) => -Math.sqrt(P.d * P.d / 4 + 4 * P.t * P.t * Math.cos(k * Math.PI / 2) ** 2), COL.ev, 2); }
      else Pk.fn((k) => -2 * P.t * Math.cos(k * Math.PI), COL.a4, 2);
      // right: LCAO wavefunction
      const rr = g.panel(lw + mw + 16, 6, w - lw - mw - 22, h - 12, tr(`第 ${M.sel + 1} 个态的 LCAO 系数 cₙ`, `LCAO coefficients cₙ of state ${M.sel + 1}`));
      const n = P.N, cy = rr.y + rr.h / 2, sp = (rr.w - 30) / Math.max(n, 1), amp = rr.h * 0.35;
      g.line(rr.x + 10, cy, rr.x + rr.w - 10, cy, COL.grid);
      M.vec.forEach((c, i) => {
        const x = rr.x + 15 + (i + 0.5) * sp; const ph = Math.cos(S.t * 2) * 0.0 + 1;
        g.ctx.fillStyle = c >= 0 ? 'rgba(95,179,255,0.6)' : 'rgba(255,123,114,0.6)';
        g.ctx.beginPath(); g.ctx.ellipse(x, cy - c * amp * ph / 2, Math.max(2, sp * 0.42), Math.abs(c) * amp / 2 + 0.5, 0, 0, 7); g.ctx.fill();
        U.ball(g.ctx, x, cy, Math.min(5, sp * 0.3), P.d > 0 && i % 2 ? '#f2a65a' : '#9fb3c8');
      });
      const nodes = M.vec.slice(1).reduce((s, c, i) => s + (c * M.vec[i] < 0 ? 1 : 0), 0);
      g.text(tr(`节点数 ${nodes}：节点越多，成键越少，能量越高`, `${nodes} nodes: more sign changes → more antibonding → higher E`), rr.x + 10, rr.y + rr.h - 30, { size: 11.5, color: COL.ef, maxW: rr.w - 20 });
    },
    caption(P, M) {
      const W = P.d > 0 ? Math.sqrt(P.d * P.d / 4 + 4 * P.t * P.t) - P.d / 2 : 4 * P.t;
      return [`N 个原子的同一能级分裂成 N 个能级，N → ∞ 时形成宽 ${W.toFixed(2)} eV 的带${P.d > 0 ? `；A/B 位能差打开 ${P.d.toFixed(2)} eV 的能隙（离子性越强，隙越大，如 GaAs、NaCl）` : '（带宽 = 4t，交叠越强带越宽）'}。`,
        `One level of N atoms splits into N levels; for N → ∞ they form a band ${W.toFixed(2)} eV wide${P.d > 0 ? `; the A/B site-energy difference opens a ${P.d.toFixed(2)} eV gap (more ionic → bigger gap, as in GaAs, NaCl)` : ' (width = 4t: stronger overlap, wider band)'}.`];
    },
  });

  /* ───── band_filling ───── */
  const FILL = { metal: { zh: '金属（半满带，Na）', en: 'Metal (half-filled, Na)', fill: 0.5, Eg: null }, semi: { zh: '半导体（Si，Eg = 1.12 eV）', en: 'Semiconductor (Si, Eg = 1.12 eV)', fill: 1, Eg: 1.12 }, ins: { zh: '绝缘体（金刚石，Eg = 5.5 eV）', en: 'Insulator (diamond, Eg = 5.5 eV)', fill: 1, Eg: 5.5 } };
  L.define('band_filling', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(FILL).map((k) => [k, FILL[k].zh, FILL[k].en]), def: 'semi' }],
    params: [
      { k: 'F', zh: '外加电场（推动 k 平移）', en: 'Applied field (shifts k)', min: 0, max: 1, step: 0.01, def: 0.4 },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 50, max: 900, step: 10, def: 300, unit: 'K' },
    ],
    model(P) {
      const m = FILL[P.m], X = root.SolidX || {}, Nc = 2.8e19 * (P.T / 300) ** 1.5, Nv = 1.04e19 * (P.T / 300) ** 1.5;
      // Si: the site-wide statistics model (Varshni Eg(T), same nᵢ as the carrier-statistics labs); diamond: Si-like DOS as an order-of-magnitude toy
      const ni = !m.Eg ? 1e22 : P.m === 'semi' && X.niT && X.STATMATS ? X.niT(X.STATMATS.si, P.T) : Math.sqrt(Nc * Nv) * Math.exp(-m.Eg / (2 * KT(P.T)));
      const sig = m.Eg ? 1.602e-19 * ni * 1900 * Math.pow(P.T / 300, -1.5) : 2.1e5;
      return { m, ni, sig };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, N = 24, shift = P.F * 0.5;
      const bands = M.m.Eg ? [{ E0: -1.5, W: 1.6, fill: 1 }, { E0: -1.5 + 1.6 + M.m.Eg * 0.6, W: 1.6, fill: 0 }] : [{ E0: -1.0, W: 2.4, fill: 0.5 }];
      const lw = Math.round(w * 0.55);
      const r = g.panel(6, 6, lw, h - 12, tr('能带中的电子在电场下整体沿 k 平移（ħ dk/dt = −eE）', 'Under a field all electrons in a band shift along k (ħ dk/dt = −eE)'));
      const sx = (k) => r.x + 40 + (k + 1) / 2 * (r.w - 60), Emin = -1.8, Emax = 3.6, sy = (E) => r.y + r.h - 30 - (E - Emin) / (Emax - Emin) * (r.h - 60);
      g.line(sx(0), r.y + 26, sx(0), r.y + r.h - 24, COL.grid); g.text('k = 0', sx(0), r.y + r.h - 14, { size: 10, color: COL.dim, align: 'center' }); g.text('−π/a', sx(-1), r.y + r.h - 14, { size: 10, color: COL.dim, align: 'center' }); g.text('π/a', sx(1), r.y + r.h - 14, { size: 10, color: COL.dim, align: 'center' });
      let netV = 0;
      bands.forEach((b, bi) => {
        const Ek = (k) => (bands.length > 1 && bi === 0 ? b.E0 + b.W / 2 + (b.W / 2) * Math.cos(k * Math.PI) : b.E0 + b.W / 2 - (b.W / 2) * Math.cos(k * Math.PI));
        g.ctx.strokeStyle = bi === 0 && bands.length > 1 ? COL.ev : COL.ec; g.ctx.lineWidth = 2; g.ctx.beginPath();
        for (let i = 0; i <= 100; i++) { const k = -1 + 2 * i / 100; i ? g.ctx.lineTo(sx(k), sy(Ek(k))) : g.ctx.moveTo(sx(k), sy(Ek(k))); } g.ctx.stroke();
        for (let i = 0; i < N; i++) {
          const k0 = -1 + (i + 0.5) * 2 / N;
          let occ = b.fill >= 1 ? true : b.fill <= 0 ? false : Math.abs(k0) < b.fill;
          // thermal excitation (exaggerated for visibility): the same k-states flip in both bands, so each CB electron leaves one VB vacancy
          if (M.m.Eg && ((i * 7) % N) / N < Math.min(0.25, M.ni / 1e18)) occ = !occ;
          if (!occ) { g.ctx.strokeStyle = '#3a4656'; g.ctx.lineWidth = 1; g.ctx.beginPath(); g.ctx.arc(sx(k0), sy(Ek(k0)), 4, 0, 7); g.ctx.stroke(); continue; }
          let k = k0 + shift; k = ((k + 1) % 2 + 2) % 2 - 1;           // wrap: k and k ± 2π/a are the same state
          g.electron(sx(k), sy(Ek(k)), 5);
          netV += Math.sin(k * Math.PI) * (bands.length > 1 && bi === 0 ? -1 : 1);
        }
      });
      // field polarity: E points to −x, so ħ dk/dt = −eE pushes electrons towards +k
      if (P.F > 0) { g.arrow(r.x + r.w - 30, r.y + 36, r.x + r.w - 80, r.y + 36, COL.a3, 2); g.text('E', r.x + r.w - 92, r.y + 36, { color: COL.a3, size: 13, bold: true }); g.text(tr('电子 k →', 'electron k →'), r.x + r.w - 30, r.y + 54, { color: COL.dim, size: 10.5, align: 'right' }); }
      if (M.m.Eg) { g.ctx.fillStyle = 'rgba(255,209,102,0.08)'; g.ctx.fillRect(r.x + 30, sy(bands[1].E0), r.w - 40, sy(0.1) - sy(bands[1].E0)); g.text(tr('禁带', 'gap'), r.x + r.w - 40, (sy(bands[1].E0) + sy(0.1)) / 2, { color: COL.ef, size: 11 }); }
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('结论', 'What this shows'));
      g.text(M.m.Eg ? tr('满带：所有电子平移后，占据的仍然是同一组态（越过区边界的态从另一侧补回）→ 速度之和为零，不导电。只有被热激发到导带的电子和价带留下的空位才导电。',
        'Full band: after the shift the same set of states is occupied (states leaving at the zone edge re-enter at the other side) → velocities sum to zero, no current. Only electrons excited to the conduction band, and the vacancies they leave, conduct.')
        : tr('半满带：占据区整体偏向 +k，左右速度不再抵消 → 净电流。这就是金属。', 'Half-filled band: the occupied region shifts towards +k, velocities no longer cancel → net current. That is a metal.'), ir.x + 12, ir.y + 36, { size: 12.5, maxW: ir.w - 24 });
      g.text(tr('相对净速度 Σv ∝ ', 'Relative net velocity Σv ∝ ') + netV.toFixed(2), ir.x + 12, ir.y + 200, { size: 14, bold: true, color: Math.abs(netV) > 0.5 ? COL.a1 : COL.dim });
      g.text(M.m.Eg ? tr(`本征载流子 nᵢ ≈ ${sci(M.ni, 2)} cm⁻³，σ ≈ ${sci(M.sig, 2)} S/cm`, `intrinsic nᵢ ≈ ${sci(M.ni, 2)} cm⁻³, σ ≈ ${sci(M.sig, 2)} S/cm`) : tr('Na：σ ≈ 2×10⁵ S/cm', 'Na: σ ≈ 2×10⁵ S/cm'), ir.x + 12, ir.y + 230, { size: 12.5, color: COL.ef });
      g.text(tr('半导体与绝缘体的区别只是 Eg 的大小：σ ∝ exp(−Eg/2kT)，Eg 从 1.1 到 5.5 eV，室温电导率差 30 个数量级以上。', 'Semiconductors and insulators differ only in Eg: σ ∝ exp(−Eg/2kT); from 1.1 to 5.5 eV the room-temperature conductivity drops by over 30 orders of magnitude.'), ir.x + 12, ir.y + 270, { size: 11.5, color: COL.dim, maxW: ir.w - 24 });
    },
    caption(P, M) { return M.m.Eg ? [`${M.m.zh}：T = ${P.T} K 时 nᵢ ≈ ${sci(M.ni, 2)} cm⁻³${P.m === 'ins' ? '（借用 Si 的态密度与迁移率，只看数量级）' : ''}。满的价带与空的导带都不导电，导电靠热激发——升温 σ 指数增大。图中被激发的电子数是夸大的。`, `${M.m.en}: nᵢ ≈ ${sci(M.ni, 2)} cm⁻³ at ${P.T} K${P.m === 'ins' ? ' (Si DOS and mobility borrowed — order of magnitude only)' : ''}. Neither a full nor an empty band conducts; conduction needs thermal excitation, so σ rises exponentially with T. The number of excited electrons drawn is exaggerated.`] : ['金属：部分填充的带中，电场使占据态在 k 空间偏移，产生净电流；电导率几乎与温度无关（只因散射略降）。', 'Metal: in a partly filled band the field shifts the occupied states in k-space and current flows; σ barely depends on T (it only falls slightly from scattering).']; },
  });

  /* ───── real_bands (needs SolidPhys.bands.sp3s) ───── */
  const RB = { si: 'Si', ge: 'Ge', gaas: 'GaAs', alas: 'AlAs', inp: 'InP' };

  /* ───── kp_method ───── */
  const KPM = [['InSb', 0.17, 0.014], ['InAs', 0.354, 0.023], ['GaSb', 0.726, 0.041], ['GaAs', 1.424, 0.067], ['InP', 1.344, 0.080], ['CdTe', 1.5, 0.09], ['ZnSe', 2.7, 0.15], ['GaN', 3.4, 0.20], ['ZnO', 3.37, 0.24]];

})(typeof window !== 'undefined' ? window : globalThis);
