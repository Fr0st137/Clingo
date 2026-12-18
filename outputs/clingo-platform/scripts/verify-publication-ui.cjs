const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), email = `publication-ui-${run}@example.test`, accounts = [], profiles = [];
const evidence = { checks: {}, errors: [] };
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const r = await request(...args); assert.ok(r.status < 300, JSON.stringify(r)); return r.data; }
(async () => {
  await db.connect(); let browser;
  try {
    const owner = await ok('/auth/register', null, { email, password: `Publication UI ${run}` });
    accounts.push((await ok('/provider/account', owner.token, { name: `Publikacja UI ${run}` })).account.id);
    for (let index = 0; index < 3; index++) await ok('/provider/employees', owner.token, { name: `Pracownik ${index + 1}`, email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '20:00' })) });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const providerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await providerContext.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const provider = await providerContext.newPage();
    const customerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), customer = await customerContext.newPage();
    for (const page of [provider, customer]) page.on('pageerror', e => evidence.errors.push(e.message));
    await provider.goto('http://localhost:3001/services');
    await provider.getByRole('button', { name: 'Dodaj ogłoszenie', exact: true }).click();
    const modal = provider.getByRole('dialog');
    await modal.getByLabel('Nazwa usługi', { exact: true }).fill(`Oferta UI ${run}`);
    await modal.getByLabel('Cena za usługę (zł)', { exact: true }).fill('150');
    await modal.getByLabel(/^Opis i zakres usługi/).fill('Zakres oferty sprawdzającej publikację.');
    const creationResponse = provider.waitForResponse(res => res.url().endsWith('/api/provider/services') && res.request().method() === 'POST');
    await modal.getByRole('button', { name: 'Zapisz usługę', exact: true }).click();
    const createdResponse = await creationResponse; assert.equal(createdResponse.status(), 201); const created = await createdResponse.json();
    const id = created.id, publicId = `service-${id}`; profiles.push(publicId);
    assert.equal(created.status, 'draft'); assert.equal(created.publicProfileId, null);
    await provider.getByRole('link', { name: new RegExp('^Edytuj usługę: Oferta UI') }).click();
    await provider.getByLabel('Stawka za metr kwadratowy').waitFor();
    async function action(label, expectedStatus = 200, last = false) {
      const buttons = provider.getByRole('button', { name: label, exact: true }), button = last ? buttons.last() : buttons.first();
      assert.equal(await button.isEnabled(), true, `${label} must be available`);
      const response = provider.waitForResponse(res => res.url().endsWith(`/api/provider/services/${id}`) && res.request().method() === 'PUT');
      await button.click(); const saved = await response; assert.equal(saved.status(), expectedStatus, await saved.text()); return saved.json();
    }
    await action('Opublikuj', 400);
    try {
      await provider.waitForFunction(() => {
        const element = document.querySelector('.offer-config-feedback'); if (!element) return false;
        const error = element.getBoundingClientRect(), container = element.closest('.offer-config-scroll').getBoundingClientRect();
        return error.top >= Math.max(0, container.top) && error.bottom <= Math.min(innerHeight, container.bottom);
      }, null, { timeout: 6000 });
      evidence.checks.publicationErrorVisible = true;
    } catch { evidence.checks.publicationErrorVisible = false; }
    assert.equal((await ok(`/provider/services/${id}`, owner.token)).status, 'draft');
    assert.equal((await request(`/dashboard/provider-profiles/${publicId}`)).status, 404);
    await ok('/provider/settings/location', owner.token, { street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', radiusKm: 25, revision: 1 }, 'PUT');
    await provider.getByRole('checkbox').check();
    await provider.getByLabel('Stawka za metr kwadratowy').fill('2,75');
    const draft = await action('Zapisz jako szkic'); assert.equal(draft.status, 'draft'); assert.equal(draft.publicProfileId, null);
    await provider.reload(); await provider.getByLabel('Stawka za metr kwadratowy').waitFor();
    assert.equal(await provider.getByLabel('Stawka za metr kwadratowy').inputValue(), '2,75');
    assert.equal(await provider.getByRole('button', { name: 'Opublikuj', exact: true }).first().isEnabled(), true, 'Saved draft can be published without editing its fields again');
    // Start at the real homepage, before the provider publishes the offer.
    await customer.goto('http://localhost:3000/');
    await customer.locator('[data-service-trigger]').click(); await customer.locator('[data-service-option]').filter({ hasText: 'Mieszkań i domów' }).first().click();
    await customer.locator('[data-area-input]').fill('80'); await customer.locator('[data-location-input]').fill('Warszawa, Testowa 1');
    await customer.locator('[data-location-option="query"]').click(); await customer.locator('[data-search-submit]').click();
    await customer.waitForURL('**/tablica-ogloszen?**'); await customer.locator('[data-board-results]').waitFor();
    const links = () => customer.locator(`[data-board-results] a[href^="/profil-ogloszeniowy/${publicId}"]`);
    assert.equal(await links().count(), 0);
    const publication = await action('Opublikuj'); assert.equal(publication.status, 'published'); assert.equal(publication.publicProfileId, publicId);
    assert.ok((await ok('/dashboard/board')).listings.some(row => row.id === publicId));
    async function focusAndCheck(visible) {
      await customer.bringToFront(); await customer.evaluate(() => window.dispatchEvent(new Event('focus')));
      try { await customer.waitForFunction(({ publicId, visible }) => !!document.querySelector(`[data-board-results] a[href^="/profil-ogloszeniowy/${publicId}"]`) === visible, { publicId, visible }, { timeout: 6000 }); return true; }
      catch { return false; }
    }
    evidence.checks.publicationUpdatedOpenCatalogue = await focusAndCheck(true);
    if (!evidence.checks.publicationUpdatedOpenCatalogue) await customer.reload();
    await links().first().waitFor();
    const currentUrl = customer.url();
    await links().first().click(); await customer.waitForURL('**/profil-ogloszeniowy/**');
    await customer.getByLabel('Metraż', { exact: true }).waitFor(); assert.equal(await customer.getByLabel('Metraż', { exact: true }).inputValue(), '80');
    assert.equal((await ok(`/dashboard/provider-profiles/${publicId}`)).areaPricing.rateMinor, 275);
    await customer.goto(currentUrl); await links().first().waitFor();
    // Saving the published offer as a draft must withdraw it everywhere.
    const withdrawn = await action('Zapisz jako szkic', 200, true); assert.equal(withdrawn.status, 'draft'); assert.equal(withdrawn.publicProfileId, null);
    assert.ok(!(await ok('/dashboard/board')).listings.some(row => row.id === publicId));
    assert.equal((await request(`/dashboard/provider-profiles/${publicId}`)).status, 404);
    assert.equal((await request('/dashboard/booking/quote', null, { providerId: publicId, pricingId: 'area-80', frequencyId: 'once', addOns: [] })).status, 404);
    evidence.checks.withdrawalUpdatedOpenCatalogue = await focusAndCheck(false);
    if (!evidence.checks.withdrawalUpdatedOpenCatalogue) await customer.reload();
    assert.equal(await links().count(), 0);
    const republished = await action('Opublikuj'); assert.equal(republished.status, 'published');
    evidence.checks.republicationUpdatedOpenCatalogue = await focusAndCheck(true);
    assert.equal((await ok('/dashboard/board')).listings.filter(row => row.id === publicId).length, 1);
    // A stale tab cannot restore an old status over a newer draft.
    const stale = { title: republished.title, category: republished.category, description: republished.description, priceMinor: republished.priceMinor, durationMinutes: republished.durationMinutes, configuration: republished.configuration, revision: republished.revision, status: 'published' };
    const lastDraft = await action('Zapisz jako szkic'); assert.equal(lastDraft.status, 'draft');
    assert.equal((await request(`/provider/services/${id}`, owner.token, stale, 'PUT')).status, 409);
    assert.equal((await ok(`/provider/services/${id}`, owner.token)).status, 'draft');
    await provider.goto('http://localhost:3001/services');
    assert.match(await provider.getByRole('link', { name: new RegExp('^Edytuj usługę: Oferta UI') }).innerText(), /Szkic/);
    evidence.checks.draftPublicationLifecycle = true;
    assert.deepEqual(evidence.errors, []);
    fs.writeFileSync('tmp/publication-ui-integration.json', JSON.stringify(evidence, null, 2));
    assert.ok(evidence.checks.publicationErrorVisible, 'Publication rejection must be visible after using the top toolbar');
    assert.ok(evidence.checks.publicationUpdatedOpenCatalogue, 'Already-open catalogue must show a newly published offer after focus');
    assert.ok(evidence.checks.withdrawalUpdatedOpenCatalogue, 'Already-open catalogue must remove a withdrawn offer after focus');
    assert.ok(evidence.checks.republicationUpdatedOpenCatalogue, 'Republishing must update the open catalogue without a manual reload');
    console.log('PASS: real provider UI draft -> publish -> draft -> republish, available publish actions, visible errors, homepage search and focused catalogue refresh, correct profile/quote withdrawal, preserved category/area, no duplicate cards and stale-write rejection.');
  } catch (error) {
    if (browser) for (const [index, page] of browser.contexts().flatMap(context => context.pages()).entries()) { await page.screenshot({ path: `tmp/publication-ui-failure-${index}.png` }).catch(() => {}); }
    fs.writeFileSync('tmp/publication-ui-integration.json', JSON.stringify({ ...evidence, failure: error.message }, null, 2)); throw error;
  } finally {
    if (browser) await browser.close();
    await db.query('DELETE FROM board_listings WHERE id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_profiles WHERE id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_accounts WHERE id=ANY($1::uuid[])', [accounts]); await db.query('DELETE FROM users WHERE email=$1', [email]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
