/* 格物 SolidLab — thin adapter from the labs to SolidPhys (Claude).
 * Labs call SolidX.* so that any change of SolidPhys signatures is fixed here only.
 * Units as in SolidPhys: cm, eV, V, K, cm⁻³ unless a name says otherwise. */
(function (root) {
  const P = () => root.SolidPhys;

  /* Normalised Fermi–Dirac integral 𝓕½(η) = (2/√π)∫ √x/(1+e^(x−η)) dx; → e^η for η ≪ 0. */
  function F12(eta) {
    if (eta < -8) return Math.exp(eta);
    const top = Math.max(eta, 0) + 40, N = 400, h = top / N;
    let s = 0;
    for (let i = 1; i <= N; i++) { const x = (i - 0.5) * h; s += Math.sqrt(x) / (1 + Math.exp(x - eta)); }
    return (2 / Math.sqrt(Math.PI)) * s * h;
  }

  /* SRH / radiative / Auger rates for a p-type sample with excess Δn (cm⁻³s⁻¹). */
  const RAD_B = { si: 4.73e-15, gaas: 7.2e-10, gan: 1.1e-8, inp: 1.2e-10, ge: 6.4e-14, sic4h: 1.5e-12 };
  const AUG = { si: [2.8e-31, 9.9e-32], gaas: [1.9e-31, 1.2e-31], ge: [1e-31, 1e-31] };
  function recomb({ mat, Na, dn, tau }) {
    const D = P(), ni = D.ni(mat, 300), p0 = Na, n0 = ni * ni / Na, n = n0 + dn, p = p0 + dn;
    const [Cn, Cp] = AUG[mat] || AUG.si;
    return {
      srh: Math.max(1e-30, D.srh({ n, p, ni, taun: tau, taup: tau })),
      rad: Math.max(1e-30, D.radiative({ n, p, ni, B: RAD_B[mat] || RAD_B.si })),
      aug: Math.max(1e-30, D.auger({ n, p, ni, Cn, Cp })),
    };
  }

  /* Kronig–Penney with period a and barrier width b in nm → bands as [[ka/π, E]] for k ≥ 0, gaps [[lo, hi]]. */
  function kp(V0, a_nm, b_nm) {
    const r = P().bands.kp({ V0, a: a_nm * 1e-7, b: b_nm * 1e-7, npts: 240 });
    const kz = r.zoneEdge;
    const bands = r.bands.map((bd) => bd.k.map((k, i) => [k / kz, bd.E[i]]).filter((p) => p[0] >= -1e-9));
    return { bands, gaps: r.gaps.map((g) => [g.lo, g.hi]) };
  }

  root.SolidX = {
    F12, recomb, kp, RAD_B,
    mat: (id) => P().mat(id),
    Eg: (m, T) => P().Eg(m, T), ni: (m, T) => P().ni(m, T), Nc: (m, T) => P().Nc(m, T), Nv: (m, T) => P().Nv(m, T),
    eq(o) { const r = P().equilibrium(o); return Object.assign({}, r, { EFv: r.EF, EFc: r.EFminusEc }); },
    mob: (mat, T, N, carrier) => P().mobility({ mat, T, Ntot: N, carrier }),
    vd: (mat, E, carrier, T, N) => Math.abs(P().vdrift({ mat, E, carrier, T, Ntot: N })),
    hall: (o) => P().hall(o).Vh,
    alpha: (mat, nm) => P().opto.alpha(mat, nm),
    D: (mu, T) => P().D(mu, T),
  };
})(typeof window !== 'undefined' ? window : globalThis);
