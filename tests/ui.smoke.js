'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const catalog = require('../data/catalog');
const phys = require('../js/phys');
const math = require('../js/math');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.equal(catalog.TOPICS.length, 95);
assert.equal(Object.keys(catalog.byId).length, 95);
assert.equal(catalog.CATEGORIES.length, 14);
for (const item of catalog.TOPICS) {
  assert.ok(catalog.CATEGORIES.some(cat => cat.id === item.cat));
  assert.ok(['concept', 'effect', 'experiment'].includes(item.kind), item.id + ' has a valid kind');
  for (const id of [...item.pre, ...item.rel]) assert.ok(catalog.byId[id], item.id + ' links to ' + id);
  assert.ok(item.name.zh && item.name.en);
}
const scripts = ['data/catalog.js', 'data/text.zh.js', 'data/text.en.js', 'js/ui-strings.js', 'js/math.js',
  'js/phys.js', 'js/anim/core.js', 'js/anim/physx.js',
  ...['dl-basics', 'crystal', 'bands', 'dynamics', 'stats', 'impurity', 'optical', 'quantum', 'other']
    .map(name => 'js/anim/labs-bl-' + name + '.js'),
  ...catalog.CATEGORIES.map(cat => 'js/anim/labs-' + cat.id + '.js'), 'js/anim/api.js', 'js/app.js'];
