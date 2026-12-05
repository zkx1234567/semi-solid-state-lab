/* 格物 SolidLab — labs: electrons in magnetic fields (Claude). cyclotron/landau/QHE/MR are ported from BandLab. */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const E = 1.602176634e-19, HB = 1.054571817e-34, ME = 9.1093837015e-31, KB = 1.380649e-23;

  /* ───── de_haas_van_alphen ───── */
  L.define('de_haas_van_alphen', {
    params: [
      { k: 'F', zh: 'dHvA 频率 F（极值截面）', en: 'dHvA frequency F (extremal area)', min: 10, max: 60000, log: true, def: 2200, unit: 'T' },
      { k: 'B', zh: '磁场 B', en: 'Field B', min: 1, max: 30, step: 0.1, def: 10, unit: 'T' },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 0.3, max: 20, step: 0.1, def: 1.5, unit: 'K' },
      { k: 'm', zh: '有效质量 m*/m', en: 'Effective mass m*/m', min: 0.05, max: 2, step: 0.01, def: 0.46 },
    ],
    model(P) {
      const A = 2 * Math.PI * E * P.F / HB, kF = Math.sqrt(A / Math.PI);
      const RT = (B, T) => { const X = 2 * Math.PI * Math.PI * KB * T * P.m * ME / (HB * E * B); return X < 1e-6 ? 1 : X > 700 ? 0 : X / Math.sinh(X); };
      return { A, kF, RT, nLL: P.F / P.B };
    },
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 0.5; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.4);
      const c = 1 / P.B, d = 1 / P.F, sweep = Math.min(1.5 * d, 0.9 * c);
      const Bt = 1 / (c + sweep * Math.sin(S.ph));   // sweep in positive inverse field
      const r = g.panel(6, 6, lw, h - 12, tr('k 空间（放大费米面附近）：朗道管随 B 增大向外扩张，一根根穿过费米面', 'k-space (zoom near the Fermi surface): Landau tubes expand with B and cross the Fermi surface one by one'));
      // near E_F the tubes are almost equally spaced: radial offset ∝ (n + ½ − F/B)
      const cx = r.x + r.w / 2, cyF = r.y + r.h * 0.5, Rf = r.w * 1.4, sp = r.h / 9, nF = P.F / Bt;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 2, r.y + 44, r.w - 4, r.h - 70); ctx.clip();
      ctx.fillStyle = 'rgba(78,168,255,0.12)'; ctx.beginPath(); ctx.arc(cx, cyF + Rf, Rf, 0, 7); ctx.fill();
      const n0 = Math.floor(nF) - 5;
      for (let n = Math.max(0, n0); n < n0 + 12; n++) {
        const off = (n + 0.5 - nF) * sp, near = Math.abs(off) < sp / 2;
        ctx.strokeStyle = near ? COL.h : COL.a2; ctx.lineWidth = near ? 2.6 : 1.3; ctx.beginPath(); ctx.arc(cx, cyF + Rf, Rf + off, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); ctx.stroke();
        g.text(`n = ${n}`, cx + 8, cyF - off - 6, { size: 9, color: near ? COL.h : COL.dim });
      }
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cyF + Rf, Rf, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); ctx.stroke();
      g.text(tr('费米面', 'Fermi surface'), r.x + 12, cyF - 8, { size: 11, color: COL.ef });
      ctx.restore();
      g.text(tr('黄：费米面   紫：朗道管 (n + ½)·2πeB/ħ', 'yellow: Fermi surface   purple: Landau tubes (n + ½)·2πeB/ħ'), r.x + 12, r.y + r.h - 12, { size: 11, color: COL.dim });
      g.text(`B = ${Bt.toFixed(3)} T,  F/B ≈ ${nF.toFixed(1)}`, r.x + 12, r.y + 34, { size: 12, color: COL.ef, bold: true });
      const x2 = lw + 12, ww = w - x2 - 6, hh = Math.round((h - 18) * 0.55);
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [Math.max(0.02 * c, c - 6 * d), c + 6 * d], y: [-1.15, 1.15], xl: '1/B (T⁻¹)', yl: tr('磁化 M（归一）', 'magnetisation M (norm.)'), zeroY: true, title: tr('M 的振荡相位对 1/B 周期重复，周期 Δ(1/B) = 2πe/ħA_ext = 1/F', 'The oscillation phase repeats in 1/B with period Δ(1/B) = 2πe/ħA_ext = 1/F') });
      const lk = (ib) => M.RT(1 / ib, P.T) * Math.sin(2 * Math.PI * P.F * ib - Math.PI / 4);
      Pp.fn(lk, COL.a2, 2, null, 800); Pp.fn((ib) => M.RT(1 / ib, P.T), COL.dim, 1, [4, 3], 200); Pp.dot(1 / Bt, lk(1 / Bt), COL.ef, 6);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: h - hh - 18 }, { x: [0, 20], y: [0, 1.05], xl: 'T (K)', yl: 'R_T = X/sinh X', title: tr('振幅随温度衰减（栗弗席兹–科塞维奇）：由此测出有效质量 m*', 'Amplitude vs T (Lifshitz–Kosevich): yields the effective mass m*') });
      Q.fn((T) => M.RT(P.B, T), COL.a3, 2.2, null, 300); Q.dot(P.T, M.RT(P.B, P.T), COL.ef, 6);
    },
    caption(P, M) {
      return [`昂萨格关系：F = (ħ/2πe)A_ext，F = ${sci(P.F, 3)} T ⇒ 费米面极值截面 A = ${sci(M.A, 3)} m⁻²（等效 k_F = ${sci(M.kF, 3)} m⁻¹）。每当一根朗道管扫过费米面，电子要整体重新分布，自由能与磁化便振荡一次——这就是德哈斯–范阿尔芬效应（1930）。转动样品测量各方向的 F，就能把整个费米面“描”出来；例如铜沿 ⟨111⟩ 的“颈”F ≈ 2.19 kT、“腹”≈ 58.47 kT。要看到振荡需 ħω_c ≳ k_BT 且样品足够纯（ω_cτ ≳ 1），当前热衰减因子 R_T = ${M.RT(P.B, P.T).toFixed(3)}。`,
        `Onsager: F = (ħ/2πe)A_ext; F = ${sci(P.F, 3)} T ⇒ extremal Fermi-surface area A = ${sci(M.A, 3)} m⁻² (equivalent k_F = ${sci(M.kF, 3)} m⁻¹). Each time a Landau tube crosses the Fermi surface the electrons must redistribute, so the free energy and magnetisation oscillate — the de Haas–van Alphen effect (1930). Rotating the sample and measuring F in every direction maps the whole Fermi surface; copper’s ⟨111⟩ “neck” gives F ≈ 2.19 kT and its “belly” ≈ 58.47 kT. Oscillations need ħω_c ≳ k_BT and a clean sample (ω_cτ ≳ 1); the thermal damping now is R_T = ${M.RT(P.B, P.T).toFixed(3)}.`];
    },
  });

  /* ───── fractional_qhe ───── */
  const FR = [[1, 0.09], [2 / 3, 0.035], [3 / 5, 0.018], [4 / 7, 0.009], [3 / 7, 0.009], [2 / 5, 0.018], [1 / 3, 0.04], [2, 0.18], [3, 0.12], [4, 0.08], [2 / 7, 0.01], [1 / 5, 0.012]];
  const plateau = (nu) => { for (const [f, wd] of FR) if (Math.abs(nu - f) < wd) return f; return null; };
  const frac = (x) => { for (let q = 1; q <= 9; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-6) return `${p}/${q}`.replace(/\/1$/, ''); } return x.toFixed(3); };
  L.define('fractional_qhe', {
    params: [{ k: 'b', zh: '磁场 B / B(ν=1)', en: 'Field B / B(ν=1)', min: 0.2, max: 4, step: 0.005, def: 3 }],
    init(S) { S.ph = 0; S.e = []; for (let i = 0; i < 10; i++) S.e.push({ x: S.R(), y: S.R(), a: S.R() * 6 }); },
    step(S, dt) { S.ph += dt; S.e.forEach((e) => { e.a += dt * 2; e.x = (e.x + Math.cos(e.a * 0.3) * dt * 0.02 + 1) % 1; e.y = (e.y + Math.sin(e.a * 0.27) * dt * 0.02 + 1) % 1; }); },
    model(P) { const nu = 1 / P.b, pl = plateau(nu); return { nu, pl, nuEff: nu < 1 && nu !== 0.5 ? nu / (1 - 2 * nu) : null }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.38);
      const nFlux = Math.max(1, Math.round(1 / M.nu));
      const r = g.panel(6, 6, lw, h - 12, tr(`复合费米子：每个电子“吸收”两个磁通量子（ν = ${frac(M.nu)}，每电子 ${(1 / M.nu).toFixed(2)} 个磁通）`, `Composite fermions: each electron binds two flux quanta (ν = ${frac(M.nu)}, ${(1 / M.nu).toFixed(2)} flux per electron)`));
      const bx = r.x + 14, by = r.y + 30, bw = r.w - 28, bh = r.h - 100;
      g.rect(bx, by, bw, bh, 'rgba(120,140,170,0.08)', COL.grid);
      const nf = Math.round(10 / M.nu); const R = U.rng(3);
      for (let k = 0; k < Math.min(nf, 120); k++) { const x = bx + 8 + R() * (bw - 16), y = by + 8 + R() * (bh - 16); g.text('⊗', x, y, { size: 9, color: 'rgba(199,146,234,0.45)', align: 'center' }); }
      S.e.forEach((e) => {
        const x = bx + 14 + e.x * (bw - 28), y = by + 14 + e.y * (bh - 28);
        for (let v = 0; v < 2; v++) { const a = S.ph * 3 + v * Math.PI; ctx.strokeStyle = COL.field; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 9 * Math.cos(a), y + 9 * Math.sin(a), 4, 0, 7); ctx.stroke(); }
        g.electron(x, y, 5);
      });
      g.text(tr('紫色小圈：绑定在电子上的涡旋（2 个磁通量子）', 'Purple rings: vortices (2 flux quanta) bound to each electron'), r.x + 14, r.y + r.h - 56, { size: 11, color: COL.field, maxW: r.w - 24 });
      g.text(M.nu < 1 ? tr(`剩余有效场 B* = B(1 − 2ν)，复合费米子填充 ν* = ${M.nuEff != null ? M.nuEff.toFixed(2) : '∞'}`, `Residual field B* = B(1 − 2ν); composite-fermion filling ν* = ${M.nuEff != null ? M.nuEff.toFixed(2) : '∞'}`) : tr('ν ≥ 1：图中主要显示整数平台', 'ν ≥ 1: chiefly integer plateaus in this plot'), r.x + 14, r.y + r.h - 30, { size: 11, color: COL.ef, maxW: r.w - 24 });
      const x2 = lw + 12, ww = w - x2 - 6;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: h - 12 }, { x: [0.2, 4.2], y: [0, 5.2], xl: 'B / B(ν=1)', yl: 'R_xy (h/e²),  R_xx (arb.)', title: tr('GaAs 二维电子气的霍尔电阻（示意）：平台 R_xy = h/(νe²)，ν 为分数', 'Hall resistance of a GaAs 2DEG (schematic): plateaus R_xy = h/(νe²) at fractional ν') });
      const Rxy = (b) => { const nu = 1 / b, p = plateau(nu); return p ? 1 / p : b; };
      const Rxx = (b) => { const nu = 1 / b; let s = 0; FR.forEach(([f, wd]) => { const d = Math.abs(nu - f); if (d < wd) s = -1; }); if (s < 0) return 0; return 0.35 * (0.3 + 0.7 * Math.abs(Math.sin(Math.PI * 6 * nu))) * (b / 4 + 0.3); };
      Pp.fn(Rxy, COL.a3, 2.4, null, 1500); Pp.fn(Rxx, COL.a4, 1.4, null, 1500); Pp.fn((b) => b, COL.dim, 1, [4, 3]);
      FR.forEach(([f]) => { const b = 1 / f; if (b > 0.2 && b < 4.2) Pp.label(b, 1 / f + 0.22, frac(f), COL.text, { size: 10, align: 'center' }); });
      Pp.vline(2, COL.dim, [2, 3], 'ν = 1/2'); Pp.dot(P.b, Rxy(P.b), COL.ef, 6);
      g.legend(x2 + 60, 40, [[COL.a3, 'R_xy', 'line'], [COL.a4, 'R_xx', 'line'], [COL.dim, tr('经典 R_xy = B/ne', 'classical R_xy = B/ne'), 'dash']], ww - 80);
    },
    caption(P, M) {
      const pl = M.pl;
      return [`ν = ${frac(M.nu)}${pl ? `：处在 R_xy = h/[(${frac(pl)})e²] 平台上，R_xx ≈ 0` : '：位于平台之间'}。1982 年崔琦、施特默和戈萨德在 GaAs/AlGaAs 异质结构中发现 ν = 1/3 的平台；整数量子霍尔效应只需单粒子朗道能级，而分数平台完全来自电子间库仑关联：劳克林波函数描述一个不可压缩量子液体，其准粒子带分数电荷 e/3（已由散粒噪声直接测到）。杰恩的复合费米子图像把每个电子与两个磁通量子绑定，ν = p/(2p ± 1) 的分数平台就对应复合费米子在剩余场 B* 中的整数量子霍尔效应；ν = 1/2 处 B* = 0，形成复合费米子费米海。`,
        `ν = ${frac(M.nu)}${pl ? `: on the R_xy = h/[(${frac(pl)})e²] plateau, R_xx ≈ 0` : ': between plateaus'}. Tsui, Störmer and Gossard reported the ν = 1/3 plateau in a GaAs/AlGaAs heterostructure in 1982. The integer effect needs only single-particle Landau levels, but fractional plateaus come entirely from Coulomb correlations: Laughlin’s wavefunction describes an incompressible quantum liquid whose quasiparticles carry charge e/3 (measured directly via shot noise). Jain’s composite fermions bind two flux quanta to each electron, so the ν = p/(2p ± 1) plateaus are just the integer QHE of composite fermions in the residual field B*; at ν = 1/2, B* = 0 and they form a Fermi sea.`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
