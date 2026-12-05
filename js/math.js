(function (root) {
  'use strict';

  const symbols = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε',
    zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ',
    mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', rho: 'ρ', varrho: 'ϱ', sigma: 'σ',
    varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
    Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    cdot: '·', times: '×', approx: '≈', sim: '∼', le: '≤', leq: '≤', ge: '≥', geq: '≥',
    ne: '≠', neq: '≠', propto: '∝', infty: '∞', partial: '∂', nabla: '∇', int: '∫',
    sum: '∑', prod: '∏', pm: '±', mp: '∓', ll: '≪', gg: '≫', hbar: 'ℏ', ell: 'ℓ',
    to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Leftrightarrow: '⇔', degree: '°',
    langle: '⟨', rangle: '⟩', vert: '|', lvert: '|', rvert: '|', Vert: '‖', mid: '|', ldots: '…',
    cdots: '⋯', Re: 'ℜ', Im: 'ℑ', dagger: '†',
    lbrace: '{', rbrace: '}', '%': '%', '{': '{', '}': '}', '$': '$', '_': '_',
    ',': '\u2009', ':': '\u2005', ';': '\u2004', ' ': '\u00a0',
    quad: '\u2003', qquad: '\u2003\u2003', '!': '', '&': '&', '#': '#',
    circ: '\u2218', equiv: '\u2261', simeq: '\u2243', cong: '\u2245', lesssim: '\u2272', gtrsim: '\u2273', lessapprox: '\u2a85', gtrapprox: '\u2a86',
    in: '\u2208', notin: '\u2209', ni: '\u220b', subset: '\u2282', subseteq: '\u2286', cup: '\u222a', cap: '\u2229', emptyset: '\u2205', varnothing: '\u2205',
    parallel: '\u2225', perp: '\u22a5', angle: '\u2220', triangle: '\u25b3', square: '\u25a1', star: '\u22c6', ast: '\u2217', bullet: '\u2022',
    otimes: '\u2297', oplus: '\u2295', odot: '\u2299', wedge: '\u2227', vee: '\u2228', neg: '\u00ac', forall: '\u2200', exists: '\u2203',
    prime: '\u2032', iff: '\u27fa', implies: '\u27f9', impliedby: '\u27f8', Rightarrow: '\u21d2', Leftarrow: '\u21d0',
    Longrightarrow: '\u27f9', Longleftarrow: '\u27f8', Longleftrightarrow: '\u27fa', longrightarrow: '\u27f6', longleftarrow: '\u27f5',
    mapsto: '\u21a6', uparrow: '\u2191', downarrow: '\u2193', updownarrow: '\u2195', Uparrow: '\u21d1', Downarrow: '\u21d3',
    nearrow: '\u2197', searrow: '\u2198', rightleftharpoons: '\u21cc', gets: '\u2190',
    oint: '\u222e', iint: '\u222c', iiint: '\u222d', coprod: '\u2210', dots: '\u2026', vdots: '\u22ee', ddots: '\u22f1',
    lfloor: '\u230a', rfloor: '\u230b', lceil: '\u2308', rceil: '\u2309', aleph: '\u2135', wp: '\u2118', nmid: '\u2224',
    lVert: '\u2016', rVert: '\u2016', backslash: '\u2216', setminus: '\u2216', top: '\u22a4', bot: '\u22a5',
    deg: '\u00b0', AA: '\u00c5', textdegree: '\u00b0', hslash: '\u210f', imath: '\u0131', jmath: '\u0237',
    digamma: '\u03dd', varkappa: '\u03f0', varpi: '\u03d6', thinspace: '\u2009', enspace: '\u2002'
  };
  const functions = new Set(['exp', 'ln', 'log', 'lg', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
    'arcsin', 'arccos', 'arctan', 'max', 'min', 'lim', 'sup', 'inf', 'sinh', 'cosh', 'tanh', 'coth',
    'sech', 'csch', 'det', 'dim', 'ker', 'arg', 'gcd', 'Pr', 'tr', 'Tr', 'sgn', 'erf', 'limsup', 'liminf']);
  // Combining accents for single-character arguments; longer arguments fall back to a styled span.
  const accents = { dot: '\u0307', ddot: '\u0308', tilde: '\u0303', widetilde: '\u0303', breve: '\u0306',
    check: '\u030c', acute: '\u0301', grave: '\u0300', mathring: '\u030a' };
  const doubleStruck = { C: '\u2102', H: '\u210d', N: '\u2115', P: '\u2119', Q: '\u211a', R: '\u211d', Z: '\u2124' };
  const struck = (ch) => doubleStruck[ch] ?? (/[A-Z]/.test(ch) ? String.fromCodePoint(0x1D538 + ch.charCodeAt(0) - 65)
    : /[a-z]/.test(ch) ? String.fromCodePoint(0x1D552 + ch.charCodeAt(0) - 97)
      : /[0-9]/.test(ch) ? String.fromCodePoint(0x1D7D8 + ch.charCodeAt(0) - 48) : ch);
  const openers = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'],
    Vmatrix: ['\u2016', '\u2016'], cases: ['{', ''], dcases: ['{', ''], rcases: ['', '}'] };
  const scriptCaps = Array.from('𝒜ℬ𝒞𝒟ℰℱ𝒢ℋℐ𝒥𝒦ℒℳ𝒩𝒪𝒫𝒬ℛ𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵');
  const wrap = (doc, tag, className, ...contents) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    node.append(...contents);
    return node;
  };

  const textOf = (node) => typeof node === 'string' ? node : node?.textContent ?? '';

  // Recursive token reader. Every token is appended as a DOM node or text.
  function fallback(tex, doc) {
    let i = 0;
    function argument(depth) {
      while (tex[i] === ' ') i++;
      return read(depth);
    }
    function group(end, depth) {
      const out = doc.createDocumentFragment();
      while (i < tex.length && tex[i] !== end) out.append(read(depth));
      if (tex[i] === end) i++;
      return out;
    }
    function read(depth) {
      const c = tex[i++] || '';
      if (!c || depth > 64) return c;
      if (c === '{') return group('}', depth + 1);
      if (c === '^' || c === '_') return wrap(doc, c === '^' ? 'sup' : 'sub', '', argument(depth + 1));
      if (c === '&') return ' ';
      if (c !== '\\') return c === '-' ? '−' : c;
      const command = /^[A-Za-z]+/.exec(tex.slice(i))?.[0] ?? tex[i] ?? '';
      i += command.length;
      if (command === '\\' || command === 'newline' || command === 'cr') {
        if (tex[i] === '[') group(']', depth + 1);
        return wrap(doc, 'span', 'math-newline', ' ');
      }
      if (command === 'begin') {
        const name = textOf(argument(depth + 1)).replace('*', '');
        const close = '\\end{' + name;
        const end = tex.indexOf(close, i);
        let body = tex.slice(i, end < 0 ? tex.length : end);
        i = end < 0 ? tex.length : tex.indexOf('}', end) + 1;
        if (name === 'array' || name === 'alignedat') body = body.replace(/^\s*\{[^}]*\}/, '');
        const rows = body.split(/\\\\(?:\[[^\]]*\])?/).map(row => row.trim()).filter(Boolean)
          .map(row => row.replace(/\\hline/g, '').split('&'));
        const cols = Math.max(1, ...rows.map(row => row.length));
        const grid = wrap(doc, 'span', 'math-matrix' + (/cases/.test(name) || /align|gather|split/.test(name) ? ' math-matrix-left' : ''));
        grid.style.gridTemplateColumns = `repeat(${cols}, auto)`;
        for (const row of rows) for (let k = 0; k < cols; k++) grid.append(wrap(doc, 'span', 'math-cell', fallback(row[k] ?? '', doc)));
        const [l, r] = openers[name] ?? ['', ''];
        return wrap(doc, 'span', 'math-env', l ? wrap(doc, 'span', 'math-delim', l) : '', grid, r ? wrap(doc, 'span', 'math-delim', r) : '');
      }
      if (command === 'end') { argument(depth + 1); return ''; }
      if (Object.hasOwn(accents, command)) {
        const arg = argument(depth + 1), plain = textOf(arg);
        if (Array.from(plain).length === 1) return plain + accents[command];
        return wrap(doc, 'span', 'math-tilde-wide', arg, accents[command]);
      }
      if (command === 'boldsymbol' || command === 'bm' || command === 'textbf' || command === 'mathbfit') {
        return wrap(doc, 'span', 'math-bold-italic', argument(depth + 1));
      }
      if (command === 'mathbb' || command === 'Bbb') return Array.from(textOf(argument(depth + 1))).map(struck).join('');
      if (command === 'mathit' || command === 'textit' || command === 'emph') return wrap(doc, 'span', 'math-italic', argument(depth + 1));
      if (/^(mathsf|textsf|mathtt|texttt|textrm|textup|textnormal|mbox|hbox)$/.test(command)) return wrap(doc, 'span', 'math-roman', argument(depth + 1));
      if (command === 'overrightarrow' || command === 'overleftarrow') return wrap(doc, 'span', 'math-vector', argument(depth + 1));
      if (command === 'widehat') return wrap(doc, 'span', 'math-hat', argument(depth + 1));
      if (command === 'underline') return wrap(doc, 'span', 'math-underline', argument(depth + 1));
      if (/^(overbrace|underbrace|boxed|displaystyle|textstyle|scriptstyle|substack)$/.test(command)) {
        return /style$/.test(command) ? '' : argument(depth + 1);
      }
      if (/^(phantom|hphantom|vphantom|hspace|vspace|color|label|tag)$/.test(command)) {
        if (tex[i] === '*') i++;
        argument(depth + 1);
        return command === 'tag' ? '' : (command === 'hspace' ? ' ' : '');
      }
      if (command === 'textcolor') { argument(depth + 1); return argument(depth + 1); }
      if (command === 'limits' || command === 'nolimits' || command === 'nonumber' || command === 'notag') return '';
      if (command === 'xrightarrow' || command === 'xleftarrow' || command === 'xLeftrightarrow') {
        if (tex[i] === '[') group(']', depth + 1);
        const over = argument(depth + 1);
        return wrap(doc, 'span', 'math-xarrow', wrap(doc, 'sup', '', over), command === 'xrightarrow' ? '⟶' : command === 'xleftarrow' ? '⟵' : '⟺');
      }
      if (command === 'stackrel' || command === 'overset' || command === 'underset') {
        const mark = argument(depth + 1), base = argument(depth + 1);
        return wrap(doc, 'span', 'math-xarrow', wrap(doc, command === 'underset' ? 'sub' : 'sup', '', mark), base);
      }
      if (command === 'pmod') return wrap(doc, 'span', '', ' (', wrap(doc, 'span', 'math-operator', 'mod'), ' ', argument(depth + 1), ')');
      if (command === 'bmod' || command === 'mod') return wrap(doc, 'span', 'math-operator', ' mod ');
      if (command === 'not') {
        const next = read(depth + 1);
        return textOf(next) + '̸';
      }
      if (command === 'frac' || command === 'dfrac' || command === 'tfrac') {
        const top = wrap(doc, 'span', 'math-numerator', argument(depth + 1));
        const bottom = wrap(doc, 'span', 'math-denominator', argument(depth + 1));
        return wrap(doc, 'span', 'math-frac', top, bottom);
      }
      if (command === 'sqrt') {
        let index = '';
        if (tex[i] === '[') { i++; index = wrap(doc, 'sup', 'math-root-index', group(']', depth + 1)); }
        return wrap(doc, 'span', 'math-root', index, '√', wrap(doc, 'span', 'math-radicand', argument(depth + 1)));
      }
      if (/^(left|right|[bB]ig{1,2}[lrm]?)$/.test(command)) {
        while (tex[i] === ' ') i++;
        if (tex[i] === '.') { i++; return ''; }
        return argument(depth + 1);
      }
      if (command === 'text' || command === 'mathrm' || command === 'operatorname' || command === 'mathbf') {
        if (tex[i] === '*') i++;
        return wrap(doc, 'span', command === 'mathbf' ? 'math-bold' : 'math-roman', argument(depth + 1));
      }
      if (command === 'bar' || command === 'overline') return wrap(doc, 'span', 'math-overline', argument(depth + 1));
      if (command === 'hat') return wrap(doc, 'span', 'math-hat', argument(depth + 1));
      if (command === 'vec') return wrap(doc, 'span', 'math-vector', argument(depth + 1));
      if (command === 'mathcal') {
        const arg = argument(depth + 1);
        const lettering = typeof arg === 'string' ? arg : arg.textContent;
        return /^[A-Z]+$/.test(lettering) ? lettering.replace(/[A-Z]/g, letter => scriptCaps[letter.charCodeAt(0) - 65]) : arg;
      }
      if (functions.has(command)) return wrap(doc, 'span', 'math-operator', command);
      return Object.hasOwn(symbols, command) ? symbols[command] : '\\' + command;
    }
    return group(undefined, 0);
  }

  function render(tex, el, { display = false } = {}) {
    const formula = String(tex ?? '');
    if (root.katex?.render) {
      try {
        root.katex.render(formula, el, { displayMode: display, throwOnError: false, trust: false });
        return;
      } catch {
        // Keep the locally rendered equation available if a KaTeX bundle throws.
      }
    }
    const doc = el.ownerDocument;
    const node = wrap(doc, 'span', 'math-fallback' + (display ? ' math-display' : ''), fallback(formula, doc));
    node.setAttribute('role', 'math');
    node.setAttribute('aria-label', formula);
    el.replaceChildren(node);
  }

  function inlineParts(text) {
    const parts = [];
    let buffer = '', open = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '\\' && text[i + 1] === '$') { buffer += open ? '\\$' : '$'; i++; }
      else if (c === '$') {
        parts.push({ tex: open, value: buffer });
        buffer = '';
        open = !open;
      } else buffer += c;
    }
    parts.push({ tex: false, value: (open ? '$' : '') + (open ? buffer.replaceAll('\\$', '$') : buffer) });
    return parts;
  }

  function renderInline(text, el) {
    const doc = el.ownerDocument;
    const fragment = doc.createDocumentFragment();
    for (const part of inlineParts(String(text ?? ''))) {
      if (!part.tex) fragment.append(part.value);
      else {
        const span = doc.createElement('span');
        render(part.value, span);
        fragment.append(span);
      }
    }
    el.replaceChildren(fragment);
  }

  const api = { render, renderInline };
  root.SolidMath = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
