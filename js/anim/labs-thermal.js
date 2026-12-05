/* 格物 SolidLab — labs: thermal properties of lattices (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const KB = 8.617333e-5;

  function debyeC(T, th) { if (T <= 0) return 0; const x = Math.min(th / T, 45), N = 200; let s = 0; for (let i = 1; i <= N; i++) { const t = (i - 0.5) * x / N; s += t ** 4 * Math.exp(-t) / Math.expm1(-t) ** 2; } return 3 * (T / th) ** 3 * s * x / N; }   // C/3Nk
  U.debyeC = debyeC;

  /* ───── phonon_dos ───── */
  L.define('phonon_dos', {
    choices: [{ k: 'd', zh: '模型', en: 'Model', opts: [['chain', '一维单原子链', '1D monatomic chain'], ['sq', '二维正方格子', '2D square lattice'], ['fcc', '三维 fcc（Cu）', '3D fcc (Cu)']], def: 'fcc' }],
    params: [{ k: 'rate', zh: '每帧取样 k 点数', en: 'k-points sampled per frame', min: 50, max: 2000, step: 50, def: 600 }],
    resetOn: ['d'],
    init(S) { S.hist = new Float64Array(120); S.n = 0; },
    step(S, dt, P) {
      const R = S.R, nb = S.hist.length;
      for (let i = 0; i < P.rate; i++) {
        if (P.d === 'chain') { const q = R(); const nu = Math.sin(q * Math.PI / 2); S.hist[Math.min(nb - 1, Math.floor(nu * nb))] += 1; }
        else if (P.d === 'sq') { const kx = R(), ky = R(); const nu = Math.sqrt((Math.sin(kx * Math.PI / 2) ** 2 + Math.sin(ky * Math.PI / 2) ** 2) / 2); S.hist[Math.min(nb - 1, Math.floor(nu * nb))] += 1; }
        else { const k = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]; if (Math.abs(k[0]) + Math.abs(k[1]) + Math.abs(k[2]) > 1.5) continue; const e = U.eig3(U.dynMat(k)); e.val.forEach((v) => { const nu = Math.sqrt(Math.max(0, v) / 8); S.hist[Math.min(nb - 1, Math.floor(nu * nb))] += 1 / 3; }); }
        S.n++;
      }
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, nb = S.hist.length;
      const xs = [], ys = []; let tot = 0; for (let i = 0; i < nb; i++) tot += S.hist[i];
      for (let i = 0; i < nb; i++) { xs.push((i + 0.5) / nb); ys.push(tot ? S.hist[i] / tot * nb : 0); }
      const ymax = Math.max(P.d === 'chain' ? 11 : P.d === 'sq' ? 3.5 : 4, 1.05 * Math.max(...ys));
      const Pp = g.plot({ x: 6, y: 6, w: w - 12, h: h - 12 }, { x: [0, 1], y: [0, ymax], xl: P.d === 'fcc' ? tr('ν / ν_max（Cu：ν_max ≈ 7.3 THz）', 'ν / ν_max (Cu: ν_max ≈ 7.3 THz)') : 'ω / ω_max', yl: tr('g(ω)（归一化）', 'g(ω) (normalised)'), title: tr(`布里渊区随机取样构建态密度直方图（已取 ${S.n.toLocaleString()} 个 k 点）`, `DOS histogram built by random Brillouin-zone sampling (${S.n.toLocaleString()} k-points so far)`) });
      const ctx = g.ctx; const bw = (Pp.sx(1) - Pp.sx(0)) / nb;
      ctx.fillStyle = 'rgba(126,231,135,0.55)'; for (let i = 0; i < nb; i++) { const y = Pp.sy(Math.min(ys[i], ymax)); ctx.fillRect(Pp.sx(xs[i]) - bw / 2, y, bw - 0.5, Pp.Y0 - y); }
      // analytic / Debye comparisons
      if (P.d === 'chain') Pp.fn((x) => (2 / Math.PI) / Math.sqrt(Math.max(1e-4, 1 - x * x)), COL.ef, 2, null, 400);
      const dmax = P.d === "chain" ? 1 : P.d === "sq" ? 1 : 0.8;
      if (P.d !== 'chain') Pp.fn((x) => (x < dmax ? (P.d === 'sq' ? 2 * x / (dmax * dmax) : 3 * x * x / dmax ** 3) : 0), COL.h, 1.8, [5, 4], 400);
      else Pp.hline(1, COL.h, [5, 4]);
      g.legend(Pp.X0 + 12, Pp.Y1 + 14, [[COL.a1, tr('数值直方图', 'numerical histogram'), 'dot'], [COL.h, tr('德拜近似（同样模式数，线性色散）', 'Debye approximation (same mode count, linear dispersion)'), 'dash'], ...(P.d === 'chain' ? [[COL.ef, '(2/π)/√(ω_max² − ω²)', 'line']] : [])]);
    },
    caption(P) {
      return {
        chain: ['一维：在 ω_max（区边界，群速度为零）处 g(ω) ∝ 1/√(ω_max − ω) 发散——一维的范霍夫奇点。德拜近似给出常数。', '1D: g(ω) diverges as 1/√(ω_max − ω) at the zone boundary where the group velocity vanishes — the 1D van Hove singularity. Debye gives a constant.'],
        sq: ['二维标量模型每个格点只有一个振动自由度。低频 g ∝ ω，鞍点处有对数奇点。德拜曲线与直方图的总面积均为 1。', 'The 2D scalar model has one vibrational degree of freedom per site. At low frequency g ∝ ω, with a logarithmic singularity at the saddle point. The Debye curve and histogram each have unit area.'],
        fcc: ['三维 fcc 模型低频 g ∝ ω²，较高频率有峰和扭折。德拜曲线取 0.8ω_max 截止，作为低频行为的近似对照，两条曲线的总面积均为 1。', 'The 3D fcc model gives g ∝ ω² at low frequency and peaks and kinks at higher frequencies. The Debye guide uses a cutoff of 0.8ω_max to approximate the low-frequency behaviour. Both curves have unit area.'],
      }[P.d];
    },
  });

  /* ───── thermal_expansion ───── */
  L.define('thermal_expansion', {
    choices: [{ k: 'pot', zh: '原子间势', en: 'Interatomic potential', opts: [['morse', 'Morse（非谐）', 'Morse (anharmonic)'], ['harm', '纯谐振', 'purely harmonic']], def: 'morse' }],
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 1, max: 1500, step: 1, def: 300, unit: 'K' },
      { k: 'a', zh: 'Morse 参数 α（越大越不对称）', en: 'Morse α (larger = more asymmetric)', min: 1, max: 3, step: 0.05, def: 1.4, unit: 'Å⁻¹' },
    ],
    model(P) {
      const D = 0.34, r0 = 2.56, a = P.a, k = 2 * D * a * a;          // Cu-like Morse (Girifalco–Weizer: D 0.34 eV, α 1.36 Å⁻¹, r0 2.87 → use NN 2.56)
      const V = P.pot === 'morse' ? (r) => D * (1 - Math.exp(-a * (r - r0))) ** 2 : (r) => 0.5 * k * (r - r0) ** 2;
      const avg = (T) => { if (P.pot === 'harm') return r0; const b = 1 / (KB * Math.max(T, 0.5)); let s = 0, z = 0; for (let i = 0; i <= 600; i++) { const r = r0 - 0.6 + i * 1.8 / 600, wgt = Math.exp(-b * V(r)); z += wgt; s += wgt * r; } return s / z; };
      const Ts = [], xs = []; for (let i = 0; i <= 60; i++) { const T = 1 + i * 25; Ts.push(T); xs.push((avg(T) - r0) / r0 * 100); }
      const x = avg(P.T), dT = 5, alpha = (avg(P.T + dT) - avg(P.T - dT)) / (2 * dT) / r0;
      return { V, r0, D, x, alpha, Ts, xs, k };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.55);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [M.r0 - 0.6, M.r0 + 1.2], y: [0, 0.4], xl: 'r (Å)', yl: 'V (eV)', title: tr('原子对势与热振动范围（3k_BT/2 处的“能量水位”）', 'Pair potential and thermal range (energy level 3k_BT/2)') });
      Pp.fn(M.V, COL.a1, 2.2);
      const E = KB * P.T * 1.5; Pp.hline(E, COL.ef, [4, 3], `≈ ${(E * 1000).toFixed(0)} meV`);
      // turning points
      let rl = M.r0 - 0.6, rr = M.r0 + 1.2; for (let r = M.r0; r > M.r0 - 0.6; r -= 0.001) { if (M.V(r) > E) { rl = r; break; } } for (let r = M.r0; r < M.r0 + 1.2; r += 0.001) { if (M.V(r) > E) { rr = r; break; } }
      Pp.vline(M.r0, COL.dim, [2, 3], 'r₀'); Pp.vline(M.x, COL.h, [5, 3], '⟨r⟩');
      // vibrating atom
      const rr2 = (rl + rr) / 2 + (rr - rl) / 2 * Math.sin(S.t * 5) * (1 - 0.15 * (M.x - M.r0));
      Pp.dot(rr2, M.V(rr2), COL.e, 7);
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Q = g.plot(pr, { x: [0, 1500], y: [-0.5, Math.max(4, 1.1 * Math.max(...M.xs))], xl: 'T (K)', yl: '(⟨r⟩ − r₀)/r₀ (%)', title: tr('单对原子的平均间距随温度', 'Mean spacing of one pair vs temperature'), zeroY: true });
      Q.curve(M.Ts, M.xs, COL.h, 2); Q.dot(P.T, (M.x - M.r0) / M.r0 * 100, COL.ef, 6);
      Q.label(80, 3.5, tr(`模型 α ≈ ${sci(M.alpha, 2)} K⁻¹`, `Model α ≈ ${sci(M.alpha, 2)} K⁻¹`), COL.ef, { size: 11 });
    },
    caption(P, M) {
      if (P.pot === 'harm') return ['这里的谐振模型允许位移在 r₀ 两侧对称、无界地变化。平均间距始终是 r₀，因此没有热膨胀。', 'The harmonic model has symmetric, unbounded displacements about r₀. The mean spacing stays at r₀, giving zero thermal expansion.'];
      return [`Morse 势的拉伸侧较缓，升温使平均间距增大。T = ${P.T} K 时，⟨r⟩ − r₀ = ${((M.x - M.r0) * 1000).toFixed(1)} mÅ。单对原子的经典平均只取 1.96–3.76 Å，高温结果受区间影响。`,
        `The Morse well is softer on the stretched side, so the mean spacing increases on heating. At T = ${P.T} K, ⟨r⟩ − r₀ = ${((M.x - M.r0) * 1000).toFixed(1)} mÅ. The classical pair average is restricted to 1.96–3.76 Å, which affects the high-temperature result.`];
    },
  });

  /* ───── thermal_conductivity ───── */
  const TK = { si: ['Si', 645, 6400, 2.33e3, 28.09], dia: ['金刚石 / diamond', 2230, 13000, 3.51e3, 12.01], ge: ['Ge', 374, 3900, 5.32e3, 72.6], al2o3: ['Al₂O₃', 1047, 7000, 3.98e3, 20.4] };
  L.define('thermal_conductivity', {
    choices: [{ k: 'm', zh: '晶体', en: 'Crystal', opts: Object.keys(TK).map((k) => [k, TK[k][0], TK[k][0]]), def: 'si' }],
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 2, max: 1000, def: 300, unit: 'K', log: true },
      { k: 'Lb', zh: '样品尺寸 L（边界散射）', en: 'Sample size L (boundary)', min: 1e-6, max: 1e-2, def: 3e-3, unit: 'm', log: true },
      { k: 'imp', zh: '杂质/同位素散射强度', en: 'Impurity / isotope scattering', min: 0, max: 10, step: 0.1, def: 0.2 },
    ],
    model(P) {
      const [n, th, v, rho, A] = TK[P.m], nA = rho * 1e3 / A * 6.022e23;   // atoms / m³
      const kap = (T) => {
        const C = 3 * nA * 1.380649e-23 * debyeC(T, th);                         // J/(m³K)
        const lU = 1.7e-8 * Math.exp(th / (2.4 * T)) * (300 / T) ** 0.5, lI = P.imp > 0 ? 1e-5 / P.imp * (100 / T) ** 4 : 1e9, l = 1 / (1 / lU + 1 / P.Lb + 1 / lI);
        return { k: C * v * l / 3, C, lU, lI, l };
      };
      const Ts = [], ks = []; for (let i = 0; i <= 160; i++) { const T = Math.pow(10, 0.3 + i * 2.7 / 160); Ts.push(T); ks.push(kap(T).k); }
      return { n, th, v, kap, Ts, ks, cur: kap(P.T) };
    },
    init(S) { S.p = []; for (let i = 0; i < 60; i++) S.p.push({ x: S.R(), y: S.R(), a: S.R() * 6.283, d: 0 }); },
    step(S, dt, P, M) {
      const lpx = clamp(M.cur.l / P.Lb, 0.004, 3);            // mean free path in bar lengths
      S.p.forEach((p) => {
        const sp = 0.25 * dt; p.x += Math.cos(p.a) * sp; p.y += Math.sin(p.a) * sp * 0.35 / 0.35; p.d += sp;
        if (p.d > lpx * (0.3 + S.R())) { p.a = S.R() * 6.283; p.d = 0; p.flash = 0.25; }
        if (p.y < 0 || p.y > 1) { p.y = clamp(p.y, 0, 1); p.a = -p.a; }
        if (p.x < 0) { p.x = 0; p.a = (S.R() - 0.5) * 2.5; p.hot = 1; } if (p.x > 1) { p.x = 1; p.a = Math.PI + (S.R() - 0.5) * 2.5; p.hot = 0; }
        if (p.flash) p.flash = Math.max(0, p.flash - dt);
      });
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = 150;
      const r = g.panel(6, 6, w - 12, top, tr(`声子气体：平均自由程 ℓ = ${sci(M.cur.l * 1e9, 2)} nm（相对样品长度 ${sci(M.cur.l / P.Lb, 2)}）`, `Phonon gas: mean free path ℓ = ${sci(M.cur.l * 1e9, 2)} nm (relative to sample ${sci(M.cur.l / P.Lb, 2)})`));
      const bx = r.x + 60, bw = r.w - 120, by = r.y + 30, bh = r.h - 42;
      const grd = ctx.createLinearGradient(bx, 0, bx + bw, 0); grd.addColorStop(0, 'rgba(255,107,107,0.25)'); grd.addColorStop(1, 'rgba(78,168,255,0.25)'); ctx.fillStyle = grd; ctx.fillRect(bx, by, bw, bh);
      g.text(tr('热', 'hot'), r.x + 20, by + bh / 2, { color: COL.h, bold: true }); g.text(tr('冷', 'cold'), r.x + r.w - 40, by + bh / 2, { color: COL.e, bold: true });
      S.p.forEach((p) => { ctx.fillStyle = p.flash ? '#ffffff' : p.hot ? '#ff9a8a' : '#8ac4ff'; ctx.beginPath(); ctx.arc(bx + p.x * bw, by + p.y * bh, p.flash ? 4 : 2.6, 0, 7); ctx.fill(); });
      const pr = { x: 6, y: top + 12, w: Math.round(w * 0.6), h: h - top - 18 };
      const Pp = g.plot(pr, { x: [2, 1000], y: [0.1, 1e5], logx: true, logy: true, xl: 'T (K)', yl: 'κ (W m⁻¹ K⁻¹)', title: tr(`${M.n}：κ = ⅓ C v ℓ`, `${M.n}: κ = ⅓ C v ℓ`) });
      Pp.curve(M.Ts, M.ks, COL.a1, 2.2); Pp.dot(P.T, M.cur.k, COL.ef, 6);
      Pp.label(3, 3e3, tr('∝ T³（C ∝ T³，ℓ = L）', '∝ T³ (C ∝ T³, ℓ = L)'), COL.dim, { size: 10 });
      Pp.label(100, 3e4, 'ℓ_U ∝ T⁻¹ᐟ² e^{Θ_D/(2.4T)}', COL.dim, { size: 10 });
      const ir = g.panel(pr.x + pr.w + 6, pr.y, w - pr.w - 18, pr.h, tr('三种散射（马西森相加）', 'Three scatterers (Matthiessen)'));
      let y = ir.y + 38; const x = ir.x + 14;
      [[tr('倒逆过程 ℓ_U', 'Umklapp ℓ_U'), M.cur.lU], [tr('边界 ℓ_B = L', 'boundary ℓ_B = L'), P.Lb], [tr('杂质/同位素 ℓ_I', 'impurity ℓ_I'), M.cur.lI]].forEach(([a, v]) => { const dom = Math.abs(v - Math.min(M.cur.lU, P.Lb, M.cur.lI)) < 1e-30; g.text(a, x, y, { size: 11.5, color: dom ? COL.ef : COL.dim }); g.text(v > 1 ? '∞' : `${sci(v, 2)} m`, ir.x + ir.w - 14, y, { size: 12, align: 'right', bold: dom, color: dom ? COL.ef : COL.text }); y += 24; });
      y += 6;
      g.text(tr(`κ(${P.T.toFixed(0)} K) = ${sci(M.cur.k, 3)} W/(m·K)`, `κ(${P.T.toFixed(0)} K) = ${sci(M.cur.k, 3)} W/(m·K)`), x, y, { size: 13, bold: true, color: COL.a1 }); y += 22;
      g.text(tr('散射参数为示例', 'Illustrative scattering parameters'), x, y, { size: 10.5, color: COL.dim });
    },
    caption(P, M) {
      const lmin = Math.min(M.cur.lU, P.Lb, M.cur.lI), dom = lmin === P.Lb ? 'B' : lmin === M.cur.lU ? 'U' : 'I';
      return {
        B: [`低温：几乎没有倒逆散射，声子从样品一壁直飞到另一壁（ℓ ≈ L）。κ 跟着 C ∝ T³ 变化，而且和样品尺寸有关——Casimir 区。`, `Low T: almost no Umklapp, phonons fly wall to wall (ℓ ≈ L). κ follows C ∝ T³ and depends on sample size — the Casimir regime.`],
        U: ['倒逆散射主导。图中采用示例公式 ℓ_U ∝ T⁻¹ᐟ² e^{Θ_D/(2.4T)}。若 C 已饱和且倒逆散射仍占主导，模型给出 κ ∝ T⁻¹ᐟ²。', 'Umklapp dominates. The model uses ℓ_U ∝ T⁻¹ᐟ² e^{Θ_D/(2.4T)} as an illustration. Once C saturates, κ ∝ T⁻¹ᐟ² if Umklapp remains dominant.'],
        I: [`杂质/同位素散射（∝ ω⁴，瑞利型）主导：同位素纯化的 ²⁸Si、¹²C 金刚石的热导峰可提高数倍。`, `Impurity/isotope (Rayleigh ∝ ω⁴) scattering dominates: isotopically pure ²⁸Si or ¹²C diamond have several-fold higher peak κ.`],
      }[dom];
    },
  });

  /* ───── umklapp ───── */
  L.define('umklapp', {
    params: [
      { k: 'k1', zh: '声子 1 的 |k₁|', en: 'Phonon 1 |k₁|', min: 0.1, max: 1, step: 0.01, def: 0.7, unit: 'π/a' },
      { k: 'a1', zh: '声子 1 方向', en: 'Phonon 1 direction', min: -60, max: 60, step: 1, def: 15, unit: '°' },
      { k: 'k2', zh: '声子 2 的 |k₂|', en: 'Phonon 2 |k₂|', min: 0.1, max: 1, step: 0.01, def: 0.6, unit: 'π/a' },
      { k: 'a2', zh: '声子 2 方向', en: 'Phonon 2 direction', min: -60, max: 60, step: 1, def: -20, unit: '°' },
    ],
    model(P) {
      const v = (m, a) => [m * Math.cos(a * Math.PI / 180), m * Math.sin(a * Math.PI / 180)];
      const k1 = v(P.k1, P.a1), k2 = v(P.k2, P.a2), k3 = [k1[0] + k2[0], k1[1] + k2[1]];
      const G = k3.map((k) => (Math.abs(k) > 1 ? 2 * Math.sign(k) : 0)), k3r = [k3[0] - G[0], k3[1] - G[1]];
      const umk = G[0] !== 0 || G[1] !== 0;
      // Two illustrative acoustic branches, with T at 60% of the L frequency.
      const wL = (k) => Math.hypot(...k.map((x) => Math.sin(Math.PI * x / 2))) / Math.SQRT2;
      const initial = wL(k1) + 0.6 * wL(k2), final = wL(k3r), delta = initial - final;
      const tolerance = 0.01;   // in units of the L branch maximum, for slider resolution
      return { k1, k2, k3, k3r, G, umk, initial, final, delta, tolerance, allowed: Math.abs(delta) <= tolerance };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.6);
      const r = g.panel(6, 6, lw, h - 12, tr('正方晶格的布里渊区（边长 2π/a）：k₁ + k₂ = k₃ + G', 'Square-lattice Brillouin zone (side 2π/a): k₁ + k₂ = k₃ + G'));
      const cx = r.x + r.w / 2 - 40, cy = r.y + r.h / 2 + 10, sc = Math.min((r.w - 60) / 5, r.h / 4.6);
      const X = (k) => cx + k[0] * sc, Y = (k) => cy - k[1] * sc;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      ctx.fillStyle = 'rgba(255,209,102,0.07)'; ctx.fillRect(X([-1, 0]), Y([0, 1]), 2 * sc, 2 * sc);
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 2; ctx.strokeRect(X([-1, 0]), Y([0, 1]), 2 * sc, 2 * sc);
      ctx.strokeStyle = '#2b3a4d'; ctx.lineWidth = 1; for (const ox of [-2, 2]) ctx.strokeRect(X([ox - 1, 0]), Y([0, 1]), 2 * sc, 2 * sc);
      ctx.restore();
      const t = clamp((S.t % 6) / 2, 0, 1), t2 = clamp((S.t % 6 - 2.5) / 1.5, 0, 1);
      g.arrow(X([0, 0]), Y([0, 0]), X(M.k1), Y(M.k1), COL.a4, 2.2); g.text('k₁', X(M.k1) + 4, Y(M.k1) - 8, { color: COL.a4, bold: true });
      g.arrow(X(M.k1), Y(M.k1), X(M.k1) + (X(M.k3) - X(M.k1)) * Math.max(0.05, t), Y(M.k1) + (Y(M.k3) - Y(M.k1)) * Math.max(0.05, t), COL.a2, 2.2);
      g.text('k₂', (X(M.k1) + X(M.k3)) / 2 + 6, (Y(M.k1) + Y(M.k3)) / 2 + 12, { color: COL.a2, bold: true });
      if (t >= 1) { g.arrow(X([0, 0]), Y([0, 0]), X(M.k3), Y(M.k3), M.umk ? COL.dim : COL.a1, 2, 8); g.text('k₁+k₂', X(M.k3) + 6, Y(M.k3), { color: M.umk ? COL.dim : COL.a1, size: 11 }); }
      if (M.umk && t2 > 0) {
        g.arrow(X(M.k3), Y(M.k3), X(M.k3) + (X(M.k3r) - X(M.k3)) * t2, Y(M.k3) + (Y(M.k3r) - Y(M.k3)) * t2, COL.h, 1.6, 7);
        if (t2 >= 1) {
          if (Math.hypot(...M.k3r) > 1e-10) {
            g.arrow(cx, cy, X(M.k3r), Y(M.k3r), COL.a1, 2.6, 9);
            g.text('k₃', X(M.k3r) - 22, Y(M.k3r) - 8, { color: COL.a1, bold: true });
          } else g.text('k₃ = Γ', cx - 8, cy - 14, { color: COL.a1, align: 'right', bold: true });
          g.text(`G = (${M.G[0]}, ${M.G[1]})·π/a`, X(M.k3) + 6, Y(M.k3) + 16, { size: 11, color: COL.h });
        }
      }
      g.text('Γ', X([0, 0]) - 14, Y([0, 0]) + 12, { color: COL.ef, bold: true });
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('合并试算 L + T → L：动量与能量', 'Trial L + T → L: momentum and energy'));
      const cy2 = ir.y + 120, cx2 = ir.x + ir.w / 2, L0 = (ir.w - 60) / 2;
      const before = M.k1[0] + M.k2[0], after = M.umk ? M.k3r[0] : M.k3[0];
      g.text(tr('输入 Σk_x', 'Input Σk_x'), ir.x + 14, cy2 - 40, { size: 12, color: COL.dim });
      g.arrow(cx2, cy2 - 20, cx2 + L0 * before / 2, cy2 - 20, COL.a4, 3);
      g.text(tr('折回后 k₃,x', 'Folded k₃,x'), ir.x + 14, cy2 + 20, { size: 12, color: COL.dim });
      g.arrow(cx2, cy2 + 40, cx2 + L0 * after / 2, cy2 + 40, after * before < 0 ? COL.h : COL.a1, 3);
      g.text(M.umk ? tr('动量条件：倒逆（G ≠ 0）', 'Momentum: Umklapp (G ≠ 0)') : tr('动量条件：正常（G = 0）', 'Momentum: normal (G = 0)'), ir.x + 14, cy2 + 78, { size: 12.5, color: COL.a1, bold: true });
      g.text(`ω₁ + ω₂ = ${M.initial.toFixed(3)}   ·   ω₃ = ${M.final.toFixed(3)}`, ir.x + 14, cy2 + 102, { size: 12, color: COL.text });
      g.text(M.allowed ? tr('能量在容差内匹配', 'Energy matches within tolerance') : tr('能量不守恒，此试算不允许', 'Energy mismatch: trial forbidden'), ir.x + 14, cy2 + 126, { size: 12, color: M.allowed ? COL.a1 : COL.h, bold: true });
      g.text(tr('频率以纵支最大值为单位。横支频率取纵支的 0.6 倍，能量匹配容差 ±0.01。', 'Frequencies are in units of the L maximum. The model takes T at 0.6 × L, with a matching tolerance of ±0.01.'), ir.x + 14, ir.y + ir.h - 60, { size: 11, color: COL.dim, maxW: ir.w - 28 });
    },
    caption(P, M) {
      return ['动量条件给出折回的 k₃。三声子合并还须满足 ω₁ + ω₂ = ω₃。图中只查这两项运动学条件。热流取决于声子的能量和群速度。',
        'Momentum gives the folded k₃. Three-phonon combination also requires ω₁ + ω₂ = ω₃. The model checks these two kinematic conditions. Heat current depends on phonon energy and group velocity.'];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
