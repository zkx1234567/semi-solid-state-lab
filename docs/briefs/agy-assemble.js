// Assemble Antigravity batch outputs (docs/briefs/agy/out-*.json) into data/text.zh.js and data/text.en.js.
// Validates the §5 schema and reports problems; run from repo root: node docs/briefs/agy-assemble.js
const fs = require('fs');
const cat = require('../../data/catalog.js');
const DIR = 'docs/briefs/agy';
const out = { zh: { topic: {}, cat: {} }, en: { topic: {}, cat: {} } };
const problems = [];
for (const f of fs.readdirSync(DIR).filter((f) => /^out-\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(4)) - parseInt(b.slice(4)))) {
  const j = JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  if (j.topic && j.topic.cat && !cat.byId.cat) { j.cat = Object.assign({}, j.topic.cat, j.cat || {}); delete j.topic.cat; }  // misplaced block
  for (const id in j.topic || {}) {
    if (!cat.byId[id]) { problems.push(`${f}: unknown id ${id}`); continue; }
    for (const L of ['zh', 'en']) out[L].topic[id] = j.topic[id][L];
  }
  for (const c in j.cat || {}) for (const L of ['zh', 'en']) out[L].cat[c] = j.cat[c][L];
}
const ARR = { principle: [2, 6], equations: [1, 7], derivation: [0, 10], misconceptions: [1, 5], quiz: [1, 4] };
const STR = ['summary', 'analogy', 'example', 'numbers', 'history', 'applications'];
for (const L of ['zh', 'en']) for (const id in out[L].topic) {
  const t = out[L].topic[id];
  STR.forEach((k) => { if (typeof t[k] !== 'string' || !t[k].trim()) problems.push(`${L}/${id}: missing ${k}`); });
  for (const k in ARR) { const a = t[k]; if (!Array.isArray(a) || a.length < ARR[k][0] || a.length > ARR[k][1]) problems.push(`${L}/${id}: ${k} length ${Array.isArray(a) ? a.length : typeof a}`); }
  (t.equations || []).forEach((e, i) => { if (!e.tex || !e.name || !Array.isArray(e.vars)) problems.push(`${L}/${id}: equation ${i} incomplete`); if (/\$/.test(e.tex || '')) problems.push(`${L}/${id}: equation ${i} tex contains $`); });
  (t.quiz || []).forEach((q, i) => { if (!Array.isArray(q.options) || q.options.length !== 4 || !(q.answer >= 0 && q.answer < 4)) problems.push(`${L}/${id}: quiz ${i} malformed`); });
  // unbalanced inline math
  const prose = [t.summary, t.analogy, t.example, t.numbers, ...(t.principle || []), ...(t.derivation || []), ...(t.misconceptions || [])].join(' ');
  if (((prose.replace(/\\\$/g, '').match(/\$/g) || []).length) % 2) problems.push(`${L}/${id}: odd number of $ in prose`);
}
// Normalise prose strings (never `tex` or var symbol/unit, which are bare TeX by design):
//  - agy sometimes double-escapes newlines, leaving a literal "\\n" in prose;
//  - var meanings sometimes carry bare TeX ("magnitude 4\pi\sin\theta/\lambda"); wrap such runs in $…$.
const SEP = /[^\s　-〿一-鿿＀-￯]+/g;
const mathy = (tok) => /[\\_^]/.test(tok) || /^[([]*[A-Za-z0-9.]?[)\]]*[,=+\-/]?$/.test(tok);
function wrapBareTex(seg) {
  if (!/\\[a-zA-Z]/.test(seg)) return seg;
  const toks = [...seg.matchAll(SEP)].map((m) => ({ s: m.index, e: m.index + m[0].length, t: m[0], m: mathy(m[0]) }));
  let res = '', pos = 0;
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].m) continue;
    let j = i;
    while (j + 1 < toks.length && toks[j + 1].m && /^[ \t]*$/.test(seg.slice(toks[j].e, toks[j + 1].s))) j++;
    if (toks.slice(i, j + 1).some((k) => /\\[a-zA-Z]/.test(k.t))) {
      res += seg.slice(pos, toks[i].s) + '$' + seg.slice(toks[i].s, toks[j].e) + '$';
      pos = toks[j].e;
    }
    i = j;
  }
  return res + seg.slice(pos);
}
function normProse(s) {
  return s.split(/(\$[^$]*\$)/).map((seg, k) => (k % 2 ? seg : wrapBareTex(seg.replace(/\\{1,2}n(?![a-z])/g, '\n')))).join('');
}
let normalised = 0;
(function walk(o, path) {
  for (const k in o) {
    const v = o[k], p = path.concat(k);
    if (typeof v === 'string') {
      if (k === 'tex' || (p[p.length - 3] === 'vars' && k !== '1')) continue;
      const n = normProse(v);
      if (n !== v) { o[k] = n; normalised++; }
    } else if (v && typeof v === 'object') walk(v, p);
  }
})(out, []);
console.log(`normalised ${normalised} prose strings`);
const missing = cat.TOPICS.filter((t) => !out.zh.topic[t.id]).map((t) => t.id);
const header = (L) => `/* 格物 SolidLab — topic text (${L === 'zh' ? '中文' : 'English'}). Author: Antigravity (Google Gemini); assembled by docs/briefs/agy-assemble.js. */\n`;
for (const L of ['zh', 'en']) fs.writeFileSync(`data/text.${L}.js`, `${header(L)}window.SolidText = window.SolidText || {};\nwindow.SolidText.${L} = ${JSON.stringify(out[L], null, 1)};\n`);
console.log(`topics: ${Object.keys(out.zh.topic).length}/${cat.TOPICS.length}; cats: ${Object.keys(out.zh.cat).length}/${cat.CATEGORIES.length}`);
if (missing.length) console.log('missing:', missing.join(' '));
console.log(problems.length ? 'problems:\n  ' + problems.join('\n  ') : 'no schema problems');
