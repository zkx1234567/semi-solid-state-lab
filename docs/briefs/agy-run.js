// Runs Antigravity on every docs/briefs/agy/prompt-<i>.txt (3 at a time), keeps outputs that parse as JSON.
// Usage: node docs/briefs/agy-run.js [i,j,...]   (default: all prompts whose out-<i>.json is missing or invalid)
const fs = require('fs');
const { spawn } = require('child_process');
const AGY = process.env.AGY || 'agy';  // path to the Antigravity CLI
const DIR = 'docs/briefs/agy';
const CONC = 3, TRIES = 3;

function parseOut(txt) {
  let s = txt.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('no JSON object');
  return repairParse(s.slice(a, b + 1));
}
// Gemini sometimes puts bare " inside Chinese prose. On a parse error, escape the last quote before the error position and retry.
function repairParse(s) {
  try { return JSON.parse(s); } catch (e) { /* fall through to repair */ }
  // Re-tokenise: inside a string, a quote only closes it if the next non-space char is , } ] or :
  let out = '', inStr = false; const stack = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!inStr) {
      // mismatched closer (e.g. `]` forgotten before `}`): emit the missing closers first
      if ((c === '}' || c === ']') && stack.length && stack[stack.length - 1] !== c && stack.includes(c)) while (stack[stack.length - 1] !== c) out += stack.pop();
      out += c; if (c === '"') inStr = true;
      else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') stack.pop();
      if (!stack.length && i > 0) break;
      continue;
    }
    if (c === '\\') {
      // Valid JSON escapes pass through, except LaTeX commands that happen to start with b/f/n/r/t
      // (\frac, \beta, \nu, \rho, \tau …): those, and any invalid escape (\s, \(, \alpha …), get a doubled backslash.
      const rest = s.slice(i + 1, i + 12), nx = rest[0] || '';
      const latex = /^[bfrt][a-zA-Z]/.test(rest) || /^n(u|abla|eq|e|ot|otin|eg|i|leq|geq|ewline)(?![a-zA-Z])/.test(rest);
      const ok = /["\\/bfnrt]/.test(nx) || (nx === 'u' && /^u[0-9a-fA-F]{4}/.test(rest));
      if (ok && !latex) { out += c + nx; i++; } else out += '\\\\';
      continue;
    }
    if (c === '"') {
      let j = i + 1; while (j < s.length && /\s/.test(s[j])) j++;
      if (/[,}\]:]/.test(s[j] || '')) { out += c; inStr = false; } else out += '\\"';
      continue;
    }
    if (c === '\n') { out += '\\n'; continue; }
    out += c;
  }
  while (stack.length) out += stack.pop();   // truncated reply: close what is still open
  return JSON.parse(out);
}
module.exports = { parseOut };
if (require.main !== module) return;
function valid(i) {
  try { const j = parseOut(fs.readFileSync(`${DIR}/out-${i}.json`, 'utf8')); return !!j.topic; } catch (e) { return false; }
}
function runOne(i, attempt) {
  return new Promise((resolve) => {
    const prompt = fs.readFileSync(`${DIR}/prompt-${i}.txt`, 'utf8');
    const p = spawn(AGY, ['-p', prompt, '--model', 'gemini-4-neon-high', '--print-timeout', '0s'], { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      fs.writeFileSync(`${DIR}/err-${i}.txt`, err);
      try {
        const j = parseOut(out);
        const want = JSON.parse(fs.readFileSync(`${DIR}/batches.json`, 'utf8'))[i];
        const miss = want.filter((id) => !(j.topic && j.topic[id] && j.topic[id].zh && j.topic[id].en));
        if (miss.length) throw new Error('missing ' + miss.join(','));
        fs.writeFileSync(`${DIR}/out-${i}.json`, JSON.stringify(j, null, 1));
        console.log(`batch ${i} ok (attempt ${attempt})`);
        resolve(true);
      } catch (e) {
        fs.writeFileSync(`${DIR}/raw-${i}-${attempt}.txt`, out);
        console.log(`batch ${i} attempt ${attempt} failed: code ${code} ${e.message}`);
        resolve(attempt < TRIES ? runOne(i, attempt + 1) : false);
      }
    });
  });
}
(async () => {
  const all = JSON.parse(fs.readFileSync(`${DIR}/batches.json`, 'utf8')), n = all.length;
  // salvage earlier raw replies that only failed on JSON syntax
  for (let i = 0; i < n; i++) {
    if (valid(i)) continue;
    for (const f of fs.readdirSync(DIR).filter((f) => f.startsWith(`raw-${i}-`))) {
      try {
        const j = parseOut(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
        if (all[i].every((id) => j.topic && j.topic[id] && j.topic[id].zh && j.topic[id].en)) { fs.writeFileSync(`${DIR}/out-${i}.json`, JSON.stringify(j, null, 1)); console.log(`batch ${i} salvaged from ${f}`); break; }
      } catch (e) { /* not usable */ }
    }
  }
  let todo = process.argv[2] ? process.argv[2].split(',').map(Number) : [...Array(n).keys()].filter((i) => !valid(i));
  console.log('todo', todo.join(' '));
  const q = todo.slice();
  await Promise.all([...Array(CONC)].map(async () => { while (q.length) await runOne(q.shift(), 1); }));
  console.log('done; still invalid:', [...Array(n).keys()].filter((i) => !valid(i)).join(' ') || 'none');
})();
