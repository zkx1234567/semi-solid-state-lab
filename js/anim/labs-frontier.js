/* 格物 SolidLab — labs: low dimensions, correlations & topology (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;

  /* ── numerics ── */
  // symmetric tridiagonal eigenproblem (implicit QL). diag d[n], off e[n] (e[i] couples i,i+1). Returns {val, vec} with vec[k] = k-th eigenvector, ascending.
  function tridiag(d0, e0) {
    const n = d0.length, d = d0.slice(), e = e0.slice(); e[n - 1] = 0;
    const z = []; for (let i = 0; i < n; i++) { z.push(new Float64Array(n)); z[i][i] = 1; }
    for (let l = 0; l < n; l++) {
      let iter = 0, m;
      do {
        for (m = l; m < n - 1; m++) { const dd = Math.abs(d[m]) + Math.abs(d[m + 1]); if (Math.abs(e[m]) <= 1e-14 * dd) break; }
        if (m !== l) {
          if (iter++ > 80) break;
          let g = (d[l + 1] - d[l]) / (2 * e[l]), r = Math.hypot(g, 1);
          g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
          let s = 1, c = 1, p = 0, i, under = false;
          for (i = m - 1; i >= l; i--) {
            let f = s * e[i]; const b = c * e[i];
            r = Math.hypot(f, g); e[i + 1] = r;
            if (r === 0) { d[i + 1] -= p; e[m] = 0; under = true; break; }
            s = f / r; c = g / r; g = d[i + 1] - p; r = (d[i] - g) * s + 2 * c * b; p = s * r; d[i + 1] = g + p; g = c * r - b;
            for (let k = 0; k < n; k++) { f = z[k][i + 1]; z[k][i + 1] = s * z[k][i] + c * f; z[k][i] = c * z[k][i] - s * f; }
          }
          if (under) continue;
          d[l] -= p; e[l] = g; e[m] = 0;
        }
      } while (m !== l);
    }
    const idx = [...Array(n).keys()].sort((a, b) => d[a] - d[b]);
    return { val: idx.map((i) => d[i]), vec: idx.map((i) => { const v = new Float64Array(n); for (let k = 0; k < n; k++) v[k] = z[k][i]; return v; }) };
  }
  // dense real-symmetric Jacobi
  function jacobi(A0) {
    const n = A0.length, a = A0.map((r) => Float64Array.from(r)), V = []; for (let i = 0; i < n; i++) { V.push(new Float64Array(n)); V[i][i] = 1; }
    for (let sw = 0; sw < 60; sw++) {
      let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
      if (off < 1e-22) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const kp = a[k][p], kq = a[k][q]; a[k][p] = c * kp - s * kq; a[k][q] = s * kp + c * kq; }
        for (let k = 0; k < n; k++) { const pk = a[p][k], qk = a[q][k]; a[p][k] = c * pk - s * qk; a[q][k] = s * pk + c * qk; }
        for (let k = 0; k < n; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq; }
      }
    }
    const idx = [...Array(n).keys()].sort((x, y) => a[x][x] - a[y][y]);
    return { val: idx.map((i) => a[i][i]), vec: idx.map((i) => { const v = new Float64Array(n); for (let k = 0; k < n; k++) v[k] = V[k][i]; return v; }) };
  }
  U.tridiag = tridiag; U.jacobi = jacobi;
  const heat = (v) => { const x = clamp(v, -1, 1); return x >= 0 ? `rgb(${Math.round(30 + 225 * x)},${Math.round(40 + 110 * x)},${Math.round(60 + 30 * x)})` : `rgb(${Math.round(30 + 40 * -x)},${Math.round(40 + 120 * -x)},${Math.round(60 + 195 * -x)})`; };

  /* ───── graphene ───── */
  const fG = (kx, ky) => { const a1 = 1.5 * kx + Math.sqrt(3) / 2 * ky, a2 = 1.5 * kx - Math.sqrt(3) / 2 * ky; const re = 1 + Math.cos(a1) + Math.cos(a2), im = -Math.sin(a1) - Math.sin(a2); return Math.hypot(re, im); };   // |f(k)|, k in 1/a_CC
  L.define('graphene', {
    params: [{ k: 'EF', zh: '费米能级（栅压调节）E_F', en: 'Fermi level (gate-tuned) E_F', min: -1, max: 1, step: 0.01, def: 0.3, unit: 'eV' }],
    init(S) { S.rot = 0.6; },
    step(S, dt) { S.rot += dt * 0.25; },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, t = 2.8, a = 0.142e-9, hb = 1.054571817e-34, vF = 1.5 * t * 1.602e-19 * a / hb;
      const c1 = Math.round(w * 0.28), c2 = Math.round(w * 0.38);
      const r = g.panel(6, 6, c1, h - 12, tr('蜂窝晶格 = 两套三角子晶格 A（橙）、B（蓝）', 'Honeycomb = two triangular sublattices A (orange) and B (blue)'));
      const s = 22, ox = r.x + r.w / 2, oy = r.y + r.h * 0.42;
      for (let i = -4; i <= 4; i++) for (let j = -5; j <= 5; j++) {
        const x = ox + s * (1.5 * i), y = oy + s * (Math.sqrt(3) * j + (i % 2 ? Math.sqrt(3) / 2 : 0));
        if (Math.abs(x - ox) > r.w / 2 - 14 || Math.abs(y - oy) > r.h * 0.36) continue;
        const bx = x + s, by = y; g.line(x, y, bx, by, COL.grid, 2); g.line(x, y, x - s / 2, y - s * Math.sqrt(3) / 2, COL.grid, 2); g.line(x, y, x - s / 2, y + s * Math.sqrt(3) / 2, COL.grid, 2);
        U.ball(ctx, x, y, 5, '#e9895f'); if (Math.abs(bx - ox) < r.w / 2 - 14) U.ball(ctx, bx, by, 5, '#5fb3ff');
      }
      // Brillouin zone with K, K'
      const bz = { x: r.x + r.w / 2, y: r.y + r.h * 0.84 }, R = 40;
      ctx.strokeStyle = COL.dim; ctx.lineWidth = 1.5; ctx.beginPath(); for (let k = 0; k <= 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6; const x = bz.x + R * Math.cos(an), y = bz.y + R * Math.sin(an); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6; ctx.fillStyle = k % 2 ? COL.a2 : COL.ef; ctx.beginPath(); ctx.arc(bz.x + R * Math.cos(an), bz.y + R * Math.sin(an), 4, 0, 7); ctx.fill(); }
      g.text(tr('布里渊区：K（黄）、K′（紫）处出现狄拉克锥', 'BZ: Dirac cones at K (yellow) and K′ (purple)'), bz.x, bz.y + R + 14, { align: 'center', size: 10, color: COL.dim });
      // 3D band surface
      const r2 = g.panel(c1 + 12, 6, c2, h - 12, tr('紧束缚能带 E = ±t|1 + e^{ik·a₁} + e^{ik·a₂}|（t = 2.8 eV）', 'Tight-binding bands E = ±t|1 + e^{ik·a₁} + e^{ik·a₂}| (t = 2.8 eV)'));
      const V = U.view3(r2.x + r2.w / 2, r2.y + r2.h / 2 + 10, r2.w * 0.16, S.rot, 0.45), N = 30, K = 2.6, zs = 0.42;
      const draw = (sg, col) => {
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i <= N; i++) {
          ctx.beginPath();
          for (let j = 0; j <= N; j++) {
            const u = -K + 2 * K * i / N, v = -K + 2 * K * j / N, kx = pass ? v : u, ky = pass ? u : v;
            const E = sg * fG(kx, ky), p = V(kx, ky, E * zs);
            j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
          }
          ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke();
        }
      };
      draw(-1, 'rgba(95,179,255,0.55)'); draw(1, 'rgba(255,159,107,0.55)');
      const ef = P.EF / t, q = Math.abs(ef) / 1.5, KR = 4 * Math.PI / (3 * Math.sqrt(3)); ctx.strokeStyle = COL.ef; ctx.lineWidth = 2;
      for (let c = 0; c < 6; c++) { const ac = Math.PI / 6 + c * Math.PI / 3, kx0 = KR * Math.cos(ac), ky0 = KR * Math.sin(ac); if (Math.abs(kx0) > K || Math.abs(ky0) > K) continue; ctx.beginPath(); for (let k = 0; k <= 40; k++) { const an = k / 40 * 2 * Math.PI, p = V(kx0 + q * Math.cos(an), ky0 + q * Math.sin(an), ef * zs); k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
      // path plot Γ–K–M–Γ
      const x3 = c1 + c2 + 18, ww = w - x3 - 6;
      const Kp = [2 * Math.PI / 3, 2 * Math.PI / (3 * Math.sqrt(3))], Mp = [2 * Math.PI / 3, 0];
      const seg = [[[0, 0], Kp], [Kp, Mp], [Mp, [0, 0]]], lens = seg.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1])), Ltot = lens.reduce((x, y) => x + y, 0);
      const xs = [], up = [], dn = []; let acc = 0;
      seg.forEach(([p, q], si) => { for (let k = 0; k <= 60; k++) { const u = k / 60, kx = p[0] + (q[0] - p[0]) * u, ky = p[1] + (q[1] - p[1]) * u; xs.push(acc + lens[si] * u); const E = t * fG(kx, ky); up.push(E); dn.push(-E); } acc += lens[si]; });
      const Pp = g.plot({ x: x3, y: 6, w: ww, h: h - 12 }, { x: [0, Ltot], y: [-9, 9], xl: 'Γ        K     M         Γ', yl: 'E (eV)', zeroY: true, title: tr('沿高对称线：K 点处两带线性相交', 'Along symmetry lines: bands cross linearly at K') });
      Pp.curve(xs, up, '#ff9f6b', 2.2); Pp.curve(xs, dn, '#5fb3ff', 2.2); Pp.hline(P.EF, COL.ef, [5, 3], 'E_F');
      Pp.vline(lens[0], COL.dim, [2, 3]); Pp.vline(lens[0] + lens[1], COL.dim, [2, 3]);
      void vF;
    },
    caption(P) {
      const t = 2.8, a = 0.142e-9, hb = 1.054571817e-34, vF = 1.5 * t * 1.602e-19 * a / hb, n = (P.EF * 1.602e-19) ** 2 / (Math.PI * hb * hb * vF * vF);
      return [`石墨烯是单层碳原子构成的蜂窝晶格。A、B 两套子晶格让每个 k 点有两个态，紧束缚能带在布里渊区角上的 K、K′ 点恰好相交，附近 E = ±ħv_F|q|，像无质量的相对论粒子，v_F = 3ta_CC/(2ħ) ≈ ${sci(vF, 2)} m/s（光速的 1/300）。中性时 E_F 正好在狄拉克点；用栅压移到 ${P.EF} eV 后载流子密度 n = E_F²/πħ²v_F² ≈ ${sci(n * 1e-4, 2)} cm⁻²（${P.EF === 0 ? '电中性' : P.EF > 0 ? '电子' : '空穴'}）。2004 年海姆和诺沃肖洛夫用胶带剥离出石墨烯，2010 年获诺贝尔奖。图中黄色小圆和载流子密度用的是线性狄拉克近似，E_F 接近 ±1 eV 时真实紧束缚等能线会翘曲（三角扭曲）。`,
        `Graphene is a single honeycomb layer of carbon. The A and B sublattices give two states per k, and the tight-binding bands touch exactly at the BZ corners K and K′, near which E ≈ ±ħv_F|q| — like massless relativistic particles, with v_F = 3ta_CC/(2ħ) ≈ ${sci(vF, 2)} m/s (c/300). Neutral graphene has E_F at the Dirac point; gating it to ${P.EF} eV gives n = E_F²/πħ²v_F² ≈ ${sci(n * 1e-4, 2)} cm⁻² (${P.EF === 0 ? 'charge neutral' : P.EF > 0 ? 'electrons' : 'holes'}). Geim and Novoselov peeled it off with sticky tape in 2004 (Nobel 2010). The small yellow circles and the carrier density use the linear Dirac approximation; near E_F = ±1 eV the full tight-binding contours warp (trigonal warping).`];
    },
  });

  /* ───── berry_phase ───── */
  L.define('berry_phase', {
    params: [
      { k: 'th', zh: '磁场扫过的圆锥半角 θ', en: 'Half-angle θ of the field’s cone', min: 0, max: 180, step: 1, def: 60, unit: '°' },
      { k: 'm', zh: '狄拉克质量 m（贝里曲率图）', en: 'Dirac mass m (curvature panel)', min: 0.05, max: 1, step: 0.01, def: 0.3 },
    ],
    init(S) { S.ph = 0; S.loops = 0; },
    step(S, dt) { S.ph += dt * 0.9; if (S.ph > 2 * Math.PI) { S.ph -= 2 * Math.PI; S.loops++; } },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42), th = P.th * Math.PI / 180;
      const r = g.panel(6, 6, lw, h - 12, tr('自旋 1/2 绝热地跟随缓慢转动的磁场 B（沿圆锥绕一圈）', 'A spin-½ adiabatically follows a slowly rotating field B (one loop round a cone)'));
      const V = U.view3(r.x + r.w / 2, r.y + r.h / 2 + 10, Math.min(r.w, r.h) * 0.32, 0.5, 0.35);
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let a = 0; a <= 6.3; a += 0.08) { const p = k === 0 ? V(Math.cos(a), Math.sin(a), 0) : k === 1 ? V(Math.cos(a), 0, Math.sin(a)) : V(0, Math.cos(a), Math.sin(a)); a ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
      // shaded cap = solid angle
      ctx.fillStyle = 'rgba(255,209,102,0.18)'; ctx.beginPath(); for (let a = 0; a <= 6.3; a += 0.08) { const p = V(Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a), Math.cos(th)); a ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.closePath(); ctx.fill();
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 1.5; ctx.stroke();
      const o = V(0, 0, 0), b = V(Math.sin(th) * Math.cos(S.ph), Math.sin(th) * Math.sin(S.ph), Math.cos(th));
      g.arrow(o[0], o[1], b[0], b[1], COL.field, 3, 9); g.text('B, ⟨σ⟩', b[0] + 8, b[1] - 8, { color: COL.field, bold: true });
      const zp = V(0, 0, 1.25); g.arrow(o[0], o[1], zp[0], zp[1], COL.dim, 1); g.text('z', zp[0] + 6, zp[1], { color: COL.dim });
      const Om = 2 * Math.PI * (1 - Math.cos(th)), gam = -Om / 2;
      g.text(tr(`立体角 Ω = 2π(1 − cos θ) = ${(Om / Math.PI).toFixed(2)}π`, `Solid angle Ω = 2π(1 − cos θ) = ${(Om / Math.PI).toFixed(2)}π`), r.x + 14, r.y + r.h - 40, { color: COL.ef });
      g.text(tr(`每绕一圈获得贝里相位 γ = −Ω/2 = ${(gam / Math.PI).toFixed(2)}π（已绕 ${S.loops} 圈）`, `Berry phase per loop γ = −Ω/2 = ${(gam / Math.PI).toFixed(2)}π (${S.loops} loops so far)`), r.x + 14, r.y + r.h - 20, { color: COL.ef });
      const x2 = lw + 12, ww = w - x2 - 6, hh = (h - 18) / 2;
      const Pp = g.plot({ x: x2, y: 6, w: ww, h: hh }, { x: [0, 180], y: [-1.05, 0.05], xl: 'θ (°)', yl: 'γ / 2π', title: tr('几何相位只取决于路径围住的立体角，与转多快无关', 'The geometric phase depends only on the enclosed solid angle, not on speed') });
      Pp.fn((d) => -(1 - Math.cos(d * Math.PI / 180)) / 2, COL.a2, 2.4); Pp.dot(P.th, gam / (2 * Math.PI), COL.ef, 6);
      // Berry curvature of a massive 2D Dirac model, lower band
      const r3 = g.panel(x2, hh + 12, ww, hh, tr(`有质量狄拉克模型 H = q_xσ_x + q_yσ_y + mσ_z 的下带贝里曲率 Ω(q) = m/[2(q² + m²)^{3/2}]`, `Lower-band Berry curvature of H = q_xσ_x + q_yσ_y + mσ_z: Ω(q) = m/[2(q² + m²)^{3/2}]`));
      const N = 44, cs = Math.min((r3.w - 160) / N, (r3.h - 34) / N), ox = r3.x + 12, oy = r3.y + 24, qm = 2, peak = 1 / (2 * P.m * P.m);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const qx = -qm + 2 * qm * (i + 0.5) / N, qy = -qm + 2 * qm * (j + 0.5) / N, O = P.m / (2 * Math.pow(qx * qx + qy * qy + P.m * P.m, 1.5)); ctx.fillStyle = heat(Math.sqrt(O / peak)); ctx.fillRect(ox + i * cs, oy + j * cs, cs + 0.5, cs + 0.5); }
      g.text(tr('∫Ω d²q = π·sign(m)', '∫Ω d²q = π·sign(m)'), ox + N * cs + 12, oy + 20, { size: 11, color: COL.ef });
      g.text(tr('质量越小，曲率越集中', 'smaller mass → sharper peak'), ox + N * cs + 12, oy + 42, { size: 11, color: COL.dim, maxW: r3.x + r3.w - ox - N * cs - 20 });
    },
    caption(P) {
      const th = P.th * Math.PI / 180, Om = 2 * Math.PI * (1 - Math.cos(th));
      return [`贝里（1984）：量子态在参数空间沿闭合路径绝热演化一圈，除动力学相位外还多出一个只由几何决定的相位 γ = i∮⟨u|∇u⟩·dR。对沿磁场方向的自旋 1/2 本征态，γ = −Ω/2，其中 Ω 是磁场方向扫过的立体角（当前 ${(Om / Math.PI).toFixed(2)}π）。θ = 180° 时 Ω = 4π，γ = −2π，等价于零。把参数换成晶体动量 k，“贝里曲率” Ω(k) 就像动量空间的磁场：它给电子一个反常速度 −k̇ × Ω，是反常霍尔效应、谷霍尔效应与拓扑能带（陈数 = ∫Ω/2π）的共同根源。阴影圆盘只是示意立体角，大角度时并不忠实；曲率热图只画了有限的一块平面，而打印的积分是对整个平面算的。`,
        `Berry (1984): a quantum state carried adiabatically round a closed path in parameter space picks up, besides the dynamical phase, a purely geometric phase γ = i∮⟨u|∇u⟩·dR. For a spin-½ eigenstate aligned with the field, γ = −Ω/2 where Ω is the solid angle swept by the field direction (now ${(Om / Math.PI).toFixed(2)}π). At θ = 180°, Ω = 4π and γ = −2π ≡ 0. With crystal momentum k as the parameter, the Berry curvature Ω(k) acts like a magnetic field in k-space: it adds an anomalous velocity −k̇ × Ω, the common root of the anomalous and valley Hall effects and of topological bands (Chern number = ∫Ω/2π). The shaded disk only illustrates the solid angle and is not faithful for large caps; the curvature heatmap shows a finite patch of the plane, while the printed integral is over the whole plane.`];
    },
  });

  /* ───── ssh_model ───── */
  const NSSH = 40;
  L.define('ssh_model', {
    params: [{ k: 'v', zh: '胞内跳跃 v（胞间 w = 1）', en: 'Intra-cell hopping v (inter-cell w = 1)', min: 0, max: 2, step: 0.01, def: 0.4 }],
    model(P) {
      const n = 2 * NSSH, d = new Array(n).fill(0), e = []; for (let i = 0; i < n - 1; i++) e.push(i % 2 ? -1 : -P.v); e.push(0);
      const sol = tridiag(d, e), mid = sol.val.map((x, i) => [Math.abs(x), i]).sort((a, b) => a[0] - b[0]);
      const i0 = mid[0][1], i1 = mid[1][1], topo = P.v < 1;
      // edge-localised combination of the two mid-gap states
      const a = sol.vec[i0], b = sol.vec[i1], L0 = new Float64Array(n), R0 = new Float64Array(n); for (let k = 0; k < n; k++) { L0[k] = (a[k] + b[k]) / Math.SQRT2; R0[k] = (a[k] - b[k]) / Math.SQRT2; }
      const left = new Float64Array(n); for (let k = 0; k < n; k++) left[k] = a[k] * a[k] + b[k] * b[k]; void L0; void R0;
      return { sol, topo, critical: P.v === 1, edge: left, eMid: sol.val[i0] };
    },
    init(S) { S.k = 0; },
    step(S, dt) { S.k += dt * 0.8; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.4);
      const r = g.panel(6, 6, w - 12, top, M.critical ? tr('临界点（v = w）：体能隙闭合', 'Critical point (v = w): bulk gap closes') : M.topo ? tr('拓扑相（v < w）：边缘态对的总概率权重（柱高）', 'Topological (v < w): combined probability weight of the edge pair (bars)') : tr('平庸相（v > w）：没有边缘态', 'Trivial (v > w): no edge states'));
      const n = 2 * NSSH, sx = (r.w - 30) / (n - 1), y0 = r.y + r.h - 30, x0 = r.x + 15;
      for (let i = 0; i < n - 1; i++) { const t = i % 2 ? 1 : P.v; g.line(x0 + i * sx, y0, x0 + (i + 1) * sx, y0, i % 2 ? COL.a4 : COL.a3, 1 + 3 * t); }
      for (let i = 0; i < n; i++) {
        const p = M.topo ? M.edge[i] : 0, x = x0 + i * sx;
        if (p > 1e-4) g.rect(x - sx * 0.35, y0 - 8 - p * (r.h - 70), sx * 0.7, p * (r.h - 70), i % 2 ? 'rgba(95,179,255,0.8)' : 'rgba(255,159,107,0.8)');
        U.ball(ctx, x, y0, 4.5, i % 2 ? '#5fb3ff' : '#e9895f');
      }
      g.legend(r.x + 14, r.y + 28, [[COL.a3, `v = ${P.v}`, 'line'], [COL.a4, 'w = 1', 'line'], ['#e9895f', 'A', 'dot'], ['#5fb3ff', 'B', 'dot']], 400);
      const c1 = Math.round(w * 0.32), c2 = Math.round(w * 0.32), y2 = top + 12, h2 = h - y2 - 6;
      const Pp = g.plot({ x: 6, y: y2, w: c1, h: h2 }, { x: [-Math.PI, Math.PI], y: [-3.2, 3.2], xl: 'k', yl: 'E', zeroY: true, title: tr('体能带 E = ±|v + w e^{ik}|，能隙 2|v − w|', 'Bulk bands E = ±|v + w e^{ik}|, gap 2|v − w|') });
      Pp.fn((k) => Math.hypot(P.v + Math.cos(k), Math.sin(k)), COL.a2, 2.2); Pp.fn((k) => -Math.hypot(P.v + Math.cos(k), Math.sin(k)), COL.a2, 2.2);
      const Q = g.plot({ x: c1 + 12, y: y2, w: c2, h: h2 }, { x: [0, 2 * NSSH], y: [-3.2, 3.2], xl: tr('本征态序号', 'eigenstate index'), yl: 'E', zeroY: true, title: tr(`开链（${NSSH} 个元胞）的全部本征能量`, `All eigenvalues of the open chain (${NSSH} cells)`) });
      M.sol.val.forEach((E, i) => Q.dot(i + 0.5, E, Math.abs(E) < 0.05 ? COL.ef : COL.a4, Math.abs(E) < 0.05 ? 5 : 2.5));
      const x3 = c1 + c2 + 18, ww = w - x3 - 6;
      const R = g.plot({ x: x3, y: y2, w: ww, h: h2 }, { x: [-2.4, 3.2], y: [-1.6, 1.6], xl: 'd_x = v + w cos k', yl: 'd_y = w sin k', zeroY: true, title: tr('d(k) 绕原点的圈数 = 拓扑不变量', 'Times d(k) winds round the origin = topological invariant') });
      R.fn(() => NaN, COL.dim); const xs = [], ys = []; for (let i = 0; i <= 200; i++) { const k = -Math.PI + 2 * Math.PI * i / 200; xs.push(P.v + Math.cos(k)); ys.push(Math.sin(k)); } R.curve(xs, ys, COL.a3, 2.2);
      R.vline(0, COL.grid, [2, 2]); R.dot(0, 0, COL.h, 5); const k = S.k % (2 * Math.PI) - Math.PI; R.dot(P.v + Math.cos(k), Math.sin(k), COL.ef, 6);
      R.label(-2.3, 1.35, M.critical ? tr('绕数未定义', 'winding undefined') : tr(`绕数 ν = ${M.topo ? 1 : 0}`, `winding ν = ${M.topo ? 1 : 0}`), M.topo ? COL.ef : COL.dim, { bold: true, size: 13 });
    },
    caption(P, M) {
      return [`SSH 模型（聚乙炔的单双键交替）：每个元胞两个原子，胞内跳跃 v、胞间跳跃 w。v = ${P.v}：${M.critical ? 'd(k) 穿过原点，体能隙为零，绕数未定义' : M.topo ? 'd(k) 绕原点一圈（ν = 1）；长开链两端各有一个手征对称性保护的边缘模，有限链两端耦合时能量可分裂' : 'd(k) 的圆不包含原点（ν = 0），平庸相；两端没有零能态'}。v = w 时能隙闭合——要改变拓扑不变量，必须先关闭能隙。这就是“体–边对应”：体的拓扑数决定了边界上必须有多少个零能态。最中间两个态的能量为 ±${sci(Math.abs(M.eMid), 1)}。`,
        `The SSH model (polyacetylene’s alternating bonds): two atoms per cell, intra-cell hopping v, inter-cell w. v = ${P.v}: ${M.critical ? 'd(k) crosses the origin, so the bulk is gapless and the winding is undefined' : M.topo ? 'd(k) winds once (ν = 1); a long open chain has one chiral-symmetry-protected mode at each end, with possible energy splitting from overlap in a finite chain' : 'the circle of d(k) misses the origin (ν = 0), the trivial phase; no zero-energy end states'}. At v = w the gap closes — the invariant can change only if the gap closes. This is bulk–boundary correspondence: the bulk topological number fixes how many zero modes must sit at the edge. The two middle levels have energies ±${sci(Math.abs(M.eMid), 1)}.`];
    },
  });

  /* ───── topological_insulator (Qi–Wu–Zhang Chern insulator) ───── */
  const NY_R = 18;
  function qwzLower(kx, ky, u) { const dx = Math.sin(kx), dy = Math.sin(ky), dz = u + Math.cos(kx) + Math.cos(ky), d = Math.hypot(dx, dy, dz); return dz >= 0 ? [[dx, -dy], [-(dz + d), 0]] : [[d - dz, 0], [-dx, -dy]]; }   // components as [re, im]
  L.define('topological_insulator', {
    params: [{ k: 'u', zh: '质量参数 u', en: 'Mass parameter u', min: -3, max: 3, step: 0.02, def: -1 }],
    model(P) {
      // Chern number by the Fukui–Hatsugai–Suzuki lattice method
      const critical = P.u === 0 || Math.abs(P.u) === 2;
      const N = 30, F = [], vec = [];
      for (let i = 0; i <= N; i++) { vec.push([]); for (let j = 0; j <= N; j++) { const v = qwzLower(-Math.PI + 2 * Math.PI * i / N, -Math.PI + 2 * Math.PI * j / N, P.u); const n = Math.sqrt(v[0][0] ** 2 + v[0][1] ** 2 + v[1][0] ** 2 + v[1][1] ** 2) || 1; vec[i].push(v.map((c) => [c[0] / n, c[1] / n])); } }
      const inner = (a, b) => [a[0][0] * b[0][0] + a[0][1] * b[0][1] + a[1][0] * b[1][0] + a[1][1] * b[1][1], a[0][0] * b[0][1] - a[0][1] * b[0][0] + a[1][0] * b[1][1] - a[1][1] * b[1][0]];
      const mul = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]], conj = (x) => [x[0], -x[1]];
      let C = 0;   // A = i⟨u|∇u⟩ is minus the plaquette link phase
      for (let i = 0; i < N; i++) { F.push([]); for (let j = 0; j < N; j++) { const u1 = inner(vec[i][j], vec[i + 1][j]), u2 = inner(vec[i + 1][j], vec[i + 1][j + 1]), u3 = inner(vec[i][j + 1], vec[i + 1][j + 1]), u4 = inner(vec[i][j], vec[i][j + 1]); const z = mul(mul(u1, u2), conj(mul(u3, u4))); const f = critical ? 0 : -Math.atan2(z[1], z[0]); F[i].push(f); C += f; } }
      C = critical ? null : Math.round(C / (2 * Math.PI)) || 0;
      // ribbon: open in y (NY_R sites), periodic in x
      const ks = [], bands = [], edge = [];
      for (let ik = 0; ik <= 60; ik++) {
        const kx = -Math.PI + 2 * Math.PI * ik / 60, n = 2 * NY_R, H = []; for (let i = 0; i < n; i++) H.push(new Float64Array(n));
        for (let y = 0; y < NY_R; y++) { const a = 2 * y; H[a][a] = P.u + Math.cos(kx); H[a + 1][a + 1] = -(P.u + Math.cos(kx)); H[a][a + 1] = H[a + 1][a] = Math.sin(kx);
          if (y < NY_R - 1) { const b = a + 2; const T = [[0.5, -0.5], [0.5, -0.5]]; for (let s = 0; s < 2; s++) for (let q = 0; q < 2; q++) { H[a + s][b + q] += T[s][q]; H[b + q][a + s] += T[s][q]; } } }
        const sol = jacobi(H); ks.push(kx); bands.push(sol.val); edge.push(sol.vec.map((v) => { let yb = 0; for (let i = 0; i < n; i++) yb += v[i] * v[i] * (Math.floor(i / 2) / (NY_R - 1)); return yb; }));
      }
      return { C, F, N, ks, bands, edge, critical };
    },
    init(S) { S.e = []; for (let i = 0; i < 26; i++) S.e.push({ p: S.R(), b: i < 8 ? 0 : i < 16 ? 1 : 2, x: S.R(), y: S.R(), a: S.R() * 6 }); },
    step(S, dt) { S.e.forEach((e) => { e.p = (e.p + dt * 0.12) % 1; e.a += dt * 3; }); },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, c1 = Math.round(w * 0.3), c2 = Math.round(w * 0.3);
      const r = g.panel(6, 6, c1, h - 12, M.critical ? tr('临界点：体能隙闭合', 'Critical point: bulk gap closes') : M.C ? tr('陈绝缘体：体内绝缘，边缘有单向导电通道', 'Chern insulator: insulating bulk, one-way conducting edges') : tr('普通绝缘体：体内、边缘都不导电', 'Ordinary insulator: neither bulk nor edge conducts'));
      const bx = r.x + 16, by = r.y + 40, bw = r.w - 32, bh = r.h - 110;
      g.rect(bx, by, bw, bh, 'rgba(120,140,170,0.12)', COL.grid);
      S.e.forEach((e) => {
        if (e.b === 2) { const x = bx + 20 + e.x * (bw - 40), y = by + 30 + e.y * (bh - 60); g.electron(x + 6 * Math.cos(e.a), y + 6 * Math.sin(e.a), 3.2, 0.7); return; }
        if (!M.C) return;
        const dir = Math.sign(M.C), u = dir > 0 ? e.p : 1 - e.p, per = 2 * (bw + bh), s = (u + (e.b ? 0.5 : 0)) % 1 * per;
        const pt = s < bw ? [bx + s, by] : s < bw + bh ? [bx + bw, by + s - bw] : s < 2 * bw + bh ? [bx + bw - (s - bw - bh), by + bh] : [bx, by + bh - (s - 2 * bw - bh)];
        g.electron(pt[0], pt[1], 4);
      });
      g.text(M.critical ? tr('陈数未定义', 'Chern number undefined') : tr(`陈数 C = ${M.C}`, `Chern number C = ${M.C}`), r.x + r.w / 2, r.y + r.h - 48, { align: 'center', bold: true, size: 15, color: M.C ? COL.ef : COL.dim });
      if (!M.critical) g.text('σ_xy = −C·e²/h (j_x = σ_xy E_y)', r.x + r.w / 2, r.y + r.h - 24, { align: 'center', size: 11, color: COL.dim });
      const r2 = g.panel(c1 + 12, 6, c2, h - 12, M.critical ? tr('能隙闭合：下带曲率未绘制', 'Gap closing: lower-band curvature omitted') : tr('下能带的贝里曲率 F(k)（布里渊区），∑F/2π = C', 'Lower-band Berry curvature F(k) over the BZ; ΣF/2π = C'));
      const cs = Math.min((r2.w - 20) / M.N, (r2.h - 60) / M.N), ox = r2.x + (r2.w - cs * M.N) / 2, oy = r2.y + 30; let fm = 1e-9; M.F.forEach((row) => row.forEach((f) => { fm = Math.max(fm, Math.abs(f)); }));
      for (let i = 0; i < M.N; i++) for (let j = 0; j < M.N; j++) { ctx.fillStyle = heat(Math.sign(M.F[i][j]) * Math.sqrt(Math.abs(M.F[i][j]) / fm)); ctx.fillRect(ox + i * cs, oy + (M.N - 1 - j) * cs, cs + 0.5, cs + 0.5); }
      g.text('k_x →', ox + cs * M.N - 30, oy + cs * M.N + 12, { size: 10, color: COL.dim }); g.text('k_y ↑', ox - 4, oy - 6, { size: 10, color: COL.dim });
      const x3 = c1 + c2 + 18, ww = w - x3 - 6;
      const Pp = g.plot({ x: x3, y: 6, w: ww, h: h - 12 }, { x: [-Math.PI, Math.PI], y: [-Math.abs(P.u) - 2.1, Math.abs(P.u) + 2.1], xl: 'k_x', yl: 'E', zeroY: true, title: tr(`条带（宽 ${NY_R}）能谱：颜色 = 态在上（红）/下（蓝）边缘`, `Ribbon (width ${NY_R}) spectrum: colour = state on top (red) / bottom (blue) edge`) });
      M.bands.forEach((vals, ik) => vals.forEach((E, n) => { const yb = M.edge[ik][n], c = yb > 0.75 ? COL.h : yb < 0.25 ? COL.e : 'rgba(135,150,168,0.6)'; Pp.dot(M.ks[ik], E, c, yb > 0.75 || yb < 0.25 ? 2.6 : 1.4); }));
    },
    caption(P, M) {
      return [`齐–吴–张模型 H = sin k_x σ_x + sin k_y σ_y + (u + cos k_x + cos k_y)σ_z。u = ${P.u}：${M.critical ? '体能隙闭合，孤立下带的陈数未定义。' : M.C ? `0 < |u| < 2，陈数 C = ${M.C}。条带能谱中有穿过能隙的边缘态，上下边缘的群速度方向相反——电子只能单向流动，无法背散射，所以边缘电导量子化为 e²/h。这就是不需要磁场的“量子反常霍尔效应”（2013 年在磁性掺杂的 (Bi,Sb)₂Te₃ 中观测到）。` : '|u| > 2，C = 0，平庸绝缘体，能隙中没有边缘态。'} 陈数是贝里曲率在整个布里渊区的积分，只能在能隙闭合时（u = 0, ±2）跳变。时间反演不变的拓扑绝缘体（如 Bi₂Se₃）相当于两份自旋相反、陈数相反的拷贝。`,
        `Qi–Wu–Zhang model H = sin k_x σ_x + sin k_y σ_y + (u + cos k_x + cos k_y)σ_z. u = ${P.u}: ${M.critical ? 'The bulk gap closes and the isolated lower-band Chern number is undefined.' : M.C ? `0 < |u| < 2, Chern number C = ${M.C}. The ribbon spectrum shows edge states crossing the gap with opposite velocities on top and bottom edges — electrons can only move one way and cannot backscatter, so the edge conductance is quantised at e²/h. This is the quantum anomalous Hall effect, needing no magnetic field (seen in magnetically doped (Bi,Sb)₂Te₃ in 2013).` : '|u| > 2, C = 0: a trivial insulator with no in-gap edge states.'} The Chern number is the Berry curvature integrated over the BZ and can only jump where the gap closes (u = 0, ±2). Time-reversal-invariant topological insulators (e.g. Bi₂Se₃) are like two copies with opposite spins and opposite Chern numbers.`];
    },
  });

  /* ───── anderson_localization ───── */
  const NA = 160;
  // Localisation length at the band centre from the Lyapunov exponent of the transfer matrix
  // ψ_{n+1} = (E − ε_n)ψ_n − ψ_{n−1} (t = 1), averaged over 4 disorder seeds of 60 000 sites each.
  // At E = 0 it gives the Kappus–Wegner value ξ ≈ 105(t/W)² instead of the Born (Thouless) 96(t/W)².
  const xiTM = (W, E = 0, N = 60000, seeds = 4) => {
    let gam = 0;
    for (let s = 1; s <= seeds; s++) {
      const R = U.rng(7919 * s); let a = 1, b = 0, L = 0;
      for (let n = 0; n < N; n++) { const c = (E - (R() - 0.5) * W) * a - b; b = a; a = c; if ((n & 63) === 63) { const m = Math.hypot(a, b); L += Math.log(m); a /= m; b /= m; } }
      gam += (L + Math.log(Math.hypot(a, b))) / N;
    }
    return seeds / gam;
  };
  let xiCurve = null;
  const xiGrid = () => xiCurve || (xiCurve = Array.from({ length: 22 }, (_, k) => { const W = 0.3 * 20 ** (k / 21); return [W, xiTM(W)]; }));
  L.define('anderson_localization', {
    params: [{ k: 'W', zh: '无序强度 W/t', en: 'Disorder strength W/t', min: 0, max: 6, step: 0.05, def: 1.5 }],
    resetOn: ['W'],
    model(P) {
      const R = U.rng(7), d = [], e = []; for (let i = 0; i < NA; i++) { d.push((R() - 0.5) * P.W); e.push(-1); }
      const sol = tridiag(d, e), ipr = sol.vec.map((v) => 1 / v.reduce((s, x) => s + x ** 4, 0));
      return { sol, d, ipr, xi0: P.W > 0 ? xiTM(P.W) : null, xiBorn: P.W > 0 ? 96 / (P.W * P.W) : null };
    },
    init(S, P, M) {
      // wave packet started at the centre: c_n = φ_n(centre)
      S.c = M.sol.vec.map((v) => v[NA / 2]); S.tt = 0; S.hist = [];
    },
    step(S, dt, P, M) {
      S.tt += dt * 6; const t = S.tt, re = new Float64Array(NA), im = new Float64Array(NA);
      M.sol.vec.forEach((v, n) => { const cr = S.c[n] * Math.cos(M.sol.val[n] * t), ci = -S.c[n] * Math.sin(M.sol.val[n] * t); for (let i = 0; i < NA; i++) { re[i] += cr * v[i]; im[i] += ci * v[i]; } });
      S.p = new Float64Array(NA); let x2 = 0; for (let i = 0; i < NA; i++) { S.p[i] = re[i] ** 2 + im[i] ** 2; x2 += S.p[i] * (i - NA / 2) ** 2; }
      S.hist.push([t, Math.sqrt(x2)]); if (S.hist.length > 600) S.hist.shift();
      if (S.tt > 140) { S.tt = 0; S.hist = []; }
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, hh = Math.round((h - 18) * 0.45);
      const r = g.panel(6, 6, w - 12, hh, tr(`一个电子从链中央出发（|ψ(x,t)|²），${NA} 个格点，随机势能 ∈ [−W/2, W/2]`, `An electron released at the centre (|ψ(x,t)|²), ${NA} sites, random site energies ∈ [−W/2, W/2]`));
      const sx = (r.w - 20) / NA, base = r.y + r.h - 12, top = r.y + 30;
      for (let i = 0; i < NA; i++) { const v = (M.d[i] || 0) / 3; ctx.fillStyle = v > 0 ? `rgba(255,107,107,${Math.min(0.5, Math.abs(v))})` : `rgba(78,168,255,${Math.min(0.5, Math.abs(v))})`; ctx.fillRect(r.x + 10 + i * sx, top, sx + 0.3, base - top); }
      if (S.p) { const pm = Math.max(0.02, ...S.p); ctx.fillStyle = COL.ef; for (let i = 0; i < NA; i++) { const hgt = S.p[i] / pm * (base - top - 6); ctx.fillRect(r.x + 10 + i * sx, base - hgt, Math.max(1, sx - 0.5), hgt); } }
      const c1 = Math.round(w * 0.33), y2 = hh + 12, h2 = h - y2 - 6;
      const Pp = g.plot({ x: 6, y: y2, w: c1, h: h2 }, { x: [0, 140], y: [0, NA / 2], xl: tr('时间 (ħ/t)', 'time (ħ/t)'), yl: tr('波包宽度 √⟨x²⟩', 'packet width √⟨x²⟩'), title: tr('W = 0 时线性扩展（弹道）；有无序时停止扩展', 'Spreads linearly at W = 0 (ballistic); stops with disorder') });
      Pp.curve(S.hist.map((p) => p[0]), S.hist.map((p) => p[1]), COL.ef, 2); Pp.fn((t) => Math.SQRT2 * t / 1, COL.dim, 1, [4, 3]);
      const c2 = Math.round(w * 0.33);
      const Q = g.plot({ x: c1 + 12, y: y2, w: c2, h: h2 }, { x: [-3.2 - P.W / 2, 3.2 + P.W / 2], y: [1, NA], logy: true, xl: tr('本征能量 E/t', 'eigen-energy E/t'), yl: tr('参与数 1/Σ|ψ|⁴', 'participation 1/Σ|ψ|⁴'), title: tr('每个本征态占据多少格点', 'How many sites each eigenstate occupies') });
      M.sol.val.forEach((E, n) => Q.dot(E, M.ipr[n], COL.a4, 2.4)); Q.hline(NA * 2 / 3, COL.dim, [4, 3], tr('扩展态 ≈ 2N/3', 'extended ≈ 2N/3'));
      const x3 = c1 + c2 + 18, ww = w - x3 - 6;
      const R = g.plot({ x: x3, y: y2, w: ww, h: h2 }, { x: [0.3, 6], y: [1, 2000], logy: true, xl: 'W / t', yl: tr('局域长度 ξ（格点）', 'localisation length ξ (sites)'), title: tr('一维：任意弱的无序都使所有态局域（带中心 E = 0）', '1D: any disorder localises every state (band centre E = 0)') });
      R.fn((W) => 96 / (W * W), COL.dim, 1.4, [5, 3]);
      const G = xiGrid(); R.curve(G.map((p) => p[0]), G.map((p) => p[1]), COL.a2, 2.2);
      if (P.W > 0) R.dot(P.W, M.xi0, COL.ef, 6); R.hline(NA, COL.dim, [3, 3], tr('链长', 'chain length'));
      g.legend(x3 + 50, y2 + 34, [[COL.a2, tr('转移矩阵数值解', 'transfer matrix (numeric)'), 'line'], [COL.dim, tr('玻恩近似 96(t/W)²', 'Born estimate 96(t/W)²'), 'dash']], ww - 60);
    },
    caption(P, M) {
      return [`安德森（1958）：电子在无序势场中多次散射，各条路径的波相互干涉，可能完全相消，使波函数指数局域 |ψ| ~ e^{−|x|/ξ}，金属变成绝缘体——不需要相互作用，纯粹是波动效应。W = ${P.W}t：${P.W > 0 ? `带中心的局域长度约 ${M.xi0.toFixed(M.xi0 < 10 ? 1 : 0)} 个格点${M.xi0 > NA ? '（比这条链还长，所以看起来仍在扩展）' : ''}。这个值来自转移矩阵的李雅普诺夫指数（4 组无序、各 6 万个格点平均）；弱无序的玻恩近似给出 96(t/W)² = ${M.xiBorn.toFixed(M.xiBorn < 10 ? 1 : 0)}，但恰在 E = 0 处有 Kappus–Wegner 反常，数值解更接近 105(t/W)²，W 较大时玻恩近似也不再可靠。上图这条 ${NA} 格点的链只用一组固定的无序，具体本征态可能与平均值差别不小` : '完美晶格中波包弹道式扩展'}。对这种独立在位无序的一维模型，任意非零无序都会导致本征态局域化。冷原子与光子晶格实验已直接拍到局域化的波函数。`,
        `Anderson (1958): an electron scattering many times in a random potential interferes with itself; the paths can cancel, localising the wavefunction as |ψ| ~ e^{−|x|/ξ} — a metal turns insulating with no interactions at all, a pure wave effect. W = ${P.W}t: ${P.W > 0 ? `the band-centre localisation length is ≈ ${M.xi0.toFixed(M.xi0 < 10 ? 1 : 0)} sites${M.xi0 > NA ? ' (longer than this chain, so it still looks extended)' : ''}. It comes from the Lyapunov exponent of the transfer matrix, averaged over 4 disorder seeds of 60 000 sites; the weak-disorder Born estimate gives 96(t/W)² = ${M.xiBorn.toFixed(M.xiBorn < 10 ? 1 : 0)}, but exactly at E = 0 the Kappus–Wegner anomaly moves the numeric result closer to 105(t/W)², and at larger W the Born estimate is no longer reliable. The ${NA}-site chain above uses one fixed disorder sample, so its individual eigenstates can differ noticeably from the average` : 'in a perfect lattice the packet spreads ballistically'}. In this 1D model with independent site disorder, every nonzero disorder strength localises the eigenstates. Cold-atom and photonic-lattice experiments have imaged localised wavefunctions directly.`];
    },
  });

  /* ───── mott_hubbard ───── */
  // Bessel J1 (Abramowitz & Stegun 9.4.4, 9.4.6) and the exact Lieb–Wu (1968) charge gap of the
  // half-filled 1D Hubbard chain: Δ/t = U − 4 + 8∫₀^∞ J1(ω) dω / (ω[1 + exp(ωU/2)]), U in units of t.
  // Δ > 0 for every U > 0: ≈ (8/π)√U e^{−2π/U} at small U, → U − 4 at large U.
  const besselJ1 = (x) => {
    const ax = Math.abs(x);
    if (ax < 3) { const y = (x / 3) ** 2; return x * (0.5 + y * (-0.56249985 + y * (0.21093573 + y * (-0.03954289 + y * (0.00443319 + y * (-0.00031761 + y * 0.00001109)))))); }
    const y = 3 / ax, f = 0.79788456 + y * (0.00000156 + y * (0.01659667 + y * (0.00017105 + y * (-0.00249511 + y * (0.00113653 - y * 0.00020033)))));
    const th = ax - 2.35619449 + y * (0.12499612 + y * (0.00005650 + y * (-0.00637879 + y * (0.00074348 + y * (0.00079824 - y * 0.00029166)))));
    return Math.sign(x) * f * Math.cos(th) / Math.sqrt(ax);
  };
  const liebWuGap = (U) => {
    if (U <= 0) return 0;
    const wmax = Math.min(4000, 70 / U + 60), n = Math.ceil(wmax / 0.02) * 2, hs = wmax / n;
    const f = (w) => (w < 1e-9 ? 0.5 : besselJ1(w) / w) / (1 + Math.exp(Math.min(700, w * U / 2)));
    let s = 0; for (let i = 0; i <= n; i++) s += f(i * hs) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
    return U - 4 + 8 * s * hs / 3;
  };
  L.define('mott_hubbard', {
    params: [{ k: 'U', zh: '在位排斥 U/t', en: 'On-site repulsion U/t', min: 0, max: 16, step: 0.1, def: 8 }],
    init(S) { S.s = []; for (let i = 0; i < 14; i++) S.s.push({ up: i % 2 === 0, occ: 1, hop: 0 }); S.acc = 0; S.ev = null; },
    step(S, dt, P) {
      // schematic: hops creating doublon–holon pairs happen at a rate ∝ (t/(t+U))²·const; they relax back quickly
      S.acc += dt; if (S.ev) { S.ev.t += dt; if (S.ev.t > 0.6) { S.ev = null; } }
      const rate = 6 * Math.pow(4 / (4 + P.U), 2);
      if (!S.ev && S.R() < rate * dt) { const i = (S.R() * 13) | 0; if (S.s[i].up !== S.s[i + 1].up) S.ev = { i, t: 0 }; }
      if (P.U < 3 && S.R() < dt * 0.6) { const i = (S.R() * 14) | 0; S.s[i].up = !S.s[i].up; }
      if (P.U >= 3 && S.R() < dt * 0.3) { for (let i = 0; i < 14; i++) S.s[i].up = i % 2 === 0; }
    },
    model(P) {
      const t = 1, E0 = (P.U - Math.sqrt(P.U * P.U + 16)) / 2, b = -E0 / 2, ion = b * b / (1 + b * b);
      return { E0, D: ion / 2, J: P.U > 0 ? 4 * t * t / P.U : null, gap: liebWuGap(P.U) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.4);
      const r = g.panel(6, 6, w - 12, top, tr('半满链：每个格点平均一个电子。跳到已有电子的格点要多付 U', 'Half-filled chain: one electron per site on average. Hopping onto an occupied site costs U'));
      const n = 14, sx = (r.w - 60) / (n - 1), y = r.y + r.h / 2 + 10, x0 = r.x + 30;
      for (let i = 0; i < n; i++) {
        const x = x0 + i * sx; U.ball(ctx, x, y + 26, 8, '#d9a066', 0.5);
        let sp = [S.s[i].up ? 1 : -1];
        if (S.ev && (i === S.ev.i || i === S.ev.i + 1)) { const k = Math.sin(Math.min(1, S.ev.t / 0.3) * Math.PI / 2) * (S.ev.t < 0.3 ? 1 : (0.6 - S.ev.t) / 0.3); if (i === S.ev.i) sp = k > 0.5 ? [] : sp; else sp = k > 0.5 ? [1, -1] : sp; }
        sp.forEach((s, k) => { const xx = x + (sp.length > 1 ? (k ? 7 : -7) : 0); U.spin(g, xx, y - 6, 24, s > 0 ? 0 : Math.PI, s > 0 ? '#ff9f6b' : '#5fb3ff', 2.4); });
        if (sp.length === 2) g.text(tr('双占 +U', 'doublon +U'), x, y - 34, { align: 'center', size: 10, color: COL.h });
        if (sp.length === 0) g.text(tr('空穴', 'holon'), x, y - 34, { align: 'center', size: 10, color: COL.a4 });
      }
      const c1 = Math.round(w * 0.36), y2 = top + 12, h2 = h - y2 - 6;
      const Wb = 4, Ug = P.U;
      const Pp = g.plot({ x: 6, y: y2, w: c1, h: h2 }, { x: [-12, 12], y: [0, 1.2], xl: 'E / t', yl: tr('态密度（示意）', 'DOS (schematic)'), title: tr('高维示意：带分裂为上、下哈伯德带；竖线为一维链精确能隙 Δ', 'Higher-D sketch: lower & upper Hubbard bands; bars = exact 1D gap Δ') });
      const sc = (E, c) => (Math.abs(E - c) < Wb / 2 ? Math.sqrt(1 - ((E - c) / (Wb / 2)) ** 2) : 0);
      const split = Math.max(0, Ug / 2), wt = Ug > Wb ? 1 : Ug / Wb;
      Pp.fn((E) => (1 - wt) * sc(E, 0) + wt * 0.75 * (sc(E, -split) + sc(E, split)), COL.a2, 2.2, null, 600);
      Pp.vline(0, COL.ef, [5, 3], 'E_F');
      if (M.gap > 0.02) { Pp.vline(-M.gap / 2, COL.h, null); Pp.vline(M.gap / 2, COL.h, null); }
      g.text(`${tr('一维精确', 'exact 1D')} Δ = ${M.gap >= 0.01 ? M.gap.toFixed(2) : U.sci(M.gap, 2)} t`, 6 + c1 - 12, y2 + 36, { align: 'right', size: 11, color: COL.h });
      const c2 = Math.round(w * 0.3);
      const Q = g.plot({ x: c1 + 12, y: y2, w: c2, h: h2 }, { x: [0, 16], y: [0, 0.27], xl: 'U / t', yl: '⟨n↑n↓⟩', title: tr('两格点精确解：双占概率随 U 被压制', 'Two-site exact: double occupancy suppressed by U') });
      Q.fn((u) => { const E0 = (u - Math.sqrt(u * u + 16)) / 2, b = -E0 / 2; return b * b / (1 + b * b) / 2; }, COL.a3, 2.2); Q.dot(P.U, M.D, COL.ef, 6); Q.hline(0.25, COL.dim, [4, 3], tr('无关联 1/4', 'uncorrelated 1/4'));
      const x3 = c1 + c2 + 18, ww = w - x3 - 6;
      const R = g.plot({ x: x3, y: y2, w: ww, h: h2 }, { x: [0, 16], y: [0, 3], xl: 'U / t', yl: 'J / t', title: tr('大 U：虚跳跃产生反铁磁交换 J = 4t²/U', 'Large U: virtual hops give AF exchange J = 4t²/U') });
      R.fn((u) => (u > 1 ? 4 / u : NaN), COL.a1, 2.2); R.fn((u) => (-(u - Math.sqrt(u * u + 16)) / 2), COL.dim, 1, [4, 3]); if (P.U > 1) R.dot(P.U, M.J, COL.ef, 6);
      R.label(6, 2.6, tr('虚线：两格点单重态–三重态劈裂（精确）', 'dashed: exact two-site singlet–triplet splitting'), COL.dim, { size: 10 });
    },
    caption(P, M) {
      return [`哈伯德模型 H = −t Σ c†c + U Σ n↑n↓。按能带论，每格一个电子的半满能带应是金属；但若 U ≫ 带宽，电子为避免双占而各自“锁”在格点上，成为莫特绝缘体（NiO、CoO、铜氧化物母体）。U/t = ${P.U}：两格点精确解的双占概率为 ${M.D.toFixed(3)}${P.U > 1 ? `；低能下只剩自旋自由度，相邻自旋通过虚跳跃获得反铁磁交换 J = 4t²/U = ${M.J.toFixed(2)}t（U ≫ t 时才定量成立，虚线是两格点精确劈裂）` : ''}。半满的一维链有严格解（Lieb–Wu 1968）：对任意 U > 0 都打开电荷能隙，此处 Δ = ${M.gap >= 0.01 ? M.gap.toFixed(2) : U.sci(M.gap, 2)}t，小 U 时指数小 ≈ (8/π)√(U/t) e^{−2πt/U}。态密度图是高维的示意图像，“U 约等于带宽才打开能隙”只是那种图像下的粗略估计，不适用于一维。掺杂莫特绝缘体被认为与高温超导密切相关。`,
        `Hubbard model H = −t Σ c†c + U Σ n↑n↓. Band theory says a half-filled band (one electron per site) is a metal; but if U ≫ bandwidth, electrons avoid double occupancy and each gets stuck on its site — a Mott insulator (NiO, CoO, the cuprate parents). U/t = ${P.U}: the exact two-site double occupancy is ${M.D.toFixed(3)}${P.U > 1 ? `; at low energy only spins remain, and neighbours gain an antiferromagnetic exchange J = 4t²/U = ${M.J.toFixed(2)}t through virtual hops (quantitative only for U ≫ t; the dashed curve is the exact two-site splitting)` : ''}. The half-filled 1D chain is exactly solvable (Lieb–Wu 1968): it has a charge gap for every U > 0, here Δ = ${M.gap >= 0.01 ? M.gap.toFixed(2) : U.sci(M.gap, 2)}t, exponentially small at small U ≈ (8/π)√(U/t) e^{−2πt/U}. The DOS panel is a higher-dimensional sketch; its "gap opens once U is about the bandwidth" is a rough estimate in that picture and does not apply in 1D. Doped Mott insulators are thought to be intimately linked to high-T_c superconductivity.`];
    },
  });

  /* ───── peierls_cdw ───── */
  function eEl(dl) { let s = 0; const N = 2000; for (let i = 0; i < N; i++) { const k = -Math.PI + 2 * Math.PI * (i + 0.5) / N; s += Math.hypot(1 + dl + (1 - dl) * Math.cos(k), (1 - dl) * Math.sin(k)); } return -2 * s / N; }   // per dimer, t = 1, lower band doubly occupied
  L.define('peierls_cdw', {
    params: [
      { k: 'dl', zh: '二聚化 δ（键长交替）', en: 'Dimerisation δ (bond alternation)', min: 0, max: 0.3, step: 0.002, def: 0.08 },
      { k: 'K', zh: '晶格弹性常数 K', en: 'Lattice stiffness K', min: 2.5, max: 8, step: 0.05, def: 3.5 },
    ],
    model(P) {
      const ds = [], Et = [], E0 = eEl(0); let best = 0, bmin = 0;
      for (let i = 0; i <= 80; i++) { const d = i * 0.3 / 80, e = eEl(d) - E0 + P.K * d * d; ds.push(d); Et.push(e); if (e < bmin) { bmin = e; best = d; } }
      // Refine the minimum by golden-section search inside the bracketing grid cells; at large K the
      // optimum is only a few grid steps from zero and the energy gain is tiny.
      if (best > 0) {
        const f = (d) => eEl(d) - E0 + P.K * d * d, gr = (Math.sqrt(5) - 1) / 2;
        let lo = Math.max(1e-6, best - 0.3 / 80), hi = best + 0.3 / 80, c = hi - gr * (hi - lo), dd = lo + gr * (hi - lo), fc = f(c), fd = f(dd);
        for (let it = 0; it < 30; it++) { if (fc < fd) { hi = dd; dd = c; fd = fc; c = hi - gr * (hi - lo); fc = f(c); } else { lo = c; c = dd; fc = fd; dd = lo + gr * (hi - lo); fd = f(dd); } }
        best = (lo + hi) / 2; bmin = f(best);
      }
      return { ds, Et, best, gain: -bmin, gap: 4 * P.dl, cur: eEl(P.dl) - E0 + P.K * P.dl * P.dl };
    },
    init(S) { S.ph = 0; },
    step(S, dt) { S.ph += dt * 1.5; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, top = Math.round(h * 0.38);
      const r = g.panel(6, 6, w - 12, top, tr('半满一维链：原子两两靠近（二聚化），键上的电子密度（键序）出现周期 2a = π/k_F 的调制', 'Half-filled 1D chain: atoms pair up (dimerise) and the electron density on the bonds (bond order) acquires a period 2a = π/k_F modulation'));
      const n = 24, sx = (r.w - 40) / n, y = r.y + r.h * 0.42, x0 = r.x + 20 + sx / 2;
      ctx.strokeStyle = COL.ef; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = r.x + 10; x <= r.x + r.w - 10; x += 2) { const u = (x - x0) / sx, yy = r.y + r.h - 22 - (0.5 + 0.5 * P.dl / 0.3 * Math.cos(Math.PI * (u - 0.5))) * 30 * (P.dl > 0 ? 1 : 0) - (P.dl > 0 ? 0 : 15); x === r.x + 10 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
      ctx.stroke();
      for (let i = 0; i < n; i++) { const x = x0 + (i + (i % 2 ? -1 : 1) * P.dl * 1.6) * sx; if (i < n - 1) { const x2 = x0 + (i + 1 + ((i + 1) % 2 ? -1 : 1) * P.dl * 1.6) * sx; g.line(x, y, x2, y, i % 2 ? COL.grid : COL.a3, i % 2 ? 1.5 : 1.5 + P.dl * 20); } U.ball(ctx, x, y, 8, '#9fb7d9'); }
      g.text(tr('键间电荷密度（示意）', 'Bond charge density (schematic)'), r.x + 14, r.y + r.h - 40, { size: 10, color: COL.ef });
      const c1 = Math.round(w * 0.5), y2 = top + 12, h2 = h - y2 - 6;
      const Pp = g.plot({ x: 6, y: y2, w: c1, h: h2 }, { x: [-Math.PI, Math.PI], y: [-2.3, 2.3], xl: 'k a', yl: 'E / t', zeroY: true, title: tr('能带：k = ±π/2a（即 ±k_F）处打开能隙 2Δ = 4δt', 'Bands: a gap 2Δ = 4δt opens at k = ±π/2a (= ±k_F)') });
      Pp.fn((k) => -2 * Math.cos(k), COL.dim, 1, [4, 3], 400);
      const Eb = (k) => Math.sqrt(4 * Math.cos(k) ** 2 + 4 * P.dl * P.dl * Math.sin(k) ** 2);
      Pp.fn((k) => (Math.abs(k) <= Math.PI / 2 ? -Eb(k) : NaN), COL.a4, 2.2, null, 600); Pp.fn((k) => (Math.abs(k) <= Math.PI / 2 ? Eb(k) : NaN), COL.a4, 1.4, [2, 3], 600);
      Pp.vline(Math.PI / 2, COL.dim, [3, 3], 'k_F'); Pp.vline(-Math.PI / 2, COL.dim, [3, 3]); Pp.hline(0, COL.ef, [5, 3], 'E_F');
      const Q = g.plot({ x: c1 + 12, y: y2, w: w - c1 - 18, h: h2 }, { x: [0, 0.3], y: [Math.min(-0.003, ...M.Et) * 1.1, Math.max(0.003, M.cur, ...M.Et) * 1.05], xl: 'δ', yl: tr('总能量变化（每二聚体）', 'energy change per dimer'), zeroY: true, title: tr('电子能 ~ −δ² ln(1/δ) 总能赢过弹性能 Kδ²：一维金属不稳定', 'Electronic gain ~ −δ² ln(1/δ) always beats the elastic Kδ²: a 1D metal is unstable') });
      Q.curve(M.ds, M.Et, COL.a3, 2.4); Q.dot(P.dl, M.cur, COL.ef, 6); Q.vline(M.best, COL.a1, [3, 3], tr(`平衡 δ = ${M.best.toFixed(3)}`, `equilibrium δ = ${M.best.toFixed(3)}`));
    },
    caption(P, M) {
      return [`派尔斯（1955）：一维金属的费米面只有 ±k_F 两个点，周期 π/k_F 的晶格畸变恰好在费米面打开能隙，把占据态往下压、空态往上推，电子能量下降 ∝ δ² ln(1/δ)，在 δ → 0 时总胜过 ∝ Kδ² 的弹性代价——所以该半满一维模型在零温绝热极限下会自发二聚化并打开能隙。K = ${P.K} 时平衡二聚化 δ ≈ ${M.best.toFixed(3)}，能隙 2Δ = ${(4 * M.best).toFixed(3)}t，每个二聚体能量只降低 ${U.sci(M.gain, 2)}t（K 越大越小，δ 由在网格附近的局部精细搜索得到）。这里调制的是键（键序波，即 SSH 型），不是格点上交替的电荷。聚乙炔的单双键交替、准一维导体 NbSe₃、K₂Pt(CN)₄Br₀.₃ 中的电荷密度波都是例子；滑移的 CDW 还能产生非线性电导。`,
        `Peierls (1955): a 1D metal’s Fermi surface is just ±k_F, and a lattice distortion of period π/k_F opens a gap exactly there, pushing filled states down and empty ones up. The electronic gain ∝ δ² ln(1/δ) always beats the elastic cost ∝ Kδ² as δ → 0 — so this half-filled 1D model spontaneously dimerises and opens a gap in the zero-temperature adiabatic limit. For K = ${P.K} the equilibrium dimerisation is δ ≈ ${M.best.toFixed(3)}, gap 2Δ = ${(4 * M.best).toFixed(3)}t, and the energy gain is only ${U.sci(M.gain, 2)}t per dimer (smaller for larger K; δ is refined by a local search around the grid minimum). What is modulated here is the bonds (a bond-order wave, SSH-type), not an alternating site charge. Examples: bond alternation in polyacetylene and charge-density waves in quasi-1D NbSe₃ and K₂Pt(CN)₄Br₀.₃; sliding CDWs even give non-linear conduction.`];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
