/* 格物 SolidLab — ported from 能带 BandLab — labs ported from 芯理 DeviceLab: semiconductor fundamentals (Claude). Physics via SolidX (js/anim/physx.js → SolidPhys). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, eng, clamp, tr } = U;
  const X = () => root.SolidX;
  const KT = (T) => 8.617333e-5 * T;

  /* ───── carrier_stats: DOS × Fermi function ───── */
  L.define('fermi_dirac', {
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 50, max: 700, step: 5, def: 300, unit: 'K' },
      { k: 'ef', zh: '费米能级 E_F − Eᵢ', en: 'Fermi level E_F − Eᵢ', min: -0.62, max: 0.62, step: 0.005, def: 0.2, unit: 'eV', fmt: (v) => v.toFixed(3) },
    ],
    model(P) {
      const Eg = X().Eg('si', P.T), ni = X().ni('si', P.T), Nc = X().Nc('si', P.T), Nv = X().Nv('si', P.T);
      const kT = KT(P.T);
      const Ei = Eg / 2 + 0.5 * kT * Math.log(Nv / Nc);                 // true intrinsic level (slightly below midgap in Si)
      const niI = Math.sqrt(Nc * Nv) * Math.exp(-Eg / (2 * kT));         // nᵢ consistent with the N꜀, Nᵥ, E_g used here
      const EF = Ei + P.ef;
      const nB = Nc * Math.exp(-(Eg - EF) / kT), pB = Nv * Math.exp(-EF / kT);
      const F12 = root.SolidPhys.stats.F12;
      const n = Nc * F12((EF - Eg) / kT), p = Nv * F12(-EF / kT);
      return { Eg, ni, niI, Ei, Nc, Nv, EF, kT, n, p, nB, pB };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, pw = Math.round(w * 0.62);
      const r = g.panel(6, 6, pw - 8, h - 12, tr('态密度 × 占据概率 = 载流子分布', 'Density of states × occupation = carrier distribution'));
      const yE = (E) => r.y + r.h - 24 - ((E + 0.45) / (M.Eg + 0.9)) * (r.h - 50);
      const ax = r.x + 70, f0 = r.x + 230, gx = r.x + 280, gw = r.w - 300;
      // energy axis and bands
      g.line(ax, yE(-0.45), ax, yE(M.Eg + 0.45));
      g.rect(ax - 50, yE(M.Eg + 0.45), 50, yE(M.Eg) - yE(M.Eg + 0.45), 'rgba(95,179,255,0.18)');
      g.rect(ax - 50, yE(0), 50, yE(-0.45) - yE(0), 'rgba(255,123,114,0.18)');
      g.text('E꜀', ax - 56, yE(M.Eg), { color: COL.ec, align: 'right' }); g.text('Eᵥ', ax - 56, yE(0), { color: COL.ev, align: 'right' });
      g.line(ax - 50, yE(M.EF), r.x + r.w - 10, yE(M.EF), COL.ef, 1.4, [6, 4]); g.text('E_F', r.x + r.w - 12, yE(M.EF) - 9, { color: COL.ef, align: 'right' });
      g.line(ax - 50, yE(M.Ei), ax, yE(M.Ei), COL.ei, 1, [2, 3]); g.text('Eᵢ', ax - 56, yE(M.Ei) + 1, { color: COL.ei, align: 'right', size: 10 });
      // Fermi function
      g.text('f(E)', (ax + f0) / 2, r.y + 26, { color: COL.ef, align: 'center' });
      g.ctx.strokeStyle = COL.ef; g.ctx.lineWidth = 2; g.ctx.beginPath();
      for (let i = 0; i <= 200; i++) { const E = -0.45 + (M.Eg + 0.9) * i / 200, f = 1 / (1 + Math.exp((E - M.EF) / M.kT)); const x = ax + 8 + f * (f0 - ax - 16); i ? g.ctx.lineTo(x, yE(E)) : g.ctx.moveTo(x, yE(E)); }
      g.ctx.stroke(); g.text('0', ax + 8, r.y + r.h - 12, { size: 10, color: COL.dim, align: 'center' }); g.text('1', f0 - 8, r.y + r.h - 12, { size: 10, color: COL.dim, align: 'center' });
      g.line(f0 - 8, yE(-0.45), f0 - 8, yE(M.Eg + 0.45), COL.grid, 1, [2, 3]);
      // DOS and carrier densities (normalised for display)
      g.text('g(E)  ·  n(E) = g꜀f  ·  p(E) = gᵥ(1−f)', gx + gw / 2, r.y + 26, { color: COL.dim, align: 'center', size: 11 });
      const sc = gw / 0.55;
      const drawDOS = (sign) => {
        g.ctx.strokeStyle = sign > 0 ? COL.ec : COL.ev; g.ctx.lineWidth = 1.4; g.ctx.beginPath();
        for (let i = 0; i <= 80; i++) { const d = 0.45 * i / 80, E = sign > 0 ? M.Eg + d : -d; const x = gx + Math.sqrt(d) * sc * 0.6; i ? g.ctx.lineTo(x, yE(E)) : g.ctx.moveTo(x, yE(E)); }
        g.ctx.stroke();
        // occupied part, amplified so it is visible
        let mx = 0; const vals = [];
        for (let i = 0; i <= 120; i++) { const d = 0.45 * i / 120, E = sign > 0 ? M.Eg + d : -d, vacancyOrOccupation = 1 / (1 + Math.exp(sign * (E - M.EF) / M.kT)); const occ = Math.sqrt(d) * vacancyOrOccupation; vals.push([E, occ]); mx = Math.max(mx, occ); }
        const amp = mx > 0 ? 0.7 / mx : 1;
        g.ctx.fillStyle = sign > 0 ? 'rgba(78,168,255,0.55)' : 'rgba(255,107,107,0.55)'; g.ctx.beginPath(); g.ctx.moveTo(gx, yE(vals[0][0]));
        vals.forEach(([E, o]) => g.ctx.lineTo(gx + o * amp * sc * 0.6, yE(E))); g.ctx.lineTo(gx, yE(vals[vals.length - 1][0])); g.ctx.fill();
        g.text(tr('×', '×') + sci(amp, 1) + tr(' 放大', ' magnified'), gx + gw - 4, yE(sign > 0 ? M.Eg + 0.3 : -0.3), { size: 10, color: COL.dim, align: 'right' });
      };
      drawDOS(1); drawDOS(-1);
      g.text(tr('载流子圆点数量为示意', 'Carrier dot counts are schematic'), gx + gw / 2, r.y + r.h - 12, { align: 'center', size: 10, color: COL.dim });
      // thermal jiggle of a few carriers
      for (let i = 0; i < 10; i++) { const R = Math.sin(i * 12.9898 + S.t * (0.7 + i * 0.05)); const d = M.kT * (1 + Math.abs(R) * 2); g.electron(gx + 30 + i * 18, yE(M.Eg + d), 3, 0.8); g.hole(gx + 40 + i * 18, yE(-d), 3, 0.8); }
      // readouts
      const rx = pw + 4, rw = w - pw - 10;
      const rp = g.panel(rx, 6, rw, h - 12, tr('计算结果（Si）', 'Results (Si)'));
      const L1 = [
        ['E_g(T)', M.Eg.toFixed(3) + ' eV'], ['kT', (M.kT * 1000).toFixed(1) + ' meV'],
        ['N꜀', sci(M.Nc) + ' cm⁻³'], ['Nᵥ', sci(M.Nv) + ' cm⁻³'], ['nᵢ = √(N꜀Nᵥ)e^(−E_g/2kT)', sci(M.niI) + ' cm⁻³'], [tr('nᵢ（实验校准）', 'nᵢ (calibrated)'), sci(M.ni) + ' cm⁻³'],
        ['n (FD)', sci(M.n) + ' cm⁻³'], ['p (FD)', sci(M.p) + ' cm⁻³'],
        ['n (Boltzmann)', sci(M.nB) + ' cm⁻³'], ['n·p / nᵢ²', (M.n * M.p / (M.niI * M.niI)).toPrecision(3)],
      ];
      L1.forEach(([a, b], i) => { g.text(a, rp.x + 12, rp.y + 36 + i * 24, { color: COL.dim }); g.text(b, rp.x + rp.w - 12, rp.y + 36 + i * 24, { align: 'right' }); });
      const deg = Math.abs(M.n - M.nB) / M.n > 0.05 || Math.abs(M.p - M.pB) / M.p > 0.05;
      g.text(deg ? tr('简并修正：玻尔兹曼误差 > 5%', 'Degeneracy correction: Boltzmann error > 5%') : tr('✓ 非简并：玻尔兹曼近似成立', '✓ non-degenerate: Boltzmann holds'),
        rp.x + 12, rp.y + rp.h - 22, { size: 11, color: deg ? COL.h : COL.a1 });
    },
    caption(P, M) {
      return [`E_F 每上移 kT（${(M.kT * 1000).toFixed(0)} meV），n 增大 e 倍、p 减小 e 倍，乘积 np = nᵢ² 保持不变（质量作用定律，非简并时成立）。`,
        `Raising E_F by kT (${(M.kT * 1000).toFixed(0)} meV) multiplies n by e and divides p by e; the product np = nᵢ² stays fixed (mass-action law, non-degenerate case).`];
    },
  });

  /* ───── continuity: steady-state diffusion length & Haynes–Shockley ───── */
  const continuityBirthRate = 140;
  function resetContinuity(S, P, M) {
    const steady = P.mode === 'steady', count = steady ? Math.round(continuityBirthRate / 0.6) : 400;
    S.ps = []; S.time = 0; S.born = 0;
    for (let i = 0; i < count; i++) {
      const x = steady ? -M.Ldown * Math.log1p(-S.R()) : 0.2 + U.gauss(S.R) * 0.004;
      S.ps.push({ x, y: S.R() });
    }
  }

  /* ───── hall_effect ───── */
  L.define('hall_effect', {
    params: [
      { k: 'B', zh: '磁场 B', en: 'Field B', min: 0, max: 1, step: 0.01, def: 0.5, unit: 'T' },
      { k: 'I', zh: '电流 I', en: 'Current I', min: 0.1, max: 10, step: 0.1, def: 1, unit: 'mA' },
      { k: 'n', zh: '载流子浓度', en: 'Carrier density', min: 1e14, max: 1e18, def: 1e15, unit: 'cm⁻³', log: true },
    ],
    choices: [{ k: 'type', zh: '样品', en: 'Sample', opts: [['n', 'n 型', 'n-type'], ['p', 'p 型', 'p-type']] }],
    resetOn: ['type', 'B', 'I', 'n'],
    model(P) { const t = 0.05; /* cm thick */ return { VH: X().hall({ I: P.I * 1e-3, B: P.B, t, n: P.n, type: P.type }), t }; },
    init(S) { S.ps = []; S.build = 0; for (let i = 0; i < 46; i++) S.ps.push({ x: S.R(), y: 0.15 + S.R() * 0.7 }); },
    step(S, dt, P) {
      S.build = Math.min(1, S.build + dt * 0.35);
      const sgn = P.type === 'n' ? -1 : 1;               // carrier charge sign
      const vx = 0.12 * sgn * -1 * (P.type === 'n' ? 1 : -1); // electrons flow opposite to I (I to +x)
      const vxc = P.type === 'n' ? -0.12 : 0.12;
      void vx;
      S.ps.forEach((p) => {
        p.x += vxc * dt; if (p.x < 0) p.x += 1; if (p.x > 1) p.x -= 1;
        // Lorentz F = q v × B (B out of screen, +z). For both types force is toward −y (top in screen coords y-up?) → choose screen-up = +y
        const lorentz = 0.5 * P.B * (1 - S.build);         // decays as Hall field builds
        p.y += -lorentz * dt * 0.6 + (S.R() - 0.5) * 0.02;
        p.y = clamp(p.y, 0.04, 0.96);
      });
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.62);
      const r = g.panel(6, 6, lw - 8, h - 12, tr('霍尔条：电流 I 沿 +x，磁场 B 垂直纸面向外 (⊙)', 'Hall bar: current I along +x, B out of the page (⊙)'));
      const bx = r.x + 50, by = r.y + 70, bw = r.w - 100, bh = r.h - 170;
      g.rect(bx, by, bw, bh, '#1b2430', '#5a6a80');
      if (P.B > 0) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const cx = bx + 30 + i * (bw - 60) / 5, cy = by + 20 + j * (bh - 40) / 2; g.ctx.strokeStyle = 'rgba(199,146,234,0.25)'; g.ctx.beginPath(); g.ctx.arc(cx, cy, 6, 0, 7); g.ctx.stroke(); g.ctx.fillStyle = 'rgba(199,146,234,0.35)'; g.ctx.beginPath(); g.ctx.arc(cx, cy, 1.8, 0, 7); g.ctx.fill(); }
      S.ps.forEach((p) => { const x = bx + p.x * bw, y = by + bh - p.y * bh; P.type === 'n' ? g.electron(x, y, 4) : g.hole(x, y, 4); });
      g.arrow(bx - 40, by + bh / 2, bx - 6, by + bh / 2, COL.ef, 2); g.text('I', bx - 44, by + bh / 2 - 12, { color: COL.ef });
      // accumulated charge on edges
      // F = qv × B with I ∥ +x, B ∥ +z pushes BOTH carrier types toward −y (the bottom edge): n-type bottom becomes −, p-type bottom +
      const q = P.B > 0 ? S.build : 0;
      const botSign = P.type === 'n' ? '−' : '+', topSign = P.type === 'n' ? '+' : '−';
      const cTop = topSign === '−' ? COL.e : COL.h, cBot = botSign === '−' ? COL.e : COL.h;
      for (let i = 0; i < Math.round(q * 10); i++) { g.text(topSign, bx + 20 + i * (bw - 40) / 9, by - 10, { color: cTop, size: 15, align: 'center', bold: true }); g.text(botSign, bx + 20 + i * (bw - 40) / 9, by + bh + 12, { color: cBot, size: 15, align: 'center', bold: true }); }
      g.text(tr('洛伦兹力 F = qv × B 把两种载流子都推向同一侧', 'Lorentz force F = qv × B pushes both carrier types to the same side'), r.x + r.w / 2, by + bh + 40, { size: 11, color: COL.dim, align: 'center' });
      g.text(tr('→ 霍尔电压符号直接告诉你多子是电子还是空穴', '→ the sign of V_H tells you whether carriers are electrons or holes'), r.x + r.w / 2, by + bh + 58, { size: 11, color: COL.dim, align: 'center' });
      // voltmeter
      const vm = M.VH * q;
      g.text(tr(`电压表 V_H(t) = ${(vm * 1000).toFixed(2)} mV`, `meter V_H(t) = ${(vm * 1000).toFixed(2)} mV`), r.x + r.w / 2, r.y + 40, { size: 16, align: 'center', color: P.B > 0 ? (vm < 0 ? COL.e : COL.h) : COL.dim, bold: true });
      if (P.B === 0) g.text(tr('B = 0：无洛伦兹力，载流子直线通过，没有霍尔电压', 'B = 0: no Lorentz force, carriers go straight, no Hall voltage'), r.x + r.w / 2, r.y + 58, { size: 11, align: 'center', color: COL.dim });
      const rp = g.panel(lw + 2, 6, w - lw - 8, h - 12, tr('测量出的量', 'What you measure'));
      const RH = 1 / ((P.type === 'n' ? -1 : 1) * 1.602e-19 * P.n);
      const rows = [[tr('稳态 V_H = R_H I B / t', 'steady V_H = R_H I B / t'), (M.VH * 1000).toFixed(3) + ' mV'], [P.type === 'n' ? 'R_H = −1/(qn)' : 'R_H = +1/(qp)', sci(RH, 2) + ' cm³/C'], [tr('单位换算', 'units'), '1 T = 10⁻⁴ V·s/cm²'], ['t', (M.t * 1e4).toFixed(0) + ' µm'], [tr('符号 → 类型', 'sign → type'), P.B === 0 ? tr('B = 0：无法判断', 'B = 0: undetermined') : P.type === 'n' ? tr('负 → n 型', 'negative → n') : tr('正 → p 型', 'positive → p')], [tr('结合电阻率', 'with resistivity'), 'μ_H = |R_H| / ρ'], [tr('约定', 'convention'), tr('V_H ≡ V(下) − V(上)', 'V_H ≡ V(bottom) − V(top)')]];
      rows.forEach(([a, b], i) => { g.text(a, rp.x + 12, rp.y + 40 + i * 30, { color: COL.dim, size: 12 }); g.text(b, rp.x + rp.w - 12, rp.y + 40 + i * 30, { align: 'right', size: 12 }); });
    },
    caption(P, M) {
      return ['载流子刚进入磁场时轨迹偏转，边缘积累电荷形成横向霍尔电场；当 qE_H 恰好抵消 qvB，后续载流子直线通过——稳态。霍尔测量是确定掺杂类型、浓度与迁移率的标准方法（范德堡法）。', 'Carriers first curve, charge piles up on the edges and builds a transverse Hall field; once qE_H balances qvB the rest pass straight — steady state. Hall measurement (van der Pauw) is the standard way to get carrier type, density and mobility.'];
    },
  });

  /* ───── quantum_tunneling: stationary wave through a rectangular barrier ───── */
  const barrierTransmission = (E, V, w_nm, m_eff) =>
    root.SolidPhys.qm.transfer({ E, m_eff, regions: [{ V, w_nm }] }).T;

  function tmatrix(E, V0, d, m) {
    // Set the outgoing wave at x=d to unit modulus and match ψ, ψ′ backwards.
    const constants = root.SolidPhys.C;
    const energyLength = constants.hbar ** 2 / (2 * constants.m0 * constants.q) * 1e18;
    const k = Math.sqrt(m * E / energyLength);
    const q2 = m * (E - V0) / energyLength, q = Math.sqrt(Math.abs(q2));
    const C = (re, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im);
    const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
    const cexp = (z) => C(Math.cos(z.im), Math.sin(z.im));
    const F = C(1), edge = cexp(C(0, k * d));
    const basis = (x) => {
      const u = x - d, phase = q * u;
      if (Math.abs(phase) < 1e-5) return [1 - q2 * u * u / 2, u * (1 - q2 * u * u / 6)];
      return q2 > 0 ? [Math.cos(phase), Math.sin(phase) / q] : [Math.cosh(phase), Math.sinh(phase) / q];
    };
    const inside = (x) => {
      const [co, si] = basis(x);
      return mul(edge, C(co, k * si));
    };
    const [co, si] = basis(0);
    const A = mul(edge, C(co, (k + q2 / k) * si / 2));
    const B = mul(edge, C(0, (k - q2 / k) * si / 2));
    return { T: barrierTransmission([E], V0, d, m)[0], k, A, B, F, inside, mul, add, cexp, C };
  }

  L.util.tmatrix = tmatrix;
})(typeof window !== 'undefined' ? window : globalThis);
