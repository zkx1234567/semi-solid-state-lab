/* SolidLab teaching models. Public lengths are cm, energies eV, fields V/cm,
 * densities cm^-3, voltages V and temperatures K unless marked otherwise.
 * Solid-state extensions use the units encoded in their public parameter names.
 * Input bounds guard calculator extremes. See docs/REVIEW-codex.md for fit ranges.
 */
(function (root) {
  'use strict';

  const q = 1.602176634e-19, k = 8.617333262e-5, eps0 = 8.8541878128e-14;
  const h = 6.62607015e-34, hbar = h / (2 * Math.PI), m0 = 9.1093837015e-31;
  const C = Object.freeze({ q, k, eps0, h, hbar, m0, kJ: k * q, c: 299792458, hc: h * 299792458 / q * 1e9 });
  const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const val = (x, fallback, lo, hi) => Number.isFinite(x) ? clip(x, lo, hi) : fallback;
  const temp = T => val(T, 300, 4, 1500);
  const volt = (V, fallback = 0) => val(V, fallback, -1e7, 1e7);
  const density = (N, fallback = 0) => val(N, fallback, 0, 1e23);
  const doping = (N, fallback = 1e16) => Math.max(1, density(N, fallback));
  const length = (x, fallback) => val(x, fallback, 1e-10, 1e3);
  const positive = (x, fallback, hi = 1e20) => val(x, fallback, 1e-30, hi);
  const exp = x => Math.exp(clip(x, -690, 230));
  const expm1 = x => Math.expm1(clip(x, -690, 230));
  const softplus = x => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
  const logistic = x => 1 / (1 + exp(-x));
  const holes = carrier => carrier === 'p' || carrier === 'h' || carrier === 'hole' || carrier === 'pmos';
  const points = (n, fallback = 201) => Math.round(val(n, fallback, 3, 400));
  const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => i === n - 1 ? b : a + (b - a) * i / (n - 1));

  // Root of an increasing residual. Bounded iterations are used in all live solves.
  function bisect(a, b, residual, iterations = 46) {
    for (let i = 0; i < iterations; i++) {
      const mid = a + (b - a) / 2;
      if (residual(mid) < 0) a = mid;
      else b = mid;
    }
    return a + (b - a) / 2;
  }

  // Ridders' safeguarded exponential interpolation speeds up the Fermi neutrality solve.
  function bracketedFermi(a, b, residual) {
    let fa = residual(a), fb = residual(b), previous = Infinity;
    for (let i = 0; i < 20; i++) {
      const mid = a + (b - a) / 2, fm = residual(mid);
      if (fm === 0 || b - a < 1e-11) return mid;
      const scale = Math.max(Math.abs(fa), Math.abs(fb), Math.abs(fm));
      const f = fm / scale, divisor = Math.sqrt(f * f - (fa / scale) * (fb / scale));
      const next = divisor ? mid - (mid - a) * f / divisor : mid;
      const x = a < next && next < b ? next : mid, fx = x === mid ? fm : residual(x);
      if (fx === 0 || Math.abs(x - previous) < 1e-11) return x;
      previous = x;
      if (fm < 0 && fx > 0) { a = mid; fa = fm; b = x; fb = fx; }
      else if (fm > 0 && fx < 0) { b = mid; fb = fm; a = x; fa = fx; }
      else if (fx < 0) { a = x; fa = fx; }
      else { b = x; fb = fx; }
    }
    return bisect(a, b, residual, 36);
  }

  // Representative bulk parameters near 300 K (Sze & Ng §1, Ioffe NSM).
  // Mobility tuple: [max,min,Nref,exponent,lattice T exponent]; alpha tuple: [A cm^-1,B V/cm].
  // Non-Si mobility/ionization coefficients are representative teaching fits; anisotropy is omitted.
  const materials = Object.create(null);
  function semiconductor(id, name, gap, chi, epsr, dos, muN, muP, vsat, Ecrit, alN, alP, Ed, Ea, kappa, richardson, direct) {
    const [Eg0, a, b] = gap, [Nc300, Nv300] = dos;
    const dosUnit = 2 * (2 * Math.PI * m0 * C.kJ * 300 / (h * h)) ** 1.5 / 1e6;
    materials[id] = Object.freeze({
      id, name, Eg0, a, b, chi, epsr, eps: epsr * eps0, Nc300, Nv300,
      mn: (Nc300 / dosUnit) ** (2 / 3), mp: (Nv300 / dosUnit) ** (2 / 3),
      muN: Object.freeze(muN), muP: Object.freeze(muP),
      vsat: vsat[0], vsatN: vsat[0], vsatP: vsat[1], Ecrit,
      alphaN: Object.freeze(alN), alphaP: Object.freeze(alP),
      Ed, Ea, kappa, richardson, direct, dielectric: false
    });
  }

  semiconductor('si', 'Silicon', [1.17, 4.73e-4, 636], 4.05, 11.7, [2.86e19, 1.04e19],
    [1417, 52.2, 9.68e16, 0.68, 2.42], [486, 44.9, 2.23e17, 0.70, 2.20],
    [1.05e7, 8.37e6], 3e5, [7.03e5, 1.231e6], [1.582e6, 2.036e6], 0.045, 0.045, 1.48, 112, false);
  semiconductor('ge', 'Germanium', [0.7437, 4.774e-4, 235], 4.00, 16.0, [1.04e19, 6e18],
    [3900, 300, 1e17, 0.7, 1.66], [1900, 150, 1e17, 0.7, 2.33],
    [6e6, 6e6], 1e5, [2.7e6, 1.1e6], [1.4e6, 9e5], 0.012, 0.010, 0.60, 140, false);
  semiconductor('gaas', 'Gallium arsenide', [1.519, 5.405e-4, 204], 4.07, 12.9, [4.7e17, 7e18],
    [8500, 500, 1e17, 0.65, 2.1], [400, 40, 2e17, 0.7, 2.2],
    [1e7, 8e6], 4e5, [2.99e5, 6.85e5], [2.22e5, 6.57e5], 0.006, 0.028, 0.46, 8.16, true);
  semiconductor('gan', 'Wurtzite gallium nitride', [3.507, 9.09e-4, 830], 4.10, 9.5, [2.3e18, 4.6e19],
    [1250, 100, 1e17, 0.7, 1.8], [30, 3, 3e17, 0.7, 2],
    [2e7, 8e6], 3.3e6, [2.11e9, 3.69e7], [4.39e6, 1.8e7], 0.030, 0.17, 1.30, 26.4, true);
  semiconductor('sic4h', '4H silicon carbide', [3.265, 6.5e-4, 1300], 3.70, 9.7, [1.7e19, 2.5e19],
    [950, 40, 1.9e17, 0.75, 2.4], [115, 15, 2e18, 0.7, 2.2],
    [2e7, 1.6e7], 3e6, [1.76e8, 3.3e7], [3.41e8, 2.5e7], 0.061, 0.20, 3.7, 146, false);
  semiconductor('inp', 'Indium phosphide', [1.424, 4.9e-4, 327], 4.38, 12.5, [5.7e17, 1.1e19],
    [5400, 400, 1e17, 0.7, 1.7], [200, 20, 2e17, 0.7, 2],
    [1e7, 7e6], 5e5, [1.1e7, 3.1e6], [7.1e6, 2.5e6], 0.007, 0.030, 0.68, 9.4, true);

  // AlAs parameters for the interface teaching models (Madelung; representative 300 K).
  semiconductor('alas', 'Aluminium arsenide', [2.24, 8.85e-4, 530], 3.50, 10.06, [1.5e19, 1e19],
    [300, 50, 1e17, 0.7, 2], [100, 20, 1e17, 0.7, 2],
    [1e7, 8e6], 4e5, [2.99e5, 6.85e5], [2.22e5, 6.57e5], 0.015, 0.025, 0.9, 10, false);

  for (const [id, name, epsr, Eg0, chi, kappa] of [
    ['sio2', 'Silicon dioxide', 3.9, 8.9, 0.95, 0.014],
    ['si3n4', 'Silicon nitride', 7.5, 5.1, 2.0, 0.03],
    ['hfo2', 'Hafnium dioxide', 22, 5.8, 2.5, 0.01]
  ]) {
    materials[id] = Object.freeze({ id, name, epsr, eps: epsr * eps0, Eg0, chi, kappa, a: 0, b: 1, dielectric: true });
  }
  const mat = id => materials[typeof id === 'object' && id !== null ? id.id : id] || materials.si;
  const bulk = id => mat(id).dielectric ? materials.si : mat(id);
  const dopants = Object.freeze({
    si: Object.freeze({ P: 0.045, As: 0.054, Sb: 0.039, B: 0.045, Al: 0.057, Ga: 0.065, In: 0.157 }),
    ge: Object.freeze({ P: 0.012, As: 0.013, B: 0.010 }),
    gaas: Object.freeze({ Si: 0.006, Zn: 0.028 }),
    gan: Object.freeze({ Si: 0.030, Mg: 0.17 }),
    sic4h: Object.freeze({ N: 0.061, Al: 0.20 }),
    inp: Object.freeze({ S: 0.007, Zn: 0.030 })
  });

  // Varshni Eg=Eg(0)-aT^2/(T+b); parabolic band DOS scales as T^(3/2).
  // Low-field bulk, near room temperature; extrapolated for freeze-out/intrinsic lessons.
  const Eg = (id, T) => {
    const m = mat(id), t = temp(T);
    return Math.max(0.05, m.Eg0 - m.a * t * t / (t + m.b));
  };
  const Nc = (id, T) => (mat(id).Nc300 || 0) * (temp(T) / 300) ** 1.5;
  const Nv = (id, T) => (mat(id).Nv300 || 0) * (temp(T) / 300) ** 1.5;
  // Altermatt et al. JAP 93, 1598 (2003): normalize Si's MB ni to measured 300 K ni.
  // The same constant multiplies both effective prefactors in equilibrium and preserves Nc/Nv.
  const niScaleSi = 9.65e9 / (Math.sqrt(Nc('si') * Nv('si')) * exp(-Eg('si') / (2 * k * 300)));
  const ni = (id, T) => {
    const m = mat(id);
    return (m.id === 'si' ? niScaleSi : 1) * Math.sqrt(Nc(m, T) * Nv(m, T)) * exp(-Eg(m, T) / (2 * k * temp(T)));
  };

  // Single-state Fermi–Dirac occupation, f=1/[1+exp((E-EF)/kT)] (Sze & Ng ch. 1).
  const fd = (E, EF, T) => logistic((volt(EF) - volt(E)) / (k * temp(T)));

  // Charge neutrality n+Na-=p+Nd+ with isolated impurity levels (Pierret).
  // Boltzmann by default, or parabolic-band Fermi integrals. Ed/Ea are positive depths from Ec/Ev.
  function equilibrium({ mat: id, T, Nd, Na, Ed, Ea, gD, gA, degenerate = false } = {}) {
    const m = bulk(id), t = temp(T), U = k * t, gap = Eg(m, t);
    const donors = density(Nd, Na === undefined ? 1e16 : 0), acceptors = density(Na);
    const nc0 = Nc(m, t), nv0 = Nv(m, t), scale = m.id === 'si' ? niScaleSi : 1;
    const Ei = gap / 2 + U / 2 * Math.log(nv0 / nc0);
    const donor = gap - val(Ed, m.Ed, 0, gap), acceptor = val(Ea, m.Ea, 0, gap);
    const intrinsic = scale * Math.sqrt(nc0 * nv0) * exp(-gap / (2 * U));
    const nc = scale * nc0, nv = scale * nv0;
    const electrons = degenerate ? E => nc * F12((E - gap) / U) : E => intrinsic * exp((E - Ei) / U);
    const holeDensity = degenerate ? E => nv * F12(-E / U) : E => intrinsic * exp((Ei - E) / U);
    const logGD = Math.log(val(gD, 2, 0.01, 100)), logGA = Math.log(val(gA, 4, 0.01, 100));
    const ionD = E => donors * logistic((donor - E) / U - logGD);
    const ionA = E => acceptors * logistic((E - acceptor) / U - logGA);
    const residual = E => electrons(E) + ionA(E) - holeDensity(E) - ionD(E);
    const EF = !donors && !acceptors && (!degenerate || gap / U > 80) ? Ei :
      degenerate ? bracketedFermi(-2, gap + 2, residual) : bisect(-2, gap + 2, residual, 54);
    return { EF, Ei, Ec: gap, Ev: 0, EFminusEi: EF - Ei, EFminusEc: EF - gap,
      n: electrons(EF), p: holeDensity(EF), NdIon: ionD(EF), NaIon: ionA(EF), ni: intrinsic };
  }

  // Caughey–Thomas mu=muMin+(muL-muMin)/(1+(N/Nref)^a), muL~T^-s.
  // Bulk majority-carrier approximation, best near 250–450 K and 10^14–10^20 cm^-3.
  function mobility({ mat: id, T, Ntot, carrier } = {}) {
    const m = bulk(id), [mu300, minimum, ref, exponent, slope] = holes(carrier) ? m.muP : m.muN;
    const ratio = temp(T) / 300;
    const lattice = mu300 * ratio ** -slope;
    return minimum * ratio ** -0.5 + (lattice - minimum * ratio ** -0.5) /
      (1 + (density(Ntot) / (ref * ratio ** 2)) ** exponent);
  }

  // Caughey–Thomas field saturation, signed along E for both carrier selections.
  // Steady bulk drift (cm/s); excludes intervalley negative differential mobility.
  function vdrift({ mat: id, E, carrier, T, Ntot, mu } = {}) {
    const m = bulk(id), hole = holes(carrier), beta = hole ? 1 : 2;
    const sat = (hole ? m.vsatP : m.vsatN) * (temp(T) / 300) ** -0.5;
    const drift = val(mu, mobility({ mat: m, T, carrier, Ntot }), 0, 1e9) * volt(E);
    return drift / (1 + (Math.abs(drift) / sat) ** beta) ** (1 / beta);
  }

  // Einstein relation D=mu kT/q, cm²/s, for nondegenerate thermal carriers (Pierret).
  const D = (mu, T) => val(mu, 1417, 0, 1e9) * k * temp(T);

  // Sze & Ng ch. 1: net SRH, radiative and Auger rates (cm^-3 s^-1).
  // Single midgap-default trap (Et measured from Ei), low/moderate injection, constant lifetimes.
  function srh({ n, p, ni: intrinsic, taun, taup, Et, T } = {}) {
    const i = density(intrinsic, 9.65e9), ne = density(n, i), ph = density(p, i);
    if (!i && !ne && !ph) return 0;
    const e = volt(Et) / (k * temp(T));
    return (ne * ph - i * i) /
      (positive(taup, 1e-6) * (ne + i * exp(e)) + positive(taun, 1e-6) * (ph + i * exp(-e)));
  }

  // Band-to-band R=B(np-ni²), constant B (cm³/s) near room temperature.
  function radiative({ n, p, ni: intrinsic, B } = {}) {
    const i = density(intrinsic, 9.65e9);
    return val(B, 4.73e-15, 0, 1) * (density(n, i) * density(p, i) - i * i);
  }

  // Auger R=(Cn n+Cp p)(np-ni²), constant Cn/Cp (cm^6/s); excludes Coulomb enhancement.
  function auger({ n, p, ni: intrinsic, Cn, Cp } = {}) {
    const i = density(intrinsic, 9.65e9), ne = density(n, i), ph = density(p, i);
    return (val(Cn, 2.8e-31, 0, 1) * ne + val(Cp, 9.9e-32, 0, 1) * ph) * (ne * ph - i * i);
  }

  // Abrupt depletion approximation (Sze & Ng ch. 2), complete ionization.
  // From Poisson and charge neutrality: W²=2 eps (Vbi−Va)/q (1/Na+1/Nd).
  function junction({ mat: id, T, Na, Nd, Va } = {}) {
    const m = bulk(id), t = temp(T), a = doping(Na), d = doping(Nd), intrinsic = ni(m, t);
    const Vbi = clip(k * t * (Math.log(a) + Math.log(d) - 2 * Math.log(intrinsic)), 0, Eg(m, t));
    const drop = Math.max(0, Vbi - volt(Va));
    const W = Math.sqrt(2 * m.eps * drop / q * (1 / a + 1 / d));
    const sheet = W / (1 / a + 1 / d);
    return { Vbi, W, xp: sheet / a, xn: sheet / d, Emax: q * sheet / m.eps };
  }

  // Piecewise Poisson potential with exponential minority tails, low injection (Pierret).
  // V=0 at p bulk, E=-dV/dx; Ei=0 at p bulk, quasi-Fermi levels in eV.
  function pnProfile({ mat: id, T, Na, Nd, Va, V, npts, taun, taup } = {}) {
    const m = bulk(id), t = temp(T), U = k * t, a = doping(Na), d = doping(Nd);
    const bias = volt(Va, volt(V)), intrinsic = ni(m, t), gap = Eg(m, t);
    const j = junction({ mat: m, T: t, Na: a, Nd: d, Va: bias });
    const drop = Math.max(0, j.Vbi - bias), logNi = Math.log(intrinsic);
    const Ln = Math.sqrt(D(mobility({ mat: m, T: t, Ntot: a }), t) * positive(taun, 1e-8, 1));
    const Lp = Math.sqrt(D(mobility({ mat: m, T: t, Ntot: d, carrier: 'p' }), t) * positive(taup, 1e-8, 1));
    const split = clip(bias / U, -75, 75), edgeP = U * (logNi - Math.log(a));
    const edgeN = edgeP + U * split;
    const offset = gap / 2 + U / 2 * Math.log(Nc(m, t) / Nv(m, t));
    const result = { ...j, x: [], rho: [], E: [], V: [], Ec: [], Ev: [], Ei: [], EFn: [], EFp: [], n: [], p: [] };
    // Allocate a fixed share of samples to the SCR even when diffusion lengths dwarf its width.
    const count = points(npts), tail = Math.floor((count - 1) / 4);
    let xs;
    if (tail >= 2 && j.W > 0) {
      const inside = count - 2 * tail;
      const left = clip(Math.round(inside * j.xp / j.W), 2, inside - 2);
      const near = j.W * 1e-7;
      const offsets = linspace(0, 1, tail).map(t => t ** 3);
      xs = [
        ...offsets.slice().reverse().map(f => -j.xp - near - 3 * Ln * f),
        ...linspace(-j.xp, -j.xp * 1e-7, left),
        ...linspace(0, j.xn, inside - left),
        ...offsets.map(f => j.xn + near + 3 * Lp * f)
      ];
    } else {
      xs = linspace(-j.xp - Ln, j.xn + Lp, count);
    }
    for (const x of xs) {
      let rho = 0, E = 0, potential = 0, EFn = edgeN, EFp = edgeP;
      if (x < -j.xp) {
        const minorityRatio = Math.max(1e-32, 1 + expm1(split) * Math.exp((x + j.xp) / Ln));
        EFn = edgeP + U * Math.log(minorityRatio);
      } else if (x < 0) {
        rho = -q * a;
        E = rho * (x + j.xp) / m.eps;
        potential = -E * (x + j.xp) / 2;
      } else if (j.W > 0 && x <= j.xn) {
        rho = q * d;
        E = rho * (x - j.xn) / m.eps;
        potential = drop + E * (j.xn - x) / 2;
      } else {
        potential = drop;
        const minorityRatio = Math.max(1e-32, 1 + expm1(split) * Math.exp((j.xn - x) / Lp));
        EFp = edgeN - U * Math.log(minorityRatio);
      }
      const Ei = -potential;
      result.x.push(x); result.rho.push(rho); result.E.push(E); result.V.push(potential);
      result.Ec.push(Ei + offset); result.Ev.push(Ei + offset - gap); result.Ei.push(Ei);
      result.EFn.push(EFn); result.EFp.push(EFp);
      result.n.push(intrinsic * exp((EFn - Ei) / U)); result.p.push(intrinsic * exp((Ei - EFp) / U));
    }
    return result;
  }

  // Chynoweth alpha=A exp(-B/|E|) (cm^-1), local field, near 300 K.
  // Si uses Van Overstraeten–de Man's two hole branches; other fits are illustrative.
  function ionization(m, E, hole) {
    if (E <= 0) return 0;
    if (hole && m.id === 'si' && E >= 4e5) return 6.71e5 * exp(-1.693e6 / E);
    const [A, B] = hole ? m.alphaP : m.alphaN;
    return A * exp(-B / E);
  }

  const impact = { alpha: ({ mat: id, E, carrier } = {}) => ionization(bulk(id), Math.abs(volt(E)), holes(carrier)) };

  // Local-field avalanche condition: integral alpha_p exp(integral_x^W(alpha_n-alpha_p)) dx = 1.
  // Midpoint integration through a triangular abrupt-junction field (Sze & Ng ch. 2, Baliga).
  // The low-voltage Zener indicator flags overlap; BV remains the calculated avalanche voltage.
  function breakdown({ mat: id, Na, Nd } = {}) {
    const m = bulk(id), a = doping(Na, 1e19), d = doping(Nd);
    const { Vbi } = junction({ mat: m, Na: a, Nd: d });
    const fieldFactor = 2 * q / (m.eps * (1 / a + 1 / d));
    function integral(V) {
      const drop = Vbi + V;
      const peak = Math.sqrt(fieldFactor * drop);
      const width = 2 * drop / Math.max(peak, 1e-30);
      let exponent = 0, sum = 0;
      for (const [share, increasing] of [[a / (a + d), true], [d / (a + d), false]]) {
        const step = width * share / 32;
        for (let i = 0; i < 32; i++) {
          const fraction = (i + 0.5) / 32;
          const E = peak * (increasing ? fraction : 1 - fraction);
          const p = ionization(m, E, true), delta = (ionization(m, E, false) - p) * step;
          sum += p * step * exp(exponent + delta / 2);
          exponent += delta;
          if (sum >= 2) return sum;
        }
      }
      return sum;
    }
    const initial = m.Ecrit ** 2 / fieldFactor;
    let hi = Math.max(1, initial);
    while (hi < 1e9 && integral(hi) < 1) hi *= 2;
    const BV = integral(0) >= 1 ? 0 : bisect(0, hi, V => integral(V) - 1, 35);
    // Rough Si tunnelling field marker (about 1 MV/cm); no Zener current fit.
    const Vz = Math.max(0, (m.id === "si" ? 1e6 : 3 * m.Ecrit) ** 2 / fieldFactor - Vbi);
    const zener = Math.min(BV, Vz) < 4.5 * Eg(m, 300);
    return { BV, Vz, Emax: Math.sqrt(fieldFactor * (Vbi + BV)), zener, zenerDominated: zener };
  }

  // Shockley diffusion + midgap SCR exp(qV/2kT), smooth high-injection correction,
  // empirical reverse multiplication M=[1-(|V|/BV)^m]^-1. Sze & Ng ch. 2.
  // Rs is area-normalized (ohm cm²), J in A/cm². Avalanche knee capped for plotting.
  function diodeModel({ mat: id, Na, Nd, T, n_ideal, taus, taun, taup, J0, Js, Rs, BV, highInjection = true, breakdownExponent } = {}) {
    const m = bulk(id), t = temp(T), U = k * t, a = doping(Na), d = doping(Nd), i = ni(m, t);
    const mn = mobility({ mat: m, T: t, Ntot: a }), mp = mobility({ mat: m, T: t, Ntot: d, carrier: 'p' });
    const tauN = positive(taun, 1e-6), tauP = positive(taup, 1e-6);
    const saturation = val(J0, val(Js, q * i * i * (Math.sqrt(D(mn, t) / tauN) / a +
      Math.sqrt(D(mp, t) / tauP) / d), 0, 1e12), 0, 1e12);
    const scr = Number.isFinite(taus) && taus > 0 ? q * i * junction({ mat: m, T: t, Na: a, Nd: d }).W / (2 * positive(taus, 1e-6)) : 0;
    const ideality = val(n_ideal, 1, 0.5, 10), ld = Math.min(a, d);
    const resistance = val(Rs, 0, 0, 1e12), knee = val(BV, 0, 0, 1e9);
    const power = val(breakdownExponent, 3, 1, 10);
    function at(v) {
      const u = v / (ideality * U);
      const injection = highInjection ? 0.5 * softplus(u + 2 * Math.log(i / ld)) : 0;
      // Subtract the V=0 branch analytically to preserve the origin and small biases.
      const diffusion = saturation * (u > 30 ? exp(u - injection) * -Math.expm1(-u) : exp(-injection) * expm1(u));
      const J = diffusion + scr * expm1(v / (2 * U));
      const M = knee && v < 0 ? 1 / Math.max(1e-8, 1 - (-v / knee) ** power) : 1;
      return J * M;
    }
    return { at, resistance };
  }

  function diodeBias(model, V) {
    return model.resistance && V !== 0
      ? bisect(Math.min(0, V), Math.max(0, V), v => v + model.resistance * model.at(v) - V)
      : V;
  }

  function pnIV(options = {}) {
    const m = diodeModel(options), V = volt(options.V);
    return m.at(diodeBias(m, V));
  }

  // Cj=eps/W (depletion) and Cd=tau dJ_forward/dV (small-signal storage), F/cm².
  // Sze & Ng ch. 2. Cj is capped near forward flat band where the depletion model fails.
  function cj({ mat: id, T, Na, Nd, V } = {}) {
    const m = bulk(id), { Vbi } = junction({ mat: m, T, Na, Nd });
    const drop = Math.max(0.01, Vbi - volt(V));
    return Math.sqrt(q * m.eps / (2 * drop * (1 / doping(Na) + 1 / doping(Nd))));
  }

  function cdiff(options = {}) {
    const clean = { ...options, taus: 0, BV: 0 };
    const m = diodeModel(clean), V = volt(options.V), v = diodeBias(m, V);
    const dv = 1e-5;
    const slope = Math.max(0, (m.at(v + dv) - m.at(v - dv)) / (2 * dv));
    return positive(options.tau, 1e-6) * slope / (1 + m.resistance * slope);
  }

  // Schottky–Mott phiB=phiM−chi, image lowering sqrt(qE/4pi eps) and
  // Richardson thermionic emission J=J0 expm1(V/nU) (Sze & Ng ch. 3).
  // Bulk n-type, planar, thermionic regime; ignores pinning, tunnelling and series resistance.
  function schottky({ metalWF, phiB, mat: id, Nd, T, V, n, Astar } = {}) {
    const m = bulk(id), t = temp(T), U = k * t, v = volt(V), d = doping(Nd);
    const barrier = val(phiB, clip(volt(metalWF, m.chi + 0.7) - m.chi, 0, 10), 0, 10);
    const Vbi = Math.max(0, barrier - Math.max(0, U * Math.log(Nc(m, t) / d)));
    const drop = Math.max(0, Vbi - v), W = Math.sqrt(2 * m.eps * drop / (q * d));
    const Emax = q * d * W / m.eps, deltaPhi = Math.min(barrier, Math.sqrt(q * Emax / (4 * Math.PI * m.eps)));
    const prefactor = positive(Astar, m.richardson) * t * t;
    const J0 = prefactor * exp(-barrier / U), J0eff = prefactor * exp(-(barrier - deltaPhi) / U);
    return { phiB: barrier, phiEff: barrier - deltaPhi, deltaPhi, Vbi, W, Emax, J0, J0eff,
      J: J0eff * expm1(v / (U * val(n, 1, 0.5, 10))) };
  }

  const wave = Math.sqrt(2 * m0 * q) * 0.01 / hbar;
  const sinc = x => Math.abs(x) < 1e-4 ? 1 - x * x / 6 : Math.sin(x) / x;

  // Exact one-dimensional rectangular transmission with equal mass on both sides.
  // T=[1+V0² sin²(kd)/(4E(E−V0))]^-1, analytic continuation sinh below barrier.
  // Sze & Ng ch. 8 (tunnel devices); elastic coherent scattering.
  function rect({ V0, E, width, m } = {}) {
    const barrier = val(V0, 1, 0, 100), energy = val(E, 0.3, 0, 1000);
    const d = val(width, 1e-7, 0, 1e3), mass = val(m, 1, 1e-4, 100);
    if (!d || !barrier) return 1;
    if (!energy) return 0;
    const kd = wave * d * Math.sqrt(mass), z = kd * Math.sqrt(Math.abs(energy - barrier));
    const shape = energy >= barrier ? sinc(z) : z < 1e-4 ? 1 + z * z / 6
      : z < 300 ? Math.sinh(z) / z : exp(z - Math.LN2 - Math.log(z));
    return 1 / (1 + (barrier * kd * shape) ** 2 / (4 * energy));
  }

  // WKB T≈exp[-2 integral kappa dx] through a linear barrier (eV endpoints).
  // Smooth/deep barriers; above-barrier reflection and resonances are excluded.
  function wkb({ V0, E, width, m, V1, Eox } = {}) {
    const v0 = volt(V0, 1), energy = volt(E, 0.3), d = val(width, 1e-7, 0, 1e3);
    const a = v0 - energy, b = volt(V1, v0 - volt(Eox) * d) - energy;
    const sa = Math.sqrt(Math.max(0, a)), sb = Math.sqrt(Math.max(0, b));
    let integral = 0;
    if (a >= 0 && b >= 0 && sa + sb > 0) integral = (2 / 3) * (a + sa * sb + b) / (sa + sb);
    else if (sa || sb) integral = (2 / 3) * Math.max(sa, sb) ** 3 / Math.abs(a - b);
    return exp(-2 * wave * d * Math.sqrt(val(m, 1, 1e-4, 100)) * integral);
  }

  // Fowler–Nordheim triangular-barrier J = q^3 E²/(8πh phiJ) exp(-B sqrt(mox) phiB^1.5/E).
  // A/cm², Eox in V/cm, phiB in eV, mox/m0. Ideal field emission, Sze & Ng ch. 3.
  function fn({ Eox, phiB, mox } = {}) {
    const field = Math.abs(volt(Eox, 1e7)), phi = val(phiB, 3.1, 0.01, 30);
    const mass = val(mox, 0.5, 1e-4, 100);
    return field ? (q * q / (8 * Math.PI * h)) * field * field / phi *
      exp(-4 * wave * Math.sqrt(mass) * phi ** 1.5 / (3 * field)) : 0;
  }

  // MOS electrostatics, p-type body, uniformly doped and fully ionized. Numeric
  // epsOx accepts F/cm or a relative permittivity (a material ID also works).
  function mosBase({ mat: id, Na, tox, epsOx, Vfb, T } = {}) {
    const m = bulk(id), U = k * temp(T), a = doping(Na, 1e17), i = ni(m, T);
    const p0 = (a + Math.hypot(a, 2 * i)) / 2, n0 = i * (i / p0);
    const eps = typeof epsOx === 'string' ? mat(epsOx).eps
      : val(epsOx, 3.9, 1e-16, 1e4) * (epsOx > 0 && epsOx < 1e-8 ? 1 : eps0);
    return { U, p0, n0, eps: m.eps, gap: Eg(m, T), a,
      phiF: U * Math.log(p0 / i), Cox: eps / length(tox, 1e-6), Vfb: volt(Vfb, -0.8),
      offset: Eg(m, T) / 2 + U / 2 * Math.log(Nc(m, T) / Nv(m, T)) };
  }

  // exp(x)-1-x is second order around flat band; avoid subtracting near-equal terms.
  const exp2 = x => Math.abs(x) < 1e-3 ? x * x * (0.5 + x / 6 + x * x / 24)
    : Math.max(0, expm1(x) - x);
  function sheetCharge(b, psi) {
    const u = psi / b.U;
    return -Math.sign(psi) * Math.sqrt(2 * q * b.eps * b.U * (b.p0 * exp2(-u) + b.n0 * exp2(u)));
  }

  // First integral of Poisson–Boltzmann: Vg−Vfb=psis−Qs/Cox. Exact within
  // classical 1D Boltzmann assumptions. Pierret, Sze & Ng ch. 4; no traps/quantum charge.
  function solveSurface(b, Vg) {
    const drive = volt(Vg) - b.Vfb;
    return drive === 0 ? 0 : bisect(Math.min(drive, 0), Math.max(drive, 0),
      psi => psi - sheetCharge(b, psi) / b.Cox - drive, 52);
  }

  function surface(options = {}) {
    const b = mosBase(options), psis = solveSurface(b, options.Vg), Qs = sheetCharge(b, psis);
    // Majority-only sheet charge at the same surface potential gives a depletion proxy.
    const Qdep = psis > 0 ? -Math.sqrt(2 * q * b.eps * b.U * b.p0 * exp2(-psis / b.U)) : 0;
    const regime = psis < -1e-10 ? 'accumulation' : psis <= 1e-10 ? 'flatband'
      : psis < 2 * b.phiF ? 'depletion' : 'inversion';
    return { psis, Qs, Qdep, Qinv: psis > 0 ? Qs - Qdep : 0, regime, Cox: b.Cox, phiF: b.phiF };
  }

  // MOS Poisson profile into the semiconductor: dx=-eps dpsi/|Qs(psi)| in magnitude.
  // Log-spaced potentials resolve the sheet and the Debye tail. Classical 1D as above.
  function mosProfile(options = {}) {
    const b = mosBase(options), state = surface(options), count = points(options.npts);
    const psis = state.psis, debye = Math.sqrt(b.eps * b.U / (q * (b.p0 + b.n0)));
    const psi = linspace(0, 14, count).map(t => psis * Math.exp(-t));
    const x = [0];
    for (let j = 1; j < count; j++) {
      const mid = (psi[j - 1] + psi[j]) / 2;
      x.push(x[j - 1] + (psis === 0 ? 14 * debye / (count - 1)
        : b.eps * Math.abs(psi[j] - psi[j - 1]) / Math.max(1e-300, Math.abs(sheetCharge(b, mid)))));
    }
    const Ec = psi.map(v => b.offset - v), Ev = Ec.map(v => v - b.gap);
    return { ...state, x, psi, V: psi, Ec, Ev, Ei: psi.map(v => -v), EF: -b.phiF,
      E: psi.map(v => -sheetCharge(b, v) / b.eps),
      n: psi.map(v => b.n0 * exp(v / b.U)), p: psi.map(v => b.p0 * exp(-v / b.U)) };
  }

  // C=series(Cox,Cs). LF differentiates equilibrium Qs; HF uses the majority
  // response through depletion and the textbook maximum depletion width in inversion.
  // Quasistatic LF and frozen inversion HF limits (Sze & Ng ch. 4, Taur & Ning).
  function mosCV(options = {}) {
    const b = mosBase(options), psi = solveSurface(b, options.Vg), u = psi / b.U;
    const debyeCap = Math.sqrt(q * b.eps * (b.p0 + b.n0) / b.U);
    const Cdmax = Math.sqrt(q * b.eps * b.a / Math.max(4 * b.phiF, 1e-12));
    let Cs = debyeCap;
    if (options.hf && psi >= 2 * b.phiF) Cs = Cdmax;
    else if (Math.abs(u) > 1e-7) {
      if (options.hf && psi > 0) {
        Cs = Math.max(Cdmax, Math.sqrt(q * b.eps * b.p0 / (2 * b.U)) * (-expm1(-u)) / Math.sqrt(exp2(-u)));
      } else {
        Cs = q * b.eps * Math.abs(b.n0 * expm1(u) - b.p0 * expm1(-u)) / Math.abs(sheetCharge(b, psi));
      }
    }
    return b.Cox * Cs / (b.Cox + Cs);
  }

  // Long-channel threshold Vfb+2phiF+sqrt(2q eps Na (2phiF+Vsb))/Cox−Qox/Cox.
  // Depletion approximation, reverse substrate bias, classical bulk MOS (Taur & Ning).
  function vt(options = {}) {
    const b = mosBase(options), bias = val(options.Vsb, 0, 0, 1e4), Qox = val(options.Qox, 0, -1, 1);
    return b.Vfb + 2 * b.phiF + (Math.sqrt(2 * q * b.eps * b.a * (2 * b.phiF + bias)) - Qox) / b.Cox;
  }

  // EKV-like symmetric softplus charge interpolation, square law when long,
  // velocity limiting at Q/Cox ~ 2Lvsat/mu, plus CLM/DIBL/body effect.
  // Taur & Ning (long-channel and scaling); static teaching model, no terminal charges.
  function fetModel(options) {
    const { type, mat: id, T, L, W, mu, Vt, Vbs, lambda, vsat, dibl, ss } = options;
    const sign = holes(type) ? -1 : 1, m = bulk(id), b = mosBase(options);
    const channel = length(L, 1e-4), width = length(W, 1e-3);
    const mobilityValue = val(mu, sign === 1 ? 450 : 180, 0, 1e8);
    const threshold = Number.isFinite(Vt) ? (sign === 1 ? volt(Vt) : Math.abs(volt(Vt)))
      : vt({ ...options, Vsb: 0 });
    const substrate = Math.max(0, -sign * volt(Vbs));
    const gamma = Math.sqrt(2 * q * m.eps * b.a) / b.Cox;
    const zeroDrainVt = threshold + gamma * (Math.sqrt(2 * b.phiF + substrate) - Math.sqrt(2 * b.phiF));
    let swing = val(ss, 1.3 * b.U * Math.LN10, 0.001, 1000);
    if (swing >= 1) swing /= 1000; // Accept either V/dec or conventional mV/dec.
    const u = swing / Math.LN10;
    const sat = val(vsat, sign === 1 ? m.vsatN : m.vsatP, 1, 1e20);
    const velocity = mobilityValue / (2 * channel * sat);
    const beta = mobilityValue * b.Cox * width / channel;
    const clm = val(lambda, 0.035, 0, 10), eta = val(dibl, 0, 0, 2);
    return function current(Vgs, Vds) {
      let gate = sign * Vgs, drain = sign * Vds;
      const direction = drain < 0 ? -1 : 1;
      if (direction < 0) { gate -= drain; drain = -drain; }
      const ov = gate - zeroDrainVt + eta * drain;
      const f = 2 * u * softplus(ov / (2 * u)), r = 2 * u * softplus((ov - drain) / (2 * u));
      return sign * direction * beta / 2 * (f - r) * (f + r) * (1 + clm * drain) /
        (1 + velocity * (f + r));
    };
  }

  const fetID = (options = {}) => fetModel(options)(volt(options.Vgs), volt(options.Vds));

  // Natural-length roll-off scale proportional to exp(-L/(2 lambda)).
  // Bulk planar depletion/charge sharing proxy; no 2D electrostatic field solution (Taur & Ning).
  function scl({ mat: id, L, tox, xj, Na, Vds } = {}) {
    const m = bulk(id), a = doping(Na, 1e17), t = length(tox, 1e-6), channel = length(L, 1e-5);
    const junctionDepth = length(xj, 5e-6), bias = Math.max(0, volt(Vds));
    const phi = k * 300 * Math.max(0, Math.log(a / ni(m)));
    const xdep = Math.sqrt(4 * m.eps * phi / (q * a));
    const lambda = Math.sqrt(m.epsr / 3.9 * t * Math.max(xdep, junctionDepth));
    const coupling = exp(-channel / (2 * lambda)), rolloff = -2 * phi * coupling;
    return { lambda, xdep, rolloff, dibl: coupling, dVt: rolloff - bias * coupling };
  }

  // Gummel–Poon-lite: two Ebers–Moll junctions, Early multiplier and
  // high-injection base charge qB=(1+sqrt(1+4If/IKF))/2 (Sze & Ng ch. 5).
  // Constant temperature, no avalanche or self-heating. Currents in A.
  function bjtIC({ IS, BF, BR, VAF, IKF, Vbe, Vbc, Vce, T, ISE, NE } = {}) {
    const U = k * temp(T), s = positive(IS, 1e-15, 1e10), f = positive(BF, 100), r = positive(BR, 1);
    const be = volt(Vbe), bc = volt(Vbc, be - volt(Vce, 5)), ce = be - bc;
    const forward = s * expm1(be / U), reverse = s * expm1(bc / U);
    const ideality = val(NE, 2, 1, 4), leakage = val(ISE, s / f * 40, 0, 1e10);
    const baseCharge = (1 + Math.sqrt(1 + 4 * Math.max(0, forward) / positive(IKF, 0.1))) / 2;
    const IbR = reverse / r;
    const Ib = forward / f + IbR + leakage * expm1(be / (ideality * U));
    const Ic = (forward - reverse) / baseCharge * Math.max(0, 1 + ce / positive(VAF, 100)) - IbR;
    const beta = Ib === 0 ? 0 : Ic / Ib;
    return { Ic, Ib, Ie: Ic + Ib, beta: Number.isFinite(beta) ? beta : 0 };
  }

  // Static complementary inverter: signed drain currents sum to zero (Taur & Ning).
  // Ideal voltage source and unloaded output, common source/body at each rail.
  function vtc({ Vdd, nmos = {}, pmos = {}, npts } = {}) {
    const supply = val(Vdd, 1.2, 0, 1e3);
    const n = fetModel({ Vt: 0.35, ...nmos, type: 'n' });
    const p = fetModel({ Vt: 0.35, mu: 450, vsat: bulk(pmos?.mat).vsatN, ...pmos, type: 'p' });
    const balance = (input, output) => n(input, output) + p(input - supply, output - supply);
    const solve = input => bisect(0, supply, output => balance(input, output), 32);
    const Vin = linspace(0, supply, points(npts, 101)), Vout = Vin.map(solve);
    const VM = supply ? bisect(0, supply, input => balance(input, input), 38) : 0;
    const dv = supply * 1e-4;
    const gain = dv ? (solve(clip(VM + dv, 0, supply)) - solve(clip(VM - dv, 0, supply))) / (2 * dv) : 0;
    return { Vin, Vout, VM, gain };
  }

  // Illuminated single-diode cell: J=Jph−J0 expm1((V+JRs)/nU)−(V+JRs)/Rsh.
  // A/cm², area-normalized Rs/Rsh. Uniform steady light (Sze & Ng photovoltaic chapter).
  function solarModel({ Jsc, J0, n, Rs, Rsh, T } = {}) {
    const light = val(Jsc, 0.04, 0, 1e8), sat = positive(J0, 1e-12, 1e8);
    const U = k * temp(T) * val(n, 1, 0.5, 10);
    const series = val(Rs, 0, 0, 1e12), shunt = positive(Rsh, 1e30, 1e30);
    const internal = v => light - sat * expm1(v / U) - v / shunt;
    function at(V) {
      if (!series) return internal(V);
      // At internal voltage 0 and at terminal voltage V+Rs*Jph the residual brackets the root.
      const target = V + series * light;
      const v = bisect(Math.min(0, target), Math.max(0, target),
        junctionV => junctionV - V - series * internal(junctionV), 54);
      return internal(v);
    }
    const idealVoc = U * Math.log1p(light / sat);
    return { at, Voc: idealVoc ? bisect(0, idealVoc, v => -internal(v)) : 0 };
  }

  const solarIV = (options = {}) => solarModel(options).at(volt(options.V));

  // Maximum-power point of the single-diode curve. Pin in W/cm²; FF and eta are fractions.
  function solarMetrics(options = {}) {
    const { at, Voc } = solarModel(options), Jsc = at(0);
    let a = 0, b = Voc;
    for (let i = 0; i < 42; i++) {
      const x = (2 * a + b) / 3, y = (a + 2 * b) / 3;
      if (x * at(x) < y * at(y)) a = x;
      else b = y;
    }
    const Vmp = (a + b) / 2, Jmp = at(Vmp), Pmax = Math.max(0, Vmp * Jmp);
    return { Voc, Jsc, Vmp, Jmp, Pmax, FF: Voc * Jsc > 0 ? clip(Pmax / (Voc * Jsc), 0, 1) : 0,
      eta: Pmax / positive(options.Pin, 0.1) };
  }

  // Green, Sol. Energy Mater. Sol. Cells 92 (2008), Table 1.
  // DOI 10.1016/j.solmat.2008.06.009. Intrinsic Si at 300 K, alpha in cm^-1,
  // sampled every 10 nm from 250 to 1450 nm (vacuum wavelength).
  const siAlpha300K = [
    1.84e+6, 1.97e+6, 2.18e+6, 2.37e+6, 2.29e+6, 1.77e+6, 1.46e+6, 1.3e+6, 1.18e+6, 1.1e+6,
    1.06e+6, 1.04e+6, 7.37e+5, 3.13e+5, 1.43e+5, 93000, 69500, 52700, 40200, 30700,
    24100, 19500, 16600, 14400, 12600, 11100, 9700, 8800, 7850, 7050,
    6390, 5780, 5320, 4880, 4490, 4175, 3800, 3520, 3280, 3030,
    2790, 2570, 2390, 2200, 2040, 1890, 1780, 1680, 1540, 1420,
    1310, 1190, 1100, 1030, 928, 850, 775, 707, 647, 590,
    534, 479, 431, 383, 343, 303, 271, 240, 209, 183,
    156, 134, 113, 96, 79, 64, 51.1, 39.9, 30.2, 22.6,
    16.3, 11.1, 8, 6.2, 4.7, 3.5, 2.7, 2, 1.5, 1,
    0.68, 0.42, 0.22, 0.065, 0.036, 0.022, 0.013, 0.0082, 0.0047, 0.0024,
    0.001, 3.6e-4, 2e-4, 1.2e-4, 7.1e-5, 4.5e-5, 2.7e-5, 1.6e-5, 8e-6, 3.5e-6,
    1.7e-6, 9.5e-7, 6e-7, 3.8e-7, 2.3e-7, 1.4e-7, 8.5e-8, 5e-8, 2.5e-8, 1.8e-8,
    1.2e-8,
  ];
  function alphaSilicon(lambda) {
    const position = Math.max(0, (lambda - 250) / 10);
    const index = Math.min(Math.floor(position), siAlpha300K.length - 2);
    const low = siAlpha300K[index], high = siAlpha300K[index + 1];
    // Interpolate in log(alpha). Below the table hold its first value; above
    // its last point continue the vanishing tail using the last interval slope.
    return low * (high / low) ** (position - index);
  }

  // Bulk 300 K absorption in cm^-1. Other materials use representative near-edge
  // models with direct or phonon-assisted thresholds (Sze & Ng ch. 13).
  function alphaOptical(id, lambda_nm) {
    const m = bulk(id), lambda = val(lambda_nm, 850, 1, 1e7);
    if (m.id === 'si') return alphaSilicon(lambda);
    const photon = C.hc / lambda, excess = photon - Eg(m);
    if (m.direct) {
      const coefficient = { gaas: 2.8e4, gan: 1e5, inp: 3.8e4 }[m.id];
      return Math.min(2e6, coefficient * Math.sqrt(Math.max(0, excess)));
    }
    const phonon = m.id === 'ge' ? 0.030 : 0.10;
    const occupation = 1 / expm1(phonon / (k * 300));
    const indirect = 3.5e3 * (occupation * Math.max(0, excess + phonon) ** 2 +
      (occupation + 1) * Math.max(0, excess - phonon) ** 2);
    const directOnset = m.id === 'ge' ? 3e4 * Math.sqrt(Math.max(0, photon - 0.80)) : 0;
    return Math.min(2e6, indirect + directOnset);
  }

  // LED linear L–I, P=(h nu/q) eta_ext I. W, for constant external QE; no droop.
  // Sze & Ng ch. 12 (LED and laser fundamentals).
  function ledLI({ I, eta, etaExt, lambda_nm } = {}) {
    const efficiency = val(etaExt, val(eta, 0.25, 0, 1), 0, 1);
    return val(I, 0.02, 0, 1e6) * efficiency * C.hc / val(lambda_nm, 630, 1, 1e7);
  }

  // Laser L–I above threshold, P = slope (I−Ith), constant W/A.
  // Below threshold optionally displays linear spontaneous emission; no gain compression.
  function laserLI({ I, Ith, slope, eta, lambda_nm, spontaneous } = {}) {
    const current = val(I, 0.05, 0, 1e6), threshold = val(Ith, 0.025, 0, 1e6);
    const slopeEff = val(slope, val(eta, 0.35, 0, 1) * C.hc / val(lambda_nm, 850, 1, 1e7), 0, 1e6);
    return val(spontaneous, 0, 0, 1e3) * Math.min(current, threshold) + slopeEff * Math.max(0, current - threshold);
  }

  // Kronig–Penney: half trace of the one-cell transfer matrix = cos(ka).
  // Width b is the barrier *inside* period a. Equal mass, 1D square periodic potential,
  // first four bands in the reduced zone, textbook Bloch limit (Pierret).
  function kp({ V0, a, b, m, npts } = {}) {
    const barrier = val(V0, 4, 0, 100), period = val(a, 5e-8, 1e-10, 1e-4);
    const width = val(b, period * 0.25, 0, period), mass = val(m, 1, 0.005, 100);
    const unit = 1 / (wave * wave * mass * period * period), depth = barrier / unit, f = width / period;
    // Scale the discriminant by exp(-z) below the barrier; also scale cos(ka) when solving.
    function residual(e, target) {
      const u = Math.sqrt(e), delta = e - depth, z = Math.sqrt(Math.abs(delta)) * f;
      const cosWell = Math.cos(u * (1 - f)), term = (depth / 2 - e) * (1 - f) * f * sinc(u * (1 - f));
      if (delta >= 0) return cosWell * Math.cos(z) + term * sinc(z) - target;
      const scale = Math.exp(-z), decay = scale * scale;
      const sinhc = z < 1e-5 ? scale * (1 + z * z / 6) : -Math.expm1(-2 * z) / (2 * z);
      return cosWell * (1 + decay) / 2 + term * sinhc - target * scale;
    }

    const bands = [], gaps = [], sampleCount = Math.max(3, Math.floor(points(npts) / 4));
    if (!barrier || !width || width === period) {
      const k = linspace(-Math.PI / period, Math.PI / period, sampleCount);
      for (let j = 0; j < 4; j++) {
        const E = k.map(v => (j % 2 ? (j + 1) * Math.PI - Math.abs(v * period)
          : j * Math.PI + Math.abs(v * period)) ** 2 * unit + (width === period ? barrier : 0));
        const shift = width === period ? barrier : 0;
        bands.push({ k: k.slice(), E, min: (j * Math.PI) ** 2 * unit + shift,
          max: ((j + 1) * Math.PI) ** 2 * unit + shift });
      }
    } else {
      const centers = [], limit = depth + (4.5 * Math.PI) ** 2;
      // Step uniformly in well wavevector: the phase changes slowly even at high energy.
      const topPhase = Math.sqrt(limit), steps = Math.ceil(topPhase / 0.08);
      let previous = 0, value = residual(0, 0);
      for (let step = 1; step <= steps && centers.length < 5; step++) {
        const next = (topPhase * step / steps) ** 2, nextValue = residual(next, 0);
        if (Math.sign(value) !== Math.sign(nextValue)) {
          const sign = value > 0 ? -1 : 1;
          centers.push(bisect(previous, next, e => sign * residual(e, 0), 44));
        }
        previous = next;
        value = nextValue;
      }
      // Find the extremum between adjacent centers so even narrow gaps get a bracket.
      const boundaries = [0];
      for (let j = 0; j + 1 < centers.length; j++) {
        let lo = centers[j], hi = centers[j + 1];
        const sign = j % 2 ? 1 : -1;
        for (let iteration = 0; iteration < 40; iteration++) {
          const left = (2 * lo + hi) / 3, right = (lo + 2 * hi) / 3;
          if (sign * residual(left, sign) < sign * residual(right, sign)) lo = left;
          else hi = right;
        }
        boundaries.push((lo + hi) / 2);
      }
      boundaries.push(limit);
      const k = linspace(-Math.PI / period, Math.PI / period, sampleCount);
      for (let j = 0; j < Math.min(4, centers.length); j++) {
        const sign = j % 2 ? 1 : -1;
        const lo = boundaries[j], hi = boundaries[j + 1];
        const energy = target => unit * bisect(lo, hi, e => sign * residual(e, target), 38);
        const E = Array(sampleCount);
        for (let i = 0; i < Math.ceil(sampleCount / 2); i++) {
          E[i] = E[sampleCount - 1 - i] = energy(Math.cos(k[i] * period));
        }
        bands.push({ k: k.slice(), E, min: energy(-sign), max: energy(sign) });
      }
    }
    for (let j = 1; j < bands.length; j++) {
      if (bands[j].min > bands[j - 1].max) gaps.push({ lo: bands[j - 1].max, hi: bands[j].min });
    }
    return { bands, gaps, k: bands.flatMap(band => band.k), E: bands.flatMap(band => band.E), zoneEdge: Math.PI / period };
  }

  // Single-carrier Hall: RH=sign/(qn) cm³/C; Vh=RH I B / t with T -> SI factor 1e-4.
  // Uniform slab, Hall factor 1, low field (Pierret).
  function hall({ I, B, t, n, type } = {}) {
    const RH = (holes(type) ? 1 : -1) / (q * doping(n));
    return { RH, Vh: 1e-4 * RH * volt(I, 1e-3) * volt(B, 0.5) / length(t, 1e-3) };
  }

  // Round-one bulk physics; all new sampling grids are capped at 400 points.
  const KE = hbar * hbar / (2 * m0 * q) * 1e18;  // eV nm²
  const Rgas = C.kJ * 6.02214076e23;
  const thermal = T => val(T, 300, 0.01, 1500);
  const mass = (m, fallback = 0.26) => val(m, fallback, 0.001, 100);
  const nm = (x, fallback) => val(x, fallback, 0.001, 1e6);
  const eps = (er, fallback = 11.7) => val(er, fallback, 1, 1e4);
  const isGrid = value => Array.isArray(value) || (ArrayBuffer.isView(value) && typeof value.slice === 'function');
  const grid = (input, start, end, count = 121) => isGrid(input) ?
    Array.from(input.slice(0, 400), x => volt(x)) : linspace(start, end, count);
  const nmLattice = Object.freeze({ si: 0.5431, ge: 0.5658, gaas: 0.5653, alas: 0.5661, inp: 0.5869,
    gap: 0.5451, inas: 0.6058, gan: 0.3189, sic4h: 0.3073 });

  // Bragg and kinematic structure factors F=Σ f_j exp(2πi h·r_j), Cullity & Stock ch. 3–4.
  // Ideal cubic powder, conventional cell, low-q f≈Z; no thermal or instrument intensity corrections.
  function xrdPeaks({ structure = 'diamond', a_nm, lambda_nm, maxHKL, mat: id, fA, fB } = {}) {
    const key = typeof id === 'string' && Object.hasOwn(nmLattice, id) ? id : structure === 'zincblende' ? 'gaas' : 'si';
    const a = nm(a_nm, nmLattice[key]), lambda = nm(lambda_nm, 0.15406);
    const max = Math.round(val(maxHKL, 4, 1, 10));
    const atomic = { si: [14, 14], ge: [32, 32], gaas: [31, 33], alas: [13, 33], inp: [49, 15] };
    const [za, zb] = atomic[key] || (structure === 'zincblende' ? atomic.gaas : atomic.si);
    const f1 = val(fA, za, 0, 120), f2 = structure === 'diamond' ? f1 : val(fB, zb, 0, 120);
    const fcc = ['diamond', 'zincblende', 'fcc'].includes(structure);
    const basis = structure === 'diamond' || structure === 'zincblende';
    const peaks = [];
    for (let h = 1; h <= max; h++) for (let k = 0; k <= h; k++) for (let l = 0; l <= k; l++) {
      const d_nm = a / Math.hypot(h, k, l), sin = lambda / (2 * d_nm);
      if (sin > 1) continue;
      const sum = h + k + l;
      let F2 = f1 * f1;
      if (fcc) F2 *= h % 2 === k % 2 && k % 2 === l % 2 ? 16 : 0;
      if (structure === 'bcc') F2 *= sum % 2 ? 0 : 4;
      if (basis && F2) F2 = 16 * (sum % 2 ? f1 * f1 + f2 * f2 : (f1 + (sum % 4 ? -f2 : f2)) ** 2);
      const mult = (h === l ? 1 : h === k || k === l ? 3 : 6) * (l ? 8 : k ? 4 : 2);
      peaks.push({ hkl: [h, k, l], d_nm, twoTheta_deg: 2 * Math.asin(sin) * 180 / Math.PI, F2, mult });
    }
    return peaks.sort((a, b) => a.twoTheta_deg - b.twoTheta_deg);
  }

  // Kittel, diatomic harmonic chain with nearest-neighbor springs and repeat spacing a.
  // ω²=C(1/M₁+1/M₂)±sqrt([C(1/M₁+1/M₂)]²−4C²sin²(ka/2)/(M₁M₂)).
  function phononChain({ M1_amu, M2_amu, C_Nm, a_nm, npts } = {}) {
    const amu = 1.66053906660e-27;
    const m1 = val(M1_amu, 28.085, 0.001, 500) * amu, m2 = val(M2_amu, 28.085, 0.001, 500) * amu;
    const spring = val(C_Nm, 50, 0, 1e6), a = nm(a_nm, nmLattice.si);
    const s = spring * (1 / m1 + 1 / m2), contrast = 1 / m1 - 1 / m2, pair = 2 / Math.sqrt(m1 * m2);
    const scale = 1e-12 / (2 * Math.PI);
    const k = linspace(-1, 1, points(npts, 121)), ac = [], op = [];
    for (const x of k) {
      const phase = Math.PI * x / 2, product = (spring * pair * Math.sin(phase)) ** 2;
      const upper = s + spring * Math.hypot(contrast, pair * Math.cos(phase));
      ac.push(Math.sqrt(upper ? product / upper : 0) * scale);
      op.push(Math.sqrt(upper) * scale);
    }
    return { k, ac, op, gap: [ac[0], op[0]], vs: a * 1e-9 * Math.sqrt(spring / (2 * (m1 + m2))) };
  }

  // Debye (linear acoustic continuum) and Einstein (single-frequency oscillators), Kittel.
  // Cv/(3R)=3/x_D³ ∫ t⁴ e^-t/(1−e^-t)² dt; Einstein Cv/(3R)=x² e^-x/(1−e^-x)².
  function heatCapacity(T, theta, debye) {
    const x = theta / thermal(T);
    const mode = z => z < 1e-5 ? 1 - z * z / 12 : z * z * Math.exp(-z) / Math.expm1(-z) ** 2;
    let ratio = mode(x);
    if (debye) {
      const top = Math.min(x, 40), step = top / 96;
      let sum = top * top * mode(top);
      for (let i = 1; i < 96; i++) {
        const u = i * step;
        sum += (i % 2 ? 4 : 2) * u * u * mode(u);
      }
      ratio = Math.min(1, sum * step / x ** 3);
    }
    return { Cv: 3 * Rgas * ratio, Cv_dulong: 3 * Rgas, ratio };
  }
  const debye = ({ T, thetaD } = {}) => heatCapacity(T, val(thetaD, 645, 0.01, 1e5), true);
  const einstein = ({ T, thetaE } = {}) => heatCapacity(T, val(thetaE, 645, 0.01, 1e5), false);

  // Cyclic complex Hermitian Jacobi. Hpq=|Hpq|e^iφ and U=[[c,s e^iφ],[-s e^-iφ,c]].
  // Work in the lower and upper triangles together; a null imaginary matrix gives real Jacobi.
  function eigenvalues(re, im, size) {
    const tolerance2 = im ? 1e-22 : 1e-17;
    for (let sweep = 0; sweep < 18; sweep++) {
      let active = false;
      for (let p = 0; p < size - 1; p++) for (let q = p + 1; q < size; q++) {
        const pp = p * (size + 1), qq = q * (size + 1), pq = p * size + q;
        const real = re[pq], imag = im ? im[pq] : 0;
        const mag2 = real * real + imag * imag;
        if (mag2 < tolerance2) continue;
        active = true;
        const mag = Math.sqrt(mag2), diff = (re[qq] - re[pp]) / (2 * mag);
        const t = (diff < 0 ? -1 : 1) / (Math.abs(diff) + Math.sqrt(1 + diff * diff));
        const c = 1 / Math.sqrt(1 + t * t), sr = c * t * real / mag, si = c * t * imag / mag;
        re[pp] -= t * mag;
        re[qq] += t * mag;
        re[pq] = re[q * size + p] = 0;
        if (im) im[pq] = im[q * size + p] = 0;
        for (let k = 0; k < size; k++) {
          if (k === p || k === q) continue;
          const kp = k * size + p, kq = k * size + q;
          const a = re[kp], b = re[kq], ai = im ? im[kp] : 0, bi = im ? im[kq] : 0;
          re[kp] = re[p * size + k] = c * a - sr * b - si * bi;
          re[kq] = re[q * size + k] = c * b + sr * a - si * ai;
          if (im) {
            im[kp] = c * ai - sr * bi + si * b;
            im[kq] = c * bi + sr * ai + si * a;
            im[p * size + k] = -im[kp];
            im[q * size + k] = -im[kq];
          }
        }
      }
      if (!active) break;
    }
    return Array.from({ length: size }, (_, i) => re[i * (size + 1)]).sort((a, b) => a - b);
  }

  // Kittel, H_GG'=ħ²(k+G)²/2m+V_(G−G'). Real cosine potential, 11 plane waves.
  // Five visible low bands; indirect gaps between adjacent band extrema on the sampled first zone.
  function nfe({ a_nm, VG_eV = [0.25, 0.10, 0.05], npts } = {}) {
    const unit = KE * (Math.PI / nm(a_nm, nmLattice.si)) ** 2;
    const potential = [0, ...Array.from({ length: 3 }, (_, i) => volt(VG_eV?.[i]))];
    const k = linspace(-1, 1, points(npts, 121)), bands = Array.from({ length: 5 }, () => Array(k.length));
    const matrix = new Float64Array(121), couplings = new Float64Array(121);
    for (let u = 0; u < 11; u++) for (let v = Math.max(0, u - 3); v < Math.min(11, u + 4); v++) {
      couplings[u * 11 + v] = potential[Math.abs(u - v)];
    }
    for (let i = 0; i < Math.ceil(k.length / 2); i++) {
      matrix.set(couplings);
      for (let u = 0; u < 11; u++) matrix[u * 12] = unit * (k[i] + 2 * (u - 5)) ** 2;
      const E = eigenvalues(matrix, null, 11);
      for (let j = 0; j < bands.length; j++) bands[j][i] = bands[j][k.length - 1 - i] = E[j];
    }
    return { k, bands, gaps: bandGaps(bands) };
  }

  function bandGaps(bands) {
    const gaps = [];
    for (let i = 1; i < bands.length; i++) {
      const lo = Math.max(...bands[i - 1]), hi = Math.min(...bands[i]);
      if (hi > lo + 1e-10) gaps.push({ lo, hi, width: hi - lo });
    }
    return gaps;
  }

  // Kittel/Bloch and Su–Schrieffer–Heeger: one cosine band or staggered two-site cell.
  // Equal hoppings (t2=t) give zone-edge splitting 2|delta|; dimerization adds 2|t−t2| in quadrature.
  function tb1d({ E0, t, t2, a_nm, npts, basis = 1, delta } = {}) {
    const onsite = volt(E0), hopping = volt(t, 1), d = volt(delta);
    const k = linspace(-1, 1, points(npts, 121)), k_nm = k.map(x => Math.PI * x / nm(a_nm, nmLattice.si));
    let bands;
    if (basis === 2) {
      const inter = volt(t2, hopping);
      const split = k.map(x => Math.hypot(d, hopping + inter * Math.cos(Math.PI * x), inter * Math.sin(Math.PI * x)));
      bands = [split.map(x => onsite - x), split.map(x => onsite + x)];
    } else {
      bands = [k.map(x => onsite - 2 * hopping * Math.cos(Math.PI * x) - 2 * volt(t2) * Math.cos(2 * Math.PI * x))];
    }
    return { k, k_nm, bands, gaps: bandGaps(bands) };
  }

  // Vogl, Hjalmarson & Dow, JPCS 44, 365 (1983), Table 1 and Eq. 6–8, spinless nearest neighbors.
  // Columns: Esa Epa Esc Epc Es*a Es*c Vss Vxx Vxy Vsa,pc Vsc,pa Vs*a,pc Vpa,s*c.
  const vogl = Object.freeze({
    si: [-4.2, 1.715, -4.2, 1.715, 6.685, 6.685, -8.3, 1.715, 4.575, 5.7292, 5.7292, 5.3749, 5.3749],
    ge: [-5.88, 1.61, -5.88, 1.61, 6.39, 6.39, -6.78, 1.61, 4.9, 5.4649, 5.4649, 5.2191, 5.2191],
    gaas: [-8.3431, 1.0414, -2.6569, 3.6686, 8.5914, 6.7386, -6.4513, 1.9546, 5.0779, 4.48, 5.7839, 4.8422, 4.8077],
    alas: [-7.5273, 0.9833, -1.1627, 3.5867, 7.4833, 6.7267, -6.6642, 1.878, 4.2919, 5.1106, 5.4965, 4.5216, 4.995],
    inp: [-8.5274, 0.8735, -1.4826, 4.0465, 8.2635, 7.0665, -5.3614, 1.8801, 4.2324, 2.2265, 5.5825, 3.4623, 4.4814]
  });
  const specialK = { L: [0.5, 0.5, 0.5], G: [0, 0, 0], X: [1, 0, 0], U: [1, 0.25, 0.25], K: [0.75, 0.75, 0],
    W: [1, 0.5, 0] };
  const kLabel = symbol => symbol === 'G' ? 'Γ' : symbol;
  const mixK = (a, b, u) => a.map((x, j) => x + (b[j] - x) * u);
  const kDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function voglEigen([esa, epa, esc, epc, essa, essc, ss, xx, xy, sapc, scpa, ssapc, passc], vec, re, im) {
    const [x, y, z] = vec.map(u => u * Math.PI / 2);
    const cx = Math.cos(x), cy = Math.cos(y), cz = Math.cos(z);
    const sx = Math.sin(x), sy = Math.sin(y), sz = Math.sin(z);
    const gr = [cx * cy * cz, -cx * sy * sz, -sx * cy * sz, -sx * sy * cz];
    const gi = [-sx * sy * sz, sx * cy * cz, cx * sy * cz, cx * cy * sz];
    re.fill(0);
    im.fill(0);
    const onsite = [esa, epa, epa, epa, essa, esc, epc, epc, epc, essc];
    for (let i = 0; i < 10; i++) re[i * 11] = onsite[i];
    function pair(a, c, v, g) {
      const col = 5 + c;
      re[a * 10 + col] = re[col * 10 + a] = gr[g] * v;
      im[a * 10 + col] = gi[g] * v;
      im[col * 10 + a] = -im[a * 10 + col];
    }
    pair(0, 0, ss, 0);
    for (let i = 1; i < 4; i++) {
      pair(0, i, sapc, i);
      pair(i, 0, -scpa, i);
      pair(4, i, ssapc, i);
      pair(i, 4, -passc, i);
      for (let j = 1; j < 4; j++) pair(i, j, i === j ? xx : xy, i === j ? 0 : 6 - i - j);
    }
    return eigenvalues(re, im, 10);
  }

  function sp3s({ mat: id, path = 'L-G-X-U,K-G', npts } = {}) {
    const material = mat(id).id;
    const key = id === 'alas' || id?.id === 'alas' ? 'alas' : Object.hasOwn(vogl, material) ? material : 'si';
    const params = vogl[key], groups = typeof path === 'string' ? path.toUpperCase().replace(/Γ/g, 'G')
      .split(',').map(part => (part.match(/[LGXUKW]/g) || []).filter((symbol, i, list) => symbol !== list[i - 1]))
      .filter(part => part.length > 1).slice(0, 4) : [];
    if (!groups.length) groups.push(['L', 'G', 'X', 'U'], ['K', 'G']);
    const segments = groups.flatMap(group => group.slice(1, 21).map((end, i) => {
      const start = group[i], a = specialK[start], b = specialK[end];
      return { start, end, a, b, distance: kDist(a, b), first: i === 0 };
    })).filter(part => part.distance > 0);
    if (!segments.length) return sp3s({ mat: id, npts });
    const budget = Math.max(segments.length + groups.length, points(npts, 120));
    const stepBudget = budget - segments.length - segments.filter(s => s.first).length;
    const total = segments.reduce((sum, part) => sum + part.distance, 0);
    const re = new Float64Array(100), im = new Float64Array(100);
    const solve = k => voglEigen(params, k, re, im);
    const arc = [], ticks = [], bands = Array.from({ length: 10 }, () => []), breaks = [];
    let s = 0, used = 0, fractional = 0, Ev = solve(specialK.G)[3], Ec = 1e9, vbmK = specialK.G, cbm;
    for (const part of segments) {
      const label = kLabel(part.start), endLabel = kLabel(part.end);
      if (!ticks.length) ticks.push({ s, label });
      else if (part.first) {
        ticks.at(-1).label += ' | ' + label;
        breaks.push(arc.length);
      }
      fractional += stepBudget * part.distance / total;
      const steps = 1 + Math.round(fractional) - used;
      used += steps - 1;
      const local = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, k = mixK(part.a, part.b, u), energy = solve(k), position = s + part.distance * u;
        local.push(energy[4]);
        if (energy[3] > Ev) { Ev = energy[3]; vbmK = k; }
        if (energy[4] < Ec) {
          Ec = energy[4];
          cbm = { s: position, label: i === 0 ? label : i === steps ? endLabel : label + '–' + endLabel,
            k, fraction: u };
        }
        if (!i && !part.first && arc.length) continue;
        arc.push(position);
        for (let j = 0; j < 10; j++) bands[j].push(energy[j]);
      }
      // A minimum probe density and golden-section search make the reported gap independent of plot sampling.
      const probeSteps = Math.max(steps, Math.ceil(part.distance * 14), 6);
      const probes = probeSteps === steps ? local : Array.from({ length: probeSteps + 1 },
        (_, i) => solve(mixK(part.a, part.b, i / probeSteps))[4]);
      for (let i = 1; i < probeSteps; i++) {
        if (probes[i] > probes[i - 1] || probes[i] > probes[i + 1] || probes[i] > Ec + 0.05) continue;
        let lo = (i - 1) / probeSteps, hi = (i + 1) / probeSteps;
        const ratio = (Math.sqrt(5) - 1) / 2;
        let u = hi - ratio * (hi - lo), v = lo + ratio * (hi - lo);
        let fu = solve(mixK(part.a, part.b, u))[4], fv = solve(mixK(part.a, part.b, v))[4];
        for (let j = 0; j < 20; j++) {
          if (fu <= fv) {
            hi = v; v = u; fv = fu; u = hi - ratio * (hi - lo); fu = solve(mixK(part.a, part.b, u))[4];
          } else {
            lo = u; u = v; fu = fv; v = lo + ratio * (hi - lo); fv = solve(mixK(part.a, part.b, v))[4];
          }
        }
        if (Math.min(fu, fv) < Ec) {
          const fraction = fu <= fv ? u : v;
          Ec = Math.min(fu, fv);
          cbm = { s: s + part.distance * fraction, label: label + '–' + endLabel,
            k: mixK(part.a, part.b, fraction), fraction };
        }
      }
      s += part.distance;
      ticks.push({ s, label: endLabel });
    }
    // Hessian of the conduction band in Cartesian k, m0/m*=H/(2KE).
    const step = 0.001, scale = (nmLattice[key] / (2 * Math.PI * step)) ** 2 / (2 * KE);
    const sample = (i, di, j, dj = 0) => {
      const k = cbm.k.slice();
      k[i] += di * step;
      if (j !== undefined) k[j] += dj * step;
      return solve(k)[4];
    };
    const inverseMass = Array.from({ length: 3 }, () => Array(3));
    for (let i = 0; i < 3; i++) {
      inverseMass[i][i] = scale * (sample(i, 1) + sample(i, -1) - 2 * Ec);
      for (let j = 0; j < i; j++) inverseMass[i][j] = inverseMass[j][i] = scale *
        (sample(i, 1, j, 1) - sample(i, 1, j, -1) - sample(i, -1, j, 1) + sample(i, -1, j, -1)) / 4;
    }
    const principal = eigenvalues(Float64Array.from(inverseMass.flat()), null, 3)
      .map(x => Math.abs(x) > 1e-10 ? 1 / x : 0).sort((a, b) => a - b);
    return { s: arc, ticks, breaks, bands: bands.map(band => band.map(e => e - Ev)), Ev_top: 0,
      Eg: Ec - Ev, gapType: kDist(cbm.k, vbmK) < 1e-4 ? 'direct' : 'indirect', cbm,
      vbm: { k: vbmK }, inverseMass, principalMass: principal };
  }

  // Parabolic, spin-degenerate subbands, one valley (Datta). Energies from well bottom.
  // Infinite transverse walls; Lorentzian broadening (analytic convolution in each dimension).
  function dos({ dim = 3, m_eff, E_eV, Lz_nm, Ly_nm, broaden_eV } = {}) {
    const d = [0, 1, 2, 3].includes(dim) ? dim : 3;
    const a = KE / mass(m_eff), E = grid(E_eV, 0, 0.5);
    const z = a * (Math.PI / nm(Lz_nm, 10)) ** 2, y = a * (Math.PI / nm(Ly_nm, 10)) ** 2;
    const gamma = val(broaden_eV, d < 2 ? 0.003 : 0, d < 2 ? 1e-8 : 0, 10);
    const edges = d === 3 ? [0] : [];
    const top = Math.max(0, ...E) + 8 * gamma;
    if (d < 3) {
      const nz = clip(Math.ceil(Math.sqrt(top / z)), 1, d === 2 ? 80 : d === 1 ? 20 : 7);
      const ny = d < 2 ? clip(Math.ceil(Math.sqrt(top / y)), 1, d === 1 ? 20 : 7) : 1;
      const nx = d === 0 ? Math.min(ny, 7) : 1;
      for (let i = 1; i <= nz; i++) for (let j = 1; j <= ny; j++) for (let l = 1; l <= nx; l++) {
        const edge = i * i * z + (d < 2 ? j * j * y : 0) + (d === 0 ? l * l * y : 0);
        if (edge <= top || i + j + l === 3) edges.push(edge);
      }
      edges.sort((a, b) => a - b);
    }
    const units = ['states/eV', 'states/(eV cm)', 'states/(eV cm²)', 'states/(eV cm³)'][d];
    const values = E.map(e => {
      if (d === 3) {
        const root = e >= 0 ? Math.sqrt((Math.hypot(e, gamma) + e) / 2) :
          gamma / Math.sqrt(2 * (Math.hypot(e, gamma) - e));
        return 1e21 * root / (2 * Math.PI ** 2 * a ** 1.5);
      }
      let sum = 0;
      for (const edge of edges) {
        const x = e - edge;
        if (d === 2) sum += gamma ? 0.5 + Math.atan(x / gamma) / Math.PI : Number(x >= 0);
        if (d === 1) {
          const r = Math.sqrt(x * x + gamma * gamma);
          const real = x >= 0 ? Math.sqrt((r + x) / 2) : gamma / Math.sqrt(2 * (r - x));
          sum += real / r;   // Re[(E−En+iΓ)^−1/2]
        }
        if (d === 0) sum += 2 * gamma / (Math.PI * (x * x + gamma * gamma));
      }
      return sum * (d === 2 ? 1e14 / (2 * Math.PI * a) : d === 1 ? 1e7 / (Math.PI * Math.sqrt(a)) : 1);
    });
    return { E, dos: values, edges, units };
  }

  // Kane two-band approximation E(1+αE)=ħ²k²/(2m*); α≈1/Eg near the edge (Yu & Cardona).
  function kane({ Eg: gap, mStar, E } = {}) {
    const alpha = 1 / val(gap, Eg('si'), 0.001, 100), m = mass(mStar);
    const energy = val(E, 0.1, 0, 100), k_nm = Math.sqrt(m * energy * (1 + alpha * energy) / KE);
    return { alpha, k_nm, m_eff: m * (1 + 2 * alpha * energy),
      v_cms: 2 * KE * k_nm * q / (hbar * m * (1 + 2 * alpha * energy)) * 1e-7 };
  }

  // Bloch oscillations: T_B=h/(qFa), peak-to-peak real-space excursion ΔE/(qF), Kittel.
  // Isolated coherent single band, spatially uniform field. Zero field gives the finite idle sentinel 0.
  function bloch({ F_Vcm, a_nm, bandwidth_eV, t } = {}) {
    const delta_eV = Math.abs(volt(F_Vcm, 1e4)) * nm(a_nm, nmLattice.si) * 1e-7;
    const width = val(bandwidth_eV, 4 * Math.abs(volt(t, 0.25)), 0, 100);
    return { period_s: delta_eV ? Math.min(noLimit, h / (q * delta_eV)) : 0,
      amplitude_nm: delta_eV ? Math.min(noLimit, width * nm(a_nm, nmLattice.si) / delta_eV) : 0, delta_eV };
  }

  // Drude cyclotron resonance, circularly polarized co-rotating branch (Ashcroft & Mermin).
  // ωc=|qB|/m; absorption normalized to its Lorentzian peak.
  function cyclotron({ B_T, m_eff, tau_s, omega, npts } = {}) {
    const omega_c = q * Math.abs(volt(B_T, 1)) / (m0 * mass(m_eff)), tau = positive(tau_s, 1e-11, 1);
    const frequencies = isGrid(omega) ?
      Array.from(omega.slice(0, 400), x => val(x, 0, 0, 1e20)) :
      linspace(Math.max(0, omega_c - 5 / tau), omega_c + 5 / tau, points(npts, 121));
    return { omega_c, f_GHz: omega_c * 1e-9 / (2 * Math.PI), omega: frequencies,
      absorption: frequencies.map(w => 1 / (1 + (tau * (w - omega_c)) ** 2)) };
  }

  function direction(input) {
    if (Array.isArray(input)) {
      const v = [volt(input[0]), volt(input[1]), volt(input[2])], norm = Math.hypot(...v);
      if (norm) return v.map(x => x / norm);
    } else if (input && typeof input === 'object') {
      const theta = val(input.theta_deg, volt(input.theta) * 180 / Math.PI, -360, 360) * Math.PI / 180;
      const phi = val(input.phi_deg, volt(input.phi) * 180 / Math.PI, -360, 360) * Math.PI / 180;
      return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
    }
    return [0, 0, 1];
  }

  // Ellipsoidal cyclotron mass sqrt(det M / (bᵀ M b)); Si six Δ valleys (Dresselhaus et al. 1955).
  function siValleys({ B_dir, ml, mt } = {}) {
    const b = direction(B_dir), longitudinal = mass(ml, 0.916), transverse = mass(mt, 0.19);
    return ['x', 'y', 'z'].flatMap((axis, j) => {
      const m_c = transverse * Math.sqrt(longitudinal / (transverse + (longitudinal - transverse) * b[j] ** 2));
      return [{ valley: '+' + axis, m_c }, { valley: '-' + axis, m_c }];
    });
  }

  // Effective Rydberg and Bohr radius (Kohn–Luttinger); isotropic dilute shallow dopants.
  // Si:P with 0.26m0 gives 25.84 meV versus ~45 meV measured (anisotropy and central cell).
  function hydrogenic({ m_eff, eps_r, n } = {}) {
    const m = mass(m_eff), er = eps(eps_r), level = Math.round(val(n, 1, 1, 100));
    return { E_meV: 13605.7 * m / (er * level) ** 2, radius_nm: 0.0529177 * er / m * level ** 2 };
  }

  // Mott criterion N_c^(1/3) a*_B≈0.26, random shallow impurities near the MIT.
  const mott = (opts = {}) => (0.26 / (hydrogenic({ ...opts, n: 1 }).radius_nm * 1e-7)) ** 3;

  // Slotboom–de Graaff apparent Si gap narrowing, heavily doped bulk around room temperature.
  // dEg=V1[ln(N/N0)+sqrt(ln²(N/N0)+0.5)] with V1=9 meV and N0=1e17 cm⁻³.
  function bgn({ N, mat: id } = {}) {
    if (mat(id).id !== 'si' || N === 0) return 0;
    const a = Math.log(doping(N, 1e18) / 1e17);
    return 0.009 * (a + Math.hypot(a, Math.SQRT1_2));
  }

  // Normalized complete Fermi integral Fj=∫ x^j f(x) dx / Γ(j+1) (DLMF 25.12).
  // Eight-point Gauss–Legendre on short panels; x=u^(1/(j+1)) below 1 removes the endpoint singularity.
  const gaussNodes = [0.1834346424956498, 0.5255324099163290, 0.7966664774136267, 0.9602898564975363];
  const gaussWeights = [0.3626837833783620, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];
  function gauss(f, a, b, count) {
    const half = (b - a) / (2 * count);
    let sum = 0;
    for (let j = 0; j < count; j++) {
      const center = a + (2 * j + 1) * half;
      for (let i = 0; i < 4; i++) {
        const x = half * gaussNodes[i];
        sum += gaussWeights[i] * (f(center - x) + f(center + x));
      }
    }
    return sum * half;
  }
  function gammaPositive(x) {
    const a = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406,
      12.507343278686905, -0.13857109526572, 9.984369578019572e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaPositive(1 - x));
    const z = x - 1, t = z + 7.5;
    const sum = a.reduce((s, v, i) => s + v / (z + i + 1), 0.9999999999998099);
    return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * sum;
  }
  function integrateFermi(j, eta, gamma) {
    const occupancy = x => 1 / (1 + Math.exp(x - eta));
    const top = Math.max(0, eta) + 40;
    const near = Number.isInteger(2 * j) ? gauss(u => 2 * u ** (2 * j + 1) * occupancy(u * u), 0, 1, 4) :
      gauss(u => occupancy(u ** (1 / (j + 1))), 0, 1, 8) / (j + 1);
    return (near + gauss(x => x ** j * occupancy(x), 1, top, Math.ceil(top / 2.5))) / gamma;
  }
  function diluteFermi(j, eta) {
    const z = Math.exp(eta);
    return z * (1 - z / 2 ** (j + 1) + z ** 2 / 3 ** (j + 1) - z ** 3 / 4 ** (j + 1));
  }
  function sommerfeld(j, eta, gamma) {
    const t = (Math.PI / eta) ** 2;
    return (eta ** (j + 1) / (j + 1) + eta ** (j + 1) * j * t *
      (1 / 6 + (j - 1) * (j - 2) * t *
      (7 / 360 + 31 / 15120 * (j - 3) * (j - 4) * t))) / gamma;
  }
  // Small deterministic log-table accelerates repeated neutrality solves. Cubic interpolation in η.
  const fermiGamma = Math.sqrt(Math.PI) / 2, tableStart = -8.125, tableStep = 0.125;
  const fermiTable = Array.from({ length: 388 }, (_, i) =>
    Math.log(integrateFermi(0.5, tableStart + i * tableStep, fermiGamma)));
  function F12(eta) {
    const e = val(eta, 0, -1e6, 1e6);
    if (e < -8) return diluteFermi(0.5, e);
    if (e >= 40) return sommerfeld(0.5, e, fermiGamma);
    const u = (e - tableStart) / tableStep, i = Math.floor(u), t = u - i;
    const a = fermiTable[i - 1], b = fermiTable[i], c = fermiTable[i + 1], d = fermiTable[i + 2];
    return Math.exp(b + t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) / 2);
  }
  function Fj(j, eta) {
    const order = val(j, 0.5, -1, 8), e = val(eta, 0, -1e6, 1e6);
    if (order === 0.5) return F12(e);
    if (order === -1) return logistic(e);
    if (!order) return softplus(e);
    if (e < -8) return diluteFermi(order, e);
    const gamma = gammaPositive(order + 1);
    return e >= 40 ? sommerfeld(order, e, gamma) : integrateFermi(order, e, gamma);
  }
  // Joyce–Dixon first correction is a useful dilute seed; numerical inversion retains the degenerate limit.
  function F12inv(x) {
    const value = val(x, 1, 1e-300, 7.5e8);
    const seed = value < 1 ? Math.log(value) + value / Math.sqrt(8) : (1.5 * fermiGamma * value) ** (2 / 3);
    if (value < 1e-6) return seed;
    return bisect(seed - 5, seed + 5, e => F12(e) - value, 40);
  }

  function sweepT({ mat: id, Nd, Na, Tmin, Tmax, npts, degenerate = false, ...dopingOpts } = {}) {
    const T = linspace(temp(Tmin ?? 20), temp(Tmax ?? 800), points(npts, 121));
    const result = { T, n: [], p: [], EF: [], ni: [], ionFrac: [] };
    const donor = density(Nd, Na === undefined ? 1e16 : 0), acceptor = density(Na);
    for (const t of T) {
      const eq = equilibrium({ ...dopingOpts, mat: id, T: t, Nd: donor, Na: acceptor, degenerate });
      for (const key of ['n', 'p', 'EF', 'ni']) result[key].push(eq[key]);
      result.ionFrac.push(donor + acceptor ? (eq.NdIon + eq.NaIon) / (donor + acceptor) : 0);
    }
    return result;
  }

  const bandMass = { si: [0.26, 0.39], ge: [0.12, 0.29], gaas: [0.067, 0.50], inp: [0.079, 0.60],
    alas: [0.31, 0.76], gan: [0.20, 1.0], sic4h: [0.42, 1.0] };
  const effective = (id, carrier) => (bandMass[bulk(id).id] || bandMass.si)[Number(holes(carrier))];
  const noLimit = 1e30; // finite display sentinel for absent scattering or recombination

  // Brooks–Herring screened ionized-impurity rate, first Born approximation (Lundstrom).
  // Debye screening and a nondegenerate, isotropic parabolic band; degeneracy/clustering excluded.
  function impurityRate(energy, m, er, N, T) {
    if (N < 1e-80 || energy < 1e-90) return 0;
    const epsSI = eps0 * 100 * er, wave = Math.sqrt(2 * m * energy * q) / hbar;
    const b = 4 * wave * wave * epsSI * C.kJ * T / (N * 1e6 * q * q);
    const screen = b < 1e-4 ? b * b / 2 * (1 - 4 * b / 3) : Math.log1p(b) - b / (1 + b);
    return N * 1e6 * q ** 4 * m * screen / (8 * Math.PI * epsSI ** 2 * (hbar * wave) ** 3);
  }
  function scatterMobility({ mat: id, T, N, carrier } = {}) {
    const material = bulk(id), t = thermal(T), ions = density(N, 1e16);
    const [mu300, , , , slope] = holes(carrier) ? material.muP : material.muN;
    const lattice = mu300 * (t / 300) ** -slope, m = m0 * effective(id, carrier);
    // Maxwellian transport average over E^(3/2)e^(−E/kT); independent rates use Matthiessen.
    const impurity = ions ? 1e4 * q / m * gauss(x => x ** 1.5 * Math.exp(-x) /
      Math.max(1e-30, impurityRate(x * k * t, m, material.epsr, ions, t)), 0, 30, 8) / (1.5 * fermiGamma) : noLimit;
    return { lattice, impurity, total: 1 / (1 / lattice + 1 / impurity),
      caughey: mobility({ mat: material, T: t, Ntot: ions, carrier }) };
  }

  // Elastic equipartition acoustic deformation potential and Fröhlich polar-LO rates (Lundstrom).
  // Inelastic emission turns on at ħωLO; acoustic/LO coefficients represent Si and GaAs only.
  function scatterRates({ mat: id, T, N, E_eV, carrier } = {}) {
    const material = bulk(id), t = thermal(T), ions = density(N, 1e16), m = m0 * effective(id, carrier);
    const polar = material.id === 'gaas', [dp, rho, sound] = polar ? [7, 5317, 4730] : [9, 2329, 8433];
    const lo = 0.036, bose = 1 / Math.expm1(lo / (k * t));
    const popScale = q ** 2 * (lo * q / hbar) / (4 * Math.PI * eps0 * 100 * hbar) * (1 / 10.9 - 1 / 12.9);
    const E = grid(E_eV, 0, 0.5), acoustic = [], polarOptical = [], impurity = [], total = [];
    for (const e of E) {
      const energy = Math.max(0, e), v = Math.sqrt(2 * energy * q / m);
      const densityOneSpin = (2 * m / hbar ** 2) ** 1.5 * Math.sqrt(energy * q) / (4 * Math.PI ** 2);
      const ac = 2 * Math.PI / hbar * (dp * q) ** 2 * C.kJ * t / (rho * sound ** 2) * densityOneSpin;
      const abs = 2 * Math.asinh(Math.sqrt(energy / lo)), em = energy > lo ? 2 * Math.acosh(Math.sqrt(energy / lo)) : 0;
      const pop = polar ? popScale * (v ? (bose * abs + (1 + bose) * em) / v : bose * Math.sqrt(2 * m / (lo * q))) : 0;
      const imp = impurityRate(energy, m, material.epsr, ions, t);
      acoustic.push(ac); polarOptical.push(pop); impurity.push(imp); total.push(ac + pop + imp);
    }
    return { E, acoustic, polarOptical, impurity, total };
  }

  // Low-field σ=q(nμn+pμp); both carriers contribute (Sze & Ng).
  function resistivity({ mat: id, Nd, Na, T } = {}) {
    const e = equilibrium({ mat: id, Nd, Na, T }), Ntot = e.NaIon + e.NdIon;
    const mu_n = mobility({ mat: id, T, Ntot }), mu_p = mobility({ mat: id, T, Ntot, carrier: 'p' });
    const sigma = q * (e.n * mu_n + e.p * mu_p);
    return { rho_ohm_cm: sigma ? 1 / sigma : noLimit, sigma, n: e.n, p: e.p, mu_n, mu_p };
  }

  // Smits (1958), infinite lateral insulating-back slab, equal collinear probe spacing.
  // Thin sheet ρ=(π/ln2) (V/I)t; thick half-space ρ=2πs(V/I). Images interpolate.
  function fourPoint({ V, I, s_cm, t_cm } = {}) {
    const s = length(s_cm, 0.1), t = length(t_cm, 0.05), current = volt(I, 0.001);
    const resistance = current ? Math.min(noLimit, Math.abs(volt(V, 0.01) / current)) : 0;
    const aspect = t / s, sheetFactor = Math.PI / Math.LN2;
    let correction = sheetFactor * aspect / (2 * Math.PI);
    if (aspect >= 0.2) {
      let factor = 1;
      for (let j = 1; j <= 96; j++) {
        const a = Math.hypot(1, 2 * j * aspect), b = Math.hypot(2, 2 * j * aspect);
        factor += 12 / (a * b * (a + b));
      }
      factor += 3 / (8 * aspect ** 3 * 96.5 ** 2); // leading Euler–Maclaurin tail
      correction = 1 / factor;
    }
    const rho = 2 * Math.PI * s * resistance * correction;
    return { rho_ohm_cm: rho, sheet_ohm_sq: rho / t, correction };
  }

  // GaAs Ridley–Watkins–Hilsum two-valley teaching fit. v=(1−fL)vΓ+fL vL.
  // Calibrated near 300 K, 0–30 kV/cm. fL has a field-activated population crossover;
  // vΓ rolls toward its intravalley saturation, vL uses a lower mobility. No domain dynamics.
  function twoValley({ F_Vcm, T } = {}) {
    const F = volt(F_Vcm, 3300), t = thermal(T) / 300, magnitude = Math.abs(F);
    const f = (magnitude / (4600 * t ** 0.25)) ** 5, nLfrac = f / (1 + f);
    const vGamma = 8500 * t ** -1.5 * F / Math.hypot(1, F / (5000 * t ** 0.5));
    const vL = 1e7 * t ** -0.5 * Math.tanh(F / 12000);
    return { v: (1 - nLfrac) * vGamma + nLfrac * vL, nLfrac, vGamma, vL };
  }

  // Debye small-signal screening (one Boltzmann population), Maxwell relaxation in a homogeneous medium.
  const debyeLength = ({ N, eps_r, T } = {}) => Math.sqrt(eps0 * eps(eps_r) * k * thermal(T) / (q * doping(N)));
  const dielectricTime = ({ sigma, eps_r } = {}) => {
    const conductivity = val(sigma, 1, 0, 1e20);
    return conductivity ? Math.min(noLimit, eps0 * eps(eps_r) / conductivity) : noLimit;
  };

  // Instantaneous positive-injection lifetimes Δn/U; equal injected electrons and holes.
  // SRH: τn=τp=1/(σ vth Nt); radiative and Auger inputs are constant (Sze & Ng).
  function lifetime({ mat: id, Na, Nd, T, dn, Nt, sigma, sigma_n, sigma_p, Et, B, Cn, Cp } = {}) {
    const eq = equilibrium({ mat: id, Na, Nd, T }), excess = density(dn, 1e14), i = eq.ni;
    const t = temp(T), vth = 1e7 * Math.sqrt(t / 300), traps = density(Nt, 1e13);
    const capture = val(sigma, 1e-15, 0, 1), cN = val(sigma_n, capture, 0, 1), cP = val(sigma_p, capture, 0, 1);
    const depth = volt(Et) / (k * t), n = eq.n + excess, p = eq.p + excess;
    const sum = eq.n + eq.p + excess;
    const invSRH = cN && cP && traps ? sum * traps * vth / ((n + i * exp(depth)) / cP + (p + i * exp(-depth)) / cN) : 0;
    const invRad = val(B, ({ gaas: 7.2e-10, inp: 1.2e-10, ge: 6.4e-14 })[bulk(id).id] ?? 4.73e-15, 0, 1) * sum;
    const invAug = (val(Cn, 2.8e-31, 0, 1) * n + val(Cp, 9.9e-32, 0, 1) * p) * sum;
    const tau = rate => rate ? Math.min(noLimit, 1 / rate) : noLimit;
    return { tau_srh: tau(invSRH), tau_rad: tau(invRad), tau_aug: tau(invAug), tau_eff: tau(invSRH + invRad + invAug) };
  }

  // Low-injection fixed-lifetime exponential excess decay, Δn(t)=Δn0 e^(−t/τ) (Pierret).
  function decay({ tau, t, dn0 } = {}) {
    const life = positive(tau, 1e-6), time = grid(t, 0, Math.min(1e7, 5 * life)).map(x => Math.max(0, x));
    return { t: time, dn: time.map(x => density(dn0, 1) * Math.exp(-x / life)) };
  }

  // Uniform photogeneration, symmetric slab with surface flux SΔp at x=0,W (Sze & Ng).
  // DΔp''−Δp/τ+G=0, L=√(Dτ), gives Δp=Gτ[1−cosh((x−W/2)/L)/(cosh w+(D/SL)sinh w)].
  function surfaceRecomb({ S_cms, D: diff, L, W_cm, x, Gtau } = {}) {
    const w = length(W_cm, 0.02), diffusionLength = length(L, 0.01), diffusion = positive(diff, 12);
    const S = val(S_cms, 1e3, 0, 1e12), G = density(Gtau, 1), half = w / (2 * diffusionLength);
    const xs = grid(x, 0, w).map(z => clip(z, 0, w));
    const denom = S ? (1 + Math.exp(-2 * half)) + diffusion / (S * diffusionLength) * -Math.expm1(-2 * half) : 1;
    const dp = xs.map(z => {
      const u = Math.abs(z - w / 2) / diffusionLength;
      return G * (S ? Math.max(0, 1 - (Math.exp(u - half) + Math.exp(-u - half)) / denom) : 1);
    });
    return { x: xs, dp };
  }

  // Haynes–Shockley impulse: infinite 1D drift–diffusion Green's function with finite injection width.
  // Center μEt, variance σ0²+2Dt; detector samples Δp at L, integrated pulse falls as e^(−t/τ).
  function haynesShockley({ mu, D: diff, tau, E_Vcm, L_cm, t, x, sigma0_cm, pulse } = {}) {
    const v = val(mu, 450, 0, 1e9) * volt(E_Vcm, 10), detector = length(L_cm, 0.1);
    const diffusion = val(diff, 12, 0, 1e8), life = positive(tau, 1e-4);
    const tTransit_s = v > 0 ? Math.min(noLimit, detector / v) : 0;
    const time = grid(t, 0, Math.min(1e7, 2.5 * (tTransit_s || life))).map(u => Math.max(0, u));
    const sigma0 = length(sigma0_cm, 0.001), scale = density(pulse, 1);
    const center_cm = time.map(u => v * u), sigma_cm = time.map(u => Math.sqrt(sigma0 ** 2 + 2 * diffusion * u));
    const signal = (index, at) => scale / (Math.sqrt(2 * Math.PI) * sigma_cm[index]) *
      Math.exp(-time[index] / life - 0.5 * ((at - center_cm[index]) / sigma_cm[index]) ** 2);
    const xs = grid(x, 0, 2 * detector);
    const snapshot = Math.floor(time.length / 2);
    return { t: time, dp: time.map((_, i) => signal(i, detector)), center_cm, sigma_cm, v, tTransit_s,
      x: xs, snapshot_s: time[snapshot] ?? 0, profile: xs.map(at => time.length ? signal(snapshot, at) : 0) };
  }

  // Single Shockley–Read–Hall trap at fixed free-carrier densities and cross sections.
  // df/dt=(cn n+ep)(1−f)−(cp p+en)f; Et from Ei, emission from detailed balance.
  function trap({ mat: id, T, Nt, Et, n, p, sigma, sigma_n, sigma_p, f0, t } = {}) {
    const tK = temp(T), i = ni(bulk(id), tK), N = density(Nt, 1e13);
    const speed = 1e7 * Math.sqrt(tK / 300), cap = val(sigma, 1e-15, 0, 1);
    const cn = speed * val(sigma_n, cap, 0, 1), cp = speed * val(sigma_p, cap, 0, 1), u = volt(Et) / (k * tK);
    const fill = cn * density(n, 1e14) + cp * i * exp(-u), empty = cp * density(p, 1e15) + cn * i * exp(u);
    const rate = fill + empty, start = val(f0, 0, 0, 1);
    const fraction = rate ? fill / rate : start, tau_s = rate ? Math.min(noLimit, 1 / rate) : noLimit;
    const time = grid(t, 0, Math.min(1e7, 5 * tau_s)).map(x => Math.max(0, x));
    const occupancy = time.map(u => fraction + (start - fraction) * Math.exp(-u * rate));
    return { fraction, nTrapped: N * fraction, tau_s, t: time, occupancy, trapped: occupancy.map(f => N * f) };
  }

  // DLMF §9.4, §9.7: y''=xy, piecewise Taylor continuation and optimally truncated asymptotics.
  // At positive x use backward continuation for recessive Ai; advancing Ai mixes in growing Bi.
  function airyStep(x, y, dy, dx) {
    let a = y, b = dy, previous = 0, result = y + dy * dx, derivative = dy, power = 1;
    for (let j = 0; j < 22; j++) {
      const c = (x * a + previous) / ((j + 1) * (j + 2));
      power *= dx;
      result += c * power * dx;
      derivative += (j + 2) * c * power;
      previous = a; a = b; b = c;
    }
    return [result, derivative];
  }
  const airyOriginAi = [0.3550280538878172, -0.2588194037928068];
  const airyOriginBi = [0.6149266274460007, 0.4482883573538264];
  const airyZeros = [2.338107410459767, 4.08794944413097];
  function airyContinue(state, from, to) {
    const count = Math.max(1, Math.ceil(Math.abs(to - from) * 2)), dx = (to - from) / count;
    for (let i = 0; i < count; i++) state = airyStep(from + i * dx, state[0], state[1], dx);
    return state;
  }
  function airyAsymptotic(x, bi) {
    const z = Math.abs(x), xi = 2 / 3 * z ** 1.5, sign = bi ? 1 : -1;
    const prefactor = 1 / (Math.sqrt(Math.PI) * z ** 0.25);
    let term = 1, sum = 1, slope = 0, odd = 0, oddSlope = 0;
    for (let j = 1; j <= 60; j++) {
      const next = term * (6 * j - 5) * (6 * j - 1) / (72 * j * xi);
      if (next > term || next < 1e-18) break;
      term = next;
      if (x < 0 && j % 2) {
        const v = j % 4 === 1 ? term : -term;
        odd += v; oddSlope -= 1.5 * j * v / z;
      } else {
        const v = x < 0 ? j % 4 === 0 ? term : -term : sign ** j * term;
        sum += v; slope -= 1.5 * j * v / z;
      }
    }
    if (x > 0) {
      const scale = prefactor * Math.exp(Math.min(675, sign * xi)) * (bi ? 1 : 0.5);
      return [scale * sum, scale * (slope + (sign * Math.sqrt(z) - 0.25 / z) * sum)];
    }
    const phase = xi + Math.PI / 4, sin = Math.sin(phase), cos = Math.cos(phase), rate = Math.sqrt(z);
    const f = bi ? cos * sum + sin * odd : sin * sum - cos * odd;
    const df = bi ? cos * slope + sin * oddSlope + rate * (cos * odd - sin * sum) :
      sin * slope - cos * oddSlope + rate * (cos * sum + sin * odd);
    return [prefactor * f, prefactor * (0.25 * f / z - df)];
  }
  const airyAiAnchor = airyAsymptotic(10, false);
  const airyAiAt = x => x <= -10 || x >= 10 ? airyAsymptotic(x, false) :
    x > 1 ? airyContinue(airyAiAnchor, 10, x) : airyContinue(airyOriginAi, 0, x);
  function airy(argument) {
    const x = volt(argument), [Ai, Aip] = airyAiAt(x);
    const [Bi, Bip] = Math.abs(x) >= 10 ? airyAsymptotic(x, true) : airyContinue(airyOriginBi, 0, x);
    return { Ai, Aip, Bi, Bip };
  }

  // Anderson electron-affinity rule at a clean abrupt bulk interface; offsets are B−A.
  // No interface dipole, strain, bowing or chemical rearrangement (Anderson 1962).
  function align({ matA = 'si', matB = 'gaas', T } = {}) {
    const a = mat(matA), b = mat(matB), ea = Eg(a, T), eb = Eg(b, T);
    const dEc = a.chi - b.chi, dEv = dEc + ea - eb;
    const overlap = Math.min(0, dEc) - Math.max(-ea, dEc - eb);
    return { dEc, dEv, type: overlap < 0 ? 'III' : dEc * dEv >= 0 && (dEc || dEv) ? 'II' : 'I' };
  }

  // Abrupt p(A)/n(B) depletion, piecewise Poisson with continuous D and Anderson offsets.
  // Complete ionization; V>0 lowers the depletion drop; no spillover, interface charge or high injection.
  function heteroProfile({ matA = 'si', matB = 'gaas', Na, Nd, V, T, npts } = {}) {
    const a = bulk(matA), b = bulk(matB), na = doping(Na), nd = doping(Nd), bias = volt(V);
    const eA = equilibrium({ mat: a, T, Na: na }), eB = equilibrium({ mat: b, T, Nd: nd });
    const { dEc, dEv, type } = align({ matA: a, matB: b, T });
    const Vbi = Math.max(0, dEc + eA.Ec - eA.EF + eB.EF - eB.Ec);
    const drop = Math.max(0, Vbi - bias);
    const sheet = Math.sqrt(2 * drop / (q * (1 / (na * a.eps) + 1 / (nd * b.eps))));
    const xp = sheet / na, xn = sheet / nd, span = Math.max(xp + xn, 1e-6);
    const count = Math.max(4, points(npts, 160)), left = Math.floor(count / 2);
    const x = [...linspace(-xp - span * 0.45, 0, left), ...linspace(0, xn + span * 0.45, count - left)];
    const Ec = [], Ev = [], potential = [], E = [], rho = [];
    for (let i = 0; i < x.length; i++) {
      const z = x[i], pSide = i < left, w = pSide ? Math.max(0, xp + z) : Math.max(0, xn - z);
      const charge = pSide ? na : nd, dielectric = pSide ? a.eps : b.eps;
      const field = -q * charge * w / dielectric;
      const bend = -field * w / 2, voltage = pSide ? bend : drop - bend;
      const edge = (pSide ? eA.Ec : eA.Ec + dEc) - voltage;
      Ec.push(edge); Ev.push(edge - (pSide ? eA.Ec : eB.Ec)); potential.push(voltage); E.push(field);
      rho.push(w ? q * charge * (pSide ? -1 : 1) : 0);
    }
    return { x, Ec, Ev, potential, E, rho, EF: eA.EF, EFp: eA.EF, EFn: eA.EF + bias,
      Vbi, xp, xn, dEc, dEv, type };
  }

  // One-sided triangular 2DEG: E_i=a_i (ħ²/2m)^(1/3)(qF)^(2/3), F=qns/ε.
  // At T≈0 balance spacer drop + E0 + πħ²ns/m against dEc, capped by the donor sheet.
  // Stern–Howard hard-wall envelope, lowest-subband occupation; neglects XC and wavefunction leakage.
  function twoDEG({ dEc, Nd, spacer_nm, supply_nm, mat: id, npts } = {}) {
    const material = bulk(id), m = effective(material), a = KE / m, spacer = nm(spacer_nm, 10);
    const offset = val(dEc, 0.25, 0, 20), available = density(Nd, 1e18) * nm(supply_nm, 20) * 1e-7;
    const fieldPerSheet = q / material.eps, quantum = sheet => Math.cbrt(a * (fieldPerSheet * sheet * 1e-7) ** 2);
    const residual = sheet => fieldPerSheet * sheet * spacer * 1e-7 + airyZeros[0] * quantum(sheet) + 2 * Math.PI * a * sheet * 1e-14 - offset;
    const ns = !offset ? 0 : residual(available) <= 0 ? available : bisect(0, available, residual, 44);
    const F_Vcm = fieldPerSheet * ns, scale = quantum(ns);
    const E0 = airyZeros[0] * scale, E1 = airyZeros[1] * scale, EF = E0 + 2 * Math.PI * a * ns * 1e-14;
    const gradient = F_Vcm * 1e-7;
    const ell = gradient ? Math.cbrt(a) / Math.cbrt(gradient) : 0;
    const z = linspace(0, ell ? 9 * ell : 30, points(npts, 121));
    const norm = Math.sqrt(ell) * Math.abs(airyAiAt(-airyZeros[0])[1]);
    return { ns, E0, E1, EF, F_Vcm, z, V: z.map(x => F_Vcm * 1e-7 * x),
      psi0: z.map(x => ell && x ? airyAiAt(x / ell - airyZeros[0])[0] / norm : 0) };
  }

  // Cowley–Sze interfacial capacitance model S=[1+qDitδ/εi]^-1 for Dit in cm^-2 eV^-1.
  // Uniform interface-state density, charge-neutrality level phi0 from Ev; n-type electron barrier.
  function pinning({ Dit, phiM, chi, Eg: gap, phi0, delta_nm, eps_i } = {}) {
    const affinity = volt(chi, materials.si.chi), g = val(gap, Eg('si'), 0.001, 20);
    const p = val(phi0, 0.33, 0, g), ideal = volt(phiM, 4.7) - affinity;
    const S = 1 / (1 + q * density(Dit, 1e13) * nm(delta_nm, 0.5) * 1e-7 / (eps0 * eps(eps_i, 1)));
    return { S, phiB: S * ideal + (1 - S) * (g - p), ideal, pinned: g - p };
  }

  // Yu & Cardona: direct allowed α∝√(E−Eg)/E; one phonon α∝(E−Eg±ħΩ)² with Bose weights.
  // Near edge and in the absence of excitonic, alloy-tail or free-carrier absorption.
  function opticalAlpha({ mat: id, E_eV, model = 'auto', T, A, phonon_eV } = {}) {
    const material = bulk(id), gap = Eg(material, T);
    const direct = model === 'direct' || (model !== 'indirect' && material.direct);
    const phonon = val(phonon_eV, material.id === 'ge' ? 0.027 : 0.057, 1e-4, 1);
    const pop = 1 / Math.expm1(phonon / (k * thermal(T))), scale = val(A, direct ? 4.5e4 : 5e3, 0, 1e10);
    const E = grid(E_eV, Math.max(0, gap - 0.15), gap + 0.5);
    const absorption = E.map(e => direct ? scale * Math.sqrt(Math.max(0, e - gap)) / Math.max(e, 0.001) :
      scale * (pop * Math.max(0, e - gap + phonon) ** 2 + (1 + pop) * Math.max(0, e - gap - phonon) ** 2));
    return { E, alpha: absorption, Eg: gap, model: direct ? 'direct' : 'indirect', phonon_eV: phonon };
  }

  // Sparse room-temperature ellipsometry nodes (Aspnes & Studna 1983; Aspnes et al. 1986 for GaAs).
  // Cubic bulk at normal incidence. Interpolate n,k linearly in λ; outside nodes use a teaching IR extension.
  const opticalNodes = {
    si: [[206.6,1.01,2.909],[248,1.57,3.565],[281.8,3.12,5.344],[302.4,5.02,3.979],
      [354.2,5.61,3.014],[364.7,6.522,2.705],[375.7,6.709,1.32],[399.9,5.57,0.387],
      [459.2,4.583,0.130],[539.1,4.123,0.048],[619.9,3.906,0.022],[729.3,3.752,0.010],[826.6,3.673,0.005]],
    ge: [[206.6,1.023,2.774],[248,1.394,3.197],[281.8,2.516,4.669],[302.4,3.869,3.614],
      [399.9,4.141,2.215],[459.2,4.082,2.240],[539.1,5.062,2.318],[590.4,5.748,1.634],
      [619.9,5.588,0.933],[729.3,4.897,0.401],[826.6,4.653,0.298]],
    gaas: [[206.6,1.264,2.472],[248,2.273,4.084],[281.8,4.015,2.563],[302.4,3.692,1.969],
      [399.9,4.373,2.146],[427.5,5.052,1.721],[459.2,4.694,0.696],[539.1,4.100,0.320],
      [619.9,3.878,0.211],[729.3,3.742,0.112],[826.6,3.666,0.080]],
    inp: [[206.6,1.336,2.113],[248,2.131,3.495],[269.5,3.800,2.637],[302.4,3.196,1.735],
      [375.7,3.576,2.209],[399.9,4.415,1.735],[459.2,4.004,0.667],[539.1,3.682,0.416],
      [619.9,3.549,0.317],[729.3,3.476,0.242],[826.6,3.456,0.203]]
  };
  const infraredIndex = { si: 3.42, ge: 4.0, gaas: 3.30, inp: 3.10, alas: 2.90, gan: 2.32, sic4h: 2.6 };
  // Green (2008), Table 1, sampled at 10 nm through the UV interband
  // features and at wider intervals where the real index varies smoothly.
  const siIndex300K = [
    [250, 1.665], [260, 1.757], [270, 2.068], [280, 2.959], [290, 4.356], [300, 4.976],
    [310, 5.121], [320, 5.112], [330, 5.195], [340, 5.301], [350, 5.494], [360, 6.026],
    [370, 6.891], [380, 6.616], [390, 6.039], [400, 5.613], [420, 5.119], [440, 4.812],
    [460, 4.587], [480, 4.419], [500, 4.294], [520, 4.193], [540, 4.112], [560, 4.045],
    [580, 3.988], [600, 3.940], [620, 3.898], [630, 3.879], [640, 3.861], [660, 3.828],
    [700, 3.772], [750, 3.717], [800, 3.675], [850, 3.641], [900, 3.614], [950, 3.591],
    [1000, 3.572], [1050, 3.556], [1100, 3.542], [1200, 3.520], [1300, 3.503],
    [1400, 3.490], [1450, 3.485],
  ];
  function indexSilicon(lambda) {
    if (lambda > 1450) {
      const E2 = (C.hc / lambda) ** 2;
      return 3.4164 + 0.085818 * E2 + 0.010149 * E2 * E2;
    }
    const i = siIndex300K.findIndex(([wavelength]) => wavelength >= lambda);
    const [lo, nLo] = siIndex300K[i - 1];
    const [hi, nHi] = siIndex300K[i];
    return nLo + (nHi - nLo) * ((lambda - lo) / (hi - lo));
  }
  function nk({ mat: id, lambda_nm } = {}) {
    const m = bulk(id), lambda = nm(lambda_nm, 632.8), nodes = opticalNodes[m.id];
    const infrared = infraredIndex[m.id] || 3.42;
    let n = infrared, k = 0;
    if (m.id === 'si' && lambda >= 250) {
      n = lambda === 250 ? siIndex300K[0][1] : indexSilicon(lambda);
      k = alphaSilicon(lambda) * lambda * 1e-7 / (4 * Math.PI);
    } else if (nodes) {
      const end = nodes.at(-1);
      if (lambda > end[0]) {
        n += (end[1] - infrared) * (end[0] / lambda) ** 3;
        const cutoff = Math.max(end[0] + 1, C.hc / Eg(m));
        k = end[2] * clip((cutoff - lambda) / (cutoff - end[0]), 0, 1) ** 2;
      } else {
        const index = Math.max(1, nodes.findIndex(p => p[0] >= lambda)), a = nodes[index - 1], b = nodes[index];
        const f = clip((lambda - a[0]) / (b[0] - a[0]), 0, 1);
        n = a[1] + f * (b[1] - a[1]); k = a[2] + f * (b[2] - a[2]);
      }
    }
    return { n, k, R: ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k) };
  }

  // Drude ε=ε∞−ωp²/(ω²+iγω), γ=q/(mμ); bulk free-carrier absorption 4πk/λ.
  // Isotropic carriers, one relaxation time, background index fixed over the modeled IR range.
  function drude({ mat: id, N, m_eff, mu, lambda_um, carrier } = {}) {
    const m = m0 * mass(m_eff, effective(id, carrier)), wavelength = nm(lambda_um, 10) * 1e-6;
    const w = 2 * Math.PI * C.c / wavelength, gamma = q / (m * val(mu, 1000, 0.001, 1e9) * 1e-4);
    const omegaP2 = density(N, 1e17) * 1e6 * q * q / (eps0 * 100 * m);
    const factor = omegaP2 / (w * w + gamma * gamma);
    const re = (infraredIndex[bulk(id).id] || 3.42) ** 2 - factor, im = factor * gamma / w;
    const k = re < 0 ? Math.sqrt((Math.hypot(re, im) - re) / 2) :
      Math.hypot(re, im) ? im / Math.sqrt(2 * (Math.hypot(re, im) + re)) : 0;
    return { alpha_fc: 4 * Math.PI * k / (wavelength * 100), k, gamma, omega_p: Math.sqrt(omegaP2) };
  }

  // Wannier–Mott exciton: use reduced mass in the screened hydrogen atom (Yu & Cardona).
  function exciton({ mat: id, m_e, m_h, eps_r } = {}) {
    const material = bulk(id), a = mass(m_e, effective(material));
    const b = mass(m_h, material.id === 'gaas' ? 0.22 : effective(material, 'p'));
    const mu_r = a * b / (a + b), er = eps(eps_r, material.epsr);
    return { Rx_meV: 13605.7 * mu_r / (er * er), aX_nm: 0.0529177 * er / mu_r, mu_r };
  }

  // Elliott 1957 allowed 3D direct edge, parabolic Wannier excitons with Lorentzian line broadening.
  // S=2πη/(1−exp(−2πη)), η=sqrt(Rx/(E−Eg)); bound oscillator weights ∝ 1/n³.
  function elliott({ Eg: gap, E, broaden_eV, A, ...opts } = {}) {
    const edge = val(gap, Eg(opts.mat), 0.001, 20), width = val(broaden_eV, 0.002, 1e-8, 1);
    const r = exciton(opts).Rx_meV * 1e-3, scale = val(A, 4.5e4, 0, 1e10);
    const energy = grid(E, edge - 0.05, edge + 0.12);
    const lines = Array.from({ length: 6 }, (_, i) => edge - r / (i + 1) ** 2);
    const continuum = energy.map(e => {
      if (e < edge) return 0;
      const x = 2 * Math.PI * Math.sqrt(r / Math.max(e - edge, 1e-30));
      return scale * 2 * Math.PI * Math.sqrt(r) / -Math.expm1(-x);
    });
    const bound = energy.map(e => scale * 4 * r ** 1.5 *
      lines.reduce((s, level, i) => s + width / ((i + 1) ** 3 * ((e - level) ** 2 + width * width)), 0));
    return { E: energy, alpha: continuum.map((a, i) => a + bound[i]), continuum, bound, lines };
  }

  // Bulk Franz–Keldysh direct absorption, uniform field, isotropic reduced parabolic masses.
  // E_F=(ħ²(qF)²/2μ)^(1/3); α∝π√E_F [Ai'(x)²−x Ai(x)²], x=(Eg−E)/E_F (Yu & Cardona).
  function franzKeldysh({ Eg: gap, mu_r, F_Vcm, E, A } = {}) {
    const edge = val(gap, Eg('si'), 0.001, 20), scale = val(A, 4.5e4, 0, 1e10);
    const field = Math.abs(volt(F_Vcm, 5e4)) * 1e-7;
    const Efield = Math.cbrt(KE * field ** 2 / mass(mu_r, 0.15));
    const energy = grid(E, edge - 0.15, edge + 0.25);
    const alpha = energy.map(e => {
      if (Efield < 1e-10) return scale * Math.sqrt(Math.max(0, e - edge));
      const x = (edge - e) / Efield, [ai, aip] = airyAiAt(volt(x));
      return scale * Math.PI * Math.sqrt(Efield) * Math.max(0, aip * aip - volt(x) * ai * ai);
    });
    return { E: energy, alpha, Efield };
  }

  // Direct spontaneous band-edge PL, thermal Boltzmann carriers, constant matrix element and photon factor.
  // Shape √(E−Eg)e^(−(E−Eg)/kT); normalized to its analytic maximum at Eg+kT/2 (Yu & Cardona).
  function pl({ Eg: gap, T, E } = {}) {
    const edge = val(gap, Eg('si', T), 0.001, 20), U = k * thermal(T), peak_eV = edge + U / 2;
    const energy = grid(E, edge - 0.02, edge + Math.max(0.06, 8 * U));
    const intensity = energy.map(e => e > edge ? Math.sqrt(2 * (e - edge) / U) * Math.exp(0.5 - (e - edge) / U) : 0);
    return { E: energy, intensity, peak_eV };
  }

  // Symmetric finite square well, equal well/barrier mass, E from well floor (Griffiths).
  // Match even/odd envelopes: u+asin(u/u0)=(j+1)π/2 with u=kL/2, u0=√(2mV0)L/(2ħ).
  function finiteWell({ V0, L_nm, m_eff, npts } = {}) {
    const depth = val(V0, 0.3, 0, 100), half = nm(L_nm, 10) / 2, a = KE / mass(m_eff);
    const u0 = half * Math.sqrt(depth / a), levels = [];
    const count = Math.min(64, Math.ceil(2 * u0 / Math.PI));
    for (let j = 0; j < count; j++) {
      const target = (j + 1) * Math.PI / 2;
      const u = bisect(j * Math.PI / 2, Math.min(u0, target),
        x => x + Math.asin(Math.min(1, x / u0)) - target, 45);
      levels.push(a * (u / half) ** 2);
    }
    const tail = levels.length ? Math.min(4 * half, 5 * Math.sqrt(a / Math.max(1e-300, depth - levels.at(-1)))) : half;
    const x = linspace(-half - tail, half + tail, points(npts, 161));
    const psi = levels.map((e, j) => {
      const wave = Math.sqrt(e / a), decay = Math.sqrt(Math.max(1e-300, (depth - e) / a));
      const inside = j % 2 ? Math.sin : Math.cos, edge = inside(wave * half);
      const phase = 2 * wave * half, sinc = phase ? Math.sin(phase) / phase : 1;
      const norm = Math.sqrt(half * (1 + (j % 2 ? -1 : 1) * sinc) + edge * edge / decay);
      return x.map(z => Math.abs(z) <= half ? inside(wave * z) / norm :
        (z < 0 && j % 2 ? -1 : 1) * edge * Math.exp(-decay * (Math.abs(z) - half)) / norm);
    });
    return { levels, x, V: x.map(z => Math.abs(z) <= half ? 0 : depth), psi,
      parity: levels.map((_, j) => j % 2 ? 'odd' : 'even') };
  }

  // Real transfer matrix of [ψ, ψ'/m] across constant layers (BenDaniel–Duke matching).
  // Scale high evanescent phases so products stay finite; logScale recovers the amplitude.
  function layerMatrix(energy, layers, matrix) {
    let a = 1, b = 0, c = 0, d = 1, logScale = 0;
    for (const { V, width, m } of layers) {
      const u = (energy - V) * m / KE, wave = Math.sqrt(Math.abs(u)), phase = width * wave;
      const log = u < 0 && phase > 20 ? phase : 0;
      const scaled = Math.exp(-2 * log);
      const co = u >= 0 ? Math.cos(phase) : log ? (1 + scaled) / 2 : Math.cosh(phase);
      const si = phase < 1e-7 ? width : (u >= 0 ? Math.sin(phase) : log ? (1 - scaled) / 2 : Math.sinh(phase)) / wave;
      const lr = si * m, ll = -si * u / m;
      const aa = co * a + lr * c, bb = co * b + lr * d, cc = ll * a + co * c, dd = ll * b + co * d;
      const norm = Math.max(1e-300, Math.abs(aa), Math.abs(bb), Math.abs(cc), Math.abs(dd));
      a = aa / norm; b = bb / norm; c = cc / norm; d = dd / norm;
      logScale += log + Math.log(norm);
    }
    matrix[0] = a; matrix[1] = b; matrix[2] = c; matrix[3] = d; matrix[4] = logScale;
  }

  // Coherent elastic single-channel current, T=4yL yR / |M21−yL yR M12+i(yR M11+yL M22)|².
  // R=1−T follows from the unit determinant and avoids cancellation in the reflected amplitude.
  function transfer({ regions, E, left, right, m_eff } = {}) {
    const fallbackMass = mass(m_eff);
    const stack = (Array.isArray(regions) ? regions.slice(0, 64) : [{ V: 0.3, w_nm: 3 }]).map(region => ({
      V: volt(region?.V), width: val(region?.w_nm, 0, 0, 1e6), m: mass(region?.m_eff, fallbackMass)
    }));
    const lead = explicit => ({ V: volt(explicit?.V), m: mass(explicit?.m_eff, fallbackMass) });
    const a = left ? lead(left) : stack.length && !stack[0].width ? stack.shift() : lead();
    const b = right ? lead(right) : stack.length && !stack.at(-1).width ? stack.pop() : lead();
    const energy = grid(E, 0.001, 0.6), T = [], R = [], matrix = new Float64Array(5);
    for (const e of energy) {
      let transmission = 0;
      if (e > a.V && e > b.V) {
        const yl = Math.sqrt((e - a.V) / (a.m * KE)), yr = Math.sqrt((e - b.V) / (b.m * KE));
        layerMatrix(e, stack, matrix);
        const [A, B, C, D, logScale] = matrix;
        const norm = Math.hypot(C - yl * yr * B, yl * D + yr * A);
        transmission = Math.exp(Math.min(0, Math.log(4 * yl * yr) - 2 * (Math.log(norm) + logScale)));
      }
      T.push(transmission); R.push(1 - transmission);
    }
    return { E: energy, T, R };
  }

  // Rectangular Kronig–Penney with mass jumps: cos(Kd)=½tr(Mbarrier Mwell).
  // Allowed minibands found from the periodic/antiperiodic roots (same state as transfer).
  function superlattice({ Lw, Lb, V0, m_eff, m_w, m_b, Emax, nBands } = {}) {
    const w = nm(Lw, 8), b = nm(Lb, 3), depth = val(V0, 0.3, 0, 100);
    const mw = mass(m_w, mass(m_eff)), mb = mass(m_b, mass(m_eff));
    const count = Math.round(val(nBands, 6, 1, 12)), unit = KE * Math.PI ** 2 / (w * Math.sqrt(mw) + b * Math.sqrt(mb)) ** 2;
    const top = val(Emax, depth + unit * (count + 1) ** 2, 1e-8, 1e5);
    const minibands = [];
    if (!depth && mw === mb) {
      for (let i = 0; i < count && unit * i * i < top; i++) minibands.push([unit * i * i, Math.min(top, unit * (i + 1) ** 2)]);
      return minibands;
    }
    const cell = [{ V: 0, width: w, m: mw }, { V: depth, width: b, m: mb }], scratch = new Float64Array(5);
    const discriminant = energy => {
      layerMatrix(energy, cell, scratch);
      const scaled = (scratch[0] + scratch[3]) / 2;
      return scaled * Math.exp(Math.min(500, scratch[4]));
    };
    const roots = [0];
    // Pair sign-separated extrema of Δ−1 and Δ+1, including tunneling-narrow intervals.
    // Scan roughly uniformly in √E, with extra samples around the barrier threshold.
    const all = linspace(0, Math.sqrt(top), 241).map(x => x * x);
    if (depth < top) all.push(depth);
    const samples = all.sort((a, b) => a - b).map(e => [e, discriminant(e)]);
    const refined = [];
    for (let i = 1; i < samples.length - 1; i++) {
      const [x, y] = samples[i], [a, fa] = samples[i - 1], [b, fb] = samples[i + 1];
      if ((y < fa && y < fb && y > -1.2) || (y > fa && y > fb && y < 1.2)) {
        let lo = a, hi = b;
        const sign = y < fa ? 1 : -1;
        for (let j = 0; j < 20; j++) {
          const l = (2 * lo + hi) / 3, r = (lo + 2 * hi) / 3;
          if (sign * discriminant(l) < sign * discriminant(r)) hi = r;
          else lo = l;
        }
        const p = (lo + hi) / 2;
        if (Math.abs(p - x) > 1e-14) refined.push([p, discriminant(p)]);
      }
    }
    samples.push(...refined);
    samples.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < samples.length; i++) {
      const [lo, a] = samples[i - 1], [hi, b] = samples[i];
      for (const target of [-1, 1]) {
        if ((a - target) * (b - target) < 0) {
          roots.push(bisect(lo, hi, e => Math.sign(b - a) * (discriminant(e) - target), 42));
        } else if (b === target) roots.push(hi);
      }
    }
    roots.push(top);
    roots.sort((a, b) => a - b);
    for (let i = 1; i < roots.length && minibands.length < count; i++) {
      const lo = roots[i - 1], hi = roots[i];
      if (hi > lo && Math.abs(discriminant((lo + hi) / 2)) <= 1) minibands.push([lo, hi]);
    }
    return minibands;
  }

  // Rectangular Dirichlet box, separable E=Σħ²π²n_i²/(2mL_i²) (Griffiths).
  // A null or zero dimension is unconfined; group energy ties and return first nLevels edges.
  function box({ Lx = 10, Ly = 10, Lz = 10, m_eff, nLevels } = {}) {
    const a = KE * Math.PI ** 2 / mass(m_eff);
    const confinement = [Lx, Ly, Lz].map(value => value ? a / nm(value, 10) ** 2 : 0);
    const count = Math.round(val(nLevels, 12, 1, 24)), states = [];
    const bound = confinement.map(value => value ? count + 1 : 0);
    // No candidate can enter the first N edges above the first N states of the softest axis.
    const soft = Math.min(...confinement.filter(Boolean));
    const limit = confinement.reduce((a, b) => a + b, 0) + (Number.isFinite(soft) ? soft * (count * count - 1) : 0);
    for (let i = Math.sign(bound[0]); i <= bound[0]; i++) for (let j = Math.sign(bound[1]); j <= bound[1]; j++) {
      const base = confinement[0] * i * i + confinement[1] * j * j;
      for (let l = Math.sign(bound[2]); l <= bound[2]; l++) {
        const E = base + confinement[2] * l * l;
        if (E > limit * (1 + 1e-12)) break;
        states.push({ E, n: [i, j, l] });
      }
    }
    states.sort((a, b) => a.E - b.E);
    const levels = [];
    for (const { E, n } of states) {
      const last = levels.at(-1);
      if (last && Math.abs(last.E - E) <= 1e-10 * Math.max(1e-9, Math.abs(E))) {
        last.degeneracy++;
        last.states.push(n);
      } else if (levels.length < count) levels.push({ E, degeneracy: 1, states: [n] });
      else break;
    }
    return levels;
  }

  // Landau + Zeeman energies (2DEG): (n+½)ħωc±gμB B/2, degeneracy per spin e|B|/h.
  // Gaussian disorder DOS; thermal broadening π kT/√3. Phenomenological mobility edges produce
  // localized plateaus (von Klitzing); only Zeeman-resolved levels give odd-ν steps.
  function landau({ B_T, m_eff, ns, T, Gamma_meV, g, E, B_ref_T, mu_cms } = {}) {
    const m = mass(m_eff, 0.067), sheet = ns === 0 ? 0 : val(ns, 3e11, 1e-20, 1e23);
    const tempWidth = Math.PI / Math.sqrt(3) * k * thermal(T ?? 1.5);
    const gamma = val(Gamma_meV, 0.3, 0.001, 100) * 1e-3, width = Math.hypot(gamma, tempWidth);
    const zeeman = Math.abs(volt(g, -0.44)) * hbar / (2 * m0), orbital = hbar / (m0 * m);
    const Rk = h / (q * q), sheetField = sheet * 1e4 * h / q;
    const base = sheet ? 1 / (q * sheet * val(mu_cms, 1e5, 1, 1e9)) : Rk;
    const sample = B => {
      const b = Math.abs(B) >= 1e-10 ? Math.abs(B) : 0, nu = b ? sheetField / b : 0;
      if (!b || !sheet) return { nu, rho_xx: base, rho_xy: 0, plateau: 0 };
      const split = Math.min(0.98 * orbital, zeeman) * b;
      const step = split > width ? 1 : 2, gap = (step === 1 ? Math.min(split, orbital * b - split) : orbital * b) || width;
      const contrast = clip((gap / width - 1) / 1.5, 0, 1), coord = nu / step;
      const fraction = coord - Math.floor(coord), nearest = Math.round(coord) * step;
      const half = clip(0.38 * width / gap, 0.055, 0.5);
      const x = clip((fraction - 0.5 + half) / (2 * half), 0, 1);
      const transition = x * x * (3 - 2 * x), center = Math.floor(coord) * step;
      const hallFilling = center + transition * step;
      const ideal = nearest && hallFilling > 0.5 ? Rk / hallFilling : Rk / nu;
      const rho_xy = Math.sign(B) * (contrast * ideal + (1 - contrast) * Rk / nu);
      const rho_xx = base * (1 - contrast) + Rk * 0.12 * contrast * 4 * transition * (1 - transition) / Math.max(1, nu);
      return { nu, rho_xx, rho_xy, plateau: contrast === 1 && (x === 0 || x === 1) ? nearest : 0 };
    };
    const sweep = isGrid(B_T);
    const field = sweep ? grid(B_T, 0, 12) : volt(B_T, 6);
    const B_ref = Math.abs(volt(B_ref_T, sweep ? field.find(b => b !== 0) ?? 0 : field));
    const fermi = 2 * Math.PI * KE / m * sheet * 1e-14;
    const E_eV = grid(E, 0, Math.max(0.02, fermi + 4 * orbital * B_ref + 3 * gamma));
    const spacing = B_ref * orbital, split = B_ref * zeeman / 2, levels = [];
    if (spacing) {
      const max = Math.ceil((Math.max(...E_eV, 0) + split + 6 * gamma) / spacing);
      for (let i = 0; i < Math.min(100, max); i++) levels.push((i + 0.5) * spacing - split, (i + 0.5) * spacing + split);
      levels.sort((a, b) => a - b);
    }
    const degeneracy_cm2 = q * B_ref / (h * 1e4);
    const amplitude = degeneracy_cm2 / (Math.sqrt(2 * Math.PI) * gamma);
    const unresolved = spacing < gamma / 2 && split < gamma;
    const continuum = m * 1e14 / (2 * Math.PI * KE);
    const dos = E_eV.map(e => unresolved ? e < 0 ? 0 : continuum :
      amplitude * levels.reduce((sum, v) => {
        const x = (e - v) / gamma;
        return Math.abs(x) < 8 ? sum + Math.exp(-0.5 * x * x) : sum;
      }, 0));
    const curves = { B_T: field, B_ref_T: B_ref, E: E_eV, levels, dos, degeneracy_cm2 };
    if (!sweep) return { ...curves, ...sample(field) };
    const runs = field.map(sample);
    for (const key of ['nu', 'rho_xx', 'rho_xy', 'plateau']) curves[key] = runs.map(run => run[key]);
    return curves;
  }

  // Boltzmann parabolic band with τ(E)∝E^r: S=±(k/q)[r+5/2+ln(Nedge/N)] (Lundstrom).
  // Use away from degeneracy. Kelvin relation Π=ST.
  function seebeck({ mat: id, N, carrier, T, r } = {}) {
    const medium = bulk(id), tempK = temp(T), hole = holes(carrier), n = doping(N);
    const Nedge = (hole ? Nv : Nc)(medium, tempK);
    const S = (hole ? 1 : -1) * k * (val(r, -0.5, -1.49, 4) + 2.5 + Math.log(Nedge / n));
    return { S, Pi: S * tempK };
  }

  // Isotropic Drude two-carrier tensor with open Hall circuit; single band has zero transverse MR.
  // Geometric response suppresses the Hall field and yields (μB)^2 (Ashcroft & Mermin).
  function mr({ mu, mu_p, n, p, B_T, model = 'two-band' } = {}) {
    const a = val(mu, 1400, 0, 1e9) * 1e-4, b = val(mu_p, 450, 0, 1e9) * 1e-4, B = volt(B_T, 1);
    if (model === 'single') return 0;
    if (model === 'geometric') return (a * B) ** 2;
    const ne = density(n, 1e16), ph = density(p, 1e16);
    const denom = (ne * a + ph * b) ** 2 + ((ne - ph) * a * b * B) ** 2;
    return denom ? ne * ph * a * b * ((a + b) * B) ** 2 / denom : 0;
  }

  // Smith (1954) cubic linear piezoresistance, lightly doped bulk at room temperature.
  function piezoCoeffs(id, carrier) {
    const coefficients = {
      si: [[-102.2, 53.4, -13.6], [6.6, -1.1, 138.1]],
      ge: [[-5.2, -5.5, -138.7], [-3.7, 3.2, 96.7]]
    };
    const [a, b, c] = coefficients[mat(id).id]?.[Number(holes(carrier))] || [0, 0, 0];
    return { pi11: a * 1e-11, pi12: b * 1e-11, pi44: c * 1e-11 };
  }
  function dRR({ mat: id, carrier, stress_MPa, dir, current } = {}) {
    const u = direction(dir ?? [1, 1, 0]), v = current === undefined ? u : direction(current);
    const { pi11, pi12, pi44 } = piezoCoeffs(id, carrier ?? 'p');
    let dot = 0, diagonal = 0;
    for (let j = 0; j < 3; j++) { const uv = u[j] * v[j]; dot += uv; diagonal += uv * uv; }
    return volt(stress_MPa, 50) * 1e6 * (pi12 + (pi11 - pi12 - pi44) * diagonal + pi44 * dot * dot);
  }

  // 3D Mott variable-range hopping σ=σ0 exp[−(T0/T)^(1/4)]; localized states, no Coulomb gap.
  const vrh = ({ T, T0, sigma0 } = {}) =>
    val(sigma0, 1, 0, 1e20) * Math.exp(-((val(T0, 1e7, 0, 1e20) / thermal(T)) ** 0.25));

  // Symmetric exponential band tails between mobility edges, shifted energy Ev=0 (Mott & Davis).
  function amorphDos({ Eg: gap, Eu, E, D0 } = {}) {
    const mobilityGap = val(gap, 1.7, 0.001, 100), urbach = val(Eu, 0.05, 1e-5, 10);
    const energy = grid(E, -0.25, mobilityGap + 0.25), densityScale = val(D0, 1, 0, 1e25);
    const valence = energy.map(e => densityScale * Math.exp(-Math.max(0, e) / urbach));
    const conduction = energy.map(e => densityScale * Math.exp(-Math.max(0, mobilityGap - e) / urbach));
    return { E: energy, valence, conduction, dos: valence.map((value, i) => value + conduction[i]), Ev: 0, Ec: mobilityGap };
  }

  const pi = Math.PI, tau = 2 * pi, mu0 = 1.25663706127e-6, epsSI = eps0 * 100;
  const amu = 1.66053906892e-27, a0SI = 5.29177210544e-11, muB = q * hbar / (2 * m0), kSI = k * q;
  const K = Object.freeze({ ...C, e: q, eps0: epsSI, kB: kSI, kB_eV: k, mu0, muB, muB_eV: muB / q,
    amu, a0: a0SI, me: m0, NA: 6.02214076e23, Phi0: h / (2 * q), RK: h / q ** 2, L0: pi ** 2 * k ** 2 / 3 });
  const absoluteT = (value, fallback = 300) => val(value, fallback, 0, 1e6);
  const kelvin = (value, fallback = 300) => Math.max(1e-9, absoluteT(value, fallback));
  const dot3 = (left, right) => left.reduce((sum, value, index) => sum + value * (right[index] ?? 0), 0);
  const cross3 = ([x, y, z = 0], [u, v, w = 0]) => [y * w - z * v, z * u - x * w, x * v - y * u];
  const scaleVec = (vector, factor) => vector.map(value => value * factor);
  function simpson(fn, lo, hi, count = 96) {
    const step = (hi - lo) / count;
    let sum = fn(lo) + fn(hi);
    for (let i = 1; i < count; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * step);
    return sum * step / 3;
  }

  /** Primitive direct vectors; ideal unstrained lattices (Kittel, ch. 1). */
  function primitive(type = 'sc', a = 1) {
    const vectors = {
      sc: [[1,0,0],[0,1,0],[0,0,1]], bcc: [[-0.5,0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,-0.5]],
      fcc: [[0,0.5,0.5],[0.5,0,0.5],[0.5,0.5,0]], hcp: [[1,0,0],[-0.5,Math.sqrt(3)/2,0],[0,0,Math.sqrt(8/3)]],
      square: [[1,0],[0,1]], hex2d: [[1,0],[0.5,Math.sqrt(3)/2]], rect2d: [[1,0],[0,1.5]], oblique2d: [[1,0],[0.4,1.2]]
    };
    const [a1,a2,a3] = (vectors[type] || vectors.sc).map(vector => scaleVec(vector, positive(a, 1, 1e9)));
    return a3 ? { a1,a2,a3 } : { a1,a2 };
  }
  /** Reciprocal dual basis, a_i·b_j=2πδ_ij; requires independent vectors (Kittel, ch. 2). */
  function reciprocal(a1 = [1,0], a2 = [0,1], a3) {
    if (a3) {
      const normal = cross3(a2,a3), volume = dot3(a1,normal);
      const factor = volume ? tau / volume : 0;
      return { b1:scaleVec(normal,factor), b2:scaleVec(cross3(a3,a1),factor), b3:scaleVec(cross3(a1,a2),factor) };
    }
    const normal = cross3(a1,a2), area2 = dot3(normal,normal), dimensions = Math.max(a1.length,a2.length);
    const factor = area2 ? tau / area2 : 0;
    return { b1:scaleVec(cross3(a2,normal).slice(0,dimensions),factor), b2:scaleVec(cross3(normal,a1).slice(0,dimensions),factor) };
  }
  /** Hard-sphere contact geometry in conventional cells (Kittel, ch. 1). */
  function packing(type = 'fcc') {
    const [f,z,nPerCell] = ({ sc:[pi/6,6,1], bcc:[Math.sqrt(3)*pi/8,8,2], fcc:[pi/(3*Math.sqrt(2)),12,4],
      hcp:[pi/(3*Math.sqrt(2)),12,6], diamond:[Math.sqrt(3)*pi/16,4,8] })[type] || [0,0,0];
    return { f,z,nPerCell };
  }
  /** Voronoi half planes x·R≤|R|²/2 of a Gauss-reduced planar lattice (Kittel, ch. 1). */
  function wignerSeitz2d(a1 = [1,0], a2 = [0,1]) {
    if (!Number.isFinite(a1[0]*a2[1]-a1[1]*a2[0]) || a1[0]*a2[1] === a1[1]*a2[0]) return [];
    let u = a1.slice(0,2), v = a2.slice(0,2);
    for (let pass = 0; pass < 40; pass++) {
      if (dot3(u,u)>dot3(v,v)) [u,v]=[v,u];
      const multiple = Math.round(dot3(u,v)/dot3(u,u));
      if (!multiple) break;
      v = v.map((value,index) => value-multiple*u[index]);
    }
    const radius = Math.hypot(...u)+Math.hypot(...v);
    let vertices = [[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]];
    for (const i of [-1,0,1]) for (const j of [-1,0,1]) {
      if (!i && !j) continue;
      const normal = u.map((value,index) => i*value+j*v[index]), cutoff = dot3(normal,normal)/2;
      vertices = vertices.flatMap((start,index) => {
        const end = vertices[(index+1)%vertices.length], first = dot3(start,normal)-cutoff, last = dot3(end,normal)-cutoff;
        const result = first <= 0 ? [start] : [];
        if (first*last < 0) result.push(start.map((value,axis) => value+(end[axis]-value)*first/(first-last)));
        return result;
      });
    }
    return vertices.filter((point,index) => {
      const next = vertices[(index+1)%vertices.length];
      return Math.hypot(point[0]-next[0],point[1]-next[1]) > 8*Number.EPSILON*radius;
    });
  }
  /** Standard symmetry coordinates in Cartesian 2π/a (Bradley & Cracknell, cubic/hexagonal BZ). */
  function bzPoints(type = 'fcc') {
    return ({ sc:{Γ:[0,0,0],X:[0.5,0,0],M:[0.5,0.5,0],R:[0.5,0.5,0.5]},
      bcc:{Γ:[0,0,0],H:[0,0,1],N:[0,0.5,0.5],P:[0.5,0.5,0.5]},
      fcc:{Γ:[0,0,0],X:[0,1,0],W:[0.5,1,0],L:[0.5,0.5,0.5],K:[0.75,0.75,0],U:[0.25,1,0.25]},
      square:{Γ:[0,0],X:[0.5,0],M:[0.5,0.5]}, hex2d:{Γ:[0,0],M:[0.5,1/(2*Math.sqrt(3))],K:[2/3,0]} })[type] || {};
  }
  /** Kinematic structure amplitude Σf exp(2πi h·r); no multiple scattering (Kittel, ch. 2). */
  function structureFactor({ basis = [], hkl = [0,0,0] } = {}) {
    let re = 0, im = 0;
    for (const {f = 1,r = [0,0,0]} of basis) {
      const phase = tau*dot3(r,hkl);
      re += f*Math.cos(phase); im += f*Math.sin(phase);
    }
    return { re,im,F2:re*re+im*im };
  }
  const cromerMann = {
    1:[.493002,.322912,.140191,.04081,10.5109,26.1257,3.14236,57.7997,.003038],
    6:[2.31,1.02,1.5886,.865,20.8439,10.2075,.5687,51.6512,.2156],
    8:[3.0485,2.2868,1.5463,.867,13.2771,5.7011,.3239,32.9089,.2508],
    11:[4.7626,3.1736,1.2674,1.1128,3.285,8.8422,.3136,129.424,.676],
    13:[6.4202,1.9002,1.5936,1.9646,3.0387,.7426,31.5472,85.0886,1.1151],
    14:[6.2915,3.0353,1.9891,1.541,2.4386,32.3337,.6785,81.6937,1.1407],
    17:[11.4604,7.1964,6.2556,1.6455,.0104,1.1662,18.5194,47.7784,-9.5574],
    19:[8.2186,7.4398,1.0519,.8659,12.7949,.7748,213.187,41.6841,1.4228],
    26:[11.7695,7.3573,3.5222,2.3045,4.7611,.3072,15.3535,76.8805,1.0369],
    29:[13.338,7.1676,5.6158,1.6735,3.5828,.247,11.3966,64.8126,1.191],
    31:[15.2354,6.7006,4.3591,2.9623,3.0669,.2412,10.7805,61.4135,1.7189],
    33:[16.6723,6.0701,3.4313,4.2779,2.6345,.2647,12.9479,47.7972,2.531]
  };
  /** Neutral elastic X-ray f=Σa_i exp(−b_i s²)+c, 0≤s≤2 Å⁻¹ (ITC Vol. C, Table 6.1.1.4). */
  function formFactor(Z, s_invA = 0) {
    const row = cromerMann[Z];
    if (!row) return 0;
    const square = val(s_invA,0,-2,2)**2;
    return row[8]+row.slice(0,4).reduce((sum,value,index) => sum+value*Math.exp(-row[index+4]*square),0);
  }
  /** Scherrer D=Kλ/(β cos θ); size broadening only, instrument corrected (Scherrer, 1918). */
  function scherrer({lambda_nm=.15406,fwhm_deg=.2,twoTheta_deg=28.44,K:shape=.9} = {}) {
    return shape*lambda_nm/(positive(fwhm_deg,.2)*pi/180*Math.cos(val(twoTheta_deg,28.44,0,179.999)*pi/360));
  }
  /** Isotropic harmonic Debye displacement including zero point; intensity exp(−G²⟨uₓ²⟩) (Warren). */
  function debyeWaller({T=300,thetaD=343,M_amu=63.546,d_nm=.2} = {}) {
    const theta=positive(thetaD,343), ratio=absoluteT(T)/theta;
    const occupation = ratio ? (ratio > 1 ? ratio*simpson(x => x ? (x/ratio)/Math.expm1(x/ratio) : 1,0,1) :
      ratio**2*simpson(x => x ? x/Math.expm1(x) : 1,0,Math.min(40,1/ratio))) : 0;
    const u2_A2=3*hbar**2/(positive(M_amu,63.546)*amu*kSI*theta)*(.25+occupation)*1e20;
    return {u2_A2,B_A2:8*pi*pi*u2_A2,factor:Math.exp(-((tau/(10*positive(d_nm,.2)))**2)*u2_A2)};
  }
  /** Lennard–Jones 12–6 pair U=4ε(y¹²−y⁶), F=−dU/dr; classical pair model (Kittel, ch. 3). */
  function lj({eps_eV=.01,sigma_nm=.34,r_nm=.38} = {}) {
    const distance=positive(r_nm,.38), sixth=(sigma_nm/distance)**6;
    return {U:4*eps_eV*sixth*(sixth-1),F:24*eps_eV*sixth*(2*sixth-1)/distance};
  }
  /** Pair-additive LJ lattice at zero pressure; B=−8U₀/V (Kittel, ch. 3; lattice sums by cubic geometry). */
  function ljCrystal({eps_eV=.01,sigma_nm=.34,lattice='fcc'} = {}) {
    const [A6,A12,volumeFactor]=({fcc:[14.45392,12.13188,1/Math.sqrt(2)],bcc:[12.2533,9.11418,4/(3*Math.sqrt(3))],sc:[8.401924,6.202149,1]})[lattice] || [14.45392,12.13188,1/Math.sqrt(2)];
    const r0_nm=positive(sigma_nm,.34)*(2*A12/A6)**(1/6), U0_eV_per_atom=-eps_eV*A6*A6/(2*A12);
    return {r0_nm,U0_eV_per_atom,B_GPa:-8*U0_eV_per_atom*q*1e18/(volumeFactor*r0_nm**3),A6,A12};
  }
  /** Evjen neutral cubes with half weight per boundary face and a paired ion potential difference (Evjen, 1932). */
  function evjenTable(structure, count) {
    const stride=structure==='nacl'?1:structure==='cscl'?2:4, limit=count*stride;
    const neighbors=[];
    for(const dx of [-1,1]) for(const dy of [-1,1]) for(const dz of [-1,1]) {
      if(structure==='cscl'||dx*dy*dz===1) neighbors.push([dx,dy,dz]);
    }
    const inner=Array(count+1).fill(0), edge=Array(count+1).fill(0);
    const step=structure==='nacl'?1:2;
    const radial=(x,y,z)=>x||y||z?1/Math.sqrt(x*x+y*y+z*z):0;
    for (let x=-limit;x<=limit;x+=step) for (let y=-limit;y<=limit;y+=step) {
      for (let z=-limit;z<=limit;z+=step) {
        const radius=Math.max(Math.abs(x),Math.abs(y),Math.abs(z));
        if ((!radius && structure==='nacl') || (structure==='zincblende' && (x+y+z)%4)) continue;
        const distance=radial(x,y,z);
        let value=((x+y+z)&1)?distance:-distance;
        if(structure!=='nacl') {
          let normal=0, shifted=0;
          for(const [dx,dy,dz] of neighbors) {
            normal+=radial(x+dx,y+dy,z+dz);
            shifted+=radial(x+dx-1,y+dy-1,z+dz-1);
          }
          value=Math.sqrt(3)*.5*((normal-shifted)/neighbors.length-distance+radial(x-1,y-1,z-1));
        }
        const shell=Math.ceil(radius/stride);
        if (radius%stride) inner[shell]+=value;
        else {
          if(shell<count) inner[shell+1]+=value;
          edge[shell]+=value/2**(Number(Math.abs(x)===radius)+Number(Math.abs(y)===radius)+Number(Math.abs(z)===radius));
        }
      }
    }
    let running=0;
    return edge.slice(1).map((value,index) => (running+=inner[index+1])+value);
  }
  const evjen = Object.fromEntries(['nacl','cscl','zincblende'].map(name => [name,evjenTable(name,12)]));
  /** Signed electrostatic magnitude, cubic Evjen or end-weighted alternating chain (Kittel, ch. 3). */
  function madelung(structure='nacl',nShells) {
    const count=Math.round(val(nShells,structure==='chain'?128:12,1,structure==='chain'?400:12));
    let sum=0;
    const partial=structure==='chain'?Array.from({length:count},(_,index) => {
      const term=(index%2?-2:2)/(index+1); sum+=term; return sum-term/2;
    }):(Object.hasOwn(evjen,structure)?evjen[structure]:evjen.nacl).slice(0,count);
    return {alpha:partial.at(-1),partial};
  }
  /** Born–Mayer U=−A/R+D exp(−R/ρ), zero force at R₀, NaCl pair volume 2R³ (Kittel, ch. 3). */
  function bornMayer({alpha=1.74756,R0_nm=.282,rho_nm=.032} = {}) {
    const radius=positive(R0_nm,.282), ratio=positive(rho_nm,.032)/radius, attraction=alpha*q/(4*pi*epsSI)*1e9/radius;
    return {U0_eV_per_pair:-attraction*(1-ratio),B_GPa:attraction*(1/ratio-2)*q*1e18/(18*radius**3)};
  }
  /** H₂⁺ fixed-nuclei 1s LCAO energies relative to H+p; not a quantitative neutral H₂ curve (Atkins). */
  function h2({R_A=1.06} = {}) {
    const r=val(R_A,1.06,.005,100)/(.529177210544), decay=Math.exp(-r), overlap=decay*(1+r+r*r/3);
    const coulomb=-1/r+(1+1/r)*decay*decay, exchange=-(1+r)*decay;
    return {Eb_eV:27.211386*(1/r+(coulomb+exchange)/(1+overlap)),Ea_eV:27.211386*(1/r+(coulomb-exchange)/(1-overlap))};
  }
  /** Representative ambient cubic single-crystal moduli and densities (CRC Handbook, Elastic Constants of Single Crystals/density tables; model: Kittel, ch. 4). */
  function cubic(mat='Cu') {
    const [C11,C12,C44,rho_kgm3]=({cu:[168.4,121.4,75.4,8960],al:[107.3,60.9,28.3,2700],si:[165.7,63.9,79.6,2329],
      nacl:[48.7,12.4,12.6,2165],w:[522.4,204.4,160.8,19250],fe:[231.4,134.7,116.4,7874]})[String(mat).toLowerCase()] || [168.4,121.4,75.4,8960];
    return {C11,C12,C44,rho_kgm3};
  }
  function symmetric3(d0,d1,d2,o01,o02,o12) {
    const mean=(d0+d1+d2)/3;
    const scale=Math.sqrt(((d0-mean)**2+(d1-mean)**2+(d2-mean)**2+2*(o01**2+o02**2+o12**2))/6);
    if (!scale) return [mean,mean,mean];
    const a=(d0-mean)/scale,b=(d1-mean)/scale,c=(d2-mean)/scale,p=o01/scale,r=o02/scale,s=o12/scale;
    const angle=Math.acos(clip((a*b*c+2*p*r*s-a*s*s-b*r*r-c*p*p)/2,-1,1))/3;
    const high=mean+2*scale*Math.cos(angle), low=mean+2*scale*Math.cos(angle+tau/3);
    return [high,3*mean-high-low,low];
  }
  function longitudinalFirst(matrix,axis) {
    const eigenvalues=symmetric3(...matrix), norm=Math.hypot(...axis);
    if (!norm) return eigenvalues;
    const unit=axis.map(value=>value/norm), [ux,uy,uz]=unit, [xx,yy,zz,xy,xz,yz]=matrix;
    const product=[xx*ux+xy*uy+xz*uz,xy*ux+yy*uy+yz*uz,xz*ux+yz*uy+zz*uz];
    const moment=dot3(unit,product), second=dot3(product,product);
    const tolerance=Math.max(1e-15,Math.max(...eigenvalues.map(Math.abs))*1e-7);
    let longitudinal=0, best=-1;
    for (let index=0;index<3;index++) {
      const eig=eigenvalues[index], first=eigenvalues[(index+1)%3], other=eigenvalues[(index+2)%3];
      const nearFirst=Math.abs(eig-first)<tolerance, nearOther=Math.abs(eig-other)<tolerance;
      if (nearFirst && nearOther) continue;
      const projection=nearFirst?(moment-other)/(eig-other):nearOther?(moment-first)/(eig-first)
        :(second-(first+other)*moment+first*other)/((eig-first)*(eig-other));
      if (projection>best) {best=projection;longitudinal=index;}
    }
    return [eigenvalues[longitudinal],...eigenvalues.filter((_,index)=>index!==longitudinal)];
  }
  /** Cubic Christoffel ρv²=eig(Cᵢⱼₖₗ nⱼnₗ), stable long-wave elastic medium (Kittel, ch. 4). */
  function soundSpeeds({C11=168.4,C12=121.4,C44=75.4,rho_kgm3=8960,dir=[1,0,0]} = {}) {
    const [x,y,z]=direction(dir), diagonal=C11-C44, coupling=C12+C44;
    const matrix=[C44+diagonal*x*x,C44+diagonal*y*y,C44+diagonal*z*z,coupling*x*y,coupling*x*z,coupling*y*z];
    const result=longitudinalFirst(matrix,[x,y,z])
      .map(value => Math.sqrt(Math.max(0,value)*1e9/positive(rho_kgm3,8960)));
    return Object.assign(result,{B:(C11+2*C12)/3,A:C11===C12?0:2*C44/(C11-C12)});
  }

  function symmetryPath(path, lookup, fallback, npts) {
    const requested = typeof path==='string'?path.split(/[-–>\s]+/):Array.isArray(path)?path:fallback;
    const getLabel = label => label==='G' || label==='Gamma' ? 'Γ' : label;
    let labels=requested.slice(0,400).map(getLabel).filter(label => Object.hasOwn(lookup,label));
    if (labels.length<2) labels=fallback.map(getLabel);
    const ticks=[{s:0,label:labels[0]}], coords=[lookup[labels[0]]], s=[0];
    const count=points(npts,150), segments=labels.length-1, steps=Math.max(count-1,segments);
    for (let index=0;index<segments;index++) {
      const from=lookup[labels[index]], to=lookup[labels[index+1]], delta=to.map((v,i)=>v-from[i]);
      const length=Math.hypot(...delta), start=s.at(-1), samples=Math.floor((index+1)*steps/segments)-Math.floor(index*steps/segments);
      for (let j=1;j<=samples;j++) {
        s.push(start+length*j/samples);
        coords.push(from.map((v,i)=>v+delta[i]*j/samples));
      }
      ticks.push({s:s.at(-1),label:labels[index+1]});
    }
    return {s,ticks,coords};
  }
  /** Harmonic nearest-neighbour chain ω=2√(C/M)|sin(ka/2)|; vg=dω/dk (Kittel, ch. 4). */
  function monatomic({M_amu=63.546,C_Nm=20,a_nm=.25,k:wave=0} = {}) {
    const scale=Math.sqrt(Math.max(0,C_Nm)/(positive(M_amu,63.546)*amu)), phase=wave*a_nm/2;
    const sine=Math.sin(phase);
    return {omega:2*scale*Math.abs(sine),vg:scale*a_nm*1e-9*Math.cos(phase)*(Math.sign(sine)||1)};
  }
  function fccMatrix(x,y,z) {
    const cx=Math.cos(pi*x),cy=Math.cos(pi*y),cz=Math.cos(pi*z);
    const sx=Math.sin(pi*x),sy=Math.sin(pi*y),sz=Math.sin(pi*z);
    return [4-2*cx*(cy+cz),4-2*cy*(cx+cz),4-2*cz*(cx+cy),2*sx*sy,2*sx*sz,2*sy*sz];
  }
  const fccEigen = (x,y,z) => symmetric3(...fccMatrix(x,y,z));
  const phononScale = (force,mass) => Math.sqrt(Math.max(0,force)/(positive(mass,63.546)*amu))/(tau*1e12);
  /** FCC dynamical matrix Σ_R C(1−cos k·R) R̂R̂ᵀ/M, central NN springs; classify by longitudinal projection (Born & Huang). */
  function fcc({path='G-X-W-L-G-K',npts=150,C1_Nm=20,M_amu=63.546,a_nm=.3615} = {}) {
    const {s,ticks,coords}=symmetryPath(path,bzPoints('fcc'),['G','X','W','L','G','K'],npts);
    const scale=phononScale(C1_Nm,M_amu), branches=[[],[],[]];
    for (const point of coords) {
      longitudinalFirst(fccMatrix(...point),point)
        .forEach((value,index)=>branches[index].push(scale*Math.sqrt(Math.max(0,value))));
    }
    return {s,ticks,branches,pol:coords.map(()=>['L','T','T'])};
  }
  /** Mode-count DOS (3 per atom): Debye continuum, exact 1D bin weights, or sampled FCC primitive BZ (Kittel, ch. 5). */
  function phononDOS({model='debye',npts=200,C1_Nm=20,C_Nm=C1_Nm,M_amu=63.546,thetaD=343,theta=thetaD} = {}) {
    const count=points(npts,200), scale=phononScale(model==='fcc'?C1_Nm:C_Nm,M_amu);
    const max=Math.max(1e-9,model==='debye'?positive(theta,343)*kSI/h/1e12:model==='fcc'?Math.sqrt(8)*scale:2*scale);
    const nu_THz=linspace(0,max,count), step=max/(count-1);
    let g;
    if (model==='fcc') {
      g=Array(count).fill(0);
      const gridSize=13;
      for (let i=0;i<gridSize;i++) for (let j=0;j<gridSize;j++) for (let l=0;l<gridSize;l++) {
        const x=(i+.5)/gridSize-.5,y=(j+.5)/gridSize-.5,z=(l+.5)/gridSize-.5;
        for (const value of fccEigen(-x+y+z,x-y+z,x+y-z)) {
          const position=clip(scale*Math.sqrt(Math.max(0,value))/step,0,count-1), bin=Math.floor(position);
          g[bin]+=1-(position-bin);
          if (bin+1<count) g[bin+1]+=position-bin;
        }
      }
    } else if (model==='chain') {
      g=nu_THz.map(nu => (Math.asin(clip((nu+step/2)/max,0,1))-Math.asin(clip((nu-step/2)/max,0,1)))/(nu===0||nu===max?.5:1));
    } else g=nu_THz.map(nu => (nu/max)**2);
    const area=step*(g.reduce((sum,v)=>sum+v,0)-(g[0]+g.at(-1))/2);
    return {nu_THz,g:g.map(value=>3*value/area)};
  }
  /** Bose–Einstein occupation 1/expm1(E/kBT), E>0; zero mode capped for display (Kittel, ch. 5). */
  function bose(E_eV=0,T=300) {
    return absoluteT(T) ? 1/Math.expm1(clip(E_eV/(k*kelvin(T)),1e-12,710)) : 0;
  }
  const oscillatorCv = ratio => ratio<1e-5 ? 1-ratio**2/12 : ratio**2*Math.exp(-ratio)/(-Math.expm1(-ratio))**2;
  /** Harmonic Cv/(3Nk), Debye acoustic continuum or Einstein oscillator (Kittel, ch. 5). */
  function cv({model='debye',T=300,theta=343} = {}) {
    if (model==='dulong') return 1;
    if (!absoluteT(T)) return 0;
    const ratio=positive(theta,343)/kelvin(T);
    if (model==='einstein') return oscillatorCv(Math.min(ratio,710));
    return simpson(x => 3*x*x*oscillatorCv(x*ratio),0,Math.min(1,40/ratio));
  }
  /** Classical local LJ well ⟨r−rₘ⟩, derivative via Boltzmann covariance; no dissociation (Kittel, ch. 5). */
  function expansion({eps_eV=.1,sigma_nm=.34,T=300} = {}) {
    const minimum=2**(1/6)*positive(sigma_nm,.34), excitation=k*absoluteT(T)/positive(eps_eV,.1);
    if (excitation<.0001) return {shift_nm:minimum*7*excitation/48,alpha_per_K:7*k/(48*positive(eps_eV,.1))};
    const lower=Math.max(.72,1-8*Math.sqrt(excitation/72)),upper=Math.min(1.5,1+12*Math.sqrt(excitation/72));
    let sum=0, first=0, energy=0, mixed=0;
    for (let i=0;i<=160;i++) {
      const r=lower+(upper-lower)*i/160, u=(r**-6-1)**2;
      const weight=(i===0||i===160?1:i%2?4:2)*Math.exp(-u/excitation);
      sum+=weight; first+=weight*(r-1); energy+=weight*u; mixed+=weight*(r-1)*u;
    }
    const mean=first/sum;
    return {shift_nm:minimum*mean,alpha_per_K:(mixed/sum-mean*energy/sum)/(excitation*kelvin(T)*(1+mean))};
  }
  /** Boundary + activated Umklapp mean free path with a 1 nm prefactor; schematic kinetic model (Kittel, ch. 5). */
  function thermalKappa({T=300,thetaD=343,L_m=1e-3,C_per_m3K=2e6,v_ms=3000,b=2} = {}) {
    const l_umklapp=1e-9*Math.exp(clip(thetaD/(positive(b,2)*kelvin(T)),0,80));
    const l_eff=1/(1/l_umklapp+1/positive(L_m,1e-3));
    return {kappa:C_per_m3K*v_ms*l_eff/3,l_umklapp,l_eff};
  }
  /** Spin-degenerate 3D free gas, kF³=3π²n and EF=ℏ²kF²/2m (Ashcroft & Mermin, ch. 2). */
  function fermiGas({n_m3=8.47e28,m_eff=1} = {}) {
    const density=positive(n_m3,8.47e28,1e33), mass=m0*positive(m_eff,1,1e4), kF_m=Math.cbrt(3*pi*pi*density);
    const EF_eV=hbar*hbar*kF_m*kF_m/(2*mass*q);
    return {kF_m,EF_eV,TF_K:EF_eV/k,vF_ms:hbar*kF_m/mass,rs_a0:Math.cbrt(3/(4*pi*density))/a0SI,g_EF_per_eV_m3:1.5*density/EF_eV};
  }
  /** 3D Sommerfeld chemical potential μ=EF[1−(π²/12)(T/TF)²]; use at T≪TF (Ashcroft & Mermin, ch. 2). */
  function fermiMu({EF_eV=7,T=300} = {}) { return EF_eV*(1-pi*pi/12*(k*absoluteT(T)/positive(EF_eV,7))**2); }
  /** Free-electron molar Sommerfeld γ, γ=(π²/2)RZ/TF; at low T (Ashcroft & Mermin, ch. 2). */
  function sommerfeldGamma({n_m3=8.47e28,Z=1} = {}) { return pi*pi/2*K.NA*kSI*Z/fermiGas({n_m3}).TF_K*1000; }
  /** Representative teaching values: Kittel 8e ch. 5 (ΘD), ch. 6 Tables 1–2 (gas and γ); Ashcroft & Mermin Tables 1.1, 2.3; CRC Handbook resistivity, lattice parameters and work-function tables. */
  const metals=Object.freeze(Object.fromEntries(Object.entries({
    Li:[3.61e-8,344,1.63,2.93,1,.351,'bcc'], Na:[4.75e-8,158,1.38,2.75,1,.429,'bcc'], K:[7.2e-8,91,2.08,2.30,1,.533,'bcc'],
    Cu:[1.68e-8,343,.695,4.65,1,.3615,'fcc'], Ag:[1.59e-8,225,.646,4.26,1,.4086,'fcc'], Au:[2.44e-8,165,.729,5.10,1,.4078,'fcc'],
    Al:[2.65e-8,428,1.35,4.28,3,.405,'fcc'], Fe:[9.71e-8,470,4.98,4.50,2,.2866,'bcc'], Pb:[2.20e-7,105,2.98,4.25,4,.495,'fcc'],
    Nb:[1.52e-7,275,7.80,4.30,1,.330,'bcc'], Zn:[5.90e-8,327,.64,4.33,2,.2665,'hcp',.4947], Mg:[4.39e-8,318,1.35,3.66,2,.3209,'hcp',.5211]
  }).map(([name,[rho_295K_Ohm_m,thetaD_K,gamma_mJ_molK2,W_eV,valence,a_nm,structure,c_nm]])=>{
    const n_m3=name==='Na'?2.65e28:valence*1e27*(structure==='hcp'?4/(Math.sqrt(3)*a_nm*a_nm*c_nm):(structure==='bcc'?2:4)/a_nm**3);
    return [name,Object.freeze({n_m3,rs_a0:fermiGas({n_m3}).rs_a0,rho_295K_Ohm_m,thetaD_K,gamma_mJ_molK2,W_eV,valence,a_nm,structure})];
  })));
  function opticalIndex(eps_re,eps_im) {
    const magnitude=Math.hypot(eps_re,eps_im), n=Math.sqrt(Math.max(0,(magnitude+eps_re)/2));
    const extinction=n && eps_re>=0 ? Math.abs(eps_im)/(2*n) : Math.sqrt(Math.max(0,(magnitude-eps_re)/2));
    const R=((n-1)**2+extinction**2)/((n+1)**2+extinction**2);
    return {n,k:extinction,R};
  }
  /** Isotropic Drude carrier response σ=σ₀/(1−iωτ), ε=ε∞+iσ/ε₀ω; local normal incidence (Ashcroft & Mermin, ch. 1). */
  function drudeAC({n_m3=8.47e28,tau_s=2.5e-14,m_eff=1,omega=1e15,eps_inf=1} = {}) {
    const frequency=positive(Math.abs(omega),1e15,1e22), time=positive(tau_s,2.5e-14,1), product=frequency*time;
    const sigma_re=n_m3*q*q*time/(m0*positive(m_eff,1))/(1+product*product),sigma_im=sigma_re*product;
    const eps_re=eps_inf-sigma_im/(epsSI*frequency),eps_im=sigma_re/(epsSI*frequency);
    return {sigma_re,sigma_im,eps_re,eps_im,R:opticalIndex(eps_re,eps_im).R};
  }
  /** Collisionless screened plasma edge ωp²=ne²/(mε₀ε∞) (Ashcroft & Mermin, ch. 1). */
  function plasma({n_m3=8.47e28,m_eff=1,eps_inf=1} = {}) {
    const omega_p=Math.sqrt(positive(n_m3,8.47e28,1e33)*q*q/(m0*positive(m_eff,1)*epsSI*positive(eps_inf,1)));
    return {omega_p,E_p_eV:hbar*omega_p/q,lambda_p_nm:tau*C.c*1e9/omega_p};
  }
  /** Wiedemann–Franz κe=L₀T/ρ, degenerate metal with essentially elastic scattering (Ashcroft & Mermin, ch. 2). */
  const wf=({T=300,rho_Ohm_m=1.68e-8}={})=>K.L0*absoluteT(T)/positive(rho_Ohm_m,1.68e-8);
  /** Ideal Richardson–Dushman J=A T²exp(−W/kBT), no barrier lowering (Richardson & Dushman). */
  const richardson=({W_eV=4.5,T=2000}={})=>1.2017e6*absoluteT(T)**2*Math.exp(-Math.max(0,W_eV)/(k*kelvin(T)));
  /** Triangular-barrier Fowler–Nordheim J=A F²/W exp(−B W³ᐟ²/F), no image correction (Fowler & Nordheim, 1928). */
  function fowlerNordheim({W_eV=4.5,F_Vnm=3} = {}) {
    const field=val(F_Vnm,3,0,1e6)*1e9, work=positive(W_eV,4.5);
    return field?1.541434e-6*field*field*Math.exp(-6.830890e9*work**1.5/field)/work:0;
  }
  /** One-orbital square/triangular or two-sublattice honeycomb hopping, orthogonal NN/NNN basis (Kittel, ch. 9). */
  function tb2d({lattice='square',t=1,t2=0,kx=0,ky=0,a=1} = {}) {
    const x=kx*a,y=ky*a;
    if (lattice==='square') return [-2*t*(Math.cos(x)+Math.cos(y))-4*t2*Math.cos(x)*Math.cos(y)];
    const nn=Math.cos(x)+2*Math.cos(x/2)*Math.cos(Math.sqrt(3)*y/2);
    if (lattice==='honeycomb') {
      const center=-2*t2*nn, split=Math.abs(t)*Math.sqrt(Math.max(0,3+2*nn));
      return [center-split,center+split];
    }
    return [-2*t*nn-2*t2*(Math.cos(Math.sqrt(3)*y)+2*Math.cos(1.5*x)*Math.cos(Math.sqrt(3)*y/2))];
  }
  /** Tight-binding high-symmetry path in 2π/a coordinates (Kittel, ch. 9). */
  function tbPath({lattice='square',t=1,t2=0,path,npts=150} = {}) {
    const square=lattice==='square', lookup=bzPoints(square?'square':'hex2d');
    const {s,ticks,coords}=symmetryPath(path,lookup,square?['G','X','M','G']:['G','K','M','G'],npts);
    const samples=coords.map(([kx,ky])=>tb2d({lattice,t,t2,kx:kx*tau,ky:ky*tau}));
    return {s,ticks,bands:samples[0].map((_,index)=>samples.map(sample=>sample[index]))};
  }
  /** Square separable periodic potential with Fourier coefficient V at ±Gx/±Gy; bounded plane-wave cutoff (Ashcroft & Mermin, ch. 9). */
  function nfe2d({V_eV=.2,kx=0,ky=0,a_nm=.4,nG=2} = {}) {
    const cutoff=Math.round(val(nG,2,1,6)), size=2*cutoff+1, G=tau/positive(a_nm,.4);
    const spectra=[kx,ky].map(wave=>{
      const re=new Float64Array(size*size),im=new Float64Array(size*size);
      for (let index=0;index<size;index++) {
        re[index*size+index]=hbar*hbar*1e18/(2*m0*q)*(wave+(index-cutoff)*G)**2;
        if (index) re[index*size+index-1]=re[(index-1)*size+index]=V_eV;
      }
      return eigenvalues(re,im,size);
    });
    return spectra[0].flatMap(ex=>spectra[1].map(ey=>ex+ey)).sort((left,right)=>left-right).slice(0,4);
  }

  /** Classical Langevin coth(x)−1/x; independent moments with continuous orientations (Kittel, ch. 11). */
  function langevin(x=0) { return Math.abs(x)<.05 ? x*(1/3-x*x/45+2*x**4/945) : 1/Math.tanh(x)-1/x; }
  /** Brillouin B_J=bL(bx)−cL(cx), b=(2J+1)/(2J), c=1/(2J); isolated quantum spins (Kittel, ch. 11). */
  function brillouin(J=.5,x=0) {
    const spin=val(J,.5,.5,100), c=1/(2*spin), b=1+c;
    return spin===.5 ? Math.tanh(x) : b*langevin(b*x)-c*langevin(c*x);
  }
  function brillouinSlope(J,x) {
    const c=1/(2*J),b=1+c;
    if (J===.5) return 1-Math.tanh(x)**2;
    if (Math.abs(x)<.01) return (b*b-c*c)/3-(b**4-c**4)*x*x/15;
    return (c/Math.sinh(c*x))**2-(b/Math.sinh(b*x))**2;
  }
  /** Independent moment magnetization and differential SI susceptibility ∂M/∂H (Kittel, ch. 11). */
  function paramagnet({J=.5,g=2,T=300,B_T=1,n_m3=1e28} = {}) {
    const spin=val(J,.5,.5,100), moment=g*muB*spin, temperature=kelvin(T), x=moment*B_T/(kSI*temperature);
    return {M_over_Ms:brillouin(spin,x),chi_SI:mu0*n_m3*moment**2/(kSI*temperature)*brillouinSlope(spin,x),
      curieC:mu0*n_m3*(g*muB)**2*spin*(spin+1)/(3*kSI)};
  }
  /** Weiss molecular field m=B_J(3J Tc m/[(J+1)T]+μB/kBT); stable field-aligned branch (Kittel, ch. 11). */
  function weiss({J=.5,Tc=300,T=250,B_T=0,g=2} = {}) {
    const spin=val(J,.5,.5,100), critical=positive(Tc,300), temperature=kelvin(T);
    const feedback=3*spin/(spin+1)*critical/temperature, fieldScale=g*muB*spin/(kSI*temperature), field=Math.abs(B_T)*fieldScale;
    if (!B_T && temperature===critical) return {m:0,chi:1e12};
    const magnitude=!field && temperature>critical?0:bisect(0,1,m=>m-brillouin(spin,feedback*m+field));
    const slope=brillouinSlope(spin,feedback*magnitude+field);
    return {m:(Math.sign(B_T)||1)*magnitude,chi:fieldScale*slope/Math.max(1e-14,1-feedback*slope)};
  }
  /** Two-sublattice molecular field, unit Curie constant and spin-½ staggered order (Kittel, ch. 12). */
  function neel({TN=300,theta_p=-TN,npts=201} = {}) {
    const critical=positive(TN,300), T=linspace(0,2*critical,points(npts,201)), uniform=1/Math.max(1e-9,critical-theta_p);
    const chi_perp=T.map(t=>t<=critical?uniform:1/Math.max(1e-9,t-theta_p));
    const chi_parallel=T.map((t,index)=>{
      if (t>=critical) return chi_perp[index];
      if (!t) return 0;
      const order=braggWilliams({Tc:critical,T:t}), slope=1-order*order;
      return slope/Math.max(1e-9,t-theta_p*slope);
    });
    return {T,chi_parallel,chi_perp};
  }
  /** Nearest-neighbour ferromagnet ℏω=2JSΣ(1−cos kᵢa), H=−JΣ per bond (Kittel, ch. 12). */
  function magnon({J_meV=10,S=.5,a_nm=.3,k:wave=0} = {}) {
    const components=Array.isArray(wave)?wave:[wave];
    return 2*J_meV*S*components.reduce((sum,value)=>sum+2*Math.sin(value*a_nm/2)**2,0);
  }
  /** 3D Bloch spin-wave law ΔM/M=ζ(3/2)(kBT/JS)³ᐟ²/(8π³ᐟ²S); dilute magnons (Kittel, ch. 12). */
  const blochT32=({J_meV=10,S=.5,T=10}={})=>2.61237535/(8*pi**1.5*positive(S,.5))*(1000*k*absoluteT(T)/positive(J_meV*S,5))**1.5;
  /** Free-gas Pauli response μ₀μB²g(EF), T≪TF (Ashcroft & Mermin, ch. 31). */
  const pauli=({n_m3=8.47e28,EF_eV=7}={})=>1.5*mu0*muB**2*n_m3/(q*positive(EF_eV,7));
  /** Larmor core diamagnetism −μ₀ne²Z⟨r²⟩/(6m), isotropic bound orbits (Kittel, ch. 11). */
  const larmor=({Z_eff=1,r2_A2=1,n_m3=1e28}={})=>-mu0*n_m3*q*q*Z_eff*r2_A2*1e-20/(6*m0);
  /** Two-current symmetric spin valve with no spin flips (Mott): parallel channels, series layers. */
  function gmr({rUp=1,rDown=3,config='P'} = {}) {
    const up=positive(rUp,1),down=positive(rDown,3), parallel=2*up*down/(up+down), antiparallel=(up+down)/2;
    return {R:config==='AP'?antiparallel:parallel,MR:(antiparallel-parallel)/parallel};
  }
  /** Representative bulk/engineering scales: Kittel 8e ch. 10 Tables 1–2 and penetration depth/coherence length sections; CRC Handbook superconducting materials tables. */
  const supercon=Object.freeze(Object.fromEntries(Object.entries({
    Al:[1.18,.0105,16,1600,.18,'I'],Sn:[3.72,.0305,34,230,.57,'I'],In:[3.41,.0282,24,360,.53,'I'],
    Pb:[7.19,.0803,37,83,1.35,'I'],Nb:[9.25,.40,39,38,1.55,'II'],Hg:[4.15,.0412,40,120,.82,'I'],V:[5.38,.23,48,44,.82,'II'],
    NbTi:[9.8,14,170,5,1.55,'II'],Nb3Sn:[18.3,26,90,3.5,3.1,'II'],MgB2:[39,16,100,5,7,'II'],YBCO:[92,100,150,1.8,20,'II']
  }).map(([name,[Tc_K,field,lambdaL_nm,xi_nm,gap0_meV,type]])=>[name,Object.freeze({Tc_K,
    [type==='I'?'Hc0_T':'Hc2_T']:field,lambdaL_nm,xi_nm,gap0_meV,type})])));
  /** Weak-coupling zero-temperature BCS gap Δ₀=1.764 kBTc (Bardeen, Cooper & Schrieffer, 1957). */
  const gap0=({Tc=9.25}={})=>1.764*k*absoluteT(Tc)*1000;
  /** Weak-coupling BCS gap from the regularized Matsubara self-consistency sum, isotropic s-wave (BCS, 1957). */
  function scGap({T=0,Tc=9.25} = {}) {
    const ratio=absoluteT(T,0)/positive(Tc,9.25);
    if (ratio>=1) return 0;
    if (ratio<=.08) return 1;
    const count=128, target=-Math.log(ratio), scale=1.764/(tau*ratio);
    return bisect(0,1,delta=>{
      const square=(scale*delta)**2;
      let sum=square/(4*count**2);
      for (let index=0;index<count;index++) {
        const frequency=index+.5, shifted=Math.sqrt(frequency**2+square);
        sum+=square/(frequency*shifted*(frequency+shifted));
      }
      return sum-target;
    },33);
  }
  /** Local London half-space screening B/B₀=exp(−x/λ), Meissner state (London & London, 1935). */
  const london=({lambda_nm=40,x_nm=0}={})=>Math.exp(-Math.max(0,x_nm)/positive(lambda_nm,40));
  /** Gorter–Casimir two-fluid λ/λ₀=(1−t⁴)^−½, superconducting side only (Kittel, ch. 10). */
  const lambdaT=({lambda0_nm=40,T=0,Tc=9.25}={})=>lambda0_nm/Math.sqrt(Math.max(1e-12,1-(absoluteT(T,0)/positive(Tc,9.25))**4));
  /** Dynes DOS convolved with −f′ for NIS tunneling; constant normal DOS and elastic tunneling (Dynes et al., 1978). */
  function didv({Delta_meV=1.5,T=0,V_mV=[0],Gamma_meV=0} = {}) {
    const voltages=V_mV.slice(0,400);
    const gap=Math.abs(Delta_meV), gamma=Math.abs(Gamma_meV), thermalEnergy=k*absoluteT(T,0)*1000;
    if (!gap) return voltages.map(()=>1);
    const primitiveDOS=energy=>{
      const real=energy*energy-gamma*gamma-gap*gap,imag=2*energy*gamma,magnitude=Math.hypot(real,imag);
      return Math.sign(energy)*(real>=0?Math.sqrt((magnitude+real)/2):Math.abs(imag)/Math.sqrt(2*(magnitude-real)));
    };
    const bins=80, weights=Array.from({length:bins},(_,index)=>{
      const z=-12+(index+.5)*24/bins; return 1/(4*Math.cosh(z/2)**2);
    });
    const normalization=weights.reduce((sum,value)=>sum+value,0);
    return voltages.map(voltage=>{
      if (thermalEnergy<1e-6) {
        const width=Math.max(gap*1e-5,1e-7);
        return (primitiveDOS(voltage+width/2)-primitiveDOS(voltage-width/2))/width;
      }
      const step=24*thermalEnergy/bins;
      let previous=primitiveDOS(voltage-12*thermalEnergy),sum=0;
      for (let index=0;index<bins;index++) {
        const next=primitiveDOS(voltage-12*thermalEnergy+(index+1)*step);
        sum+=(next-previous)*weights[index]; previous=next;
      }
      return sum/(normalization*step);
    });
  }
  /** Empirical thermodynamic critical field Hc(0)(1−t²), conventional superconductor (Kittel, ch. 10). */
  const hcT=({Tc=9.25,Hc0=.2,T=0}={})=>Hc0*Math.max(0,1-(absoluteT(T,0)/positive(Tc,9.25))**2);
  /** GL Hc2=√2κHc and London Hc1≈Hc(lnκ+0.5)/(√2κ), best at κ≫1 (Tinkham, ch. 5). */
  function typeII({kappa=5,Hc_T=.2} = {}) {
    const ratio=val(kappa,5,Math.SQRT1_2,1e6);
    return {Hc1:Hc_T*(Math.log(ratio)+.5)/(Math.SQRT2*ratio),Hc2:Math.SQRT2*ratio*Hc_T};
  }
  /** Identical junctions, negligible inductance: total Ic=2Ic,j|cos(πΦ/Φ₀)| (Tinkham, ch. 6). */
  function squid({Ic_uA=10,Phi_over_Phi0=0,beta_L=0} = {}) {
    const flux=pi*(Phi_over_Phi0%1), screening=val(beta_L,0,0,20)*pi/2;
    if (!screening) return 2*Ic_uA*Math.abs(Math.cos(flux));
    let peak=Math.abs(Math.cos(flux));
    const span=Math.min(screening,pi);
    for (let index=-256;index<=256;index++) {
      const offset=span*index/256, delta=flux+offset, sine=Math.sin(delta);
      if (!sine) continue;
      const cosine=-offset/(screening*sine);
      if(Math.abs(cosine)<=1 && 1+screening*cosine*Math.cos(delta)>0)
        peak=Math.max(peak,Math.sqrt(1-cosine*cosine)*Math.abs(Math.cos(delta)));
    }
    return 2*Ic_uA*peak;
  }
  /** Overdamped RSJ dc voltage, zero noise/capacitance (Tinkham, ch. 6). */
  const josephson=({Ic=1e-6,R=10,Ibias=2e-6}={})=>({Vavg:R*Math.sign(Ibias)*Math.sqrt(Math.max(0,(Math.abs(Ibias)-Math.abs(Ic))*(Math.abs(Ibias)+Math.abs(Ic))))});

  /** Lorentz local-field result εr=(1+2x)/(1−x), x=nα/(3ε₀)<1 (Kittel, ch. 13). */
  function clausiusMossotti({n_m3=1e28,alpha_SI=1e-39} = {}) {
    const ratio=n_m3*alpha_SI/(3*epsSI);
    return (1+2*ratio)/Math.max(1e-12,1-ratio);
  }
  /** Damped polar oscillator ε=ε∞+ωp²/(ω₀²−ω²−iγω), passive normal incidence (Kittel, ch. 13). */
  function lorentz({omega0=1,omegap=.7,gamma=.06,eps_inf=1,omega=1} = {}) {
    const real=(omega0-omega)*(omega0+omega),imag=Math.max(1e-15,Math.abs(gamma*omega));
    const strength=omegap**2/(real**2+imag**2);
    const eps_re=eps_inf+strength*real,eps_im=strength*imag;
    return {eps_re,eps_im,...opticalIndex(eps_re,eps_im)};
  }
  /** Finite-window KK PV with a subtracted numerator and analytical log term; ascending nonnegative frequencies (Jackson). */
  function kk({omega=[],eps_im=[],eps_inf=1} = {}) {
    const count=Math.min(omega.length,eps_im.length,400), low=omega[0], high=omega[count-1];
    if (count<2 || high<=low) return omega.slice(0,400).map(()=>eps_inf);
    return omega.slice(0,count).map((frequency,index)=>{
      const value=eps_im[index], width=high-low, inside=clip(frequency,low+width*1e-6,high-width*1e-6);
      const integrand=j=>{
        const coordinate=omega[j], denominator=(coordinate-frequency)*(coordinate+frequency);
        if (denominator) return coordinate*(eps_im[j]-value)/denominator;
        const before=Math.max(0,j-1),after=Math.min(count-1,j+1);
        const slope=(eps_im[after]-eps_im[before])/(omega[after]-omega[before]||1);
        return (frequency? .5:1)*slope;
      };
      let sum=0,previous=integrand(0);
      for (let j=1;j<count;j++) {const next=integrand(j);sum+=(previous+next)*(omega[j]-omega[j-1])/2;previous=next;}
      return eps_inf+2/pi*(sum+value/2*Math.log(Math.abs((high-inside)*(high+inside)/((low-inside)*(low+inside)))));
    });
  }
  /** Single-mode Lyddane–Sachs–Teller, ωL=ωT√(ε₀/ε∞), lossless polar lattice (Lyddane et al., 1941). */
  const lst=({omegaT=1,eps0=5.9,epsInf=2.25}={})=>omegaT*Math.sqrt(Math.max(0,eps0)/positive(epsInf,2.25));
  /** Scalar Landau F=aP²/2+bP⁴/4+cP⁶/6−EP, c>0 for b<0; uniform mean field (Kittel, ch. 13). */
  function landauFE({a0=1,Tc=1,b=1,c=1,T=.8,E=0,npts=201} = {}) {
    const quadratic=a0*(T-Tc), sextic=Math.max(c,b>0?0:1e-9), quartic=sextic?b:Math.max(b,1e-9);
    const energy=p=>quadratic*p*p/2+quartic*p**4/4+sextic*p**6/6-E*p;
    const slope=p=>quadratic*p+quartic*p**3+sextic*p**5-E;
    const cuts=[], disc=9*quartic*quartic-20*sextic*quadratic;
    const roots=sextic?(disc>=0?[(-3*quartic+Math.sqrt(disc))/(10*sextic),(-3*quartic-Math.sqrt(disc))/(10*sextic)]:[]):[-quadratic/(3*quartic)];
    for (const root of roots) if (root>0) cuts.push(-Math.sqrt(root),Math.sqrt(root));
    let extent=2+Math.max(0,...cuts);
    for (let count=0;count<40 && (slope(-extent)>0||slope(extent)<0);count++) extent*=2;
    cuts.push(-extent,extent);cuts.sort((left,right)=>left-right);
    let P_eq=0;
    for (let index=1;index<cuts.length;index++) {
      const lo=cuts[index-1],hi=cuts[index];
      if (slope(lo)<=0 && slope(hi)>=0) {
        const candidate=bisect(lo,hi,slope);
        if (energy(candidate)<energy(P_eq) || (energy(candidate)===energy(P_eq)&&candidate>P_eq)) P_eq=candidate;
      }
    }
    return {F:linspace(-extent,extent,points(npts,201)).map(p=>[p,energy(p)]),P_eq,order:b<0?'1st':'2nd'};
  }
  /** Dilute equilibrium vacancy fraction exp(−Ev/kBT); formation energy per vacancy, unit entropy prefactor (Kittel, ch. 20). */
  const vacancy=({Ev_eV=1,T=300}={})=>Math.exp(-Math.max(0,Ev_eV)/(k*kelvin(T)));
  /** Dilute Frenkel fraction exp(−E/2kBT); formation energy per pair, unit site/entropy prefactor (Kittel, ch. 20). */
  const frenkel=({E_eV=2,T=300}={})=>Math.exp(-Math.max(0,E_eV)/(2*k*kelvin(T)));
  /** Arrhenius diffusion D=D₀exp(−Q/kBT), one activation mechanism (Kittel, ch. 20). */
  const diffusion=({D0_m2s=1e-5,Q_eV=1,T=300}={})=>D0_m2s*Math.exp(-Math.max(0,Q_eV)/(k*kelvin(T)));
  /** Fick semi-infinite step profile c₀+(cs−c₀)erfc[x/(2√Dt)] (Crank, The Mathematics of Diffusion, §3.3). */
  function erfcProfile({x_m=0,t_s=1,D_m2s=1e-14,cs=1,c0=0} = {}) {
    if (x_m<=0) return cs;
    if (t_s<=0||D_m2s<=0) return c0;
    const z=x_m/(2*Math.sqrt(t_s*D_m2s));
    const proxy=1/(1+.3275911*z);
    const complement=proxy*(.254829592+proxy*(-.284496736+proxy*(1.421413741+proxy*(-1.453152027+proxy*1.061405429))))*Math.exp(-z*z);
    return c0+(cs-c0)*complement;
  }
  /** Equiatomic Bragg–Williams order S=tanh(Tc S/T); uniform mean field (Bragg & Williams, 1934). */
  function braggWilliams({Tc=600,T=540} = {}) {
    const ratio=positive(Tc,600)/kelvin(T);
    return ratio<=1?0:bisect(0,1,order=>order-Math.tanh(ratio*order));
  }

  /** SSH alternating hopping v,w; open-chain eigenpairs or periodic real Bloch modes, spinless noninteracting chain (Su, Schrieffer & Heeger, 1979). */
  function ssh({v=.5,w=1,N=20,open=true}={}) {
    const cells=Math.round(val(N,20,1,200)), size=2*cells, winding=+(Math.abs(w)>Math.abs(v));
    if (open) {
      const intra=Math.abs(v), inter=Math.abs(w);
      if (!intra || !inter || cells===1) {
        const E=Array(size).fill(0), psi=Array(size), hopping=(!inter || cells===1)?v:w;
        const offset=hopping===w && !intra && inter && cells>1?1:0;
        const pairs=hopping?cells-offset:0;
        for(let index=0;index<pairs;index++) {
          const site=2*index+offset, negative=Array(size).fill(0), positive=Array(size).fill(0);
          negative[site]=positive[site]=Math.SQRT1_2;
          positive[site+1]=Math.sign(hopping)*Math.SQRT1_2; negative[site+1]=-positive[site+1];
          E[index]=-Math.abs(hopping); E[size-1-index]=Math.abs(hopping);
          psi[index]=negative; psi[size-1-index]=positive;
        }
        for(let index=pairs;index<size-pairs;index++) {
          psi[index]=Array(size).fill(0);
          psi[index][pairs?(index===pairs?0:size-1):index]=1;
        }
        return {E,psi,winding};
      }
      const gauge=Array(size).fill(1);
      for(let site=1;site<size;site++) gauge[site]=gauge[site-1]*Math.sign(site%2?v:w);
      const E=Array(size), psi=Array(size), ratio=inter/intra;
      for(let mode=0;mode<cells;mode++) {
        const order=mode+1, parity=mode%2?-1:1;
        const edge=order===cells && ratio>1+1/cells, critical=order===cells && ratio===1+1/cells;
        let energy;
        const sub=Array(cells);
        if(edge) {
          const wave=bisect(0,Math.log(ratio),value => value ?
            Math.exp(value)*Math.expm1(-2*(cells+1)*value)/Math.expm1(-2*cells*value)-ratio : 1+1/cells-ratio,45);
          const scale=Math.expm1(-2*cells*wave);
          for(let index=0;index<cells;index++) sub[index]=Math.exp(-index*wave)*Math.expm1(-2*(cells-index)*wave)/scale;
          energy=intra*sub[cells-1];
        } else if(critical) {
          for(let index=0;index<cells;index++) sub[index]=((cells-index)%2?1:-1)*(cells-index);
          energy=inter-intra;
        } else {
          const wave=bisect(pi*mode/cells,pi*order/cells,value=>
            cells*value+Math.atan2(intra*Math.sin(value),inter+intra*Math.cos(value))-pi*order,45);
          for(let index=0;index<cells;index++) sub[index]=Math.sin((cells-index)*wave);
          energy=Math.hypot(intra-inter,2*Math.sqrt(intra*inter)*Math.cos(wave/2));
        }
        let norm=0;
        for(let index=0;index<cells;index++) norm+=sub[index]*sub[index];
        const scale=(edge&&((cells-1)%2)?-1:1)/Math.sqrt(2*norm);
        const positiveState=Array(size),negativeState=Array(size);
        for(let index=0;index<cells;index++) {
          const left=scale*(edge&&index%2?-1:1)*sub[index]*gauge[2*index];
          const right=parity*scale*(edge&&(cells-1-index)%2?-1:1)*sub[cells-1-index]*gauge[2*index+1];
          positiveState[2*index]=negativeState[2*index]=left;
          positiveState[2*index+1]=right; negativeState[2*index+1]=-right;
        }
        E[mode]=-energy; E[size-1-mode]=energy;
        psi[mode]=negativeState; psi[size-1-mode]=positiveState;
      }
      return {E,psi,winding};
    }
    const states=[];
    for (let index=0;index<=Math.floor(cells/2);index++) {
      const kv=tau*index/cells, real=v+w*Math.cos(kv), imag=w*Math.sin(kv);
      const self=index===0||2*index===cells, phase=self?(real<0?pi:0):Math.atan2(imag,real);
      const energy=self?Math.abs(real):Math.hypot(real,imag), norm=Math.sqrt(self?size:cells);
      for (const branch of [-1,1]) for (const wave of self?[Math.cos]:[Math.cos,Math.sin]) {
        const state=Array.from({length:size},(_,site)=>{
          const pos=kv*Math.floor(site/2);
          return (site%2?branch*wave(pos+phase):wave(pos))/norm;
        });
        states.push({energy:branch*energy,state});
      }
    }
    states.sort((first,second)=>first.energy-second.energy);
    return {E:states.map(item=>item.energy),psi:states.map(item=>item.state),winding};
  }
  /** Haldane honeycomb Chern band, gap=2 min|d(k)|; lower-band FHS plaquette phases (Haldane, 1988; Fukui et al., 2005). */
  function haldane({t1=1,t2=.1,phi=pi/2,M=0,n=24}={}) {
    const side=Math.round(val(n,24,6,48)), states=[], mass=2*t2*Math.sin(phi), critical=1.5*Math.sqrt(3)*mass;
    let gap=2*Math.min(Math.abs(M-critical),Math.abs(M+critical));
    const cos=Array.from({length:side},(_,index)=>Math.cos(tau*index/side));
    const sin=Array.from({length:side},(_,index)=>Math.sin(tau*index/side));
    for (let row=0;row<side;row++) for(let col=0;col<side;col++) {
      const dx=t1*(1+cos[row]+cos[col]), dy=t1*(sin[row]+sin[col]);
      const dz=M-mass*(sin[row]-sin[col]+sin[col]*cos[row]-cos[col]*sin[row]);
      const norm=Math.hypot(dx,dy,dz);
      gap=Math.min(gap,2*norm);
      states.push(dz>=0?[-dx,dy,norm+dz,0]:[norm-dz,0,-dx,-dy]);
    }
    if (!t1) return {chern:0,gap:2*Math.max(0,Math.abs(M)-Math.abs(critical))};
    if (gap<1e-12) return {chern:0,gap};
    const phase=(from,to)=>Math.atan2(from[0]*to[1]-from[1]*to[0]+from[2]*to[3]-from[3]*to[2],
      from[0]*to[0]+from[1]*to[1]+from[2]*to[2]+from[3]*to[3]);
    const stepRow=index=>(index+side)%states.length, stepCol=index=>index%side===side-1?index-side+1:index+1;
    const horizontal=states.map((state,index)=>phase(state,states[stepRow(index)]));
    const vertical=states.map((state,index)=>phase(state,states[stepCol(index)]));
    let sum=0;
    for (let index=0;index<states.length;index++) {
      const loop=horizontal[index]+vertical[stepRow(index)]-horizontal[stepCol(index)]-vertical[index];
      sum+=Math.atan2(Math.sin(loop),Math.cos(loop));
    }
    return {chern:Math.round(sum/tau)||0,gap};
  }
  /** Graphene E±=±t|Σexp(ik·δ)|, nearest-neighbor π orbitals, Bravais a (Wallace, 1947). */
  const graphene=({t=2.7,kx=0,ky=0,a_nm=.246}={})=>tb2d({lattice:'honeycomb',t,kx,ky,a:a_nm});

  /** Anderson chain with box disorder and unit hopping; Lyapunov estimate of ξ and nearest open-chain eigenstate (Anderson, 1958; Thouless, 1972). */
  function anderson({W=2,N=200,E=0,seed=1}={}) {
    const size=Math.round(val(N,200,2,400)), width=val(W,2,0,1e6), target=val(E,0,-1e6,1e6);
    let random=seed>>>0;
    const onsite=Array.from({length:size},()=>{
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      return width*(random/4294967296-.5);
    });
    let current=1,previous=0,logNorm=0;
    for (const site of onsite) {
      const next=(target-site)*current-previous, norm=Math.hypot(next,current);
      previous=current/norm; current=next/norm; logNorm+=Math.log(norm);
    }
    const sturm=energy=>{
      let count=0, pivot=Infinity;
      for (const site of onsite) {
        pivot=site-energy-1/pivot;
        if (Math.abs(pivot)<1e-14) pivot=-1e-14;
        if (pivot<0) count++;
      }
      return count;
    };
    const below=sturm(target), bound=3+width/2;
    const root=rank=>{
      let low=-bound,high=bound;
      for(let iteration=0;iteration<48;iteration++) {
        const mid=(low+high)/2;
        if(sturm(mid)<=rank) low=mid; else high=mid;
      }
      return (low+high)/2;
    };
    const lower=below?root(below-1):null,upper=below<size?root(below):null;
    const energy=upper===null||(lower!==null&&target-lower<=upper-target)?lower:upper;
    const shift=energy+1e-9*(1+width), pivots=new Float64Array(size);
    for(let index=0;index<size;index++) {
      const pivot=onsite[index]-shift-(index?1/pivots[index-1]:0);
      pivots[index]=Math.abs(pivot)<1e-14?1e-14:pivot;
    }
    const psi=onsite.map((_,index)=>Math.sin((index+1)*1.718));
    for(let iteration=0;iteration<3;iteration++) {
      for(let index=1;index<size;index++) psi[index]-=psi[index-1]/pivots[index-1];
      psi[size-1]/=pivots[size-1];
      for(let index=size-2;index>=0;index--) psi[index]=(psi[index]-psi[index+1])/pivots[index];
      const norm=Math.hypot(...psi);
      for(let index=0;index<size;index++) psi[index]/=norm;
    }
    return {xi:!width&&Math.abs(target)<=2?1e12:size/Math.max(size*1e-12,logNorm),psi};
  }
  /** Two-site, two-electron Hubbard spectrum: triplets at zero, odd doublon at U, two mixed singlets (Hubbard, 1963). */
  function hubbardDimer({t=1,U=4}={}) {
    const half=U/2, split=Math.hypot(half,2*t);
    const gs=U>0?-4*t*t/(split+half):half-split;
    return {E:[gs,0,0,0,U,half+split].sort((first,second)=>first-second),gs,spinGap:-gs||0};
  }
  /** Large-U bandwidth-subtraction estimate Δ≈max(U−W,0), not a critical coupling prediction (Hubbard, 1963). */
  const mottGap=({U=4,W=2}={})=>Math.max(0,U-Math.max(0,W));
  /** Half-filled spinful Peierls chain, alternating t±δ; electronic energy gain per site (SSH, 1979), no elastic energy. */
  function peierls({t=1,delta=.2,N=200}={}) {
    const cells=Math.max(1,Math.floor(points(N,200)/2));
    let gain=0;
    for(let index=0;index<cells;index++) {
      const angle=pi*index/cells, base=t*Math.cos(angle);
      gain+=2*(Math.hypot(base,delta*Math.sin(angle))-Math.abs(base));
    }
    return {Egain:gain/cells,gap:2*Math.abs(Math.abs(t+delta)-Math.abs(t-delta))};
  }
  /** Fundamental Lifshitz–Kosevich oscillation ∝(X/sinh X)e^(−X_D)sin(2πF/B−π/4), relative amplitude (Lifshitz & Kosevich, 1956). */
  function dhva({F_T=500,B_T=[5,10,15],T=2,m_eff=1,TD=1}={}) {
    return B_T.slice(0,400).map(field=>{
      if(!Number.isFinite(field)||Math.abs(field)<1e-12) return 0;
      const scale=2*pi*pi*kSI*m0*positive(m_eff,1)/(hbar*q*Math.abs(field));
      const thermal=scale*absoluteT(T,2), dingle=scale*absoluteT(TD,1);
      const damping=thermal<1e-7?1:thermal>700?0:thermal/Math.sinh(thermal);
      return damping*Math.exp(-dingle)*Math.sin(tau*(F_T%Math.abs(field))/field-pi/4);
    });
  }

  const api = {
    C, K, mat, dopants, Eg, ni, Nc, Nv, fd, equilibrium, mobility, vdrift, D, srh, radiative, auger,
    pn: { eq: junction, profile: pnProfile, iv: pnIV, cj, cdiff, breakdown }, schottky,
    tunnel: { rect, wkb, fn }, mos: { surface, profile: mosProfile, cv: mosCV, vt },
    mosfet: { id: fetID, scl }, bjt: { ic: bjtIC }, cmos: { vtc },
    solar: { iv: solarIV, metrics: solarMetrics }, opto: { alpha: alphaOptical, ledLI, laserLI },
    bands: { kp, nfe, tb1d, sp3s, dos, kane, tb2d, tbPath, nfe2d }, hall, impact,
    lattice: { constants: nmLattice, primitive, reciprocal, packing, wignerSeitz2d, bzPoints },
    xrd: { peaks: xrdPeaks, structureFactor, formFactor, scherrer, debyeWaller },
    bond: { lj, ljCrystal, madelung, bornMayer, h2 }, elastic: { cubic, soundSpeeds },
    phonon: { chain: phononChain, debye, einstein, monatomic, fcc, dos: phononDOS, bose }, dyn: { bloch, cyclotron, siValleys },
    thermal: { cv, expansion, kappa: thermalKappa }, metals,
    fermi: { gas: fermiGas, mu: fermiMu, sommerfeldGamma }, drude: { ac: drudeAC, plasma, wf }, emission: { richardson, fowlerNordheim },
    imp: { hydrogenic, bgn, mott }, stats: { F12, F12inv, Fj, sweepT },
    scat: { mobility: scatterMobility, rates: scatterRates },
    transport: { resistivity, fourPoint, twoValley, debyeLength, dielectricTime },
    ne: { lifetime, decay, surface: surfaceRecomb, haynesShockley, trap },
    hetero: { align, profile: heteroProfile, twoDEG }, surface: { pinning },
    optics: { alpha: opticalAlpha, nk, drude, exciton, elliott, franzKeldysh, pl, airy },
    qm: { finiteWell, transfer, superlattice, box, landau, dhva },
    thermo: { seebeck }, mag: { mr, brillouin, langevin, paramagnet, weiss, neel, magnon, blochT32, pauli, larmor, gmr },
    supercon, sc: {gap:scGap,gap0,london,lambdaT,didv,hc:hcT,typeII,squid,josephson},
    diel: {clausiusMossotti,lorentz,kk,lst,landauFE}, defect: {schottky:vacancy,frenkel,diffusion,erfc:erfcProfile}, alloy: {braggWilliams},
    topo: {ssh,haldane,graphene}, loc: {anderson}, hubbard: {dimer:hubbardDimer,mottGap}, cdw: {peierls},
    piezo: { coeffs: piezoCoeffs, dRR }, amorph: { vrh, dos: amorphDos }
  };
  if (typeof window !== 'undefined') root.SolidPhys = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);