assert.deepEqual(Array.from(index.matchAll(/<script src="([^"]+)"/g), match => match[1]), scripts);
for (const file of [...scripts.filter(file => !file.startsWith('js/anim/labs-')), 'css/style.css', 'css/anim.css']) {
  assert.ok(index.includes('"' + file + '"'), file + ' is linked');
  assert.ok(fs.existsSync(path.join(root, file)), file + ' exists');
}
assert.ok(!/(?:src|href)="https?:/.test(index), 'No external resources');
assert.equal(typeof math.renderInline, 'function');
assert.equal(typeof phys.pn.profile, 'function');
console.log('Passed catalog link, asset and export checks.');

async function browserCheck() {
  // The static check needs only Node. An existing Playwright runtime is optional.
  const { chromium } = require(process.env.SOLIDLAB_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch({ executablePath: process.env.SOLIDLAB_CHROME || undefined });
  const url = pathToFileURL(path.join(root, 'index.html')).href;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(7000);
    const uncaught = [];
    page.on('pageerror', error => uncaught.push(error.message));
    await page.goto(url + '?lang=en');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.locator('.library-entry').count(), 95);
    assert.equal(await page.locator('.category-card').count(), 14);
    assert.deepEqual(await page.locator('.sister-links a').evaluateAll(nodes => nodes.map(node => node.href)),
      [catalog.SISTER.physics, catalog.SISTER.device, catalog.SISTER.process]);
    assert.deepEqual(await page.locator('.suggested-path a').evaluateAll(nodes =>
      nodes.map(node => node.hash.split('/').pop().split('?')[0])),
    ['bravais_lattice', 'reciprocal_lattice', 'bragg_laue', 'monatomic_chain', 'einstein_debye', 'free_electron_gas',
      'bloch_theorem', 'nearly_free', 'band_filling', 'weiss_ferromagnet', 'meissner', 'topological_insulator']);
    const search = page.locator('#search');
    await search.fill('布拉菲');
    assert.ok((await page.locator('.library-entry').count()) >= 1);
    await search.fill('powder_xrd');
    assert.equal(await page.locator('.library-entry').count(), 1);
    assert.equal(await page.locator('.library-entry .kind').textContent(), 'Experiment');
    await search.fill('');
    await page.getByRole('button', { name: 'Timeline' }).click();
    const years = await page.locator('.library-entry time').allTextContents();
    assert.deepEqual(years, years.slice().sort());
    await page.getByRole('button', { name: 'Learning path' }).click();
    const order = await page.locator('.library-entry').evaluateAll(nodes => nodes.map(node => node.dataset.topic));
    for (const item of catalog.TOPICS) {
      for (const id of item.pre) assert.ok(order.indexOf(id) < order.indexOf(item.id), id + ' before ' + item.id);
    }
    await page.locator('.library-entry[data-topic="bravais_lattice"]').click();
    await page.waitForURL(url => url.hash.startsWith('#/topic/bravais_lattice'));
    if (await page.evaluate(() => window.SolidAnim?.has('bravais_lattice'))) {
      await page.locator('.lab canvas').waitFor();
    } else await page.locator('.lab-placeholder').waitFor();
    await page.getByRole('button', { name: '中文' }).click();
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN');
    assert.equal(await page.locator('h1').textContent(), catalog.byId.bravais_lattice.name.zh);
    assert.equal(await page.evaluate(() => localStorage.getItem('solidlab.lang')), 'zh');
    await page.goBack();
    await page.waitForFunction(() => document.documentElement.lang === 'en' && location.hash.includes('bravais_lattice'));
    await page.goBack();
    await page.locator('.category-card').first().waitFor();
    await page.goForward();
    await page.locator('.topic').waitFor();
    await page.setViewportSize({ width: 768, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(uncaught, []);
    await page.close();

    const fixture = await browser.newPage({ viewport: { width: 768, height: 900 } });
    await fixture.addInitScript(() => {
      window.labEvents = [];
      // Pin fixture globals before optional script tags execute. No contributor files are modified.
      const text = {
        en: { topic: { bravais_lattice: {
          summary: 'Literal <img src=x> and a price \\$5. Inline $n_i^2$ and $\\mathcal{F}(\\vec{k})$.', analogy: 'Water level.',
          principle: ['Paragraph 1', 'Paragraph 2'], derivation: ['First step'],
          equations: [{ name: 'Built-in potential', tex: '\\frac{kT}{q}\\ln\\left(\\frac{N_A N_D}{n_i^2}\\right)',
            meaning: 'Energy scale', vars: [['V_{bi}', 'Bias', 'V']] }],
          example: 'Worked value', numbers: '0.776 V', history: '1949', applications: 'Diodes',
          misconceptions: ['Current need not flow'], quiz: [{ q: 'Which is $1+1$?', options: ['1', '2'], answer: 1, explain: 'It is $2$.' }]
        } } }, zh: {}
      };
      Object.defineProperty(window, 'SolidText', { get: () => Object.freeze(text), set: () => {} });
      const anim = {
        has: id => id === 'bravais_lattice',
        createLab(container, id, { lang }) {
          window.labEvents.push('create:' + lang);
          container.append(document.createElement('canvas'));
          return { destroy() { window.labEvents.push('destroy:' + lang); } };
        }
      };
      Object.defineProperty(window, 'SolidAnim', { get: () => anim, set: () => {} });
    });
    await fixture.goto(url + '#/topic/bravais_lattice?lang=en');
    assert.equal(await fixture.locator('.topic-header .sister-link').getAttribute('href'),
      catalog.SISTER.physics + '#/topic/lattice_basis');
    await fixture.locator('.topic > details summary').click();
    assert.equal(await fixture.locator('.topic > details').getAttribute('open'), '');
    assert.equal(await fixture.locator('.formula .math-frac').count(), 2);
    assert.equal(await fixture.locator('.summary img').count(), 0);
    assert.match(await fixture.locator('.summary').textContent(), /\$5/);
    assert.equal(await fixture.locator('.summary sub').textContent(), 'i');
    assert.equal(await fixture.locator('.summary sup').textContent(), '2');
    assert.match(await fixture.locator('.summary').textContent(), /ℱ/);
    assert.equal(await fixture.locator('.summary .math-vector').textContent(), 'k');
    await fixture.locator('.quiz-options button').first().click();
    assert.match(await fixture.locator('.quiz-feedback').textContent(), /Try again/);
    await fixture.locator('.quiz-options button').last().click();
    assert.match(await fixture.locator('.quiz-feedback').textContent(), /Correct/);
    await fixture.getByRole('button', { name: '中文' }).click();
    await fixture.getByText('讲解撰写中', { exact: true }).waitFor();
    assert.deepEqual(await fixture.evaluate(() => window.labEvents), ['create:en', 'destroy:en', 'create:zh']);
    await fixture.goto(url + '#/topic/amorphous_rdf?lang=en');
    await fixture.getByText('Interactive lab in development', { exact: true }).waitFor();
    await fixture.getByText('Text pending', { exact: true }).waitFor();
    assert.equal(await fixture.locator('.topic-header .sister-link').count(), 0);
    assert.ok(await fixture.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await fixture.close();

    const missing = await browser.newPage();
    await missing.addInitScript(() => {
      Object.defineProperty(window, 'SolidAnim', { get: () => undefined, set: () => {} });
    });
    await missing.goto(url + '#/topic/bravais_lattice?lang=en');
    await missing.getByText('Interactive lab in development', { exact: true }).waitFor();
    console.log('Passed Chromium file:// navigation, lab lifecycle, bilingual search, links, math, quiz and mobile layout.');
  } finally {
    await browser.close();
  }
}

if (process.argv.includes('--browser')) browserCheck().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

