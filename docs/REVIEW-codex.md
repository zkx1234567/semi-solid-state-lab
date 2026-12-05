# SolidLab round 1 — Codex handoff

## Delivered

- `js/phys.js` preserves the BandLab models and exports the same new SolidLab API to the browser (`window.SolidPhys`) and Node (`module.exports`). All mandatory §3 entries are implemented, including the diffusion profile; optional `xrd.rdfLJ` is not implemented. Catalog IDs and animation assets were not edited.
- `index.html`, `css/style.css`, `js/app.js` and `js/ui-strings.js` provide the bilingual 格物 SolidLab UI, teal accent, 14 categories, the 12-topic starter path, and links to BandLab, DeviceLab and FabPath. Topic BandLab links use the original `bl` ID. It uses `solidlab.lang`, local scripts, and placeholders when content or a lab is absent. The local math renderer is unchanged. `dev/serve.py` defaults to port 8961; opening `index.html` directly also works.
- `tests/phys.test.js` preserves the inherited regressions and adds numerical, invariant, finite-output and warmed timing checks. `tests/ui.smoke.js` checks the 95-topic catalog and runs a Chromium `file://` smoke test with `--browser`.

## API map for Claude

Everything in the middle column is relative to `SolidPhys`. This maps the **new** round-1 APIs to their catalog consumers; topics not listed need no new round-1 entry. Types below use `number` for a scalar and `number[]` for a plain JS array. A path tick is exactly `{s,label}`.

