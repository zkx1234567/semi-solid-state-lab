/* 格物 SolidLab — labs: free electrons & metals (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, eng, clamp, tr } = U;
  const KB = 8.617333e-5, E0 = 1.602176634e-19, ME = 9.1093837015e-31, HB = 1.054571817e-34, EPS0 = 8.8541878128e-12;
  // Kittel table 6.1 / A&M table 1.1: n (10²⁸ m⁻³), ρ(295 K) µΩ·cm, γ (mJ/mol K²), Θ_D (K), E_F (eV), m*/m (thermal)
  const MET = {
    na: { n: 'Na', ne: 2.65, rho: 4.75, gam: 1.38, th: 158, EF: 3.24, W: 2.75 },
    k: { n: 'K', ne: 1.40, rho: 7.19, gam: 2.08, th: 91, EF: 2.12, W: 2.30 },
    cu: { n: 'Cu', ne: 8.47, rho: 1.68, gam: 0.695, th: 343, EF: 7.00, W: 4.65 },
    ag: { n: 'Ag', ne: 5.86, rho: 1.59, gam: 0.646, th: 225, EF: 5.49, W: 4.26 },
    al: { n: 'Al', ne: 18.1, rho: 2.65, gam: 1.35, th: 428, EF: 11.7, W: 4.28 },
  };
  const tauOf = (m) => ME / (m.ne * 1e28 * E0 * E0 * m.rho * 1e-8);   // Drude τ from ρ
  U.MET = MET;

  /* ───── drude ───── */
  L.define('drude', {
    choices: [
      { k: 'm', zh: '金属', en: 'Metal', opts: Object.keys(MET).map((k) => [k, MET[k].n, MET[k].n]), def: 'cu' },
      { k: 'drive', zh: '外场', en: 'Field', opts: [['dc', '直流：t = 0 接通', 'DC: switched on at t = 0'], ['ac', '交流 E cos ωt', 'AC E cos ωt']], def: 'dc' },
    ],
    params: [
      { k: 'wt', zh: 'ωτ（交流）', en: 'ωτ (AC)', min: 0.1, max: 10, def: 1, log: true, hidden: (P) => P.drive !== 'ac' },
      { k: 'E', zh: '电场（示意放大）', en: 'Field (exaggerated)', min: 0, max: 1, step: 0.01, def: 0.5 },
    ],
    resetOn: ['drive', 'm'],
    init(S) { S.el = []; for (let i = 0; i < 90; i++) { const a = S.R() * 6.283; S.el.push({ x: S.R(), y: S.R(), vx: Math.cos(a), vy: Math.sin(a) }); } S.hist = []; S.tt = 0; },
    step(S, dt, P, M) {
      const tauSim = 0.6, Fx = P.E * 1.6;                       // simulation units: τ = 0.6 s on screen
      S.tt += dt; const om = P.drive === 'ac' ? P.wt / tauSim : 0, F = Fx * (P.drive === 'ac' ? Math.cos(om * S.tt) : 1);
      let sum = 0;
      S.el.forEach((e) => {
        e.vx -= F * dt;                                          // electron charge −e: drift opposite to E
        if (S.R() < dt / tauSim) { const a = S.R() * 6.283; e.vx = Math.cos(a); e.vy = Math.sin(a); e.flash = 0.15; }   // collision: velocity randomised (memory lost)
        e.x += e.vx * dt * 0.12; e.y += e.vy * dt * 0.12; e.x = (e.x + 1) % 1; e.y = (e.y + 1) % 1; if (e.flash) e.flash = Math.max(0, e.flash - dt);
        sum += e.vx;
      });
      S.hist.push([S.tt, sum / S.el.length, F]); if (S.hist.length > 400) S.hist.shift();
    },
    model(P) {
      const m = MET[P.m], tau = tauOf(m), vF = HB * Math.cbrt(3 * Math.PI * Math.PI * m.ne * 1e28) / ME, vth = Math.sqrt(3 * 1.380649e-23 * 300 / ME);
      return { m, tau, vF, vth, lF: vF * tau, lth: vth * tau, sig: 1 / (m.rho * 1e-8) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42);
      const r = g.panel(6, 6, lw, h - 12, tr('二维碰撞示意：白闪时随机重置速度', '2D collision model: flashes mark random velocity resets'));
      const bx = r.x + 10, by = r.y + 28, bw = r.w - 20, bh = r.h - 70;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) U.ball(ctx, bx + (i + 0.5) * bw / 8, by + (j + 0.5) * bh / 6, 7, '#d9a066', 0.7);
      S.el.forEach((e) => { if (e.flash) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx + e.x * bw, by + e.y * bh, 6, 0, 7); ctx.fill(); } g.electron(bx + e.x * bw, by + e.y * bh, 3.2); });
      const F = S.hist.length ? S.hist[S.hist.length - 1][2] : 0;
      if (Math.abs(F) > 0.01) g.arrow(r.x + r.w / 2 - 50 * Math.sign(F), r.y + r.h - 24, r.x + r.w / 2 + 50 * Math.sign(F), r.y + r.h - 24, COL.field, 2.5);
      g.text('E', r.x + r.w / 2, r.y + r.h - 38, { color: COL.field, bold: true, align: 'center' });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: Math.round((h - 18) * 0.58) };
      const t1 = S.tt, t0 = Math.max(0, t1 - 8);
      const Pp = g.plot(pr, { x: [t0, t0 + 8], y: [-1.6, 1.6], xl: tr('演示时间（各金属均取 τ = 0.6）', 'Demo time (τ = 0.6 for all metals)'), yl: tr('⟨v_x⟩（任意单位）', '⟨v_x⟩ (arb.)'), zeroY: true, title: tr('平均漂移速度：m dv/dt = −eE − mv/τ', 'Mean drift: m dv/dt = −eE − mv/τ') });
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.e, 2);
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map(([t]) => -P.E * 1.6 * 0.6 * (P.drive === 'ac' ? (Math.cos(P.wt * t / 0.6 - Math.atan(P.wt)) - Math.exp(-t / 0.6) / Math.sqrt(1 + P.wt * P.wt)) / Math.sqrt(1 + P.wt * P.wt) : 1 - Math.exp(-t / 0.6))), COL.dim, 1, [4, 3]);
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[2] * 0.4), COL.field, 1.2);
      g.legend(pr.x + 54, pr.y + pr.h - 46, [[COL.e, tr('模拟 ⟨v_x⟩', 'simulated ⟨v_x⟩'), 'line'], [COL.field, 'E(t)', 'line'], [COL.dim, tr('理论响应', 'theory response'), 'dash']], pr.w - 60);
      const ir = g.panel(lw + 12, pr.y + pr.h + 6, w - lw - 18, h - pr.h - 24, tr(`${M.m.n}（室温）`, `${M.m.n} (room temperature)`));
      let y = ir.y + 32; const x = ir.x + 14, col2 = ir.x + ir.w / 2 + 6;
      [[`τ = m/ne²ρ`, `${(M.tau * 1e15).toFixed(1)} fs`], [tr('经典热速度 ℓ = v_th τ', 'classical ℓ = v_th τ'), `${(M.lth * 1e9).toFixed(1)} nm`], [tr('费米速度 v_F', 'Fermi speed v_F'), `${sci(M.vF, 3)} m/s`], [tr('真正的平均自由程 ℓ = v_F τ', 'real mean free path ℓ = v_F τ'), `${(M.lF * 1e9).toFixed(0)} nm`]].forEach(([a, b], i) => { const xx = i % 2 ? col2 : x, yy = y + Math.floor(i / 2) * 40; g.text(a, xx, yy, { size: 11, color: COL.dim }); g.text(b, xx, yy + 17, { size: 13, bold: true }); });
    },
    caption(P, M) {
      if (P.drive === 'ac') return [`交流：σ(ω) = σ₀/(1 − iωτ)。ωτ = ${P.wt.toFixed(2)} 时响应幅度降为 1/√(1+ω²τ²) = ${(1 / Math.sqrt(1 + P.wt * P.wt)).toFixed(2)}，并滞后 ${(Math.atan(P.wt) * 180 / Math.PI).toFixed(0)}°。金属 τ ~ 10 fs，所以红外光已处在 ωτ ≳ 1。`, `AC: σ(ω) = σ₀/(1 − iωτ). At ωτ = ${P.wt.toFixed(2)} the response drops to 1/√(1+ω²τ²) = ${(1 / Math.sqrt(1 + P.wt * P.wt)).toFixed(2)} and lags by ${(Math.atan(P.wt) * 180 / Math.PI).toFixed(0)}°. With τ ~ 10 fs, infrared light already has ωτ ≳ 1.`];
      return [`接通电场后漂移速度在 ~τ 内达到稳态 v_d = −eEτ/m：碰撞把电场给的动量“清零”。${M.m.n} 的 τ = ${(M.tau * 1e15).toFixed(0)} fs。德鲁德用经典热速度得到 ℓ ≈ ${(M.lth * 1e9).toFixed(0)} nm（凑巧接近原子间距）；量子力学指出电子以 v_F 运动，ℓ ≈ ${(M.lF * 1e9).toFixed(0)} nm。`,
        `After switch-on the drift velocity reaches v_d = −eEτ/m within ~τ: collisions reset the momentum the field supplies. For ${M.m.n}, τ = ${(M.tau * 1e15).toFixed(0)} fs. Drude’s classical thermal speed gave ℓ ≈ ${(M.lth * 1e9).toFixed(0)} nm (coincidentally an interatomic distance); quantum mechanics says electrons move at v_F, so ℓ ≈ ${(M.lF * 1e9).toFixed(0)} nm.`];
    },
  });

  /* ───── electronic_heat ───── */
  L.define('electronic_heat', {
    choices: [{ k: 'm', zh: '金属', en: 'Metal', opts: Object.keys(MET).map((k) => [k, MET[k].n, MET[k].n]), def: 'k' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 0.3, max: 30, step: 0.1, def: 3, unit: 'K' }],
    model(P) {
      const R = 8.314462618, m = MET[P.m], gam = m.gam, beta = 12 * Math.PI ** 4 / 5 * R / m.th ** 3 * 1000;   // mJ/mol K⁴
      const TF = m.EF / KB, gFree = Math.PI ** 2 / 2 * R / TF * 1000 * (m.n === 'Al' ? 3 : 1);
      const lattice = (T) => 3 * R * 1000 * root.SolidPhys.thermal.cv({ T, theta: m.th });
      const totalOverT = (t2) => t2 > 0 ? gam + lattice(Math.sqrt(t2)) / Math.sqrt(t2) : gam;
      return { m, gam, beta, TF, gFree, lattice, totalOverT, Tx: Math.sqrt(gam / beta) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.46);
      // FD distribution, exaggerated kT so the sliver is visible
      const kTv = Math.max(0.05, P.T / 30 * 0.25);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0, 2], y: [0, 1.15], xl: 'E / E_F', yl: 'f(E)', title: tr('只有费米面附近 ~k_BT 内的电子能被激发（k_BT 放大示意）', 'Only electrons within ~k_BT of E_F can be excited (k_BT exaggerated)') });
      Pp.fn((E) => (E < 1 ? 1 : 0), COL.dim, 1.2, [4, 3]);
      Pp.fn((E) => 1 / (1 + Math.exp((E - 1) / kTv)), COL.ef, 2.2, null, 400);
      const xs = [], y0 = [], y1 = []; for (let i = 0; i <= 200; i++) { const E = 1 - 3 * kTv + 6 * kTv * i / 200; xs.push(E); y1.push(E < 1 ? 1 : 1 / (1 + Math.exp((E - 1) / kTv))); y0.push(E < 1 ? 1 / (1 + Math.exp((E - 1) / kTv)) : 0); }
      g.ctx.globalAlpha = 0.35; Pp.fill(xs, xs.map((E) => (E < 1 ? 1 : 1 / (1 + Math.exp((E - 1) / kTv)))), 0, COL.h); g.ctx.globalAlpha = 1;
      Pp.fn((E) => (E < 1 ? 1 / (1 + Math.exp((E - 1) / kTv)) : 0), COL.bg, 0.1);
      Pp.label(1.05, 0.8, tr(`激发比例 ~ T/T_F = ${sci(P.T / M.TF, 2)}`, `excited fraction ~ T/T_F = ${sci(P.T / M.TF, 2)}`), COL.h, { size: 11 });
      void y0; void y1;
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const T2max = 30 * 30, Cmax = M.gam + M.beta * T2max;
      const Q = g.plot(pr, { x: [0, T2max], y: [0, Cmax * 1.05], xl: 'T² (K²)', yl: 'C/T (mJ mol⁻¹ K⁻²)', title: tr(`${M.m.n}：电子项 γT + 德拜晶格热容`, `${M.m.n}: electronic γT + Debye lattice heat capacity`) });
      Q.fn((t2) => M.gam + M.beta * t2, COL.dim, 1.2, [4, 3]);
      Q.fn(M.totalOverT, COL.a1, 2.2); Q.hline(M.gam, COL.e, [4, 3]);
      Q.dot(P.T * P.T, M.totalOverT(P.T * P.T), COL.ef, 6);
      g.legend(Q.X0 + 12, Q.Y1 + 14, [[COL.a1, 'γT + Debye', 'line'], [COL.dim, tr('低温极限 γT + βT³', 'low-T limit γT + βT³'), 'dash'], [COL.e, `γ = ${M.gam}`, 'dash']], pr.w - 95);
    },
    caption(P, M) {
      const ce = M.gam * P.T, cl = M.lattice(P.T);
      return [`T = ${P.T} K 时，电子项 γT = ${ce.toFixed(3)}，德拜晶格项 = ${cl.toFixed(3)} mJ/(mol·K)。低温近似 βT³ 给出交叉温度约 ${M.Tx.toFixed(1)} K。理想自由电子气的经典热容与低温量子热容之比为 (3/π²)T_F/T。`,
        `At T = ${P.T} K, the electronic term γT = ${ce.toFixed(3)} and the Debye lattice term = ${cl.toFixed(3)} mJ/(mol·K). The low-T approximation βT³ gives a crossover near ${M.Tx.toFixed(1)} K. For an ideal free-electron gas, the classical to low-temperature quantum heat-capacity ratio is (3/π²)T_F/T.`];
    },
  });

  /* ───── wiedemann_franz ───── */
  L.define('wiedemann_franz', {
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 2, max: 600, def: 300, unit: 'K', log: true },
      { k: 'rrr', zh: '剩余电阻比 RRR（纯度）', en: 'Residual-resistance ratio RRR (purity)', min: 3, max: 3000, def: 100, log: true },
    ],
    model(P) {
      const th = 343, rho300 = 1.68e-8, L0 = 2.443e-8;
      const bg = (T) => { const x = th / T, N = 200; let s = 0; for (let i = 1; i <= N; i++) { const z = (i - 0.5) * x / N; s += z ** 5 / ((Math.exp(z) - 1) * (1 - Math.exp(-z))); } return (T / th) ** 5 * s * x / N; };   // Bloch–Grüneisen
      const A = (rho300 * (1 - 1 / P.rrr)) / bg(300), rho0 = rho300 / P.rrr;
      // thermal resistivity: phonon part enhanced at intermediate T by small-angle (“vertical”) processes (Ziman-type factor)
      const calc = (T) => { const rp = A * bg(T), enh = 1 + 3 / (Math.PI ** 2) * 1.6 * (th / T) ** 2 * (1 - Math.exp(-((T / (0.12 * th)) ** 2))) * 0.5; const rho = rho0 + rp, W = (rho0 + rp * enh) / (L0 * T); return { rho, kap: 1 / W, Lr: rho / (W * T) / L0 }; };
      const Ts = [], Lr = [], ks = []; for (let i = 0; i <= 150; i++) { const T = 2 * (600 / 2) ** (i / 150); const c = calc(T); Ts.push(T); Lr.push(c.Lr); ks.push(c.kap); }
      return { calc, Ts, Lr, ks, cur: calc(P.T), L0 };
    },
    init(S) { S.p = []; for (let i = 0; i < 40; i++) S.p.push({ x: S.R(), y: S.R(), v: S.R() < 0.5 ? 1 : -1 }); },
    step(S, dt) { S.p.forEach((p) => { p.x += p.v * dt * 0.25; if (p.x > 1) { p.x = 1; p.v = -1; } if (p.x < 0) { p.x = 0; p.v = 1; } if (S.R() < dt * 1.5) p.v *= -1; }); },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = 120;
      const r = g.panel(6, 6, w - 12, top, tr('同一批电子既带电荷又带热量（热端出发的电子更“热”）', 'The same electrons carry charge and heat (those leaving the hot end are “hotter”)'));
      const bx = r.x + 50, bw = r.w - 100, by = r.y + 28, bh = r.h - 38;
      const grd = ctx.createLinearGradient(bx, 0, bx + bw, 0); grd.addColorStop(0, 'rgba(255,107,107,0.25)'); grd.addColorStop(1, 'rgba(78,168,255,0.25)'); ctx.fillStyle = grd; ctx.fillRect(bx, by, bw, bh);
      S.p.forEach((p) => { const hot = p.v > 0 ? 1 - p.x * 0.6 : 0.4 + (1 - p.x) * 0.2; ctx.fillStyle = `rgb(${Math.round(120 + 135 * hot)},${Math.round(140 + 40 * (1 - hot))},${Math.round(255 - 150 * hot)})`; ctx.beginPath(); ctx.arc(bx + p.x * bw, by + p.y * bh, 3.2, 0, 7); ctx.fill(); });
      const lw = Math.round(w * 0.5);
      const Pp = g.plot({ x: 6, y: top + 12, w: lw, h: h - top - 18 }, { x: [2, 600], y: [0, 1.25], logx: true, xl: 'T (K)', yl: 'L / L₀ = κ_e/(σT L₀)', title: tr('洛伦兹数（Cu 模型）', 'Lorenz number (Cu model)') });
      Pp.hline(1, COL.ef, [4, 3], 'L₀ = π²k²/3e² = 2.44×10⁻⁸ WΩ/K²'); Pp.curve(M.Ts, M.Lr, COL.a1, 2.2); Pp.dot(P.T, M.cur.Lr, COL.ef, 6);
      const peak = Math.max(...M.ks, M.cur.kap);
      const Q = g.plot({ x: lw + 12, y: top + 12, w: w - lw - 18, h: h - top - 18 }, { x: [2, 600], y: [Math.min(10, 0.9 * Math.min(...M.ks, M.cur.kap)), Math.max(1e5, 1.1 * peak)], logx: true, logy: true, xl: 'T (K)', yl: 'κ_e (W m⁻¹ K⁻¹)', title: tr('电子热导率：纯度影响低温峰值', 'Electronic thermal conductivity: purity affects the low-T peak') });
      Q.curve(M.Ts, M.ks, COL.h, 2.2); Q.dot(P.T, M.cur.kap, COL.ef, 6);
    },
    caption(P, M) {
      const lr = M.cur.Lr;
      return [`L/L₀ = ${lr.toFixed(2)}，κ_e(${P.T.toFixed(0)} K) = ${sci(M.cur.kap, 3)} W/(m·K)。图中只计电子热导。模型用一个示例因子表示中温下声子散射对热流的额外抑制；高温和极低温的 L 都可接近 L₀。`,
        `L/L₀ = ${lr.toFixed(2)}, κ_e(${P.T.toFixed(0)} K) = ${sci(M.cur.kap, 3)} W/(m·K). The plot shows the electronic contribution. An illustrative factor models extra heat-current suppression by phonon scattering at intermediate T. L can approach L₀ at both high and very low temperatures.`];
    },
  });

  /* ───── plasmons ───── */
  const PM = { na: ['Na', 5.71, 0.02, 1], k: ['K', 3.72, 0.02, 1], al: ['Al', 15.8, 0.1, 1], ag: ['Ag', 9.0, 0.02, 4.0], au: ['Au', 9.0, 0.07, 9.0] };   // ħω_p (eV), ħγ (eV), ε_∞ (bound-electron screening)
  L.define('plasmons', {
    choices: [{ k: 'm', zh: '金属', en: 'Metal', opts: Object.keys(PM).map((k) => [k, PM[k][0], PM[k][0]]), def: 'na' }],
    params: [{ k: 'E', zh: '光子能量 ħω', en: 'Photon energy ħω', min: 0.5, max: 20, step: 0.05, def: 3, unit: 'eV' }],
    model(P) {
      const [n, wp, gm, ei] = PM[P.m];
      const eps = (E) => { const d = E * E + gm * gm; return [ei - wp * wp / d, wp * wp * gm / (E * d)]; };
      const nk = (E) => { const [a, b] = eps(E), m = Math.hypot(a, b); return [Math.sqrt((m + a) / 2), Math.sqrt((m - a) / 2)]; };
      const R = (E) => { const [nn, kk] = nk(E); return ((nn - 1) ** 2 + kk * kk) / ((nn + 1) ** 2 + kk * kk); };
      const Escr = Math.sqrt(wp * wp / ei - gm * gm);
      return { n, wp, gm, ei, eps, nk, R, Escr, cur: R(P.E), lam: 1239.84 / P.E };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42);
      // left: electron slab oscillating against ions at ω_p
      const r = g.panel(6, 6, lw, Math.round((h - 18) / 2), tr('等离子体振荡：电子整体相对离子晃动（未屏蔽尺度 ω_p）', 'Plasma oscillation: the electron sea sloshes against the ions (unscreened scale ω_p)'));
      const d = 18 * Math.sin(S.t * 4), bx = r.x + 40, bw = r.w - 80, by = r.y + 34, bh = r.h - 50;
      ctx.fillStyle = 'rgba(217,160,102,0.35)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(78,168,255,0.45)'; ctx.fillRect(bx + d, by + 6, bw, bh - 12);
      if (d > 2) { ctx.fillStyle = 'rgba(255,107,107,0.6)'; ctx.fillRect(bx, by, d, bh); ctx.fillStyle = 'rgba(78,168,255,0.8)'; ctx.fillRect(bx + bw, by + 6, d, bh - 12); }
      if (d < -2) { ctx.fillStyle = 'rgba(78,168,255,0.8)'; ctx.fillRect(bx + d, by + 6, -d, bh - 12); ctx.fillStyle = 'rgba(255,107,107,0.6)'; ctx.fillRect(bx + bw + d, by, -d, bh); }
      g.text('+', bx + 4, by + bh / 2, { color: COL.h, bold: true, size: 14 }); g.text('−', bx + bw + 6, by + bh / 2, { color: COL.e, bold: true, size: 14 });
      g.arrow(bx + bw / 2, by + bh + 8, bx + bw / 2 - d * 2, by + bh + 8, COL.field, 1.5);
      // light hitting the surface
      const r2 = g.panel(6, r.y + r.h + 6, lw, h - r.h - 18, tr(`λ = ${M.lam.toFixed(0)} nm 的光照到 ${M.n} 表面`, `λ = ${M.lam.toFixed(0)} nm light on ${M.n}`));
      const sx = r2.x + r2.w / 2; ctx.fillStyle = '#3b4757'; ctx.fillRect(sx, r2.y + 24, r2.w / 2 - 6, r2.h - 30);
      const ph = S.t * 6, R = M.cur;
      g.photon(r2.x + 20, r2.y + r2.h / 2 - 20, sx - 4, r2.y + r2.h / 2 - 20, ph, COL.photon);
      ctx.globalAlpha = clamp(R, 0.1, 1); g.photon(sx - 4, r2.y + r2.h / 2 + 10, r2.x + 20, r2.y + r2.h / 2 + 10, ph, COL.photon); ctx.globalAlpha = 1;
      if (R < 0.6) { ctx.globalAlpha = clamp(1 - R, 0.1, 1); g.photon(sx + 4, r2.y + r2.h / 2 - 20, r2.x + r2.w - 16, r2.y + r2.h / 2 - 20, ph, COL.photon); ctx.globalAlpha = 1; }
      g.text(tr(`反射率 R = ${(R * 100).toFixed(1)}%`, `R = ${(R * 100).toFixed(1)}%`), r2.x + 14, r2.y + r2.h - 14, { size: 13, bold: true, color: COL.ef });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [0.5, 20], y: [-1.2, 1.1], xl: 'ħω (eV)', yl: tr('R  /  ε₁ (缩放 ×0.1)', 'R  /  ε₁ (scaled ×0.1)'), zeroY: true, title: tr(`${M.n}：德鲁德介电函数 ε(ω) = ε_∞ − ω_p²/(ω² + iγω)`, `${M.n}: Drude ε(ω) = ε_∞ − ω_p²/(ω² + iγω)`) });
      g.ctx.fillStyle = 'rgba(126,231,135,0.07)'; g.ctx.fillRect(Pp.sx(1.65), Pp.Y1, Pp.sx(3.26) - Pp.sx(1.65), Pp.Y0 - Pp.Y1);
      Pp.fn((E) => clamp(M.eps(E)[0] * 0.1, -1.2, 1.1), COL.e, 1.4, [4, 3], 400); Pp.fn(M.R, COL.a1, 2.2, null, 400);
      Pp.vline(M.Escr, COL.h, [4, 3], tr(`屏蔽等离子频率 ${M.Escr.toFixed(2)} eV`, `screened plasma edge ${M.Escr.toFixed(2)} eV`)); Pp.dot(P.E, M.cur, COL.ef, 6);
      Pp.label(2.45, -1.05, tr('可见光', 'visible'), COL.a1, { size: 10, align: 'center' });
    },
    caption(P, M) {
      return [`${M.n} 的未屏蔽能量 ħω_p = ${M.wp} eV。越过屏蔽边缘 ${M.Escr.toFixed(2)} eV 后，ε₁ 变正，光更容易进入金属。透光仍取决于反射、吸收和厚度。Au、Ag 的颜色和透射谱还需要带间跃迁数据。`,
        `For ${M.n}, the unscreened energy ħω_p is ${M.wp} eV. Above the screened edge at ${M.Escr.toFixed(2)} eV, ε₁ turns positive and light enters the metal more readily. Transmission still depends on reflection, absorption and thickness. Colour and transmission spectra for Au and Ag also need interband data.`];
    },
  });

  /* ───── work_function ───── */
  const WF = { w: ['W', 4.55], lab6: ['LaB₆', 2.70], cs: ['Cs', 2.14], pt: ['Pt', 5.65], cu: ['Cu', 4.65] };
  L.define('work_function', {
    choices: [{ k: 'm', zh: '阴极材料', en: 'Cathode', opts: Object.keys(WF).map((k) => [k, WF[k][0], WF[k][0]]), def: 'w' }],
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 300, max: 3000, step: 10, def: 2200, unit: 'K' },
      { k: 'F', zh: '表面电场 F', en: 'Surface field F', min: 0, max: 8, step: 0.05, def: 0.5, unit: 'V/nm' },
    ],
    model(P) {
      const W = WF[P.m][1], dW = Math.sqrt(1.43996 * P.F);           // Schottky lowering √(e³F/4πε₀) in eV (F in V/nm)
      const Weff = W - dW, valid = Weff > 0, A = 1.20173e6;
      const Jth = valid ? A * P.T * P.T * Math.exp(-Weff / (KB * P.T)) : null;
      // Fowler–Nordheim (elementary form, image-force correction ν ≈ 1 − y² + (y²/3)ln y approx)
      const y = dW / W, nu = clamp(1 - y * y + (y * y / 3) * Math.log(Math.max(y, 1e-9)), 0.05, 1);
      const Jfn = valid ? (P.F > 0 ? 1.5414e-6 * (P.F * 1e9) ** 2 / W * Math.exp(-6.8309e9 * Math.pow(W, 1.5) * nu / (P.F * 1e9)) : 0) : null;
      return { W, dW, Weff, valid, Jth, Jfn };
    },
    init(S) { S.esc = []; S.acc = 0; },
    step(S, dt, P, M) {
      if (!M.valid) { S.esc.length = 0; S.acc = 0; return; }
      const J = M.Jth + M.Jfn, rate = clamp(Math.log10(1 + J / 1e2) * 2.5, 0, 25);
      S.acc += rate * dt; while (S.acc > 1) { S.acc--; S.esc.push({ x: 0, y: S.R(), tun: M.Jfn > M.Jth }); }
      S.esc.forEach((e) => (e.x += dt * 0.6)); S.esc = S.esc.filter((e) => e.x < 1);
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.56);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [-1, 3], y: [-3, M.W + 1.5], xl: tr('到表面距离 x (nm)', 'distance from surface x (nm)'), yl: tr('电子能量（相对 E_F） (eV)', 'electron energy rel. E_F (eV)'), title: tr('表面势垒：镜像力 + 外加电场', 'Surface barrier: image force + applied field') });
      // metal: filled Fermi sea
      g.ctx.fillStyle = 'rgba(78,168,255,0.25)'; g.ctx.fillRect(Pp.sx(-1), Pp.sy(0), Pp.sx(0) - Pp.sx(-1), Pp.Y0 - Pp.sy(0));
      Pp.hline(0, COL.ef, [4, 3], 'E_F');
      const V = (x) => (x <= 0 ? -10 : M.W - 0.36 / Math.max(x, 0.02) / 1 - P.F * x);   // image potential −e²/16πε₀x = −0.36/x eV·nm
      Pp.fn((x) => (x < 0 ? NaN : clamp(V(x), -3, M.W + 2)), COL.a1, 2.2, null, 400);
      Pp.hline(M.W, COL.dim, [2, 3], P.F === 0 ? `W_eff = W = ${M.W} eV` : `W (F = 0) = ${M.W} eV`);
      if (P.F > 0) {
        Pp.hline(M.Weff, COL.h, [4, 3]);
        Pp.label(0.05, M.Weff, `W − ΔW = ${M.Weff.toFixed(2)} eV`, COL.h, { size: 10 });
      }
      // thermal tail
      const kT = KB * P.T; Pp.fn((E) => NaN, COL.bg, 0);
      for (let i = 0; i < 40; i++) { const E = i * 0.12, f = Math.exp(-E / kT); g.ctx.globalAlpha = clamp(f * 3, 0, 0.8); g.ctx.fillStyle = COL.e; g.ctx.fillRect(Pp.sx(-1), Pp.sy(E + 0.06), Pp.sx(0) - Pp.sx(-1), Pp.sy(E) - Pp.sy(E + 0.06)); } g.ctx.globalAlpha = 1;
      S.esc.forEach((e) => { const x = e.x * 3, E = e.tun ? 0 : M.Weff + 0.1; if (Pp.sx(x) < Pp.X1) g.electron(Pp.sx(x), Pp.sy(E + e.y * 0.3), 3.2); });
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('发射电流密度估算', 'Emission current estimates'));
      let y = ir.y + 42; const x = ir.x + 14;
      const current = (J) => M.valid ? `${sci(J, 3)} A/m²` : tr('超出模型范围', 'Out of model range');
      g.text(tr('热电子发射（Richardson–Dushman）', 'Thermionic (Richardson–Dushman)'), x, y, { size: 11.5, color: COL.dim }); y += 20;
      g.text('J = A T² e^{−W_eff/k_BT}', x, y, { size: 13, color: COL.e }); y += 22;
      g.text(current(M.Jth), x, y, { size: 15, bold: true }); y += 36;
      g.text(tr('场致发射（Fowler–Nordheim 隧穿）', 'Field emission (Fowler–Nordheim tunnelling)'), x, y, { size: 11.5, color: COL.dim }); y += 20;
      g.text('J ∝ F² e^{−b W^{3/2}/F}', x, y, { size: 13, color: COL.a3 }); y += 22;
      g.text(current(M.Jfn), x, y, { size: 15, bold: true }); y += 36;
      g.text(tr(`肖特基降低 ΔW = √(e³F/4πε₀) = ${M.dW.toFixed(2)} eV`, `Schottky lowering ΔW = √(e³F/4πε₀) = ${M.dW.toFixed(2)} eV`), x, y, { size: 12, color: COL.h, maxW: ir.w - 28 });
    },
    caption(P, M) {
      if (!M.valid) return ['W − ΔW ≤ 0，费米能级处的势垒已消失，超出这两个发射公式的适用范围。', 'W − ΔW ≤ 0. The barrier at the Fermi level has vanished, outside the range of both emission formulas.'];
      const dom = M.Jfn > M.Jth ? 'fn' : 'th';
      return [dom === 'th' ? `热发射主导：费米分布的高能尾巴越过势垒。W 每降低 0.1 eV，${P.T} K 时电流增大 ${Math.exp(0.1 / (KB * P.T)).toFixed(1)} 倍——这就是用 LaB₆、钡钨阴极的原因。` : `场发射主导：强电场把势垒压成很窄的三角形，室温电子也能直接隧穿出去（冷阴极、STM、场发射电镜）。`,
        dom === 'th' ? `Thermionic emission dominates: the high-energy tail of the Fermi distribution climbs over the barrier. Lowering W by 0.1 eV raises the current ×${Math.exp(0.1 / (KB * P.T)).toFixed(1)} at ${P.T} K — why LaB₆ and dispenser cathodes are used.` : 'Field emission dominates: a strong field narrows the barrier so even cold electrons tunnel out (cold cathodes, STM, field-emission electron guns).'].map((s, i) => s + [' 两个估算用于比较两种发射极限。', ' The two estimates illustrate the limiting emission regimes.'][i]);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
