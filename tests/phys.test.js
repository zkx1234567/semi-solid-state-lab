'use strict';

const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const p = require('../js/phys');

const checks = [];
const close = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected} ± ${tolerance}`);
function range(label, actual, lo, hi, unit) {
  assert.ok(actual >= lo && actual <= hi, `${label}: ${actual} outside [${lo}, ${hi}]`);
  checks.push({ Check: label, Calculated: Number(actual.toPrecision(5)), Range: `${lo}–${hi}`, Unit: unit });
}

range('Si intrinsic concentration', p.ni('si', 300), 9e9, 1.1e10, 'cm^-3');
range('Si gap', p.Eg('si'), 1.11, 1.13, 'eV');
range('Si conduction DOS', p.Nc('si'), 2.8e19, 3.2e19, 'cm^-3');
range('Si valence DOS', p.Nv('si'), 1e19, 1.9e19, 'cm^-3');
// Green (2008), Table 1. Intrinsic Si absorption at 300 K in cm^-1.
for (const [wavelength, expected] of [[800, 850], [850, 534], [1000, 64]]) {
  close(p.opto.alpha('si', wavelength), expected, 1e-10);
}
close(p.opto.alpha('si', 855), Math.sqrt(534 * 479), 1e-10);
close(p.Nc('ge', 600) / p.Nc('ge'), 2 ** 1.5, 1e-14);
close(p.fd(0.2, 0.2), 0.5, 0);
assert.equal(p.dopants.si.As, 0.054);
assert.equal(p.mat('si3n4').epsr, 7.5);
assert.equal(p.mat('sio2').epsr, 3.9);
assert.equal(p.mat('hfo2').epsr, 22);
close(p.C.hc, 1239.842, 0.001);

const eq = p.equilibrium({ Nd: 1e16 });
range('Si extrinsic electrons', eq.n, 0.98e16, 1.01e16, 'cm^-3');
range('Si EF − Ei', eq.EFminusEi, 0.35, 0.36, 'eV');
close(eq.n / eq.NdIon, 1, 1e-8);
range('Si P donors ionized at 50 K', p.equilibrium({ T: 50 }).NdIon / 1e16, 0.04, 0.09, 'fraction');
const hot = p.equilibrium({ T: 700, Nd: 1e14 });
range('700 K electron/intrinsic ratio', hot.n / hot.ni, 0.99, 1.01, 'ratio');
const compensated = p.equilibrium({ Nd: 1e17, Na: 3e16, T: 200 });
close((compensated.n + compensated.NaIon) / (compensated.p + compensated.NdIon), 1, 1e-12);

range('Si low-doping electron mobility', p.mobility(), 1350, 1450, 'cm²/(V s)');
range('Si 1e18 electron mobility', p.mobility({ Ntot: 1e18 }), 250, 350, 'cm²/(V s)');
range('Si low-doping hole mobility', p.mobility({ carrier: 'p' }), 450, 500, 'cm²/(V s)');
range('Si electron drift at 1e5 V/cm', p.vdrift({ E: 1e5 }), 9e6, 1.1e7, 'cm/s');
close(p.D(1400, 300), 36.193, 0.001);
close(p.srh({ n: 2e10, p: 2e10, ni: 1e10, taun: 1e-6, taup: 1e-6 }), 5e15, 1);
close(p.radiative({ n: 2e10, p: 2e10, ni: 1e10, B: 1e-10 }), 3e10, 0.01);
close(p.auger({ n: 2e10, p: 2e10, ni: 1e10, Cn: 1e-30, Cp: 1e-30 }), 12, 1e-12);
assert.equal(p.srh({ n: 0, p: 0, ni: 0 }), 0);

const pn = { Na: 1e17, Nd: 1e16 };
const j = p.pn.eq(pn);
range('PN built-in potential', j.Vbi, 0.75, 0.78, 'V');
range('PN depletion width', j.W * 1e4, 0.30, 0.34, 'µm');
assert.equal(pn.Na * j.xp, pn.Nd * j.xn);
const pnPlot = p.pn.profile({ ...pn, npts: 81, Va: 0.25 });
close(pnPlot.V.at(-1), j.Vbi - 0.25, 1e-12);
close(pnPlot.EFn[40] - pnPlot.EFp[40], 0.25, 1e-12);
const pnEq = p.pn.profile(pn);
assert.ok(pnEq.EFn.every((value, i) => value === pnEq.EFp[i]));
close(p.pn.cj(pn), p.mat('si').eps / j.W, 1e-20);
close(p.pn.cdiff({ ...pn, J0: 1e-12, highInjection: false, V: 0.4 }) /
  (1e-6 * 1e-12 * Math.exp(0.4 / (p.C.k * 300)) / (p.C.k * 300)), 1, 1e-6);
const slope = (f, V, dV) => 1e3 * dV / Math.log10(f(V + dV) / f(V));
range('PN ideal slope', slope(V => p.pn.iv({ ...pn, V }), 0.30, 0.03), 58, 62, 'mV/dec');
range('PN SCR slope', slope(V => p.pn.iv({ ...pn, V, taus: 1e-10 }), 0.23, 0.02), 114, 122, 'mV/dec');
range('PN high-injection slope', slope(V => p.pn.iv({ ...pn, V }), 0.90, 0.02), 112, 122, 'mV/dec');
const rDiode = { ...pn, V: 0.8, Rs: 0.1 };
const limited = p.pn.iv(rDiode);
close(p.pn.iv({ ...pn, V: rDiode.V - limited * rDiode.Rs }), limited, 1e-9);
const BV = p.pn.breakdown({ Nd: 1e16 }).BV;
range('One-sided Si BV, Nd=1e16', BV, 50, 65, 'V');
range('One-sided Si BV, Nd=1e17', p.pn.breakdown({ Nd: 1e17 }).BV, 10, 15, 'V');
assert.ok(Math.abs(p.pn.iv({ V: -0.999 * BV, BV })) > 250 * Math.abs(p.pn.iv({ V: -1, BV })));
assert.equal(p.pn.breakdown({ Na: 1e19, Nd: 1e19 }).zener, true);
range('Si alpha_n at 3e5 V/cm', p.impact.alpha({ E: 3e5 }), 1.15e4, 1.18e4, 'cm^-1');

const sch = p.schottky({ phiB: 0.7 });
range('Si Schottky J0, 0.7 eV', sch.J0, 1.73e-5, 1.77e-5, 'A/cm²');
assert.ok(sch.deltaPhi > 0 && sch.J0eff > sch.J0);
close(p.schottky({ metalWF: 4.75 }).phiB, 0.7, 1e-14);

const width = 2e-7;
const kappa = Math.sqrt(2 * p.C.m0 * p.C.q * 0.5) * 0.01 / p.C.hbar;
const transmission = p.tunnel.rect({ V0: 1, E: 0.5, width });
range('Thick rectangular barrier prefactor', transmission / Math.exp(-2 * kappa * width), 3.98, 4.01, 'ratio');
close(p.tunnel.wkb({ V0: 1, E: 0.5, width }), Math.exp(-2 * kappa * width), 1e-18);
close(p.tunnel.rect({ V0: 1, E: 1 + 0.5 * (Math.PI / (kappa * width)) ** 2, width }), 1, 1e-14);
assert.ok(p.tunnel.rect({ V0: 1, E: 50, width }) > 0.999);
close(p.tunnel.rect({ V0: 1, E: 1, width }),
  p.tunnel.rect({ V0: 1, E: 1 + 1e-8, width }), 2e-8);
range('FN SiO₂, 10 MV/cm, m*=0.5', p.tunnel.fn(), 1.75e-4, 1.79e-4, 'A/cm²');

const mos = { Na: 1e17, tox: 1e-6, Vfb: -0.8 };
close(p.mos.surface({ ...mos, Vg: mos.Vfb }).psis, 0, 0);
const threshold = p.mos.vt(mos), surface = p.mos.surface({ ...mos, Vg: threshold });
range('MOS Vt with Vfb=−0.80 V', threshold, 0.5, 0.9, 'V');
close(surface.psis, 2 * surface.phiF, 1e-5);
const polyVfb = -p.Eg('si') / 2 - p.C.k * 300 / 2 * Math.log(p.Nc('si') / p.Nv('si')) - surface.phiF;
range('Ideal Ec-aligned n+ poly MOS Vt', p.mos.vt({ ...mos, Vfb: polyVfb }), 0.32, 0.35, 'V');
const eps = p.mat('si').eps, Cdmax = Math.sqrt(p.C.q * eps * mos.Na / (4 * surface.phiF));
const inversion = { ...mos, Vg: 7 };
close(p.mos.cv({ ...inversion, hf: true }), surface.Cox * Cdmax / (surface.Cox + Cdmax), 1e-19);
range('MOS LF C/Cox in inversion', p.mos.cv(inversion) / surface.Cox, 0.98, 1, 'ratio');
const bent = p.mos.profile({ ...mos, Vg: 1, npts: 91 });
close(bent.psi[0], bent.psis, 1e-12);
assert.ok(bent.x.every((value, i, a) => !i || value > a[i - 1]));
assert.ok(p.mos.vt({ ...mos, Vsb: 1 }) > threshold);
const deltaV = 1e-5;
const mosBias = Vg => p.mos.surface({ ...mos, Vg }).Qs;
close(p.mos.cv({ ...mos, Vg: 0.8 }), -(mosBias(0.8 + deltaV) - mosBias(0.8 - deltaV)) / (2 * deltaV), 1e-12);

const fet = { Vt: 0.5, lambda: 0, Vds: 1.6, L: 1e-2, mu: 450 };
range('MOSFET weak-inversion slope', slope(Vgs => p.mosfet.id({ ...fet, Vgs }), 0.01, 0.04), 60, 100, 'mV/dec');
const outputRatio = L => p.mosfet.id({ ...fet, L, Vgs: 1.5 }) / p.mosfet.id({ ...fet, L, Vgs: 1 });
range('Long-channel Id ratio, overdrive ×2', outputRatio(1e-2), 3.9, 4.02, 'ratio');
range('Velocity-limited Id ratio, overdrive ×2', outputRatio(1e-7), 1.99, 2.03, 'ratio');
close(p.mosfet.id({ ...fet, Vgs: 0.5, dibl: 0.1 }),
  p.mosfet.id({ ...fet, Vgs: 0.5, Vt: 0.5 - 0.1 * fet.Vds }), 1e-18);
for (const [f, x] of [[Vgs => p.mosfet.id({ ...fet, Vgs }), 0.5],
  [Vds => p.mosfet.id({ ...fet, Vgs: 1, Vds }), 0.5]]) {
  const left = f(x) - f(x - 1e-5), right = f(x + 1e-5) - f(x);
  close(right / left, 1, 0.001);
}
assert.ok(p.mosfet.scl({ L: 1e-6 }).dVt < p.mosfet.scl({ L: 1e-4 }).dVt);
assert.ok(p.mosfet.id({ type: 'p', Vgs: -1, Vds: -1, Vt: -0.3 }) < 0);

const mid = p.bjt.ic({ Vbe: 0.68, Vce: 0.4, VAF: 100 });
range('BJT mid-current beta (BF=100)', mid.beta, 94, 102, 'ratio');
assert.ok(p.bjt.ic({ Vbe: 0.12 }).beta < mid.beta / 2);
assert.ok(p.bjt.ic({ Vbe: 0.9 }).beta < mid.beta / 2);
const output = Vce => p.bjt.ic({ Vbe: 0.68, Vce, VAF: 100 }).Ic;
close((output(5.01) - output(4.99)) / 0.02, output(5) / 105, 1e-12);
const inverter = p.cmos.vtc({ Vdd: 1.2, npts: 101 });
range('Symmetric inverter VM', inverter.VM, 0.59999, 0.60001, 'V');
assert.ok(inverter.gain < -10);
close(inverter.Vout[50], 0.6, 1e-8);

const solar = p.solar.metrics({ Jsc: 0.04, J0: 1e-12 });
range('Si solar Voc', solar.Voc, 0.60, 0.65, 'V');
range('Si solar FF', solar.FF, 0.80, 0.85, 'fraction');
close(p.solar.iv({ V: solar.Voc }), 0, 1e-12);
const lossy = p.solar.metrics({ Rs: 1, Rsh: 200 });
assert.ok(lossy.FF < solar.FF);
assert.ok(lossy.Voc < solar.Voc);
assert.ok(lossy.Jsc < solar.Jsc);
close(p.solar.iv({ Rs: 1, Rsh: 200, V: lossy.Vmp }), lossy.Jmp, 1e-10);

const bands = p.bands.kp({ npts: 101 });
assert.equal(bands.bands.length, 4);
assert.equal(bands.gaps.length, 3);
range('KP first gap, a=0.5 nm, b=a/4, V0=4 eV', bands.gaps[0].hi - bands.gaps[0].lo, 1.57, 1.60, 'eV');
close(bands.bands[0].E.at(-1), bands.bands[0].max, 1e-8);
close(bands.bands[1].E.at(-1), bands.bands[1].min, 1e-8);
const free = p.bands.kp({ V0: 0, npts: 400 });
assert.equal(free.gaps.length, 0);
assert.equal(free.E.length, 400);
close(free.bands[0].E.at(-1), p.C.hbar ** 2 * (free.zoneEdge * 100) ** 2 / (2 * p.C.m0 * p.C.q), 1e-12);
close(p.hall({ I: 1e-3, B: 0.5, t: 1e-3, n: 1e16, type: 'n' }).Vh, -3.1207545e-2, 1e-9);
assert.equal(p.opto.alpha('gaas', 1000), 0);
assert.ok(p.opto.alpha('gaas', 800) > 5e3);
range('LED 20 mA, 25% EQE, 630 nm', p.opto.ledLI({}), 0.0098, 0.0099, 'W');
close(p.opto.laserLI({ I: 0.04, Ith: 0.02, slope: 0.5 }), 0.01, 1e-16);

function finite(value, label) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), label + ': ' + value);
  else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) finite(child, label + '.' + key);
}
const scalar = { mat: p.mat, Eg: p.Eg, Nc: p.Nc, Nv: p.Nv, ni: p.ni, fd: p.fd, D: p.D, alpha: p.opto.alpha };
const models = Object.entries({
  equilibrium: p.equilibrium, mobility: p.mobility, vdrift: p.vdrift, srh: p.srh, radiative: p.radiative, auger: p.auger,
  schottky: p.schottky, hall: p.hall, ...p.pn,
  rect: p.tunnel.rect, wkb: p.tunnel.wkb, fn: p.tunnel.fn, ...p.mos, mosProfile: p.mos.profile,
  mosfet: p.mosfet.id, scl: p.mosfet.scl, bjt: p.bjt.ic, vtc: p.cmos.vtc, solarIV: p.solar.iv,
  solarMetrics: p.solar.metrics, led: p.opto.ledLI, laser: p.opto.laserLI,
  kp: p.bands.kp, impact: p.impact.alpha, pnProfile: p.pn.profile, pnIV: p.pn.iv
});
for (const [label, run] of [...models, ...Object.entries(scalar)]) finite(run(), label + ' defaults');
let seed = 78134;
const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
const logUniform = (lo, hi) => 10 ** (lo + random() * (hi - lo));
const materials = ['si', 'ge', 'gaas', 'gan', 'sic4h', 'inp', 'sio2', 'hfo2', 'si3n4', 'unknown'];
for (let i = 0; i < 180; i++) {
  const mat = materials[i % materials.length], T = i % 8 === 0 ? 4 : 20 + 1000 * random(), V = 8 * random() - 4;
  const N = () => logUniform(10, 22), F = () => logUniform(0, 8);
  const o = {
    mat, T, V, Va: V, Vg: V, Vgs: V, Vds: V, Vbs: -V, Vsb: V, Vdd: Math.abs(V), Vbe: V, Vbc: -V,
    Na: N(), Nd: N(), n: N(), p: N(), Ntot: N(), NdIon: 0, I: random(), B: random(),
    t: logUniform(-6, -1), BV: 100 * random(), Rs: random(), Rsh: F(), E: F(), Eox: F(), Et: V,
    Ed: random(), Ea: random(), V0: 8 * random(), phiB: random(), Vfb: V / 3, tox: logUniform(-8, -4),
    width: logUniform(-9, -5), L: logUniform(-8, -2), W: logUniform(-6, -1), a: logUniform(-8, -6),
    b: logUniform(-9, -7), m: random(), npts: 3 + i % 54, taus: logUniform(-12, -4),
    taun: logUniform(-12, 0), taup: logUniform(-12, 0), ni: p.ni(mat, T), lambda_nm: logUniform(2, 5),
    carrier: i % 2 ? 'n' : 'p', type: i % 2 ? 'n' : 'p'
  };
  for (const [label, run] of models) finite(run(o), label + ' sweep ' + i);
  for (const key of ['Eg', 'Nc', 'Nv', 'ni']) finite(p[key](mat, T), key + ' sweep');
  finite(p.fd(V, -V, T), 'fd sweep');
  finite(p.D(F(), T), 'D sweep');
  finite(p.opto.alpha(mat, o.lambda_nm), 'absorption sweep');
  finite(p.mat(mat), 'material sweep');
}

// SolidLab contract numerics and independent limiting cases.
const siPeaks = p.xrd.peaks();
const atHKL = (peaks, hkl) => peaks.find(peak => peak.hkl.join('') === hkl);
const si111 = atHKL(siPeaks, '111');
range('Si (111) d', si111.d_nm, 0.3134, 0.3136, 'nm');
range('Si (111) Cu Kα', si111.twoTheta_deg, 28.42, 28.46, 'deg');
assert.equal(si111.mult, 8);
assert.equal(atHKL(siPeaks, '200').F2, 0);
const gaasPeaks = p.xrd.peaks({ structure: 'zincblende', mat: 'gaas' });
assert.ok(atHKL(gaasPeaks, '200').F2 > 0 && atHKL(gaasPeaks, '200').F2 < 0.01 * atHKL(gaasPeaks, '400').F2);
assert.equal(atHKL(p.xrd.peaks({ structure: 'bcc' }), '100').F2, 0);
assert.ok(atHKL(p.xrd.peaks({ structure: 'sc' }), '100').F2 > 0);

const chain = p.phonon.chain({ M1_amu: 28, M2_amu: 70 });
assert.equal(chain.ac[60], 0);
assert.ok(chain.gap[0] < chain.gap[1] && chain.vs > 0);
const folded = p.phonon.chain({ M1_amu: 28, M2_amu: 28 });
close(folded.gap[0], folded.gap[1], 1e-10);
range('Debye at T=θD', p.phonon.debye({ T: 645 }).ratio, 0.9515, 0.9525, '3R');
close(p.phonon.debye({ T: 2 }).ratio, 4 * Math.PI ** 4 / 5 * (2 / 645) ** 3, 2e-11);
close(p.phonon.einstein({ T: 300, thetaE: 300 }).ratio, Math.E / (Math.E - 1) ** 2, 1e-13);

const unit = p.C.hbar ** 2 / (2 * p.C.m0 * p.C.q) * 1e18;
const nfe = p.bands.nfe({ a_nm: 0.5, VG_eV: [0.02], npts: 41 });
close(nfe.gaps[0].width, 0.04, 5e-6);
const bFree = p.bands.nfe({ a_nm: 0.5, VG_eV: [0, 0, 0], npts: 41 });
close(bFree.bands[0][0], unit * (Math.PI / 0.5) ** 2, 1e-12);
assert.equal(bFree.gaps.length, 0);
close(p.bands.tb1d({ basis: 2, t: 1, delta: 0.3 }).gaps[0].width, 0.6, 1e-12);
assert.equal(p.bands.tb1d({ basis: 1 }).bands.length, 1);

const s = p.bands.sp3s({ mat: 'si' }), ga = p.bands.sp3s({ mat: 'gaas' });
assert.equal(s.s.length, 120);
assert.deepEqual(s.ticks.map(t => t.label), ['L', 'Γ', 'X', 'U | K', 'Γ']);
assert.equal(s.s[s.breaks[0] - 1], s.s[s.breaks[0]]);
assert.equal(s.bands.length, 10);
assert.equal(Math.max(...s.bands[3]), 0);
assert.ok(s.bands.every(b => b.length === s.s.length));
assert.equal(s.gapType, 'indirect');
assert.equal(s.cbm.label, 'Γ–X');
range('Si Vogl indirect Eg', s.Eg, 1.165, 1.177, 'eV');
// Klimeck et al. Table I independently reports 0.731 for Vogl. Measured Si lies near 0.85.
range('Si Vogl CBM fraction of Γ–X', s.cbm.fraction, 0.729, 0.733, 'fraction');
range('Si Vogl longitudinal curvature mass', s.principalMass[0], 0.73, 0.75, 'm0');
range('Si Vogl transverse curvature mass', s.principalMass[1], 1.60, 1.65, 'm0');
assert.equal(ga.gapType, 'direct');
assert.equal(ga.cbm.label, 'Γ');
range('GaAs Vogl direct Eg', ga.Eg, 1.52, 1.57, 'eV');
close(p.bands.sp3s({ mat: 'ge' }).Eg, 0.765, 0.003);
close(p.bands.sp3s({ mat: 'alas' }).Eg, 2.27, 0.015);
close(p.bands.sp3s({ mat: 'inp' }).Eg, 1.41, 0.003);
const sparseBands = p.bands.sp3s({ path: 'G-X', npts: 3 });
assert.equal(sparseBands.s.length, 3);
close(sparseBands.Eg, s.Eg, 1e-7);

const d3 = p.bands.dos({ dim: 3, m_eff: 0.26, E_eV: [-0.01, 0.025, 0.1] }).dos;
assert.equal(d3[0], 0);
close(d3[2] / d3[1], 2, 1e-14);
const d2 = p.bands.dos({ dim: 2, m_eff: 1, Lz_nm: 10, E_eV: [0, 0.005, 0.007, 0.016] });
close(d2.dos[1], 1e14 / (2 * Math.PI * unit), 0.1);
close(d2.dos[2], d2.dos[1], 0);
close(d2.dos[3] / d2.dos[1], 2, 1e-15);
const kane = p.bands.kane({ Eg: 1.4, mStar: 0.067, E: 0.2 });
close(unit * kane.k_nm ** 2 / 0.067, 0.2 * (1 + 0.2 / 1.4), 1e-14);

close(p.dyn.bloch({ F_Vcm: 1e4, a_nm: 0.5 }).period_s, p.C.h / (p.C.q * 0.0005), 1e-25);
const cy = p.dyn.cyclotron({ B_T: 1, m_eff: 0.067, omega: [0, p.C.q / (0.067 * p.C.m0)] });
close(cy.f_GHz, 417.798, 0.01);
close(cy.absorption[1], 1, 1e-15);
const valleys = p.dyn.siValleys({ B_dir: [1, 0, 0] });
close(valleys[0].m_c, 0.19, 1e-14);
close(valleys[2].m_c, Math.sqrt(0.916 * 0.19), 1e-14);
range('Si:P isotropic effective Rydberg', p.imp.hydrogenic().E_meV, 25.7, 26.0, 'meV');
close(p.imp.hydrogenic({ n: 2 }).E_meV * 4, p.imp.hydrogenic().E_meV, 1e-14);
close(Math.cbrt(p.imp.mott()) * p.imp.hydrogenic().radius_nm * 1e-7, 0.26, 1e-14);
assert.ok(p.imp.bgn({ N: 1e19 }) > p.imp.bgn({ N: 1e18 }));
close(p.stats.F12(0), 0.765147024625408, 2e-8);
close(p.stats.Fj(-0.5, 0), 0.604898643421630, 2e-8);
close(p.stats.Fj(0, 15), Math.log1p(Math.exp(15)), 1e-14);
for (const eta of [-30, -8, -4, 0, 4, 12, 39.9, 40.1, 150]) close(p.stats.F12inv(p.stats.F12(eta)), eta, 1e-7);
const degen = p.equilibrium({ mat: 'gaas', Nd: 2e18, Na: 3e16, degenerate: true, gD: 2, gA: 4 });
close((degen.n + degen.NaIon) / (degen.p + degen.NdIon), 1, 1e-8);
close(degen.n / p.Nc('gaas'), p.stats.F12(degen.EFminusEc / (300 * p.C.k)), 1e-12);
const freeze = p.stats.sweepT({ Nd: 1e14, Tmin: 20, Tmax: 800 });
assert.ok(freeze.ionFrac[0] < 0.01);
assert.ok(freeze.n.at(-1) / freeze.ni.at(-1) < 1.02);

const scat = p.scat.mobility({ mat: 'si', N: 1e17 });
assert.ok(scat.total < scat.lattice && scat.total < scat.impurity);
assert.ok(scat.impurity > 1e3 && scat.impurity < 1e5);
assert.equal(p.scat.rates({ mat: 'si', E_eV: [0.1] }).polarOptical[0], 0);
const sc = p.scat.rates({ mat: 'gaas', N: 0, E_eV: [0.035, 0.037] });
assert.ok(sc.polarOptical[1] > sc.polarOptical[0] && sc.impurity.every(x => x === 0));
close(p.transport.resistivity({ Nd: 1e17 }).sigma * p.transport.resistivity({ Nd: 1e17 }).rho_ohm_cm, 1, 1e-14);
const sheetProbe = p.transport.fourPoint({ V: 0.01, I: 0.001, s_cm: 0.1, t_cm: 0.0001 });
close(sheetProbe.sheet_ohm_sq, 10 * Math.PI / Math.LN2, 1e-12);
close(p.transport.fourPoint({ V: 0.01, I: 0.001, s_cm: 0.1, t_cm: 100 }).rho_ohm_cm, 2 * Math.PI, 1e-8);
let peak = { v: 0, F: 0 };
for (let F = 0; F <= 15000; F += 20) {
  const { v } = p.transport.twoValley({ F_Vcm: F });
  if (v > peak.v) peak = { v, F };
}
range('GaAs NDR peak field', peak.F / 1000, 3.2, 3.5, 'kV/cm');
range('GaAs NDR peak speed', peak.v, 1.9e7, 2.1e7, 'cm/s');
assert.ok(p.transport.twoValley({ F_Vcm: 7000 }).v < peak.v * 0.8);
range('Si Debye length, N=1e16', p.transport.debyeLength({ N: 1e16 }) * 1e7, 40.5, 41.3, 'nm');
close(p.transport.dielectricTime({ sigma: 2 }), 11.7 * p.C.eps0 / 2, 1e-25);

const life = p.ne.lifetime();
close(1 / life.tau_eff, 1 / life.tau_srh + 1 / life.tau_rad + 1 / life.tau_aug, 1e-10);
close(p.ne.decay({ tau: 1e-6, t: [1e-6] }).dn[0], 1 / Math.E, 1e-15);
const surfaceRecomb = p.ne.surface({ x: [0, 0.01, 0.02] });
close(surfaceRecomb.dp[0], surfaceRecomb.dp[2], 1e-15);
assert.ok(surfaceRecomb.dp[1] > surfaceRecomb.dp[0]);
const pulse = p.ne.haynesShockley({ mu: 450, E_Vcm: 10, D: 12, t: [0, 1e-5, 2e-5] });
close(pulse.center_cm[1], 0.045, 1e-15);
close(pulse.sigma_cm[2] ** 2 - pulse.sigma_cm[0] ** 2, 2 * 12 * 2e-5, 1e-15);
const trap = p.ne.trap({ f0: 0, t: [0, 0.1] });
assert.equal(trap.occupancy[0], 0);
close(trap.occupancy.at(-1), trap.fraction, 1e-14);

const alignment = p.hetero.align({ matA: 'gaas', matB: 'alas' });
assert.equal(alignment.type, 'I');
const profile = p.hetero.profile({ matA: 'gaas', matB: 'alas' });
const i0 = profile.x.indexOf(0);
close(profile.potential[i0], profile.potential[i0 + 1], 1e-13);
close(profile.Ec[i0 + 1] - profile.Ec[i0], alignment.dEc, 1e-13);
close(profile.E[i0] * p.mat('gaas').eps, profile.E[i0 + 1] * p.mat('alas').eps, 1e-18);
const well2D = p.hetero.twoDEG({ mat: 'gaas' });
assert.ok(well2D.ns > 1e11 && well2D.E1 > well2D.E0 && well2D.EF >= well2D.E0);
assert.equal(well2D.psi0[0], 0);
close(well2D.psi0.reduce((sum, a) => sum + a * a, 0) * (well2D.z[1] - well2D.z[0]), 1, 1e-4);
const pin = p.surface.pinning({ Dit: 0 });
assert.equal(pin.S, 1);
close(pin.phiB, 4.7 - 4.05, 1e-15);

const direct = p.optics.alpha({ mat: 'gaas', E_eV: [1.40, 1.45] });
assert.equal(direct.alpha[0], 0);
assert.ok(direct.alpha[1] > 0);
const indirect = p.optics.alpha({ mat: 'si', E_eV: [1.10] });
assert.ok(indirect.alpha[0] > 0 && indirect.model === 'indirect');
const greenSi500 = p.optics.nk({ mat: 'si', lambda_nm: 500 });
close(greenSi500.n, 4.294, 1e-12);
close(4 * Math.PI * greenSi500.k / (500e-7), 11100, 1e-8);
const greenSi633 = p.optics.nk({ mat: 'si', lambda_nm: 633 });
range('Si optical absorption at 633 nm', 4 * Math.PI * greenSi633.k / (633e-7), 3180, 3240, 'cm⁻¹');
assert.ok(p.optics.nk({ mat: 'si', lambda_nm: 1130 }).k > 0);
assert.equal(p.optics.drude({ N: 0 }).alpha_fc, 0);
assert.ok(p.optics.drude({ lambda_um: 10 }).alpha_fc > p.optics.drude({ lambda_um: 5 }).alpha_fc);
range('GaAs effective exciton Rx', p.optics.exciton({ mat: 'gaas' }).Rx_meV, 4.10, 4.30, 'meV');
const excitons = p.optics.elliott({ mat: 'gaas' });
const eEdge = p.Eg('gaas');
close(eEdge - excitons.lines[0], p.optics.exciton({ mat: 'gaas' }).Rx_meV / 1000, 1e-15);
close((eEdge - excitons.lines[0]) / (eEdge - excitons.lines[1]), 4, 1e-11);
const airy = p.optics.airy(0);
close(airy.Ai, 0.355028053887817, 1e-12);
close(airy.Aip, -0.258819403792807, 1e-12);
close(airy.Bi, 0.614926627446001, 1e-12);
close(airy.Bip, 0.448288357353826, 1e-12);
close(p.optics.airy(-2.338107410459767).Ai, 0, 1e-12);
close(p.optics.airy(5).Ai, 0.0001083444281360744, 1e-14);
close(p.optics.airy(-10).Ai, 0.0402412384864432, 1e-13);
for (const x of [-20, -5, 0, 1, 5, 10, 20]) {
  const { Ai, Aip, Bi, Bip } = p.optics.airy(x);
  close(Ai * Bip - Aip * Bi, 1 / Math.PI, 1e-12);
}
assert.equal(p.optics.franzKeldysh({ Eg: 1.4, E: [1.37], F_Vcm: 0 }).alpha[0], 0);
assert.ok(p.optics.franzKeldysh({ Eg: 1.4, E: [1.37], F_Vcm: 5e4 }).alpha[0] > 0);
const lum = p.optics.pl({ Eg: 1.4, T: 300, E: [1.4 + 300 * p.C.k / 2] });
close(lum.intensity[0], 1, 1e-14);

const finiteWell = p.qm.finiteWell({ V0: 0.3, L_nm: 10, m_eff: 0.067 });
range('GaAs finite well ground state', finiteWell.levels[0] * 1000, 30, 40, 'meV');
assert.deepEqual(finiteWell.parity, ['even', 'odd', 'even']);
close(finiteWell.psi[1][80], 0, 1e-12);
const eBarrier = [0.01, 0.08, 0.24, 0.3, 0.35, 0.8];
const barrier = p.qm.transfer({ E: eBarrier, m_eff: 0.067, regions: [{ V: 0.3, w_nm: 4 }] });
for (const [i, energy] of eBarrier.entries()) {
  const offset = energy - 0.3, phase = 4 * Math.sqrt(Math.abs(offset) * 0.067 / unit);
  const term = offset > 0 ? Math.sin(phase) : Math.sinh(phase);
  const expect = offset ? 1 / (1 + 0.3 ** 2 * term ** 2 / (4 * energy * Math.abs(offset))) :
    1 / (1 + 0.3 * 0.067 * 4 ** 2 / (4 * unit));
  close(barrier.T[i], expect, 2e-12);
  close(barrier.R[i] + barrier.T[i], 1, 1e-9);
}
const step = p.qm.transfer({ E: [0.3], left: { V: 0, m_eff: 0.067 }, right: { V: 0.1, m_eff: 0.15 }, regions: [] });
const yA = Math.sqrt(0.3 / 0.067), yB = Math.sqrt(0.2 / 0.15);
close(step.T[0], 4 * yA * yB / (yA + yB) ** 2, 1e-14);
const resonant = p.qm.transfer({ E: Array.from({ length: 400 }, (_, i) => 0.015 + i * 0.0003), m_eff: 0.067,
  regions: [{ V: 0.3, w_nm: 3 }, { V: 0, w_nm: 5 }, { V: 0.3, w_nm: 3 }] });
assert.ok(Math.max(...resonant.T) > 0.98 && resonant.T[0] < 0.01);
resonant.T.forEach((t, i) => close(t + resonant.R[i], 1, 1e-9));
const miniband = p.qm.superlattice()[0];
const kronig = e => {
  const a = Math.sqrt(0.26 * e / unit), b = Math.sqrt(0.26 * (0.3 - e) / unit);
  return Math.cos(a * 8) * Math.cosh(b * 3) +
    (b * b - a * a) / (2 * a * b) * Math.sin(a * 8) * Math.sinh(b * 3);
};
close(Math.abs(kronig(miniband[0])), 1, 1e-8);
close(Math.abs(kronig(miniband[1])), 1, 1e-8);
assert.ok(miniband[1] > miniband[0] && Math.abs(kronig((miniband[0] + miniband[1]) / 2)) < 1);
assert.equal(p.qm.box()[1].degeneracy, 3);

const hallUnit = p.C.h / p.C.q ** 2, ns = 3e11, fillingField = ns * 1e4 * p.C.h / p.C.q;
const at = [4.1, 4, 3.9, 3, 2.1, 2, 1.9, -2].map(nu => fillingField / nu);
const qhe = p.qm.landau({ B_T: at, ns, m_eff: 0.067, T: 1.5, Gamma_meV: 0.3, B_ref_T: at[1] });
range('Integer Hall resistance quantum', hallUnit, 25812.806, 25812.809, 'Ω');
close(qhe.nu[1], 4, 1e-13);
for (const i of [0, 1, 2]) close(qhe.rho_xy[i], hallUnit / 4, 1e-8);
for (const i of [4, 5, 6]) close(qhe.rho_xy[i], hallUnit / 2, 1e-8);
close(qhe.rho_xy[7], -hallUnit / 2, 1e-8);
assert.ok(qhe.rho_xx[3] > qhe.rho_xx[1] && qhe.rho_xx[3] > qhe.rho_xx[5]);
const resolved = p.qm.landau({ B_T: fillingField / 3, g: 5, Gamma_meV: 0.1, T: 0.5 });
close(resolved.rho_xy, hallUnit / 3, 1e-8);
close(resolved.rho_xx, 0, 1e-12);
assert.equal(resolved.plateau, 3);

const therm = p.thermo.seebeck();
assert.ok(therm.S < 0 && p.thermo.seebeck({ carrier: 'p' }).S > 0);
close(therm.Pi, 300 * therm.S, 1e-14);
assert.equal(p.mag.mr({ model: 'single' }), 0);
close(p.mag.mr({ mu: 1400, mu_p: 450, B_T: 2 }), 0.14 * 0.045 * 4, 1e-15);
range('Si p-type piezoresistive π44', p.piezo.coeffs('si', 'p').pi44 / 1e-11, 138.0, 138.2, '1e-11/Pa');
close(p.piezo.dRR({ dir: [1, 1, 0], stress_MPa: 1 }), (6.6 - 1.1 + 138.1) / 2 * 1e-5, 1e-15);
close(p.amorph.vrh({ T: 100, T0: 100, sigma0: 2 }), 2 / Math.E, 1e-15);
const tails = p.amorph.dos({ E: [0, 0.1], Eu: 0.05 });
close(tails.valence[1] / tails.valence[0], Math.exp(-2), 1e-15);

const newModels = {
  'lattice.constants': () => p.lattice.constants, 'xrd.peaks': p.xrd.peaks,
  'phonon.chain': p.phonon.chain, 'phonon.debye': p.phonon.debye, 'phonon.einstein': p.phonon.einstein,
  'bands.sp3s': p.bands.sp3s, 'bands.nfe': p.bands.nfe, 'bands.tb1d': p.bands.tb1d,
  'bands.dos': p.bands.dos, 'bands.kane': o => p.bands.kane(o && { ...o, E: o.eta }),
  'stats.F12': o => p.stats.F12(o?.eta), 'stats.F12inv': o => p.stats.F12inv(o?.N),
  'stats.Fj': o => p.stats.Fj(o?.order, o?.eta), 'stats.sweepT': p.stats.sweepT,
  'equilibrium.degenerate': o => p.equilibrium({ ...o, degenerate: true }),
  'piezo.coeffs': o => p.piezo.coeffs(o?.mat, o?.carrier), 'piezo.dRR': p.piezo.dRR,
  ...Object.fromEntries(['dyn', 'imp', 'scat', 'transport', 'ne', 'hetero', 'surface', 'optics',
    'qm', 'thermo', 'amorph'].flatMap(group => Object.entries(p[group]).filter(([key]) => key !== 'dhva').map(([key, run]) =>
      [group + '.' + key, key === 'airy' ? o => run(o?.eta) : run]))), 'mag.mr': p.mag.mr
};
finite(p.qm.finiteWell({ V0: Number.MIN_VALUE }), 'vanishing well depth');
finite(p.hetero.twoDEG({ Nd: Number.MIN_VALUE }), 'vanishing donor sheet');
finite(p.transport.fourPoint({ V: Number.MIN_VALUE, I: 1, s_cm: 1e-10 }), 'vanishing probe voltage');
for (const [label, run] of Object.entries(newModels)) finite(run(), label + ' default');
for (let i = 0; i < 72; i++) {
  const T = [0, 1.5, 4, 78, 300, 900, 1500, NaN][i % 8], eta = (i - 24) * (i % 3 ? 0.9 : 100);
  const mat = ['si', 'ge', 'gaas', 'alas', 'inp', 'sio2', 'unknown', 'constructor'][i % 8];
  const a = logUniform(-2, 2), m_eff = logUniform(-3, 1), N = i % 7 ? logUniform(7, 23) : 0;
  const E = [-0.1, 0, Number.MIN_VALUE, 0.1, 1.4, 3, 1e3, Infinity], B_T = [Number.MIN_VALUE, -2, 0, 1.4, 8, 1e-5];
  const F = [-1e7, 0, Number.MIN_VALUE, 1e7][i % 4], dopants = [0, N, 1e20];
  const o = {
    mat, matA: mat, matB: 'gaas', T, N, Na: dopants[i % 3], Nd: N, ns: i % 3 ? N : 0,
    T0: N, Nt: N, Dit: N, sigma: i % 3 ? 0 : Number.MIN_VALUE, dn: N, eta, order: -1 + i / 8,
    a_nm: a, L_nm: a, Lz: a, Lx: i % 2 ? a : null, Ly: a, Lz_nm: a, Ly_nm: a,
    Lw: a, Lb: a / 2, spacer_nm: a, V0: (i % 10) * 0.3, Eg: (i % 10) * 0.3, dEc: (i % 10) * 0.3,
    m_eff, mStar: m_eff, m_e: m_eff, m_h: m_eff, mu_r: m_eff, M1_amu: a, M2_amu: 2 * a,
    V: F, E, E_eV: E, F_Vcm: F, E_Vcm: F, I: F, B_T, B_dir: [1, i / 72, -1], dim: i % 4, basis: 1 + i % 2,
    t: [0, 1e-6, 1], x: [], npts: i % 6 ? 17 : 400, g: i % 8, Gamma_meV: i % 4 / 10,
    carrier: i % 2 ? 'p' : 'n', maxHKL: i % 7, structure: ['diamond', 'zincblende', 'fcc', 'bcc', 'sc'][i % 5],
    path: ['L-G-X-U,K-G', 'X-W-X', 'G-G,G-G', 'W-X-X-K,L-G', ''][i % 5],
    regions: [{ V: 0, m_eff }, { V: 0.3, w_nm: a, m_eff: 2 * m_eff }, { V: 0.1, m_eff }],
    broaden_eV: i % 3 ? 0.003 : 0, Tmin: 2 + i, Tmax: 800
  };
  for (const [label, run] of Object.entries(newModels)) finite(run(o), label + ' sweep ' + i);
  finite(p.dyn.cyclotron({ ...o, B_T: B_T[i % B_T.length] }), 'scalar cyclotron sweep');
  finite(p.qm.landau({ ...o, B_T: B_T[i % B_T.length] }), 'scalar Landau sweep');
}

const copperDensity = 4 / (0.3615e-9 ** 3);
const copperGas = p.fermi.gas({ n_m3: copperDensity });
range('Cu electron density', copperDensity, 8.46e28, 8.48e28, 'm^-3');
range('Cu textbook Fermi energy', copperGas.EF_eV, 6.95, 7.07, 'eV');
range('Cu Fermi temperature', copperGas.TF_K, 8.10e4, 8.22e4, 'K');
range('Cu Fermi speed', copperGas.vF_ms, 1.56e6, 1.58e6, 'm/s');
close(p.fermi.gas({ n_m3: p.metals.Na.n_m3 }).EF_eV, 3.24, 0.02);
for (const [type, expected] of Object.entries({ nacl: 1.7476, cscl: 1.7627, zincblende: 1.6381, chain: 2 * Math.LN2 })) {
  const nShells = type === 'chain' ? 400 : 12;
  const { alpha, partial } = p.bond.madelung(type, nShells);
  close(alpha, expected, 8e-5);
  assert.equal(partial.length, nShells);
  assert.equal(alpha, partial.at(-1));
}
const crystalLJ = p.bond.ljCrystal({ lattice: 'fcc', eps_eV: 0.01, sigma_nm: 0.34 });
close(crystalLJ.r0_nm / 0.34, 1.09, 0.001);
close(crystalLJ.U0_eV_per_atom / 0.01, -8.6, 0.02);
for (const [type, expected] of Object.entries({ fcc: 0.7405, bcc: 0.6802, sc: 0.5236, diamond: 0.3401 })) {
  close(p.lattice.packing(type).f, expected, 6e-5);
}
const { a1, a2, a3 } = p.lattice.primitive('fcc', 0.3615);
const { b1, b2, b3 } = p.lattice.reciprocal(a1, a2, a3);
for (const [index, direct] of [a1, a2, a3].entries()) {
  for (const [other, dual] of [b1, b2, b3].entries()) {
    close(direct.reduce((sum, value, axis) => sum + value * dual[axis], 0), index === other ? 2 * Math.PI : 0, 1e-12);
  }
}
close(p.xrd.structureFactor({ basis: [{ f: 1, r: [0, 0, 0] }, { f: 1, r: [0.5, 0.5, 0.5] }], hkl: [1, 0, 0] }).F2, 0, 1e-25);
const axialSound = p.elastic.soundSpeeds({ C11: 6, C12: -2, C44: 9, rho_kgm3: 1000, dir: [1, 0, 0] });
close(axialSound[0], Math.sqrt(6e6), 1e-9);
close(axialSound[1], 3000, 1e-9);
close(axialSound[2], 3000, 1e-9);
close(axialSound.B, 2 / 3, 1e-12);
close(axialSound.A, 2.25, 1e-12);
close(p.thermal.cv({ model: 'debye', T: 300, theta: 300 }), 0.952, 0.0004);
close(p.thermal.cv({ model: 'einstein', T: 300, theta: 300 }), 0.921, 0.0004);
for (const model of ['fcc', 'chain', 'debye']) {
  const { nu_THz, g } = p.phonon.dos({ model });
  const trapezoids = g.reduce((sum, value, index) => sum + (index === 0 || index === g.length - 1 ? value / 2 : value), 0);
  close(trapezoids * (nu_THz[1] - nu_THz[0]), 3, 1e-9);
}
const fccPhonons = p.phonon.fcc();
assert.deepEqual(fccPhonons.branches.map(branch => branch[0]), [0, 0, 0]);
assert.ok(fccPhonons.pol.every(labels => labels.join(',') === 'L,T,T'));
close(p.drude.plasma({ n_m3: p.metals.Al.n_m3 }).E_p_eV, 15.8, 0.12);
close(p.K.L0, 2.443e-8, 2e-11);
close(p.K.RK, 25812.807, 0.001);
close(p.emission.richardson({ W_eV: 4.5, T: 2000 }), 21.997, 0.01);
for (const x of [-20, -1, -1e-5, 0, 1e-5, 1, 20]) close(p.mag.brillouin(0.5, x), Math.tanh(x), 1e-12);
close(p.mag.weiss({ Tc: 1000, T: 1, B_T: 0 }).m, 1, 1e-10);
for (const reducedT of [0.999, 0.9999]) {
  close(p.mag.weiss({ Tc: 1000, T: reducedT * 1000, B_T: 0 }).m / Math.sqrt(1 - reducedT), Math.sqrt(3), 0.002);
}
close(p.sc.gap0({ Tc: 10 }), 1.764 * p.K.kB_eV * 1e4, 1e-12);
close(p.sc.gap({ T: 5, Tc: 10 }), 0.95, 0.01);
close(p.sc.squid({ Ic_uA: 10, Phi_over_Phi0: 0.5 }), 0, 1e-12);
close(p.diel.lst({ omegaT: 4, eps0: 5.9, epsInf: 2.25 }) / 4, Math.sqrt(5.9 / 2.25), 1e-12);
close(p.alloy.braggWilliams({ Tc: 1000, T: 900 }), 0.53, 0.006);
const sshOpen = p.topo.ssh({ v: 0.5, w: 1, N: 20 });
assert.equal(sshOpen.winding, 1);
close(sshOpen.E[19], 0, 1e-6);
close(sshOpen.E[20], 0, 1e-6);
assert.ok(sshOpen.E[18] < -0.49 && sshOpen.E[21] > 0.49);
for (const [index, psi] of sshOpen.psi.entries()) {
  close(Math.hypot(...psi), 1, 1e-12);
  for (const [site, amplitude] of psi.entries()) {
    const left = site % 2 ? 0.5 : 1, right = site % 2 ? 1 : 0.5;
    close(left * (psi[site - 1] ?? 0) + right * (psi[site + 1] ?? 0), sshOpen.E[index] * amplitude, 1e-10);
  }
}
const haldaneTopological = p.topo.haldane({ t1: 1, t2: 0.1, phi: Math.PI / 2, M: 0 });
assert.equal(Math.abs(haldaneTopological.chern), 1);
close(haldaneTopological.gap, 6 * Math.sqrt(3) * 0.1, 1e-10);
assert.equal(p.topo.haldane({ t2: 0.1, phi: Math.PI / 2, M: 1 }).chern, 0);

const solidCases = {
  'lattice.primitive': o => p.lattice.primitive(o.primitive, o.a_nm),
  'lattice.reciprocal': o => { const { a1, a2, a3 } = p.lattice.primitive(o.primitive); return p.lattice.reciprocal(a1, a2, a3); },
  'lattice.packing': o => p.lattice.packing(o.primitive),
  'lattice.wignerSeitz2d': o => p.lattice.wignerSeitz2d([1, 0], [o.kx, 0.75]),
  'lattice.bzPoints': o => p.lattice.bzPoints(o.primitive),
  'xrd.formFactor': o => p.xrd.formFactor(o.Z, o.eta),
  'bond.madelung': o => p.bond.madelung(o.structure, o.nShells),
  'elastic.cubic': o => p.elastic.cubic(o.mat),
  'phonon.bose': o => p.phonon.bose(o.E_scalar, o.T),
  'mag.brillouin': o => p.mag.brillouin(o.J, o.eta),
  'mag.langevin': o => p.mag.langevin(o.eta)
};
for (const [group, names] of Object.entries({
  xrd: 'structureFactor scherrer debyeWaller', bond: 'lj ljCrystal bornMayer h2', elastic: 'soundSpeeds',
  phonon: 'monatomic fcc dos', thermal: 'cv expansion kappa', fermi: 'gas mu sommerfeldGamma',
  drude: 'ac plasma wf', emission: 'richardson fowlerNordheim', bands: 'tb2d tbPath nfe2d',
  mag: 'paramagnet weiss neel magnon blochT32 pauli larmor gmr', sc: 'gap gap0 london lambdaT didv hc typeII squid josephson',
  diel: 'clausiusMossotti lorentz kk lst landauFE', defect: 'schottky frenkel diffusion erfc', alloy: 'braggWilliams',
  topo: 'ssh haldane graphene', loc: 'anderson', hubbard: 'dimer mottGap', cdw: 'peierls', qm: 'dhva'
})) for (const name of names.split(' ')) solidCases[`${group}.${name}`] = p[group][name];
for (const table of [p.K, p.metals, p.supercon]) finite(table, 'SolidLab tables');
for (const [label, run] of Object.entries(solidCases)) finite(run({}), `${label} default`);
for (let index = 0; index < 32; index++) {
  const fraction = index / 31, T = index * 50, B_T = index % 2 ? 0 : 5 * fraction;
  const sample = {
    T, Tc: 700, TN: 300, E_scalar: fraction, B_T, eta: 10 * fraction, m_eff: 0.1 + fraction, J: 0.5 + (index % 4) * 0.5,
    n_m3: 1e27 + 1e29 * fraction, kx: fraction * 8 - 4, ky: fraction, k: fraction * 10, a_nm: 0.3 + fraction,
    lattice: ['square', 'triangular', 'honeycomb', 'fcc', 'bcc', 'sc'][index % 6],
    primitive: ['sc', 'bcc', 'fcc', 'hcp', 'square', 'hex2d', 'rect2d', 'oblique2d'][index % 8],
    structure: ['nacl', 'cscl', 'zincblende', 'chain'][index % 4], nShells: index + 1,
    mat: ['Cu', 'Al', 'Si', 'NaCl', 'W', 'Fe'][index % 6], model: ['fcc', 'chain', 'debye', 'einstein', 'dulong'][index % 5],
    npts: 60, Z: [1, 6, 8, 11, 13, 14, 17, 19, 26, 29, 31, 33][index % 12],
    n: 24, N: 8 + index, W: fraction * 8, seed: index, v: fraction, w: 1 - fraction, open: index % 2 === 0,
    V_mV: [-3, -1, 0, 1, 3], Gamma_meV: fraction, beta_L: 3 * fraction, Phi_over_Phi0: fraction,
    eps_eV: 0.005 + fraction, sigma_nm: 0.3, r_nm: 0.4, omega: 1e14 + 1e15 * fraction, D_m2s: fraction * 1e-14, x_m: 1e-7
  };
  for (const [label, run] of Object.entries(solidCases)) {
    const input = label === 'diel.kk' ? { ...sample, omega: [1, 2, 3, 4], eps_im: [0, 2 * fraction, fraction, 0] }
      : label === 'qm.dhva' ? { ...sample, B_T: [0, B_T, B_T + 1] } : sample;
    finite(run(input), `${label} case ${index}`);
  }
}

const solidTimings = Object.entries(solidCases).map(([label, run]) => {
  const input = label === 'topo.ssh' ? { N: 200 } : label === 'phonon.dos' ? { model: 'fcc' } : {};
  for (let iteration = 0; iteration < 12; iteration++) run(input);
  const samples = Array.from({ length: 3 }, () => {
    const start = performance.now();
    for (let iteration = 0; iteration < 25; iteration++) run(input);
    return (performance.now() - start) / 25;
  }).sort((left, right) => left - right);
  const limit = ['phonon.dos', 'loc.anderson'].includes(label) ? 20 : 5;
  assert.ok(samples[1] < limit, `${label}: ${samples[1]} ms/call >= ${limit} ms/call`);
  return { Model: label, 'ms/call': +samples[1].toFixed(3) };
});
console.table(solidTimings.sort((left, right) => right['ms/call'] - left['ms/call']).slice(0, 6));
console.table(checks);
const timings = [
  ['equilibrium', () => p.equilibrium({ T: 50 })], ['avalanche', () => p.pn.breakdown()],
  ['MOS surface', () => p.mos.surface({ Vg: 2 })], ['PN profile (400)', () => p.pn.profile({ npts: 400 })],
  ['CMOS VTC (400)', () => p.cmos.vtc({ npts: 400 })], ['KP (400)', () => p.bands.kp({ npts: 400 })],
  ['sp3s (120)', () => p.bands.sp3s()], ['NFE (400)', () => p.bands.nfe({ npts: 400 })],
  ['stats (400, FD)', () => p.stats.sweepT({ npts: 400, degenerate: true })],
  ['FK (121)', () => p.optics.franzKeldysh()], ['Landau (121)', () => p.qm.landau()]
];
console.table(timings.map(([Model, run]) => {
  for (let i = 0; i < 10; i++) run();
  const start = performance.now();
  for (let i = 0; i < 60; i++) run();
  const mean = (performance.now() - start) / 60;
  if (Model === 'sp3s (120)') assert.ok(mean < 30, 'sp3s average: ' + mean + ' ms');
  return { Model, 'ms/call': +mean.toFixed(3) };
}));
console.log(`Passed ${checks.length} numeric ranges, model invariants, 180 inherited sweeps, 72 inherited-model finite sweeps across ${Object.keys(newModels).length} entries and 32 SolidLab finite sweeps across ${Object.keys(solidCases).length} new functions.`);



