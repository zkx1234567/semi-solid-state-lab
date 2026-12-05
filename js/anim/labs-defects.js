/* 格物 SolidLab — labs: defects, diffusion & alloys (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const KB = 8.617333e-5;
  const CAT = '#e9895f', AN = '#5fb3ff';

  // wavelength (nm) → CSS colour (approximate visible spectrum)
  function wl2rgb(l) {
    let r = 0, g = 0, b = 0;
    if (l >= 380 && l < 440) { r = -(l - 440) / 60; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; } else if (l < 510) { g = 1; b = -(l - 510) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; } else if (l < 645) { r = 1; g = -(l - 645) / 65; } else if (l <= 780) { r = 1; }
    const f = l < 420 ? 0.3 + 0.7 * (l - 380) / 40 : l > 700 ? 0.3 + 0.7 * (780 - l) / 80 : 1;
    return [r * f, g * f, b * f];
  }
  U.wl2rgb = wl2rgb;
  const rgbCss = (c, a) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a == null ? 1 : a})`;

  /* ───── point_defects ───── */
  const PD = {
    cu: { n: ['Cu 空位', 'Cu vacancy'], E: 1.28, Tm: 1358, fac: 1, kind: 'v' },
    nacl: { n: ['NaCl 肖特基对', 'NaCl Schottky pair'], E: 2.3, Tm: 1074, fac: 2, kind: 's' },
    agbr: { n: ['AgBr 弗仑克尔对', 'AgBr Frenkel pair'], E: 1.16, Tm: 705, fac: 2, kind: 'f' },
  };
  L.define('point_defects', {
    choices: [{ k: 'd', zh: '缺陷类型', en: 'Defect type', opts: [['cu', '金属空位（Cu）', 'Metal vacancy (Cu)'], ['nacl', '肖特基（NaCl）', 'Schottky (NaCl)'], ['agbr', '弗仑克尔（AgBr）', 'Frenkel (AgBr)']], def: 'nacl' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 300, max: 1400, step: 5, def: 900, unit: 'K' }],
    resetOn: ['d'],
    model(P) { const d = PD[P.d], T = Math.min(P.T, d.Tm), c = Math.exp(-d.E / (d.fac * KB * T)); return { d, T, c }; },
    init(S, P, M) {
      const NX = 26, NY = 14; S.NX = NX; S.NY = NY; S.site = []; S.inter = [];
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) S.site.push({ q: P.d === 'cu' ? 0 : (i + j) % 2 ? -1 : 1, v: false });
      S.acc = 0; S.fresh = 0;
    },
    step(S, dt, P, M) {
      // exaggerated defect count: 6 + 4·log10(c/c_min); individual defects form, wander and anneal
      const target = Math.round(clamp(4 + 3.2 * (Math.log10(M.c) + 12), 0, 40));
      const vac = S.site.filter((s) => s.v).length / (P.d === 'nacl' ? 2 : 1);
      S.acc += dt;
      if (S.acc > 0.25) {
        S.acc = 0;
        const N = S.NX * S.NY, pick = (q) => { for (let k = 0; k < 50; k++) { const i = (S.R() * N) | 0; if (!S.site[i].v && (q == null || S.site[i].q === q)) return i; } return -1; };
        if (vac < target) {
          if (P.d === 'cu') { const i = pick(); if (i >= 0) S.site[i].v = true; }
          else if (P.d === 'nacl') { const a = pick(1), b = pick(-1); if (a >= 0 && b >= 0) { S.site[a].v = true; S.site[b].v = true; } }
          else { const a = pick(1); if (a >= 0) { S.site[a].v = true; const i = a % S.NX, j = (a / S.NX) | 0; S.inter.push({ x: i + (S.R() < 0.5 ? 0.5 : -0.5), y: j + 0.5, from: a }); } }
        } else if (vac > target) {
          const vs = S.site.map((s, i) => (s.v ? i : -1)).filter((i) => i >= 0);
          if (P.d === 'agbr' && S.inter.length) { const it = S.inter.shift(); S.site[it.from].v = false; }
          else if (vs.length) { S.site[vs[0]].v = false; if (P.d === 'nacl') { const o = vs.find((i) => S.site[i].q !== S.site[vs[0]].q); if (o != null) S.site[o].v = false; } }
        }
        // vacancy hops: swap with a same-sublattice neighbour (diffusion)
        S.site.forEach((s, i) => {
          if (!s.v || S.R() > 0.5) return;
          const ii = i % S.NX, jj = (i / S.NX) | 0, step = P.d === 'cu' ? 1 : 1, dirs = P.d === 'cu' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]];
          const d = dirs[(S.R() * 4) | 0], ni = ii + d[0] * step, nj = jj + d[1] * step; if (ni < 0 || nj < 0 || ni >= S.NX || nj >= S.NY) return;
          const k = nj * S.NX + ni; if (S.site[k].v || S.site[k].q !== s.q) return;
          if (P.d === 'agbr' && S.inter.some((t) => t.from === i)) return;
          S.site[k].v = true; s.v = false; S.site[k].hop = 0.3;
        });
      }
      S.site.forEach((s) => { if (s.hop) s.hop = Math.max(0, s.hop - dt); });
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.58), d = M.d;
      const r = g.panel(6, 6, lw, h - 12, tr(`${d.n[0]}（缺陷数目按对数放大显示）`, `${d.n[1]} (defect count shown on a log-exaggerated scale)`));
      const cs = Math.min((r.w - 20) / S.NX, (r.h - 50) / S.NY), ox = r.x + 10 + cs / 2, oy = r.y + 28 + cs / 2;
      S.site.forEach((s, i) => {
        const x = ox + (i % S.NX) * cs, y = oy + ((i / S.NX) | 0) * cs;
        if (s.v) { ctx.strokeStyle = COL.ef; ctx.setLineDash([2, 2]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, cs * 0.36, 0, 7); ctx.stroke(); ctx.setLineDash([]); return; }
        U.ball(ctx, x, y, cs * (s.q < 0 ? 0.42 : s.q > 0 ? 0.3 : 0.4), s.q < 0 ? AN : s.q > 0 ? CAT : '#d9a066', s.hop ? 1 : 0.9);
      });
      S.inter.forEach((t) => U.ball(ctx, ox + t.x * cs, oy + t.y * cs, cs * 0.24, '#ff6b6b'));
      g.legend(r.x + 14, r.y + r.h - 14, (P.d === 'cu' ? [['#d9a066', 'Cu', 'dot']] : [[CAT, P.d === 'nacl' ? 'Na⁺' : 'Ag⁺', 'dot'], [AN, P.d === 'nacl' ? 'Cl⁻' : 'Br⁻', 'dot']]).concat([[COL.ef, tr('空位', 'vacancy'), 'dot']]).concat(P.d === 'agbr' ? [['#ff6b6b', tr('间隙 Ag⁺', 'interstitial Ag⁺'), 'dot']] : []), r.w - 30);
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [0.6, 3.4], y: [1e-30, 1e-2], logy: true, xl: '1000 / T (K⁻¹)', yl: 'n / N', title: tr('阿伦尼乌斯图：ln(n/N) 对 1/T 是直线，斜率给出形成能', 'Arrhenius plot: ln(n/N) vs 1/T is a line whose slope gives the formation energy') });
      Object.keys(PD).forEach((k) => { const q = PD[k]; Pp.fn((x) => (1000 / x <= q.Tm ? Math.exp(-q.E * x / 1000 / (q.fac * KB)) : NaN), k === P.d ? COL.a3 : COL.dim, k === P.d ? 2.4 : 1, k === P.d ? null : [4, 3]); });
      Pp.dot(1000 / M.T, M.c, COL.ef, 6); Pp.vline(1000 / d.Tm, COL.h, [3, 3], tr('熔点', 'melting'));
    },
    caption(P, M) {
      const d = M.d, f = d.kind === 'v' ? 'n/N = exp(−E_v/k_BT)' : d.kind === 's' ? 'n/N = exp(−E_s/2k_BT)' : 'n/N ≈ exp(−E_F/2k_BT) (N′ = N)';
      return [`${d.n[0]}：${f}，形成能 ${d.E} eV。${P.T > d.Tm ? '滑块已超过熔点，以下为固相侧的熔点估算。' : ''}T = ${M.T.toFixed(0)} K 时 n/N = ${sci(M.c, 2)}${d.kind === 'v' ? '' : '（对形成一个缺陷对使用 E，两个缺陷组分的浓度乘积 ∝ exp(−E/k_BT)）'}。造缺陷要花能量，但能增加组态熵 k_B ln(N!/n!(N−n)!)，自由能最低点总有一定浓度的缺陷——任何晶体在 T > 0 都不可能完美。${d.kind === 'f' ? 'AgBr 中可移动的间隙银离子使其成为离子导体，也是照相底片的感光基础。' : ''}形成能随材料和条件变化，图中取代表值，并省略了振动熵带来的指前因子。`,
        `${d.n[1]}: ${f}, formation energy ${d.E} eV. ${P.T > d.Tm ? 'The selected temperature exceeds melting. The estimate is for the solid at the melting point. ' : ''}At T = ${M.T.toFixed(0)} K, n/N = ${sci(M.c, 2)}${d.kind === 'v' ? '' : ' (E is the pair-formation energy and the product of the two defect concentrations scales as exp(−E/k_BT))'}. A defect costs energy but adds configurational entropy k_B ln(N!/n!(N−n)!), so the free-energy minimum always holds some defects — no crystal is perfect at T > 0. ${d.kind === 'f' ? 'Mobile interstitial silver makes AgBr an ionic conductor — and was the basis of photographic film.' : ''} Formation energies depend on the material and conditions; representative values are used and the vibrational-entropy prefactor is omitted.`];
    },
  });

  /* ───── atomic_diffusion ───── */
  const DIF = {   // D0 (m²/s), Q (eV) — Callister table 5.2
    cfe: { n: ['C 在 α-Fe 中（间隙）', 'C in α-Fe (interstitial)'], D0: 6.2e-7, Q: 0.83 },
    cgfe: { n: ['C 在 γ-Fe 中（渗碳）', 'C in γ-Fe (carburising)'], D0: 2.3e-5, Q: 1.53 },
    cucu: { n: ['Cu 自扩散（空位）', 'Cu self-diffusion (vacancy)'], D0: 7.8e-5, Q: 2.19 },
    zncu: { n: ['Zn 在 Cu 中（空位）', 'Zn in Cu (vacancy)'], D0: 2.4e-5, Q: 1.96 },
  };
  L.define('atomic_diffusion', {
    choices: [{ k: 'sys', zh: '体系', en: 'System', opts: Object.keys(DIF).map((k) => [k, DIF[k].n[0], DIF[k].n[1]]), def: 'cgfe' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 500, max: 1300, step: 5, def: 1200, unit: 'K' }],
    resetOn: ['sys'],
    model(P) { const d = DIF[P.sys], D = d.D0 * Math.exp(-d.Q / (KB * P.T)), Dmax = d.D0 * Math.exp(-d.Q / (KB * 1300)); return { d, D, rate: D / Dmax }; },
    init(S) { S.p = []; for (let i = 0; i < 400; i++) S.p.push([0, 0]); S.n = 0; S.acc = 0; S.hist = []; },
    step(S, dt, P, M) {
      S.acc += dt * 40 * M.rate;
      while (S.acc >= 1) { S.acc -= 1; S.n++; S.p.forEach((q) => { const r = (S.R() * 4) | 0; q[r >> 1] += r & 1 ? 1 : -1; }); if (S.n % 4 === 0) { let s = 0; S.p.forEach((q) => { s += q[0] * q[0] + q[1] * q[1]; }); S.hist.push([S.n, s / S.p.length]); } }
      if (S.n > 900) { S.n = 0; S.p.forEach((q) => { q[0] = 0; q[1] = 0; }); S.hist = []; }
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.4);
      const r = g.panel(6, 6, lw, h - 12, tr(`400 个示踪原子从中心出发随机跳跃（${S.n} 跳）`, `400 tracer atoms random-walk from the centre (${S.n} hops)`));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 8, sc = Math.min(r.w, r.h - 40) / 80;
      ctx.fillStyle = 'rgba(135,150,168,0.18)'; for (let i = -38; i <= 38; i += 2) for (let j = -36; j <= 36; j += 2) ctx.fillRect(cx + i * sc - 0.8, cy + j * sc - 0.8, 1.6, 1.6);
      S.p.forEach((q) => { ctx.fillStyle = COL.a3; ctx.beginPath(); ctx.arc(cx + clamp(q[0], -40, 40) * sc, cy + clamp(q[1], -38, 38) * sc, 2.2, 0, 7); ctx.fill(); });
      const R = Math.sqrt(Math.max(1, S.n)) * sc; ctx.strokeStyle = COL.ef; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      g.text(tr('虚圈半径 √(N_跳)·a', 'dashed radius √N_hops·a'), cx, r.y + r.h - 14, { align: 'center', size: 11, color: COL.ef });
      const x2 = lw + 12, ww = (w - x2 - 12) / 2, hh = (h - 18) / 2;
      const nb = 41, hs = new Array(nb).fill(0); S.p.forEach((q) => { const k = clamp(Math.round(q[0] / 2) + 20, 0, nb - 1); hs[k]++; });
      const sig2 = Math.max(0.5, S.n / 2);
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [-40, 40], y: [0, 0.5], xl: 'x / a', yl: tr('浓度', 'concentration'), title: tr('浓度剖面 vs 菲克第二定律的高斯解', 'Profile vs the Gaussian solution of Fick’s 2nd law') });
      Pp.curve(hs.map((_, k) => (k - 20) * 2), hs.map((v) => v / S.p.length), COL.a3, 2); Pp.fn((x) => 2 * Math.exp(-x * x / (2 * sig2)) / Math.sqrt(2 * Math.PI * sig2), COL.ef, 1.5, [4, 3], 300);
      const Q = g.plot({ x: x2 + ww + 6, y: 6, w: ww, h: hh }, { x: [0, 900], y: [0, 950], xl: tr('跳跃次数 N', 'hops N'), yl: '⟨r²⟩ / a²', title: '⟨r²⟩ = N a² = 4Dt' });
      Q.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.a1, 2); Q.fn((n) => n, COL.dim, 1, [4, 3]);
      const A = g.plot({ x: x2, y: hh + 12, w: w - x2 - 6, h: hh }, { x: [0.75, 2.05], y: [1e-28, 1e-8], logy: true, xl: '1000 / T (K⁻¹)', yl: 'D (m²/s)', title: tr('D = D₀ exp(−Q/k_BT)：间隙扩散远快于空位扩散', 'D = D₀ exp(−Q/k_BT): interstitial diffusion is far faster than vacancy diffusion') });
      Object.keys(DIF).forEach((k) => { const q = DIF[k]; A.fn((x) => q.D0 * Math.exp(-q.Q * x / 1000 / KB), k === P.sys ? COL.a3 : COL.dim, k === P.sys ? 2.4 : 1, k === P.sys ? null : [4, 3]); });
      A.dot(1000 / P.T, M.D, COL.ef, 6);
    },
    caption(P, M) {
      const L1h = Math.sqrt(M.D * 3600);
      return [`${M.d.n[0]}：D₀ = ${sci(M.d.D0, 2)} m²/s，Q = ${M.d.Q} eV。T = ${P.T} K 时 D = ${sci(M.D, 2)} m²/s，1 小时扩散距离 √(Dt) ≈ ${L1h > 1e-3 ? (L1h * 1e3).toFixed(2) + ' mm' : L1h > 1e-6 ? (L1h * 1e6).toFixed(2) + ' μm' : (L1h * 1e9).toFixed(1) + ' nm'}。每个原子都在随机乱跳、没有“方向”，但大量原子的统计结果就是从高浓度流向低浓度：J = −D∂c/∂x。温度每升高一点，越过势垒的概率指数增大——这就是钢的渗碳、半导体掺杂都要在高温下进行的原因。注意：α-Fe 与 γ-Fe 各有稳定的温度区间，滑块会把它们外推到区间之外；图中的高斯分布对应表面先沉积一薄层再扩散，恒定表面浓度的渗碳应当用 erfc 解。`,
        `${M.d.n[1]}: D₀ = ${sci(M.d.D0, 2)} m²/s, Q = ${M.d.Q} eV. At T = ${P.T} K, D = ${sci(M.D, 2)} m²/s and the diffusion length in one hour is √(Dt) ≈ ${L1h > 1e-3 ? (L1h * 1e3).toFixed(2) + ' mm' : L1h > 1e-6 ? (L1h * 1e6).toFixed(2) + ' μm' : (L1h * 1e9).toFixed(1) + ' nm'}. Each atom hops randomly with no preferred direction, yet statistically atoms flow from high to low concentration: J = −D∂c/∂x. The barrier-crossing probability grows exponentially with T — why carburising steel and doping semiconductors are done hot. Note that α-Fe and γ-Fe are each stable only in their own temperature range, so the slider extrapolates beyond them; the Gaussian profile describes a thin deposited layer diffusing inward, whereas carburising at a fixed surface concentration follows the erfc solution.`];
    },
  });

  /* ───── dislocations ───── */
  L.define('dislocations', {
    params: [{ k: 'tau', zh: '切应力（推动速度）', en: 'Shear stress (glide speed)', min: 0, max: 1, step: 0.01, def: 0.5 }],
    choices: [{ k: 'circ', zh: '伯格斯回路', en: 'Burgers circuit', opts: [['on', '显示', 'Show'], ['off', '隐藏', 'Hide']], def: 'on' }],
    init(S) { S.xd = -14; S.slip = 0; },
    step(S, dt, P) { S.xd += dt * P.tau * 4; if (S.xd > 14) { S.xd = -14; S.slip = (S.slip + 1) % 3; } },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.64);
      const r = g.panel(6, 6, lw, h - 12, tr('刃位错：多插入的半原子面（⊥）在切应力下逐列滑移', 'Edge dislocation: an extra half-plane (⊥) glides column by column under shear'));
      const a = Math.min((r.w - 40) / 26, (r.h - 60) / 13), cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 8, nu = 0.33, b = 1;
      const disp = (x, y) => { const X = x - S.xd, Y = y, r2 = X * X + Y * Y + 0.05, th = Math.atan2(Y, X);
        const ux = b / (2 * Math.PI) * (th + X * Y / (2 * (1 - nu) * r2)), uy = -b / (2 * Math.PI) * ((1 - 2 * nu) / (4 * (1 - nu)) * Math.log(r2) + (X * X - Y * Y) / (4 * (1 - nu) * r2));
        return [ux, uy]; };
      const pos = (i, j) => { const y = j + 0.5, x = i + (y > 0 ? S.slip * b : 0); const u = disp(x, y); return [cx + (x + u[0]) * a, cy - (y + u[1]) * a]; };
      for (let j = -7; j < 6; j++) for (let i = -13; i <= 13; i++) {
        const p = pos(i, j), q = pos(i + 1, j); if (i < 13) g.line(p[0], p[1], q[0], q[1], 'rgba(135,150,168,0.35)', 1);
        if (j < 5) { const q2 = pos(i, j + 1); g.line(p[0], p[1], q2[0], q2[1], 'rgba(135,150,168,0.35)', 1); }
      }
      for (let j = -7; j < 6; j++) for (let i = -13; i <= 13; i++) { const p = pos(i, j); if (p[0] > r.x + 4 && p[0] < r.x + r.w - 4) U.ball(ctx, p[0], p[1], a * 0.28, j >= 0 ? '#9fb7d9' : '#d9a066'); }
      const dx = cx + S.xd * a, dy = cy;
      g.line(dx - 9, dy, dx + 9, dy, COL.h, 3); g.line(dx, dy, dx, dy - 14, COL.h, 3);
      g.line(r.x + 10, cy, r.x + r.w - 10, cy, COL.dim, 1, [6, 4]); g.text(tr('滑移面', 'slip plane'), r.x + 14, cy + 12, { size: 10, color: COL.dim });
      g.arrow(r.x + r.w * 0.2, r.y + 34, r.x + r.w * 0.2 + 60 * P.tau + 1, r.y + 34, COL.field, 2); g.arrow(r.x + r.w * 0.8, r.y + r.h - 26, r.x + r.w * 0.8 - 60 * P.tau - 1, r.y + r.h - 26, COL.field, 2); g.text('τ', r.x + r.w * 0.2 - 12, r.y + 34, { color: COL.field, bold: true });
      if (P.circ === 'on') {
        // Burgers circuit: n nearest-neighbour steps right, up, left, down, walked atom by atom on the
        // distorted crystal. A vertical step goes to the atom directly above/below (nearest in x), so
        // across the slip plane it follows the real bonds. Around the core the extra half-plane makes the
        // circuit miss its start by one lattice vector — the Burgers vector b; elsewhere it closes.
        // The circuit is fixed in the crystal; the gliding dislocation enters and leaves it.
        const n = 6, j0 = -3, i0 = -3;
        const vstep = (i, j, dj) => { const px = pos(i, j)[0]; let best = i, bd = 1e9;
          for (let k = i - 2; k <= i + 2; k++) { const d = Math.abs(pos(k, j + dj)[0] - px); if (d < bd) { bd = d; best = k; } } return best; };
        let ci = i0, cj = j0; const path = [pos(ci, cj)];
        for (let k = 0; k < n; k++) path.push(pos(++ci, cj));
        for (let k = 0; k < n; k++) { ci = vstep(ci, cj, 1); path.push(pos(ci, ++cj)); }
        for (let k = 0; k < n; k++) path.push(pos(--ci, cj));
        for (let k = 0; k < n; k++) { ci = vstep(ci, cj, -1); path.push(pos(ci, --cj)); }
        const gap = ci - i0;
        ctx.strokeStyle = COL.ef; ctx.lineWidth = 2; ctx.beginPath(); path.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        const s0 = path[0], e0 = path[path.length - 1];
        U.ball(ctx, s0[0], s0[1], a * 0.34, COL.ef);
        if (gap) {
          g.arrow(e0[0], e0[1], s0[0], s0[1], COL.h, 2.5, 7);
          g.text(tr('b（闭合差）', 'b (closure failure)'), Math.max(r.x + 40, Math.min(r.x + r.w - 60, (s0[0] + e0[0]) / 2)), s0[1] + 16, { color: COL.h, bold: true, align: 'center', size: 11 });
        } else g.text(tr('回路闭合：未包住位错', 'Circuit closes: no dislocation inside'), Math.max(r.x + 70, Math.min(r.x + r.w - 90, s0[0] + n * a / 2)), s0[1] + 16, { color: COL.ef, align: 'center', size: 11 });
        S.gap = gap;
      }
      const x2 = lw + 12, ww = w - x2 - 6;
      const pr = g.panel(x2, 6, ww, h - 12, tr('为什么金属这么“软”？', 'Why are metals so “soft”?'));
      const bx = pr.x + 20, bw = pr.w - 40, yy = pr.y + 60;
      g.text(tr('整面原子同时滑动所需切应力（弗仑克尔估计）', 'Shear stress to slide a whole plane at once (Frenkel estimate)'), bx, yy, { size: 11, color: COL.dim, maxW: bw });
      g.rect(bx, yy + 22, bw, 22, 'rgba(255,107,107,0.6)'); g.text('τ_th ≈ G/2π ~ 10⁴ MPa (Cu)', bx + 6, yy + 33, { size: 11, color: '#000' });
      g.text(tr('纯铜单晶实测临界分切应力', 'Measured critical resolved shear stress, pure Cu crystal'), bx, yy + 74, { size: 11, color: COL.dim, maxW: bw });
      g.rect(bx, yy + 96, Math.max(3, bw * 0.08), 22, 'rgba(126,231,135,0.8)'); g.text(tr('~1 MPa（小 10³–10⁴ 倍）', '~1 MPa (10³–10⁴× smaller)'), bx + bw * 0.08 + 8, yy + 107, { size: 11 });
      g.text(tr('位错每次只打断滑移面上一列原子键，像拖动地毯上的褶皱，所以很省力。', 'A dislocation breaks only one row of bonds at a time — like moving a ruck through a carpet — so slip is easy.'), bx, yy + 150, { size: 11, color: COL.text, maxW: bw });
      g.text(tr(`已通过晶体的位错数：${S.slip}（每个产生台阶 b）`, `Dislocations passed through: ${S.slip} (each leaves a step b)`), bx, pr.y + pr.h - 50, { size: 11, color: COL.ef, maxW: bw });
      g.text(tr('加工硬化：位错互相缠结、彼此阻碍 → 越变形越硬', 'Work hardening: dislocations tangle and block each other → harder with deformation'), bx, pr.y + pr.h - 24, { size: 11, color: COL.dim, maxW: bw });
    },
    caption() {
      return ['图中原子位置由各向同性弹性理论的刃位错位移场给出（泊松比 ν = 0.33）。在完整区域绕一圈闭合的回路，绕住位错后就差一个矢量 b——伯格斯矢量，它刻画位错的“强度”。图中黄色回路固定在晶体里，沿最近邻原子逐个走：位错进入回路时终点差一个 b，离开后回路又重新闭合。对纯刃位错，b 位于滑移面内并垂直于位错线。位错扫过整个晶体后，上下两半相对错开 b，留下表面台阶。位错能量 ∝ Gb²，所以实际位错总取最短的格矢。1934 年泰勒、奥罗万、波拉尼三人独立提出位错，解释了理论强度与实测强度相差上千倍之谜。',
        'Atom positions follow the isotropic-elasticity displacement field of an edge dislocation (Poisson ratio ν = 0.33). A circuit that closes in perfect crystal fails to close around the dislocation by a vector b — the Burgers vector, its “strength”. The yellow circuit is fixed in the crystal and walks atom to atom: while the dislocation is inside, it ends one b short of its start; once the dislocation has left, it closes again. For a pure edge dislocation b lies in the slip plane and is perpendicular to the dislocation line. Once the dislocation sweeps through, the two halves are offset by b, leaving a surface step. Its energy ∝ Gb², so real dislocations take the shortest lattice vectors. Taylor, Orowan and Polanyi proposed dislocations independently in 1934 to explain why real crystals are thousands of times weaker than theory.'];
    },
  });

  /* ───── color_centers ───── */
  const FC = [['LiF', 2.01, 5.0], ['NaF', 2.31, 3.6], ['KF', 2.67, 2.7], ['LiCl', 2.57, 3.1], ['NaCl', 2.82, 2.7], ['KCl', 3.15, 2.2], ['RbCl', 3.29, 2.0], ['LiBr', 2.75, 2.7], ['NaBr', 2.99, 2.3], ['KBr', 3.30, 2.0], ['RbBr', 3.45, 1.8]];
  L.define('color_centers', {
    choices: [{ k: 'x', zh: '碱卤化物', en: 'Alkali halide', opts: [['LiF', 'LiF', 'LiF'], ['NaCl', 'NaCl', 'NaCl'], ['KCl', 'KCl', 'KCl'], ['KBr', 'KBr', 'KBr'], ['RbBr', 'RbBr', 'RbBr']], def: 'KCl' }],
    init(S) { S.tt = 0; },
    step(S, dt) { S.tt = (S.tt + dt) % 4; },
    model(P) { const c = FC.find((q) => q[0] === P.x), E = c[2], lam = 1239.84 / E, abs = wl2rgb(lam), col = lam < 380 || lam > 780 ? [0.85, 0.85, 0.85] : [1 - abs[0] * 0.8, 1 - abs[1] * 0.8, 1 - abs[2] * 0.8]; return { c, E, lam, abs, col }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.52);
      const r = g.panel(6, 6, lw, h - 12, tr(`${P.x} 的 F 心：负离子空位俘获一个电子（像“箱中粒子”）`, `F centre in ${P.x}: an electron trapped in an anion vacancy (a “particle in a box”)`));
      const n = 7, cs = Math.min((r.w - 40) / n, (r.h - 90) / n), ox = r.x + (r.w - cs * (n - 1)) / 2, oy = r.y + 40;
      ctx.fillStyle = rgbCss(M.col, 0.18); ctx.fillRect(r.x + 4, r.y + 22, r.w - 8, r.h - 60);
      const ph = S.tt, excited = ph > 1.2 && ph < 2.6;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = ox + i * cs, y = oy + j * cs, an = (i + j) % 2 === 0, center = i === 3 && j === 3;
        if (center) { const R = cs * (excited ? 0.75 : 0.5), gr = ctx.createRadialGradient(x, y, 1, x, y, R); gr.addColorStop(0, 'rgba(78,168,255,0.8)'); gr.addColorStop(1, 'rgba(78,168,255,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); g.electron(x, y, 5); ctx.strokeStyle = COL.ef; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.arc(x, y, cs * 0.42, 0, 7); ctx.stroke(); ctx.setLineDash([]); continue; }
        U.ball(ctx, x, y, cs * (an ? 0.4 : 0.26), an ? AN : CAT);
      }
      if (ph < 1.2) { const k = ph / 1.2; const lc = M.lam > 380 && M.lam < 780 ? rgbCss(M.abs) : '#c792ea'; g.photon(r.x + 20 + k * (ox + 3 * cs - r.x - 60), r.y + 30 + k * (oy + 3 * cs - r.y - 50), r.x + 60 + k * (ox + 3 * cs - r.x - 60), r.y + 70 + k * (oy + 3 * cs - r.y - 50), ph * 8, lc); }
      g.text(excited ? tr('吸收光子：1s → 2p 跃迁', 'Photon absorbed: 1s → 2p') : '', r.x + r.w / 2, r.y + r.h - 48, { align: 'center', color: COL.ef });
      g.rect(r.x + 14, r.y + r.h - 32, 26, 20, rgbCss(M.col)); g.text(tr(`晶体呈现的颜色（吸收 ${M.lam.toFixed(0)} nm 的补色）`, `Crystal colour (complement of ${M.lam.toFixed(0)} nm absorbed)`), r.x + 48, r.y + r.h - 22, { size: 11 });
      const Pp = g.plot({ x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 }, { x: [1.9, 3.6], y: [1.5, 5.4], xl: tr('最近邻距离 d (Å)', 'nearest-neighbour distance d (Å)'), yl: tr('F 带吸收峰 E (eV)', 'F-band peak E (eV)'), title: tr('莫尔沃–艾维关系 E ≈ 17.7 d^{−1.84}：空位越大，能级越低', 'Mollwo–Ivey: E ≈ 17.7 d^{−1.84} — bigger vacancy, lower energy') });
      Pp.fn((d) => 17.7 * Math.pow(d, -1.84), COL.a2, 2.2); Pp.fn((d) => 28.2 / (d * d), COL.dim, 1, [4, 3]);
      // Label placement: neighbours closer than ~0.1 Å in d alternate above/below the dot so names don't stack.
      const sorted = FC.slice().sort((p, q) => p[1] - q[1]); let flip = false, lastD = -1;
      const below = {}; sorted.forEach(([nm, d]) => { flip = d - lastD < 0.12 ? !flip : false; lastD = d; below[nm] = flip; });
      FC.forEach(([nm, d, E]) => { Pp.dot(d, E, nm === P.x ? COL.ef : COL.a4, nm === P.x ? 7 : 4); Pp.label(below[nm] ? d - 0.03 : d + 0.03, below[nm] ? E - 0.2 : E + 0.12, nm, nm === P.x ? COL.ef : COL.dim, { size: 10, align: below[nm] ? 'right' : 'left' }); });
      Pp.label(2.7, 5.0, tr('虚线：边长 2d 的三维势箱 E₂ₚ − E₁ₛ = 3h²/8m(2d)²', 'dashed: 3D box of side 2d, E₂ₚ − E₁ₛ = 3h²/8m(2d)²'), COL.dim, { size: 10 });
    },
    caption(P, M) {
      return [`用 X 射线辐照或在碱金属蒸气中加热碱卤化物，会产生负离子空位并俘获电子，原本透明的晶体随之着色（德语 Farbe → F 心）。${P.x} 的 F 带在 ${M.E} eV（${M.lam.toFixed(0)} nm）${M.lam < 380 ? '，位于紫外，肉眼几乎看不到颜色变化' : '，晶体呈现被吸收颜色的补色'}。把被困电子当成边长约 2d 的势箱中的粒子，E ∝ 1/d²，正好解释了吸收能随晶格常数减小而升高的趋势；ESR 测到的超精细结构证明电子分布在 6 个相邻阳离子上。`,
        `X-irradiating an alkali halide, or heating it in alkali-metal vapour, creates anion vacancies that trap electrons, colouring the clear crystal (German Farbe → F centre). The F band of ${P.x} is at ${M.E} eV (${M.lam.toFixed(0)} nm)${M.lam < 380 ? ', in the ultraviolet, so the eye sees little colour' : '; the crystal shows the complement of the absorbed colour'}. Treating the trapped electron as a particle in a box of side ~2d gives E ∝ 1/d², matching how the absorption rises as the lattice shrinks; ESR hyperfine structure shows the electron spread over the six neighbouring cations.`];
    },
  });

  /* ───── order_disorder (CuZn-type, Kawasaki MC + Bragg–Williams) ───── */
  const OX = 28, OY = 20;
  const bwS = (t) => { if (t >= 1) return 0; let s = 1; for (let i = 0; i < 300; i++) s = Math.tanh(s / t); return s; };
  L.define('order_disorder', {
    params: [{ k: 't', zh: '温度 T/T_c', en: 'Temperature T/T_c', min: 0.3, max: 2, step: 0.01, def: 0.7 }],
    choices: [{ k: 'ini', zh: '初态', en: 'Start', opts: [['ord', '完全有序', 'Fully ordered'], ['rand', '随机（淬火）', 'Random (quenched)']], def: 'ord' }],
    resetOn: ['ini'],
    init(S, P) {
      S.s = new Int8Array(OX * OY);
      const arr = []; for (let i = 0; i < OX * OY; i++) arr.push(((i % OX) + ((i / OX) | 0)) % 2 ? 1 : -1);
      if (P.ini === 'rand') for (let i = arr.length - 1; i > 0; i--) { const j = (S.R() * (i + 1)) | 0; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      S.s.set(arr); S.acc = 0; S.hist = [];
    },
    step(S, dt, P) {
      const Tj = P.t * 2.269, s = S.s, R = S.R;
      const nb = (k) => { const i = k % OX, j = (k / OX) | 0; return s[j * OX + (i + 1) % OX] + s[j * OX + (i + OX - 1) % OX] + s[((j + 1) % OY) * OX + i] + s[((j + OY - 1) % OY) * OX + i]; };
      S.acc += dt * 30;
      while (S.acc >= 1) {
        S.acc -= 1;
        for (let n = 0; n < OX * OY; n++) {
          const a = (R() * OX * OY) | 0, b = (R() * OX * OY) | 0; if (s[a] === s[b]) continue;
          // E = +J Σ s_i s_j (unlike neighbours favoured); swap a↔b
          const e0 = s[a] * nb(a) + s[b] * nb(b); s[a] = -s[a]; s[b] = -s[b]; const e1 = s[a] * nb(a) + s[b] * nb(b);
          const dE = e1 - e0; if (dE > 0 && R() >= Math.exp(-dE / Tj)) { s[a] = -s[a]; s[b] = -s[b]; }
        }
        let m = 0; for (let k = 0; k < OX * OY; k++) m += (((k % OX) + ((k / OX) | 0)) % 2 ? 1 : -1) * s[k];
        S.S = Math.abs(m) / (OX * OY); S.hist.push(S.S); if (S.hist.length > 200) S.hist.shift();
      }
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, cs = Math.min((w * 0.5 - 20) / OX, (h - 50) / OY);
      const r = g.panel(6, 6, OX * cs + 20, h - 12, tr('β 黄铜 CuZn 有序化的二维类比：铜（橙）与锌（灰）', '2D analogue of ordering in β-brass CuZn: Cu (orange) and Zn (grey)'));
      for (let j = 0; j < OY; j++) for (let i = 0; i < OX; i++) { const v = S.s[j * OX + i]; U.ball(ctx, r.x + 10 + (i + 0.5) * cs, r.y + 26 + (j + 0.5) * cs, cs * 0.42, v > 0 ? '#e9895f' : '#aab4c0'); }
      const x2 = r.x + r.w + 6, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0.3, 2], y: [0, 1.05], xl: 'T / T_c', yl: tr('长程序参量 S', 'long-range order S'), title: tr('布拉格–威廉斯平均场 S = tanh(ST_c/T) vs 蒙特卡罗', 'Bragg–Williams S = tanh(ST_c/T) vs Monte Carlo') });
      Pp.fn(bwS, COL.a2, 2.2, null, 400); Pp.fn(onsagerM, COL.dim, 1.2, [4, 3], 400); Pp.dot(P.t, S.S || 0, COL.ef, 7);
      g.legend(x2 + 56, hh - 22, [[COL.a2, tr('布拉格–威廉斯', 'Bragg–Williams'), 'line'], [COL.dim, tr('二维零场精确磁化（杨振宁）', '2D exact zero-field order (Yang)'), 'dash'], [COL.ef, tr('本模拟', 'this simulation'), 'dot']], ww - 70);
      const Q = g.panel(x2, hh + 12, ww, hh, tr('X 射线衍射：超点阵峰强度 ∝ S²', 'X-ray diffraction: superlattice peak intensity ∝ S²'));
      const base = Q.y + Q.h - 30, X0 = Q.x + 30, X1 = Q.x + Q.w - 20, S2 = (S.S || 0) ** 2;
      g.line(X0, base, X1, base, COL.axis, 1);
      [[0.25, 1, '(110)', COL.a4], [0.12, S2, tr('(100) 超点阵', '(100) superlattice'), COL.ef], [0.5, 0.6, '(200)', COL.a4], [0.38, S2 * 0.8, '(111)', COL.ef]].forEach(([u, I, lab, c]) => { const x = X0 + u * (X1 - X0) * 1.6; g.line(x, base, x, base - I * (Q.h - 70), c, 4); g.text(lab, x, base + 12, { size: 10, align: 'center', color: c }); });
    },
    caption(P, S) {
      return [`高温下 Cu、Zn 随机占据体心立方的两类格点；冷却到 T_c ≈ 742 K 以下，铜偏爱角顶、锌偏爱体心，形成 CsCl 型有序结构（超点阵）。长程序 S = 2p − 1（p 为原子占对位置的概率）连续地从 0 长大——二级相变，与铁磁体的自发磁化同属伊辛普适类。有序后两类格点散射因子不同，原本相消的 (100) 等“超点阵”衍射峰出现，强度 ∝ S²(f_Cu − f_Zn)²。${P.ini === 'rand' ? '从随机态淬火时，不同区域各自选了两种等价的有序方式，之间形成反相畴界，整体 S 要很久才长大。' : ''}这里是二维晶格模型，两条归一化的 T_c 曲线只用于对比理论，并不给出真实三维黄铜（β-CuZn）的临界指数；其有序温度也随成分变化。`,
        `At high temperature Cu and Zn occupy the two bcc sublattices at random; below T_c ≈ 742 K copper prefers the corners and zinc the body centres, forming the CsCl-type ordered superlattice. The long-range order S = 2p − 1 (p = probability an atom sits on its “right” site) grows continuously from 0 — a second-order transition in the same Ising universality class as a ferromagnet. With ordered, unequal sublattices, the formerly cancelled (100)-type “superlattice” reflections appear with intensity ∝ S²(f_Cu − f_Zn)².${P.ini === 'rand' ? ' After a quench, different regions pick one of the two equivalent orderings and meet at antiphase boundaries, so the overall S grows only slowly.' : ''} This is a 2D lattice model; the two normalised T_c curves compare theories and do not give the critical exponent of real 3D β-CuZn brass, whose ordering temperature also depends on composition.`];
    },
  });
  function onsagerM(t) { const T = t * 2.269185; return T < 2.269185 ? Math.pow(1 - Math.pow(Math.sinh(2 / T), -4), 0.125) : 0; }
})(typeof window !== 'undefined' ? window : globalThis);
