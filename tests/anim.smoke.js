// Headless smoke test for every lab: model → init → 90 steps → draw, at defaults, at slider extremes and
// for every choice option, on a stub canvas that records any non-finite coordinate. Node 18+.
const path = require('path');
const fs = require('fs');
global.window = global;
const R = (f) => require(path.join(__dirname, '..', f));
R('data/catalog.js'); global.SolidPhys = R('js/phys.js');
R('js/anim/core.js'); R('js/anim/physx.js');
for (const f of fs.readdirSync(path.join(__dirname, '..', 'js/anim')).filter((f) => /^labs-.*\.js$/.test(f)).sort()) R('js/anim/' + f);
R('js/anim/api.js');

const L = global.SolidLabs, U = L.util;
let bad = [];
function stubCtx(tag) {
  const state = { font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: '', textBaseline: '' };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s) => ({ width: String(s).length * 7 });
      if (/^create.*Gradient$/.test(k)) return (...a) => { a.forEach((v, i) => { if (!Number.isFinite(v)) bad.push(`${tag}: ${k} arg${i} = ${v}`); }); return { addColorStop() {} }; };
      return (...args) => { args.forEach((a, i) => { if (typeof a === 'number' && !Number.isFinite(a)) bad.push(`${tag}: ${String(k)} arg${i} = ${a}`); }); };
    },
    set(t, k, v) { if (k === 'globalAlpha' && !Number.isFinite(v)) bad.push(`${tag}: globalAlpha ${v}`); t[k] = v; return true; },
  });
}
function run(id, spec, P, tag) {
  const S = { t: 0, R: U.rng(7) };
  const M = spec.model ? spec.model(P, S) : {};
  if (spec.init) spec.init(S, P, M);
  if (spec.onModel) spec.onModel(S, P, M);
  for (let i = 0; i < 90; i++) { S.t += 1 / 30; if (spec.step) spec.step(S, 1 / 30, P, M); }
  const g = U.makeG(stubCtx(tag), 1000, spec.height || 460, S.t);
  spec.draw(g, S, P, M);
  if (spec.caption) { const c = spec.caption(P, M, S); if (c && (/NaN|undefined|Infinity/.test(c[0] + c[1]))) bad.push(`${tag}: caption "${c[1].slice(0, 80)}"`); }
}
const ids = Object.keys(L.LABS);
let fails = 0;
for (const id of ids) {
  const spec = L.LABS[id];
  const base = {}; (spec.params || []).forEach((p) => { base[p.k] = p.def; }); (spec.choices || []).forEach((c) => { base[c.k] = c.def != null ? c.def : c.opts[0][0]; });
  const cases = [['default', base]];
  (spec.params || []).forEach((p) => { cases.push([`${p.k}=min`, Object.assign({}, base, { [p.k]: p.min })]); cases.push([`${p.k}=max`, Object.assign({}, base, { [p.k]: p.max })]); });
  (spec.choices || []).forEach((c) => c.opts.forEach(([v]) => cases.push([`${c.k}=${v}`, Object.assign({}, base, { [c.k]: v })])));
  (spec.choices || []).forEach((c) => c.opts.forEach(([v]) => (spec.params || []).forEach((p) => { cases.push([`${c.k}=${v},${p.k}=max`, Object.assign({}, base, { [c.k]: v, [p.k]: p.max })]); cases.push([`${c.k}=${v},${p.k}=min`, Object.assign({}, base, { [c.k]: v, [p.k]: p.min })]); })));
  const before = bad.length; let err = null;
  for (const [name, P] of cases) { try { run(id, spec, P, `${id}[${name}]`); } catch (e) { err = `${id}[${name}]: ${e.stack.split('\n').slice(0, 2).join(' | ')}`; break; } }
  if (err || bad.length > before) { fails++; console.log('✗', id, err || bad.slice(before, before + 4).join('\n    ')); }
}
const cat = global.SolidCatalog.TOPICS.map((t) => t.id), missing = cat.filter((id) => !L.LABS[id]), extra = ids.filter((id) => !cat.includes(id));
console.log(`labs: ${ids.length}/${cat.length}, failing: ${fails}${extra.length ? ', unknown ids: ' + extra.join(' ') : ''}`);
if (missing.length) console.log('missing:', missing.join(' '));
process.exit(fails || extra.length ? 1 : 0);
