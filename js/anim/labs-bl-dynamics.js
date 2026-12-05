/* 格物 SolidLab — ported from 能带 BandLab — labs: electron dynamics in crystals (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr, view3 } = U;
  const HB = 0.0380998, KT = (T) => 8.617333e-5 * T;
  const HBAR = 1.054571817e-34, Q = 1.602176634e-19, M0 = 9.1093837015e-31;

  /* ───── semiclassical: cosine band, v(k), m*(k) ───── */
  L.define('semiclassical', {
    params: [
      { k: 'k0', zh: '起始波矢 k₀', en: 'Starting k₀', min: -1, max: 1, step: 0.01, def: -0.2, unit: 'π/a' },
      { k: 'F', zh: '外力（电场）', en: 'Force (field)', min: -1, max: 1, step: 0.01, def: 0.35 },
      { k: 't', zh: '带宽参数 t', en: 'Band parameter t', min: 0.2, max: 1, step: 0.01, def: 0.5, unit: 'eV' },
    ],
    resetOn: ['k0'],
    init(S, P) { S.k = P.k0; },
    step(S, dt, P) { S.k += P.F * dt * 0.25; S.k = ((S.k + 1) % 2 + 2) % 2 - 1; },
    draw(g, S, P) {
      const w = g.w, h = g.h, a = 0.5, t = P.t, k = S.k * Math.PI;
      const E = (kk) => -2 * t * Math.cos(kk * Math.PI), v = (kk) => Math.sin(kk * Math.PI), mi = (kk) => Math.cos(kk * Math.PI);   // v in units 2ta/ħ, 1/m* in units 2ta²/ħ²
      const cw = (w - 24) / 3, ph = h - 12;
      const P1 = g.plot({ x: 6, y: 6, w: cw, h: ph }, { x: [-1, 1], y: [-2.3 * t, 2.3 * t], title: tr('E(k) = −2t cos ka', 'E(k) = −2t cos ka'), xl: 'k (π/a)', yl: 'E (eV)' });
      P1.fn(E, COL.a4, 2); P1.dot(S.k, E(S.k), COL.ef, 6);
      const P2 = g.plot({ x: 12 + cw, y: 6, w: cw, h: ph }, { x: [-1, 1], y: [-1.2, 1.2], title: tr('群速度 v = (1/ħ) dE/dk', 'Group velocity v = (1/ħ) dE/dk'), xl: 'k (π/a)', yl: 'v (2ta/ħ)', zeroY: true });
      P2.fn(v, COL.a1, 2); P2.dot(S.k, v(S.k), COL.ef, 6);
      const P3 = g.plot({ x: 18 + 2 * cw, y: 6, w: cw, h: ph }, { x: [-1, 1], y: [-4, 4], title: tr('有效质量 m* = ħ²/(d²E/dk²)', 'Effective mass m* = ħ²/(d²E/dk²)'), xl: 'k (π/a)', yl: 'm* (ħ²/2ta²)', zeroY: true });
      P3.fn((kk) => { const c = mi(kk); return Math.abs(c) < 0.05 ? NaN : 1 / c; }, COL.a2, 2, null, 400);
      P3.vline(0.5, COL.dim, [3, 3], tr('拐点：m* → ±∞', 'inflection: m* → ±∞')); P3.vline(-0.5, COL.dim, [3, 3]);
      const mm = Math.abs(mi(S.k)) < 0.05 ? (mi(S.k) >= 0 ? 4 : -4) : 1 / mi(S.k); P3.dot(S.k, mm, COL.ef, 6);
      void a; void k;
    },
    caption(P, M, S) {
      const kk = S && S.k != null ? S.k : P.k0, c = Math.cos(kk * Math.PI), m = HB / (P.t * 0.25 * Math.max(Math.abs(c), 1e-3)) * (c < 0 ? -1 : 1);
      const zh = c > 0.05 ? `k = ${kk.toFixed(2)} π/a：带底附近，m* > 0（${m.toFixed(3)} m₀，a = 0.5 nm），电子沿力的方向加速。` : c < -0.05 ? `k = ${kk.toFixed(2)} π/a：带顶附近，m* < 0——加速度与外力方向相反；顺着力推，电子反而减速、掉头（布拉格反射）。` : `k = ${kk.toFixed(2)} π/a：拐点，速度最大，m* 发散。`;
      const en = c > 0.05 ? `k = ${kk.toFixed(2)} π/a: near the band bottom m* > 0 (${m.toFixed(3)} m₀ for a = 0.5 nm); the electron accelerates along the force.` : c < -0.05 ? `k = ${kk.toFixed(2)} π/a: near the band top m* < 0 — the acceleration points against the force; pushed along, the electron slows and turns back (Bragg reflection).` : `k = ${kk.toFixed(2)} π/a: inflection point, maximum speed, m* diverges.`;
      return [zh + ' ħ dk/dt = F 始终成立：外力改变的是晶体动量 ħk。', en + ' ħ dk/dt = F always holds: the force changes the crystal momentum ħk.'];
    },
  });

  /* ───── effective_mass: ellipsoidal valleys ───── */
  const VAL = {
    si: { n: 'Si', ml: 0.916, mt: 0.19, dirs: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], pos: 0.85, nv: 6 },
    ge: { n: 'Ge', ml: 1.64, mt: 0.082, dirs: [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]].map((d) => d.map((x) => x / Math.sqrt(3))), pos: 0.866, nv: 4 },
    gaas: { n: 'GaAs', ml: 0.067, mt: 0.067, dirs: [[0, 0, 0]], pos: 0, nv: 1 },
  };

  /* ───── valence_bands ───── */
  const VB = { si: ['Si', 0.044, 0.49, 0.16, 0.24], ge: ['Ge', 0.29, 0.28, 0.044, 0.084], gaas: ['GaAs', 0.34, 0.51, 0.082, 0.15], inp: ['InP', 0.11, 0.6, 0.089, 0.17] };

  /* ───── bloch_oscillation ───── */
  L.define('bloch_oscillation', {
    params: [
      { k: 'F', zh: '电场 F', en: 'Field F', min: 1, max: 60, step: 0.5, def: 15, unit: 'kV/cm' },
      { k: 'a', zh: '超晶格周期 d', en: 'Superlattice period d', min: 2, max: 20, step: 0.1, def: 8, unit: 'nm' },
      { k: 'tau', zh: '散射时间 τ', en: 'Scattering time τ', min: 0.02, max: 5, step: 0.01, def: 0.5, unit: 'ps', log: true },
      { k: 'D', zh: '微带宽度 Δ', en: 'Miniband width Δ', min: 5, max: 100, step: 1, def: 30, unit: 'meV' },
    ],
    resetOn: ['F', 'a', 'tau', 'D'],
    model(P) {
      const wB = Q * P.F * 1e5 * P.a * 1e-9 / HBAR, TB = 2 * Math.PI / wB, amp = P.D * 1e-3 / (P.F * 1e5) * 1e9;   // nm
      const x = wB * P.tau * 1e-12, vRel = x / (1 + x * x);
      return { wB, TB, amp, x, vRel, ladder: P.F * 1e5 * P.a * 1e-9 * 1000 };   // meV
    },
    init(S) { S.k = 0; S.x = 0; S.tr = []; S.R = U.rng(9); S.tp = 0; },
    step(S, dt, P, M) {
      const tps = dt * 0.6 * M.TB * 1e12 * 0.8;          // simulated ps per frame scaled so one period ≈ 1.7 s
      const n = 8; for (let i = 0; i < n; i++) {
        const d = tps / n; S.tp += d; S.k += M.wB * d * 1e-12;   // phase ka
        if (S.R() < d / P.tau) S.k = 0;                     // relax to band bottom
        S.x += (P.D * 1e-3 / 2) * Math.sin(S.k) * (P.a * 1e-9) / HBAR * Q * d * 1e-12 * 1e9;
      }
      S.tr.push([S.tp, S.x]); if (S.tr.length > 600) S.tr.shift();
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.58);
      const t0 = S.tr.length ? S.tr[0][0] : 0, t1 = Math.max(t0 + 1e-3, S.tp);
      const xs = S.tr.map((p) => p[1]), lo = Math.min(-1, ...xs), hi = Math.max(1, ...xs);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h * 0.62 }, { x: [t0, t1], y: [lo, hi], title: tr('一个电子的实空间位置 x(t)', 'Real-space position x(t) of one electron'), xl: 't (ps)', yl: 'x (nm)' });
      Pp.curve(S.tr.map((p) => p[0]), xs, COL.e, 1.8);
      const Pv = g.plot({ x: 6, y: h * 0.62 + 12, w: lw, h: h * 0.38 - 18 }, { x: [0, 8], y: [0, 0.55], title: tr('Esaki–Tsu 漂移速度 ∝ ω_Bτ/(1+(ω_Bτ)²)：负微分电阻', 'Esaki–Tsu drift ∝ ω_Bτ/(1+(ω_Bτ)²): negative differential resistance'), xl: 'ω_B τ', yl: 'v / v₀' });
      Pv.fn((x) => x / (1 + x * x), COL.a1, 2); Pv.dot(M.x, M.vRel, COL.ef, 5); Pv.vline(1, COL.dim, [2, 3], tr('峰值', 'peak')); Pv.vline(2 * Math.PI, COL.dim, [2, 3]);
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('Wannier–Stark 阶梯', 'Wannier–Stark ladder'));
      const n = 7, cy = ir.y + ir.h / 2 + 10, sx = (i) => ir.x + 30 + i * (ir.w - 60) / (n - 1);
      for (let i = 0; i < n; i++) { const y = cy + (i - 3) * 22; g.line(sx(i) - 18, y, sx(i) + 18, y, COL.a4, 2); }
      g.line(sx(0) - 20, cy - 3 * 22 - 30, sx(n - 1) + 20, cy + 3 * 22 + 30, COL.dim, 1, [4, 3]);
      g.text(tr(`能级间距 eFd = ${M.ladder.toFixed(1)} meV`, `spacing eFd = ${M.ladder.toFixed(1)} meV`), ir.x + 12, ir.y + 36, { size: 13, color: COL.ef, bold: true });
      g.text(tr(`布洛赫周期 T_B = h/(eFd) = ${(M.TB * 1e12).toFixed(2)} ps`, `Bloch period T_B = h/(eFd) = ${(M.TB * 1e12).toFixed(2)} ps`), ir.x + 12, ir.y + 58, { size: 12 });
      g.text(tr(`峰峰摆幅 Δ/(eF) = ${M.amp.toFixed(1)} nm`, `peak-to-peak excursion Δ/(eF) = ${M.amp.toFixed(1)} nm`), ir.x + 12, ir.y + 78, { size: 12 });
      g.text(tr('倾斜的周期势里，每个阱中的态能量相差 eFd，频域的"阶梯"就是时域的布洛赫振荡（太赫兹辐射）。', 'In a tilted periodic potential the states in adjacent wells differ by eFd: the frequency-domain ladder is the time-domain Bloch oscillation (THz emission).'), ir.x + 12, ir.y + ir.h - 52, { size: 11.5, maxW: ir.w - 24 });
    },
    caption(P, M) { return M.x > 1 ? [`ω_Bτ = ${M.x.toFixed(1)} > 1：越过 Esaki–Tsu 峰值，电子在散射前就被布拉格反射回来，平均漂移速度随电场增大反而下降（负微分电阻）；${M.x > 2 * Math.PI ? '而且 ω_Bτ > 2π，平均自由时间内能完成整周期振荡。' : '要在散射前完成整周期还需 ω_Bτ > 2π。'}`, `ω_Bτ = ${M.x.toFixed(1)} > 1: past the Esaki–Tsu peak, electrons are Bragg-reflected before scattering, so drift falls as the field rises (NDR); ${M.x > 2 * Math.PI ? 'with ω_Bτ > 2π they even complete full periods between collisions.' : 'completing full periods between collisions needs ω_Bτ > 2π.'}`] : [`ω_Bτ = ${M.x.toFixed(2)} < 1：电子来不及到达区边界就被散射回带底，表现为普通的欧姆漂移。`, `ω_Bτ = ${M.x.toFixed(2)} < 1: electrons are scattered back to the band bottom before reaching the zone edge — ordinary ohmic drift.`]; },
  });

  /* ───── cyclotron_resonance ───── */
  const CR = { si: { n: 'Si', ml: 0.916, mt: 0.19, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, ge: { n: 'Ge', ml: 1.64, mt: 0.082, axes: [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]].map((d) => d.map((x) => x / Math.sqrt(3))) }, gaas: { n: 'GaAs', ml: 0.067, mt: 0.067, axes: [[0, 0, 1]] } };
  L.define('cyclotron_orbits', {
    choices: [{ k: 'm', zh: '样品', en: 'Sample', opts: [['si', 'Si 电子', 'Si electrons'], ['ge', 'Ge 电子', 'Ge electrons'], ['gaas', 'GaAs 电子', 'GaAs electrons']], def: 'si' }],
    params: [
      { k: 'th', zh: '磁场方向（(1̄10) 面内，自 [001] 起）', en: 'B direction (in (1̄10) plane, from [001])', min: 0, max: 90, step: 1, def: 30, unit: '°' },
      { k: 'f', zh: '微波频率', en: 'Microwave frequency', min: 10, max: 40, step: 0.5, def: 24, unit: 'GHz' },
      { k: 'wt', zh: 'ω τ（样品纯度/低温）', en: 'ωτ (purity / low T)', min: 0.5, max: 20, step: 0.1, def: 6 },
    ],
    model(P) {
      const th = P.th * Math.PI / 180, Bd = [Math.sin(th) / Math.SQRT2, Math.sin(th) / Math.SQRT2, Math.cos(th)];
      const v = CR[P.m], w = 2 * Math.PI * P.f * 1e9;
      const masses = v.axes.map((a) => { const c = Math.abs(a[0] * Bd[0] + a[1] * Bd[1] + a[2] * Bd[2]); return v.mt * Math.sqrt(v.ml / (v.ml * c * c + v.mt * (1 - c * c))); });
      const uniq = []; masses.forEach((m) => { const u = uniq.find((x) => Math.abs(x.m - m) < 1e-3); if (u) u.n++; else uniq.push({ m, n: 1 }); });
      const vpa = { si: 2, ge: 1, gaas: 1 }[P.m];   // physical valleys per ellipsoid axis (Si: ±k pairs; Ge: two L half-valleys = 1)
      const Bres = uniq.map((u) => ({ m: u.m, n: u.n * vpa, B: u.m * M0 * w / Q })).sort((a, b) => a.B - b.B);
      // two lines merge when their separation is below the full width ~2B/ωτ
      const merged = Bres.some((b, i) => i && (b.B - Bres[i - 1].B) < 2 * b.B / P.wt);
      const tau = P.wt / w;
      const absorb = (B) => uniq.reduce((s, u) => { const wc = Q * B / (u.m * M0); const x1 = (w - wc) * tau, x2 = (w + wc) * tau; return s + u.n * 0.5 * (1 / (1 + x1 * x1) + 1 / (1 + x2 * x2)); }, 0) / v.axes.length;
      return { Bres, absorb, Bmax: Math.max(...Bres.map((b) => b.B)) * 1.6, w, merged };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.32);
      const r = g.panel(6, 6, lw, h - 12, tr('磁场中电子做回旋运动 ω_c = eB/m*', 'Electrons orbit in B: ω_c = eB/m*'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      g.text('⊙ B', r.x + 14, r.y + 36, { size: 13, color: COL.a2 });
      M.Bres.forEach((b, i) => { const R = 30 + i * 32, ang = S.t * 3.2 / (1 + i * 0.6); g.ctx.strokeStyle = COL.grid; g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.stroke(); g.electron(cx + R * Math.cos(ang), cy - R * Math.sin(ang), 5); g.text(`m_c = ${b.m.toFixed(3)} m₀`, cx, cy + R + 10 - (i === 0 ? 0 : 0), { size: 10, color: COL.dim, align: 'center' }); });
      g.photon(r.x + 10, r.y + r.h - 40, r.x + r.w - 10, r.y + r.h - 40, S.t * 6, COL.photon);
      g.text(tr(`微波 ${P.f} GHz`, `microwave ${P.f} GHz`), r.x + r.w / 2, r.y + r.h - 22, { size: 11, align: 'center', color: COL.photon });
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0, M.Bmax], y: [0, 1.05], title: tr('微波吸收 vs 磁场（扫场测量）', 'Microwave absorption vs magnetic field (field sweep)'), xl: 'B (T)', yl: tr('吸收（相对）', 'absorption (rel.)') });
      const mx = Math.max(...Array.from({ length: 200 }, (_, i) => M.absorb(M.Bmax * (i + 0.5) / 200)));
      Pp.fn((B) => M.absorb(B) / mx, COL.a1, 2, null, 400);
      const lb = []; g.font(10); M.Bres.forEach((b) => { Pp.vline(b.B, COL.ef, [3, 3]); const s = tr(`${b.m.toFixed(3)} m₀（${b.n} 谷）`, `${b.m.toFixed(3)} m₀ (${b.n} valley${b.n > 1 ? 's' : ''})`), wd = g.ctx.measureText(s).width + 6, px = Pp.sx(b.B); let row = 0; while (lb.some((o) => o[1] === row && Math.abs(o[0] - px) < (o[2] + wd) / 2)) row++; lb.push([px, row, wd]); Pp.label(b.B, 1.0 - row * 0.09, tr(`${b.m.toFixed(3)} m₀（${b.n} 谷）`, `${b.m.toFixed(3)} m₀ (${b.n} valley${b.n > 1 ? 's' : ''})`), COL.ef, { size: 10, align: 'center' }); });
    },
    caption(P, M) {
      const list = M.Bres.map((b) => `${b.B.toFixed(3)} T（m_c = ${b.m.toFixed(3)}）`).join('、');
      const listE = M.Bres.map((b) => `${b.B.toFixed(3)} T (m_c = ${b.m.toFixed(3)})`).join(', ');
      const mg = M.merged ? [`但 ωτ = ${P.wt} 时线宽 ~2B/ωτ 大于间距，这些共振在谱上并成一个峰——要分辨它们需要更高的 ωτ（更低温、更纯）。`, `At ωτ = ${P.wt}, though, the linewidth ~2B/ωτ exceeds their spacing and the lines merge into one peak — resolving them needs a larger ωτ (colder, purer).`] : ['需要 ω_cτ > 1——低温高纯样品。', 'Requires ω_cτ > 1 — cold, pure samples.'];
      return [`标称共振场 B = m_c ω/e：${list}。不同取向的椭球谷给出不同回旋质量，转动磁场就能把 m_l、m_t 测出来（Dresselhaus–Kip–Kittel 1953）。${mg[0]}`, `Nominal resonance fields B = m_c ω/e: ${listE}. Valleys with different orientations give different cyclotron masses; rotating B maps out m_l and m_t (Dresselhaus–Kip–Kittel 1953). ${mg[1]}`];
    },
  });

})(typeof window !== 'undefined' ? window : globalThis);