| Catalog topic ID(s) | API | Exact result and validity |
| --- | --- | --- |
| `free_electron_gas`, `curie_paramagnetism`, `flux_quantization`, `quantum_hall`, `wiedemann_franz` | `K` | Record `{q,k,eps0,h,hbar,m0,kJ,c,hc,e,kB,kB_eV,mu0,muB,muB_eV,amu,a0,me,NA,Phi0,RK,L0}`. `K.eps0` is SI; inherited `C.eps0` is F/cm. `K.a0` is in m; `K.hc` retains inherited eV·nm. |
| `free_electron_gas`, `drude`, `electronic_heat`, `work_function`, `plasmons` | `metals` | `Li, Na, K, Cu, Ag, Au, Al, Fe, Pb, Nb, Zn, Mg` each `{n_m3,rs_a0,rho_295K_Ohm_m,thetaD_K,gamma_mJ_molK2,W_eV,valence,a_nm,structure}`. Ambient estimates, nominal valence counts (not multiband Hall densities); work function depends on face and surface. |
| `bravais_lattice`, `crystal_structures` | `lattice.primitive(type,a)` | `{a1,a2}` in 2D, `{a1,a2,a3}` in 3D. Ideal HCP c/a = √(8/3); rectangular and oblique examples have fixed aspect/skew. |
| `reciprocal_lattice`, `ewald_sphere`, `bragg_laue` | `lattice.reciprocal(a1,a2,a3?)` | `{b1,b2}` or `{b1,b2,b3}`; independent input basis; reciprocal coordinates include 2π. |
| `crystal_structures`, `close_packing` | `lattice.packing(type)` | `{f,z,nPerCell}`; hard-sphere contact and conventional cell count (HCP hexagonal prism has six atoms; primitive hexagonal cell has two). |
| `wigner_seitz`, `brillouin_zones` | `lattice.wignerSeitz2d(a1,a2)`; `lattice.bzPoints(type)` | WS `Array<[x,y]>`, CCW, for independent planar vectors; use reciprocal vectors for the first BZ. BZ is a label→vector record: SC `Γ,X,M,R`; BCC `Γ,H,N,P`; FCC `Γ,X,W,L,K,U`; square `Γ,X,M`; hex2d `Γ,M,K`. Cartesian coordinates in 2π/a. |
| `structure_factor`, `powder_xrd`, `bragg_laue` | `xrd.structureFactor` | `{re,im,F2}`; kinematic elastic scattering, real site factors and fractional conventional coordinates. |
| `structure_factor`, `powder_xrd`, `electron_neutron` | `xrd.formFactor(Z,s_invA)` | `number` (electrons); neutral-atom X-ray Cromer–Mann fit for the specified elements, not electron/neutron factors. |
| `powder_xrd` | `xrd.scherrer` | `number` in nm, after instrumental broadening correction; do not attribute strain broadening to size. |
| `debye_waller`, `powder_xrd` | `xrd.debyeWaller` | `{u2_A2,B_A2,factor}`; harmonic isotropic Debye MSD including zero-point motion; `factor` is the intensity factor at spacing `d_nm`. |
| `vdw_lj` | `bond.lj`; `bond.ljCrystal` | `{U,F}` in eV and eV/nm; `{r0_nm,U0_eV_per_atom,B_GPa,A6,A12}`. Additive unrelaxed 12–6 pair model and infinite lattice sums for SC/BCC/FCC. |
| `ionic_madelung` | `bond.madelung(structure,nShells)`; `bond.bornMayer` | `{alpha,partial}` with `partial` a `number[]`, `{U0_eV_per_pair,B_GPa}`. Ideal ionic lattices, cubic Evjen shells or 1D chain; Born–Mayer assumes ±e, equilibrium and short repulsion range compared with `R0_nm`. |
| `covalent_bond` | `bond.h2` | `{Eb_eV,Ea_eV}` relative to separated H + p; minimal fixed-1s LCAO **H₂⁺**, not neutral H₂. |
| `elastic_constants`, `elastic_waves` | `elastic.cubic(mat)`; `elastic.soundSpeeds` | `{C11,C12,C44,rho_kgm3}` and `[vL,vT1,vT2]` in m/s with `.B` in GPa and `.A` dimensionless. Positive-density, mechanically stable, long-wavelength cubic crystal. `vL` is the mode with strongest longitudinal projection. |
| `monatomic_chain`, `elastic_waves` | `phonon.monatomic` | `{omega,vg}` in rad/s and m/s, input `k` in rad/nm; harmonic nearest-neighbor chain. At Γ `vg` is the positive-side limit. |
| `phonon_3d`, `inelastic_neutron`, `raman` | `phonon.fcc` | `{s,ticks,branches,pol}` with `branches[mode][sample]` in THz and `pol[sample] = ['L','T','T']`. L/T are relative to the wavevector, not guaranteed continuous eigenvector tracking. Monoatomic FCC, central NN springs only; no optical modes or scattering intensities. |
| `phonon_dos` | `phonon.dos` | `{nu_THz,g}`; modes/(atom·THz), ∫g dν = 3 by trapezoidal quadrature, including the pedagogically rescaled 1D chain. FCC DOS is a sampled histogram, not fine-resolution dispersion data. |
| `phonon_quanta`, `inelastic_neutron` | `phonon.bose(E_eV,T)` | `number`, harmonic mode with `E_eV>0`; Γ zero-mode display is finite-capped. |
| `einstein_debye` | `thermal.cv` | `number` = Cv/(3NkB), harmonic Debye continuum, single-frequency Einstein model or classical Dulong–Petit limit. |
| `thermal_expansion` | `thermal.expansion` | `{shift_nm,alpha_per_K}`; classical 1D Boltzmann average in the local LJ well; no quantum effects, melting or dissociation. |
| `thermal_conductivity`, `umklapp` | `thermal.kappa` | `{kappa,l_umklapp,l_eff}` = W/(m·K), m, m. Boundary + activated Umklapp kinetic approximation with a fixed 1 nm Umklapp prefactor. |
| `free_electron_gas`, `fermi_dirac`, `electronic_heat`, `fermi_surface` | `fermi.gas`; `fermi.mu`; `fermi.sommerfeldGamma` | `{kF_m,EF_eV,TF_K,vF_ms,rs_a0,g_EF_per_eV_m3}` (`kF_m` in m⁻¹); `number` in eV; `number` in mJ/(mol·K²). Spin-degenerate 3D parabolic gas; Sommerfeld formulas require T ≪ TF. |
| `drude`, `plasmons`, `wiedemann_franz` | `drude.ac`; `drude.plasma`; `drude.wf` | `{sigma_re,sigma_im,eps_re,eps_im,R}`; `{omega_p,E_p_eV,lambda_p_nm}`; `number` in W/(m·K). Local isotropic single relaxation time, angular frequencies in rad/s, normal incidence; WF is the degenerate/elastic-scattering limit. |
| `work_function` | `emission.richardson`; `emission.fowlerNordheim` | Each `number` in A/m². Ideal thermionic surface with fixed work function; elementary triangular-barrier cold emission without image-force correction or emitter geometry. |
| `tight_binding`, `band_filling`, `fermi_surface`, `graphene` | `bands.tb2d`; `bands.tbPath` | `[E]` for square/triangular or `[Eminus,Eplus]` for honeycomb; `{s,ticks,bands}` with `bands[band][sample]`. Orthogonal NN/NNN hops; honeycomb `a` is the triangular Bravais period, not the bond length. |
| `nearly_free`, `fermi_surface` | `bands.nfe2d` | `[E0,E1,E2,E3]` ascending, eV; square separable first Fourier harmonics with `V_eV` per plane-wave hop, `kx,ky` in rad/nm, reciprocal cutoff `nG` per axis (1–6). |
| `curie_paramagnetism` | `mag.brillouin(J,x)`; `mag.langevin(x)`; `mag.paramagnet` | `number`; `number`; `{M_over_Ms,chi_SI,curieC}`. Noninteracting quantum moments / classical dipoles, with low-field Curie limit. `chi_SI` is differential χ. |
| `weiss_ferromagnet`, `exchange`, `ising` | `mag.weiss` | `{m,chi}`; stable branch of uniform mean field (positive branch at zero field), `chi = dm/dB` in T⁻¹. Critical fluctuations and domains not modeled. |
| `antiferromagnetism` | `mag.neel` | `{T,chi_parallel,chi_perp}` three `number[]`, T in K; spin-½ two-sublattice mean field with unit Curie constant, not absolute SI susceptibility. |
| `magnons` | `mag.magnon`; `mag.blochT32` | `number` in meV; `number` = ΔM/M. FM nearest-neighbor Heisenberg with scalar `k` for chain or vector `k` for SC; Bloch law is 3D and low T, not a near-Tc or 1D law. |
| `pauli_paramagnetism`, `diamagnetism` | `mag.pauli`; `mag.larmor` | Each `number` (SI volume susceptibility). Weak-field degenerate 3D free electrons and isotropic localized bound-electron diamagnetism, respectively. |
| `gmr` | `mag.gmr` | `{R,MR}` with `MR=(R_AP−R_P)/R_P`; two independent spin current channels, identical plates, no spin flips or interface transport model. |
| `zero_resistance`, `meissner`, `london`, `bcs`, `type_ii` | `supercon` | Each `Al, Sn, In, Pb, Nb, Hg, V, NbTi, Nb3Sn, MgB2, YBCO` record has `{Tc_K,lambdaL_nm,xi_nm,gap0_meV,type}` and exactly one of `Hc0_T` (I) or `Hc2_T` (II). Illustrative bulk/engineering scales, not sample-, orientation- or gap-resolved measurements. |
| `bcs`, `sc_tunneling` | `sc.gap`; `sc.gap0`; `sc.didv` | `number` = Δ(T)/Δ(0); `number` in meV; `number[]` of normalized N–I–S conductance by bias. Isotropic weak-coupling BCS; Dynes DOS + Fermi thermal smearing; unbroadened singularities are bin-averaged. |
| `meissner`, `london` | `sc.london`; `sc.lambdaT`; `sc.hc` | `number` = B/B0; `number` in nm; `number` in `Hc0` units. Local London half-space, two-fluid below Tc, empirical Hc parabola; at or above Tc `lambdaT` is capped for display, not a normal-state penetration depth. |
| `type_ii` | `sc.typeII` | `{Hc1,Hc2}` in T. GL Hc2 and large-κ approximation to Hc1, not quantitative near κ=1/√2. |
| `flux_quantization`, `josephson` | `sc.squid`; `sc.josephson` | `number` in µA; `{Vavg}` in V with SI inputs for RSJ. Two identical junctions (zero-L exact, finite-L sampled static envelope); overdamped Josephson junction without capacitance or noise. |
| `dielectric_polarization` | `diel.clausiusMossotti` | `number` = εr; homogeneous isotropic Lorentz local field with nα/(3ε0) < 1. |
| `lorentz_oscillator`, `phonon_polariton`, `kramers_kronig` | `diel.lorentz`; `diel.kk`; `diel.lst` | `{eps_re,eps_im,n,k,R}`; `number[]`; `number` = ωL. Passive local oscillator normal incidence, finite-window PV on strictly increasing nonnegative ω with endpoint regularization, lossless single polar mode for LST. |
| `ferroelectricity` | `diel.landauFE` | `{F,P_eq,order}` with `F: Array<[P,energy]>` and `order: '2nd'` or `'1st'` from zero-field quartic sign. Scalar uniform equilibrium, sixth order for b<0, not a hysteresis/domain-dynamics solver. `Tc` is the zero of the quadratic coefficient, not necessarily the first-order coexistence T. |
| `point_defects` | `defect.schottky`; `defect.frenkel` | Each `number` = n/N; dilute equilibrium, formation energy per vacancy or Frenkel pair, respectively. If given a Schottky pair energy, halve it for `Ev_eV`. |
| `atomic_diffusion` | `defect.diffusion`; `defect.erfc` | `number` in m²/s; `number` in concentration input units. Single Arrhenius barrier and constant-D semi-infinite diffusion with a clamped surface concentration. |
| `order_disorder` | `alloy.braggWilliams` | `number` = S; equiatomic two-sublattice mean field with symmetry-selected positive branch, no short-range order. |
| `ssh_model`, `berry_phase` | `topo.ssh` | `{E,psi,winding}`; sorted `E[mode]`, normalized real `psi[mode][site]`, `2N` modes and sites, `winding` 0 or 1 for the given unit cell. Up to 200 cells; gap closing invalidates the topological index. Periodic modes are real standing waves, not complex Bloch spinors for Berry phase integration. |
| `topological_insulator`, `berry_phase` | `topo.haldane` | `{chern,gap}`; spinless honeycomb, integer FHS Chern away from gap closure, sampled minimum direct gap (not indirect gap); mesh includes Dirac points. |
| `graphene` | `topo.graphene` | `[Eminus,Eplus]`, NN honeycomb only, `a_nm` is Bravais period and `kx,ky` are rad/nm. |
| `anderson_localization` | `loc.anderson` | `{xi,psi}`; ξ in site spacings from finite-length transfer product at `E`, normalized real eigenstate near `E` on up to 400 open sites. Unit hopping and box-distributed onsite energy; clean in-band limit capped at `1e12`. |
| `mott_hubbard` | `hubbard.dimer`; `hubbard.mottGap` | `{E,gs,spinGap}` with six sorted two-electron levels, `gs` is the ground-state energy; `number` = max(U−W,0). Exact two sites versus heuristic bandwidth subtraction, not a lattice critical U. |
| `peierls_cdw` | `cdw.peierls` | `{Egain,gap}`; `Egain` is a nonnegative electronic energy lowering **per site**, no elastic cost. Spinful half-filled dimerized periodic chain; odd N is rounded down to a whole number of dimers. |
| `de_haas_van_alphen` | `qm.dhva` | `number[]` aligned to `B_T` (≤400), dimensionless relative amplitude; fundamental LK thermal and Dingle damping, no spin reduction or absolute amplitude. |

