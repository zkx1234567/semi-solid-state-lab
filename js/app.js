(function () {
  'use strict';

  const { TOPICS, CATEGORIES, byId, SISTER } = window.SolidCatalog;
  const math = window.SolidMath;
  const strings = window.SolidUIStrings;
  const categories = new Map(CATEGORIES.map(cat => [cat.id, cat]));
  const get = id => document.getElementById(id);
  const main = get('main'), library = get('library-list'), search = get('search');
  const storageKey = 'solidlab.lang';
  const suggestedIds = ['bravais_lattice', 'reciprocal_lattice', 'bragg_laue', 'monatomic_chain',
    'einstein_debye', 'free_electron_gas', 'bloch_theorem', 'nearly_free', 'band_filling',
    'weiss_ferromagnet', 'meissner', 'topological_insulator'];
  const validLanguage = value => value === 'zh' || value === 'en';
  let lang, selected, lab;
  let mode = 'category';

  const ui = key => strings[lang][key];
  const name = item => item.name[lang];
  const topic = id => Object.hasOwn(byId, id) ? byId[id] : null;

  function route() {
    const hash = location.hash.slice(1);
    const [path, query] = hash.split('?');
    const id = /^\/topic\/([a-z0-9_]+)\/?$/.exec(path)?.[1];
    const hashLanguage = new URLSearchParams(query ?? path.replace(/^[#/]/, '')).get('lang');
    const requested = [hashLanguage, path, new URLSearchParams(location.search).get('lang')].find(validLanguage);
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch { /* File storage may be disabled. */ }
    return { id: topic(id)?.id, lang: requested ?? (validLanguage(saved) ? saved : 'zh') };
  }

  function href(id) {
    return '#/' + (id ? 'topic/' + id : '') + '?lang=' + lang;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function inline(tag, content, className) {
    const node = element(tag, className);
    math.renderInline(content, node);
    return node;
  }

  function level(topic, withText = false) {
    const text = ui('levels')[topic.level - 1];
    const node = element('span', 'level');
    const dots = element('span', 'level-dots', '●'.repeat(topic.level) + '○'.repeat(3 - topic.level));
    dots.setAttribute('aria-hidden', 'true');
    node.title = text;
    node.append(dots, element('span', withText ? '' : 'sr-only', text));
    return node;
  }

  function chip(id) {
    const item = topic(id);
    const link = element('a', 'topic-chip', name(item));
    link.href = href(id);
    link.style.setProperty('--topic-color', categories.get(item.cat).color);
    return link;
  }

  // Choose the lowest level among currently unlocked items. Keep catalog order on ties.
  function learningOrder() {
    const available = TOPICS.slice().sort((a, b) => a.level - b.level);
    const ordered = [], seen = new Set();
    while (available.length) {
      const at = available.findIndex(item => item.pre.every(id => !topic(id) || seen.has(id)));
      if (at === -1) return ordered.concat(available);
      const [item] = available.splice(at, 1);
      seen.add(item.id);
      ordered.push(item);
    }
    return ordered;
  }

  const learning = learningOrder();
  const timeline = TOPICS.slice().sort((a, b) => a.year - b.year);
  function renderLibrary({ reveal = false } = {}) {
    const query = search.value.trim().toLowerCase();
    const sorted = mode === 'learning' ? learning : mode === 'timeline' ? timeline : TOPICS;
    const visible = sorted.filter(item => [item.id, item.name.zh, item.name.en]
      .some(value => value.toLowerCase().includes(query)));
    get('count').textContent = ui('topics')(visible.length);
    const scroll = library.scrollTop;
    library.replaceChildren();
    for (const button of document.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    if (!visible.length) {
      library.append(element('p', 'empty-list', ui('noResults')));
      return;
    }
    const groups = new Map();
    for (const item of visible) {
      const group = mode === 'timeline' ? Math.floor(item.year / 10) * 10 : mode === 'category' ? item.cat : '';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(item);
    }
    for (const [key, items] of groups) {
      const section = element('section', 'library-group');
      const cat = categories.get(key);
      if (cat) {
        section.dataset.category = key;
        section.style.setProperty('--topic-color', cat.color);
      }
      if (key !== '') section.append(element('h3', '', cat ? name(cat) : ui('decade')(key)));
      const list = element(mode === 'learning' ? 'ol' : 'ul');
      for (const item of items) {
        const li = element('li');
        const link = element('a', 'library-entry');
        link.dataset.topic = item.id;
        link.href = href(item.id);
        link.style.setProperty('--topic-color', categories.get(item.cat).color);
        if (item.id === selected) link.setAttribute('aria-current', 'page');
        const year = element('time', '', item.year);
        year.dateTime = String(item.year);
        const meta = element('span', 'entry-meta');
        meta.append(element('span', 'kind', ui('kinds')[item.kind]), level(item), year);
        link.append(element('span', 'entry-name', name(item)), meta);
        li.append(link);
        list.append(li);
      }
      section.append(list);
      library.append(section);
    }
    library.scrollTop = scroll;
    const current = library.querySelector('[aria-current]');
    if (reveal && current) {
      const row = current.getBoundingClientRect(), panel = library.getBoundingClientRect();
      if (row.top < panel.top || row.bottom > panel.bottom) library.scrollTop += row.top - panel.top;
    }
  }

  function section(title, className = '') {
    const node = element('section', className);
    node.append(element('h2', '', title));
    return node;
  }

  function sisterLink(url, label) {
    const link = element('a', 'sister-link', label);
    link.href = url;
    return link;
  }

  function renderHome() {
    const hero = element('header', 'hero');
    hero.append(element('h1', '', ui('subtitle')), element('p', '', ui('intro')));
    const sisters = element('nav', 'sister-links');
    sisters.setAttribute('aria-label', ui('sisterSites'));
    sisters.append(sisterLink(SISTER.physics, ui('physicsSite')), sisterLink(SISTER.device, ui('deviceSite')),
      sisterLink(SISTER.process, ui('processSite')));
    hero.append(sisters);
    const browse = section(ui('browse'), 'home-section');
    const cards = element('div', 'category-grid');
    const intros = window.SolidText?.[lang]?.cat;
    for (const cat of CATEGORIES) {
      const button = element('button', 'category-card');
      button.type = 'button';
      button.style.setProperty('--topic-color', cat.color);
      const title = element('span', 'category-name', name(cat));
      const count = element('span', 'category-count', ui('topics')(TOPICS.filter(item => item.cat === cat.id).length));
      button.append(title, count);
      if (intros?.[cat.id]) button.append(inline('span', intros[cat.id], 'category-desc'));
      button.addEventListener('click', () => {
        mode = 'category';
        search.value = '';
        renderLibrary();
        const group = library.querySelector('[data-category="' + cat.id + '"]');
        group?.querySelector('a')?.focus({ preventScroll: true });
        group?.scrollIntoView({ block: 'nearest' });
      });
      cards.append(button);
    }
    browse.append(cards);
    const suggested = section(ui('suggested'), 'home-section path-section');
    const path = element('ol', 'suggested-path');
    for (const id of suggestedIds) {
      const p = element('li');
      p.append(chip(id));
      path.append(p);
    }
    suggested.append(path);
    main.append(hero, suggested, browse);
  }

  function renderLab(container, id) {
    try {
      if (window.SolidAnim?.has?.(id)) {
        lab = window.SolidAnim.createLab(container, id, { lang });
        if (lab) {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) lab.pause?.();
          return;
        }
      }
    } catch (error) {
      console.warn('SolidLab animation', id, error);
    }
    const placeholder = element('div', 'lab-placeholder');
    placeholder.append(element('span', 'lab-mark'), element('p', '', ui('labPending')));
    container.replaceChildren(placeholder);
  }

  function textCard(key, content, className = 'reading-card') {
    const box = section(ui(key), className);
    box.append(inline('p', content));
    return box;
  }

  function equations(items) {
    const box = section(ui('equations'), 'reading-section');
    for (const item of items) {
      const card = element('div', 'equation-card');
      if (item.name) card.append(inline('h3', item.name));
      const formula = element('div', 'formula');
      math.render(item.tex, formula, { display: true });
      card.append(formula);
      if (item.meaning) {
        const meaning = element('div', 'equation-meaning');
        meaning.append(element('h4', '', ui('meaning')), inline('p', item.meaning));
        card.append(meaning);
      }
      if (item.vars?.length) {
        const scroller = element('div', 'variables-wrap');
        const table = element('table', 'variables'), head = table.createTHead().insertRow(), body = table.createTBody();
        for (const field of ['symbol', 'meaning', 'unit']) {
          const th = element('th', '', ui(field));
          th.scope = 'col';
          head.append(th);
        }
        for (const [symbol, meaning, unit] of item.vars) {
          const row = body.insertRow();
          math.render(symbol, row.insertCell());
          math.renderInline(meaning, row.insertCell());
          math.render(String(unit ?? '').replace(/^\$(.*)\$$/, '$1'), row.insertCell());
        }
        scroller.append(table);
        card.append(scroller);
      }
      box.append(card);
    }
    return box;
  }

  function quiz(questions) {
    const box = section(ui('quiz'), 'reading-section');
    for (const question of questions) {
      const panel = element('fieldset', 'quiz-card');
      panel.append(inline('legend', question.q));
      const answers = element('div', 'quiz-options');
      const feedback = element('p', 'quiz-feedback');
      feedback.setAttribute('aria-live', 'polite');
      question.options.forEach((option, index) => {
        const button = inline('button', option);
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => {
          const right = index === question.answer;
          for (const other of answers.children) {
            other.removeAttribute('data-result');
            other.setAttribute('aria-pressed', String(other === button));
          }
          button.dataset.result = right ? 'right' : 'wrong';
          feedback.dataset.result = button.dataset.result;
          math.renderInline(ui(right ? 'correct' : 'incorrect') + ' ' + (question.explain ?? ''), feedback);
        });
        answers.append(button);
      });
      panel.append(answers, feedback);
      box.append(panel);
    }
    return box;
  }

  function links(ids, key) {
    const known = ids.filter(topic);
    if (!known.length) return null;
    const box = section(ui(key), 'reading-section');
    const row = element('div', 'topic-links');
    row.append(...known.map(chip));
    box.append(row);
    return box;
  }

  function renderTopic(item) {
    const article = element('article', 'topic');
    const header = element('header', 'topic-header');
    const cat = categories.get(item.cat);
    article.style.setProperty('--topic-color', cat.color);
    header.append(element('p', 'topic-category', name(cat)), element('h1', '', name(item)));
    const meta = element('div', 'topic-meta');
    const year = element('time', '', item.year);
    year.dateTime = String(item.year);
    meta.append(element('span', 'kind', ui('kinds')[item.kind]), year, level(item, true));
    header.append(meta);
    if (item.bl) header.append(sisterLink(SISTER.physics + '#/topic/' + item.bl, ui('physicsPerspective')));
    const labArea = section(ui('lab'), 'lab-section');
    const container = element('div', 'lab');
    labArea.append(container);
    article.append(header, labArea);
    main.append(article);
    renderLab(container, item.id);

    const text = window.SolidText?.[lang]?.topic?.[item.id];
    if (!text) article.append(element('p', 'pending-note', ui('textPending')));
    else {
      if (text.summary) article.append(inline('p', text.summary, 'summary'));
      if (text.analogy) article.append(textCard('analogy', text.analogy, 'reading-card intuition'));
      if (text.principle?.length) {
        const principle = section(ui('principle'), 'reading-section');
        principle.append(...text.principle.map(p => inline('p', p)));
        article.append(principle);
      }
      if (text.equations?.length) article.append(equations(text.equations));
      if (text.derivation?.length) {
        const details = element('details', 'reading-card');
        const list = element('ol');
        list.append(...text.derivation.map(step => inline('li', step)));
        details.append(element('summary', '', ui('derivation')), list);
        article.append(details);
      }
      if (text.example) article.append(textCard('example', text.example));
      if (text.numbers) article.append(textCard('numbers', text.numbers));
      if (text.history || text.applications) {
        const context = element('div', 'context-grid');
        for (const key of ['history', 'applications']) if (text[key]) context.append(textCard(key, text[key]));
        article.append(context);
      }
      if (text.misconceptions?.length) {
        const warnings = section(ui('misconceptions'), 'reading-card warnings');
        const list = element('ul');
        list.append(...text.misconceptions.map(item => inline('li', item)));
        warnings.append(list);
        article.append(warnings);
      }
      if (text.quiz?.length) article.append(quiz(text.quiz));
    }
    for (const [ids, key] of [[item.pre, 'prereq'], [item.rel, 'related']]) {
      const node = links(ids, key);
      if (node) article.append(node);
    }
  }

  function applyRoute({ focus = false } = {}) {
    const next = route();
    if (next.id === selected && next.lang === lang) return;
    const topicChanged = next.id !== selected;
    try { lab?.destroy(); } catch (error) { console.warn('SolidLab animation cleanup', error); }
    lab = null;
    selected = next.id;
    lang = next.lang;
    window.SolidAnim?.setLang?.(lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = selected ? name(topic(selected)) + ' · ' + ui('title') : ui('title') + ' · ' + ui('subtitle');
    get('home').href = href();
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = ui(node.dataset.i18n);
    for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', ui(node.dataset.label));
    search.placeholder = ui('search');
    for (const button of document.querySelectorAll('[data-lang]')) {
      button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    }
    renderLibrary({ reveal: topicChanged });
    main.replaceChildren();
    if (selected) renderTopic(topic(selected));
    else renderHome();
    if (focus && topicChanged) {
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  search.addEventListener('input', () => renderLibrary());
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      library.scrollTop = 0;
      renderLibrary({ reveal: !!selected });
    });
  }
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.lang;
      if (next === lang) return;
      try { localStorage.setItem(storageKey, next); } catch { /* Fragment still stores the language. */ }
      location.hash = '#/' + (selected ? 'topic/' + selected : '') + '?lang=' + next;
    });
  }
  get('skip').addEventListener('click', event => {
    event.preventDefault();
    main.focus();
  });
  window.addEventListener('hashchange', () => applyRoute({ focus: true }));
  applyRoute();
})();

