// Builds one prompt per batch for Antigravity (text writer). Run from repo root.
const cat = require('../../data/catalog.js');
const fs = require('fs');
fs.mkdirSync('docs/briefs/agy', { recursive: true });
const SIZE = 4;
const batches = [];
for (const c of cat.CATEGORIES) {
  const items = cat.TOPICS.filter((t) => t.cat === c.id);
  for (let i = 0; i < items.length; i += SIZE) batches.push({ cats: i === 0 ? [c] : [], items: items.slice(i, i + SIZE) });
}
const KIND = { concept: 'concept (model / theory)', effect: 'effect (physical phenomenon)', experiment: 'experiment (a measurement that reveals the physics)' };
batches.forEach((b, i) => {
  const list = b.items.map((t) => `- id: ${t.id} | ${t.name.zh} / ${t.name.en} | ${KIND[t.kind]} | ~${t.year} | level ${t.level} (1 intro, 2 undergraduate core, 3 advanced) | read-first: ${t.pre.join(', ') || '—'}`).join('\n');
  const cats = b.cats.map((c) => `- ${c.id}: ${c.name.zh} / ${c.name.en}`).join('\n');
  const prompt = `You are the technical writer of "格物 SolidLab", a bilingual teaching web app on SOLID-STATE (condensed-matter) PHYSICS: crystal structure and symmetry, diffraction, bonding and elasticity, lattice dynamics and phonons, thermal properties, free electrons in metals, band theory, electrons in magnetic fields, semiconductor essentials, dielectrics/ferroelectrics/optics, magnetism, superconductivity, defects and diffusion, and modern topics (low-dimensional systems, strong correlations, topology). It is the fourth sister of the semiconductor apps "能带 BandLab" (semiconductor physics), "芯理 DeviceLab" (devices) and "FabPath 芯路" (processing): here we teach general solid-state physics at the level of Kittel / 黄昆, with metals, magnets and superconductors as first-class citizens, not only semiconductors. Audience: undergraduates in physics / materials science / EE. Goal: 通俗易懂而且不失严谨 — accessible yet rigorous. Each topic page also has a live interactive animation (sliders for temperature, field, wavevector, coupling, disorder…), so the text should explain what the learner will see when they move those knobs.

Rules for content:
- Textbook-correct (Kittel "Introduction to Solid State Physics" 8th ed., Ashcroft & Mermin "Solid State Physics", Simon "The Oxford Solid State Basics", Blundell "Magnetism in Condensed Matter", Tinkham "Introduction to Superconductivity", Girvin & Yang "Modern Condensed Matter Physics"; Chinese: 黄昆、韩汝琦《固体物理学》, 阎守胜《固体物理基础》, 冯端《金属物理学》). Derivations should start from a clear model (Newton / Schrödinger equation / statistical mechanics / Maxwell equations) and keep every step checkable. Real numbers with units and real materials (Cu, Na, Al, NaCl, Si, Fe, Ni, MnO, Nb, Pb, YBCO, graphene…).
- State approximations and validity explicitly (harmonic approximation, independent electrons, relaxation-time approximation, mean field, T ≪ T_F, weak coupling…), and say where a simple model fails in reality.
- Analogy: everyday picture, then say where the analogy breaks.
- Chinese: natural professional Simplified Chinese with standard textbook terms (黄昆 / 阎守胜 terminology), English abbreviations in parentheses where customary. English: natural technical English. Same facts, each reads natively (not word-for-word).
- Math: LaTeX that KaTeX can render. In prose, inline math is wrapped in $...$. Equation "tex" fields are bare LaTeX (no $). Variable symbols in "vars" are bare LaTeX too.

Write entries for these topics:
${list}
${cats ? `\nAnd a 2-3 sentence introduction for these categories:\n${cats}\n` : ''}
OUTPUT: ONLY one JSON object, no markdown fences, no commentary, exactly this shape:
{"topic":{"<id>":{"zh":{ENTRY},"en":{ENTRY}}, ...}${cats ? ', "cat":{"<catid>":{"zh":"...","en":"..."}}' : ''}}
where ENTRY = {
 "summary": one sentence,
 "analogy": 2-4 sentences everyday intuition + where it fails,
 "principle": [2-5 paragraphs, rigorous mechanism, may use $...$],
 "equations": [2-6 of {"name": short name, "tex": LaTeX, "meaning": what it says + validity conditions, "vars": [["symbol","meaning","unit"], ...]}],
 "derivation": [3-8 steps from basic equations to the key result, may use $...$] (use [] for purely descriptive topics),
 "example": a worked numerical example with concrete inputs, intermediate steps and the result with units,
 "numbers": typical values / orders of magnitude in one or two lines,
 "history": 2-3 sentences (who, when, why it mattered),
 "applications": 1-2 sentences,
 "misconceptions": [2-4 common misconceptions, each stated and corrected],
 "quiz": [2-3 of {"q": question, "options": [4 strings], "answer": index 0-3, "explain": why}]
}
JSON escaping: every LaTeX backslash must be doubled inside JSON strings (write \\\\frac, \\\\ln, \\\\varepsilon …). Straight double quotes; escape inner quotes. Every id listed must be present with both zh and en.`;
  fs.writeFileSync(`docs/briefs/agy/prompt-${i}.txt`, prompt);
  console.log(i, b.items.map((t) => t.id).join(' '));
});
fs.writeFileSync('docs/briefs/agy/batches.json', JSON.stringify(batches.map((b) => b.items.map((t) => t.id))));