Use inherited `lattice.constants`, `xrd.peaks`, `phonon.chain`, `phonon.debye`, `phonon.einstein`, `bands.kp`, `bands.nfe`, `bands.tb1d`, `bands.dos`, `dyn.*`, `qm.landau`, `optics.exciton`, `imp.hydrogenic`, `stats.*` and the rest of the original modules unchanged. This does not add a general 14-Bravais-lattice solver, a fractional-QHE many-body solver or a separate model per catalog entry.

## Signature changes

No specified property name was renamed. For §3 placeholders or incomplete signatures:

- `phonon.monatomic({M_amu,C_Nm,a_nm,k})` returns `{omega,vg}`. `phonon.fcc` accepts `a_nm`, but its tabulated path is reduced (2π/a); only `C1_Nm`/`M_amu` set the frequencies at a fixed reduced point. `phonon.dos` recognizes `theta`/`thetaD` and `C_Nm`/`C1_Nm`.
- `elastic.soundSpeeds(...)` is an array with `.B` and `.A`. Read those attributes directly; `JSON.stringify` on an array omits them. `mag.neel({...})` returns `{T,chi_parallel,chi_perp}`, sampled on `[0,2*TN]` with optional `npts`.
- `sc.hc({Tc,Hc0,T=0})` accepts the omitted temperature; omitting it returns the zero-temperature field. `sc.squid` interprets `Ic_uA` as the critical current **of one junction**, so the zero-L zero-flux peak is twice that value.
- `diel.kk` accepts optional `eps_inf` (default 1). `diel.landauFE` uses the plot-ready `{F,P_eq,order}` shape, accepts `npts`, and resolves the global minimum rather than traversing metastable branches. `defect.erfc({x_m,t_s,D_m2s,cs,c0})` is the requested profile entry point.
- `bands.tbPath` and `phonon.fcc` accept a path string or list of symmetry labels; `G`, `Gamma` and `Γ` resolve to the same point. `t2` defaults to 0 on `bands.tbPath`. `topo.ssh` uses `N` as the number of unit cells, not sites.

