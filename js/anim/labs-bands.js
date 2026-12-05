/* 格物 SolidLab — labs: band theory additions (Claude). Most band labs are ported from BandLab (labs-bl-*.js). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, tr } = U;
  const ZC = ['rgba(126,231,135,0.55)', 'rgba(121,192,255,0.55)', 'rgba(255,166,87,0.55)', 'rgba(210,168,255,0.55)', 'rgba(255,123,114,0.45)'];
  const ZS = ['#7ee787', '#79c0ff', '#ffa657', '#d2a8ff', '#ff7b72'];
  const Gs = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) Gs.push([i, j]);   // reciprocal vectors in units of 2π/a
  // sorted distances |k − G| for k in units of 2π/a
  const ranks = (kx, ky) => Gs.map(([gx, gy]) => [Math.hypot(kx - gx, ky - gy), gx, gy]).sort((a, b) => a[0] - b[0]);

  // geometry caches (parameter-independent)
  let CB = null;
  function caches() {
    if (CB) return CB;
    const half = 1.15, N = 120, big = new Int8Array(N * N), M2 = 60, small = [0, 1, 2, 3].map(() => new Float32Array(M2 * M2)), fly = [];
    const zoneOf = (rk) => { for (let n = 0; n < rk.length; n++) if (rk[n][1] === 0 && rk[n][2] === 0) return n; return 9; };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const kx = -half + (i + 0.5) * 2 * half / N, ky = half - (j + 0.5) * 2 * half / N; big[i * N + j] = zoneOf(ranks(kx, ky)); }
    for (let i = 0; i < M2; i++) for (let j = 0; j < M2; j++) { const rk = ranks(-0.5 + (i + 0.5) / M2, 0.5 - (j + 0.5) / M2); for (let n = 0; n < 4; n++) small[n][i * M2 + j] = rk[n][0]; }
    for (let kx = -half; kx <= half; kx += 0.045) for (let ky = -half; ky <= half; ky += 0.045) { const z = zoneOf(ranks(kx, ky)); if (z < 4) fly.push([kx, ky, z, kx - Math.round(kx), ky - Math.round(ky)]); }
    CB = { half, N, big, M2, small, fly }; return CB;
  }

  /* ───── fermi_surface (Harrison construction, 2D square lattice) ───── */
  L.define('fermi_surface', {
    params: [{ k: 'Z', zh: '每个原胞的电子数 Z', en: 'Electrons per primitive cell Z', min: 0.5, max: 4, step: 0.01, def: 2 }],
    init(S) { S.tt = 0; },
    step(S, dt) { S.tt += dt; },
    model(P) { return { kF: Math.sqrt(P.Z / (2 * Math.PI)) }; },   // πk_F² = (Z/2)(2π/a)²
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.min(Math.round(w * 0.46), h - 12);
      const r = g.panel(6, 6, lw, h - 12, tr('扩展区图：以 Γ 为心画自由电子费米圆，布拉格线把它切成各布里渊区', 'Extended zones: the free-electron Fermi circle about Γ, cut by Bragg lines into zones'));
      const C = caches(), half = C.half, sz = Math.min(r.w - 20, r.h - 40), sc = sz / (2 * half), cx = r.x + r.w / 2, cy = r.y + 26 + sz / 2;
      const N = C.N, cs = sz / N;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const kx = -half + (i + 0.5) * 2 * half / N, ky = half - (j + 0.5) * 2 * half / N, zone = C.big[i * N + j];
        const inF = Math.hypot(kx, ky) < M.kF, hl = Math.floor(S.tt / 2.5) % 4;
        ctx.fillStyle = zone < 5 ? ZC[zone].replace(/0\.\d+\)$/, (inF ? (zone === hl ? '0.95)' : '0.6)') : '0.12)')) : 'rgba(80,80,80,0.1)';
        ctx.fillRect(cx - sz / 2 + i * cs, cy - sz / 2 + j * cs, cs + 0.4, cs + 0.4);
      }
      // Bragg lines (perpendicular bisectors of G)
      ctx.save(); ctx.beginPath(); ctx.rect(cx - sz / 2, cy - sz / 2, sz, sz); ctx.clip();
      Gs.forEach(([gx, gy]) => { const L0 = Math.hypot(gx, gy); if (!L0 || L0 > 3) return; const mx = gx / 2, my = gy / 2, dx = -gy / L0, dy = gx / L0; g.line(cx + (mx - 3 * dx) * sc, cy - (my - 3 * dy) * sc, cx + (mx + 3 * dx) * sc, cy - (my + 3 * dy) * sc, 'rgba(215,224,234,0.35)', 1); });
      ctx.restore();
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, cy, M.kF * sc, 0, 7); ctx.stroke();
      g.text('Γ', cx + 4, cy - 6, { size: 11, bold: true });
      const x2 = r.x + r.w + 10, ww = w - x2 - 6, hl = Math.floor(S.tt / 2.5) % 4, prog = Math.min(1, (S.tt % 2.5) / 1.6);
      const bw = Math.min((ww - 18) / 2, (h - 40) / 2 - 8), cell = (k, row, col) => ({ x: x2 + col * (bw + 12), y: 6 + row * (bw + 26) });
      for (let n = 0; n < 4; n++) {
        const folding = n === hl && prog < 1, p = cell(n, Math.floor(n / 2), n % 2);
        const title = folding ? tr(`第 ${n + 1} 区：正在折回…`, `Zone ${n + 1}: folding…`) : tr(`第 ${n + 1} 区 → 约化到第一布里渊区`, `Zone ${n + 1} → reduced to the 1st BZ`);
        const pr = g.panel(p.x, p.y, bw, bw + 20, title);
        const M2 = C.M2, c2 = (bw - 12) / M2, ox = pr.x + 6, oy = pr.y + 20;
        for (let i = 0; i < M2; i++) for (let j = 0; j < M2; j++) {
          const occ = C.small[n][i * M2 + j] < M.kF;
          const show = !folding && occ;
          ctx.fillStyle = show ? ZS[n] : 'rgba(255,255,255,0.04)'; ctx.fillRect(ox + i * c2, oy + j * c2, c2 + 0.4, c2 + 0.4);
        }
        ctx.strokeStyle = n === hl ? COL.ef : COL.grid; ctx.lineWidth = n === hl ? 2 : 1; ctx.strokeRect(ox, oy, M2 * c2, M2 * c2);
        // filled = electrons; a filled region surrounding empty corners/centre = hole surface
      }
      // animate the highlighted zone's pieces flying back by −G into the first BZ (drawn on the big panel)
      if (prog < 1) {
        ctx.fillStyle = ZS[hl];
        for (const [kx, ky, zone, tx, ty] of C.fly) {
          if (zone !== hl || Math.hypot(kx, ky) >= M.kF) continue; const e = prog * prog * (3 - 2 * prog);
          ctx.fillRect(cx + (kx + (tx - kx) * e) * sc - 1.5, cy - (ky + (ty - ky) * e) * sc - 1.5, 3, 3);
        }
        g.rect(cx - 0.5 * sc, cy - 0.5 * sc, sc, sc, null, COL.ef);
      }
    },
    caption(P, M) {
      const z = P.Z;
      const desc = z <= Math.PI / 2 ? ['费米圆完全落在第一区内，例如模型中 Z = 1 时。', 'The circle lies entirely inside zone 1, for example at Z = 1 in this model.'] : z < 2 ? ['费米圆刚刚越过第一区边界：第一区角落出现空穴口袋，第二区边缘出现电子口袋。', 'The circle just crosses the first-zone boundary: hole pockets in the first-zone corners, electron pockets in the second zone.'] : [z < Math.PI ? '第一区角落仍有未占据态，部分电子已进入更高区。Z = 2 并不保证第一条能带填满。' : '费米圆已覆盖整个第一区；更高区仍部分占据。', z < Math.PI ? 'The first zone still has empty corners while higher zones are partly occupied. Z = 2 alone does not guarantee a filled first band.' : 'The Fermi circle covers all of the first zone, and higher zones remain partly occupied.'];
      return [`哈里森作图：自由电子费米圆面积 πk_F² = (Z/2)(2π/a)²，Z = ${z} 时 k_F = ${M.kF.toFixed(3)}·2π/a。第 n 区中的费米圆弧平移一个倒格矢 G 后拼回第一布里渊区，就是第 n 能带的费米面（动画中高亮的那一块正在被移回）。${desc[0]}弱周期势可在简并处开隙并改变费米线的形状和连通性。`,
        `Harrison construction: the free-electron circle has area πk_F² = (Z/2)(2π/a)²; for Z = ${z}, k_F = ${M.kF.toFixed(3)}·2π/a. The arcs of the Fermi circle in zone n, translated by reciprocal vectors G back into the first BZ, form the Fermi surface of band n (the highlighted piece is being moved back). ${desc[1]} A weak periodic potential can open gaps at degeneracies and change the shape and connectivity of the Fermi contours.`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
