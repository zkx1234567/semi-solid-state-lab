/* 格物 SolidLab — labs: crystal structure & symmetry (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, clamp, tr, view3, ball } = U;

  /* ── shared 3D helpers ── */
  const CUBE_E = [[0, 0, 0, 1, 0, 0], [0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1], [1, 1, 0, 0, 1, 0], [1, 1, 0, 1, 0, 0], [1, 1, 0, 1, 1, 1],
    [1, 0, 1, 0, 0, 1], [1, 0, 1, 1, 1, 1], [1, 0, 1, 1, 0, 0], [0, 1, 1, 0, 0, 1], [0, 1, 1, 1, 1, 1], [0, 1, 1, 0, 1, 0]];
  const corners = () => { const c = []; for (let i = 0; i < 8; i++) c.push([i & 1, (i >> 1) & 1, (i >> 2) & 1]); return c; };
  const FACES = [[0.5, 0.5, 0], [0.5, 0.5, 1], [0.5, 0, 0.5], [0.5, 1, 0.5], [0, 0.5, 0.5], [1, 0.5, 0.5]];
  const EDGES = [[0.5, 0, 0], [0.5, 1, 0], [0.5, 0, 1], [0.5, 1, 1], [0, 0.5, 0], [1, 0.5, 0], [0, 0.5, 1], [1, 0.5, 1], [0, 0, 0.5], [1, 0, 0.5], [0, 1, 0.5], [1, 1, 0.5]];

  /* conventional-cell contents. sub: 0 / 1 = species. rNN = nearest-neighbour distance (units of a), fill = hard-sphere packing at contact */
  const CS = {
    sc:      { zh: '简单立方 (sc)', en: 'simple cubic (sc)', n: 1, cn: 6, rNN: 1, f: Math.PI / 6, ex: 'α-Po', atoms: () => corners().map((p) => [...p, 0]) },
    bcc:     { zh: '体心立方 (bcc)', en: 'body-centred cubic (bcc)', n: 2, cn: 8, rNN: Math.sqrt(3) / 2, f: Math.PI * Math.sqrt(3) / 8, ex: 'Fe, Na, W, Cr', atoms: () => [...corners().map((p) => [...p, 0]), [0.5, 0.5, 0.5, 0]] },
    fcc:     { zh: '面心立方 (fcc)', en: 'face-centred cubic (fcc)', n: 4, cn: 12, rNN: Math.SQRT1_2, f: Math.PI / (3 * Math.SQRT2), ex: 'Cu, Al, Au, Ni', atoms: () => [...corners(), ...FACES].map((p) => [...p, 0]) },
    hcp:     { zh: '六角密堆 (hcp)', en: 'hexagonal close-packed (hcp)', n: 6, cn: 12, rNN: 1, f: Math.PI / (3 * Math.SQRT2), ex: 'Mg, Zn, Ti, Co', hex: true },
    nacl:    { zh: 'NaCl 结构（两套 fcc）', en: 'rock salt NaCl (two fcc)', n: 8, cn: 6, rNN: 0.5, f: null, ex: 'NaCl, MgO, PbS', atoms: () => [...[...corners(), ...FACES].map((p) => [...p, 0]), ...[...EDGES, [0.5, 0.5, 0.5]].map((p) => [...p, 1])] },
    cscl:    { zh: 'CsCl 结构（两套 sc）', en: 'CsCl structure (two sc)', n: 2, cn: 8, rNN: Math.sqrt(3) / 2, f: null, ex: 'CsCl, β-CuZn', atoms: () => [...corners().map((p) => [...p, 0]), [0.5, 0.5, 0.5, 1]] },
    diamond: { zh: '金刚石结构（fcc + 2 原子基元）', en: 'diamond (fcc + 2-atom basis)', n: 8, cn: 4, rNN: Math.sqrt(3) / 4, f: Math.PI * Math.sqrt(3) / 16, ex: 'C, Si, Ge', atoms: () => [...[...corners(), ...FACES].map((p) => [...p, 0]), ...[[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]].map((f) => [f[0] + 0.25, f[1] + 0.25, f[2] + 0.25, 1])] },
  };
  function hcpAtoms() {           // three primitive hcp cells (ideal c/a): hexagonal prism, a = 1, centred at origin
    const c = Math.sqrt(8 / 3), out = [];
    for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; for (const z of [0, c]) out.push([Math.cos(t), Math.sin(t), z, 0]); }
    out.push([0, 0, 0, 0], [0, 0, c, 0]);
    for (let i = 0; i < 3; i++) { const t = Math.PI / 6 + i * 2 * Math.PI / 3, r = 1 / Math.sqrt(3); out.push([r * Math.cos(t), r * Math.sin(t), c / 2, 1]); }
    return out.map((p) => [p[0], p[1], p[2] - c / 2, p[3]]);
  }

  /* ───── crystal_structures ───── */
  L.define('crystal_structures', {
    choices: [{ k: 's', zh: '结构', en: 'Structure', opts: Object.keys(CS).map((k) => [k, CS[k].zh.split('（')[0].split(' (')[0], CS[k].en.split(' (')[0]]), def: 'fcc' }],
    params: [
      { k: 'rad', zh: '球半径（相对“恰好接触”）', en: 'Sphere radius (relative to touching)', min: 0.2, max: 1, step: 0.01, def: 0.45 },
      { k: 'spin', zh: '旋转速度', en: 'Rotation speed', min: 0, max: 1, step: 0.05, def: 0.35 },
    ],
    init(S) { S.ang = 0.6; },
    step(S, dt, P) { S.ang += dt * P.spin; },
    model(P) {
      const s = CS[P.s];
      const atoms = s.hex ? hcpAtoms() : s.atoms();
      const rNN = s.hex ? 1 : s.rNN;
      // nearest-neighbour bonds of the atom nearest the centre, within the displayed cell
      const ctr = s.hex ? [0, 0, 0] : [0.5, 0.5, 0.5];
      let ci = 0, best = 1e9; atoms.forEach((a, i) => { const d = Math.hypot(a[0] - ctr[0], a[1] - ctr[1], a[2] - ctr[2]) + (s.hex && a[3] ? 0.01 : 0); if (d < best) { best = d; ci = i; } });
      const nb = []; atoms.forEach((a, i) => { if (i !== ci && Math.abs(Math.hypot(a[0] - atoms[ci][0], a[1] - atoms[ci][1], a[2] - atoms[ci][2]) - rNN) < 1e-3) nb.push(i); });
      return { s, atoms, rNN, ci, nb, fNow: s.f == null ? null : s.f * P.rad ** 3 };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.55), s = M.s;
      const r = g.panel(6, 6, lw, h - 12, s.hex ? tr('hcp：六角棱柱（理想 c/a = √(8/3) = 1.633）', 'hcp: hexagonal prism (ideal c/a = √(8/3) = 1.633)') : tr('立方惯用晶胞（边长 a）', 'Conventional cubic cell (edge a)'));
      const sc = Math.min(r.w, r.h) * (s.hex ? 0.27 : 0.46), V0 = view3(r.x + r.w / 2, r.y + r.h / 2 + 12, sc, S.ang, 0.4);
      const V = s.hex ? V0 : (x, y, z) => V0(x - 0.5, y - 0.5, z - 0.5);
      if (!s.hex) for (const e of CUBE_E) { const a = V(e[0], e[1], e[2]), b = V(e[3], e[4], e[5]); g.line(a[0], a[1], b[0], b[1], '#4a5a70', 1); }
      else { const c = Math.sqrt(8 / 3) / 2; for (let i = 0; i < 6; i++) { const t0 = i * Math.PI / 3, t1 = t0 + Math.PI / 3; for (const z of [-c, c]) { const a = V(Math.cos(t0), Math.sin(t0), z), b = V(Math.cos(t1), Math.sin(t1), z); g.line(a[0], a[1], b[0], b[1], '#4a5a70', 1); } const a = V(Math.cos(t0), Math.sin(t0), -c), b = V(Math.cos(t0), Math.sin(t0), c); g.line(a[0], a[1], b[0], b[1], '#4a5a70', 1); } }
      const pr = M.atoms.map((a) => V(a[0], a[1], a[2]));
      const cA = M.atoms[M.ci], pc = pr[M.ci];
      M.nb.forEach((i) => g.line(pc[0], pc[1], pr[i][0], pr[i][1], COL.ef, 1.6, [4, 3]));
      const R = (M.rNN / 2) * P.rad * sc;     // touching ⇔ radius = rNN/2
      const cols = P.s === 'nacl' ? ['#b48ef0', '#7ee787'] : P.s === 'cscl' ? ['#ffa657', '#79c0ff'] : P.s === 'diamond' ? ['#7fb3e6', '#a8d1ff'] : P.s === 'hcp' ? ['#7fb3e6', '#e6a0c4'] : ['#7fb3e6', '#e6a0c4'];
      const order = pr.map((p, i) => i).sort((i, j) => pr[j][2] - pr[i][2]);
      const rr = (i) => (P.s === 'nacl' ? (M.atoms[i][3] ? 1.25 : 0.75) : P.s === 'cscl' ? (M.atoms[i][3] ? 1.12 : 0.88) : 1);
      order.forEach((i) => ball(g.ctx, pr[i][0], pr[i][1], R * rr(i) * (1 - 0.1 * pr[i][2]), i === M.ci ? COL.ef : cols[M.atoms[i][3]], 0.95));
      void cA;
      // info panel
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('计数与几何', 'Counting & geometry'));
      let y = ir.y + 40; const x = ir.x + 14, line = (a, b, c) => { g.text(a, x, y, { size: 12, color: COL.dim }); g.text(b, x + 150, y, { size: 13, bold: true, color: c || COL.text }); y += 26; };
      line(tr('结构', 'Structure'), tr(s.zh, s.en).split('（')[0]);
      line(tr('每惯用晶胞原子数', 'Atoms / conventional cell'), String(s.n));
      line(tr('体相配位数', 'Bulk coordination'), String(s.cn), COL.ef);
      line(tr('最近邻距离', 'NN distance'), s.hex ? 'a' : `${M.rNN.toFixed(3)} a`);
      line(tr('致密度（硬球接触）', 'Packing fraction (touching)'), s.f == null ? tr('取决于离子半径比', 'depends on radius ratio') : `${(s.f * 100).toFixed(1)} %`, COL.a1);
      if (M.fNow != null) line(tr('当前球径下的占比', 'Fraction at current radius'), `${(M.fNow * 100).toFixed(1)} %`);
      line(tr('实例', 'Examples'), s.ex, COL.a4);
      y += 6;
      const note = {
        sc: ['8 个角 × 1/8 = 1 个原子。几乎没有元素这样排（太空旷），α-Po 是唯一的例外。', '8 corners × 1/8 = 1 atom. Almost no element chooses this (too open); α-Po is the exception.'],
        bcc: ['角上 8×1/8 + 体心 1 = 2。体对角线上原子相切：4r = √3 a。', '8×1/8 corners + 1 centre = 2. Atoms touch along the body diagonal: 4r = √3 a.'],
        fcc: ['8×1/8 + 6×1/2 = 4。面对角线相切：4r = √2 a；与 hcp 同为最密堆积 74%。', '8×1/8 + 6×1/2 = 4. Atoms touch along the face diagonal: 4r = √2 a; with hcp the densest packing, 74%.'],
        hcp: ['与 fcc 一样密（74%）、配位数同为 12，区别只在第三层的堆法（见“密堆积”）。', 'As dense as fcc (74%) with the same 12 neighbours; it differs only in how the third layer is stacked (see “Close Packing”).'],
        nacl: ['Na⁺ 与 Cl⁻ 各成一套 fcc，相互错开 a/2；每个离子被 6 个异号离子包围。', 'Na⁺ and Cl⁻ each form an fcc lattice shifted by a/2; every ion has 6 opposite neighbours.'],
        cscl: ['不是 bcc！体心与角上是不同原子，布拉菲格子是简单立方 + 2 原子基元。', 'Not bcc! Centre and corners hold different atoms: the Bravais lattice is sc with a 2-atom basis.'],
        diamond: ['fcc + 位于 (¼,¼,¼)a 的第二个原子；四面体 sp³ 键，致密度仅 34%。', 'fcc plus a second atom at (¼,¼,¼)a; tetrahedral sp³ bonds, packing only 34%.'],
      }[P.s];
      g.text(tr(note[0], note[1]), x, y, { size: 12, maxW: ir.w - 28, color: COL.text });
      g.legend(x, ir.y + ir.h - 14, [[COL.ef, tr('仅画出图中原子之间的最近邻键', 'Nearest-neighbour bonds between displayed atoms only'), 'dash']]);
    },
    caption(P, M) {
      const s = M.s;
      return [`${s.zh}：配位数 ${s.cn}，${s.f == null ? '离子晶体的填充率由半径比决定' : `硬球恰好接触时致密度 ${(s.f * 100).toFixed(1)}%`}。把“球半径”拉到 1 看相切时有多挤。`,
        `${s.en}: coordination ${s.cn}; ${s.f == null ? 'for ionic crystals the packing depends on the radius ratio' : `packing fraction ${(s.f * 100).toFixed(1)}% when hard spheres touch`}. Drag the radius to 1 to see how tightly they fit.`];
    },
  });

  /* ───── close_packing ───── */
  const SEQ = { fcc: 'ABCABCABC', hcp: 'ABABABABA', fault: 'ABCABABCA', twin: 'ABCABCBACB'.slice(0, 9), dhcp: 'ABACABACA' };
  const SITE = { A: [0, 0], B: [1 / 3, 1 / 3], C: [2 / 3, 2 / 3] };   // in units of the triangular lattice vectors
  L.define('close_packing', {
    choices: [{ k: 'seq', zh: '堆垛序列', en: 'Stacking', opts: [['fcc', 'ABCABC (fcc)', 'ABCABC (fcc)'], ['hcp', 'ABAB (hcp)', 'ABAB (hcp)'], ['fault', '内禀层错', 'intrinsic fault'], ['twin', '孪晶界', 'twin boundary'], ['dhcp', 'ABAC (dhcp)', 'ABAC (dhcp)']], def: 'fcc' }],
    params: [{ k: 'speed', zh: '落层速度', en: 'Layer drop speed', min: 0.2, max: 2, step: 0.05, def: 0.7 }],
    resetOn: ['seq'],
    init(S) { S.t = 0; },
    draw(g, S, P) {
      const w = g.w, h = g.h, seq = SEQ[P.seq], n = seq.length;
      const shown = clamp(S.t * P.speed + 0.5, 0, n + 0.999), full = Math.floor(shown), frac = shown - full;
      // top view of the last three layers
      const lw = Math.round(w * 0.5), r = g.panel(6, 6, lw, h - 12, tr('俯视：每层是二维三角密排，球只能落进下层的凹坑 B 或 C', 'Top view: each layer is a 2D triangular net; a ball can only sit in hollow B or C of the layer below'));
      const R = 17, e1 = [2 * R, 0], e2 = [R, Math.sqrt(3) * R], ox = r.x + r.w / 2 - 6 * R, oy = r.y + 70;
      const ctx = g.ctx; ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 52); ctx.clip();
      const cols = { A: '#5f8fbf', B: '#d98c4a', C: '#7fc77f' };
      const layers = []; for (let i = Math.max(0, full - 2); i <= Math.min(n - 1, full); i++) layers.push(i);
      layers.forEach((li) => {
        const L0 = seq[li], st = SITE[L0], drop = li === full ? frac : 1;
        if (drop <= 0) return;
        ctx.globalAlpha = (li === full ? drop : 1) * (li === full ? 0.95 : li === full - 1 ? 0.85 : 0.75);
        for (let i = -3; i < 12; i++) for (let j = -2; j < 10; j++) {
          const x = ox + (i + st[0]) * e1[0] + (j + st[1]) * e2[0] - Math.floor(j / 2) * e1[0], y = oy + (j + st[1]) * e2[1] - (1 - drop) * 30;
          ball(ctx, x, y, R * (li === full ? 0.55 : li === full - 1 ? 0.75 : 0.98), cols[L0], ctx.globalAlpha);
        }
        ctx.globalAlpha = 1;
      });
      ctx.restore();
      g.legend(r.x + 12, r.y + r.h - 16, [[cols.A, tr('A 位', 'site A'), 'dot'], [cols.B, tr('B 位', 'site B'), 'dot'], [cols.C, tr('C 位', 'site C'), 'dot']]);
      // side view: stacking column
      const sr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('侧视（沿 [11̄0]）：层的堆垛序列', 'Side view (along [11̄0]): the stacking sequence'));
      const base = sr.y + sr.h - 40, dz = (sr.h - 90) / n, x0 = sr.x + 70, sp = 34;
      for (let li = 0; li < Math.min(n, full + 1); li++) {
        const L0 = seq[li], off = { A: 0, B: 1, C: 2 }[L0], y = base - li * dz - (li === full ? (1 - frac) * 30 : 0);
        if (li === full && frac <= 0) continue;
        for (let k = 0; k < 6; k++) ball(g.ctx, x0 + off * sp / 3 + k * sp, y, Math.min(dz * 0.5, 13), cols[L0], li === full ? frac : 1);
        g.text(L0, sr.x + 22, y, { size: 14, bold: true, color: cols[L0] });
        // mark faults: a letter equal to the one two below breaks fcc; equal to one above breaks hcp
        if (li >= 2 && P.seq !== 'hcp' && P.seq !== 'dhcp' && seq[li] === seq[li - 2]) g.text(tr('← h 型局部环境（层错）', '← h-type local stacking (fault)'), x0 + 6 * sp + 4, y, { size: 11, color: COL.h });
      }
      g.text(seq.split('').join(' '), sr.x + 14, sr.y + 40, { size: 15, bold: true, color: COL.ef });
      const desc = {
        fcc: ['ABCABC…：第 4 层又落回 A 的正上方。这正是 fcc 沿 [111] 的堆法，{111} 是密排面。', 'ABCABC…: the 4th layer sits right above A again. This is fcc viewed along [111]; {111} are the close-packed planes.'],
        hcp: ['ABAB…：第 3 层直接落在第 1 层正上方，形成 hcp，六重轴沿 c。', 'ABAB…: the 3rd layer sits directly above the 1st, giving hcp with its 6-fold axis along c.'],
        fault: ['fcc 中少了一层 C（ABC|AB|ABC）：局部出现两层 hcp 堆法——内禀层错，能量很低（Cu ≈ 45 mJ/m²）。', 'fcc missing one C layer (ABC|AB|ABC): two layers of local hcp stacking — an intrinsic stacking fault, low energy (Cu ≈ 45 mJ/m²).'],
        twin: ['ABCABC|BACB…：序列在界面处镜像反转，两侧都是 fcc 但取向互为镜像——孪晶界。', 'ABCABC|BACB…: the sequence reverses at the boundary; both sides are fcc but mirror images — a twin boundary.'],
        dhcp: ['ABAC：双六角密堆（La、Pr、Nd 等稀土），c 轴是 hcp 的两倍。', 'ABAC: double-hcp (La, Pr, Nd…), with a c axis twice that of hcp.'],
      }[P.seq];
      g.text(tr(desc[0], desc[1]), sr.x + 14, sr.y + 62, { size: 12, maxW: sr.w - 28 });
    },
    caption(P, M, S) {
      const seq = SEQ[P.seq], k = clamp(Math.floor(S.t * P.speed + 0.5), 0, seq.length);
      return [`已完成 ${k} 层${k ? '：' + seq.slice(0, k) : ''}。fcc 与 hcp 的近邻相同，短程两体势给出相近的结合能。实际哪种更稳定取决于材料。`,
        `${k} complete layers${k ? ': ' + seq.slice(0, k) : ''}. FCC and HCP have the same nearest-neighbour environment, so short-range pair potentials give similar cohesive energies. Which is more stable depends on the material.`];
    },
  });

  /* ───── symmetry ───── */
  const LAT2 = {
    square: { zh: '正方格子', en: 'square', a2: [0, 1] },
    hex: { zh: '六角格子', en: 'hexagonal', a2: [0.5, Math.sqrt(3) / 2] },
    rect: { zh: '长方格子', en: 'rectangular', a2: [0, 1.5] },
    obl: { zh: '斜格子', en: 'oblique', a2: [0.35, 1.2] },
  };
  L.define('symmetry', {
    choices: [{ k: 'lat', zh: '二维格子', en: '2D lattice', opts: Object.keys(LAT2).map((k) => [k, LAT2[k].zh, LAT2[k].en]), def: 'hex' }],
    params: [{ k: 'n', zh: '尝试的转轴 n（转 360°/n）', en: 'Trial rotation axis n (turn by 360°/n)', min: 1, max: 8, step: 1, def: 5 }],
    model(P) {
      const a1 = [1, 0], a2 = LAT2[P.lat].a2, th = 2 * Math.PI / P.n, c = Math.cos(th), s = Math.sin(th);
      const pts = []; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) pts.push([i * a1[0] + j * a2[0], i * a1[1] + j * a2[1]]);
      // fraction of rotated points that land on lattice points (within the view)
      let hit = 0, tot = 0;
      const det = a1[0] * a2[1] - a1[1] * a2[0];
      pts.forEach((p) => { if (Math.hypot(p[0], p[1]) > 3.2) return; tot++; const q = [c * p[0] - s * p[1], s * p[0] + c * p[1]]; const u = (q[0] * a2[1] - q[1] * a2[0]) / det, v = (a1[0] * q[1] - a1[1] * q[0]) / det; if (Math.abs(u - Math.round(u)) < 1e-6 && Math.abs(v - Math.round(v)) < 1e-6) hit++; });
      const allowedN = [1, 2, 3, 4, 6].includes(P.n), m = 1 - 2 * c;   // restriction: |1 − 2cos θ| must be an integer
      return { a1, a2, pts, th, ok: hit === tot, hit, tot, allowedN, m };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.56);
      const r = g.panel(6, 6, lw, h - 12, tr('格子（白点）与绕原点转过 360°/n 后的格子（彩点）', 'Lattice (white) and its copy rotated by 360°/n about the origin (colour)'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = 56, ctx = g.ctx;
      const ph = clamp((S.t % 6) / 3, 0, 1), ang = M.th * (0.5 - 0.5 * Math.cos(Math.PI * ph));
      const c = Math.cos(ang), s = Math.sin(ang);
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      M.pts.forEach((p) => { ctx.fillStyle = '#e6edf3'; ctx.beginPath(); ctx.arc(cx + sc * p[0], cy - sc * p[1], 4, 0, 7); ctx.fill(); });
      const col = ph >= 1 ? (M.ok ? COL.a1 : COL.h) : COL.ef;
      M.pts.forEach((p) => { const q = [c * p[0] - s * p[1], s * p[0] + c * p[1]]; ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(cx + sc * q[0], cy - sc * q[1], 7, 0, 7); ctx.stroke(); });
      ctx.restore();
      g.text(`${(ang * 180 / Math.PI).toFixed(0)}° / ${(360 / P.n).toFixed(1)}°`, r.x + 12, r.y + 38, { size: 13, color: COL.ef, bold: true });
      if (ph >= 1) g.text(M.ok ? tr('✓ 全部重合：这是该格子的对称操作', '✓ Every point coincides: a symmetry of this lattice') : tr(`✗ 只有 ${M.hit}/${M.tot} 个点重合`, `✗ Only ${M.hit}/${M.tot} points coincide`), r.x + 12, r.y + 58, { size: 13, color: M.ok ? COL.a1 : COL.h, bold: true });
      // proof panel
      const pr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('晶体学限制定理：为什么没有 5 次轴', 'Crystallographic restriction: why no 5-fold axis'));
      const px = pr.x + 20, py = pr.y + 150, d = Math.min(150, pr.w - 60);
      // two lattice points A, B separated by a; rotate about A by +θ and about B by −θ
      const A = [px + 20, py], B = [px + 20 + d * 0.6, py], th = M.th;
      const A2 = [B[0] - d * 0.6 * Math.cos(th), B[1] - d * 0.6 * Math.sin(th)], B2 = [A[0] + d * 0.6 * Math.cos(th), A[1] - d * 0.6 * Math.sin(th)];
      g.line(A[0], A[1], B[0], B[1], COL.text, 1.5);
      g.line(A[0], A[1], B2[0], B2[1], COL.a4, 1.2, [4, 3]); g.line(B[0], B[1], A2[0], A2[1], COL.a3, 1.2, [4, 3]);
      g.line(A2[0], A2[1], B2[0], B2[1], M.allowedN ? COL.a1 : COL.h, 2.2);
      [[A, 'A'], [B, 'B'], [A2, "B'"], [B2, "A'"]].forEach(([p, l]) => { g.ctx.fillStyle = COL.ef; g.ctx.beginPath(); g.ctx.arc(p[0], p[1], 4, 0, 7); g.ctx.fill(); g.text(l, p[0] + 6, p[1] + 12, { size: 12, color: COL.ef }); });
      let y = pr.y + 40;
      g.text(tr('A、B 是相距 a 的格点。绕 A 转 +θ 把 B 送到 A′，绕 B 转 −θ 把 A 送到 B′；A′、B′ 也必须是格点，且平行于 AB，故', 'A, B are lattice points a apart. Rotating B about A by +θ gives A′, rotating A about B by −θ gives B′; A′ and B′ must be lattice points and A′B′ ∥ AB, so'), pr.x + 14, y, { size: 11.5, maxW: pr.w - 28 });
      y = py + 80;
      g.text('|A′B′| = a |1 − 2 cos θ| = m a,  m ∈ ℤ', pr.x + 14, y, { size: 14, bold: true, color: COL.ef });
      y += 26;
      g.text(tr(`n = ${P.n}：1 − 2cos(${(360 / P.n).toFixed(1)}°) = ${M.m.toFixed(3)} ${Math.abs(M.m - Math.round(M.m)) < 1e-9 ? '→ 整数 ✓' : '→ 不是整数 ✗'}`, `n = ${P.n}: 1 − 2cos(${(360 / P.n).toFixed(1)}°) = ${M.m.toFixed(3)} ${Math.abs(M.m - Math.round(M.m)) < 1e-9 ? '→ integer ✓' : '→ not an integer ✗'}`), pr.x + 14, y, { size: 12.5, color: M.allowedN ? COL.a1 : COL.h });
      y += 24;
      g.text(tr('只有 cos θ ∈ {1, ½, 0, −½, −1}，即 n = 1, 2, 3, 4, 6 满足。5、7、8 次轴不能与平移共存——但准晶可以有（它不是周期的）。', 'Only cos θ ∈ {1, ½, 0, −½, −1}, i.e. n = 1, 2, 3, 4, 6, works. 5-, 7- and 8-fold axes cannot coexist with translations — quasicrystals have them because they are not periodic.'), pr.x + 14, y, { size: 11.5, color: COL.dim, maxW: pr.w - 28 });
    },
    caption(P, M) {
      const name = tr(LAT2[P.lat].zh, LAT2[P.lat].en);
      return [`${LAT2[P.lat].zh}在 ${P.n} 次旋转下${M.ok ? '不变' : '不能复原'}。${M.allowedN ? '' : `任何二维/三维晶格都不可能有 ${P.n} 次轴。`}${void name || ''}`,
        `The ${LAT2[P.lat].en} lattice is ${M.ok ? 'invariant' : 'not invariant'} under an ${P.n}-fold rotation.${M.allowedN ? '' : ` No 2D or 3D lattice can have a ${P.n}-fold axis.`}`];
    },
  });

  /* 2D Wigner–Seitz cell by half-plane clipping (shared with brillouin_zones) */
  function wsPoly(b1, b2, nmax) {
    let poly = [[-50, -50], [50, -50], [50, 50], [-50, 50]];
    for (let i = -nmax; i <= nmax; i++) for (let j = -nmax; j <= nmax; j++) {
      if (!i && !j) continue;
      const G = [i * b1[0] + j * b2[0], i * b1[1] + j * b2[1]], G2 = (G[0] * G[0] + G[1] * G[1]) / 2, out = [];
      const f = (p) => p[0] * G[0] + p[1] * G[1] - G2;
      for (let k = 0; k < poly.length; k++) {
        const A = poly[k], B = poly[(k + 1) % poly.length], fa = f(A), fb = f(B);
        if (fa <= 0) out.push(A);
        if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb); out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]); }
      }
      poly = out;
    }
    return poly.filter((p, i) => Math.hypot(p[0] - poly[(i + 1) % poly.length][0], p[1] - poly[(i + 1) % poly.length][1]) > 1e-9);
  }
  const polyArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s) / 2; };
  U.wsPoly = wsPoly;

  /* ───── wigner_seitz ───── */
  L.define('wigner_seitz', {
    params: [
      { k: 'gam', zh: '夹角 γ', en: 'Angle γ', min: 50, max: 130, step: 1, def: 75, unit: '°' },
      { k: 'ratio', zh: '|a₂| / |a₁|', en: '|a₂| / |a₁|', min: 0.6, max: 1.6, step: 0.01, def: 1.15 },
    ],
    model(P) {
      const gm = P.gam * Math.PI / 180, a1 = [1, 0], a2 = [P.ratio * Math.cos(gm), P.ratio * Math.sin(gm)];
      const ws = wsPoly(a1, a2, 2), nb = [];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i || j) nb.push([i * a1[0] + j * a2[0], i * a1[1] + j * a2[1]]);
      nb.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
      // which neighbours actually contribute a face
      const faces = nb.filter((G) => ws.some((v, k) => { const w2 = ws[(k + 1) % ws.length], m = [(v[0] + w2[0]) / 2, (v[1] + w2[1]) / 2]; return Math.abs(m[0] * G[0] + m[1] * G[1] - (G[0] * G[0] + G[1] * G[1]) / 2) < 1e-6; }));
      return { a1, a2, ws, nb: nb.slice(0, 12), faces, area: Math.abs(a1[0] * a2[1] - a1[1] * a2[0]), wsA: polyArea(ws) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.6), ctx = g.ctx;
      const r = g.panel(6, 6, lw, h - 12, tr('作法：连向近邻 → 作中垂线 → 围出的最小区域', 'Recipe: join to neighbours → draw perpendicular bisectors → smallest enclosed region'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = 92;
      const X = (p) => cx + sc * p[0], Y = (p) => cy - sc * p[1];
      const nShow = Math.min(M.nb.length, Math.floor(S.t * 1.4));
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      // tiling with WS cells (faint), shows that WS cells tile the plane
      if (S.t > 10) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const o = [i * M.a1[0] + j * M.a2[0], i * M.a1[1] + j * M.a2[1]];
        ctx.strokeStyle = 'rgba(126,231,135,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); M.ws.forEach((p, k) => (k ? ctx.lineTo(X([p[0] + o[0], 0]), Y([0, p[1] + o[1]])) : ctx.moveTo(X([p[0] + o[0], 0]), Y([0, p[1] + o[1]])))); ctx.closePath(); ctx.stroke();
      }
      // primitive parallelogram
      ctx.fillStyle = 'rgba(95,179,255,0.12)'; ctx.beginPath(); ctx.moveTo(X([0, 0]), Y([0, 0])); ctx.lineTo(X(M.a1), Y(M.a1)); ctx.lineTo(X([M.a1[0] + M.a2[0], 0]), Y([0, M.a1[1] + M.a2[1]])); ctx.lineTo(X(M.a2), Y(M.a2)); ctx.closePath(); ctx.fill();
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const p = [i * M.a1[0] + j * M.a2[0], i * M.a1[1] + j * M.a2[1]]; ctx.fillStyle = '#e6edf3'; ctx.beginPath(); ctx.arc(X(p), Y(p), 3.5, 0, 7); ctx.fill(); }
      for (let k = 0; k < nShow; k++) {
        const G = M.nb[k], m = [G[0] / 2, G[1] / 2], d = [-G[1], G[0]], n = Math.hypot(...d), isFace = M.faces.includes(G);
        g.line(X([0, 0]), Y([0, 0]), X(G), Y(G), isFace ? COL.a4 : '#3a4a5e', 1, [3, 3]);
        g.line(X([m[0] - d[0] / n * 3, 0]), Y([0, m[1] - d[1] / n * 3]), X([m[0] + d[0] / n * 3, 0]), Y([0, m[1] + d[1] / n * 3]), isFace ? COL.a3 : '#3a4a5e', isFace ? 1.4 : 1);
      }
      if (nShow >= M.nb.length) { ctx.fillStyle = 'rgba(255,209,102,0.25)'; ctx.strokeStyle = COL.ef; ctx.lineWidth = 2.4; ctx.beginPath(); M.ws.forEach((p, k) => (k ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore();
      g.arrow(X([0, 0]), Y([0, 0]), X(M.a1), Y(M.a1), COL.e, 2); g.arrow(X([0, 0]), Y([0, 0]), X(M.a2), Y(M.a2), COL.a1, 2);
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('两种原胞，同一面积', 'Two primitive cells, one area'));
      let y = ir.y + 42; const x = ir.x + 14;
      g.legend(x, y, [['rgba(95,179,255,0.6)', tr('平行四边形原胞 |a₁×a₂|', 'parallelogram |a₁×a₂|'), 'dot']], ir.w - 20); y += 22;
      g.legend(x, y, [[COL.ef, tr('维格纳–塞茨原胞', 'Wigner–Seitz cell'), 'dot']], ir.w - 20); y += 30;
      g.text(tr(`面积：${M.area.toFixed(3)} a² = ${M.wsA.toFixed(3)} a²`, `Area: ${M.area.toFixed(3)} a² = ${M.wsA.toFixed(3)} a²`), x, y, { size: 13, bold: true, color: COL.a1 }); y += 26;
      g.text(tr(`WS 原胞是 ${M.ws.length} 边形（${M.faces.length} 个近邻贡献了边）`, `The WS cell has ${M.ws.length} sides (${M.faces.length} neighbours contribute an edge)`), x, y, { size: 12.5 }); y += 30;
      g.text(tr('平行四边形原胞的选法不唯一，也看不出对称性；WS 原胞是唯一的，并且具有格子的全部点群对称。把同样的作法用在倒格子上，得到的就是第一布里渊区。', 'The parallelogram is not unique and hides the symmetry; the WS cell is unique and has the full point symmetry of the lattice. The same recipe in reciprocal space gives the first Brillouin zone.'), x, y, { size: 11.5, maxW: ir.w - 28, color: COL.dim });
      y += 92;
      g.text(tr('提示：一般斜格子得 6 边形，正方/长方得 4 边形。', 'Tip: a general oblique lattice gives a hexagon; square/rectangular give a rectangle.'), x, y, { size: 11.5, maxW: ir.w - 28, color: COL.ef });
    },
    caption(P, M) {
      return [`WS 原胞 = 离某格点比离其他任何格点都近的区域。这里它是 ${M.ws.length} 边形，面积 ${M.wsA.toFixed(3)} a²，与平行四边形原胞相同。`,
        `The WS cell is the region closer to one lattice point than to any other. Here it has ${M.ws.length} sides and area ${M.wsA.toFixed(3)} a², the same as the parallelogram.`];
    },
  });

  /* ───── brillouin_zones ───── */
  L.define('brillouin_zones', {
    choices: [
      { k: 'lat', zh: '倒格子', en: 'Reciprocal lattice', opts: [['sq', '正方', 'square'], ['hex', '六角', 'hexagonal']], def: 'sq' },
      { k: 'mode', zh: '演示', en: 'Show', opts: [['zones', '高阶布里渊区', 'higher zones'], ['fold', '折回第一区（约化区）', 'fold into 1st zone (reduced)']], def: 'zones' },
    ],
    params: [{ k: 'zone', zh: '布里渊区序号 n', en: 'Zone number n', min: 1, max: 6, step: 1, def: 3 }],
    resetOn: ['mode', 'zone', 'lat'],
    model(P) {
      const b1 = [1, 0], b2 = P.lat === 'sq' ? [0, 1] : [0.5, Math.sqrt(3) / 2];
      const G = []; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) G.push([i * b1[0] + j * b2[0], i * b1[1] + j * b2[1]]);
      const zoneOf = (k) => { const k2 = k[0] * k[0] + k[1] * k[1]; let z = 1; for (const g of G) { if (!g[0] && !g[1]) continue; if ((k[0] - g[0]) ** 2 + (k[1] - g[1]) ** 2 < k2 - 1e-12) z++; } return z; };
      const fold = (k) => { let best = null, bd = 1e9; for (const g of G) { const d = (k[0] - g[0]) ** 2 + (k[1] - g[1]) ** 2; if (d < bd) { bd = d; best = g; } } return best; };
      // sample points of zone n on a fine grid
      const pts = [], st = 0.035, R = Math.sqrt(P.zone) * 0.9 + 0.6;
      for (let x = -R; x <= R; x += st) for (let y = -R; y <= R; y += st) if (zoneOf([x, y]) === P.zone) { const g0 = fold([x, y]); pts.push([x, y, g0[0], g0[1]]); }
      // area check (all zones have the area of zone 1)
      const area1 = P.lat === 'sq' ? 1 : Math.sqrt(3) / 2;
      return { b1, b2, G, zoneOf, pts, area: pts.length * st * st, area1, bz: wsPoly(b1, b2, 2) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.64);
      const r = g.panel(6, 6, lw, h - 12, P.mode === 'zones' ? tr('第 n 区 = 从原点出发恰好穿过 n − 1 个布拉格面才能到达的区域', 'Zone n = points reached from Γ by crossing exactly n − 1 Bragg planes') : tr('各碎片平移一个倒格矢 G，拼回第一区', 'Each fragment shifted by a reciprocal vector G fills the 1st zone'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = Math.min(r.w, r.h - 30) / (2 * (Math.sqrt(P.zone) * 0.9 + 0.7));
      const X = (x) => cx + sc * x, Y = (y) => cy - sc * y;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      // Bragg planes
      M.G.forEach((G) => { if (!G[0] && !G[1]) return; const n = Math.hypot(...G); if (n > 3.2) return; const m = [G[0] / 2, G[1] / 2], d = [-G[1] / n, G[0] / n]; g.line(X(m[0] - 6 * d[0]), Y(m[1] - 6 * d[1]), X(m[0] + 6 * d[0]), Y(m[1] + 6 * d[1]), '#2b3a4d', 1); });
      const t = P.mode === 'fold' ? clamp((S.t - 1) / 3, 0, 1) : 0, e = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const hue = (gx, gy) => `hsl(${((Math.atan2(gy, gx) * 180 / Math.PI + 360) % 360).toFixed(0)},70%,${gx || gy ? 60 : 85}%)`;
      M.pts.forEach((p) => { ctx.fillStyle = hue(p[2], p[3]); ctx.globalAlpha = 0.85; ctx.fillRect(X(p[0] - e * p[2]) - 1.6, Y(p[1] - e * p[3]) - 1.6, 3.2, 3.2); });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 2; ctx.beginPath(); M.bz.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.stroke();
      M.G.forEach((G) => { ctx.fillStyle = '#e6edf3'; ctx.beginPath(); ctx.arc(X(G[0]), Y(G[1]), 3, 0, 7); ctx.fill(); });
      ctx.restore();
      g.text('Γ', X(0) + 5, Y(0) - 8, { size: 13, bold: true, color: COL.ef });
      const ir = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('读图', 'How to read it'));
      let y = ir.y + 40; const x = ir.x + 14;
      g.text(tr(`第 ${P.zone} 区面积估计 ≈ ${(M.area / M.area1).toFixed(2)} × 第一区`, `Estimated zone ${P.zone} area ≈ ${(M.area / M.area1).toFixed(2)} × zone 1`), x, y, { size: 13, bold: true, color: COL.a1 }); y += 28;
      g.text(tr('网格取样有误差。理论上各区面积相等。', 'Grid sampling introduces error. Exact zone areas are equal.'), x, y, { size: 11, color: COL.dim }); y += 26;
      g.text(tr('颜色表示折回第一区所用倒格矢 G 的方向，同方向的 G 可以有不同长度。', 'Colour shows the direction of the folding vector G. Vectors of different lengths can share a colour.'), x, y, { size: 11.5, maxW: ir.w - 28 }); y += 56;
      g.text(tr('为什么重要：自由电子的 E = ħ²k²/2m 在第 n 区的部分，折回第一区就成了第 n 条能带（约化区图景）；费米面的构造（哈里森作图）也靠这一步。', 'Why it matters: the part of the free-electron E = ħ²k²/2m lying in zone n becomes the n-th band when folded into zone 1 (reduced-zone scheme); Fermi-surface construction (Harrison) relies on the same step.'), x, y, { size: 11.5, maxW: ir.w - 28, color: COL.dim });
      if (P.mode === 'zones') g.text(tr('切换到“折回第一区”看拼图。', 'Switch to “fold” to watch the jigsaw.'), x, ir.y + ir.h - 20, { size: 11.5, color: COL.ef });
    },
    caption(P, M, S) {
      if (P.mode === 'fold') return [`第 ${P.zone} 区的碎片各自平移一个倒格矢，恰好铺满第一区——每个高阶区的面积都等于第一区。`, `The fragments of zone ${P.zone}, each shifted by a reciprocal-lattice vector, exactly tile zone 1 — every higher zone has the same area.`];
      return [`第 ${P.zone} 区由 ${P.zone === 1 ? '一整块' : '若干分离的碎片'}组成，边界都是布拉格面（Γ 与倒格点连线的中垂线）。`, `Zone ${P.zone} is ${P.zone === 1 ? 'one piece' : 'made of separate fragments'}; all boundaries are Bragg planes (perpendicular bisectors of Γ–G).`];
    },
  });

  /* ───── quasicrystal ───── */
  function deBruijn(nGrid, angStep, gamma, K) {    // multigrid method → rhombus tiles
    const e = []; for (let j = 0; j < nGrid; j++) e.push([Math.cos(j * angStep), Math.sin(j * angStep)]);
    const tiles = [];
    for (let r = 0; r < nGrid; r++) for (let s = r + 1; s < nGrid; s++) {
      const det = e[r][0] * e[s][1] - e[r][1] * e[s][0]; if (Math.abs(det) < 1e-9) continue;
      for (let kr = -K; kr <= K; kr++) for (let ks = -K; ks <= K; ks++) {
        const cr = kr + gamma[r], cs = ks + gamma[s];
        const p = [(cr * e[s][1] - cs * e[r][1]) / det, (e[r][0] * cs - e[s][0] * cr) / det];
        const k = e.map((ej, j) => Math.ceil(p[0] * ej[0] + p[1] * ej[1] - gamma[j]));
        const vert = (dr, ds) => { const kk = k.slice(); kk[r] = kr + dr; kk[s] = ks + ds; let x = 0, y = 0; kk.forEach((v, j) => { x += v * e[j][0]; y += v * e[j][1]; }); return [x, y]; };
        tiles.push({ v: [vert(0, 0), vert(1, 0), vert(1, 1), vert(0, 1)], type: Math.min(s - r, nGrid - (s - r)) });
      }
    }
    return tiles;
  }
  const QC = {
    penrose: { zh: '彭罗斯（5 重 → 10 重衍射）', en: 'Penrose (5-fold → 10-fold pattern)', n: 5, ang: 2 * Math.PI / 5, gam: [0.2, 0.2, 0.2, 0.2, 0.2].map((v, i) => v + [0.013, -0.021, 0.008, 0.017, -0.017][i]), K: 6 },
    ammann: { zh: 'Ammann–Beenker（8 重）', en: 'Ammann–Beenker (8-fold)', n: 4, ang: Math.PI / 4, gam: [0.31, 0.27, 0.13, 0.29], K: 7 },
    periodic: { zh: '周期正方（对照）', en: 'periodic square (control)', n: 2, ang: Math.PI / 2, gam: [0.3, 0.3], K: 7 },
  };
  L.define('quasicrystal', {
    choices: [{ k: 'q', zh: '拼图', en: 'Tiling', opts: Object.keys(QC).map((k) => [k, QC[k].zh, QC[k].en]), def: 'penrose' }],
    params: [{ k: 'qmax', zh: '衍射图范围 |q|', en: 'Pattern range |q|', min: 4, max: 14, step: 0.5, def: 9 }],
    model(P) {
      const q = QC[P.q], tiles = deBruijn(q.n, q.ang, q.gam, q.K);
      const vmap = new Map(); tiles.forEach((t) => t.v.forEach((v) => { if (Math.hypot(v[0], v[1]) < 7.5) vmap.set(v[0].toFixed(3) + ',' + v[1].toFixed(3), v); }));
      const verts = [...vmap.values()];
      // diffraction |Σ e^{iq·r}|² on a grid, with a soft Gaussian window to suppress edge ringing
      const N = 84, I = new Float32Array(N * N); let mx = 0;
      const wts = verts.map((v) => Math.exp(-(v[0] * v[0] + v[1] * v[1]) / 28));
      for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
        const qx = (a / (N - 1) * 2 - 1) * P.qmax, qy = (b / (N - 1) * 2 - 1) * P.qmax; let re = 0, im = 0;
        for (let i = 0; i < verts.length; i++) { const ph = qx * verts[i][0] + qy * verts[i][1]; re += wts[i] * Math.cos(ph); im += wts[i] * Math.sin(ph); }
        const v = re * re + im * im; I[a * N + b] = v; if (v > mx && (Math.abs(qx) > 0.5 || Math.abs(qy) > 0.5)) mx = v;
      }
      return { tiles, verts, I, N, mx, q };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.52);
      const titles = {
        penrose: ['实空间：两种菱形非周期拼成', 'Real space: two rhombi tile aperiodically'],
        ammann: ['实空间：正方形和 45° 菱形非周期拼成', 'Real space: squares and 45° rhombi tile aperiodically'],
        periodic: ['实空间：周期正方拼图', 'Real space: periodic square tiling'],
      };
      const r = g.panel(6, 6, lw, h - 12, tr(...titles[P.q]));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = Math.min(r.w, r.h) / 9.5;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      const rot = S.t * 0.04;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const tc = ['#2b3a4d', '#d98c4a', '#4a87c5', '#7fc77f'];
      M.tiles.forEach((t) => {
        const pts = t.v.map((v) => [cx + sc * (cr * v[0] - sr * v[1]), cy - sc * (sr * v[0] + cr * v[1])]);
        if (pts.every((p) => p[0] < r.x || p[0] > r.x + r.w || p[1] < r.y || p[1] > r.y + r.h)) return;
        ctx.fillStyle = tc[t.type] || '#555'; ctx.globalAlpha = 0.8; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#0f141b'; ctx.lineWidth = 1; ctx.stroke();
      });
      ctx.restore();
      const dr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('有限拼图区的衍射图（对数色标）', 'Diffraction from a finite patch (log scale)'));
      const side = Math.min(dr.w - 24, dr.h - 50), x0 = dr.x + (dr.w - side) / 2, y0 = dr.y + 32, px = side / M.N;
      for (let a = 0; a < M.N; a++) for (let b = 0; b < M.N; b++) {
        const v = Math.log10(1 + 300 * M.I[a * M.N + b] / M.mx) / Math.log10(301);
        ctx.fillStyle = `rgb(${Math.round(255 * clamp(v * 1.4, 0, 1))},${Math.round(220 * clamp(v * 1.2 - 0.15, 0, 1))},${Math.round(120 + 135 * v)})`;
        ctx.fillRect(x0 + a * px, y0 + (M.N - 1 - b) * px, px + 0.5, px + 0.5);
      }
      g.text(tr(`顶点 ${M.verts.length} 个；q ∈ [−${P.qmax}, ${P.qmax}]（1/边长）`, `${M.verts.length} vertices; q ∈ [−${P.qmax}, ${P.qmax}] (1/edge)`), dr.x + 12, dr.y + dr.h - 12, { size: 11, color: COL.dim });
    },
    caption(P) {
      const note = {
        penrose: ['彭罗斯拼图没有平移周期，但衍射图仍是锐利斑点，并呈 10 重对称——周期晶体不可能有的对称性。Shechtman 于 1982 年在急冷 Al–Mn 合金中观测到类似的十重衍射对称性，并于 1984 年发表。', 'The Penrose tiling has no translational period, yet its pattern is made of sharp spots with 10-fold symmetry — impossible for a periodic crystal. Shechtman observed analogous tenfold diffraction symmetry in rapidly quenched Al–Mn in 1982 and published it in 1984.'],
        ammann: ['Ammann–Beenker 拼图（正方 + 45° 菱形）给出 8 重对称的锐利衍射斑。', 'The Ammann–Beenker tiling (squares + 45° rhombi) gives sharp spots with 8-fold symmetry.'],
        periodic: ['对照：周期正方格子的衍射斑落在规则的倒格子上，只有 4 重对称。', 'Control: a periodic square lattice diffracts onto a regular reciprocal lattice with only 4-fold symmetry.'],
      }[P.q];
      return [note[0] + ' 有限拼图区会展宽斑点，图中强度只近似具有理想对称性。', note[1] + ' The finite patch broadens spots and only approximates the ideal intensity symmetry.'];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