## Numerical checks and references

| Check | Reference / target | Measured |
| --- | --- | --- |
| Cu (fcc a = 0.3615 nm) | n = 8.47×10²⁸ m⁻³; EF ≈ 7 eV; TF ≈ 8.16×10⁴ K; vF ≈ 1.57×10⁶ m/s | 8.467×10²⁸; 7.031 eV; 81,593 K; 1.573×10⁶ m/s (spin-degenerate free gas) |
| Na | EF ≈ 3.24 eV | 3.239 eV from 2.65×10²⁸ m⁻³; this textbook density is stored independently of the rounded ambient lattice parameter |
| Packing FCC/BCC/SC/diamond | 0.7405 / 0.6802 / 0.5236 / 0.3401 | 0.740480 / 0.680175 / 0.523599 / 0.340087 |
| Madelung NaCl/CsCl/ZnS; chain | 1.7476 / 1.7627 / 1.6381; 2 ln 2 | 1.747567 / 1.762675 / 1.638055 at 12 Evjen shells; 1.386297 at 400 chain shells |
| FCC 12–6 minimum | 1.09σ and −8.6ε per atom | 1.09017σ and −8.6102ε |
| Si(111), Cu Kα | 2θ ≈ 28.44° | ≈28.44° (inherited `xrd.peaks`) |
| Cv/(3NkB) at T=Θ | Debye 0.952; Einstein 0.921 | 0.951732; 0.920674 |
| Al plasma energy, Lorenz number, von Klitzing resistance | ≈15.8 eV; 2.443×10⁻⁸ WΩ/K²; 25,812.807 Ω | 15.782 eV; 2.443×10⁻⁸ WΩ/K²; 25,812.80745 Ω |
| Richardson at 2000 K, W = 4.5 eV | §3 supplies both A = 1.2017×10⁶ A/(m²·K²) and ≈5×10³ A/m² | **21.9966 A/m²** from A T² exp(−W/kBT). The two targets conflict; the code/test follow the specified equation and constant. |
| Brillouin and Weiss | B₁/₂(x)=tanh(x); m→1 at T→0, exponent ½ at Tc in zero field | Verified against tanh and the approach to m²/[3(1−T/Tc)] = 1 for J=½. |
| BCS and SQUID | 1.764 kBTc; ≈0.95 at T/Tc=½; zero at Φ/Φ₀=½ | 1.764 kBTc; 0.956818; numerically zero at half flux for βL=0. |
| LST, Bragg–Williams | NaCl √(5.9/2.25); S(0.9 Tc)≈0.53 | 1.6193; 0.52543. |
| SSH and Haldane | Open-chain edge pair for v<w; topological phase for \|M\|<3√3\|t2 sin φ\| | v=.5,w=1,N=20: ±7.15×10⁻⁷ (finite-length splitting), eigenpair residuals checked; t1=1,t2=.1,φ=π/2: \|C\|=1 and gap 1.03923 at M=0, C=0 at M=1. |

Additional regressions verify reciprocal duality, Wigner–Seitz area, extinction selection rules, Christoffel axes, phonon DOS normalization, dielectric response, diffusion boundaries, and representative properties of the tight-binding, magnetic, localization and many-body models. The finite-output sweep covers all 71 new functions plus tables over teaching-scale inputs (not arbitrary malformed input).

Primary textbook cross-checks: Charles Kittel, *Introduction to Solid State Physics*, 8th ed., chs. 1–6, 9–13, 14 and 20; Ashcroft & Mermin, *Solid State Physics*, chs. 1–2 and 9, Tables 1.1 and 2.3. `metals` uses representative ambient values from the handbook resistivity/lattice/work-function tables together with textbook free-electron, Debye and heat-capacity scales. `elastic.cubic` uses representative entries from the *CRC Handbook of Chemistry and Physics* single-crystal stiffness and density tables, with the Christoffel model from Kittel ch. 4. `supercon` uses the superconductivity tables and scale estimates in Kittel ch. 10 and handbook superconducting-material data; alloy, film and anisotropic entries are illustrative, not a traceable fit to one measurement. Per-model references are in the implementation comments (including Cromer–Mann/IT92, Tinkham, FHS and LK).
