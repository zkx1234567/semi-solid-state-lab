/*
 * 格物 SolidLab — topic catalog (the shared contract between physics, text, animation and UI).
 * Owner: Claude. Do not rename ids: text (data/text.*.js), animations (js/anim/*),
 * physics (js/phys.js) and UI (js/app.js) are all keyed by them.
 *
 * Fields
 *   id     unique id (snake_case)
 *   cat    category id (see CATEGORIES)
 *   kind   'concept' (model / theory) | 'effect' (a phenomenon) | 'experiment' (a measurement that reveals the physics)
 *   year   year of first explanation / demonstration (approximate, for the timeline)
 *   name   { zh, en }
 *   pre    prerequisite topic ids (learning path; UI shows them as "先读 / Read first")
 *   rel    related topic ids
 *   level  1 = intro, 2 = undergraduate core, 3 = advanced
 *   bl     optional id of the matching topic in the sister site 能带 BandLab (semiconductor-physics treatment)
 */
(function (root) {
  const CATEGORIES = [
    { id: 'structure',  color: '#9fc5e8', name: { zh: '晶体结构与对称性', en: 'Crystal Structure & Symmetry' } },
    { id: 'diffraction',color: '#76a5af', name: { zh: '衍射与结构测定', en: 'Diffraction & Structure Determination' } },
    { id: 'bonding',    color: '#a2c4c9', name: { zh: '晶体结合与弹性', en: 'Bonding, Cohesion & Elasticity' } },
    { id: 'phonons',    color: '#93c47d', name: { zh: '晶格动力学与声子', en: 'Lattice Dynamics & Phonons' } },
    { id: 'thermal',    color: '#f6b26b', name: { zh: '晶格热学性质', en: 'Thermal Properties of Lattices' } },
    { id: 'metals',     color: '#ffd966', name: { zh: '自由电子与金属', en: 'Free Electrons & Metals' } },
    { id: 'bands',      color: '#6fa8dc', name: { zh: '能带理论', en: 'Band Theory' } },
    { id: 'magnetotransport', color: '#8e7cc3', name: { zh: '磁场中的电子', en: 'Electrons in Magnetic Fields' } },
    { id: 'semi',       color: '#b6d7a8', name: { zh: '半导体基础', en: 'Semiconductor Essentials' } },
    { id: 'dielectric', color: '#ffe599', name: { zh: '介电、铁电与光学', en: 'Dielectrics, Ferroelectrics & Optics' } },
    { id: 'magnetism',  color: '#e06666', name: { zh: '磁性', en: 'Magnetism' } },
    { id: 'supercond',  color: '#7ee0ff', name: { zh: '超导电性', en: 'Superconductivity' } },
    { id: 'defects',    color: '#c27ba0', name: { zh: '缺陷、扩散与合金', en: 'Defects, Diffusion & Alloys' } },
    { id: 'frontier',   color: '#d5a6bd', name: { zh: '低维、关联与拓扑', en: 'Low Dimensions, Correlations & Topology' } },
  ];

  const T = (id, cat, kind, year, zh, en, level, pre, rel, bl) => ({ id, cat, kind, year, level, name: { zh, en }, pre: pre || [], rel: rel || [], bl: bl || null });

  const TOPICS = [
    /* ── structure ── */
    T('bravais_lattice',  'structure', 'concept', 1848, '晶格、基元与 14 种布拉菲格子', 'Lattice, Basis & the 14 Bravais Lattices', 1, [], ['crystal_structures', 'symmetry', 'wigner_seitz'], 'lattice_basis'),
    T('crystal_structures','structure','concept', 1913, '常见晶体结构：sc、bcc、fcc、hcp、NaCl、金刚石', 'Common Structures: sc, bcc, fcc, hcp, NaCl, Diamond', 1, ['bravais_lattice'], ['close_packing', 'structure_factor'], 'diamond_zincblende'),
    T('close_packing',    'structure', 'concept', 1611, '密堆积：ABAB 与 ABCABC、堆垛层错', 'Close Packing: ABAB vs ABCABC & Stacking Faults', 1, ['crystal_structures'], ['dislocations']),
    T('symmetry',         'structure', 'concept', 1830, '对称操作、点群与晶体学限制定理', 'Symmetry Operations, Point Groups & the Crystallographic Restriction', 2, ['bravais_lattice'], ['quasicrystal', 'piezoelectricity']),
    T('wigner_seitz',     'structure', 'concept', 1933, '原胞与维格纳–塞茨原胞', 'Primitive Cells & the Wigner–Seitz Cell', 1, ['bravais_lattice'], ['brillouin_zones']),
    T('reciprocal_lattice','structure','concept', 1921, '倒格子：晶面族的傅里叶对偶', 'The Reciprocal Lattice: Fourier Dual of Lattice Planes', 2, ['bravais_lattice'], ['brillouin_zones', 'bragg_laue'], 'reciprocal_lattice'),
    T('brillouin_zones',  'structure', 'concept', 1930, '布里渊区与高对称点', 'Brillouin Zones & High-Symmetry Points', 2, ['reciprocal_lattice', 'wigner_seitz'], ['nearly_free', 'fermi_surface']),
    T('quasicrystal',     'structure', 'effect',  1984, '准晶：五重对称与彭罗斯拼图', 'Quasicrystals: Five-fold Symmetry & Penrose Tilings', 3, ['symmetry', 'bragg_laue'], ['amorphous_rdf']),

    /* ── diffraction ── */
    T('bragg_laue',       'diffraction', 'concept',    1913, '布拉格定律与劳厄条件', 'Bragg’s Law & the Laue Condition', 1, ['reciprocal_lattice'], ['ewald_sphere', 'structure_factor'], 'xray_diffraction'),
    T('ewald_sphere',     'diffraction', 'concept',    1921, '埃瓦尔德球作图', 'The Ewald Sphere Construction', 2, ['bragg_laue'], ['powder_xrd', 'electron_neutron']),
    T('structure_factor', 'diffraction', 'concept',    1915, '结构因子、原子形状因子与消光规律', 'Structure Factor, Form Factor & Extinction Rules', 2, ['bragg_laue', 'crystal_structures'], ['powder_xrd']),
    T('powder_xrd',       'diffraction', 'experiment', 1916, '粉末衍射与谢乐公式', 'Powder Diffraction & the Scherrer Equation', 2, ['structure_factor', 'ewald_sphere'], ['debye_waller']),
    T('debye_waller',     'diffraction', 'effect',     1914, '德拜–沃勒因子：热振动削弱衍射', 'The Debye–Waller Factor: Thermal Vibrations Dim the Peaks', 3, ['powder_xrd', 'phonon_quanta'], ['inelastic_neutron']),
    T('electron_neutron', 'diffraction', 'experiment', 1927, '电子衍射与中子衍射：表面与磁结构', 'Electron & Neutron Diffraction: Surfaces & Magnetic Order', 2, ['ewald_sphere'], ['antiferromagnetism', 'inelastic_neutron']),
    T('amorphous_rdf',    'diffraction', 'concept',    1930, '非晶与液体：径向分布函数', 'Amorphous Solids & Liquids: the Radial Distribution Function', 3, ['bragg_laue'], ['quasicrystal', 'anderson_localization']),

    /* ── bonding ── */
    T('vdw_lj',           'bonding', 'concept', 1924, '范德瓦耳斯结合与伦纳德–琼斯势', 'Van der Waals Bonding & the Lennard-Jones Potential', 1, [], ['ionic_madelung', 'elastic_constants', 'thermal_expansion']),
    T('ionic_madelung',   'bonding', 'concept', 1918, '离子晶体与马德隆常数', 'Ionic Crystals & the Madelung Constant', 2, ['vdw_lj', 'crystal_structures'], ['dielectric_polarization']),
    T('covalent_bond',    'bonding', 'concept', 1927, '共价键：成键/反键与 sp³ 杂化', 'Covalent Bonds: Bonding/Antibonding & sp³ Hybrids', 2, ['vdw_lj'], ['tight_binding', 'band_filling']),
    T('metallic_bond',    'bonding', 'concept', 1933, '金属键与结合能', 'Metallic Bonding & Cohesive Energy', 2, ['free_electron_gas'], ['vdw_lj']),
    T('elastic_constants','bonding', 'concept', 1822, '应力、应变与弹性常数', 'Stress, Strain & Elastic Constants', 2, ['vdw_lj'], ['elastic_waves', 'dislocations']),

    /* ── phonons ── */
    T('elastic_waves',    'phonons', 'concept',    1830, '固体中的弹性波：纵波与横波', 'Elastic Waves in Solids: Longitudinal & Transverse', 1, ['elastic_constants'], ['monatomic_chain']),
    T('monatomic_chain',  'phonons', 'concept',    1912, '一维单原子链的色散关系', 'Dispersion of the Monatomic Chain', 1, ['elastic_waves', 'reciprocal_lattice'], ['diatomic_chain', 'phonon_quanta']),
    T('diatomic_chain',   'phonons', 'concept',    1912, '双原子链：声学支与光学支', 'Diatomic Chain: Acoustic & Optical Branches', 2, ['monatomic_chain'], ['phonon_polariton', 'raman'], 'phonons'),
    T('phonon_3d',        'phonons', 'concept',    1912, '三维晶格振动：偏振与色散曲线', 'Phonons in 3D: Polarisations & Dispersion Curves', 2, ['diatomic_chain', 'brillouin_zones'], ['inelastic_neutron', 'phonon_dos']),
    T('phonon_quanta',    'phonons', 'concept',    1932, '声子：晶格振动的量子化', 'Phonons: Quantising Lattice Vibrations', 2, ['monatomic_chain'], ['einstein_debye', 'debye_waller']),
    T('inelastic_neutron','phonons', 'experiment', 1955, '非弹性中子散射测量声子谱', 'Measuring Phonons by Inelastic Neutron Scattering', 3, ['phonon_3d', 'ewald_sphere'], ['magnons']),
    T('raman',            'phonons', 'experiment', 1928, '拉曼与布里渊散射', 'Raman & Brillouin Light Scattering', 2, ['diatomic_chain', 'phonon_quanta'], ['phonon_polariton']),

    /* ── thermal ── */
    T('einstein_debye',   'thermal', 'concept', 1907, '晶格热容：杜隆–珀蒂、爱因斯坦与德拜模型', 'Lattice Heat Capacity: Dulong–Petit, Einstein & Debye', 1, ['phonon_quanta'], ['phonon_dos', 'electronic_heat'], 'debye_heat'),
    T('phonon_dos',       'thermal', 'concept', 1912, '声子态密度与范霍夫奇点', 'Phonon Density of States & Van Hove Singularities', 2, ['phonon_3d', 'einstein_debye'], ['inelastic_neutron']),
    T('thermal_expansion','thermal', 'effect',  1908, '非谐效应：热膨胀与格林艾森参数', 'Anharmonicity: Thermal Expansion & the Grüneisen Parameter', 2, ['vdw_lj', 'einstein_debye'], ['thermal_conductivity']),
    T('thermal_conductivity','thermal','concept',1914, '晶格热导：声子气体与平均自由程', 'Lattice Thermal Conductivity: the Phonon Gas', 2, ['einstein_debye', 'phonon_3d'], ['umklapp', 'wiedemann_franz']),
    T('umklapp',          'thermal', 'effect',  1929, '倒逆过程（Umklapp）与热阻', 'Umklapp Processes & Thermal Resistance', 3, ['thermal_conductivity', 'brillouin_zones'], ['debye_waller']),

    /* ── metals ── */
    T('drude',            'metals', 'concept',    1900, '德鲁德模型：经典电子气', 'The Drude Model: a Classical Electron Gas', 1, [], ['free_electron_gas', 'hall_effect', 'plasmons']),
    T('free_electron_gas','metals', 'concept',    1928, '索末菲自由电子气与费米球', 'The Sommerfeld Free-Electron Gas & Fermi Sphere', 1, ['drude'], ['fermi_dirac', 'electronic_heat', 'fermi_surface'], 'free_electron'),
    T('fermi_dirac',      'metals', 'concept',    1926, '费米–狄拉克分布与化学势', 'Fermi–Dirac Distribution & Chemical Potential', 1, ['free_electron_gas'], ['electronic_heat', 'pauli_paramagnetism'], 'fermi_dirac'),
    T('electronic_heat',  'metals', 'effect',     1928, '电子比热：为什么只有 kT/E_F 的电子参与', 'Electronic Heat Capacity: Only a kT/E_F Sliver Takes Part', 2, ['fermi_dirac', 'einstein_debye'], ['wiedemann_franz']),
    T('wiedemann_franz',  'metals', 'effect',     1853, '维德曼–弗兰兹定律与洛伦兹数', 'The Wiedemann–Franz Law & the Lorenz Number', 2, ['drude', 'electronic_heat'], ['thermal_conductivity']),
    T('hall_effect',      'metals', 'experiment', 1879, '霍尔效应：载流子符号与浓度', 'The Hall Effect: Carrier Sign & Density', 1, ['drude'], ['magnetoresistance', 'quantum_hall'], 'hall_effect'),
    T('plasmons',         'metals', 'effect',     1957, '等离子体振荡与金属的光学反射', 'Plasma Oscillations & the Optical Reflectivity of Metals', 2, ['drude'], ['lorentz_oscillator', 'kramers_kronig']),
    T('work_function',    'metals', 'effect',     1901, '功函数、热电子发射与场致发射', 'Work Function, Thermionic & Field Emission', 2, ['free_electron_gas', 'fermi_dirac'], []),

    /* ── bands ── */
    T('bloch_theorem',    'bands', 'concept', 1928, '布洛赫定理与布洛赫波', 'Bloch’s Theorem & Bloch Waves', 2, ['free_electron_gas', 'reciprocal_lattice'], ['nearly_free', 'kronig_penney'], 'bloch_theorem'),
    T('nearly_free',      'bands', 'concept', 1930, '近自由电子模型：布拉格反射打开能隙', 'Nearly-Free Electrons: Bragg Reflection Opens Gaps', 2, ['bloch_theorem', 'brillouin_zones'], ['kronig_penney', 'fermi_surface'], 'nearly_free'),
    T('kronig_penney',    'bands', 'concept', 1931, '克龙尼克–彭尼模型', 'The Kronig–Penney Model', 2, ['bloch_theorem'], ['nearly_free', 'tight_binding'], 'kronig_penney'),
    T('tight_binding',    'bands', 'concept', 1928, '紧束缚：原子能级展宽成能带', 'Tight Binding: Atomic Levels Broaden into Bands', 2, ['bloch_theorem', 'covalent_bond'], ['band_filling', 'graphene'], 'tight_binding'),
    T('band_filling',     'bands', 'concept', 1931, '能带填充：金属、半导体与绝缘体', 'Band Filling: Metals, Semiconductors & Insulators', 1, ['nearly_free'], ['intrinsic_semi', 'fermi_surface'], 'band_filling'),
    T('fermi_surface',    'bands', 'concept', 1957, '费米面的构造（哈里森作图）', 'Constructing Fermi Surfaces (Harrison Construction)', 3, ['nearly_free', 'brillouin_zones'], ['de_haas_van_alphen', 'cyclotron_orbits']),
    T('semiclassical',    'bands', 'concept', 1929, '半经典动力学：群速度、有效质量与空穴', 'Semiclassical Dynamics: Group Velocity, Effective Mass & Holes', 2, ['bloch_theorem'], ['bloch_oscillation', 'cyclotron_orbits'], 'effective_mass'),
    T('bloch_oscillation','bands', 'effect',  1934, '布洛赫振荡', 'Bloch Oscillations', 3, ['semiclassical'], ['anderson_localization'], 'bloch_oscillation'),

    /* ── magnetotransport ── */
    T('cyclotron_orbits', 'magnetotransport', 'concept',    1953, '回旋运动与回旋共振', 'Cyclotron Orbits & Cyclotron Resonance', 2, ['semiclassical'], ['landau_levels', 'magnetoresistance'], 'cyclotron_resonance'),
    T('magnetoresistance','magnetotransport', 'effect',     1856, '磁阻：双带模型与开放轨道', 'Magnetoresistance: Two-Band Model & Open Orbits', 2, ['hall_effect', 'cyclotron_orbits'], ['gmr'], 'magnetoresistance'),
    T('landau_levels',    'magnetotransport', 'concept',    1930, '朗道能级与朗道量子化', 'Landau Levels & Landau Quantisation', 3, ['cyclotron_orbits', 'free_electron_gas'], ['de_haas_van_alphen', 'quantum_hall'], 'landau_levels'),
    T('de_haas_van_alphen','magnetotransport','experiment', 1930, '德哈斯–范阿尔芬效应：测量费米面', 'The de Haas–van Alphen Effect: Mapping Fermi Surfaces', 3, ['landau_levels', 'fermi_surface'], []),
    T('quantum_hall',     'magnetotransport', 'effect',     1980, '整数量子霍尔效应', 'The Integer Quantum Hall Effect', 3, ['landau_levels', 'hall_effect'], ['fractional_qhe', 'topological_insulator'], 'quantum_hall'),
    T('fractional_qhe',   'magnetotransport', 'effect',     1982, '分数量子霍尔效应与复合费米子', 'The Fractional Quantum Hall Effect & Composite Fermions', 3, ['quantum_hall'], ['mott_hubbard']),

    /* ── semiconductors ── */
    T('intrinsic_semi',   'semi', 'concept', 1931, '本征半导体：能隙与热激发', 'Intrinsic Semiconductors: the Gap & Thermal Excitation', 1, ['band_filling', 'fermi_dirac'], ['doping', 'exciton'], 'intrinsic'),
    T('doping',           'semi', 'concept', 1948, '掺杂：类氢施主与受主', 'Doping: Hydrogenic Donors & Acceptors', 1, ['intrinsic_semi'], ['exciton', 'color_centers'], 'hydrogenic_donor'),
    T('exciton',          'semi', 'effect',  1931, '激子：弗仑克尔与瓦尼尔–莫特', 'Excitons: Frenkel & Wannier–Mott', 3, ['doping'], ['lorentz_oscillator', 'quantum_confinement'], 'exciton'),

    /* ── dielectric ── */
    T('dielectric_polarization','dielectric','concept',1879, '极化机制与局域场（克劳修斯–莫索提）', 'Polarisation Mechanisms & the Local Field (Clausius–Mossotti)', 2, ['ionic_madelung'], ['lorentz_oscillator', 'ferroelectricity']),
    T('lorentz_oscillator','dielectric','concept', 1878, '洛伦兹振子与介电函数 ε(ω)', 'The Lorentz Oscillator & the Dielectric Function ε(ω)', 2, ['dielectric_polarization'], ['kramers_kronig', 'phonon_polariton', 'plasmons']),
    T('kramers_kronig',   'dielectric', 'concept', 1926, '克拉默斯–克勒尼希关系：因果性', 'Kramers–Kronig Relations: Causality', 3, ['lorentz_oscillator'], ['plasmons']),
    T('phonon_polariton', 'dielectric', 'effect',  1951, '声子极化激元、剩余射线带与 LST 关系', 'Phonon Polaritons, Reststrahlen & the LST Relation', 3, ['lorentz_oscillator', 'diatomic_chain'], ['raman']),
    T('ferroelectricity', 'dielectric', 'effect',  1920, '铁电性：朗道理论与电滞回线', 'Ferroelectricity: Landau Theory & Hysteresis', 2, ['dielectric_polarization'], ['piezoelectricity', 'weiss_ferromagnet']),
    T('piezoelectricity', 'dielectric', 'effect',  1880, '压电效应：无对称中心的晶体', 'Piezoelectricity: Crystals without Inversion Centres', 2, ['symmetry', 'dielectric_polarization'], ['ferroelectricity']),

    /* ── magnetism ── */
    T('diamagnetism',     'magnetism', 'effect',  1845, '抗磁性：拉莫尔与朗道', 'Diamagnetism: Larmor & Landau', 1, [], ['curie_paramagnetism', 'meissner']),
    T('curie_paramagnetism','magnetism','concept',1895, '顺磁性：居里定律与布里渊函数', 'Paramagnetism: Curie’s Law & the Brillouin Function', 1, ['diamagnetism'], ['weiss_ferromagnet', 'magnetic_resonance']),
    T('pauli_paramagnetism','magnetism','effect', 1927, '泡利顺磁性：只有费米面附近的电子能翻转', 'Pauli Paramagnetism: Only Electrons at the Fermi Surface Flip', 2, ['fermi_dirac', 'curie_paramagnetism'], ['electronic_heat']),
    T('exchange',         'magnetism', 'concept', 1928, '交换相互作用：磁有序的量子起源', 'Exchange Interaction: the Quantum Origin of Magnetic Order', 2, ['curie_paramagnetism', 'covalent_bond'], ['weiss_ferromagnet', 'antiferromagnetism']),
    T('weiss_ferromagnet','magnetism', 'concept', 1907, '铁磁性：外斯分子场与居里温度', 'Ferromagnetism: Weiss Mean Field & the Curie Temperature', 2, ['exchange'], ['ising', 'magnetic_domains', 'magnons']),
    T('antiferromagnetism','magnetism','concept', 1932, '反铁磁与亚铁磁：奈尔温度', 'Antiferro- & Ferrimagnetism: the Néel Temperature', 2, ['weiss_ferromagnet'], ['electron_neutron', 'mott_hubbard']),
    T('ising',            'magnetism', 'concept', 1925, '伊辛模型与相变的蒙特卡罗模拟', 'The Ising Model & Monte-Carlo Phase Transitions', 2, ['weiss_ferromagnet'], ['ferroelectricity']),
    T('magnons',          'magnetism', 'concept', 1930, '自旋波与磁振子：布洛赫 T^{3/2} 定律', 'Spin Waves & Magnons: Bloch’s T^{3/2} Law', 3, ['weiss_ferromagnet', 'monatomic_chain'], ['inelastic_neutron']),
    T('magnetic_domains', 'magnetism', 'effect',  1907, '磁畴、畴壁与磁滞回线', 'Domains, Domain Walls & Hysteresis Loops', 2, ['weiss_ferromagnet'], ['gmr']),
    T('magnetic_resonance','magnetism','experiment',1946, '磁共振：拉莫尔进动、NMR 与 ESR', 'Magnetic Resonance: Larmor Precession, NMR & ESR', 2, ['curie_paramagnetism'], ['magnons']),
    T('gmr',              'magnetism', 'effect',  1988, '巨磁阻与自旋相关散射', 'Giant Magnetoresistance & Spin-Dependent Scattering', 3, ['magnetic_domains', 'magnetoresistance'], []),

    /* ── supercond ── */
    T('zero_resistance',  'supercond', 'experiment', 1911, '零电阻与超导转变', 'Zero Resistance & the Superconducting Transition', 1, ['drude'], ['meissner', 'bcs']),
    T('meissner',         'supercond', 'effect',     1933, '迈斯纳效应：完全抗磁性', 'The Meissner Effect: Perfect Diamagnetism', 1, ['zero_resistance', 'diamagnetism'], ['london', 'type_ii']),
    T('london',           'supercond', 'concept',    1935, '伦敦方程与穿透深度', 'The London Equations & Penetration Depth', 2, ['meissner'], ['type_ii', 'flux_quantization']),
    T('bcs',              'supercond', 'concept',    1957, 'BCS 理论：库珀对、能隙与同位素效应', 'BCS Theory: Cooper Pairs, the Gap & the Isotope Effect', 3, ['zero_resistance', 'phonon_quanta', 'fermi_dirac'], ['sc_tunneling', 'flux_quantization']),
    T('sc_tunneling',     'supercond', 'experiment', 1960, '超导隧道谱：测量能隙', 'Superconducting Tunnelling Spectroscopy: Measuring the Gap', 3, ['bcs'], ['josephson']),
    T('flux_quantization','supercond', 'effect',     1961, '磁通量子化：h/2e', 'Flux Quantisation: h/2e', 3, ['london', 'bcs'], ['josephson', 'type_ii']),
    T('josephson',        'supercond', 'effect',     1962, '约瑟夫森效应与 SQUID', 'The Josephson Effects & the SQUID', 3, ['flux_quantization', 'sc_tunneling'], []),
    T('type_ii',          'supercond', 'effect',     1957, '第二类超导体：磁通涡旋与金兹堡–朗道参数', 'Type-II Superconductors: Vortices & the Ginzburg–Landau κ', 3, ['london', 'flux_quantization'], []),

    /* ── defects ── */
    T('point_defects',    'defects', 'concept', 1926, '点缺陷：肖特基与弗仑克尔缺陷的热平衡', 'Point Defects: Thermal Equilibrium of Schottky & Frenkel Defects', 1, ['crystal_structures'], ['atomic_diffusion', 'color_centers']),
    T('atomic_diffusion', 'defects', 'concept', 1855, '固体中的扩散：随机行走与菲克定律', 'Diffusion in Solids: Random Walks & Fick’s Laws', 1, ['point_defects'], ['order_disorder']),
    T('dislocations',     'defects', 'concept', 1934, '位错：伯格斯矢量与塑性滑移', 'Dislocations: Burgers Vector & Plastic Slip', 2, ['elastic_constants', 'close_packing'], ['point_defects']),
    T('color_centers',    'defects', 'effect',  1930, '色心：F 心中的被俘电子', 'Colour Centres: Electrons Trapped at Vacancies', 2, ['point_defects', 'ionic_madelung'], ['doping']),
    T('order_disorder',   'defects', 'effect',  1934, '合金的有序–无序相变（布拉格–威廉斯）', 'Order–Disorder Transitions in Alloys (Bragg–Williams)', 3, ['atomic_diffusion', 'structure_factor'], ['ising']),

    /* ── frontier ── */
    T('quantum_confinement','frontier','concept', 1974, '量子限域：量子阱、量子线与量子点', 'Quantum Confinement: Wells, Wires & Dots', 2, ['free_electron_gas'], ['exciton', 'graphene'], 'quantum_well'),
    T('graphene',         'frontier', 'concept', 2004, '石墨烯：狄拉克锥与无质量费米子', 'Graphene: Dirac Cones & Massless Fermions', 3, ['tight_binding', 'brillouin_zones'], ['berry_phase', 'quantum_hall']),
    T('berry_phase',      'frontier', 'concept', 1984, '贝里相位与贝里曲率', 'Berry Phase & Berry Curvature', 3, ['bloch_theorem'], ['ssh_model', 'topological_insulator']),
    T('ssh_model',        'frontier', 'concept', 1979, 'SSH 模型：拓扑边缘态', 'The SSH Model: Topological Edge States', 3, ['tight_binding', 'berry_phase'], ['topological_insulator', 'peierls_cdw']),
    T('topological_insulator','frontier','effect',2005, '拓扑绝缘体与陈数', 'Topological Insulators & Chern Numbers', 3, ['ssh_model', 'quantum_hall'], []),
    T('anderson_localization','frontier','effect',1958, '安德森局域化：无序让电子停下', 'Anderson Localisation: Disorder Stops Electrons', 3, ['tight_binding'], ['amorphous_rdf', 'mott_hubbard']),
    T('mott_hubbard',     'frontier', 'concept', 1949, '莫特绝缘体与哈伯德模型', 'Mott Insulators & the Hubbard Model', 3, ['band_filling', 'exchange'], ['antiferromagnetism']),
    T('peierls_cdw',      'frontier', 'effect',  1955, '派尔斯不稳定性与电荷密度波', 'The Peierls Instability & Charge-Density Waves', 3, ['nearly_free', 'monatomic_chain'], ['ssh_model']),
  ];

  const byId = {};
  for (const t of TOPICS) byId[t.id] = t;
  // sanity: every pre/rel points at a real id
  for (const t of TOPICS) for (const r of t.pre.concat(t.rel)) if (!byId[r]) throw new Error(`catalog: ${t.id} → unknown ${r}`);

  const api = { CATEGORIES, TOPICS, byId, SISTER: {
    physics: 'https://zkx1234567.github.io/semi-physics-lab/',
    device: 'https://zkx1234567.github.io/semi-device-lab/',
    process: 'https://zkx1234567.github.io/semi-process-lab/',
  } };
  root.SolidCatalog = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
