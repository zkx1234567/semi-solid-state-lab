/* 格物 SolidLab — labs: lattice dynamics & phonons (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const KB = 8.617333e-5, HBAR_EV = 6.582119569e-16;   // eV/K, eV·s

  /* symmetric 3×3 eigen-solver (cyclic Jacobi) → {val[], vec[col][]} */
  function eig3(A) {
    const a = A.map((r) => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let sweep = 0; sweep < 30; sweep++) {
      let off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]); if (off < 1e-12) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
      }
    }
    const idx = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]);
    return { val: idx.map((i) => a[i][i]), vec: idx.map((i) => [v[0][i], v[1][i], v[2][i]]) };
  }
  U.eig3 = eig3;

  /* ───── elastic_waves ───── */
  const EW = { cu: 'Cu', al: 'Al', si: 'Si', w: 'W', nacl: 'NaCl' };
  L.define('elastic_waves', {
    choices: [
      { k: 'm', zh: '晶体', en: 'Crystal', opts: Object.entries(EW).map(([k, n]) => [k, n, n]), def: 'al' },
      { k: 'pol', zh: '偏振', en: 'Polarisation', opts: [['L', '纵波 L', 'longitudinal L'], ['T', '横波 T', 'transverse T'], ['both', '两者对比', 'compare both']], def: 'both' },
    ],
    params: [{ k: 'lam', zh: '波长（原子间距）', en: 'Wavelength (spacings)', min: 6, max: 30, step: 1, def: 14 }],
    model(P) {
      const { C11, C44, rho_kgm3: rho } = root.SolidPhys.elastic.cubic(P.m);
      return { n: EW[P.m], vL: Math.sqrt(C11 * 1e9 / rho), vT: Math.sqrt(C44 * 1e9 / rho), rho };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx;
      const rows = P.pol === 'both' ? [['L', M.vL], ['T', M.vT]] : [[P.pol, P.pol === 'L' ? M.vL : M.vT]];
      const ph = rows.length === 2 ? (h - 90) / 2 : h - 90;
      rows.forEach(([pol, v], ri) => {
        const r = g.panel(6, 6 + ri * (ph + 6), w - 12, ph, pol === 'L' ? tr(`纵波：位移 ∥ 传播方向，v_L = √(C₁₁/ρ) = ${v.toFixed(0)} m/s`, `Longitudinal: displacement ∥ propagation, v_L = √(C₁₁/ρ) = ${v.toFixed(0)} m/s`) : tr(`横波：位移 ⟂ 传播方向，v_T = √(C₄₄/ρ) = ${v.toFixed(0)} m/s`, `Transverse: displacement ⟂ propagation, v_T = √(C₄₄/ρ) = ${v.toFixed(0)} m/s`));
        const nx = 46, ny = Math.max(4, Math.floor((ph - 40) / 16)), sp = (r.w - 30) / nx, y0 = r.y + 30;
        const k = 2 * Math.PI / P.lam, om = k * v / M.vL * 2.2;   // same k for both rows → speeds compare correctly
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          const phase = k * i - om * S.t, d = 0.35 * sp * Math.sin(phase);
          const x = r.x + 15 + i * sp + (pol === 'L' ? d : 0), y = y0 + j * ((ph - 44) / (ny - 1)) + (pol === 'T' ? d * 1.6 : 0);
          ctx.fillStyle = Math.abs(Math.cos(phase)) > 0.9 && pol === 'L' ? (Math.cos(phase) > 0 ? '#9fc5e8' : '#5f7894') : '#9fc5e8';
          ctx.beginPath(); ctx.arc(x, y, Math.min(3.2, sp * 0.25), 0, 7); ctx.fill();
        }
        // a marked crest moving at the phase velocity
        const crest = ((om * S.t / k) % (nx)) * sp; g.line(r.x + 15 + crest, r.y + 22, r.x + 15 + crest, r.y + r.h - 4, COL.ef, 1.2, [3, 3]);
      });
      const ir = g.panel(6, h - 78, w - 12, 72, tr('数值', 'Numbers'));
      g.text(tr(`${M.n}（[100] 方向）：v_L = ${M.vL.toFixed(0)} m/s，v_T = ${M.vT.toFixed(0)} m/s，v_L/v_T = ${(M.vL / M.vT).toFixed(2)}。穿过 1 cm 晶体：纵波 ${(1e-2 / M.vL * 1e6).toFixed(2)} µs，横波 ${(1e-2 / M.vT * 1e6).toFixed(2)} µs。`, `${M.n} (along [100]): v_L = ${M.vL.toFixed(0)} m/s, v_T = ${M.vT.toFixed(0)} m/s, v_L/v_T = ${(M.vL / M.vT).toFixed(2)}. Crossing 1 cm: longitudinal ${(1e-2 / M.vL * 1e6).toFixed(2)} µs, transverse ${(1e-2 / M.vT * 1e6).toFixed(2)} µs.`), ir.x + 12, ir.y + 34, { size: 12.5, maxW: ir.w - 24 });
    },
    caption(P, M) {
      return [`长波极限下晶体近似连续弹性介质。沿这里的立方晶体 [100] 方向，有 1 支纵波和 2 支简并横波。纵波压缩原子间距，由 C₁₁ 决定；横波是剪切，由 C₄₄ 决定，所以更慢。黄色虚线跟着一个波峰走——它的速度就是声速。`,
        `At long wavelengths the crystal is an elastic continuum. Along the cubic [100] direction shown here there is one longitudinal wave and two degenerate transverse waves. The longitudinal wave compresses bonds (C₁₁); the transverse one shears them (C₄₄) and is slower. The dashed line follows one crest — its speed is the sound velocity.`];
    },
  });

  /* ───── monatomic_chain ───── */
  L.define('monatomic_chain', {
    params: [
      { k: 'q', zh: '波矢 q（单位 π/a，可超出布里渊区）', en: 'Wavevector q (units π/a, may leave the zone)', min: -3, max: 3, step: 0.01, def: 0.4 },
      { k: 'C', zh: '弹簧常数 C', en: 'Spring constant C', min: 5, max: 60, step: 1, def: 25, unit: 'N/m' },
      { k: 'M', zh: '原子质量 M', en: 'Atomic mass M', min: 7, max: 200, step: 1, def: 63.5, unit: 'u' },
    ],
    model(P) {
      const wmax = 2 * Math.sqrt(P.C / (P.M * 1.66054e-27)), a = 0.25e-9;
      const om = (q) => wmax * Math.abs(Math.sin(q * Math.PI / 2));
      const qr = ((P.q + 1) % 2 + 2) % 2 - 1;     // reduced into [−1, 1)
      const vg = wmax * a / 2 * Math.cos(qr * Math.PI / 2) * Math.sign(qr || 1), vs = wmax * a / 2;
      return { wmax, om, qr, vg, vs, fmax: wmax / (2 * Math.PI) / 1e12 };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = 190;
      const r = g.panel(6, 6, w - 12, top, tr('原子链（质量 M、弹簧 C）的行波：u_n = A cos(qna − ωt)', 'Travelling wave on the chain (mass M, spring C): u_n = A cos(qna − ωt)'));
      const n = 22, sp = (r.w - 60) / (n - 1), y = r.y + r.h / 2 + 12, amp = sp * 0.35, wt = M.om(P.q) / M.wmax * 2.2 * S.t;
      const xs = []; for (let i = 0; i < n; i++) xs.push(r.x + 30 + i * sp + amp * Math.cos(P.q * Math.PI * i - wt));
      for (let i = 0; i < n - 1; i++) { const x1 = xs[i] + 8, x2 = xs[i + 1] - 8, segs = 8; ctx.strokeStyle = '#5f7894'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x1, y); for (let k = 1; k < segs; k++) ctx.lineTo(x1 + (x2 - x1) * k / segs, y + (k % 2 ? -5 : 5)); ctx.lineTo(x2, y); ctx.stroke(); }
      xs.forEach((x) => U.ball(ctx, x, y, 8, '#d9a066', 1));
      // continuous curves: the wave with q and with q − 2 (same atomic displacements!)
      const yC = (x, q) => y - 46 - 24 * Math.cos(q * Math.PI * (x - r.x - 30) / sp - wt);
      ctx.strokeStyle = COL.a4; ctx.lineWidth = 1.5; ctx.beginPath(); for (let x = r.x + 30; x <= r.x + r.w - 30; x += 2) { const yy = yC(x, P.q); x === r.x + 30 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke();
      if (Math.abs(P.q - M.qr) > 1e-6) { ctx.strokeStyle = COL.a1; ctx.setLineDash([4, 3]); ctx.beginPath(); for (let x = r.x + 30; x <= r.x + r.w - 30; x += 2) { const yy = yC(x, M.qr); x === r.x + 30 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke(); ctx.setLineDash([]); }
      for (let i = 0; i < n; i++) { const xi = r.x + 30 + i * sp; ctx.fillStyle = COL.ef; ctx.beginPath(); ctx.arc(xi, yC(xi, P.q), 3, 0, 7); ctx.fill(); }
      g.legend(r.x + 12, r.y + r.h - 12, [[COL.a4, `q = ${P.q.toFixed(2)} π/a`, 'line'], ...(Math.abs(P.q - M.qr) > 1e-6 ? [[COL.a1, tr(`等价的 q′ = ${M.qr.toFixed(2)} π/a（只在格点上采样，二者无法区分）`, `equivalent q′ = ${M.qr.toFixed(2)} π/a (sampled only at atoms, indistinguishable)`), 'dash']] : [])]);
      const pr = { x: 6, y: top + 12, w: Math.round(w * 0.6), h: h - top - 18 };
      const Pp = g.plot(pr, { x: [-3, 3], y: [0, M.fmax * 1.15], xl: 'q (π/a)', yl: 'ν = ω/2π (THz)', title: tr('色散关系 ω = 2√(C/M) |sin(qa/2)|', 'Dispersion ω = 2√(C/M) |sin(qa/2)|') });
      g.ctx.fillStyle = 'rgba(255,209,102,0.08)'; g.ctx.fillRect(Pp.sx(-1), Pp.Y1, Pp.sx(1) - Pp.sx(-1), Pp.Y0 - Pp.Y1);
      Pp.fn((q) => M.om(q) / (2 * Math.PI) / 1e12, COL.a1, 2);
      Pp.fn((q) => M.vs * Math.abs(q) * Math.PI / 0.25e-9 / (2 * Math.PI) / 1e12, COL.dim, 1, [4, 3]);
      Pp.dot(P.q, M.om(P.q) / (2 * Math.PI) / 1e12, COL.a4, 6); Pp.dot(M.qr, M.om(M.qr) / (2 * Math.PI) / 1e12, COL.a1, 4);
      Pp.vline(-1, COL.ef, [2, 3]); Pp.vline(1, COL.ef, [2, 3], tr('布里渊区边界', 'zone boundary'));
      const ir = g.panel(pr.x + pr.w + 6, pr.y, w - pr.w - 18, pr.h, tr('读数', 'Readings'));
      let yy = ir.y + 40; const x = ir.x + 14;
      const vg = M.qr === 0 ? tr('群速度 v_g（Γ 点右侧极限）', 'Group velocity v_g (Γ, right-hand limit)') : tr('群速度 v_g = dω/dq', 'Group velocity v_g = dω/dq');
      [[tr('频率 ν', 'frequency ν'), `${(M.om(P.q) / 2 / Math.PI / 1e12).toFixed(2)} THz`], [vg, `${M.vg.toFixed(0)} m/s`], [tr('声速（q → 0）', 'sound speed (q → 0)'), `${M.vs.toFixed(0)} m/s`], [tr('最高频率', 'maximum frequency'), `${M.fmax.toFixed(2)} THz`]].forEach(([a, b]) => { g.text(a, x, yy, { size: 11.5, color: COL.dim }); g.text(b, x, yy + 17, { size: 13.5, bold: true }); yy += 42; });
      g.text(tr('（取 a = 0.25 nm）', '(a = 0.25 nm assumed)'), x, yy, { size: 10.5, color: COL.dim });
    },
    caption(P, M) {
      const edge = Math.abs(M.qr) === 1;
      if (M.qr === 0) return ['Γ 点处 ω(q) 有尖点，图中取右侧斜率 +v_s；左侧斜率为 −v_s。', 'At Γ, ω(q) has a cusp. The readout uses the right-hand slope +v_s. The left-hand slope is −v_s.'];
      return [edge ? '在布里渊区边界 q = ±π/a：相邻原子反相振动，形成驻波，群速度为零——这是“格波的布拉格反射”。' : Math.abs(P.q) > 1 ? `q 超出第一布里渊区：原子位移与 q′ = ${M.qr.toFixed(2)} π/a 完全相同。离散晶格上 q 只在 2π/a 的周期内有意义。` : `q 小时 ω ≈ v_s |q|（声波，线性）；q 增大色散变弯，群速度降到 ${M.vg.toFixed(0)} m/s。`,
        edge ? 'At the zone boundary q = ±π/a neighbours move in antiphase: a standing wave with zero group velocity — Bragg reflection of the lattice wave.' : Math.abs(P.q) > 1 ? `q lies outside the first zone: the atomic displacements are identical to those of q′ = ${M.qr.toFixed(2)} π/a. On a discrete lattice q is meaningful only modulo 2π/a.` : `At small q, ω ≈ v_s |q| (sound, linear); as q grows the curve bends and the group velocity drops to ${M.vg.toFixed(0)} m/s.`];
    },
  });

  /* ───── phonon_3d ───── */
  const NN = []; for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) for (const s1 of [1, -1]) for (const s2 of [1, -1]) { const d = [0, 0, 0]; d[i] = s1 * 0.5; d[j] = s2 * 0.5; NN.push(d); }   // fcc neighbours (units of a)
  function dynMat(k) {           // k in units of 2π/a; D in units of C/M
    const D = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const d of NN) { const f = 1 - Math.cos(2 * Math.PI * (k[0] * d[0] + k[1] * d[1] + k[2] * d[2])), n2 = 0.5; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) D[a][b] += f * d[a] * d[b] / n2; }
    return D;
  }
  const PATH = [['Γ', [0, 0, 0]], ['X', [1, 0, 0]], ['W', [1, 0.5, 0]], ['L', [0.5, 0.5, 0.5]], ['Γ', [0, 0, 0]], ['K', [0.75, 0.75, 0]]];
  function fccPath(npts) {
    const segs = []; let tot = 0; for (let i = 0; i < PATH.length - 1; i++) { const a = PATH[i][1], b = PATH[i + 1][1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); segs.push([a, b, l, tot]); tot += l; }
    const s = [], k = [], br = [[], [], []], pol = [];
    for (let i = 0; i <= npts; i++) {
      const ss = tot * i / npts; let sg = segs.find((x) => ss <= x[3] + x[2] + 1e-9) || segs[segs.length - 1]; const t = (ss - sg[3]) / sg[2];
      const kk = [0, 1, 2].map((c) => sg[0][c] + t * (sg[1][c] - sg[0][c])); const e = eig3(dynMat(kk));
      s.push(ss); k.push(kk); e.val.forEach((v, j) => br[j].push(Math.sqrt(Math.max(0, v))));
      const kn = Math.hypot(...kk) || 1; pol.push(e.vec.map((v) => Math.abs((v[0] * kk[0] + v[1] * kk[1] + v[2] * kk[2]) / kn)));
    }
    const ticks = []; segs.forEach((x, i) => ticks.push({ s: x[3], label: PATH[i][0] })); ticks.push({ s: tot, label: PATH[PATH.length - 1][0] });
    return { s, k, br, pol, ticks, tot };
  }
  const FP = fccPath(240);
  U.fccPath = fccPath; U.dynMat = dynMat;
  L.define('phonon_3d', {
    choices: [{ k: 'b', zh: '显示的支', en: 'Branch shown', opts: [['0', '最低频率', 'lowest frequency'], ['1', '中间频率', 'middle frequency'], ['2', '最高频率', 'highest frequency']], def: '2' }],
    params: [{ k: 'pos', zh: '沿路径的位置', en: 'Position along path', min: 0, max: 1, step: 0.002, def: 0.3 }],
    model(P) {
      const i = Math.round(P.pos * (FP.s.length - 1)), kk = FP.k[i], e = eig3(dynMat(kk)), b = +P.b;
      const scale = 7.3 / Math.max(...FP.br[2]);           // fit Cu: LA at X ≈ 7.3 THz
      return { i, kk, vec: e.vec[b], nu: Math.sqrt(Math.max(0, e.val[b])) * scale, scale, long: FP.pol[i][b] };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.55);
      const Pp = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0, FP.tot], y: [0, 8.5], xticks: false, yl: 'ν (THz)', title: tr('fcc（Cu）最近邻中心力模型的声子色散', 'Phonon dispersion of fcc (Cu), nearest-neighbour central forces') });
      FP.ticks.forEach((t) => { Pp.vline(t.s, COL.grid, [1, 0]); g.text(t.label, Pp.sx(t.s), Pp.Y0 + 12, { size: 12, bold: true, align: 'center', color: COL.ef }); });
      const cols = [COL.a4, COL.a2, COL.a1];
      for (let b = 0; b < 3; b++) Pp.curve(FP.s, FP.br[b].map((v) => v * M.scale), cols[b], b === +P.b ? 2.6 : 1.4);
      Pp.dot(FP.s[M.i], M.nu, COL.ef, 6);
      g.legend(Pp.X0 + 8, Pp.Y1 + 12, [[COL.a1, tr('最高频率', 'highest frequency'), 'line'], [COL.a2, tr('中间频率', 'middle frequency'), 'line'], [COL.a4, tr('最低频率', 'lowest frequency'), 'line']]);
      // mode animation: atoms of a (001) slab, displacement u = e cos(2π k·r − ωt)
      const r = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr(`k = (${M.kk.map((v) => v.toFixed(2)).join(', ')})·2π/a 的振动模式（顶视 z = 0, ½ 两层）`, `Mode at k = (${M.kk.map((v) => v.toFixed(2)).join(', ')})·2π/a (top view, layers z = 0, ½)`));
      const n = 6, sp = Math.min(r.w, r.h - 80) / (n + 0.5), x0 = r.x + (r.w - sp * n) / 2 + sp / 4, y0 = r.y + 40, amp = sp * 0.2, wt = S.t * 3 * M.nu / 7.3;
      for (const z of [0.5, 0]) for (let i = 0; i <= 2 * n; i++) for (let j = 0; j <= 2 * n; j++) {
        if ((i + j + 2 * z) % 2) continue;
        const R = [i / 2, j / 2, z], ph = 2 * Math.PI * (M.kk[0] * R[0] + M.kk[1] * R[1] + M.kk[2] * R[2]) - wt, c = Math.cos(ph);
        const x = x0 + R[0] * sp + amp * M.vec[0] * c, y = y0 + R[1] * sp + amp * M.vec[1] * c, dz = M.vec[2] * c;
        if (x > r.x + r.w - 6 || y > r.y + r.h - 46) continue;
        U.ball(ctx, x, y, sp * (z ? 0.13 : 0.17) * (1 + 0.35 * dz), z ? '#7fa6cc' : '#d9a066', 1);
      }
      g.text(tr(`偏振 e = (${M.vec.map((v) => v.toFixed(2)).join(', ')})，纵向成分 |ê·k̂| = ${M.long.toFixed(2)}`, `polarisation e = (${M.vec.map((v) => v.toFixed(2)).join(', ')}), longitudinal part |ê·k̂| = ${M.long.toFixed(2)}`), r.x + 12, r.y + r.h - 30, { size: 11.5, color: COL.ef, maxW: r.w - 24 });
      g.text(tr('球的大小随 z 位移变化', 'ball size ∝ z-displacement'), r.x + 12, r.y + r.h - 12, { size: 10.5, color: COL.dim });
    },
    caption(P, M) {
      const lab = FP.ticks.reduce((a, t) => (Math.abs(t.s - FP.s[M.i]) < 0.02 ? t.label : a), '');
      return [`${lab ? `在 ${lab} 点：` : ''}ν = ${M.nu.toFixed(2)} THz。模型用 Cu 的 X 点纵波频率约 7.3 THz 定标，三支声学模按频率排序。沿 Γ–X 和 Γ–L，两支横波简并；一般方向的偏振可以混合。`,
        `${lab ? `At ${lab}: ` : ''}ν = ${M.nu.toFixed(2)} THz. The model is scaled to Cu’s longitudinal X-point frequency of about 7.3 THz. The three acoustic modes are ranked by frequency. The two transverse modes coincide along Γ–X and Γ–L. In general directions the polarizations can mix.`];
    },
  });

  /* ───── phonon_quanta ───── */
  L.define('phonon_quanta', {
    params: [
      { k: 'E', zh: '声子能量 ħω', en: 'Phonon energy ħω', min: 1, max: 80, step: 0.5, def: 20, unit: 'meV' },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 2, max: 1000, def: 300, unit: 'K', log: true },
    ],
    model(P) {
      const x = P.E / 1000 / (KB * P.T), n = 1 / Math.expm1(x);
      return { x, n, Eavg: (n + 0.5) * P.E, cl: KB * P.T * 1000 };
    },
    init(S) { S.q = 0; S.next = 0; },
    step(S, dt, P, M) {           // thermal jumps: sample the occupation from the geometric (Bose) distribution
      S.next -= dt;
      if (S.next <= 0) { S.q = Math.floor(-Math.log1p(-S.R()) / M.x); S.next = 0.35; }
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('一个格波模式 = 一个量子谐振子', 'One lattice mode = one quantum oscillator'));
      const levels = 9, y0 = r.y + r.h - 40, dy = (r.h - 155) / levels, cx = r.x + r.w / 2;
      // parabola
      ctx.strokeStyle = '#5f7894'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = -60; i <= 60; i++) { const u = i / 60, x = cx + u * r.w * 0.42, y = y0 - (levels + 0.3) * dy * u * u; i === -60 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
      for (let n = 0; n < levels; n++) { const y = y0 - (n + 0.5) * dy, half = Math.sqrt((n + 0.5) / (levels + 0.3)) * r.w * 0.42; g.line(cx - half, y, cx + half, y, n === S.q ? COL.ef : '#3f556d', n === S.q ? 2.4 : 1); g.text(`n=${n}`, cx + half + 6, y, { size: 10, color: COL.dim }); }
      for (let i = 0; i < S.q && i < 24; i++) ctx.fillStyle = COL.a3, ctx.beginPath(), ctx.arc(r.x + 20 + (i % 12) * 14, r.y + 36 + Math.floor(i / 12) * 14, 5, 0, 7), ctx.fill();
      g.text(tr(`此刻 ${S.q} 个声子`, `${S.q} phonons right now`), r.x + 14, r.y + 74, { size: 12, color: COL.a3, bold: true });
      if (S.q >= levels) g.text(tr(`超出能级图 ${S.q - levels + 1} 级`, `+${S.q - levels + 1} above ladder`), r.x + 14, r.y + 92, { size: 11, color: COL.ef });
      g.text(`E_n = (n + ½)ħω`, r.x + 14, r.y + r.h - 14, { size: 12, color: COL.ef });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [0, Math.max(3, 1 / M.x * 1.05)], y: [0, Math.max(3.5, (M.n + 0.5) * 1.08)], xl: 'k_BT / ħω', yl: '⟨E⟩ / ħω', title: tr('平均能量：普朗克（量子）vs 能量均分（经典）', 'Mean energy: Planck (quantum) vs equipartition (classical)') });
      Pp.fn((t) => 1 / Math.expm1(1 / Math.max(t, 1e-3)) + 0.5, COL.a1, 2.4);
      Pp.fn((t) => t, COL.h, 1.5, [5, 4]); Pp.fn((t) => 1 / Math.expm1(1 / Math.max(t, 1e-3)), COL.a3, 1.5, [3, 3]);
      Pp.hline(0.5, COL.dim, [2, 3], tr('零点能 ½ħω', 'zero point ½ħω'));
      const t = 1 / M.x; Pp.dot(t, M.n + 0.5, COL.ef, 6);
      g.legend(pr.x + 60, pr.y + 36, [[COL.a1, '⟨E⟩ = (n̄ + ½)ħω', 'line'], [COL.a3, tr('n̄ = 1/(e^{ħω/kT} − 1)（玻色–爱因斯坦）', 'n̄ = 1/(e^{ħω/kT} − 1) (Bose–Einstein)'), 'dash'], [COL.h, tr('经典 k_BT', 'classical k_BT'), 'dash']], pr.w - 70);
    },
    caption(P, M) {
      return [`ħω = ${P.E} meV，k_BT = ${M.cl.toFixed(1)} meV：平均声子数 n̄ = ${sci(M.n, 3)}。${M.x > 3 ? '低温下模式被“冻结”，几乎只剩零点振动——这就是热容在低温趋于零的原因。' : M.x < 0.3 ? '高温下 ⟨E⟩ → k_BT，回到经典能量均分。' : '中间温度：量子与经典之间的过渡。'}`,
        `ħω = ${P.E} meV, k_BT = ${M.cl.toFixed(1)} meV: mean phonon number n̄ = ${sci(M.n, 3)}. ${M.x > 3 ? 'At low T the mode is “frozen out” — only zero-point motion remains, which is why heat capacity vanishes as T → 0.' : M.x < 0.3 ? 'At high T, ⟨E⟩ → k_BT: classical equipartition returns.' : 'In between: the crossover from quantum to classical.'}`];
    },
  });

  /* ───── inelastic_neutron ───── */
  L.define('inelastic_neutron', {
    params: [
      { k: 'q', zh: '约化波矢 ζ（Q = (2+ζ, 0, 0)·2π/a）', en: 'Reduced wavevector ζ (Q = (2+ζ, 0, 0)·2π/a)', min: 0.05, max: 1, step: 0.01, def: 0.4 },
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 5, max: 600, step: 1, def: 300, unit: 'K' },
      { k: 'Ei', zh: '入射中子能量 E_i', en: 'Incident energy E_i', min: 20, max: 100, step: 1, def: 50, unit: 'meV' },
    ],
    model(P) {
      const nuMax = 7.3, nu = nuMax * Math.sin(P.q * Math.PI / 2), E = nu * 4.1357;   // THz → meV (LA, Cu [100])
      const n = 1 / Math.expm1(E / 1000 / (KB * P.T));
      const ki = Math.sqrt(P.Ei / 2.0721), kfC = Math.sqrt(Math.max(0, P.Ei - E) / 2.0721), kfA = Math.sqrt((P.Ei + E) / 2.0721);   // Å⁻¹ (E = 2.0721 k²)
      const Q = (2 + P.q) * 2 * Math.PI / 3.615;
      const allowed = (kf) => kf > 0 && Q >= Math.abs(ki - kf) && Q <= ki + kf;
      const ok = allowed(kfC), okA = allowed(kfA);
      const ang = ok ? Math.acos(clamp((ki * ki + kfC * kfC - Q * Q) / (2 * ki * kfC), -1, 1)) : 0;
      return { nu, E, n, ki, kfC, kfA, ok, okA, ang };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.32);
      // scattering triangle
      const r = g.panel(6, 6, lw, h - 12, tr('散射三角形：Q = k_i − k_f，ħω = E_i − E_f', 'Scattering triangle: Q = k_i − k_f, ħω = E_i − E_f'));
      const fx = M.ok ? M.kfC * Math.cos(M.ang) : 0, fy = M.ok ? M.kfC * Math.sin(M.ang) : 0;
      const minX = Math.min(0, fx), sc = (r.w - 80) / (M.ki - minX);
      const O = [r.x + 40 - minX * sc, r.y + r.h * 0.62];
      const ki = [M.ki * sc, 0], kf = [fx * sc, -fy * sc];
      g.arrow(O[0], O[1], O[0] + ki[0], O[1] + ki[1], COL.e, 2.2); g.text('k_i', O[0] + ki[0] / 2, O[1] + 14, { color: COL.e, bold: true });
      if (M.ok) { g.arrow(O[0], O[1], O[0] + kf[0], O[1] + kf[1], COL.a1, 2.2); g.text('k_f', O[0] + kf[0] / 2 - 22, O[1] + kf[1] / 2, { color: COL.a1, bold: true }); g.arrow(O[0] + kf[0], O[1] + kf[1], O[0] + ki[0], O[1] + ki[1], COL.ef, 2.2); g.text('Q', (2 * O[0] + kf[0] + ki[0]) / 2 + 8, (2 * O[1] + kf[1]) / 2, { color: COL.ef, bold: true }); }
      // flying neutron
      const ph = (S.t * 0.6) % 2, nx = ph < 1 ? O[0] + ki[0] * ph : O[0] + kf[0] * (ph - 1), ny = ph < 1 ? O[1] : O[1] + kf[1] * (ph - 1);
      ctx.fillStyle = '#e6edf3'; ctx.beginPath(); ctx.arc(nx, ny, 5, 0, 7); ctx.fill();
      let y = r.y + r.h - 70;
      g.text(tr(`|k_i| = ${M.ki.toFixed(2)} Å⁻¹，${M.ok ? `|k_f| = ${M.kfC.toFixed(2)} Å⁻¹` : '该 Q 与入射能量不允许产生此声子'}`, `|k_i| = ${M.ki.toFixed(2)} Å⁻¹, ${M.ok ? `|k_f| = ${M.kfC.toFixed(2)} Å⁻¹` : 'phonon creation is forbidden at this Q and incident energy'}`), r.x + 12, y, { size: 11.5, maxW: r.w - 24 }); y += 36;
      g.text(tr('中子能量（meV）≈ 声子能量，波长（Å）≈ 原子间距——同时测 ω 和 q。', 'Neutron energies (meV) ≈ phonon energies and wavelengths (Å) ≈ spacings — so ω and q are measured together.'), r.x + 12, y, { size: 11, color: COL.dim, maxW: r.w - 24 });
      // dispersion with scan
      const dw = Math.round((w - lw - 24) * 0.48);
      const Pd = g.plot({ x: lw + 12, y: 6, w: dw, h: h - 12 }, { x: [0, 1], y: [0, 36], xl: 'ζ (2π/a)', yl: 'ħω (meV)', title: tr('Cu [100] LA 支（简化色散）', 'Cu [100] LA branch (model fit)') });
      Pd.fn((q) => 7.3 * Math.sin(q * Math.PI / 2) * 4.1357, COL.a1, 2);
      Pd.vline(P.q, COL.ef, [4, 3], tr('扫描线', 'scan'));
      const sweep = (S.t * 8) % 36; Pd.dot(P.q, sweep, COL.e, 4); Pd.dot(P.q, M.E, COL.ef, 6);
      // measured spectrum
      const sw = { x: lw + 18 + dw, y: 6, w: w - lw - 24 - dw, h: h - 12 };
      const gam = 1.2, Lz = (x, x0) => 1 / (1 + ((x - x0) / gam) ** 2), I = (e) => (M.ok ? (M.n + 1) * Lz(e, M.E) : 0) + (M.okA ? M.n * Lz(e, -M.E) : 0) + 0.04;
      const Ps = g.plot(sw, { x: [-36, 36], y: [0, Math.max(1.3, (M.n + 1) * 1.15)], xl: tr('能量转移 ħω (meV)', 'energy transfer ħω (meV)'), yl: tr('示意强度', 'Illustrative intensity'), title: tr('玻色权重：产生 (n+1)，湮灭 (n)', 'Bose weights: creation (n+1), annihilation (n)') });
      Ps.fn(I, COL.a3, 2, null, 400);
      if (M.ok) Ps.label(M.E, (M.n + 1) * 1.05, tr('产生声子', 'create'), COL.a3, { align: 'center', size: 10 }); if (M.okA) Ps.label(-M.E, M.n * 1.05 + 0.08, tr('吸收声子', 'absorb'), COL.a3, { align: 'center', size: 10 });
    },
    caption(P, M) {
      if (!M.ok || !M.okA) return [`ħω = ${M.E.toFixed(1)} meV。固定 Q 和当前入射能量下，${!M.ok && !M.okA ? '产生和湮灭峰均' : !M.ok ? '产生峰' : '湮灭峰'}不满足散射运动学条件。`, `ħω = ${M.E.toFixed(1)} meV. At this fixed Q and incident energy, ${!M.ok && !M.okA ? 'both peaks are' : !M.ok ? 'the creation peak is' : 'the annihilation peak is'} kinematically inaccessible.`];
      return [`等 Q 扫描：改变能量转移，当 ħω = ${M.E.toFixed(1)} meV（ν = ${M.nu.toFixed(2)} THz）时中子恰好产生/吸收一个声子，出现峰。两峰之比 n/(n+1) = e^{−ħω/kT} = ${(M.n / (M.n + 1)).toFixed(3)}（细致平衡）——低温下吸收峰消失，因为没有声子可吸收。`,
        `Constant-Q scan: when ħω = ${M.E.toFixed(1)} meV (ν = ${M.nu.toFixed(2)} THz) the neutron creates or absorbs one phonon and a peak appears. Peak ratio n/(n+1) = e^{−ħω/kT} = ${(M.n / (M.n + 1)).toFixed(3)} (detailed balance) — at low T the absorption peak vanishes: there are no phonons to absorb.`].map((s, i) => s + [' 图中只用玻色权重，略去散射矩阵元、k_f/k_i 和仪器分辨率。', ' The model uses Bose weights alone, omitting matrix elements, k_f/k_i and instrumental resolution.'][i]);
    },
  });

  /* ───── raman ───── */
  const RM = { si: ['Si (TO/LO, Γ)', 520.7, 0.5], dia: ['金刚石 / diamond', 1332.5, 0.3], gaas: ['GaAs TO', 268.6, 0.6], gr: ['石墨烯 G / graphene G', 1582, 0.8], quartz: ['α-石英 / quartz A₁', 464, 0.6] };
  L.define('raman', {
    choices: [{ k: 'm', zh: '样品', en: 'Sample', opts: Object.keys(RM).map((k) => [k, RM[k][0], RM[k][0]]), def: 'si' }],
    params: [
      { k: 'T', zh: '温度 T', en: 'Temperature T', min: 20, max: 1200, step: 5, def: 300, unit: 'K' },
      { k: 'lamL', zh: '激光波长', en: 'Laser wavelength', min: 400, max: 800, step: 1, def: 532, unit: 'nm' },
    ],
    model(P) {
      const [n, sh] = RM[P.m], E = sh * 1.23984e-4, n0 = 1 / Math.expm1(E / (KB * P.T));
      const lamS = 1 / (1 / P.lamL - sh * 1e-7), lamA = 1 / (1 / P.lamL + sh * 1e-7);
      return { n, sh, E, n0, ratio: n0 / (n0 + 1), lamS, lamA };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('能级图：经“虚态”的非弹性散射', 'Energy diagram: inelastic scattering via a “virtual state”'));
      const y0 = r.y + r.h - 60, yv = r.y + 70, dv = 34, cols = [r.x + r.w * 0.2, r.x + r.w * 0.5, r.x + r.w * 0.8];
      const lv = (x, y, c, dash) => g.line(x - 34, y, x + 34, y, c, 2, dash);
      [[COL.dim, 'Rayleigh'], [COL.h, 'Stokes'], [COL.a4, tr('反斯托克斯', 'anti-Stokes')]].forEach(([c, lab], i) => {
        const x = cols[i]; lv(x, y0, COL.text); lv(x, y0 - dv, COL.text); lv(x, yv, COL.dim, [4, 3]);
        const from = i === 2 ? y0 - dv : y0, to = i === 1 ? y0 - dv : i === 2 ? y0 : y0;
        g.arrow(x - 10, from, x - 10, yv, COL.photon, 2); g.arrow(x + 10, yv, x + 10, to, c, 2);
        g.text(lab, x, y0 + 24, { size: 11.5, align: 'center', color: c });
      });
      g.text('v = 0', r.x + 8, y0, { size: 10, color: COL.dim }); g.text('v = 1', r.x + 8, y0 - dv, { size: 10, color: COL.dim });
      g.text(tr('虚态', 'virtual'), r.x + 8, yv, { size: 10, color: COL.dim });
      const ph = (S.t * 0.8) % 1;
      g.photon(r.x + 20, r.y + 36, r.x + 20 + (r.w - 40) * ph, r.y + 36, S.t * 8, COL.photon);
      // spectrum
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const X = Math.max(1700, M.sh * 1.3), gm = 4 + M.sh * 0.004;
      const Lz = (x, x0, A) => A / (1 + ((x - x0) / gm) ** 2);
      const Pp = g.plot(pr, { x: [-X, X], y: [0, 1.25], xl: tr('拉曼位移 (cm⁻¹)，正 = Stokes', 'Raman shift (cm⁻¹), positive = Stokes'), yl: tr('强度（瑞利线截顶）', 'intensity (Rayleigh clipped)'), title: tr(`${M.n}：Stokes λ = ${M.lamS.toFixed(1)} nm，反斯托克斯 λ = ${M.lamA.toFixed(1)} nm`, `${M.n}: Stokes λ = ${M.lamS.toFixed(1)} nm, anti-Stokes λ = ${M.lamA.toFixed(1)} nm`) });
      const sN = 1 / (M.n0 + 1);
      Pp.fn((x) => Math.min(1.2, Lz(x, 0, 20)) + Lz(x, M.sh, 1) + Lz(x, -M.sh, M.n0 * sN) + Lz(x, 18, 0.03) + Lz(x, -18, 0.03), COL.a1, 2, null, 600);
      Pp.label(M.sh, 1.06, `+${M.sh} cm⁻¹`, COL.h, { align: 'center' }); Pp.label(-M.sh, M.n0 * sN + 0.08, `−${M.sh} cm⁻¹`, COL.a4, { align: 'center' });
      Pp.label(60, 1.18, tr('瑞利线 + 布里渊线（间距放大）', 'Rayleigh + Brillouin lines (spacing exaggerated)'), COL.dim, { size: 10 });
    },
    caption(P, M) {
      return [`光子把一个光学声子（q ≈ 0，${M.sh} cm⁻¹ = ${(M.E * 1000).toFixed(1)} meV）产生（Stokes）或吸收（反斯托克斯）。强度比 忽略散射光频率因子时，I_aS/I_S ≈ n/(n+1) = e^{−ħΩ/kT} = ${M.ratio.toFixed(3)}，可当温度计用。因为光的波矢远小于布里渊区，一级拉曼只看到区中心声子。`,
        `The photon creates (Stokes) or absorbs (anti-Stokes) an optical phonon (q ≈ 0, ${M.sh} cm⁻¹ = ${(M.E * 1000).toFixed(1)} meV). Neglecting the scattered-light frequency factor, I_aS/I_S ≈ n/(n+1) = e^{−ħΩ/kT} = ${M.ratio.toFixed(3)} — a thermometer. Light’s wavevector is tiny compared with the zone, so first-order Raman sees only zone-centre phonons.`].map((s, i) => s + [' 定量测温还需按探测方式校正频率因子和仪器响应。', ' Quantitative thermometry also corrects for the detection-dependent frequency factor and instrument response.'][i]);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
