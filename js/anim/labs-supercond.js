/* 格物 SolidLab — labs: superconductivity (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const SCM = {
    hg: { n: 'Hg', Tc: 4.15, lam: 40, xi: 'type I' }, pb: { n: 'Pb', Tc: 7.19, lam: 37 }, nb: { n: 'Nb', Tc: 9.25, lam: 39 },
    mgb2: { n: 'MgB₂', Tc: 39, lam: 140 }, ybco: { n: 'YBa₂Cu₃O₇', Tc: 92, lam: 150 },
  };
  const SC = '#7ee0ff';

  // isolines by marching squares: f(x,y) in panel-local coords
  function contour(g, r, f, levels, col, lw, n) {
    const ctx = g.ctx, nx = n || 90, ny = Math.round(nx * r.h / r.w), dx = r.w / nx, dy = r.h / ny, v = [];
    for (let j = 0; j <= ny; j++) { v.push([]); for (let i = 0; i <= nx; i++) v[j].push(f(r.x + i * dx, r.y + j * dy)); }
    ctx.strokeStyle = col; ctx.lineWidth = lw || 1.4; ctx.beginPath();
    levels.forEach((L0) => {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = v[j][i] - L0, b = v[j][i + 1] - L0, c = v[j + 1][i + 1] - L0, d = v[j + 1][i] - L0;
        if (!isFinite(a + b + c + d)) continue;
        const pts = [], x = r.x + i * dx, y = r.y + j * dy;
        if (a * b < 0) pts.push([x + dx * a / (a - b), y]);
        if (b * c < 0) pts.push([x + dx, y + dy * b / (b - c)]);
        if (c * d < 0) pts.push([x + dx * d / (d - c), y + dy]);
        if (d * a < 0) pts.push([x, y + dy * a / (a - d)]);
        for (let k = 0; k + 1 < pts.length; k += 2) { ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k + 1][0], pts[k + 1][1]); }
      }
    });
    ctx.stroke();
  }
  U.contour = contour;

  // BCS weak-coupling gap Δ(T)/k_BT_c (Δ(0) = 1.764)
  const D0 = 1.764;
  function bcsGap(t) {
    if (t >= 1) return 0; if (t < 0.02) return D0;
    const F = (D) => { let s = 0; const N = 300, xm = 40 * t + 5 * D; for (let i = 0; i < N; i++) { const x = (i + 0.5) * xm / N, E = Math.sqrt(x * x + D * D); s += 1 / (Math.exp(E / t) + 1) / E; } return Math.log(D0 / D) - 2 * s * xm / N; };
    let lo = 1e-6, hi = D0; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; F(m) > 0 ? (lo = m) : (hi = m); } return (lo + hi) / 2;
  }
  U.bcsGap = bcsGap;
  const fermi = (E, T) => 1 / (1 + Math.exp(clamp(E / Math.max(T, 1e-4), -60, 60)));
  const Ns = (E, D, G) => { const z = U.cx.sqrt([E * E - G * G - D * D, 2 * E * G]); return Math.abs(E * z[0] + G * z[1]) / (z[0] * z[0] + z[1] * z[1]) * 1 || 0; };   // Dynes-broadened |Re[(E+iΓ)/√((E+iΓ)²−Δ²)]|

  /* ───── zero_resistance ───── */
  L.define('zero_resistance', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(SCM).map((k) => [k, SCM[k].n, SCM[k].n]), def: 'hg' }],
    params: [{ k: 't', zh: '温度 T/T_c', en: 'Temperature T/T_c', min: 0.3, max: 2, step: 0.005, def: 1.3 }],
    init(S) { S.e = []; for (let i = 0; i < 40; i++) S.e.push({ x: S.R(), y: S.R(), vy: 0, fl: 0 }); S.I = [1, 1]; S.tt = 0; S.hist = []; },
    step(S, dt, P) {
      const sc = P.t < 1; S.tt += dt;
      S.e.forEach((e, i) => {
        if (!sc && S.R() < dt * 3) { e.fl = 0.15; e.vy = (S.R() - 0.5) * 3; }
        e.fl = Math.max(0, e.fl - dt); e.x += dt * (sc ? 0.16 : 0.07 * (e.fl > 0 ? 0 : 1)); if (sc) e.y = S.e[i - (i % 2)].y + (i % 2) * 0.05; else e.y = clamp(e.y + e.vy * dt * 0.1, 0.03, 0.97);
        if (e.x > 1) e.x -= 1;
      });
      S.I[0] *= Math.exp(-dt / 2.5); if (sc) S.I[1] = S.I[1]; else S.I[1] *= Math.exp(-dt / 2.5);
      S.hist.push([S.tt, S.I[0], S.I[1]]); if (S.hist.length > 400) S.hist.shift();
      if (S.tt > 14) { S.tt = 0; S.I = [1, 1]; S.hist = []; }
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, m = SCM[P.m], lw = Math.round(w * 0.42), top = Math.round(h * 0.46), sc = P.t < 1;
      const r = g.panel(6, 6, lw, top, sc ? tr('T < T_c：电子结成库珀对，整体无散射地流动', 'T < T_c: electrons pair up and flow as a whole without scattering') : tr('T > T_c：电子不断被声子和杂质散射（白闪）', 'T > T_c: electrons keep scattering off phonons and impurities (white flash)'));
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) U.ball(ctx, r.x + 20 + i * (r.w - 40) / 8, r.y + 40 + j * (r.h - 60) / 3, 6, '#d9a066', 0.6);
      S.e.forEach((e) => { const x = r.x + 10 + e.x * (r.w - 20), y = r.y + 30 + e.y * (r.h - 46); if (e.fl) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); } g.electron(x, y, 3.5); });
      if (sc) S.e.forEach((e, i) => { if (i % 2 === 0) { const x = r.x + 10 + e.x * (r.w - 20), y = r.y + 30 + e.y * (r.h - 46); ctx.strokeStyle = SC; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y + 0.025 * (r.h - 46), 7, 9, 0, 0, 7); ctx.stroke(); } });
      const Pp = g.plot({ x: 6, y: top + 12, w: lw, h: h - top - 18 }, { x: [0, 14], y: [0, 1.1], xl: tr('时间（示意）', 'time (schematic)'), yl: 'I / I₀', title: tr('环中的电流：正常金属衰减 e^{−tR/L}，超导持续流动', 'Current in a ring: decays as e^{−tR/L} in a normal metal, persists in a superconductor') });
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.h, 2); Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[2]), SC, 2.4, sc ? null : [6, 5]);
      g.legend(Math.round(lw * 0.4), Math.round(top + 12 + (h - top - 18) * 0.42), [[COL.h, tr('正常金属环', 'normal ring'), 'line'], [SC, sc ? tr('超导环（T < T_c）', 'superconducting ring (T < T_c)') : tr('同一环（T > T_c，与正常环重合）', 'same ring (T > T_c, on top of the normal ring)'), sc ? 'line' : 'dash']], Math.round(lw * 0.58));
      const Tmax = m.Tc * 2, T = P.t * m.Tc;
      const R = (TT) => (TT < m.Tc * (1 - 0.004) ? 0 : TT < m.Tc * 1.004 ? (TT - m.Tc * 0.996) / (m.Tc * 0.008) * (0.1 + 0.002 * m.Tc) : 0.1 + (m.Tc > 30 ? 0.9 * (TT / Tmax) : 0.9 * (TT / Tmax) ** 3));
      const Q = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0, Tmax], y: [0, 1.05], xl: 'T (K)', yl: tr('R（归一）', 'R (normalised)'), title: tr(`${m.n}：电阻在 T_c = ${m.Tc} K 处突降为零`, `${m.n}: resistance drops to zero at T_c = ${m.Tc} K`) });
      Q.fn(R, SC, 2.4, null, 800); Q.fn((TT) => 0.1 + (m.Tc > 30 ? 0.9 * (TT / Tmax) : 0.9 * (TT / Tmax) ** 3), COL.dim, 1, [4, 3]);
      Q.vline(m.Tc, COL.ef, [3, 3], 'T_c'); Q.dot(T, R(T), COL.ef, 6);
      Q.label(Tmax * 0.03, 0.18, tr('虚线：普通金属只降到剩余电阻', 'dashed: a normal metal only reaches its residual R'), COL.dim, { size: 10 });
    },
    caption(P) {
      const m = SCM[P.m];
      return [`1911 年昂内斯把汞冷却到 4.2 K，电阻在百分之一开尔文内消失。${m.n} 的 T_c = ${m.Tc} K${m.Tc > 77 ? '（高于液氮温度 77 K，铜氧化物高温超导体，1987）' : ''}。超导环中可观测到持续电流。实验灵敏度给出电阻率的上限。有限温度下，普通金属即使完美纯净也有声子散射；零电阻说明载流子进入了一个全新的宏观量子态。`,
        `In 1911 Kamerlingh Onnes cooled mercury to 4.2 K and saw its resistance vanish within a hundredth of a kelvin. ${m.n} has T_c = ${m.Tc} K${m.Tc > 77 ? ' (above liquid-nitrogen 77 K: a cuprate high-T_c superconductor, 1987)' : ''}. Persistent currents can be observed in superconducting rings. Measurement sensitivity sets an upper bound on the resistivity. At finite temperature even a perfectly pure normal metal has phonon scattering; zero resistance signals a new macroscopic quantum state.`];
    },
  });

  /* ───── meissner ───── */
  L.define('meissner', {
    choices: [{ k: 'kind', zh: '样品', en: 'Sample', opts: [['sc', '超导体', 'Superconductor'], ['pc', '假想的“理想导体”（只是 R = 0）', 'Hypothetical “perfect conductor” (R = 0 only)']], def: 'sc' }],
    resetOn: ['kind'],
    init(S) { S.tt = 0; },
    step(S, dt) { S.tt = (S.tt + dt) % 15; },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, ph = S.tt < 5 ? 0 : S.tt < 10 ? 1 : 2;
      const steps = [tr('① T > T_c 时加磁场', '① Apply B at T > T_c'), tr('② 在磁场中冷却到 T < T_c', '② Cool below T_c in the field'), tr('③ 撤去外磁场', '③ Remove the field')];
      const lw = Math.round(w * 0.62);
      const r = g.panel(6, 6, lw, h - 12, P.kind === 'sc' ? tr('迈斯纳态：冷却后平衡体内 B ≈ 0', 'Meissner state: equilibrium bulk B ≈ 0 after cooling') : tr('理想导体：dB/dt = 0，只是“冻结”原有磁通', 'Perfect conductor: dB/dt = 0, it merely “freezes” existing flux'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, a = Math.min(r.w, r.h) * 0.2;
      const expelled = P.kind === 'sc' ? ph >= 1 : false, applied = ph < 2, trapped = P.kind === 'pc' && ph === 2;
      const psi = (x, y) => { const X = (x - cx) / a, Y = (cy - y) / a, rr = X * X + Y * Y;
        if (!applied && !trapped) return NaN;
        if (expelled) return rr < 1 ? NaN : Y * (1 - 1 / rr);
        if (trapped) return rr < 1 ? Y : Y / rr;           // field frozen inside, dipole return flux outside
        return Y; };
      const lev = []; for (let k = -7; k <= 7; k++) if (k) lev.push(k * 0.45); lev.push(0);
      const inner = { x: r.x + 6, y: r.y + 24, w: r.w - 12, h: r.h - 60 };
      ctx.save(); ctx.beginPath(); ctx.rect(inner.x, inner.y, inner.w, inner.h); ctx.clip();
      contour(g, inner, psi, lev, COL.field, 1.6, 140); ctx.restore();
      const sc = ph >= 1;
      const gr = ctx.createRadialGradient(cx - a * 0.3, cy - a * 0.3, a * 0.1, cx, cy, a); gr.addColorStop(0, sc ? 'rgba(126,224,255,0.45)' : 'rgba(150,160,175,0.35)'); gr.addColorStop(1, sc ? 'rgba(126,224,255,0.15)' : 'rgba(150,160,175,0.12)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, a, 0, 7); ctx.fill(); ctx.strokeStyle = sc ? SC : COL.dim; ctx.lineWidth = 2; ctx.stroke();
      if ((expelled && applied) || trapped) { for (let k = 0; k < 10; k++) { const th = k * Math.PI / 5 + S.tt * 0.8, d = trapped ? 1 : -1; g.arrow(cx + a * 1.06 * Math.cos(th), cy + a * 1.06 * Math.sin(th), cx + a * 1.06 * Math.cos(th + d * 0.25), cy + a * 1.06 * Math.sin(th + d * 0.25), COL.ef, 1.5, 5); } }
      g.text(sc ? 'T < T_c' : 'T > T_c', cx, cy, { align: 'center', bold: true, color: sc ? SC : COL.dim });
      steps.forEach((s, i) => g.text(s, r.x + 14 + i * (r.w - 20) / 3, r.y + r.h - 18, { size: 12, bold: i === ph, color: i === ph ? COL.ef : COL.dim }));
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 1.5], y: [-1.1, 0.1], xl: 'H / H_c', yl: 'M / H_c', title: tr('第一类超导体：M = −H（完全抗磁，χ = −1；设退磁因子 N = 0，即沿场的长柱）', 'Type-I superconductor: M = −H (perfect diamagnet, χ = −1; demagnetising factor N = 0, a long cylinder along H)') });
      Pp.fn((H) => (H < 1 ? -H : 0), SC, 2.4, null, 600); Pp.vline(1, COL.dim, [3, 3], 'H_c');
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 1], y: [0, 1.05], xl: 'T / T_c', yl: 'H_c / H_c(0)', title: tr('临界磁场 H_c(T) ≈ H_c(0)[1 − (T/T_c)²]', 'Critical field H_c(T) ≈ H_c(0)[1 − (T/T_c)²]') });
      Q.fn((t) => 1 - t * t, COL.a3, 2.2); Q.label(0.1, 0.4, tr('超导态', 'superconducting'), SC); Q.label(0.65, 0.85, tr('正常态', 'normal'), COL.dim);
    },
    caption(P) {
      return [P.kind === 'sc' ? '1933 年迈斯纳与奥克森菲尔德发现：超导体在磁场中冷却时会主动把磁通排出去，表面感应出屏蔽电流（金色箭头）。结果与经历无关——超导态是一个真正的热力学相，而不仅仅是 R = 0。完全抗磁产生磁排斥力。稳定悬浮还取决于几何或磁通钉扎。' : '若只是电阻为零，楞次定律只保证内部磁通不变：在场中冷却会把磁通冻结在里面，撤去外场后还留下环流和被困磁通。真实超导体不是这样——对比切回“超导体”。',
        P.kind === 'sc' ? 'In 1933 Meissner and Ochsenfeld found that a superconductor cooled in a field actively expels the flux, with screening currents on its surface (gold arrows). The outcome is history-independent — the superconducting state is a true thermodynamic phase, not merely R = 0. Perfect diamagnetism produces magnetic repulsion. Stable levitation also depends on geometry or flux pinning.' : 'With zero resistance alone, Lenz’s law only keeps the internal flux constant: cooling in a field freezes the flux inside, and removing the field leaves circulating currents and trapped flux. Real superconductors do not do this — switch back to “Superconductor” to compare.'];
    },
  });

  /* ───── london ───── */
  L.define('london', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: [['pb', 'Pb', 'Pb'], ['nb', 'Nb', 'Nb'], ['mgb2', 'MgB₂', 'MgB₂'], ['ybco', 'YBCO', 'YBCO']], def: 'pb' }],
    params: [
      { k: 't', zh: '温度 T/T_c', en: 'Temperature T/T_c', min: 0, max: 0.98, step: 0.01, def: 0.5 },
      { k: 'd', zh: '薄膜厚度 d', en: 'Film thickness d', min: 20, max: 1500, step: 5, def: 600, unit: 'nm' },
    ],
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt; },
    model(P) { const m = SCM[P.m], lam = m.lam / Math.sqrt(1 - P.t ** 4); return { m, lam, B: (x) => Math.cosh(x / lam) / Math.cosh(P.d / 2 / lam), j: (x) => Math.sinh(x / lam) / Math.cosh(P.d / 2 / lam) }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.5);
      const r = g.panel(6, 6, lw, h - 12, tr('超导薄膜（截面）：磁场只渗入表面 ~λ，屏蔽电流也只在这一层流动', 'Superconducting film (cross-section): B penetrates only ~λ, where the screening current flows'));
      const x0 = r.x + 60, x1 = r.x + r.w - 60, y0 = r.y + 40, y1 = r.y + r.h - 40, xs = (x) => (x0 + x1) / 2 + x / (P.d / 2) * (x1 - x0) / 2 * 0.8;
      g.rect(xs(-P.d / 2), y0, xs(P.d / 2) - xs(-P.d / 2), y1 - y0, 'rgba(126,224,255,0.10)', SC);
      for (let i = 0; i < 46; i++) { const x = -P.d / 2 - P.d * 0.12 + i * P.d * 1.24 / 45, inside = Math.abs(x) < P.d / 2, b = inside ? M.B(x) : 1; const px = xs(x); ctx.globalAlpha = 0.15 + 0.85 * b; g.line(px, y0, px, y1, COL.field, 1.4); ctx.globalAlpha = 1; }
      for (let k = 0; k < 9; k++) { const y = y0 + 20 + k * (y1 - y0 - 40) / 8; [-1, 1].forEach((s) => { for (let q = 0; q < 6; q++) { const x = s * (P.d / 2 - (q + 0.5) * Math.min(P.d / 12, M.lam / 2)); const j = M.j(x), px = xs(x); const L0 = 12 * Math.abs(j), off = ((S.ph * 30 * Math.sign(j)) % 18 + 18) % 18; ctx.globalAlpha = Math.min(1, Math.abs(j) * 1.4); g.text(j > 0 ? '⊙' : '⊗', px, y + (off - 9) * 0, { align: 'center', size: 10 + L0 * 0.3, color: COL.ef }); ctx.globalAlpha = 1; } }); }
      g.text(`λ(T) = ${M.lam.toFixed(0)} nm`, r.x + r.w / 2, r.y + r.h - 16, { align: 'center', color: COL.ef, bold: true });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [-P.d * 0.62, P.d * 0.62], y: [0, 1.1], xl: 'x (nm)', yl: 'B/B₀', title: tr('伦敦方程 ∇²B = B/λ² ⇒ B(x) = B₀ cosh(x/λ)/cosh(d/2λ)', 'London: ∇²B = B/λ² ⇒ B(x) = B₀ cosh(x/λ)/cosh(d/2λ)') });
      Pp.fill([-P.d / 2, P.d / 2], [1.1, 1.1], 0, 'rgba(126,224,255,0.08)'); Pp.fn((x) => (Math.abs(x) < P.d / 2 ? M.B(x) : 1), COL.field, 2.4, null, 500);
      Pp.vline(-P.d / 2 + M.lam, COL.dim, [3, 3], 'λ');
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 1], y: [0, 4 * M.m.lam], xl: 'T/T_c', yl: 'λ (nm)', title: tr('λ(T) ≈ λ(0)/√(1 − (T/T_c)⁴)：接近 T_c 时超流电子变少，λ 发散', 'λ(T) ≈ λ(0)/√(1 − (T/T_c)⁴): fewer superfluid electrons near T_c, λ diverges') });
      Q.fn((t) => M.m.lam / Math.sqrt(1 - t ** 4), COL.a3, 2.2, null, 300); Q.dot(P.t, M.lam, COL.ef, 6);
    },
    caption(P, M) {
      return [`伦敦兄弟（1935）假设超流电子满足 ∂j/∂t = (n_s e²/m)E 并且 ∇×j = −(n_s e²/m)B。第二式与麦克斯韦方程联立得 ∇²B = B/λ²，λ = √(m/μ₀n_s e²)——迈斯纳效应变成了方程的直接推论。${M.m.n}：λ(0) ≈ ${M.m.lam} nm，T = ${P.t}T_c 时 λ = ${M.lam.toFixed(0)} nm。${P.d < 2 * M.lam ? '薄膜比 2λ 还薄，磁场显著穿透薄膜。' : ''}`,
        `The London brothers (1935) assumed the superfluid electrons obey ∂j/∂t = (n_s e²/m)E and ∇×j = −(n_s e²/m)B. Combined with Maxwell’s equations the second gives ∇²B = B/λ², λ = √(m/μ₀n_s e²) — the Meissner effect follows directly. ${M.m.n}: λ(0) ≈ ${M.m.lam} nm; at T = ${P.t}T_c, λ = ${M.lam.toFixed(0)} nm. ${P.d < 2 * M.lam ? 'The film is thinner than 2λ, so the field penetrates much of the slab.' : ''}`];
    },
  });

  /* ───── bcs ───── */
  L.define('bcs', {
    params: [{ k: 't', zh: '温度 T/T_c', en: 'Temperature T/T_c', min: 0, max: 1.1, step: 0.01, def: 0.5 }],
    model(P) { const ts = [], ds = []; for (let i = 0; i <= 60; i++) { const t = i / 60; ts.push(t); ds.push(bcsGap(t) / D0); } return { ts, ds, D: bcsGap(P.t) }; },
    init(S) { S.x = 0; },
    step(S, dt) { S.x = (S.x + dt * 0.18) % 1; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.46);
      const r = g.panel(6, 6, w - 12, top, tr('库珀配对机制：电子 1 经过后把正离子拉近，留下的正电荷“尾迹”吸引电子 2（晶格慢、电子快）', 'Pairing mechanism: electron 1 pulls the positive ions together; the lingering positive wake attracts electron 2 (slow lattice, fast electrons)'));
      const cols = 22, rows = 4, x0 = r.x + 20, ww = r.w - 40, yc = r.y + 26 + (r.h - 40) / 2, sp = (r.h - 50) / rows;
      const xe = x0 + S.x * ww, x2e = x0 + ((S.x + 0.8) % 1) * ww;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const xi = x0 + (i + 0.5) * ww / cols, yi = r.y + 40 + j * sp + sp / 2, behind = xe - xi;
        const wake = behind > 0 ? Math.exp(-behind / (ww * 0.18)) * Math.min(1, behind / 20) : 0;
        const dy = (yc - yi) * 0.4 * wake;
        U.ball(ctx, xi, yi + dy, 6, '#d9a066', 0.5 + 0.5 * wake);
      }
      ctx.fillStyle = 'rgba(255,107,107,0.12)'; ctx.beginPath(); ctx.ellipse(xe - ww * 0.12, yc, ww * 0.12, r.h * 0.22, 0, 0, 7); ctx.fill();
      g.electron(xe, yc, 7); g.text('e₁ (k↑)', xe, yc - 16, { align: 'center', size: 11, color: COL.e });
      g.electron(x2e, yc + 8, 7); g.text('e₂ (−k↓)', x2e, yc + 26, { align: 'center', size: 11, color: COL.e });
      const lw = Math.round(w * 0.5);
      const Pp = g.plot({ x: 6, y: top + 12, w: lw, h: h - top - 18 }, { x: [0, 1.1], y: [0, 1.1], xl: 'T/T_c', yl: 'Δ(T)/Δ(0)', title: tr('BCS 能隙方程的解：Δ(0) = 1.764 k_BT_c', 'Solution of the BCS gap equation: Δ(0) = 1.764 k_BT_c') });
      Pp.curve(M.ts, M.ds, SC, 2.4); Pp.dot(P.t, M.D / D0, COL.ef, 6);
      Pp.fn((t) => (t < 1 ? 1.74 * Math.sqrt(1 - t) : NaN), COL.dim, 1, [4, 3]); Pp.label(0.55, 0.15, tr('虚线：T_c 附近 Δ ≈ 3.06k_BT_c√(1−T/T_c)', 'dashed: near T_c, Δ ≈ 3.06k_BT_c√(1−T/T_c)'), COL.dim, { size: 10 });
      const D = Math.max(M.D, 1e-3), Q = g.plot({ x: lw + 12, y: top + 12, w: w - lw - 18, h: h - top - 18 }, { x: [-4, 4], y: [0, 4], xl: 'E − E_F (k_BT_c)', yl: 'N_s(E)/N(0)', title: tr('准粒子态密度 N_s = |E|/√(E² − Δ²)：理想情况下能隙内没有态（图中加了小的 Dynes 展宽）', 'Quasiparticle DOS N_s = |E|/√(E² − Δ²): ideally no states in the gap (small Dynes broadening drawn)') });
      Q.fn((E) => (M.D > 1e-3 ? Ns(E, D, 0.01) : 1), SC, 2.2, null, 800); Q.hline(1, COL.dim, [4, 3], tr('正常态', 'normal'));
      if (M.D > 1e-3) { Q.vline(-D, COL.dim, [2, 2]); Q.vline(D, COL.dim, [2, 2], `±Δ = ±${D.toFixed(2)}`); }
    },
    caption(P, M) {
      return [`费米面附近两个动量、自旋相反的电子（k↑, −k↓）通过交换声子获得净吸引；库珀（1956）证明再弱的吸引都能让它们束缚成对。BCS（1957）把所有电子一起配对成相干基态，单准粒子激发的能隙为 Δ，等粒子数的破对过程需至少 2Δ。当前 T = ${P.t}T_c：Δ = ${M.D.toFixed(3)} k_BT_c。由于配对靠晶格振动，T_c ∝ ω_D ∝ M^{−1/2}——同位素效应（汞，1950）正是声子机制的证据。库珀对尺寸 ξ₀ ≈ ħv_F/πΔ 可达数百纳米，远大于电子间距。以上 Δ(T)、2Δ/k_BT_c ≈ 3.53 和同位素指数 1/2 都是常规弱耦合 BCS 的结果；强耦合（如 Pb、Hg）和非常规超导体会偏离。`,
        `Two electrons near the Fermi surface with opposite momenta and spins (k↑, −k↓) attract via phonon exchange; Cooper (1956) showed that any attraction, however weak, binds them. BCS (1957) paired all electrons into one coherent ground state; a single quasiparticle has gap Δ, while breaking a pair at fixed particle number costs at least 2Δ. At T = ${P.t}T_c: Δ = ${M.D.toFixed(3)} k_BT_c. Because pairing comes from lattice vibrations, T_c ∝ ω_D ∝ M^{−1/2} — the isotope effect (mercury, 1950) is the smoking gun for the phonon mechanism. A Cooper pair’s size ξ₀ ≈ ħv_F/πΔ can be hundreds of nm, far larger than the electron spacing. Δ(T), 2Δ/k_BT_c ≈ 3.53 and the isotope exponent 1/2 above are conventional weak-coupling BCS results; strong-coupling (e.g. Pb, Hg) and unconventional superconductors deviate.`];
    },
  });

  /* ───── sc_tunneling ───── */
  L.define('sc_tunneling', {
    choices: [{ k: 'kind', zh: '结', en: 'Junction', opts: [['nis', 'N–I–S（正常金属/绝缘层/超导）', 'N–I–S (normal/insulator/SC)'], ['sis', 'S–I–S（同种超导体）', 'S–I–S (identical SCs)']], def: 'nis' }],
    params: [
      { k: 'v', zh: '偏压 eV/Δ(0)', en: 'Bias eV/Δ(0)', min: 0, max: 4, step: 0.01, def: 1.5 },
      { k: 't', zh: '温度 T/T_c', en: 'Temperature T/T_c', min: 0.05, max: 0.95, step: 0.01, def: 0.1 },
    ],
    model(P) {
      const Dt = bcsGap(P.t) / D0, T = P.t / D0 * 1, G = 0.02;    // energies in Δ(0); k_BT = t·k_BT_c = t/1.764 Δ(0)
      const NL = (E) => (P.kind === 'nis' ? 1 : Ns(E, Dt, G)), NR = (E) => Ns(E, Dt, G);
      const I = (V) => { let s = 0; const N = 900, a = -6, b = 6 + V, dE = (b - a) / N; for (let i = 0; i < N; i++) { const E = a + (i + 0.5) * dE; s += NL(E - V) * NR(E) * (fermi(E - V, T) - fermi(E, T)); } return s * dE; };
      const vs = [], is = [], gs = []; for (let i = 0; i <= 160; i++) { const V = i * 4 / 160; vs.push(V); is.push(I(V)); }
      for (let i = 0; i < vs.length; i++) gs.push(i === 0 ? (is[1] - is[0]) / (vs[1] - vs[0]) : i === vs.length - 1 ? (is[i] - is[i - 1]) / (vs[i] - vs[i - 1]) : (is[i + 1] - is[i - 1]) / (vs[i + 1] - vs[i - 1]));
      return { Dt, T, NL, NR, vs, is, gs, cur: I(P.v) };
    },
    init(S) { S.p = []; for (let i = 0; i < 16; i++) S.p.push({ x: S.R(), y: S.R() }); },
    step(S, dt, P, M) { const rate = M.cur / Math.max(0.2, P.v || 0.2); S.p.forEach((p) => { p.x += dt * 0.6 * Math.min(1.5, rate); if (p.x > 1) { p.x = 0; p.y = S.R(); } }); },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.46);
      const r = g.panel(6, 6, lw, h - 12, tr('能量图：左电极升高 eV；只有“左边满态”对着“右边空态”才能隧穿', 'Energy picture: the left side is raised by eV; tunnelling needs filled states facing empty ones'));
      const yc = r.y + r.h / 2 + 10, sE = (r.h - 70) / 8, xm = r.x + r.w / 2, gap = 14, sx = 34;
      const side = (sgn, N, shift) => {
        for (let E = -4; E <= 4; E += 0.02) {
          const n = Math.min(3.2, N(E)), y = yc - (E + shift) * sE, filled = E < 0;
          if (y < r.y + 48 || y > r.y + r.h - 8) continue;
          ctx.strokeStyle = filled ? (sgn < 0 ? 'rgba(78,168,255,0.75)' : 'rgba(78,168,255,0.75)') : 'rgba(135,150,168,0.35)';
          ctx.lineWidth = sE * 0.02 + 1.1; ctx.beginPath(); ctx.moveTo(xm + sgn * gap, y); ctx.lineTo(xm + sgn * (gap + n * sx), y); ctx.stroke();
        }
      };
      side(-1, M.NL, P.v); side(1, M.NR, 0);
      g.rect(xm - gap + 2, r.y + 30, 2 * gap - 4, r.h - 60, 'rgba(199,164,107,0.35)');
      g.line(r.x + 8, yc - P.v * sE, xm - gap, yc - P.v * sE, COL.ef, 1.5, [5, 3]); g.line(xm + gap, yc, r.x + r.w - 8, yc, COL.ef, 1.5, [5, 3]);
      g.text('E_F + eV', r.x + 10, yc - P.v * sE - 10, { size: 11, color: COL.ef }); g.text('E_F', r.x + r.w - 12, yc - 10, { size: 11, color: COL.ef, align: 'right' });
      g.text(P.kind === 'nis' ? tr('正常金属', 'normal metal') : tr('超导体', 'superconductor'), xm - gap - 70, r.y + 34, { color: COL.dim, align: 'center' }); g.text(tr('超导体', 'superconductor'), xm + gap + 70, r.y + 34, { color: COL.dim, align: 'center' });
      if (M.cur > 0.02) S.p.forEach((p) => { const E = (p.y - 0.5) * 0.6 + Math.max(M.Dt, 0) + 0.1, y = yc - (E) * sE; g.electron(xm - gap - 30 + p.x * (2 * gap + 60), y, 3.2, 1 - Math.abs(p.x - 0.5)); });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Imax = Math.max(4.4, M.is[M.is.length - 1] * 1.05);
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 4], y: [0, Imax], xl: 'eV / Δ(0)', yl: tr('I（归一）', 'I (norm.)'), title: P.kind === 'nis' ? tr('I–V：|eV| < Δ 时几乎没有电流（贾埃弗 1960）', 'I–V: almost no current for |eV| < Δ (Giaever 1960)') : tr('I–V：在 eV = 2Δ 处电流陡增', 'I–V: a sharp current rise at eV = 2Δ') });
      Pp.fn((V) => V, COL.dim, 1, [4, 3]); Pp.curve(M.vs, M.is, SC, 2.4); Pp.dot(P.v, M.cur, COL.ef, 6);
      Pp.vline(P.kind === 'nis' ? M.Dt : 2 * M.Dt, COL.a3, [3, 3], P.kind === 'nis' ? 'Δ(T)' : '2Δ(T)');
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 4], y: [Math.min(0, 1.05 * Math.min(...M.gs)), Math.max(P.kind === 'nis' ? 3.5 : 8, 1.05 * Math.max(...M.gs))], xl: 'eV / Δ(0)', yl: 'dI/dV', title: P.kind === 'nis' ? tr('微分电导 dI/dV ≈ 超导态密度（被 k_BT 展宽）', 'dI/dV ≈ the superconducting DOS (smeared by k_BT)') : tr('微分电导：2Δ 处的尖峰', 'Differential conductance: peak at 2Δ') });
      Q.curve(M.vs, M.gs, COL.a2, 2.2); Q.hline(1, COL.dim, [4, 3]);
    },
    caption(P, M) {
      return [`${P.kind === 'nis' ? 'N–I–S 结' : 'S–I–S 结'}，T = ${P.t}T_c，Δ(T) = ${M.Dt.toFixed(3)} Δ(0)。电子穿过几纳米的氧化层，隧穿电流 I ∝ ∫N₁(E − eV)N₂(E)[f(E − eV) − f(E)]dE。${P.kind === 'nis' ? '超导一侧费米能附近 ±Δ 内没有态，所以在低温（k_BT ≪ Δ）下偏压小于 Δ/e 几乎不导电（接近 T_c 时热激发的准粒子会带来可观的能隙内电流），dI/dV 直接画出了 BCS 态密度——这是能隙存在最直接的证据。' : '两侧都有能隙，电流在 eV = 2Δ 处突然出现（拆开一个库珀对的代价）。'}`,
        `${P.kind === 'nis' ? 'N–I–S junction' : 'S–I–S junction'}, T = ${P.t}T_c, Δ(T) = ${M.Dt.toFixed(3)} Δ(0). Electrons tunnel through a few-nm oxide: I ∝ ∫N₁(E − eV)N₂(E)[f(E − eV) − f(E)]dE. ${P.kind === 'nis' ? 'The superconductor has no states within ±Δ of E_F, so at low temperature (k_BT ≪ Δ) almost no current flows below Δ/e (near T_c, thermally excited quasiparticles carry appreciable sub-gap current), and dI/dV traces the BCS density of states — the most direct proof of the gap.' : 'Both sides are gapped, so current switches on abruptly at eV = 2Δ (the cost of breaking one Cooper pair).'}`];
    },
  });

  /* ───── flux_quantization ───── */
  L.define('flux_quantization', {
    params: [{ k: 'fa', zh: '冷却时外加磁通 Φ_a/Φ₀', en: 'Applied flux during cooling Φ_a/Φ₀', min: -2.5, max: 2.5, step: 0.01, def: 1.3 }],
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 1.5; },
    model(P) { return { n: Math.round(P.fa) }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42);
      const r = g.panel(6, 6, lw, h - 12, tr('超导环：序参量 ψ = |ψ|e^{iθ}，绕环一周相位 θ 只能增加 2πn', 'Superconducting ring: ψ = |ψ|e^{iθ}; going round, θ can only change by 2πn'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 - 6, R = Math.min(r.w, r.h) * 0.3, n = M.n;
      for (let k = 0; k < 120; k++) { const a = k / 120 * 2 * Math.PI, th = n * a - S.ph * 0; const hue = ((th / (2 * Math.PI)) * 360 % 360 + 360) % 360; ctx.strokeStyle = n ? `hsl(${hue},70%,60%)` : SC; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(cx, cy, R, a, a + 2 * Math.PI / 120 + 0.01); ctx.stroke(); }
      for (let k = 0; k < Math.abs(n) * 3; k++) { const a = (k / (Math.abs(n) * 3)) * 2 * Math.PI, rr = R * 0.45 * Math.sqrt((k % 3 + 0.5) / 3); const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a); ctx.strokeStyle = COL.field; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.stroke(); if (n > 0) { ctx.fillStyle = COL.field; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); } else { g.line(x - 4, y - 4, x + 4, y + 4, COL.field, 1.4); g.line(x - 4, y + 4, x + 4, y - 4, COL.field, 1.4); } }
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + S.ph * 0.4 * Math.sign(n || 0); if (n) g.arrow(cx + (R + 16) * Math.cos(a), cy + (R + 16) * Math.sin(a), cx + (R + 16) * Math.cos(a + 0.22 * Math.sign(n)), cy + (R + 16) * Math.sin(a + 0.22 * Math.sign(n)), COL.ef, 1.5, 5); }
      g.text(tr(`被困磁通 Φ = ${n} Φ₀（相位绕 ${n} 圈，颜色 = 相位）`, `Trapped flux Φ = ${n} Φ₀ (phase winds ${n} times; colour = phase)`), cx, r.y + r.h - 22, { align: 'center', color: COL.ef, bold: true });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [-2.5, 2.5], y: [-2.8, 2.8], xl: 'Φ_a / Φ₀', yl: tr('被困磁通 / Φ₀', 'trapped flux / Φ₀'), zeroY: true, title: tr('冷却后撤场：被困磁通呈台阶，台阶高 h/2e（不是 h/e）', 'Trapped flux after cooling: steps of h/2e (not h/e)') });
      Pp.fn((x) => Math.round(x), SC, 2.4, null, 1000); Pp.fn((x) => 2 * Math.round(x / 2), COL.dim, 1.2, [4, 3], 1000); Pp.fn((x) => x, COL.grid, 1, [2, 3]); Pp.dot(P.fa, n, COL.ef, 6);
      g.legend(x2 + 56, hh - 22, [[SC, tr('实验：Φ₀ = h/2e', 'experiment: Φ₀ = h/2e'), 'line'], [COL.dim, tr('若载流子是单电子：h/e', 'if carriers were single electrons: h/e'), 'dash']], ww - 70);
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [-2.5, 2.5], y: [0, 2.2], xl: 'Φ_a / Φ₀', yl: tr('自由能（任意单位）', 'free energy (arb.)'), title: tr('每个 n 一条抛物线 ∝ (Φ_a − nΦ₀)²：系统选最低的那条', 'One parabola ∝ (Φ_a − nΦ₀)² per n: the ring picks the lowest') });
      for (let k = -3; k <= 3; k++) Q.fn((x) => (x - k) ** 2, k === n ? SC : COL.dim, k === n ? 2.4 : 1, k === n ? null : [3, 3]);
      Q.dot(P.fa, (P.fa - n) ** 2, COL.ef, 6);
    },
    caption(P, M) {
      return [`ψ 必须单值，所以绕环一周相位变化 ∮∇θ·dl = 2πn。在环体深处电流为零，可推出包围的磁通 Φ = n·h/q。1961 年迪弗–费尔班克和多尔–奈鲍尔测得台阶 Φ₀ = h/2e = 2.068×10⁻¹⁵ Wb：q = 2e，直接证明载流子是电子对。外加 ${P.fa}Φ₀ 冷却后，环选择 n = ${M.n}，环流 I ∝ (nΦ₀ − Φ_a) 补足差额。`,
        `ψ must be single-valued, so the phase changes by ∮∇θ·dl = 2πn around the ring. Deep inside the ring the current vanishes, which forces the enclosed flux to Φ = n·h/q. In 1961 Deaver–Fairbank and Doll–Näbauer measured steps of Φ₀ = h/2e = 2.068×10⁻¹⁵ Wb: q = 2e, direct proof that the carriers are pairs. Cooled at ${P.fa}Φ₀, the ring chooses n = ${M.n} and a circulating current I ∝ (nΦ₀ − Φ_a) makes up the difference.`];
    },
  });

  /* ───── josephson ───── */
  L.define('josephson', {
    choices: [{ k: 'dev', zh: '器件', en: 'Device', opts: [['jj', '单个约瑟夫森结', 'Single Josephson junction'], ['squid', '直流 SQUID（两结并联成环）', 'DC SQUID (two junctions in a loop)']], def: 'jj' }],
    params: [
      { k: 'I', zh: '偏置电流 I/I_c', en: 'Bias current I/I_c', min: 0, max: 2.5, step: 0.01, def: 1.2 },
      { k: 'phi', zh: 'SQUID 磁通 Φ/Φ₀', en: 'SQUID flux Φ/Φ₀', min: 0, max: 2, step: 0.01, def: 0.3, hidden: (P) => P.dev !== 'squid' },
    ],
    model(P) { const ic = P.dev === 'squid' ? Math.abs(Math.cos(Math.PI * P.phi)) : 1, V = P.I > ic ? Math.sqrt(P.I * P.I - ic * ic) : 0; return { ic, V }; },
    init(S) { S.p = 0; S.hist = []; S.tt = 0; },
    step(S, dt, P, M) {
      const n = 8, h = dt * 3 / n;   // overdamped RCSJ: (ħ/2eR) dφ/dt = I − I_c sin φ
      for (let i = 0; i < n; i++) S.p += h * (P.I - M.ic * Math.sin(S.p));
      S.tt += dt; S.hist.push([S.tt, P.I - M.ic * Math.sin(S.p)]); if (S.hist.length > 360) S.hist.shift();
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.48);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [-2, 16], y: [Math.min(-2, -P.I * 16) - 1.5, 4], xl: tr('相位差 φ (rad)', 'phase difference φ (rad)'), yl: 'U(φ)/E_J', title: tr('倾斜搓衣板势 U = −E_J cos φ − (ħI/2e)φ：φ 像一个在其中滚动的小球', 'Tilted washboard U = −E_J cos φ − (ħI/2e)φ: φ rolls like a ball') });
      const U0 = (x) => -M.ic * Math.cos(x) - P.I * x;
      Pp.fn(U0, COL.a2, 2.2, null, 600);
      const ph = ((S.p + 2) % (4 * Math.PI)) - 2;   // wrap by whole Josephson periods
      Pp.dot(ph, U0(ph), COL.ef, 9);
      Pp.label(0, 3.4, M.V > 0 ? tr('I > I_c：小球一路滚下 → 相位持续增加 → 出现电压', 'I > I_c: the ball rolls on → phase keeps growing → voltage') : tr('I < I_c：小球停在谷底 → 超流，无电压', 'I < I_c: the ball sits in a well → supercurrent, no voltage'), COL.text, { size: 11 });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      if (P.dev === 'jj') {
        const Q = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [Math.max(0, S.tt - 12), Math.max(12, S.tt)], y: [-0.2, 3.6], xl: tr('时间', 'time'), yl: 'V(t) / I_cR', title: tr('恒流偏置：电压以 f = 2e⟨V⟩/h 振荡', 'Current bias: voltage oscillates at f = 2e⟨V⟩/h') });
        Q.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.ef, 1.8); Q.hline(M.V, COL.a1, [4, 3], tr(`平均 ⟨V⟩ = ${M.V.toFixed(2)}`, `mean ⟨V⟩ = ${M.V.toFixed(2)}`));
      } else {
        const Q = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 2], y: [0, 1.1], xl: 'Φ / Φ₀', yl: 'I_c(Φ) / 2I_c', title: tr('SQUID 临界电流 I_c(Φ) = 2I_c|cos(πΦ/Φ₀)|：每个磁通量子一个周期', 'SQUID critical current 2I_c|cos(πΦ/Φ₀)|: one period per flux quantum') });
        Q.fn((x) => Math.abs(Math.cos(Math.PI * x)), SC, 2.4, null, 400); Q.dot(P.phi, M.ic, COL.ef, 6);
      }
      const R = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 2.5], y: [0, 2.5], xl: 'I / I_c', yl: '⟨V⟩ / I_cR', title: tr('I–V（过阻尼 RCSJ）：V = R√(I² − I_c²)', 'I–V (overdamped RCSJ): V = R√(I² − I_c²)') });
      R.fn((I) => (I > M.ic ? Math.sqrt(I * I - M.ic * M.ic) : 0), COL.a3, 2.4, null, 400); R.fn((I) => I, COL.dim, 1, [4, 3]); R.dot(P.I, M.V, COL.ef, 6);
    },
    caption(P, M) {
      return [`约瑟夫森（1962）预言：两块超导体隔着 ~1 nm 绝缘层时，库珀对可以相干隧穿，超流 I = I_c sin φ 由两侧相位差 φ 决定（直流效应）；若结两端有电压，dφ/dt = 2eV/ħ，电流以 f = (2e/h)V ≈ 483.6 MHz × (V/μV) 振荡（交流效应）——约瑟夫森电压标准用它实现伏特。${P.dev === 'squid' ? `SQUID 把两个结并联：穿过环的磁通改变两结相位差，临界电流以 Φ₀ = 2×10⁻¹⁵ Wb 为周期调制，最灵敏的器件磁通噪声可低至约 10⁻⁶Φ₀/√Hz（具体取决于器件），用于脑磁图和超导量子比特读出。当前 I_c(Φ) = ${M.ic.toFixed(2)}×2I_c。` : ''}`,
        `Josephson (1962) predicted that Cooper pairs tunnel coherently through a ~1 nm barrier between two superconductors: a supercurrent I = I_c sin φ set by the phase difference φ (DC effect); with a voltage across the junction, dφ/dt = 2eV/ħ and the current oscillates at f = (2e/h)V ≈ 483.6 MHz × (V/μV) (AC effect) — Josephson voltage standards use this relation to realise the volt. ${P.dev === 'squid' ? `A SQUID puts two junctions in a loop: flux through the loop shifts their phases, so the critical current is modulated with period Φ₀ = 2×10⁻¹⁵ Wb; the best devices reach flux noise of about 10⁻⁶Φ₀/√Hz (device-dependent), and SQUIDs are used in magnetoencephalography and qubit readout. Now I_c(Φ) = ${M.ic.toFixed(2)}×2I_c.` : ''}`];
    },
  });

  /* ───── type_ii ───── */
  // Modified Bessel K0 (Abramowitz & Stegun 9.8.5–9.8.6, |ε| < 2e-7).
  const besselK0 = (x) => {
    if (x <= 2) {
      const t = (x / 3.75) ** 2, y = x * x / 4;
      const i0 = 1 + t * (3.5156229 + t * (3.0899424 + t * (1.2067492 + t * (0.2659732 + t * (0.0360768 + t * 0.0045813)))));
      return -Math.log(x / 2) * i0 + (-0.57721566 + y * (0.42278420 + y * (0.23069756 + y * (0.03488590 + y * (0.00262698 + y * (0.00010750 + y * 0.0000074))))));
    }
    const y = 2 / x;
    return Math.exp(-x) / Math.sqrt(x) * (1.25331414 + y * (-0.07832358 + y * (0.02189568 + y * (-0.01062446 + y * (0.00587872 + y * (-0.00251540 + y * 0.00053208))))));
  };
  // Lower critical field from Brandt's fit to the exact GL solution, PRB 68, 054506 (2003):
  // Hc1/Hc = (ln κ + α(κ))/(√2 κ), α = 0.49693 + exp(−0.41477 − 0.775 ln κ − 0.1303 ln²κ).
  // It tends to London's ln κ + 0.497 at κ ≫ 1 and gives Hc1 = Hc2 = Hc at κ = 1/√2.
  const hc1GL = (k) => { const l = Math.log(k); return Math.min(1, (l + 0.49693 + Math.exp(-0.41477 - 0.775 * l - 0.1303 * l * l)) / (Math.SQRT2 * k)); };
  // London field of one vortex with the core cut off at ρ = √(r² + 2ξ²) (Clem-type), in units Φ0/(2πλ²).
  const vortexB = (r, lam) => besselK0(Math.sqrt(r * r + 2) / lam) / besselK0(Math.SQRT2 / lam);
  L.define('type_ii', {
    params: [
      { k: 'b', zh: '磁感应强度 B/(μ₀H_c2)', en: 'Induction B/(μ₀H_c2)', min: 0.02, max: 0.9, step: 0.005, def: 0.12 },
      { k: 'kap', zh: 'GL 参数 κ = λ/ξ', en: 'GL parameter κ = λ/ξ', min: 0.3, max: 10, step: 0.05, def: 3 },
    ],
    choices: [{ k: 'pin', zh: '加电流时', en: 'With a transport current', opts: [['pin', '涡旋被钉扎（零电阻）', 'Vortices pinned (zero resistance)'], ['flow', '涡旋流动（耗散）', 'Vortex flow (dissipative)']], def: 'pin' }],
    init(S) { S.off = 0; },
    step(S, dt, P) { if (P.pin === 'flow') S.off += dt * 2.5; },
    model(P) { const a = Math.sqrt(4 * Math.PI / (Math.sqrt(3) * P.b)); return { a, typeII: P.kap > 1 / Math.SQRT2 }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.56);
      const r = g.panel(6, 6, lw, h - 12, M.typeII ? tr('阿布里科索夫涡旋格子：每根涡旋带一个磁通量子 Φ₀（亮 = 磁场，暗芯 = |ψ|→0）', 'Abrikosov vortex lattice: each vortex carries one flux quantum Φ₀ (bright = field, dark core = |ψ|→0)') : tr('κ < 1/√2：第一类，不形成涡旋格子（中间态为宏观正常畴）', 'κ < 1/√2: type I, no vortex lattice (intermediate state has macroscopic normal domains)'));
      const W = 30, sc = (r.w - 16) / W, Hh = (r.h - 40) / sc, ox = r.x + 8, oy = r.y + 26, a = M.a;
      const vs = []; const a1 = [a, 0], a2 = [a / 2, a * Math.sqrt(3) / 2];
      for (let i = -3; i < W / a + 4; i++) for (let j = -3; j < Hh / (a * 0.866) + 3; j++) { const x = i * a1[0] + j * a2[0] + (S.off % a), y = j * a2[1]; const xx = ((x % (W + a)) + W + a) % (W + a) - a / 2; vs.push([xx, y]); }
      if (M.typeII) {
        // Field = superposed London vortices (K0 with core cut-off), cut at 5λ. When a ≪ λ the vortex
        // fields overlap and B is almost uniform; the colour scale is stretched between the local min
        // and max of B, and the caption prints the true modulation depth.
        const N = 5, lam = P.kap, cut2 = (5 * lam) ** 2;
        const cells = [];
        let bmin = Infinity, bmax = -Infinity;
        for (let py = 0; py < r.h - 40; py += N) for (let px = 0; px < r.w - 16; px += N) {
          const X = px / sc, Y = py / sc; let psi = 1, B = 0;
          for (const v of vs) { const d2 = (X - v[0]) ** 2 + (Y - v[1]) ** 2; if (d2 < 36) psi *= Math.tanh(Math.sqrt(d2) / Math.SQRT2) ** 2; if (d2 < cut2) B += vortexB(Math.sqrt(d2), lam); }
          cells.push([px, py, psi, B]);
          if (px > a * sc && px < r.w - 16 - a * sc && py > a * sc && py < r.h - 40 - a * sc) { bmin = Math.min(bmin, B); bmax = Math.max(bmax, B); }
        }
        if (!(bmax > bmin)) { bmin = 0; bmax = 1; }
        for (const [px, py, psi, B] of cells) {
          const bb = clamp((B - bmin) / (bmax - bmin), 0, 1);
          ctx.fillStyle = `rgb(${Math.round(30 + 200 * bb * (1 - psi * 0.3))},${Math.round(40 + 120 * psi + 60 * bb)},${Math.round(70 + 150 * psi)})`;
          ctx.fillRect(ox + px, oy + py, N + 0.5, N + 0.5);
        }
        S.mod = (bmax - bmin) / bmax;
        g.text(`a = ${a.toFixed(1)} ξ   λ = ${P.kap} ξ   ${tr('B 起伏', 'B ripple')} ${(100 * S.mod).toFixed(S.mod < 0.1 ? 1 : 0)}%`, r.x + 14, r.y + r.h - 12, { color: COL.ef, size: 11 });
        if (P.pin === 'flow') { g.arrow(r.x + r.w - 140, r.y + r.h - 12, r.x + r.w - 60, r.y + r.h - 12, COL.ef, 2); g.text(tr('洛伦兹力 J×Φ₀', 'Lorentz force J×Φ₀'), r.x + r.w - 150, r.y + r.h - 12, { align: 'right', size: 11, color: COL.ef }); }
      } else {
        for (let k = 0; k < 7; k++) { ctx.fillStyle = 'rgba(199,146,234,0.35)'; ctx.fillRect(ox + 20 + k * (r.w - 40) / 7, oy + 10, (r.w - 40) / 7 * P.b * 1.6, r.h - 60); }
      }
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Hc = 1, k = Math.max(P.kap, 0.3), Hc2 = Math.SQRT2 * k * Hc, Hc1 = M.typeII ? Hc * hc1GL(k) : Hc;
      const mag = (H) => { if (!M.typeII) return H < Hc ? -H : 0; if (H < Hc1) return -H; if (H > Hc2) return 0; const u = Math.log(Hc2 / H) / Math.log(Hc2 / Hc1); return -Hc1 * u ** 1.6; };
      const Hmax = Math.max(1.5, Hc2 * 1.15);
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, Hmax], y: [-1.05 * Math.max(Hc1, 0.3), 0.05], xl: 'H / H_c', yl: 'M / H_c', title: tr('磁化曲线（示意）：H_c1 以上涡旋进入，H_c2 处超导消失', 'Magnetisation (schematic): vortices enter above H_c1, SC dies at H_c2') });
      Pp.fn(mag, SC, 2.4, null, 500); if (M.typeII) { Pp.vline(Hc1, COL.dim, [3, 3], 'H_c1'); Pp.vline(Hc2, COL.dim, [3, 3], 'H_c2');  } else Pp.vline(Hc, COL.dim, [3, 3], 'H_c');
      const Q = g.plot({ x: x2, y: hh + 12, w: ww, h: hh }, { x: [0, 8], y: [0, 1.15], xl: 'r / ξ', yl: tr('单根涡旋截面', 'single-vortex profile'), title: tr('|ψ|² 在 ξ 内恢复，磁场在 λ 内衰减', '|ψ|² recovers within ξ; B decays within λ') });
      Q.fn((x) => Math.tanh(x / Math.SQRT2) ** 2, SC, 2.2); Q.fn((x) => vortexB(x, P.kap), COL.field, 2.2, [5, 3]);
      g.legend(x2 + 60, h - 40, [[SC, '|ψ|²', 'line'], [COL.field, 'B(r)', 'dash']], ww - 70);
    },
    caption(P, M) {
      return [`金兹堡–朗道参数 κ = λ/ξ = ${P.kap}${M.typeII ? ' > 1/√2：第二类超导体。正常/超导界面能为负，磁通宁可分裂成最小单位 Φ₀ 的涡旋线穿过样品，排成三角格子（阿布里科索夫 1957）。' : ' < 1/√2：第一类，界面能为正，磁通要么全被排出、要么整块变正常。'}${M.typeII ? `混合态内 B/(μ₀H_c2) = ${P.b} 时，涡旋间距 a = ${M.a.toFixed(1)}ξ，a ∝ B^{−1/2}。每根涡旋的磁场按伦敦解 K₀(r/λ) 衰减（芯部在 ξ 处截断）；a 比 λ 小得多时各涡旋磁场重叠，B 几乎均匀，图中颜色按局部最小、最大值拉伸。H_c1/H_c = ${hc1GL(P.kap).toFixed(3)}，取 Brandt（2003）对 GL 精确解的拟合，在 κ = 1/√2 处与 H_c2 = H_c 重合；H_c2/H_c = √2κ = ${(Math.SQRT2 * P.kap).toFixed(2)}。磁化曲线的形状是示意。` : ''}${!M.typeII ? '' : P.pin === 'flow' ? '电流的洛伦兹力推动涡旋运动，产生电场和耗散——超导体“失去”零电阻。' : '缺陷把涡旋钉住，电流才能无损流过；钉扎对于 NbTi 和 Nb₃Sn 等实用超导磁体很重要。'}`,
        `Ginzburg–Landau parameter κ = λ/ξ = ${P.kap}${M.typeII ? ' > 1/√2: a type-II superconductor. The normal/SC interface energy is negative, so flux splits into vortex lines of one quantum Φ₀ each, forming a triangular lattice (Abrikosov 1957).' : ' < 1/√2: type I; the interface energy is positive, so flux is either fully expelled or the whole region turns normal.'} ${M.typeII ? ` In the mixed state at B/(μ₀H_c2) = ${P.b}, the vortex spacing is a = ${M.a.toFixed(1)}ξ, with a ∝ B^{−1/2}. Each vortex field decays as the London solution K₀(r/λ), cut off at the core size ξ; when a ≪ λ the vortex fields overlap and B is almost uniform, so the colours are stretched between the local minimum and maximum. H_c1/H_c = ${hc1GL(P.kap).toFixed(3)} from Brandt's (2003) fit to the exact GL solution, which meets H_c2 = H_c at κ = 1/√2; H_c2/H_c = √2κ = ${(Math.SQRT2 * P.kap).toFixed(2)}. The magnetisation curve's shape is schematic. ` : ''}${!M.typeII ? '' : P.pin === 'flow' ? 'The Lorentz force from the current drives the vortices, creating an electric field and dissipation — the superconductor “loses” zero resistance.' : 'Defects pin the vortices so current can flow losslessly; Pinning matters in practical NbTi and Nb₃Sn magnets.'}`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
