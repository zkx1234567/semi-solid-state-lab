# 格物 SolidLab — 架构与协作契约 / Architecture & Collaboration Contract

第四个姊妹站：[FabPath 芯路](https://github.com/zkx1234567/semi-process-lab)（工艺）· [芯理 DeviceLab](https://github.com/zkx1234567/semi-device-lab)（器件）· [能带 BandLab](https://github.com/zkx1234567/semi-physics-lab)（半导体物理）· **格物 SolidLab（固体物理）**。
本站讲一般固体物理（Kittel《固体物理导论》、黄昆《固体物理学》、Ashcroft & Mermin 的主线）：晶体结构与对称性、衍射、结合与弹性、晶格动力学与声子、热学性质、自由电子与金属、能带、磁场中的电子、半导体基础、介电/铁电/光学、磁性、超导、缺陷与扩散、低维/关联/拓扑。每个主题都有**可交互动画 + 公式 + 通俗讲解 + 测验**，通俗易懂且不失严谨。与 BandLab 重叠的主题在 catalog 里用 `bl` 字段链接过去（本站讲普遍的固体物理，BandLab 讲半导体专题）。

Fourth sister site: general solid-state physics — metals, magnets and superconductors are first-class citizens, not only semiconductors.

纯静态网页，无构建步骤，必须能从 `file://` 打开 → 所有数据用 `<script>` 挂到 `window`（不用 fetch/JSON/ES modules）。零外部 CDN。框架沿用 BandLab（命名空间 `Band*` → `Solid*`）。

## 1. 分工 / Ownership

| 部分 / Part | 文件 / Files | 负责 / Owner |
|---|---|---|
| 主题目录（ID 契约） | `data/catalog.js` → `window.SolidCatalog` | Claude |
| 本文档 | `docs/ARCHITECTURE.md` | Claude |
| 动画与交互实验 | `js/anim/*.js` → `window.SolidAnim`; `tests/anim.smoke.js` | Claude |
| 物理模型库（数值核心） | `js/phys.js` → `window.SolidPhys`; `tests/phys.test.js` | Codex |
| 界面 + 公式渲染 | `index.html`, `css/style.css`, `js/app.js`, `js/ui-strings.js`, `js/math.js`, `tests/ui.smoke.js` | Codex |
| 讲解文字 + 公式 + 测验（中/英） | `data/text.zh.js`, `data/text.en.js` → `window.SolidText.zh / .en`（由 `docs/briefs/agy-assemble.js` 从 `docs/briefs/agy/out-*.json` 生成，不要手改） | Antigravity |
| README 中/英 | `README.md`, `README.en.md` | Antigravity 起草，Claude 定稿 |

不要修改别人负责的文件；发现问题写进 `docs/REVIEW-<who>.md`。交叉审查：Codex 用 `SolidPhys` 数值核对文字中的公式与算例、并在浏览器里 QA 动画；Antigravity 审查动画字幕的物理表述；Claude 审查物理模型适用范围与 UI。

Script load order in `index.html`:
`data/catalog.js`, `data/text.zh.js`, `data/text.en.js`, `js/ui-strings.js`, `js/math.js`, `js/phys.js`, `js/anim/core.js`, `js/anim/physx.js`, then one file per category
`js/anim/labs-{structure,diffraction,bonding,phonons,thermal,metals,bands,magnetotransport,semi,dielectric,magnetism,supercond,defects,frontier}.js`, `js/anim/api.js`, `js/app.js`.

## 2. 单位与常数 / Units & constants

- 固体物理惯用单位：长度 **nm / Å**（宏观尺寸 cm 或 m，须在参数名写明，如 `a_nm`, `L_cm`），能量 **eV / meV**，温度 **K**，磁场 **T**，频率 **THz / Hz**（写明），浓度 **cm⁻³ 或 m⁻³**（写明），电阻率 **Ω·m**。
- CODATA 2018：e = 1.602176634e-19 C, k_B = 8.617333262e-5 eV/K, h = 6.62607015e-34 J·s, ħ = 1.054571817e-34 J·s, m_e = 9.1093837015e-31 kg, μ_B = 5.7883818060e-5 eV/T, μ₀ = 4π×1e-7 H/m, ε₀ = 8.8541878128e-12 F/m, N_A = 6.02214076e23, Φ₀ = h/2e = 2.067833848e-15 Wb, R_K = h/e² = 25812.80745 Ω, L₀ = π²k²/3e² = 2.443e-8 WΩ/K²。
- 材料数据来源：Kittel 8th ed. 表格（自由电子参数表 6.1、德拜温度表 5.1、结合能表 3.1、超导表 10.1、磁性表 11/12）、Ashcroft & Mermin 表 1.1/2.1、CRC Handbook。
- 每个简化模型必须写明**近似条件**。动画为示意、不按真实比例；数值曲线来自 `SolidPhys`，量级正确。

## 3. SolidPhys (Codex) — `js/phys.js`

起点是 BandLab 的 `BandPhys`（已复制并改名为 `SolidPhys`；保留全部已有函数与测试，其中 `xrd.peaks, phonon.chain, phonon.debye, phonon.einstein, bands.nfe, bands.kp, bands.tb1d, bands.dos, dyn.*, qm.*, qm.landau, optics.exciton, imp.hydrogenic, stats.*` 直接复用）。新增（纯函数、无 DOM、对象参数、绝不返回 NaN/Infinity、每次调用 < 5 ms（标注的除外），数组 ≤ 400 点，返回对象字段名严格按下表）：

```js
/* constants & tables */
SolidPhys.K                          // constants above (SI + eV units), e.g. K.kB_eV, K.muB_eV, K.Phi0, K.RK, K.L0
SolidPhys.metals                     // {Li, Na, K, Cu, Ag, Au, Al, Fe, Pb, Nb, Zn, Mg}: {n_m3 (conduction e density), rs_a0, rho_295K_Ohm_m, thetaD_K, gamma_mJ_molK2, W_eV (work fn), valence, a_nm, structure}
SolidPhys.supercon                   // {Al, Sn, In, Pb, Nb, Hg, V, NbTi, Nb3Sn, MgB2, YBCO}: {Tc_K, Hc0_T or Hc2_T, lambdaL_nm, xi_nm, gap0_meV, type:'I'|'II'}

/* structure */
SolidPhys.lattice.primitive(type, a)       // type 'sc'|'bcc'|'fcc'|'hcp'|'square'|'hex2d'|'rect2d'|'oblique2d' → {a1,a2,a3?} arrays (same unit as a); hcp uses ideal c/a = √(8/3)
SolidPhys.lattice.reciprocal(a1, a2, a3?)  // → {b1,b2,b3?} with a_i·b_j = 2π δ_ij (2D: in-plane)
SolidPhys.lattice.packing(type)            // 'sc'|'bcc'|'fcc'|'hcp'|'diamond' → {f (packing fraction), z (coordination), nPerCell}
SolidPhys.lattice.wignerSeitz2d(a1, a2)    // → polygon vertices [[x,y],...] (counter-clockwise) of the 2D WS cell; same routine for BZ when given b1,b2
SolidPhys.lattice.bzPoints(type)           // 'sc'|'bcc'|'fcc'|'square'|'hex2d' → {Γ:[..], X:[..], ...} in units of 2π/a

/* diffraction */
SolidPhys.xrd.structureFactor({basis:[{f, r:[x,y,z]}], hkl:[h,k,l]}) → {re, im, F2}  // r in conventional-cell fractions
SolidPhys.xrd.formFactor(Z, s_invA)        // Cromer–Mann 4-Gaussian fit for H, C, O, Na, Al, Si, Cl, K, Fe, Cu, Ga, As (s = sinθ/λ in Å⁻¹)
SolidPhys.xrd.scherrer({lambda_nm, fwhm_deg, twoTheta_deg, K:0.9}) → size_nm
SolidPhys.xrd.debyeWaller({T, thetaD, M_amu, d_nm}) → {u2_A2 (⟨u_x²⟩ incl. zero-point), B_A2 (8π²⟨u²⟩), factor e^{-2M}}  // Debye model
SolidPhys.xrd.rdfLJ({rho_star, T_star, npts}) → {r (σ units), g[]}   // optional: Percus–Yevick hard-sphere or tabulated; or skip if > 5 ms

/* bonding */
SolidPhys.bond.lj({eps_eV, sigma_nm, r_nm}) → {U, F}                      // pair potential & force
SolidPhys.bond.ljCrystal({eps_eV, sigma_nm, lattice:'fcc'|'bcc'|'sc'}) → {r0_nm, U0_eV_per_atom, B_GPa, A6, A12}  // lattice sums (fcc A12 12.13188, A6 14.45392)
SolidPhys.bond.madelung(structure, nShells)     // 'nacl'|'cscl'|'zincblende'|'chain' → {alpha, partial:[α after shell 1..n]} (Evjen-neutral cubes so partials converge; chain → 2 ln 2)
SolidPhys.bond.bornMayer({alpha, R0_nm, rho_nm}) → {U0_eV_per_pair, B_GPa}
SolidPhys.bond.h2({R_A}) → {Eb_eV, Ea_eV}       // LCAO H2+ (or Heitler–London H2) bonding/antibonding vs separation
SolidPhys.elastic.cubic(mat)                    // {Cu, Al, Si, NaCl, W, Fe}: {C11, C12, C44 (GPa), rho_kgm3}
SolidPhys.elastic.soundSpeeds({C11,C12,C44,rho_kgm3, dir:[1,0,0]}) → [vL, vT1, vT2] (m/s) by solving the Christoffel equation; plus bulk modulus B and anisotropy A = 2C44/(C11−C12)

/* phonons */
SolidPhys.phonon.chain(...)                     // existing diatomic chain (keep); monatomic when M1 = M2 (gap → 0)
SolidPhys.phonon.monatomic({M_amu, C_Nm, a_nm, k}) → ω (rad/s); plus vg
SolidPhys.phonon.fcc({path:'G-X-W-L-G-K', npts:150, C1_Nm, M_amu, a_nm}) → {s[], ticks[{s,label}], branches:[[THz...]×3], pol:[['L','T','T'] per point]}  // nearest-neighbour central-force fcc (Cu-like)
SolidPhys.phonon.dos({model:'fcc'|'debye'|'chain', npts:200, ...}) → {nu_THz[], g[] (normalised to 3 per atom)}   // fcc: sample the BZ (≤ 20 ms OK)
SolidPhys.phonon.bose(E_eV, T) → n

/* thermal */
SolidPhys.thermal.cv({model:'debye'|'einstein'|'dulong', T, theta}) → Cv in units of 3Nk (0…1)
SolidPhys.thermal.expansion({eps_eV, sigma_nm, T}) → ⟨x⟩ shift (nm) for an anharmonic (LJ) well by classical Boltzmann average; and alpha_per_K
SolidPhys.thermal.kappa({T, thetaD, L_m (boundary), C_per_m3K, v_ms, b:2}) → {kappa, l_umklapp, l_eff}   // κ = ⅓ C v ℓ, ℓ_U ∝ e^{Θ/bT}, Matthiessen with boundary

/* metals */
SolidPhys.fermi.gas({n_m3, m_eff:1}) → {kF_m, EF_eV, TF_K, vF_ms, rs_a0, g_EF_per_eV_m3}
SolidPhys.fermi.mu({EF_eV, T}) → μ(T) (Sommerfeld, 3D)
SolidPhys.fermi.sommerfeldGamma({n_m3, Z}) → γ (mJ mol⁻¹ K⁻²)
SolidPhys.drude.ac({n_m3, tau_s, m_eff, omega}) → {sigma_re, sigma_im, eps_re, eps_im, R}   // ε_core = 1 unless eps_inf given
SolidPhys.drude.plasma({n_m3, m_eff, eps_inf:1}) → {omega_p, E_p_eV, lambda_p_nm}
SolidPhys.drude.wf({T, rho_Ohm_m}) → κ_e = L0 σ T
SolidPhys.emission.richardson({W_eV, T}) → J (A/m²) with A = 1.2017e6 A m⁻² K⁻²; emission.fowlerNordheim({W_eV, F_Vnm}) → J

/* bands (2D tight binding etc.) */
SolidPhys.bands.tb2d({lattice:'square'|'triangular'|'honeycomb', t, t2, kx, ky, a}) → [E...] (1 or 2 bands)
SolidPhys.bands.tbPath({lattice, t, path, npts}) → {s[], ticks[], bands[[...]]}
SolidPhys.bands.nfe2d({lattice:'square', V_eV, kx, ky, a_nm, nG:2}) → lowest 4 bands (plane-wave diagonalisation) — for Harrison / Fermi-surface lab

/* magnetism */
SolidPhys.mag.brillouin(J, x) → B_J(x); mag.langevin(x)
SolidPhys.mag.paramagnet({J, g, T, B_T, n_m3}) → {M_over_Ms, chi_SI, curieC}
SolidPhys.mag.weiss({J:1/2, Tc, T, B_T, g:2}) → {m (M/Ms, self-consistent, picks the stable root), chi}
SolidPhys.mag.neel({TN, theta_p}) → χ(T) curves for AFM above/below TN (mean field, parallel & perpendicular)
SolidPhys.mag.magnon({J_meV, S, a_nm, k}) → ħω (meV) (Heisenberg FM, nearest neighbour, chain or sc); mag.blochT32({J_meV, S, T}) → ΔM/M
SolidPhys.mag.pauli({n_m3, EF_eV}) → χ_P (SI); mag.larmor({Z_eff, r2_A2, n_m3}) → χ_dia (SI)
SolidPhys.mag.gmr({rUp, rDown, config:'P'|'AP'}) → {R, MR}   // two-current (Mott) resistor model

/* superconductivity */
SolidPhys.sc.gap({T, Tc}) → Δ(T)/Δ(0) (numerical BCS self-consistency, weak coupling Δ0 = 1.764 kTc), sc.gap0({Tc}) → meV
SolidPhys.sc.london({lambda_nm, x_nm}) → B/B0 = e^{-x/λ}; sc.lambdaT({lambda0_nm, T, Tc}) (two-fluid 1/√(1−t⁴))
SolidPhys.sc.didv({Delta_meV, T, V_mV[], Gamma_meV:0}) → normalised N–I–S conductance (Dynes broadening + thermal smearing)
SolidPhys.sc.hc({Tc, Hc0}) → Hc(T) = Hc0(1 − t²); sc.typeII({kappa, Hc_T}) → {Hc1, Hc2}
SolidPhys.sc.squid({Ic_uA, Phi_over_Phi0, beta_L:0}) → Ic_max (symmetric dc SQUID |cos(πΦ/Φ0)|)
SolidPhys.sc.josephson({Ic, R, Ibias}) → {Vavg} (overdamped RSJ: V = R√(I² − Ic²))

/* dielectric & optics */
SolidPhys.diel.clausiusMossotti({n_m3, alpha_SI}) → εr
SolidPhys.diel.lorentz({omega0, omegap, gamma, eps_inf, omega}) → {eps_re, eps_im, n, k, R}
SolidPhys.diel.kk({omega[], eps_im[]}) → eps_re[] (numerical KK, principal value)
SolidPhys.diel.lst({omegaT, eps0, epsInf}) → omegaL
SolidPhys.diel.landauFE({a0, Tc, b, c, T, E}) → {F(P) array, P_eq, order:'2nd'|'1st'}

/* defects & alloys */
SolidPhys.defect.schottky({Ev_eV, T}) → n/N = e^{−Ev/kT}; frenkel({E_eV, T}) → e^{−E/2kT}
SolidPhys.defect.diffusion({D0_m2s, Q_eV, T}) → D; and erfc profile c(x,t)
SolidPhys.alloy.braggWilliams({Tc, T}) → long-range order S(T) (self-consistent S = tanh(S Tc/T) for AB 50/50)

/* frontier */
SolidPhys.topo.ssh({v, w, N, open:true}) → {E[] (sorted), psi:[[...]] (2N), winding}
SolidPhys.topo.haldane({t1, t2, phi, M, n:24}) → {chern (Fukui–Hatsugai–Suzuki), gap}
SolidPhys.topo.graphene({t, kx, ky, a_nm}) → ±|f(k)|
SolidPhys.loc.anderson({W, N:200, E, seed}) → {xi (localisation length, transfer matrix), psi[] (an eigenstate near E)}  // ≤ 20 ms
SolidPhys.hubbard.dimer({t, U}) → {E[] (6 states), gs, spinGap}; hubbard.mottGap({U, W}) (Hubbard-I style)
SolidPhys.cdw.peierls({t, delta, N}) → {Egain, gap}
SolidPhys.qm.landau(...)                        // existing (QHE)
SolidPhys.qm.dhva({F_T, B_T[], T, m_eff, TD}) → M oscillation (Lifshitz–Kosevich, fundamental harmonic)
```

数值核对（每项至少一个测试，带容差）：Cu fcc a = 0.3615 nm → n = 8.47e28 m⁻³, E_F = 7.00 eV, T_F = 8.16e4 K, v_F = 1.57e6 m/s；Na E_F 3.24 eV；Madelung NaCl 1.7476, CsCl 1.7627, zincblende 1.6381, chain 2 ln 2；LJ fcc r0 = 1.09σ，U0 = −8.6ε；packing fcc 0.7405, bcc 0.6802, sc 0.5236, diamond 0.3401；Cu Kα Si(111) 2θ = 28.44°；Debye Cv(T = Θ_D) = 0.952；Einstein Cv(T = Θ_E) = 0.921；Drude Al ħω_p ≈ 15.8 eV；L₀ = 2.443e-8；Richardson W = 4.5 eV, T = 2000 K → ~ 5e3 A/m²（量级）；Brillouin B_{1/2}(x) = tanh x；Weiss m(T → 0) → 1，m ∝ (1 − T/Tc)^{1/2} 近 Tc；BCS Δ0 = 1.764 kTc，Δ(T/Tc = 0.5) ≈ 0.95 Δ0；squid Ic(Φ0/2) = 0；LST ω_L/ω_T = √(ε0/ε∞)，NaCl 5.9/2.25；Bragg–Williams S(0.9 Tc) ≈ 0.53；SSH v < w 开链两个零能态；Haldane |Chern| = 1 for M < 3√3 t2 sin φ；R_K 25812.807。

## 4. SolidAnim (Claude) — `js/anim/*`

API 与 BandLab 相同：

```js
SolidAnim.has(id) / ids() / setLang('zh'|'en') / createLab(container, id, {lang}) → lab {play,pause,restart,destroy,set,onCaption}
SolidAnim.thumbnail(canvas, id)
```
Lab spec: `SolidLabs.define(id, { params, choices, resetOn, height, init(S,P,M), model(P), step(S,dt,P,M), draw(g,S,P,M), caption(P,M,S) })`。`model` 纯函数；`caption` 每帧重算，读数必须与画面一致。画布逻辑宽度 ≥ 940 px（窄屏整体缩放）。labs 通过 `js/anim/physx.js`（`SolidX`）调用 `SolidPhys`；`SolidPhys` 缺某函数时 `SolidX` 内有简化后备实现，并在 smoke test 中报告。

## 5. SolidText (Antigravity) — 条目结构

```js
window.SolidText.zh = { topic: { <id>: { summary, analogy, principle[], equations[{name,tex,meaning,vars[[sym,meaning,unit]]}], derivation[], example, numbers, history, applications, misconceptions[], quiz[{q,options[4],answer,explain}] } }, cat: { <catid>: '分类简介' } }
```

## 6. UI (Codex)

沿用 BandLab 的界面与风格（深色主题、左库右文、按类别/年代/学习路径、中英搜索、公式卡片、测验），改动：
- 品牌：格物 SolidLab · 固体物理（English subtitle: Solid-State Physics）。品牌色可与 BandLab 区分（如青绿/晶体主题），但保持同一设计系统。
- 主题页若 catalog 有 `bl` 字段：显示「半导体视角 → 能带 BandLab」外链（`SolidCatalog.SISTER.physics + '#/topic/' + bl`）。
- 首页：四站姊妹链接（BandLab、DeviceLab、FabPath）；推荐路线：bravais_lattice → reciprocal_lattice → bragg_laue → monatomic_chain → einstein_debye → free_electron_gas → bloch_theorem → nearly_free → band_filling → weiss_ferromagnet → meissner → topological_insulator。
- localStorage key `solidlab.lang`。
