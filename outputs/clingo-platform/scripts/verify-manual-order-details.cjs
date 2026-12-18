const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { localDate, addLocalDays } = require('../apps/api/dist/dashboard/booking');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), emails = ['owner', 'foreign'].map(role => `single-details-${role}-${run}@example.test`), accounts = [];
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const result = await request(...args); assert.ok(result.status < 300, JSON.stringify(result)); return result.data; }
function updatePayload(job, changes) { return { clientId: job.clientId, offerId: job.offerId, employeeId: job.employeeId, date: job.date, startMinute: job.startMinute, durationMinutes: job.durationMinutes, priceMinor: job.priceMinor, notes: job.notes, status: job.status, revision: job.revision, ...changes }; }
(async () => {
  await db.connect(); let browser, page;
  try {
    const owner = await ok('/auth/register', null, { email: emails[0], password: `Single order ${run}` });
    const foreign = await ok('/auth/register', null, { email: emails[1], password: `Single order ${run}` });
    for (const user of [owner, foreign]) accounts.push((await ok('/provider/account', user.token, { name: 'Test zapisu zamówienia' })).account.id);
    const employee = await ok('/provider/employees', owner.token, { name: 'Pracownik testu zapisu', email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' })) });
    const client = await ok('/provider/clients', owner.token, { name: 'Klient zapisu', email: '', phone: '', street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', notes: '' });
    const configuration = { ...defaultOfferConfiguration(), ratePerSquareMeterMinor: 300, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }] };
    configuration.addOns = configuration.addOns.map(row => row.id === 'windows' ? { ...row, priceMinor: 3000 } : row);
    const offerBody = { title: 'Sprzątanie testu zapisu', category: 'homes', description: 'Test szczegółów', priceMinor: 15000, durationMinutes: 60, status: 'draft', configuration };
    const offer = await ok('/provider/services', owner.token, offerBody), date = addLocalDays(localDate(new Date()), 3);
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://localhost:3001/orders');
    await page.getByRole('button', { name: /Dodaj zlecenie/ }).first().click();
    await page.getByRole('button', { name: 'Zamówienie jednosesyjne', exact: true }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Klient', { exact: true }).selectOption(client.id);
    await form.getByLabel('Usługa', { exact: true }).selectOption(offer.id);
    await form.getByLabel('Powierzchnia w m²').fill('80');
    await form.getByLabel('Data zamówienia').fill(date);
    await form.getByRole('button', { name: 'Dodaj pracownika', exact: false }).click();
    await form.getByLabel('Przypisany pracownik').locator(`option[value="${employee.id}"]:not([disabled])`).waitFor({ state: 'attached' });
    await form.getByLabel('Przypisany pracownik').selectOption(employee.id);
    await form.getByRole('button', { name: 'Dalej', exact: true }).click();
    await form.getByRole('button', { name: 'Dodaj', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Dodaj usługę dodatkową' });
    await picker.getByRole('button', { name: 'Wybierz: Mycie okien', exact: true }).click();
    await picker.getByRole('button', { name: 'Zwiększ ilość: Mycie okien', exact: true }).click();
    await picker.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await form.getByLabel('Nazwa pozycji 1').fill('Taras'); await form.getByLabel('Ilość pozycji 1', { exact: true }).fill('3'); await form.getByLabel('Cena jednostkowa pozycji 1').fill('12,50');
    await form.getByRole('button', { name: 'Dalej', exact: true }).click();
    assert.match(await form.locator('.single-summary-prices').innerText(), /240 zł/);
    for (let index = 0; index < 10; index++) await form.getByRole('button', { name: 'Zwiększ rabat', exact: true }).click();
    assert.match(await form.locator('.single-summary-total').innerText(), /303,75/);
    await form.getByRole('button', { name: 'Dodaj dane do Faktury', exact: true }).click();
    await form.getByLabel('Nazwa firmy', { exact: true }).fill('Firma Klienta'); await form.getByLabel('NIP', { exact: true }).fill('1234567890'); await form.getByLabel('Adres firmy', { exact: true }).fill('Firmowa 1, Warszawa');
    // A concurrent catalogue edit must require another review, keeping form data.
    await db.query('UPDATE provider_offers SET revision=revision+1 WHERE id=$1', [offer.id]);
    const rejected = page.waitForResponse(res => res.url().endsWith('/api/provider/jobs') && res.request().method() === 'POST');
    await form.getByRole('button', { name: 'Dodaj zamówienie', exact: true }).click(); assert.equal((await rejected).status(), 409);
    await form.getByLabel('Powierzchnia w m²').waitFor(); assert.equal(await form.getByLabel('Powierzchnia w m²').inputValue(), '80');
    await form.getByRole('button', { name: 'Dalej', exact: true }).click(); await form.getByRole('button', { name: 'Dalej', exact: true }).click();
    assert.equal(await form.getByLabel('Nazwa firmy', { exact: true }).inputValue(), 'Firma Klienta');
    const response = page.waitForResponse(res => res.url().endsWith('/api/provider/jobs') && res.request().method() === 'POST');
    await form.getByRole('button', { name: 'Dodaj zamówienie', exact: true }).click(); const savedResponse = await response;
    assert.equal(savedResponse.status(), 201, await savedResponse.text()); const created = await savedResponse.json();
    assert.equal(created.priceMinor, 30375); assert.equal(created.employeeId, employee.id); assert.equal(created.notes, '');
    assert.equal(created.orderDetails.areaSquareMeters, 80); assert.equal(created.orderDetails.pricing.discountMinor, 3375); assert.equal(created.invoice.companyName, 'Firma Klienta');
    assert.deepEqual(created.addOns.map(row => [row.label, row.quantity]), [['Mycie okien', 2], ['Taras', 3]]);
    const stored = (await db.query('SELECT order_details FROM provider_jobs WHERE id=$1', [created.id])).rows[0].order_details;
    assert.deepEqual(stored, created.orderDetails);
    const migration = fs.readFileSync('apps/api/src/database/migrations/20261124-manual-order-details.sql', 'utf8'); await db.query(migration); await db.query(migration);
    assert.deepEqual((await db.query('SELECT order_details FROM provider_jobs WHERE id=$1', [created.id])).rows[0].order_details, stored);
    async function open(id) { await page.goto(`http://localhost:3001/orders/${id}/edit`); await page.getByRole('dialog', { name: /Szczegóły zamówienia/ }).waitFor(); }
    await open(created.id); assert.match(await page.locator('.order-details-meta').first().innerText(), /80 m²/);
    await page.getByRole('tab', { name: /Usługi dodatkowe/ }).click(); assert.match(await page.locator('#order-content').innerText(), /Mycie okien[\s\S]*2 szt\.[\s\S]*Taras[\s\S]*3 szt\./);
    await page.getByRole('tab', { name: 'Szczegóły', exact: true }).click(); await page.locator('.order-details-service').click();
    assert.match(await page.locator('.order-details-panel').innerText(), /Rabat \(10%\)/);
    await page.getByRole('button', { name: 'Uwagi klienta', exact: false }).click(); assert.match(await page.locator('.order-details-panel').innerText(), /Firma Klienta, NIP 1234567890/);
    // Current prices must not rewrite previously agreed order values.
    await ok(`/provider/services/${offer.id}`, owner.token, { ...offerBody, configuration: { ...configuration, ratePerSquareMeterMinor: 9000, addOns: [] }, revision: 2 }, 'PUT');
    await page.getByRole('button', { name: 'Notatki i zdjęcia', exact: false }).click(); await page.getByLabel('Notatka do zamówienia').fill('Nowa notatka po zapisie');
    const noteUpdated = page.waitForResponse(res => res.url().endsWith(`/api/provider/jobs/${created.id}`) && res.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Zapisz notatkę', exact: true }).click(); assert.equal((await noteUpdated).status(), 200);
    let fresh = await ok(`/provider/jobs/${created.id}`, owner.token); assert.deepEqual(fresh.orderDetails, stored); assert.equal(fresh.notes, 'Nowa notatka po zapisie');
    fresh = await ok(`/provider/jobs/${created.id}`, owner.token, updatePayload(fresh, { date: addLocalDays(date, 1) }), 'PUT'); assert.deepEqual(fresh.orderDetails, stored);
    assert.equal((await request(`/provider/jobs/${created.id}`, owner.token, updatePayload(created, { notes: 'Nieaktualna zmiana' }), 'PUT')).status, 409);
    await open(created.id); await page.locator('.order-details-service').click(); await page.getByRole('button', { name: 'Edytuj zamówienie', exact: true }).click();
    await page.getByLabel('Kwota zlecenia (zł)', { exact: true }).fill('300,00'); await page.getByRole('button', { name: 'Zapisz zlecenie', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' }); fresh = await ok(`/provider/jobs/${created.id}`, owner.token);
    assert.equal(fresh.priceMinor, 30000); assert.deepEqual(fresh.orderDetails, stored); assert.ok(fresh.summary.lines.some(row => row.id === 'adjustment'));
    await open(created.id); await page.reload(); assert.match(await page.locator('.order-details-meta').first().innerText(), /80 m²/);
    await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); assert.match(await page.locator('.order-details-meta').first().innerText(), /80 m²/);
    assert.equal((await request(`/provider/jobs/${created.id}`, foreign.token)).status, 404);
    assert.equal((await request(`/provider/jobs/${created.id}`, foreign.token, updatePayload(fresh, { notes: 'Obca zmiana' }), 'PUT')).status, 404);
    // Recover the old form's notes, then preserve recovered data when replacing them.
    const legacyNotes = 'Powierzchnia: 80 m².\nMycie okien: 1 szt. (30,00 zł).';
    const old = await ok('/provider/jobs', owner.token, { clientId: client.id, offerId: offer.id, employeeId: employee.id, date: addLocalDays(date, 2), startMinute: 540, durationMinutes: 60, priceMinor: 18000, notes: legacyNotes, status: 'scheduled' });
    await open(old.id); assert.match(await page.locator('.order-details-meta').first().innerText(), /80 m²/);
    await page.getByRole('tab', { name: /Usługi dodatkowe/ }).click(); assert.match(await page.locator('#order-content').innerText(), /Mycie okien[\s\S]*1 szt\./);
    await page.getByRole('button', { name: 'Notatki i zdjęcia', exact: false }).click(); await page.getByLabel('Notatka do zamówienia').fill('Zastąpiona stara notatka');
    const legacyUpdated = page.waitForResponse(res => res.url().endsWith(`/api/provider/jobs/${old.id}`) && res.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Zapisz notatkę', exact: true }).click(); assert.equal((await legacyUpdated).status(), 200);
    const restored = await ok(`/provider/jobs/${old.id}`, owner.token); assert.equal(restored.priceMinor, 18000); assert.equal(restored.orderDetails.areaSquareMeters, 80); assert.equal(restored.addOns[0].quantity, 1);
    assert.ok((await db.query('SELECT order_details FROM provider_jobs WHERE id=$1', [old.id])).rows[0].order_details);
    assert.deepEqual(errors, []);
    console.log('PASS: real single-order UI save with assigned staff, area pricing, extras/custom positions, discount/invoice, stale offer review, reload, note/price/date edits, immutable snapshots, legacy recovery, ownership, desktop/mobile and repeatable migration.');
  } catch (error) {
    if (page) { await page.screenshot({ path: 'tmp/manual-order-details-failure.png' }).catch(() => {}); fs.writeFileSync('tmp/manual-order-details-failure.txt', await page.locator('body').innerText().catch(() => '')); }
    throw error;
  } finally {
    if (browser) await browser.close();
    for (const id of accounts) { await db.query('DELETE FROM provider_jobs WHERE account_id=$1', [id]); await db.query('DELETE FROM provider_accounts WHERE id=$1', [id]); }
    await db.query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
