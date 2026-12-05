/* 格物 SolidLab — ported from 能带 BandLab — labs: crystal structure & lattice vibrations (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr, view3, ball } = U;

  /* ── shared 3D helpers ── */
  const CUBE_E = [[0, 0, 0, 1, 0, 0], [0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1], [1, 1, 0, 0, 1, 0], [1, 1, 0, 1, 0, 0], [1, 1, 0, 1, 1, 1],
    [1, 0, 1, 0, 0, 1], [1, 0, 1, 1, 1, 1], [1, 0, 1, 1, 0, 0], [0, 1, 1, 0, 0, 1], [0, 1, 1, 1, 1, 1], [0, 1, 1, 0, 1, 0]];
  function cube(g, V, c, lw, dash) { for (const e of CUBE_E) { const a = V(e[0] - 0.5, e[1] - 0.5, e[2] - 0.5), b = V(e[3] - 0.5, e[4] - 0.5, e[5] - 0.5); g.line(a[0], a[1], b[0], b[1], c || '#4a5a70', lw || 1, dash); } }
  const FCC = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
  function cellAtoms(kind) {          // atoms within / on the conventional cube (fractional coords 0…1), sub = sublattice index
    const out = [], add = (x, y, z, sub) => { if (x <= 1.0001 && y <= 1.0001 && z <= 1.0001) out.push([x, y, z, sub]); };
    const corners = []; for (let i = 0; i < 8; i++) corners.push([i & 1, (i >> 1) & 1, (i >> 2) & 1]);
    if (kind === 'sc') corners.forEach((p) => add(...p, 0));
    if (kind === 'bcc') { corners.forEach((p) => add(...p, 0)); add(0.5, 0.5, 0.5, 1); }
    if (kind === 'fcc' || kind === 'diamond' || kind === 'zb') {
      corners.forEach((p) => add(...p, 0));
      for (const f of [[0.5, 0.5, 0], [0.5, 0.5, 1], [0.5, 0, 0.5], [0.5, 1, 0.5], [0, 0.5, 0.5], [1, 0.5, 0.5]]) add(...f, 0);
      if (kind !== 'fcc') for (const f of FCC) add(f[0] + 0.25, f[1] + 0.25, f[2] + 0.25, 1);
    }
    return out;
  }
  function drawAtoms(g, V, atoms, rad, cols, bonds) {
    const P = atoms.map((a) => { const s = V(a[0] - 0.5, a[1] - 0.5, a[2] - 0.5); return { s, a }; });
    if (bonds) for (const [i, j] of bonds) { const a = P[i].s, b = P[j].s; g.line(a[0], a[1], b[0], b[1], '#8a97a8', 2.2); }
    P.slice().sort((p, q) => q.s[2] - p.s[2]).forEach((p) => U.ball(g.ctx, p.s[0], p.s[1], rad * (1 - 0.12 * p.s[2]), cols[p.a[3]] || cols[0], 1));
    return P;
  }
  function nnBonds(atoms, dmax) {
    const b = [];
    for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
      const d = Math.hypot(atoms[i][0] - atoms[j][0], atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2]);
      if (d < dmax && atoms[i][3] !== atoms[j][3]) b.push([i, j]);
    }
    return b;
  }

  /* ───── lattice_basis ───── */
  const LAT = {
    sc: { n: 1, cn: 6, apf: 0.524, zh: '简单立方', en: 'simple cubic' },
    bcc: { n: 2, cn: 8, apf: 0.680, zh: '体心立方', en: 'body-centred cubic' },
    fcc: { n: 4, cn: 12, apf: 0.740, zh: '面心立方', en: 'face-centred cubic' },
    diamond: { n: 8, cn: 4, apf: 0.340, zh: '金刚石（fcc + 2 原子基元）', en: 'diamond (fcc + 2-atom basis)' },
  };
  L.define('bravais_lattice', {
    choices: [{ k: 'lat', zh: '三维晶格', en: '3D lattice', opts: [['sc', '简单立方', 'SC'], ['bcc', '体心立方', 'BCC'], ['fcc', '面心立方', 'FCC'], ['diamond', '金刚石', 'Diamond']], def: 'fcc' }],
    params: [
      { k: 'gam', zh: '二维格子夹角 γ', en: '2D lattice angle γ', min: 60, max: 120, step: 1, def: 90, unit: '°' },
      { k: 'ratio', zh: '|a₂| / |a₁|', en: '|a₂| / |a₁|', min: 0.6, max: 1.6, step: 0.01, def: 1 },
      { k: 'bx', zh: '基元第二个原子位置', en: 'Second basis atom offset', min: 0, max: 0.5, step: 0.01, def: 0.3 },
    ],
    model(P) { return LAT[P.lat]; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.46);
      const r = g.panel(6, 6, lw, h - 12, tr('惯用晶胞（自动旋转）', 'Conventional cell (auto-rotating)'));
      const V = view3(r.x + r.w / 2, r.y + r.h / 2 + 10, Math.min(r.w, r.h) * 0.42, 0.6 + S.t * 0.35, 0.42);
      cube(g, V);
      const atoms = cellAtoms(P.lat);
      const bonds = P.lat === 'diamond' ? nnBonds(atoms, 0.44) : null;
      drawAtoms(g, V, atoms, P.lat === 'diamond' ? 9 : 14, ['#7fb3e6', P.lat === 'bcc' ? '#f2a65a' : '#e6a0c4'], bonds);
      g.text(tr(`${M.zh}：每个惯用晶胞 ${M.n} 个原子 · 配位数 ${M.cn} · 堆积率 ${(M.apf * 100).toFixed(1)}%`, `${M.en}: ${M.n} atoms / conventional cell · coordination ${M.cn} · packing ${(M.apf * 100).toFixed(1)}%`), r.x + 10, r.y + r.h - 14, { size: 11.5, color: COL.ef });
      // right: 2D "lattice + basis = crystal"
      const x0 = lw + 14, pw = (w - x0 - 8) / 3;
      const gam = P.gam * Math.PI / 180, a1 = [1, 0], a2 = [P.ratio * Math.cos(gam), P.ratio * Math.sin(gam)];
      const bas = [[0, 0], [P.bx, P.bx * 0.6]];
      const titles = [tr('布拉菲格子（点阵）', 'Bravais lattice (points)'), tr('基元（原子团）', 'Basis (motif)'), tr('= 晶体结构', '= crystal structure')];
      for (let pi = 0; pi < 3; pi++) {
        const rp = g.panel(x0 + pi * pw, 6, pw - 6, h * 0.62, titles[pi]);
        const sc = 34, cx = rp.x + rp.w / 2, cy = rp.y + rp.h / 2 + 8;
        g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(rp.x + 1, rp.y + 22, rp.w - 2, rp.h - 23); g.ctx.clip();
        if (pi === 1) {
          g.ctx.fillStyle = '#7fb3e6'; g.ctx.beginPath(); g.ctx.arc(cx, cy, 8, 0, 7); g.ctx.fill();
          g.ctx.fillStyle = '#f2a65a'; g.ctx.beginPath(); g.ctx.arc(cx + bas[1][0] * sc * 2, cy - bas[1][1] * sc * 2, 6, 0, 7); g.ctx.fill();
          g.text('+', rp.x - 3, cy, { size: 18, color: COL.dim, align: 'center' });
        } else {
          for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
            const X = cx + sc * (i * a1[0] + j * a2[0]), Y = cy - sc * (i * a1[1] + j * a2[1]);
            if (X < rp.x - 20 || X > rp.x + rp.w + 20 || Y < rp.y || Y > rp.y + rp.h + 20) continue;
            if (pi === 0) { g.ctx.fillStyle = COL.text; g.ctx.beginPath(); g.ctx.arc(X, Y, 2.6, 0, 7); g.ctx.fill(); }
            else {
              g.ctx.fillStyle = '#7fb3e6'; g.ctx.beginPath(); g.ctx.arc(X, Y, 5, 0, 7); g.ctx.fill();
              g.ctx.fillStyle = '#f2a65a'; g.ctx.beginPath(); g.ctx.arc(X + bas[1][0] * sc, Y - bas[1][1] * sc, 4, 0, 7); g.ctx.fill();
            }
          }
          // primitive cell
          const o = [cx, cy], p1 = [cx + sc * a1[0], cy - sc * a1[1]], p2 = [cx + sc * a2[0], cy - sc * a2[1]], p3 = [p1[0] + p2[0] - cx, p1[1] + p2[1] - cy];
          g.ctx.fillStyle = 'rgba(255,209,102,0.12)'; g.ctx.beginPath(); g.ctx.moveTo(...o); g.ctx.lineTo(...p1); g.ctx.lineTo(...p3); g.ctx.lineTo(...p2); g.ctx.closePath(); g.ctx.fill();
          if (pi === 0) { g.arrow(cx, cy, p1[0], p1[1], COL.ef, 2); g.arrow(cx, cy, p2[0], p2[1], COL.a1, 2); g.text('a₁', p1[0] + 4, p1[1] + 8, { color: COL.ef }); g.text('a₂', p2[0] - 14, p2[1] - 6, { color: COL.a1 }); }
          if (pi === 2) g.text('=', rp.x - 3, cy, { size: 18, color: COL.dim, align: 'center' });
        }
        g.ctx.restore();
      }
      // 2D lattice type
      const sq = Math.abs(P.ratio - 1) < 0.02, rt = Math.abs(P.gam - 90) < 1, hx = sq && (Math.abs(P.gam - 60) < 1 || Math.abs(P.gam - 120) < 1);
      const cen = !sq && Math.abs(P.ratio * Math.cos(gam) - 0.5) < 0.02;
      const type = hx ? tr('六角格子', 'hexagonal') : sq && rt ? tr('正方格子', 'square') : rt ? tr('长方格子', 'rectangular') : (sq || cen) ? tr('有心长方格子', 'centred rectangular') : tr('斜方格子（最一般）', 'oblique (most general)');
      const ib = g.panel(x0, h * 0.62 + 12, w - x0 - 8, h - h * 0.62 - 18, tr('二维只有 5 种布拉菲格子；三维有 14 种', 'Only 5 Bravais lattices exist in 2D; 14 in 3D'));
      g.text(tr('当前二维格子：', 'Current 2D lattice: ') + type, ib.x + 12, ib.y + 36, { size: 14, color: COL.ef, bold: true });
      g.text(tr('点阵描述"平移对称性"（所有等价位置），基元描述"每个格点上放什么"。同一个点阵配上不同基元，得到不同晶体：Si 与 GaAs 都是面心立方点阵，只是两原子基元不同。',
        'The lattice encodes translational symmetry (all equivalent positions); the basis is what sits on every point. The same lattice with different bases gives different crystals: Si and GaAs are both FCC lattices with a two-atom basis.'), ib.x + 12, ib.y + 62, { size: 12, color: COL.text, maxW: ib.w - 24 });
    },
    caption(P, M) { return [`${M.zh}：每晶胞 ${M.n} 原子，配位数 ${M.cn}。注意金刚石结构不是布拉菲格子——它是 fcc 点阵加两原子基元。`, `${M.en}: ${M.n} atoms per cell, coordination ${M.cn}. Diamond is not a Bravais lattice — it is the FCC lattice with a two-atom basis.`]; },
  });

  /* ───── diamond_zincblende ───── */
  const ZB = { si: ['Si', 0.5431, '#7fb3e6', '#7fb3e6', 'Si', 'Si'], ge: ['Ge', 0.5658, '#a6c8a0', '#a6c8a0', 'Ge', 'Ge'], c: ['C (金刚石)', 0.3567, '#dddddd', '#dddddd', 'C', 'C'], gaas: ['GaAs', 0.5653, '#7ee787', '#d2a8ff', 'Ga', 'As'], inp: ['InP', 0.5869, '#ffa657', '#79c0ff', 'In', 'P'] };

  /* ───── miller_indices ───── */
  function planePoly(hkl, n) {        // polygon of plane h x + k y + l z = n inside the unit cube
    const pts = [];
    for (const e of CUBE_E) {
      const A = e.slice(0, 3), B = e.slice(3), fa = hkl[0] * A[0] + hkl[1] * A[1] + hkl[2] * A[2] - n, fb = hkl[0] * B[0] + hkl[1] * B[1] + hkl[2] * B[2] - n;
      if (fa === 0) pts.push(A); if (fb === 0) pts.push(B);
      if (fa * fb < 0) { const t = fa / (fa - fb); pts.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1]), A[2] + t * (B[2] - A[2])]); }
    }
    const uniq = []; pts.forEach((p) => { if (!uniq.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6)) uniq.push(p); });
    if (uniq.length < 3) return [];
    const c = [0, 1, 2].map((i) => uniq.reduce((s, p) => s + p[i], 0) / uniq.length);
    const nrm = hkl, ref = Math.abs(nrm[0]) < 0.9 * Math.hypot(...nrm) ? [1, 0, 0] : [0, 1, 0];
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const u = cr(nrm, ref), v = cr(nrm, u);
    return uniq.map((p) => { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return [Math.atan2(d[0] * v[0] + d[1] * v[1] + d[2] * v[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2]), p]; }).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  const ib = (v) => (v < 0 ? String(-v) + '̅' : String(v));

  /* ───── reciprocal_lattice ───── */
  function bzPoly(b1, b2, nmax) {     // Wigner–Seitz cell of the origin by half-plane clipping
    let poly = [[-50, -50], [50, -50], [50, 50], [-50, 50]];
    for (let i = -nmax; i <= nmax; i++) for (let j = -nmax; j <= nmax; j++) {
      if (!i && !j) continue;
      const G = [i * b1[0] + j * b2[0], i * b1[1] + j * b2[1]], G2 = (G[0] * G[0] + G[1] * G[1]) / 2;
      const inside = (p) => p[0] * G[0] + p[1] * G[1] <= G2;
      const out = [];
      for (let k = 0; k < poly.length; k++) {
        const A = poly[k], B = poly[(k + 1) % poly.length], ia = inside(A), ibb = inside(B);
        if (ia) out.push(A);
        if (ia !== ibb) { const fa = A[0] * G[0] + A[1] * G[1] - G2, fb = B[0] * G[0] + B[1] * G[1] - G2, t = fa / (fa - fb); out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]); }
      }
      poly = out;
    }
    return poly;
  }
  const BZ3 = (() => {   // fcc first Brillouin zone (truncated octahedron), units of 2π/a
    const v = [], perm = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const p of perm) for (const s1 of [1, -1]) for (const s2 of [1, -1]) { const c = [0, 0, 0]; c[p[0]] = s1; c[p[1]] = s2 * 0.5; c[p[2]] = 0; if (!v.some((q) => q[0] === c[0] && q[1] === c[1] && q[2] === c[2])) v.push(c); }
    const e = []; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (Math.abs(Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]) - Math.SQRT1_2) < 1e-6) e.push([i, j]);
    return { v, e };
  })();
  L.define('reciprocal_lattice', {
    choices: [{ k: 'mode', zh: '视图', en: 'View', opts: [['2d', '二维：正格子 ↔ 倒格子', '2D: real ↔ reciprocal'], ['3d', '三维：fcc 的第一布里渊区', '3D: FCC first Brillouin zone']], def: '2d' }],
    params: [
      { k: 'gam', zh: '正格子夹角 γ', en: 'Real-space angle γ', min: 60, max: 120, step: 1, def: 90, unit: '°' },
      { k: 'ratio', zh: '|a₂| / |a₁|', en: '|a₂| / |a₁|', min: 0.6, max: 1.6, step: 0.01, def: 1 },
      { k: 'zones', zh: '显示布里渊区数', en: 'Zones shown', min: 1, max: 4, step: 1, def: 3 },
    ],
    model(P) {
      const gm = P.gam * Math.PI / 180, a1 = [1, 0], a2 = [P.ratio * Math.cos(gm), P.ratio * Math.sin(gm)];
      const det = a1[0] * a2[1] - a1[1] * a2[0];
      const b1 = [a2[1] / det, -a2[0] / det], b2 = [-a1[1] / det, a1[0] / det];   // units of 2π
      const pts = []; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) pts.push([i * b1[0] + j * b2[0], i * b1[1] + j * b2[1]]);
      return { a1, a2, b1, b2, bz: bzPoly(b1, b2, 2), pts, area: Math.abs(det) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h;
      if (P.mode === '3d') {
        const r = g.panel(6, 6, w * 0.58, h - 12, tr('fcc 正格子（Si、GaAs）的第一布里渊区：截角八面体', 'First Brillouin zone of the FCC lattice (Si, GaAs): truncated octahedron'));
        const V = view3(r.x + r.w / 2, r.y + r.h / 2 + 8, Math.min(r.w, r.h) * 0.3, 0.5 + S.t * 0.3, 0.35);
        const vs = BZ3.v.map((p) => V(...p));
        BZ3.e.forEach(([i, j]) => { const back = (vs[i][2] + vs[j][2]) / 2 > 0; g.line(vs[i][0], vs[i][1], vs[j][0], vs[j][1], back ? '#3e5670' : COL.ec, back ? 1 : 1.8, back ? [3, 3] : null); });
        const pt = (p, lab, c) => { const s = V(...p); g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(s[0], s[1], 4, 0, 7); g.ctx.fill(); g.text(lab, s[0] + 6, s[1] - 6, { size: 13, color: c, bold: true }); return s; };
        const G0 = pt([0, 0, 0], 'Γ', COL.ef), X = pt([1, 0, 0], 'X', COL.a1), Lp = pt([0.5, 0.5, 0.5], 'L', COL.a3), K = pt([0.75, 0.75, 0], 'K', COL.a2), W = pt([1, 0.5, 0], 'W', COL.a4);
        [[X, COL.a1], [Lp, COL.a3], [K, COL.a2]].forEach(([s, c]) => g.line(G0[0], G0[1], s[0], s[1], c, 1.2, [5, 3]));
        void W;
        const ir = g.panel(w * 0.58 + 12, 6, w * 0.42 - 18, h - 12, tr('高对称点（单位 2π/a）', 'High-symmetry points (units 2π/a)'));
        const rows = [['Γ', '(0, 0, 0)', tr('区中心：GaAs 导带底、所有价带顶', 'zone centre: GaAs CBM, all VBMs')], ['X', '(1, 0, 0)', tr('Si 导带底在 Γ→X 的 85% 处（Δ 谷）', 'Si CBM at 85% of Γ→X (Δ valleys)')], ['L', '(½, ½, ½)', tr('Ge 导带底（L 谷）', 'Ge CBM (L valleys)')], ['K', '(¾, ¾, 0)', tr('六边形面上的棱中点', 'mid-edge of hexagonal faces')], ['W', '(1, ½, 0)', tr('顶点', 'corner')]];
        rows.forEach(([n, c, d], i) => { g.text(n, ir.x + 14, ir.y + 42 + i * 44, { size: 15, bold: true, color: COL.ef }); g.text(c, ir.x + 44, ir.y + 42 + i * 44, { size: 12.5 }); g.text(d, ir.x + 44, ir.y + 60 + i * 44, { size: 11.5, color: COL.dim, maxW: ir.w - 56 }); });
        g.text(tr('fcc 的倒格子是 bcc；其维格纳–塞茨原胞就是这个截角八面体（8 个六边形面 + 6 个正方形面）。', 'The reciprocal of FCC is BCC; its Wigner–Seitz cell is this truncated octahedron (8 hexagons + 6 squares).'), ir.x + 14, ir.y + ir.h - 44, { size: 11.5, maxW: ir.w - 28 });
        return;
      }
      const lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('正格子 a₁, a₂', 'Real lattice a₁, a₂'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 6, sc = 52;
      g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); g.ctx.clip();
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const X = cx + sc * (i * M.a1[0] + j * M.a2[0]), Y = cy - sc * (i * M.a1[1] + j * M.a2[1]); g.ctx.fillStyle = COL.text; g.ctx.beginPath(); g.ctx.arc(X, Y, 3, 0, 7); g.ctx.fill(); }
      g.arrow(cx, cy, cx + sc * M.a1[0], cy - sc * M.a1[1], COL.ef, 2); g.arrow(cx, cy, cx + sc * M.a2[0], cy - sc * M.a2[1], COL.a1, 2);
      g.ctx.restore();
      g.text('a₁', cx + sc * M.a1[0] + 4, cy - sc * M.a1[1] + 10, { color: COL.ef }); g.text('a₂', cx + sc * M.a2[0] - 16, cy - sc * M.a2[1] - 6, { color: COL.a1 });
      // reciprocal with zone colouring
      const rr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('倒格子 b₁, b₂ 与布里渊区（aᵢ·bⱼ = 2πδᵢⱼ）', 'Reciprocal lattice b₁, b₂ and Brillouin zones (aᵢ·bⱼ = 2πδᵢⱼ)'));
      const kx0 = rr.x + rr.w / 2, ky0 = rr.y + rr.h / 2 + 8, ks = 96;
      const zc = ['#24486e', '#2d6a4f', '#6f2b35', '#5b4a8a'];
      const step = 5, near = M.pts.filter((p) => Math.hypot(p[0], p[1]) < 4.5);
      for (let px = rr.x + 1; px < rr.x + rr.w - 1; px += step) for (let py = rr.y + 22; py < rr.y + rr.h - 1; py += step) {
        const k = [(px + step / 2 - kx0) / ks, -(py + step / 2 - ky0) / ks], k2 = k[0] * k[0] + k[1] * k[1];
        let z = 1; for (const G of near) { if (!G[0] && !G[1]) continue; const d2 = (k[0] - G[0]) ** 2 + (k[1] - G[1]) ** 2; if (d2 < k2) z++; }
        if (z <= P.zones) { g.ctx.fillStyle = zc[z - 1]; g.ctx.globalAlpha = 0.55; g.ctx.fillRect(px, py, step, step); g.ctx.globalAlpha = 1; }
      }
      g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(rr.x + 1, rr.y + 22, rr.w - 2, rr.h - 23); g.ctx.clip();
      g.ctx.strokeStyle = COL.ef; g.ctx.lineWidth = 2; g.ctx.beginPath(); M.bz.forEach((p, i) => (i ? g.ctx.lineTo(kx0 + ks * p[0], ky0 - ks * p[1]) : g.ctx.moveTo(kx0 + ks * p[0], ky0 - ks * p[1]))); g.ctx.closePath(); g.ctx.stroke();
      M.pts.forEach((p) => { g.ctx.fillStyle = '#e6edf3'; g.ctx.beginPath(); g.ctx.arc(kx0 + ks * p[0], ky0 - ks * p[1], 3, 0, 7); g.ctx.fill(); });
      g.arrow(kx0, ky0, kx0 + ks * M.b1[0], ky0 - ks * M.b1[1], COL.ef, 2); g.arrow(kx0, ky0, kx0 + ks * M.b2[0], ky0 - ks * M.b2[1], COL.a1, 2);
      g.ctx.restore();
      g.text('b₁', kx0 + ks * M.b1[0] + 4, ky0 - ks * M.b1[1] + 10, { color: COL.ef }); g.text('b₂', kx0 + ks * M.b2[0] + 4, ky0 - ks * M.b2[1] - 8, { color: COL.a1 });
      g.legend(rr.x + 10, rr.y + rr.h - 12, zc.slice(0, P.zones).map((c, i) => [c, tr(`第 ${i + 1} 区`, `zone ${i + 1}`), 'dot']));
    },
    caption(P, M) {
      if (P.mode === '3d') return ['三维：fcc 的第一布里渊区。能带图 E(k) 就是沿 L–Γ–X–K–Γ 这些高对称线画的。', '3D: first Brillouin zone of FCC. Band structures E(k) are plotted along the lines L–Γ–X–K–Γ.'];
      const ang = Math.acos((M.b1[0] * M.b2[0] + M.b1[1] * M.b2[1]) / Math.hypot(...M.b1) / Math.hypot(...M.b2)) * 180 / Math.PI;
      return [`b₁ ⟂ a₂、b₂ ⟂ a₁；倒格子夹角 ${ang.toFixed(0)}°。每个布里渊区面积都等于 (2π)²/A = ${(1 / M.area).toFixed(2)}·(2π/a)²：正格子越大，倒格子越小。`, `b₁ ⟂ a₂ and b₂ ⟂ a₁; reciprocal angle ${ang.toFixed(0)}°. Every Brillouin zone has the same area (2π)²/A = ${(1 / M.area).toFixed(2)}·(2π/a)²: a bigger real cell means a smaller reciprocal cell.`];
    },
  });

  /* ───── xray_diffraction ───── */
  function sfac(hkl, kind) {         // |F|² with atomic form factors fA, fB (∝ Z, no angle dependence — schematic)
    const [h, k, l] = hkl, fA = 14, fB = kind === 'zb' ? 33 : 14, fA2 = kind === 'zb' ? 31 : 14;
    const sum = (pts) => { let re = 0, im = 0; for (const [x, y, z, f] of pts) { const ph = 2 * Math.PI * (h * x + k * y + l * z); re += f * Math.cos(ph); im += f * Math.sin(ph); } return re * re + im * im; };
    if (kind === 'sc') return sum([[0, 0, 0, fA]]);
    if (kind === 'bcc') return sum([[0, 0, 0, fA], [0.5, 0.5, 0.5, fA]]);
    const f = FCC.map((p) => [...p, fA2]);
    if (kind === 'fcc') return sum(f);
    return sum(f.concat(FCC.map((p) => [p[0] + 0.25, p[1] + 0.25, p[2] + 0.25, fB])));
  }
  function xrdPeaks(kind, a, lam) {
    const seen = {}, out = [];
    const hmax = Math.floor(2 * a / lam);   // N = h²+k²+l² ≤ (2a/λ)² reaches every line up to 2θ = 180°
    for (let h = 0; h <= hmax; h++) for (let k = 0; k <= h; k++) for (let l = 0; l <= k; l++) {
      if (!h && !k && !l) continue;
      const N = h * h + k * k + l * l, d = a / Math.sqrt(N), s = lam / (2 * d); if (s >= 1) continue;
      const F2 = sfac([h, k, l], kind); if (F2 < 1e-6) continue;
      const th = Math.asin(s), key = N + ':' + Math.round(F2);
      const mult = new Set(); for (const p of [[h, k, l], [h, l, k], [k, h, l], [k, l, h], [l, h, k], [l, k, h]]) for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) mult.add([p[0] * sx, p[1] * sy, p[2] * sz].join());
      const LP = (1 + Math.cos(2 * th) ** 2) / (Math.sin(th) ** 2 * Math.cos(th));
      // families with the same h²+k²+l² (e.g. (330) & (411)) diffract at the same angle: sum them into one line
      const I = F2 * mult.size * LP;
      if (seen[N]) { seen[N].I += I; seen[N].also.push([h, k, l]); continue; }
      void key; seen[N] = { hkl: [h, k, l], also: [], d, tt: 2 * th * 180 / Math.PI, I }; out.push(seen[N]);
    }
    const mx = Math.max(...out.map((p) => p.I), 1); out.forEach((p) => { p.I /= mx; });
    return out.sort((a, b) => a.tt - b.tt);
  }
  L.define('bragg_laue', {
    choices: [{ k: 'kind', zh: '结构', en: 'Structure', opts: [['sc', '简单立方', 'SC'], ['bcc', '体心立方', 'BCC'], ['fcc', '面心立方', 'FCC'], ['diamond', '金刚石 (Si)', 'Diamond (Si)'], ['zb', '闪锌矿 (GaAs)', 'Zinc blende (GaAs)']], def: 'diamond' }],
    params: [
      { k: 'a', zh: '晶格常数 a', en: 'Lattice constant a', min: 0.3, max: 0.7, step: 0.0001, def: 0.5431, unit: 'nm' },
      { k: 'lam', zh: 'X 射线波长 λ', en: 'X-ray wavelength λ', min: 0.07, max: 0.23, step: 0.0001, def: 0.15406, unit: 'nm' },
    ],
    model(P) { return { pk: xrdPeaks(P.kind, P.a, P.lam) }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.38);
      const tt = 20 + ((S.t * 9) % 100), th = tt / 2 * Math.PI / 180;    // detector sweep 20°…120°
      const pk = M.pk.find((p) => Math.abs(p.tt - tt) < 0.9);
      // left: Bragg geometry on the strongest-matching plane set
      const r = g.panel(6, 6, lw, h - 12, tr('布拉格反射：2d sinθ = nλ', 'Bragg reflection: 2d sinθ = nλ'));
      const d = pk ? pk.d : M.pk[0] ? M.pk[0].d : P.a, sc = 160 / Math.max(d, 0.05) * 0.18;
      const cx = r.x + r.w / 2, base = r.y + r.h * 0.62, sp = clamp(d * sc, 12, 60);
      for (let i = 0; i < 4; i++) { const y = base + i * sp; g.line(r.x + 20, y, r.x + r.w - 20, y, '#4a5a70', 1); for (let x = r.x + 30; x < r.x + r.w - 20; x += 22) { g.ctx.fillStyle = '#7fb3e6'; g.ctx.beginPath(); g.ctx.arc(x, y, 3.2, 0, 7); g.ctx.fill(); } }
      const L0 = 150, col = pk ? COL.ef : COL.dim;
      for (let i = 0; i < 2; i++) {
        const y = base + i * sp, ix = cx - i * sp / Math.tan(th) * 0;
        g.photon(ix - L0 * Math.cos(th), y - L0 * Math.sin(th) - i * 0, ix, y, S.t * 8, COL.photon);
        g.photon(ix, y, ix + L0 * Math.cos(th), y - L0 * Math.sin(th), S.t * 8, col);
      }
      g.text(tr(`θ = ${(tt / 2).toFixed(1)}°   程差 2d sinθ = ${(2 * d * Math.sin(th) / P.lam).toFixed(2)} λ`, `θ = ${(tt / 2).toFixed(1)}°   path difference 2d sinθ = ${(2 * d * Math.sin(th) / P.lam).toFixed(2)} λ`), r.x + 12, r.y + 34, { size: 12, color: col });
      g.text(pk ? tr(`相长干涉！(${pk.hkl.join('')}) 面，d = ${(pk.d * 10).toFixed(3)} Å`, `Constructive! (${pk.hkl.join('')}) planes, d = ${(pk.d * 10).toFixed(3)} Å`) : tr('相位不匹配 → 各层反射相互抵消', 'Phases mismatch → reflections cancel'), r.x + 12, r.y + 54, { size: 12, color: col, bold: !!pk });
      // right: diffractogram
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [20, 120], y: [0, 1.15], title: tr('衍射谱（结构因子 × 多重度 × 洛伦兹–偏振因子）', 'Diffractogram (structure factor × multiplicity × Lorentz–polarisation)'), xl: '2θ (°)', yl: tr('相对强度', 'rel. intensity') });
      const xs = [], ys = []; for (let x = 20; x <= 120; x += 0.05) { let y = 0; for (const p of M.pk) y += p.I * Math.exp(-((x - p.tt) ** 2) / (2 * 0.12 ** 2)); xs.push(x); ys.push(y); }
      Pp.curve(xs, ys, COL.a4, 1.6);
      // label by prominence; stagger labels that would collide
      // strongest lines first; each label takes the lowest free slot above its peak, measured as a pixel box
      const boxes = []; g.font(10);
      M.pk.filter((p) => p.tt >= 20 && p.tt <= 120 && p.I >= 0.015).slice().sort((a, b) => b.I - a.I).forEach((p) => {
        const s = p.hkl.join('') + (p.also.length ? '/' + p.also.map((q) => q.join('')).join('/') : ''), wd = g.ctx.measureText(s).width + 4, px = clamp(Pp.sx(p.tt), Pp.X0 + wd / 2 + 1, Pp.X1 - wd / 2 - 1);
        for (let yv = p.I + 0.06; yv <= 1.1; yv += 0.07) {
          const py = Pp.sy(yv), b = [px - wd / 2, px + wd / 2, py - 7, py + 7];
          if (b[0] < Pp.X0 || b[1] > Pp.X1) continue;
          if (boxes.some((o) => b[0] < o[1] && b[1] > o[0] && b[2] < o[3] && b[3] > o[2])) continue;
          boxes.push(b); Pp.label(p.tt, yv, s, p.I < 0.03 ? COL.h : COL.text, { size: 10, align: 'center' }); break;
        }
      });
      Pp.vline(tt, COL.ef, [2, 3], tr('探测器', 'detector'));
    },
    caption(P, M) {
      const vis = M.pk.filter((p) => p.tt >= 20 && p.tt <= 120), below = M.pk.length - vis.length - M.pk.filter((p) => p.tt > 120).length;
      const first = vis.slice(0, 4).map((p) => `(${p.hkl.join('')}) ${p.tt.toFixed(2)}°`).join(', ') + (below > 0 ? ` (+${below} < 20°)` : '');
      const note = { sc: ['简单立方：所有 (hkl) 都出现。', 'SC: every (hkl) appears.'], bcc: ['体心立方：h+k+l 为奇数时消光。', 'BCC: h+k+l odd is extinct.'], fcc: ['面心立方：h,k,l 奇偶混合时消光。', 'FCC: mixed-parity h,k,l are extinct.'], diamond: ['金刚石：除 fcc 消光外，全偶且 h+k+l = 4n+2 的 (200)(222) 也消光。', 'Diamond: on top of FCC rules, all-even with h+k+l = 4n+2 — (200), (222) — vanish.'], zb: ['闪锌矿：(200) 不再消光，只是很弱（强度 ∝ (f_Ga − f_As)²）。', 'Zinc blende: (200) is no longer extinct, just weak (∝ (f_Ga − f_As)²).'] }[P.kind];
      return [`${note[0]} 20°–120° 扫描内的前几个峰：${first}。`, `${note[1]} First peaks in the 20°–120° scan: ${first}.`];
    },
  });

  /* ───── phonons ───── */
  L.define('diatomic_chain', {
    choices: [{ k: 'br', zh: '支', en: 'Branch', opts: [['ac', '声学支', 'acoustic'], ['op', '光学支', 'optical']], def: 'ac' }],
    params: [
      { k: 'q', zh: '波矢 q', en: 'Wavevector q', min: 0.02, max: 1, step: 0.01, def: 0.3, unit: 'π/a' },
      { k: 'mr', zh: '质量比 M₂/M₁', en: 'Mass ratio M₂/M₁', min: 1, max: 5, step: 0.05, def: 2.4 },
    ],
    model(P) {
      const C = 1, M1 = 1, M2 = P.mr, s = (1 / M1 + 1 / M2);
      const w2 = (k, sg) => C * s + sg * C * Math.sqrt(Math.max(0, s * s - 4 * Math.sin(k / 2) ** 2 / (M1 * M2)));
      const branch = (k) => [Math.sqrt(Math.max(0, w2(k, -1))), Math.sqrt(w2(k, 1))];
      const k = P.q * Math.PI, [wa, wo] = branch(k), w = P.br === 'ac' ? wa : wo;
      // eigenvector (u₁ light, u₂ heavy, u₂ sits half a cell to the right): pick the form that stays finite at the zone edge
      const c = C * Math.hypot(1 + Math.cos(k), Math.sin(k));
      let u1 = P.br === 'ac' ? c : 2 * C - M2 * w * w, u2 = P.br === 'ac' ? 2 * C - M1 * w * w : c;
      let nn = Math.max(Math.abs(u1), Math.abs(u2));
      if (nn < 1e-6) { u1 = P.br === 'ac' ? 0 : 1; u2 = P.br === 'ac' ? 1 : 0; nn = 1; }   // equal masses at q = π/a: degenerate modes, pick the limiting pair
      u1 /= nn; u2 /= nn;
      const ratio = Math.abs(u2) < 1e-9 ? Infinity : u1 / u2, phase = k / 2;
      return { branch, w, wa, wo, k, u1, u2, ratio, phase, gapLo: Math.sqrt(2 * C / M2), gapHi: Math.sqrt(2 * C / M1), wmax: Math.sqrt(2 * C * s) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h;
      const r = g.panel(6, 6, w - 12, h * 0.38, tr('双原子链：轻原子 M₁（蓝）、重原子 M₂（橙），弹簧常数 C', 'Diatomic chain: light M₁ (blue), heavy M₂ (orange), spring constant C'));
      const N = 14, sp = (r.w - 60) / N, y = r.y + r.h / 2 + 8;
      const u1 = M.u1, u2 = M.u2;
      const amp = sp * 0.22, wt = S.t * 2.6 * Math.max(M.w, 0.06);   // animation phase advances ∝ ω (floored so q → 0 stays visible)
      for (let n = 0; n < N; n++) {
        const ph = M.k * n - wt;
        const xa = r.x + 30 + n * sp + amp * u1 * Math.cos(ph), xb = r.x + 30 + (n + 0.5) * sp + amp * u2 * Math.cos(ph + M.phase);
        const xn = r.x + 30 + (n + 1) * sp + amp * u1 * Math.cos(ph + M.k);
        g.line(xa, y, xb, y, '#566477', 1.5, [2, 2]); if (n < N - 1) g.line(xb, y, xn, y, '#566477', 1.5, [2, 2]);
        ball(g.ctx, xa, y, 7, '#7fb3e6'); ball(g.ctx, xb, y, 7 * Math.cbrt(P.mr), '#f2a65a');
      }
      g.text(P.br === 'ac' ? tr('声学支：相邻原子同向运动（长波极限 = 声波）', 'Acoustic: neighbours move in phase (long-wavelength limit = sound)') : tr('光学支：两种原子反向运动，质心几乎不动（离子晶体中可被光激发）', 'Optical: the two atoms move against each other; centre of mass nearly fixed (IR-active in ionic crystals)'), r.x + 12, r.y + r.h - 12, { size: 11.5, color: COL.ef });
      const pr = { x: 6, y: r.y + r.h + 6, w: w * 0.55, h: h - r.h - 18 };
      const Pp = g.plot(pr, { x: [-1, 1], y: [0, M.wmax * 1.12], title: tr('色散关系 ω(q)（第一布里渊区）', 'Dispersion ω(q) (first Brillouin zone)'), xl: 'q (π/a)', yl: 'ω (√(C/M₁))' });
      Pp.fn((x) => M.branch(Math.abs(x) * Math.PI)[0], COL.a4, 2); Pp.fn((x) => M.branch(Math.abs(x) * Math.PI)[1], COL.a3, 2);
      g.ctx.fillStyle = 'rgba(255,209,102,0.10)'; g.ctx.fillRect(Pp.X0, Pp.sy(M.gapHi), Pp.X1 - Pp.X0, Pp.sy(M.gapLo) - Pp.sy(M.gapHi));
      if (P.mr > 1.05) Pp.label(0, (M.gapLo + M.gapHi) / 2, tr('频率禁带', 'frequency gap'), COL.ef, { size: 10, align: 'center' });
      Pp.dot(P.q, M.w, COL.ef, 5);
      Pp.fn((x) => Math.abs(x) * Math.PI * Math.sqrt(1 / (2 * (1 + P.mr))) * 1, COL.dim, 1, [3, 3]);
      const ir = g.panel(pr.x + pr.w + 8, pr.y, w - pr.w - 20, pr.h, tr('读数', 'Readout'));
      const rows = [[tr('当前频率 ω', 'ω now'), M.w.toFixed(3)], [tr('声学支顶 √(2C/M₂)', 'acoustic top √(2C/M₂)'), M.gapLo.toFixed(3)], [tr('光学支底 √(2C/M₁)', 'optical bottom √(2C/M₁)'), M.gapHi.toFixed(3)], [tr('振幅比 u₁/u₂', 'amplitude ratio u₁/u₂'), isFinite(M.ratio) ? M.ratio.toFixed(2) : '∞']];
      rows.forEach(([k, v], i) => { g.text(k, ir.x + 12, ir.y + 36 + i * 22, { size: 12, color: COL.dim }); g.text(v, ir.x + ir.w - 12, ir.y + 36 + i * 22, { size: 13, align: 'right', bold: true }); });
      g.text(tr('Si 实测：LO/TO(Γ) ≈ 15.5 THz（拉曼峰 520 cm⁻¹），纵声学支在 X 点 ≈ 12 THz。声子能量 ħω ≈ 64 meV 决定了热载流子的能量弛豫。', 'Si: LO/TO(Γ) ≈ 15.5 THz (Raman line 520 cm⁻¹); LA at X ≈ 12 THz. Optical phonons (ħω ≈ 64 meV) are how hot carriers lose energy.'), ir.x + 12, ir.y + 132, { size: 11.5, maxW: ir.w - 24 });
    },
    caption(P, M) {
      const edge = P.mr > 1.01 ? ['在区边界 q = π/a，声学支只有重原子动、光学支只有轻原子动。', 'At the zone edge only the heavy atoms move (acoustic) or only the light ones (optical).'] : ['质量相等时区边界的两支简并、禁带闭合——这其实是周期 a/2 的单原子链被"折叠"了。', 'With equal masses the two branches meet at the zone edge and the gap closes — it is really a monatomic chain of period a/2, folded.'];
      return [`q = ${P.q.toFixed(2)} π/a，${P.br === 'ac' ? '声学' : '光学'}支 ω = ${M.w.toFixed(3)}（动画速度 ∝ ω${M.w < 0.06 ? "；此处频率太低，动画按 ω = 0.06 下限加快显示" : ""}）。${edge[0]}`, `q = ${P.q.toFixed(2)} π/a, ${P.br === 'ac' ? 'acoustic' : 'optical'} ω = ${M.w.toFixed(3)} (animation speed ∝ ω${M.w < 0.06 ? "; this mode is too slow to see, so the animation is floored at ω = 0.06" : ""}). ${edge[1]}`];
    },
  });

  /* ───── debye_heat ───── */
  function debyeCv(T, th) {           // C/3R
    if (T <= 0) return 0; const xD = th / T; if (xD < 1e-3) return 1;
    if (xD > 40) return (4 * Math.PI ** 4 / 5) / xD ** 3;   // low-T Debye limit (integral to ∞)
    const N = 200, hh = xD / N; let s = 0;
    for (let i = 1; i <= N; i++) { const x = (i - 0.5) * hh, em = Math.exp(-x); s += x ** 4 * em / ((1 - em) ** 2); }
    return 3 / xD ** 3 * s * hh;
  }
  const einCv = (T, th) => { const x = th / T, em = Math.exp(-x); return x * x * em / ((1 - em) ** 2); };
  const DMAT = { si: ['Si', 645], ge: ['Ge', 374], gaas: ['GaAs', 344], c: ['C (金刚石)', 2230], cu: ['Cu', 343] };
  L.define('einstein_debye', {
    choices: [{ k: 'm', zh: '材料', en: 'Material', opts: Object.keys(DMAT).map((k) => [k, DMAT[k][0], DMAT[k][0].replace('金刚石', 'diamond')]), def: 'si' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 2, max: 1500, def: 300, unit: 'K', log: true }],
    model(P) { const th = DMAT[P.m][1]; return { th, cv: debyeCv(P.T, th), ce: einCv(P.T, th * 0.806) }; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.45);
      const xm = 1.1, xD = M.th / P.T;
      const Pl = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [0, xm], y: [0, 1.05], title: tr('德拜谱 g(ω) ∝ ω²；阴影 = 各频段热能 g·ħω·n_BE/kT', 'Debye g(ω) ∝ ω²; shaded = thermal energy per bin g·ħω·n_BE/kT'), xl: 'ω / ω_D', yl: 'g(ω)', yticks: false });
      const xs = [], ys = [], ye = [];
      for (let i = 0; i <= 200; i++) { const x = i / 200 * xm; xs.push(x); const gg = x <= 1 ? x * x : 0; ys.push(gg); const u = x * xD; ye.push(gg * (u > 1e-6 ? Math.min(1 / Math.expm1(Math.min(u, 700)) * u, 1) : 1)); }
      Pl.fill(xs, ye, 0, 'rgba(255,209,102,0.35)'); Pl.curve(xs, ys, COL.a4, 2); Pl.curve(xs, ye, COL.ef, 1.6);
      Pl.vline(1, COL.dim, [3, 3], 'ω_D'); Pl.vline(1 / xD, COL.a1, [2, 3]);
      // kT/ħ label sits one row lower so it never collides with ω_D (also when pinned at the right edge)
      Pl.label(Math.min(1 / xD, xm), 0.93, (1 / xD > xm ? 'kT/ħ →' : 'kT/ħ'), COL.a1, { size: 10, align: 1 / xD > xm * 0.6 ? 'right' : 'left' });
      // animated phonon "quanta" sparkles within the excited region
      for (let i = 0; i < 40; i++) { const x = ((i * 0.6180339) % 1) * Math.min(1, 1.5 / xD + 0.05), fy = ((i * 0.381966 + S.t * 0.2) % 1); const yy = x * x * fy * (xD * x > 1e-6 ? Math.min(1, xD * x / Math.expm1(Math.min(xD * x, 700))) : 1); if (x < 1) Pl.dot(x, yy, 'rgba(255,224,102,0.8)', 1.6); }
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pr = g.plot(pr, { x: [2, 1500], logx: true, y: [0, 1.1], title: tr('晶格热容 C_V/3R（每摩尔原子）', 'Lattice heat capacity C_V/3R (per mole of atoms)'), xl: 'T (K)', yl: 'C_V / 3R' });
      Pr.fn((T) => debyeCv(T, M.th), COL.a4, 2, null, 160); Pr.fn((T) => einCv(T, M.th * 0.806), COL.a2, 1.4, [5, 3], 160); Pr.hline(1, COL.dim, [3, 3], tr('杜隆–珀蒂 3R', 'Dulong–Petit 3R'));
      Pr.fn((T) => (T < M.th / 4 ? (4 * Math.PI ** 4 / 5) * (T / M.th) ** 3 : NaN), COL.a1, 1.2, [2, 2], 120);
      Pr.dot(P.T, M.cv, COL.ef, 5); Pr.vline(M.th, COL.dim, [2, 3], 'Θ_D');
      g.legend(pr.x + 56, pr.y + pr.h - 44, [[COL.a4, tr('德拜', 'Debye'), 'line'], [COL.a2, tr('爱因斯坦', 'Einstein'), 'dash'], [COL.a1, tr('低温 T³ 律', 'low-T T³ law'), 'dash']]);
    },
    caption(P, M) { const J = M.cv * 3 * 8.314, fm = (v) => (v >= 0.1 ? v.toFixed(1) : sci(v, 3)); return [`${DMAT[P.m][0]}，Θ_D = ${M.th} K，T = ${P.T.toFixed(0)} K：C_V = ${fm(M.cv * 100)}% × 3R = ${fm(J)} J/(mol·K)。T ≪ Θ_D 时只有低频声子被激发，C ∝ T³；爱因斯坦模型在低温下降得过快。`, `${DMAT[P.m][0]}, Θ_D = ${M.th} K, T = ${P.T.toFixed(0)} K: C_V = ${fm(M.cv * 100)}% of 3R = ${fm(J)} J/(mol·K). For T ≪ Θ_D only low-frequency phonons are excited, giving C ∝ T³; the Einstein model falls too fast.`]; },
  });
})(typeof window !== 'undefined' ? window : globalThis);
