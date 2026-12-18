// Browser regression checks with intercepted fixture responses; no live API or DB required.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const ts = require('typescript');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const markup = read('apps/web/public/clingo-homepage/index.html').match(/<body[^>]*>([\s\S]*)<\/body>/i)[1]
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<form class="header-not-login__(?:mobile-)?search"[\s\S]*?<\/form>/g, '<div data-provider-search style="display:contents"></div>')
  .replaceAll('src="assets/', 'src="/clingo-homepage/assets/');
const modules = {};
for (const [id, file] of Object.entries({ react: 'react.production.js', 'react-dom': 'react-dom.production.js',
  'react-dom/client': 'react-dom-client.production.js', 'react/jsx-runtime': 'react-jsx-runtime.production.js', scheduler: 'scheduler.production.js' })) {
  const pkg = id.split('/')[0];
  modules[id] = fs.readFileSync(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'cjs', file), 'utf8');
}
for (const name of ['homepage-client', 'provider-name-search']) {
  modules[`./${name}`] = ts.transpileModule(read(`apps/web/components/${name}.tsx`), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
  }).outputText;
}
modules['next/navigation'] = 'exports.useRouter = () => window.testRouter';
modules['next/script'] = 'module.exports = function Script({onReady}) { require("react").useEffect(() => { onReady?.(); }, [onReady]); return null; };';
const bundle = `const process={env:{NODE_ENV:"production"}}; const modules={${Object.entries(modules).map(([id, source]) => `${JSON.stringify(id)}:function(module,exports,require){\n${source}\n}`).join(',')}};const cache={};function require(id){if(cache[id])return cache[id].exports;const m=cache[id]={exports:{}};if(!modules[id])throw Error(id);modules[id](m,m.exports,require);return m.exports;}
window.testRouter={push:href=>{window.lastNavigation=href},prefetch:()=>{}};
require('react-dom/client').createRoot(document.getElementById('app')).render(require('react').createElement(require('./homepage-client').HomepageClient,{markup:${JSON.stringify(markup)},images:{},addOnsByService:{homes:[{id:'window-cleaning',label:'Mycie okien'},{id:'oven-cleaning',label:'Piekarnik'}],'painting-walls':[{id:'preparation',label:'Przygotowanie ścian'}]}}));`;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const checks = [], errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/providers/search')) return route.fulfill({ json: [{ id: 'firma-fixture', provider: 'Firma testowa' }] });
      if (url.pathname.startsWith('/clingo-homepage/assets/')) {
        const file = path.join(root, 'apps/web/public', url.pathname);
        if (fs.existsSync(file)) return route.fulfill({ path: file });
      }
      if (url.hostname !== 'clingo.test') return route.abort();
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body><div id="app"></div></body></html>' });
    });
    async function open(route = '/') {
      await page.goto(`https://clingo.test${route}`);
      for (const file of ['base', 'header-not-login', 'home']) await page.addStyleTag({ content: read(`apps/web/public/clingo-homepage/styles/${file}.css`) });
      await page.addScriptTag({ content: read('apps/web/public/clingo-homepage/main.js') });
      await page.addScriptTag({ content: bundle });
      await page.locator('[data-area-options] button').first().waitFor({ state: 'attached' });
      await page.locator('#header-search').waitFor();
    }
    const choose = async type => { await page.locator('[data-service-trigger]').click(); await page.locator(`[data-service-type="${type}"]`).click(); };
    await open();
    await page.locator('[data-addon-toggle]').click();
    assert.equal(await page.locator('[data-service-trigger]').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.locator('[data-addons-panel]').evaluate(e => e.classList.contains('is-open')), false);
    await page.locator('[data-service-type="homes"]').click();
    const windows = page.locator('.home-page__addon-card').filter({ hasText: 'Mycie okien' });
    await windows.getByRole('button', { name: 'Wybierz', exact: true }).click();
    await windows.getByRole('button', { name: 'Zwiększ ilość' }).click();
    assert.equal(await page.locator('[data-addon-total]').innerText(), '2');
    checks.push('H04: service required before extras');
    await choose('painting-walls');
    assert.equal(await page.locator('[data-addon-total]').innerText(), '0');
    assert.deepEqual(await page.locator('.home-page__addon-title').allTextContents(), ['Przygotowanie ścian']);
    checks.push('H04: category change replaces extras and clears selections');
    await choose('homes');
    await windows.getByRole('button', { name: 'Wybierz', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.locator('[data-area-input]').fill('0');
    await page.locator('[data-search-submit]').click();
    assert.equal(await page.locator('[data-area-input]').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.evaluate(() => window.lastNavigation), undefined);
    await page.locator('[data-area-input]').fill('100');
    await page.locator('[data-location-input]').fill('Warszawa, Testowa 1');
    await page.locator('[data-location-option="query"]').click();
    await page.locator('[data-search-submit]').click();
    const href = await page.evaluate(() => window.lastNavigation);
    const params = new URL(href, 'https://clingo.test').searchParams;
    assert.equal(params.get('area'), '100');
    assert.equal(params.get('addons'), 'window-cleaning:1');
    assert.equal(params.get('address'), 'Warszawa, Testowa 1');
    checks.push('H01/H06: selected extras forwarded and zero area blocks navigation');
    await open('/home');
    assert.equal(await page.locator('[data-area-input]').inputValue(), '100');
    assert.equal(await page.locator('[data-location-input]').inputValue(), 'Warszawa, Testowa 1');
    assert.equal(await page.locator('[data-addon-total]').innerText(), '1');
    assert.match(await page.locator('[data-service-value]').innerText(), /Mieszkań/);
    checks.push('H07: service, area, address and extras survive remount on /home');
    await page.locator('.header-not-login__contractor-button').focus();
    await page.keyboard.press('Space');
    assert.equal(await page.locator('.header-not-login__contractor-dropdown').isVisible(), true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Zaloguj się');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.header-not-login__contractor-button').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.header-not-login__contractor-dropdown').isVisible(), false);
    checks.push('H08: contractor menu opens with Space, supports Tab and Escape');
    for (const [type, destination] of [['notification', '/zamowienia'], ['favorites', '/ulubione'], ['chat', '/chat']]) {
      await page.locator(`[data-header-panel-trigger="${type}"]`).click();
      const login = await page.locator('.header-not-login__notifications-login').getAttribute('href');
      assert.equal(new URL(login, 'https://clingo.test').searchParams.get('next'), destination);
      await page.keyboard.press('Escape');
    }
    await context.addCookies([{ name: 'clingo-auth', value: '1', url: 'https://clingo.test' }]);
    for (const [type, destination] of [['notification', '/zamowienia'], ['favorites', '/ulubione'], ['chat', '/chat']]) {
      await page.locator(`[data-header-panel-trigger="${type}"]`).click();
      assert.equal(await page.evaluate(() => window.lastNavigation), destination);
    }
    checks.push('H03: guests get destination-specific login; signed-in users open their account areas');
    await page.locator('#header-search').fill('Firma testowa');
    await page.getByRole('option', { name: 'Firma testowa' }).waitFor();
    await page.locator('#header-search').press('Enter');
    assert.equal(await page.evaluate(() => window.lastNavigation), '/wykonawcy/firma-fixture');
    await page.locator('#header-search').press('Escape');
    checks.push('H02: real shared React search component fetches suggestions and Enter opens the provider');
    const values = await page.locator('[data-service-option]').evaluateAll(nodes => nodes.map(n => n.dataset.serviceOption));
    assert.equal(values.length, 11); assert.equal(new Set(values).size, 11);
    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}`);
    }
    checks.push('H09/H12: 11 unique services and no horizontal overflow at 1440 or 1920px');
    assert.deepEqual(errors, []);
    fs.mkdirSync(path.join(root, 'tmp'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'tmp/homepage-repairs-ui.png') });
    fs.writeFileSync(path.join(root, 'tmp/homepage-repairs-ui.json'), JSON.stringify({ mode: 'intercepted browser fixtures', checks, errors }, null, 2));
    console.log(JSON.stringify({ checks, errors }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
