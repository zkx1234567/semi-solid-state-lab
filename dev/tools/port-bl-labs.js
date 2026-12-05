// One-off: port BandLab labs whose topics overlap SolidLab into js/anim/labs-bl-*.js (renamed ids, Band* → Solid*).
// Helpers and non-ported code in each source file are kept (other labs depend on them, e.g. BandX.eigSym, L.util.tmatrix).
// Usage (repo root): node dev/tools/port-bl-labs.js ../semi-physics-lab
const fs = require('fs'), path = require('path');
const SRC = process.argv[2] || '../semi-physics-lab';
const MAP = {
  'dl-basics': { fermi_dirac: 'fermi_dirac', hall_effect: 'hall_effect' },
  crystal: { lattice_basis: 'bravais_lattice', reciprocal_lattice: 'reciprocal_lattice', xray_diffraction: 'bragg_laue', phonons: 'diatomic_chain', debye_heat: 'einstein_debye' },
  bands: { free_electron: 'free_electron_gas', bloch_theorem: 'bloch_theorem', nearly_free: 'nearly_free', kronig_penney: 'kronig_penney', tight_binding: 'tight_binding', band_filling: 'band_filling' },
  dynamics: { semiclassical: 'semiclassical', bloch_oscillation: 'bloch_oscillation', cyclotron_resonance: 'cyclotron_orbits' },
  stats: { intrinsic: 'intrinsic_semi' },
  impurity: { hydrogenic_donor: 'doping' },
  optical: { exciton: 'exciton' },
  quantum: { quantum_dot: 'quantum_confinement', landau_levels: 'landau_levels', quantum_hall: 'quantum_hall' },
  other: { magnetoresistance: 'magnetoresistance' },
};
function blockEnd(s, i) { const j = s.indexOf('\n  });', i); if (j < 0) throw new Error('no end'); return j + 6; }
for (const f in MAP) {
  let s = fs.readFileSync(path.join(SRC, 'js/anim', `labs-${f}.js`), 'utf8');
  let out = '', pos = 0; const re = /L\.define\('([a-z0-9_]+)'/g; let m;
  while ((m = re.exec(s))) {
    const st = m.index, en = blockEnd(s, st);
    let cst = s.lastIndexOf('\n', st - 1); const prev = s.lastIndexOf('\n', cst - 1); const line = s.slice(prev + 1, cst);
    const head = /^\s*\/\*.*\*\/\s*$/.test(line) ? prev + 1 : cst + 1;
    out += s.slice(pos, head);
    const nid = MAP[f][m[1]];
    if (nid) out += s.slice(head, en).replace(`L.define('${m[1]}'`, `L.define('${nid}'`);
    pos = en; re.lastIndex = en;
  }
  out += s.slice(pos);
  out = out.replace(/\bBand(Catalog|Text|Phys|Anim|Labs|X|Math)\b/g, 'Solid$1').replace(/^\/\*[^\n]*/, (h) => h.replace(/能带 BandLab/, '格物 SolidLab').replace(/ — /, ' — ported from 能带 BandLab — '));
  fs.writeFileSync(`js/anim/labs-bl-${f}.js`, out.replace(/\n{3,}/g, '\n\n'));
  console.log(f, Object.values(MAP[f]).join(' '));
}
