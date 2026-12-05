/* 格物 SolidLab — labs: diffraction & structure determination (Claude). */
(function (root) {
  const L = root.SolidLabs, U = L.util, { COL, sci, clamp, tr } = U;
  const TAU = 2 * Math.PI;

  /* conventional-cell bases (fractional coords) — sp: species index into f[] */
  const FCC4 = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
  const BASIS = {
    sc: { zh: '简单立方', en: 'simple cubic', at: [[0, 0, 0, 0]] },
    bcc: { zh: '体心立方', en: 'bcc', at: [[0, 0, 0, 0], [0.5, 0.5, 0.5, 0]] },
    fcc: { zh: '面心立方', en: 'fcc', at: FCC4.map((p) => [...p, 0]) },
    diamond: { zh: '金刚石', en: 'diamond', at: [...FCC4.map((p) => [...p, 0]), ...FCC4.map((p) => [p[0] + 0.25, p[1] + 0.25, p[2] + 0.25, 0])] },
    nacl: { zh: 'NaCl', en: 'NaCl', at: [...FCC4.map((p) => [...p, 0]), ...FCC4.map((p) => [p[0] + 0.5, p[1], p[2], 1])] },
    cscl: { zh: 'CsCl', en: 'CsCl', at: [[0, 0, 0, 0], [0.5, 0.5, 0.5, 1]] },
  };
  function sf(at, hkl, f) { let re = 0, im = 0; for (const a of at) { const ph = TAU * (hkl[0] * a[0] + hkl[1] * a[1] + hkl[2] * a[2]); re += f[a[3]] * Math.cos(ph); im += f[a[3]] * Math.sin(ph); } return { re, im, F2: re * re + im * im }; }
  /* distinct {hkl} families with h ≥ k ≥ l ≥ 0 and their multiplicity (cubic) */
  function families(maxS) {
    const out = [];
    for (let h = 0; h <= Math.floor(Math.sqrt(maxS)); h++) for (let k = 0; k <= h; k++) for (let l = 0; l <= k; l++) {
      const s = h * h + k * k + l * l; if (!s || s > maxS) continue;
      const set = new Set(); const p = [[h, k, l], [h, l, k], [k, h, l], [k, l, h], [l, h, k], [l, k, h]];
      for (const q of p) for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) set.add(`${q[0] * sx},${q[1] * sy},${q[2] * sz}`);
      out.push({ hkl: [h, k, l], s, mult: set.size });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  U.sfac = sf; U.BASIS = BASIS; U.families = families;

  /* ───── ewald_sphere ───── */
  L.define('ewald_sphere', {
    choices: [{ k: 'mode', zh: '方法', en: 'Method', opts: [['rot', '转晶法（单色光，转动晶体）', 'rotating crystal (monochromatic)'], ['laue', '劳厄法（白光，固定晶体）', 'Laue (white beam, fixed crystal)']], def: 'rot' }],
    params: [
      { k: 'lam', zh: '波长 λ（单位 a）', en: 'Wavelength λ (units of a)', min: 0.25, max: 1.2, step: 0.01, def: 0.55 },
      { k: 'rate', zh: '晶体转速', en: 'Rotation rate', min: 0, max: 20, step: 0.5, def: 6, unit: '°/s' },
      { k: 'lmin', zh: '劳厄法最短波长 λ_min', en: 'Laue shortest λ_min', min: 0.2, max: 0.8, step: 0.01, def: 0.35, hidden: (P) => P.mode !== 'laue' },
    ],
    resetOn: ['mode', 'lam'],
    init(S) { S.phi = 0; S.flash = []; },
    step(S, dt, P) { if (P.mode === 'rot') S.phi += dt * P.rate * Math.PI / 180; S.flash = S.flash.filter((f) => (f.age += dt) < 1.2); },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.66);
      const r = g.panel(6, 6, lw, h - 12, P.mode === 'laue' ? tr('固定倒格子与白光波长带', 'Fixed reciprocal lattice and white-beam wavelength band')
        : tr('转动的倒格子与埃瓦尔德球（半径 1/λ）', 'Rotating reciprocal lattice and Ewald sphere (radius 1/λ)'));
      const O = [r.x + r.w * 0.62, r.y + r.h / 2 + 10], sc = 62;   // origin of reciprocal space
      const c = Math.cos(S.phi), s = Math.sin(S.phi);
      const k0 = 1 / P.lam;                                         // |k| in units of 1/a (crystallographer's convention, no 2π)
      const C = [O[0] - sc * k0, O[1]];                              // sphere centre at −k
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 22, r.w - 2, r.h - 23); ctx.clip();
      if (P.mode === 'laue') {   // all spheres between 1/λmax and 1/λmin: shaded lune
        const kmax = 1 / P.lmin, kmin = 1 / 1.2;
        ctx.fillStyle = 'rgba(255,209,102,0.08)'; ctx.beginPath(); ctx.arc(O[0] - sc * kmax, O[1], sc * kmax, 0, 7); ctx.fill();
        ctx.fillStyle = COL.bg; ctx.beginPath(); ctx.arc(O[0] - sc * kmin, O[1], sc * kmin, 0, 7); ctx.fill();
        [kmax, kmin].forEach((k) => { ctx.strokeStyle = COL.ef; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(O[0] - sc * k, O[1], sc * k, 0, 7); ctx.stroke(); ctx.setLineDash([]); });
      } else { ctx.strokeStyle = COL.ef; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(C[0], C[1], sc * k0, 0, 7); ctx.stroke(); }
      const hits = [];
      for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
        const G = [c * i - s * j, s * i + c * j], X = O[0] + sc * G[0], Y = O[1] - sc * G[1];
        if (X < r.x || X > r.x + r.w || Y < r.y + 20 || Y > r.y + r.h) continue;
        let on = false, lamHit = 0;
        if (i || j) {
          if (P.mode === 'rot') { const d = Math.hypot(G[0] + k0, G[1]) - k0; on = Math.abs(d) < 0.03; if (on && !S.flash.some((f) => f.i === i && f.j === j)) S.flash.push({ i, j, a: Math.atan2(G[1], G[0] + k0), age: 0 }); }
          else if (G[0] < 0) { const G2 = G[0] * G[0] + G[1] * G[1], kk = -G2 / (2 * G[0]); if (kk >= 1 / 1.2 && kk <= 1 / P.lmin) { on = true; lamHit = 1 / kk; } }
        }
        ctx.fillStyle = on ? COL.a1 : '#d7e0ea'; ctx.beginPath(); ctx.arc(X, Y, on ? 5 : 2.6, 0, 7); ctx.fill();
        if (on) hits.push({ i, j, X, Y, lamHit });
      }
      S.flash.forEach((f) => { const G = [c * f.i - s * f.j, s * f.i + c * f.j], X = O[0] + sc * G[0], Y = O[1] - sc * G[1]; ctx.strokeStyle = `rgba(126,231,135,${1 - f.age / 1.2})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, 6 + 14 * f.age, 0, 7); ctx.stroke(); });
      ctx.restore();
      // incident and diffracted wave-vectors
      if (P.mode === 'rot') {
        g.arrow(C[0], C[1], O[0], O[1], COL.e, 2.2);
        g.text('k', (C[0] + O[0]) / 2, O[1] - 10, { color: COL.e, bold: true });
        hits.forEach((hh) => { g.arrow(C[0], C[1], hh.X, hh.Y, COL.a1, 1.6); g.arrow(O[0], O[1], hh.X, hh.Y, COL.a3, 1.2, 5); });
        g.ctx.fillStyle = COL.ef; g.ctx.beginPath(); g.ctx.arc(C[0], C[1], 3, 0, 7); g.ctx.fill();
      } else hits.forEach((hh) => { const kk = 1 / hh.lamHit; g.arrow(O[0] - sc * kk, O[1], hh.X, hh.Y, COL.a1, 1.2, 5); });
      g.text('O', O[0] + 6, O[1] + 12, { color: COL.ef, bold: true });
      // detector panel: spots
      const dr = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr('“底片”：衍射斑出现的方向 2θ', '“Film”: directions 2θ of the diffracted beams'));
      const dc = [dr.x + dr.w / 2, dr.y + dr.h / 2 - 8], dR = Math.min(dr.w, dr.h) * 0.30;
      g.ctx.strokeStyle = '#2b3a4d'; g.ctx.lineWidth = 1; g.ctx.beginPath(); g.ctx.arc(dc[0], dc[1], dR, 0, 7); g.ctx.stroke();
      const spots = [];
      const reflections = P.mode === 'rot' ? S.flash : hits;
      for (const f of reflections) {
        const a = P.mode === 'rot' ? f.a : Math.atan2(f.j, f.i + 1 / f.lamHit);
        const same = spots.find((sp) => Math.abs(Math.atan2(Math.sin(a - sp.a), Math.cos(a - sp.a))) < 1e-8);
        if (same) same.n++;
        else spots.push({ a, f, n: 1, al: P.mode === 'rot' ? 1 - f.age / 1.2 : 1 });
      }
      for (const sp of spots) {
        sp.x = dc[0] + dR * Math.cos(sp.a); sp.y = dc[1] - dR * Math.sin(sp.a);
        ctx.save(); ctx.globalAlpha = sp.al; ctx.fillStyle = COL.a1;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 5, 0, 7); ctx.fill(); ctx.restore();
      }
      for (const right of [false, true]) {
        const col = spots.filter((sp) => (sp.x >= dc[0]) === right).sort((a, b) => a.y - b.y);
        const lx = right ? dr.x + dr.w - 8 : dr.x + 8;
        let low = dr.y + 30;
        col.forEach((sp, i) => {
          const y = clamp(sp.y, low, dr.y + dr.h - 63 - 14 * (col.length - 1 - i));
          const label = `(${sp.f.i},${sp.f.j})${sp.n > 1 ? ` ×${sp.n}` : ''}`;
          g.line(sp.x, sp.y, lx + (right ? -49 : 49), y, '#405065', 1);
          g.text(label, lx, y, { size: 10, color: COL.a1, align: right ? 'right' : 'left', maxW: 47 });
          low = y + 14;
        });
      }
      g.arrow(dc[0] - dR * 0.6, dc[1], dc[0], dc[1], COL.e, 1.5); g.text(tr('入射', 'beam'), dc[0] - dR * 0.6, dc[1] + 12, { size: 10, color: COL.e });
      g.text(P.mode === 'laue' ? tr('×n 表示同一方向有 n 个波长。', '×n means n wavelengths in one direction.') : tr('k′ − k = G：G 的端点落在球面上。', 'k′ − k = G when the tip of G lies on the sphere.'), dr.x + 12, dr.y + dr.h - 37, { size: 11, maxW: dr.w - 24, color: COL.dim });
      g.text(tr('左：180°   右：0°', 'Left: 180°   Right: 0°'), dr.x + 12, dr.y + dr.h - 15, { size: 10, color: COL.dim });
      S.nHits = hits.length;
      S.nSpots = spots.length;
    },
    caption(P, M, S) {
      if (P.mode === 'laue') return [`白光让黄色区域内的倒格点同时衍射。图中可见区域内的 ${S.nHits || 0} 个反射合成底片上的 ${S.nSpots || 0} 个斑点。同一方向的不同波长落在同一点。`, `The white beam diffracts at all reciprocal points in the yellow region. The ${S.nHits || 0} reflections in the visible region give ${S.nSpots || 0} film spots. Different wavelengths in the same direction share a spot.`];
      return [`单色光：只有恰好落在球面上的倒格点才满足 k′ = k + G。转动晶体让倒格点依次扫过球面，每扫过一个就闪一次衍射。λ 越短，球越大，能看到的反射越多（|G| ≤ 2/λ）。`, `Monochromatic: only reciprocal points lying exactly on the sphere satisfy k′ = k + G. Rotating the crystal sweeps them through the sphere, one flash per crossing. Shorter λ → bigger sphere → more reflections (|G| ≤ 2/λ).`];
    },
  });

  /* ───── structure_factor ───── */
  L.define('structure_factor', {
    choices: [{ k: 's', zh: '结构', en: 'Structure', opts: Object.keys(BASIS).map((k) => [k, BASIS[k].zh, BASIS[k].en]), def: 'fcc' }],
    params: [
      { k: 'h', zh: 'h', en: 'h', min: 0, max: 4, step: 1, def: 2 },
      { k: 'k', zh: 'k', en: 'k', min: 0, max: 4, step: 1, def: 0 },
      { k: 'l', zh: 'l', en: 'l', min: 0, max: 4, step: 1, def: 0 },
      { k: 'fr', zh: '第二种原子散射因子 f_B / f_A', en: 'Second species f_B / f_A', min: 0, max: 1.5, step: 0.01, def: 0.65, hidden: (P) => P.s !== 'nacl' && P.s !== 'cscl' },
    ],
    model(P) {
      const b = BASIS[P.s], f = [1, P.fr], hkl = [P.h, P.k, P.l];
      const terms = b.at.map((a) => { const ph = TAU * (hkl[0] * a[0] + hkl[1] * a[1] + hkl[2] * a[2]); return [f[a[3]] * Math.cos(ph), f[a[3]] * Math.sin(ph), a]; });
      const F = sf(b.at, hkl, f);
      const fam = families(19).map((x) => Object.assign({}, x, { F2: sf(b.at, x.hkl, f).F2 }));
      const fmax = b.at.reduce((s, a) => s + f[a[3]], 0);
      return { b, terms, F, fam, fmax };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.42);
      const r = g.panel(6, 6, lw, h - 12, tr('相矢量图：每个原子贡献 f·e^{2πi(hx+ky+lz)}，首尾相接', 'Phasor diagram: each atom adds f·e^{2πi(hx+ky+lz)}, head to tail'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10, sc = Math.min(r.w, r.h - 60) / (2.3 * Math.max(1, M.fmax) / 2);
      g.line(r.x + 10, cy, r.x + r.w - 10, cy, COL.grid, 1); g.line(cx, r.y + 26, cx, r.y + r.h - 8, COL.grid, 1);
      const n = M.terms.length, prog = clamp((S.t % 6) / 4, 0, 1) * n;
      let x = cx - sc * M.fmax / 2 * 0, y = cy, x0 = x, y0 = y;
      x = cx - sc * M.F.re / 2; y = cy + sc * M.F.im / 2; x0 = x; y0 = y;
      M.terms.forEach((t, i) => {
        const fr = clamp(prog - i, 0, 1); if (fr <= 0) return;
        const nx = x + sc * t[0] * fr, ny = y - sc * t[1] * fr;
        g.arrow(x, y, nx, ny, t[2][3] ? COL.a2 : COL.a4, 2, 7); x = nx; y = ny;
      });
      if (prog >= n) { g.arrow(x0, y0, x, y, COL.ef, 3, 10); }
      g.text(tr(`|F|² = ${M.F.F2.toFixed(2)}  （最大 ${(M.fmax ** 2).toFixed(2)}）`, `|F|² = ${M.F.F2.toFixed(2)}  (max ${(M.fmax ** 2).toFixed(2)})`), r.x + 12, r.y + 40, { size: 14, bold: true, color: M.F.F2 < 1e-6 ? COL.h : COL.a1 });
      const forward = !(P.h || P.k || P.l);
      g.text(forward ? tr('(000) 前向散射', '(000) · forward') : `(${P.h} ${P.k} ${P.l})`, r.x + r.w - 14, r.y + 40, { size: 16, bold: true, color: COL.ef, align: 'right' });
      if (M.F.F2 < 1e-6) g.text(tr('相矢量首尾闭合 → 消光', 'Phasors close the loop → extinct'), r.x + 12, r.y + 62, { size: 12, color: COL.h });
      g.legend(r.x + 12, r.y + r.h - 14, [[COL.a4, tr('A 原子', 'atom A'), 'line'], ...(P.s === 'nacl' || P.s === 'cscl' ? [[COL.a2, tr('B 原子', 'atom B'), 'line']] : []), [COL.ef, tr('合成 F_hkl', 'resultant F_hkl'), 'line']]);
      // table of families
      const tr2 = g.panel(lw + 12, 6, w - lw - 18, h - 12, tr(`${M.b.zh}：h²+k²+l² ≤ 19 的各晶面族 |F|²`, `${M.b.en}: |F|² for families with h²+k²+l² ≤ 19`));
      const cols = 3, rowH = Math.min(30, (tr2.h - 60) / Math.ceil(M.fam.length / cols)), cw = (tr2.w - 24) / cols;
      M.fam.forEach((fa, i) => {
        const cxx = tr2.x + 12 + (i % cols) * cw, cyy = tr2.y + 36 + Math.floor(i / cols) * rowH;
        const v = fa.F2 / (M.fmax ** 2), on = fa.hkl[0] === P.h && fa.hkl[1] === P.k && fa.hkl[2] === P.l;
        g.rect(cxx, cyy, cw - 8, rowH - 4, on ? '#24486e' : null, on ? COL.ef : '#222d3a');
        g.rect(cxx + 70, cyy + rowH / 2 - 6, Math.max(1, (cw - 110) * v), 10, v < 1e-6 ? null : COL.a1);
        g.text(`{${fa.hkl.join('')}}`, cxx + 6, cyy + rowH / 2 - 2, { size: 12, bold: true, color: v < 1e-6 ? '#55657a' : COL.text });
        g.text(v < 1e-6 ? tr('消光', 'absent') : fa.F2.toFixed(1), cxx + cw - 12, cyy + rowH / 2 - 2, { size: 11, align: 'right', color: v < 1e-6 ? COL.h : COL.dim });
      });
      const rule = { sc: ['所有 hkl 都允许', 'all hkl allowed'], bcc: ['h + k + l 为偶数才出现', 'only h + k + l even'], fcc: ['h、k、l 全奇或全偶', 'h, k, l all odd or all even'], diamond: ['fcc 规则，且全偶时须 h+k+l = 4n（(200) 消失）', 'fcc rule and, if all even, h+k+l = 4n ((200) vanishes)'], nacl: ['全偶：f_A + f_B；全奇：|f_A − f_B|', 'all even: f_A + f_B; all odd: |f_A − f_B|'], cscl: ['h+k+l 偶：f_A + f_B；奇：|f_A − f_B|', 'h+k+l even: f_A + f_B; odd: |f_A − f_B|'] }[P.s];
      g.text(tr('规律：', 'Rule: ') + tr(rule[0], rule[1]), tr2.x + 12, tr2.y + tr2.h - 16, { size: 12, color: COL.ef, maxW: tr2.w - 24 });
    },
    caption(P, M) {
      if (!(P.h || P.k || P.l)) return [`(000) 是前向散射，所有相位相同，|F|² = ${M.F.F2.toFixed(2)}。`, `(000) is forward scattering. All phases are equal, so |F|² = ${M.F.F2.toFixed(2)}.`];
      const ext = M.F.F2 < 1e-6;
      const equal = (P.s === 'nacl' || P.s === 'cscl') && P.fr === 1;
      const ionic = equal ? ' f_B = f_A 时奇反射消失。KCl 的 K⁺ 和 Cl⁻ 电子数相同，X 射线散射因子近似相等，所以这些峰很弱。' : '';
      const ionicEn = equal ? ' With f_B = f_A the odd reflections vanish. K⁺ and Cl⁻ in KCl have equal electron counts and nearly equal X-ray factors, so those peaks are weak.' : '';
      return [`(${P.h}${P.k}${P.l})：F = Σ f_j e^{2πi(hx_j+ky_j+lz_j)}，|F|² = ${M.F.F2.toFixed(2)}${ext ? '——相位相消，满足布拉格条件也没有衍射峰' : ''}。${ionic}`, `(${P.h}${P.k}${P.l}): F = Σ f_j e^{2πi(hx_j+ky_j+lz_j)}, |F|² = ${M.F.F2.toFixed(2)}${ext ? ' — the phases cancel, so there is no peak even though Bragg’s law is satisfied' : ''}.${ionicEn}`];
    },
  });

  /* ───── powder_xrd ───── */
  const Z = { Al: 13, Si: 14, Fe: 26, Cu: 29 };
  // ITC Vol. C, Table 6.1.1.4 (IT92), additional rows for W and NaCl ions.
  const FF = {
    W: [29.0818, 15.43, 14.4327, 5.11982, 1.72029, 9.2259, 0.321703, 57.056, 9.8875],
    Na: [3.2565, 3.9362, 1.3998, 1.0032, 2.6671, 6.1153, 0.2001, 14.039, 0.404],
    Cl: [18.2915, 7.2084, 6.5337, 2.3386, 0.0066, 1.1717, 19.5424, 60.4486, -16.378],
  };
  function ff(el, s) {
    const row = FF[el];
    return row ? row[8] + row.slice(0, 4).reduce((sum, a, i) => sum + a * Math.exp(-row[i + 4] * s * s), 0)
      : root.SolidPhys.xrd.formFactor(Z[el], s);
  }
  const PXM = {
    cu: { n: 'Cu (fcc)', a: 0.36149, b: 'fcc', el: ['Cu'] },
    al: { n: 'Al (fcc)', a: 0.40495, b: 'fcc', el: ['Al'] },
    fe: { n: 'α-Fe (bcc)', a: 0.28665, b: 'bcc', el: ['Fe'] },
    w: { n: 'W (bcc)', a: 0.31652, b: 'bcc', el: ['W'] },
    si: { n: 'Si (diamond)', a: 0.54310, b: 'diamond', el: ['Si'] },
    nacl: { n: 'NaCl (rock salt)', a: 0.56402, b: 'nacl', el: ['Na', 'Cl'] },
  };
  const LAMS = { cu: ['Cu Kα₁', 0.154060], mo: ['Mo Kα (mean)', 0.071073], co: ['Co Kα₁', 0.178897] };
  function powder(mat, lam_nm, size_nm) {
    const m = PXM[mat], b = BASIS[m.b], peaks = [];
    for (const fa of families(Math.ceil((2 * m.a / lam_nm) ** 2))) {
      const d = m.a / Math.sqrt(fa.s), st = lam_nm / (2 * d); if (st >= 1) continue;
      const th = Math.asin(st), s = st / (lam_nm * 10);     // s in Å⁻¹
      const f = m.el.map((e) => ff(e, s)); if (f.length === 1) f.push(f[0]);
      const F2 = sf(b.at, fa.hkl, f).F2; if (F2 < 1e-3) continue;
      const LP = (1 + Math.cos(2 * th) ** 2) / (Math.sin(th) ** 2 * Math.cos(th));
      const beta = 0.9 * lam_nm / (size_nm * Math.cos(th));            // Scherrer FWHM in rad (2θ)
      peaks.push({ hkl: fa.hkl, d, tt: 2 * th * 180 / Math.PI, I: F2 * fa.mult * LP * Math.exp(-2 * 0.6 * s * s),   /* Debye–Waller B ≈ 0.6 Å² */ fw: beta * 180 / Math.PI });
    }
    const mx = Math.max(...peaks.filter((p) => p.tt <= 150).map((p) => p.I)); peaks.forEach((p) => (p.I /= mx));
    return peaks;
  }
  U.powder = powder;
  L.define('powder_xrd', {
    choices: [
      { k: 'm', zh: '样品', en: 'Sample', opts: Object.keys(PXM).map((k) => [k, PXM[k].n, PXM[k].n]), def: 'cu' },
      { k: 'src', zh: '靶', en: 'Anode', opts: Object.keys(LAMS).map((k) => [k, LAMS[k][0], LAMS[k][0]]), def: 'cu' },
    ],
    params: [{ k: 'size', zh: '晶粒尺寸 D', en: 'Crystallite size D', min: 3, max: 200, def: 60, unit: 'nm', log: true }],
    model(P) {
      const lam = LAMS[P.src][1], peaks = powder(P.m, lam, P.size), xs = [], ys = [];
      for (let i = 0; i <= 900; i++) xs.push(5 + i * (150 - 5) / 900);
      peaks.forEach((p) => { for (const k of [-2, -1, -0.5, 0, 0.5, 1, 2]) { const x = p.tt + k * p.fw; if (x >= 5 && x <= 150) xs.push(x); } });
      xs.sort((a, b) => a - b);
      xs.forEach((x) => { let y = 0; for (const p of peaks) { const u = (x - p.tt) / (p.fw / 2); y += p.I / (1 + u * u); } ys.push(y); });
      const ym = Math.max(...ys);
      return { lam, peaks, xs, ys: ys.map((v) => v / ym) };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.34);
      const r = g.panel(6, 6, lw, h - 12, tr('德拜–谢乐相机：每个 {hkl} 形成一个衍射锥 → 一个环', 'Debye–Scherrer: each {hkl} gives a cone → a ring'));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 8, Rm = Math.min(r.w, r.h - 30) * 0.47;
      ctx.fillStyle = '#0a0d12'; ctx.beginPath(); ctx.arc(cx, cy, Rm, 0, 7); ctx.fill();
      const grow = clamp(S.t / 3, 0, 1);
      M.peaks.forEach((p) => { if (p.tt > 90) return; const rr = Rm * Math.tan(p.tt * Math.PI / 360) / Math.tan(Math.PI / 4) * grow; ctx.strokeStyle = `rgba(126,231,135,${0.25 + 0.75 * Math.sqrt(p.I)})`; ctx.lineWidth = clamp(1 + p.fw * 6, 1, 9); ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke(); });
      ctx.fillStyle = COL.ef; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
      g.text(tr('透射平板探测器（2θ < 90°）', 'flat detector in transmission (2θ < 90°)'), r.x + 10, r.y + r.h - 12, { size: 10.5, color: COL.dim });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [5, 150], y: [0, Math.max(1.12, 1.05 * Math.max(...M.ys))], xl: '2θ (°)', yl: tr('相对强度', 'Relative intensity'), title: `${PXM[P.m].n} · ${LAMS[P.src][0]} λ = ${M.lam.toFixed(5)} nm` });
      Pp.curve(M.xs, M.ys, COL.a1, 1.6);
      const labels = [];
      for (const p of M.peaks) {
        if (p.I <= 0.04 || p.tt >= 148) continue;
        let y = clamp(Pp.sy(p.I + 0.06), Pp.Y1 + 10, Pp.Y0 - 10);
        const x = clamp(Pp.sx(p.tt), Pp.X0 + 16, Pp.X1 - 16);
        while (labels.some(([a, b]) => Math.abs(x - a) < 28 && Math.abs(y - b) < 12)) y -= 12;
        if (y < Pp.Y1 + 8) {
          y = Pp.Y1 + 10;
          while (labels.some(([a, b]) => Math.abs(x - a) < 28 && Math.abs(y - b) < 12)) y += 12;
        }
        labels.push([x, y]);
        g.text(p.hkl.join(''), x, y, { size: 10, align: 'center', color: COL.ef });
      }
    },
    caption(P, M) {
      const p = M.peaks[0], b = p ? p.fw : 0;
      return [`第一条峰 (${p.hkl.join('')})：d = ${p.d.toFixed(4)} nm，2θ = ${p.tt.toFixed(2)}°；晶粒 ${P.size.toFixed(0)} nm 时谢乐展宽 β ≈ ${b.toFixed(2)}°（β = 0.9λ/(D cosθ)，单位为弧度）。峰位定晶胞，缺失的峰定结构（消光），扣除仪器和应变展宽后可用峰宽估算相干晶畴尺寸。`,
        `First peak (${p.hkl.join('')}): d = ${p.d.toFixed(4)} nm, 2θ = ${p.tt.toFixed(2)}°; ${P.size.toFixed(0)} nm grains give Scherrer width β ≈ ${b.toFixed(2)}° (β = 0.9λ/(D cosθ), in radians). Positions give the cell, missing peaks the structure (extinctions), widths estimate coherent domain size after correcting instrumental and strain broadening.`].map((s, i) => s + [' 相对强度按 IT92 散射因子和统一的 B = 0.6 Å² 估算。', ' Relative intensities are estimates using IT92 factors and a common B = 0.6 Å².'][i]);
    },
  });

  /* ───── debye_waller ───── */
  const DWM = { cu: ['Cu', 63.55, 343, 0.36149, 'fcc'], al: ['Al', 26.98, 428, 0.40495, 'fcc'], pb: ['Pb', 207.2, 105, 0.49502, 'fcc'], si: ['Si', 28.09, 645, 0.5431, 'diamond'], w: ['W', 183.84, 400, 0.31652, 'bcc'] };
  const DW_MELT = { al: 933.5, pb: 600.6 };   // only melting points reached by the slider (K)
  function u2(M_amu, th, T) {      // ⟨u_x²⟩ in Å² (Debye model, incl. zero point)
    const hbar = 1.054571817e-34, kB = 1.380649e-23, M = M_amu * 1.66053907e-27, x = th / Math.max(T, 0.1);
    let phi = 0; const N = 200; for (let i = 1; i <= N; i++) { const t = (i - 0.5) * x / N; phi += t / Math.expm1(t); } phi *= (x / N) / x;   // φ(x) = (1/x)∫0^x t/(e^t−1) dt
    return 3 * hbar * hbar / (M * kB * th) * (phi / x + 0.25) * 1e20;
  }
  U.u2 = u2;
  L.define('debye_waller', {
    choices: [{ k: 'm', zh: '晶体', en: 'Crystal', opts: Object.keys(DWM).map((k) => [k, DWM[k][0], DWM[k][0]]), def: 'cu' }],
    params: [{ k: 'T', zh: '温度 T', en: 'Temperature T', min: 4, max: 1200, step: 1, def: 300, unit: 'K' }],
    model(P) {
      const [n, M_amu, th, a] = DWM[P.m], uu = u2(M_amu, th, P.T), u0 = u2(M_amu, th, 0.1), B = 8 * Math.PI * Math.PI * uu;
      const lam = 0.15406, fams = families(40).filter((f) => sf(BASIS[DWM[P.m][4]].at, f.hkl, [1, 1]).F2 > 1e-3);
      const pk = fams.map((f) => { const d = a / Math.sqrt(f.s), s = 1 / (2 * d * 10); return { hkl: f.hkl, s, dw: Math.exp(-2 * B * s * s), dw0: Math.exp(-2 * 8 * Math.PI * Math.PI * u0 * s * s), ok: lam / (2 * d) < 1 }; });
      const nn = DWM[P.m][4] === 'diamond' ? Math.sqrt(3) / 4 : DWM[P.m][4] === 'bcc' ? Math.sqrt(3) / 2 : Math.SQRT1_2;
      const lind = Math.sqrt(3 * uu) / (a * 10 * nn);
      return { n, th, uu, u0, B, pk, lind };
    },
    init(S) { S.ph = new Float32Array(98); for (let i = 0; i < 98; i++) S.ph[i] = S.R() * 100; },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, ctx = g.ctx, lw = Math.round(w * 0.36);
      const r = g.panel(6, 6, lw, h - 12, tr('原子在格点附近热振动（位移放大 4 倍）', 'Atoms vibrate about lattice sites (displacements ×4)'));
      const n = 7, sp = Math.min(r.w, r.h - 50) / (n + 0.5), x0 = r.x + (r.w - sp * (n - 1)) / 2, y0 = r.y + 40, amp = Math.sqrt(M.uu) * 4 * sp / 2.55;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const k = i * n + j, ph = S.ph[k], t = S.t * 6;
        const dx = amp * (Math.sin(t * 1.3 + ph) + 0.6 * Math.sin(t * 2.1 + 2 * ph)) / 1.3, dy = amp * (Math.cos(t * 1.7 + 3 * ph) + 0.6 * Math.sin(t * 2.6 + ph)) / 1.3;
        ctx.strokeStyle = '#2b3a4d'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x0 + i * sp, y0 + j * sp, 2, 0, 7); ctx.stroke();
        U.ball(ctx, x0 + i * sp + dx, y0 + j * sp + dy, sp * 0.22, '#d9a066', 1);
      }
      let y = r.y + r.h - 46;
      g.text(`√⟨u_x²⟩ = ${Math.sqrt(M.uu).toFixed(3)} Å  ·  B = 8π²⟨u_x²⟩ = ${M.B.toFixed(2)} Å²`, r.x + 10, y, { size: 12, color: COL.ef }); y += 18;
      g.text(tr(`零点振动 √⟨u²⟩₀ = ${Math.sqrt(M.u0).toFixed(3)} Å（T = 0 也不为零）`, `zero-point √⟨u²⟩₀ = ${Math.sqrt(M.u0).toFixed(3)} Å (non-zero even at T = 0)`), r.x + 10, y, { size: 11, color: COL.dim });
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const smax = Math.max(...M.pk.map((p) => p.s));
      const Pp = g.plot(pr, { x: [0, smax * 1.05], y: [0, 1.05], xl: 's = sinθ/λ = 1/2d (Å⁻¹)', yl: 'I(T) / I_static', title: tr(`${M.n}（Θ_D = ${M.th} K）：e^{−2Bs²}`, `${M.n} (Θ_D = ${M.th} K): e^{−2Bs²}`) });
      Pp.fn((s) => Math.exp(-2 * M.B * s * s), COL.a1, 2);
      Pp.fn((s) => Math.exp(-2 * 8 * Math.PI * Math.PI * M.u0 * s * s), COL.dim, 1.2, [5, 4]);
      M.pk.forEach((p) => { Pp.dot(p.s, p.dw, p.ok ? COL.ef : '#55657a', 4); });
      M.pk.slice(0, 6).forEach((p) => Pp.label(p.s, p.dw + 0.06, p.hkl.join(''), COL.ef, { size: 10, align: 'center' }));
      g.legend(pr.x + 60, pr.y + pr.h - 50, [[COL.a1, `T = ${P.T} K`, 'line'], [COL.dim, 'T → 0', 'dash'], [COL.ef, tr('各衍射峰（Cu Kα 可达的为亮色）', 'Bragg peaks (bright = reachable with Cu Kα)'), 'dot']]);
    },
    caption(P, M) {
      const hi = M.pk.filter((p) => p.ok).at(-1);
      const solid = !(P.T >= DW_MELT[P.m]);
      return [`谐振模型中，热振动按 e^{−2Bs²} 削弱布拉格峰。T = ${P.T} K 时，高角 (${hi.hkl.join('')}) 峰剩 ${(hi.dw * 100).toFixed(0)}%。Lindemann 比 √(3⟨u_x²⟩)/d_NN = ${(M.lind * 100).toFixed(1)}%；10–15% 是经验范围，随材料和位移定义而变。${solid ? '' : ' 已达熔点，图中是固态模型的外推。'}`,
        `In the harmonic model, vibrations reduce Bragg intensity by e^{−2Bs²}. At T = ${P.T} K the high-angle (${hi.hkl.join('')}) peak keeps ${(hi.dw * 100).toFixed(0)}%. The Lindemann ratio √(3⟨u_x²⟩)/d_NN is ${(M.lind * 100).toFixed(1)}%; 10–15% is a rule of thumb that depends on the material and displacement convention.${solid ? '' : ' At or above melting, the solid model is extrapolated.'}`];
    },
  });

  /* ───── electron_neutron ───── */
  L.define('electron_neutron', {
    choices: [{ k: 'probe', zh: '探针', en: 'Probe', opts: [['x', 'X 射线', 'X-rays'], ['n', '中子', 'neutrons']], def: 'n' }],
    params: [
      { k: 'T', zh: 'MnO 温度 T（T_N = 118 K）', en: 'MnO temperature T (T_N = 118 K)', min: 4, max: 300, step: 1, def: 80, unit: 'K' },
      { k: 'E', zh: '探针能量（左图标记）', en: 'Probe energy (left marker)', min: 0.001, max: 1e5, def: 25, unit: 'eV', log: true },
    ],
    model(P) {
      // de Broglie / photon wavelengths (nm) at energy E (eV)
      const lamX = (E) => 1239.84 / E, lamE = (E) => 1.22643 / Math.sqrt(E * (1 + 0.978476e-6 * E)), lamN = (E) => 0.0286014 / Math.sqrt(E);
      // MnO: NaCl, a = 0.4445 nm (chemical cell); AFM-II order doubles the cell: magnetic peaks at half-integer (½½½), (3/2 ½ ½)…
      const TN = 118, t = P.T / TN, m = t >= 1 ? 0 : (() => { let s = 1; for (let i = 0; i < 80; i++) s = Math.tanh(s / t); return s; })();
      const a = 0.4445, lam = 0.1057, peaks = [];   // illustrative wavelength for comparing the probes
      const fMn = P.probe === 'x' ? 23 : -0.373, fO = P.probe === 'x' ? 8 : 0.580;   // X-ray ~Z; neutron coherent lengths (10⁻¹² cm)
      for (const fa of families(20)) {
        const F = sf(BASIS.nacl.at, fa.hkl, [fMn, fO]).F2; if (F < 1e-6) continue;
        const d = a / Math.sqrt(fa.s), st = lam / (2 * d); if (st >= 1) continue;
        const th = Math.asin(st); peaks.push({ lab: fa.hkl.join(''), tt: 2 * th * 180 / Math.PI, I: F * fa.mult / (Math.sin(th) ** 2 * Math.cos(th)), mag: false });
      }
      if (P.probe === 'n') for (const hk of [[1, 1, 1], [3, 1, 1], [3, 3, 1], [3, 3, 3], [5, 1, 1]]) {   // magnetic reflections, indices in units of 1/2
        const s = hk[0] ** 2 + hk[1] ** 2 + hk[2] ** 2, d = 2 * a / Math.sqrt(s), st = lam / (2 * d); if (st >= 1) continue;
        const th = Math.asin(st), q = Math.sin(th) / lam, fmag = Math.exp(-0.9 * (q * 0.1) ** 2 * 100);   // magnetic form factor falls off with q
        peaks.push({ lab: hk.map((x) => x + '/2').join(' '), tt: 2 * th * 180 / Math.PI, I: 2.5 * m * m * fmag * 8 / (Math.sin(th) ** 2 * Math.cos(th)), mag: true });
      }
      const mx = Math.max(...peaks.filter((p) => !p.mag).map((p) => p.I)) || 1; peaks.forEach((p) => (p.I /= mx));
      return { lamX, lamE, lamN, m, peaks, TN };
    },
    draw(g, S, P, M) {
      const w = g.w, h = g.h, lw = Math.round(w * 0.42);
      const Pl = g.plot({ x: 6, y: 6, w: lw, h: h - 12 }, { x: [1e-3, 1e5], y: [1e-4, 1e3], logx: true, logy: true, xl: tr('能量 E (eV)', 'Energy E (eV)'), yl: 'λ (nm)', title: tr('同样 λ ≈ 0.1 nm，三种探针的能量差几个量级', 'Same λ ≈ 0.1 nm needs very different energies') });
      Pl.fn(M.lamX, COL.photon, 2); Pl.fn(M.lamE, COL.e, 2); Pl.fn(M.lamN, COL.a3, 2);
      Pl.hline(0.2, COL.dim, [3, 3], tr('原子间距尺度', 'interatomic scale'));
      [[M.lamX, COL.photon], [M.lamE, COL.e], [M.lamN, COL.a3]].forEach(([f, c]) => Pl.dot(P.E, f(P.E), c, 4));
      g.legend(70, h - 60, [[COL.photon, tr(`光子 ${sci(M.lamX(P.E), 2)} nm`, `photon ${sci(M.lamX(P.E), 2)} nm`), 'line'], [COL.e, tr(`电子 ${sci(M.lamE(P.E), 2)} nm`, `electron ${sci(M.lamE(P.E), 2)} nm`), 'line'], [COL.a3, tr(`中子 ${sci(M.lamN(P.E), 2)} nm`, `neutron ${sci(M.lamN(P.E), 2)} nm`), 'line']], lw - 80);
      const pr = { x: lw + 12, y: 6, w: w - lw - 18, h: h - 12 };
      const Pp = g.plot(pr, { x: [5, 60], y: [0, 1.25], xl: '2θ (°), λ = 0.1057 nm', yl: tr('示意强度', 'Illustrative intensity'), title: tr(`MnO 粉末图示意（${P.probe === 'x' ? 'X 射线' : '中子'}），T = ${P.T} K`, `Illustrative MnO pattern (${P.probe === 'x' ? 'X-rays' : 'neutrons'}), T = ${P.T} K`) });
      M.peaks.filter((p) => p.tt < 60).forEach((p) => { const c = p.mag ? COL.h : COL.a1; Pp.curve([p.tt, p.tt], [0, Math.min(1.15, p.I)], c, p.mag ? 3 : 2); if (p.I > 0.03) Pp.label(p.tt, Math.min(1.18, p.I + 0.05), p.lab, c, { size: 9.5, align: 'center' }); });
      g.legend(pr.x + 60, pr.y + 48, [[COL.a1, tr('核（化学）峰', 'nuclear (chemical) peaks'), 'line'], [COL.h, tr('磁峰：晶胞加倍 (½ ½ ½)', 'magnetic peaks: doubled cell (½ ½ ½)'), 'line']]);
    },
    caption(P, M) {
      if (P.probe === 'x') return ['X 射线被电子散射，几乎看不见自旋：无论 T 高于还是低于 T_N，MnO 的图都一样。', 'X-rays scatter from electron charge and are nearly blind to spins: the MnO pattern is the same above and below T_N.'];
      return [M.m > 0 ? `T < T_N：Mn 自旋在相邻 (111) 面反向排列，出现半整数磁峰，图中强度 ∝ M² = ${(M.m * M.m).toFixed(2)}。Shull 和 Smart 在 1949 年用中子衍射发现了这种有序。图为模型示意。` : 'T ≥ T_N：长程磁有序消失，磁峰消失。图中剩下核峰，实际还会有弥散的顺磁散射。',
        M.m > 0 ? `Below T_N, Mn spins alternate between (111) planes, giving half-integer magnetic peaks. The model weights them by M² = ${(M.m * M.m).toFixed(2)}. Shull and Smart discovered this order by neutron diffraction in 1949. The pattern shown is illustrative.` : 'At and above T_N, long-range order and magnetic peaks disappear. The plot shows the remaining nuclear peaks. Real patterns also have diffuse paramagnetic scattering.'];
    },
  });

  /* ───── amorphous_rdf ───── */
  const NP = 144, BOX = 12 * 1.12;   // 2D LJ (σ = 1); triangular start
  const BOX_Y = BOX * Math.sqrt(3) / 2;
  function ljE(dx, dy) { const r2 = dx * dx + dy * dy; if (r2 > 6.25) return 0; const i6 = 1 / (r2 * r2 * r2); return 4 * (i6 * i6 - i6) + 0.0163; }
  L.define('amorphous_rdf', {
    choices: [{ k: 'prep', zh: '初态', en: 'Start from', opts: [['xtal', '三角晶格', 'triangular crystal'], ['quench', '高温液体骤冷', 'quenched liquid']], def: 'xtal' }],
    params: [{ k: 'T', zh: '温度 k_BT/ε', en: 'Temperature k_BT/ε', min: 0.05, max: 1.5, step: 0.01, def: 0.25 }],
    resetOn: ['prep'],
    init(S, P) {
      const ny = 12, nx = 12, ax = BOX / nx, ay = BOX_Y / ny;
      S.x = new Float64Array(NP); S.y = new Float64Array(NP);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = i * ny + j; S.x[k] = (i + 0.5 * (j % 2) + 0.25) * ax; S.y[k] = (j + 0.5) * ay; }
      S.hist = new Float64Array(80); S.nh = 0; S.acc = 0; S.tries = 0; S.hot = P.prep === 'quench' ? 400 : 0;
    },
    step(S, dt, P) {
      const sweeps = 3, R = S.R;
      for (let sw = 0; sw < sweeps; sw++) {
        const T = S.hot > 0 ? 2.5 : P.T; if (S.hot > 0) S.hot--;
        for (let n = 0; n < NP; n++) {
          const i = Math.floor(R() * NP), dx = (R() - 0.5) * 0.25, dy = (R() - 0.5) * 0.25;
          let dE = 0; const nx = (S.x[i] + dx + BOX) % BOX, ny = (S.y[i] + dy + BOX_Y) % BOX_Y;
          for (let j = 0; j < NP; j++) { if (j === i) continue;
            let ax = S.x[j] - S.x[i], ay = S.y[j] - S.y[i]; ax -= BOX * Math.round(ax / BOX); ay -= BOX_Y * Math.round(ay / BOX_Y);
            let bx = S.x[j] - nx, by = S.y[j] - ny; bx -= BOX * Math.round(bx / BOX); by -= BOX_Y * Math.round(by / BOX_Y);
            dE += ljE(bx, by) - ljE(ax, ay);
          }
          S.tries++;
          if (dE <= 0 || R() < Math.exp(-dE / T)) { S.x[i] = nx; S.y[i] = ny; S.acc++; }
        }
      }
      // g(r) histogram, exponentially forgetting (so it follows temperature changes)
      for (let k = 0; k < 80; k++) S.hist[k] *= 0.97;
      for (let i = 0; i < NP; i++) for (let j = i + 1; j < NP; j++) { let ax = S.x[j] - S.x[i], ay = S.y[j] - S.y[i]; ax -= BOX * Math.round(ax / BOX); ay -= BOX_Y * Math.round(ay / BOX_Y); const r = Math.hypot(ax, ay), b = Math.floor(r / 0.05); if (b < 80) S.hist[b] += 2 * 0.03; }
      S.nh = S.nh * 0.97 + 0.03;
    },
    draw(g, S, P) {
      const w = g.w, h = g.h, ctx = g.ctx, side = h - 40;
      const r = g.panel(6, 6, side + 12, h - 12, tr(`二维 Lennard-Jones 体系蒙特卡罗（${NP} 个原子，周期边界）`, `2D Lennard-Jones Monte Carlo (${NP} atoms, periodic)`));
      const sc = side / BOX, x0 = r.x + 6, y0 = r.y + 26;
      const boxH = BOX_Y * sc;
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, side, boxH); ctx.clip();
      for (let i = 0; i < NP; i++) U.ball(ctx, x0 + S.x[i] * sc, y0 + S.y[i] * sc, sc * 0.5, S.hot > 0 ? '#ff7b72' : '#7fb3e6', 0.95);
      ctx.restore();
      g.rect(x0, y0, side, boxH, null, COL.grid);
      if (S.hot > 0) g.text(tr('高温取样中…', 'sampling at high T…'), r.x + 10, y0 + boxH + 18, { size: 12, color: COL.h, bold: true });
      const rho = NP / (BOX * BOX_Y), xs = [], ys = [];
      for (let k = 2; k < 80; k++) { const rr = (k + 0.5) * 0.05, shell = 2 * Math.PI * rr * 0.05 * rho * NP; xs.push(rr); ys.push(S.nh > 0 ? S.hist[k] / S.nh / shell : 0); }
      const pr = { x: side + 24, y: 6, w: w - side - 30, h: h - 12 };
      const Pp = g.plot(pr, { x: [0, 4], y: [0, 6], xl: 'r / σ', yl: 'g(r)', title: tr('径向分布函数 g(r)：在 r 处找到另一原子的相对概率', 'Radial distribution function g(r): relative probability of a neighbour at r') });
      Pp.hline(1, COL.dim, [4, 3], tr('理想气体 g = 1', 'ideal gas g = 1'));
      Pp.curve(xs, ys, COL.a1, 2);
      [1, Math.sqrt(3), 2].forEach((v, i) => Pp.vline(v * 1.12, COL.ef, [2, 4], i === 0 ? tr('晶格近邻位置', 'lattice shells') : null));
      S.gpk = Math.max(...ys);
    },
    caption(P, M, S) {
      const start = P.prep === 'xtal' ? ['从三角晶格出发。', 'Starts from a triangular lattice.']
        : S.hot > 0 ? ['正在高温取样（k_BT = 2.5ε），随后骤冷。', 'Sampling at high temperature (k_BT = 2.5ε) before the quench.']
          : ['已骤冷到设定温度。', 'Quenched to the selected temperature.'];
      return [start[0] + ' 对照 g(r) 的峰和虚线看看近邻结构。骤冷本身不足以判定形成了玻璃。蒙特卡罗步数表示取样进度，并非真实时间。',
        start[1] + ' Compare the g(r) peaks with the dashed lines to see the neighbour structure. A quench alone does not establish a glass. Monte Carlo steps measure sampling progress, not physical time.'];
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
