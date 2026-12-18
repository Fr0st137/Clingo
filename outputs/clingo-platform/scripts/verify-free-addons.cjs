const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { localDate, addLocalDays } = require('../apps/api/dist/dashboard/booking');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), emails = ['owner', 'customer'].map(role => `free-addons-${role}-${run}@example.test`), accounts = [], profiles = [];
const evidence = { checks: [], errors: [] };
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(25000) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const result = await request(...args); assert.ok(result.status < 300, JSON.stringify(result)); return result.data; }
function extras(value) { return value.map(row => [row.id, row.quantity]).sort((a, b) => a[0].localeCompare(b[0])); }
function summary(value) { return { ...value, lines: [...value.lines].sort((a, b) => a.id.localeCompare(b.id)) }; }
function canonicalQuote(value) { return { ...value, addOns: [...value.addOns].sort((a, b) => a.id.localeCompare(b.id)), summary: summary(value.summary) }; }
(async () => {
  fs.mkdirSync('tmp', { recursive: true });
  await db.connect(); let browser;
  try {
    const owner = await ok('/auth/register', null, { email: emails[0], password: `Free addon ${run}` });
    const customer = await ok('/auth/register', null, { email: emails[1], password: `Free addon ${run}`, firstName: 'Test', lastName: 'Dodatków' });
    accounts.push((await ok('/provider/account', owner.token, { name: `Bezpłatne dodatki ${run}` })).account.id);
    const employee = await ok('/provider/employees', owner.token, { name: 'Pracownik bezpłatnych dodatków', email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '20:00' })) });
    const client = await ok('/provider/clients', owner.token, { name: 'Klient ręcznego zamówienia', email: '', phone: '', street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', notes: '' });
    await ok('/provider/settings/location', owner.token, { street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', radiusKm: 25, revision: 1 }, 'PUT');
    const configuration = { ...defaultOfferConfiguration(), ratePerSquareMeterMinor: 300, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }], standardsAccepted: true, requiresClientPhotos: false, bufferEnabled: false };
    configuration.addOns = configuration.addOns.filter(row => row.id === 'ironing');
    const offerBody = { title: `Oferta dodatków ${run}`, category: 'homes', description: 'Zakres testu bezpłatnych dodatków.', priceMinor: 30000, durationMinutes: 60, status: 'draft', configuration };
    const offer = await ok('/provider/services', owner.token, offerBody), publicId = `service-${offer.id}`; profiles.push(publicId);
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const providerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await providerContext.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const provider = await providerContext.newPage(); provider.setDefaultTimeout(25000);
    provider.on('pageerror', error => evidence.errors.push(error.message));
    await provider.goto(`http://localhost:3001/services/${offer.id}`, { waitUntil: 'networkidle' });
    await provider.getByLabel('Cena za Prasowanie', { exact: true }).fill('0');
    await provider.getByRole('button', { name: 'Dodaj usługę dodatkową', exact: true }).click();
    const modal = provider.getByRole('dialog', { name: 'Dodaj usługę dodatkową' });
    await modal.getByLabel('Wybierz usługę dodatkową', { exact: true }).selectOption('windows');
    await modal.getByLabel('Cena (zł)', { exact: true }).fill('-1');
    assert.ok(await modal.getByRole('button', { name: 'Dodaj', exact: true }).isDisabled());
    await modal.getByLabel('Cena (zł)', { exact: true }).fill('0,00');
    assert.ok(await modal.getByRole('button', { name: 'Dodaj', exact: true }).isEnabled());
    await modal.getByRole('button', { name: 'Dodaj', exact: true }).click();
    async function action(label) {
      const response = provider.waitForResponse(res => res.url().endsWith(`/api/provider/services/${offer.id}`) && res.request().method() === 'PUT');
      await provider.getByRole('button', { name: label, exact: true }).first().click();
      const saved = await response; assert.equal(saved.status(), 200, await saved.text()); return saved.json();
    }
    const draft = await action('Zapisz jako szkic'); assert.equal(draft.status, 'draft');
    assert.deepEqual(draft.configuration.addOns.map(row => row.priceMinor), [0, 0]);
    await provider.reload({ waitUntil: 'networkidle' });
    for (const title of ['Mycie okien', 'Prasowanie']) assert.equal(await provider.getByLabel(`Cena za ${title}`, { exact: true }).inputValue(), '0,00');
    const published = await action('Opublikuj'); assert.equal(published.status, 'published');
    evidence.checks.push('Existing price field and add-on modal accept 0 zł, save a draft, restore it and publish without changing the view.');
    console.log('PASS: configuration, draft reload and publication.');
    const profile = await ok(`/dashboard/provider-profiles/${publicId}`), board = (await ok('/dashboard/board')).listings.find(row => row.id === publicId);
    for (const value of [profile, board]) for (const id of ['windows', 'ironing']) assert.equal(value.addOns.find(row => row.id === id).priceValue, 0);
    const selection = { providerId: publicId, pricingId: 'area-100', frequencyId: 'once', addOns: [{ id: 'windows', quantity: 3 }, { id: 'ironing', quantity: 2 }] };
    const base = await ok('/dashboard/booking/quote', null, { ...selection, addOns: [] }), quote = await ok('/dashboard/booking/quote', null, selection);
    assert.equal(quote.totalValue, 300); assert.equal(quote.totalValue, base.totalValue); assert.equal(quote.durationMinutes, base.durationMinutes + 60);
    assert.deepEqual(extras(quote.addOns), [['ironing', 2], ['windows', 3]]);
    assert.ok(quote.summary.lines.filter(row => ['windows', 'ironing'].includes(row.id)).every(row => row.value === '0 zł'));
    const customerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await customerContext.addCookies([{ name: 'clingo-session', value: customer.token, url: 'http://localhost:3000', httpOnly: true }, { name: 'clingo-auth', value: '1', url: 'http://localhost:3000' }, { name: 'clingo-user-email', value: encodeURIComponent(emails[1]), url: 'http://localhost:3000' }]);
    const page = await customerContext.newPage(); page.setDefaultTimeout(25000); page.on('pageerror', error => evidence.errors.push(error.message));
    await page.goto(`http://localhost:3000/profil-ogloszeniowy/${publicId}?area=100&address=Warszawa&addons=windows:3,ironing:1`, { waitUntil: 'networkidle' });
    const total = () => page.getByText('Suma', { exact: true }).locator('..').getByText('300 zł', { exact: true }).waitFor();
    await total();
    await page.getByRole('button', { name: 'Zwiększ ilość: Prasowanie', exact: true }).click(); await total();
    await page.reload({ waitUntil: 'networkidle' }); await total();
    await page.getByLabel('Sposób udostępnienia lokalu', { exact: true }).selectOption('someone-present');
    const availabilityResponse = page.waitForResponse(res => res.url().includes('/api/booking/availability') && res.request().method() === 'POST');
    await page.getByRole('link', { name: 'Przejdź do zamówienia', exact: true }).click();
    const available = await (await availabilityResponse).json(); assert.deepEqual(canonicalQuote(available.quote), canonicalQuote(quote));
    const day = available.days.find(row => row.slots.length); assert.ok(day);
    const dayLabel = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' }).format(new Date(`${day.date}T12:00:00Z`));
    await page.getByRole('button', { name: `${dayLabel}, dostępny`, exact: true }).click();
    const slot = day.slots[0], hour = Number(slot.time.slice(0, 2));
    await page.getByRole('button', { name: hour < 12 ? 'Rano' : hour < 17 ? 'Południe' : 'Wieczór', exact: true }).click();
    await page.getByRole('button', { name: `Godzina ${slot.time}`, exact: true }).click();
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await page.getByRole('heading', { name: 'Dane kontaktowe', exact: true }).waitFor(); await total();
    await page.getByLabel('Imię i nazwisko', { exact: true }).fill('Klient bezpłatnych dodatków');
    await page.getByLabel('Numer telefonu', { exact: true }).fill('500600700');
    await page.getByLabel('Adres', { exact: true }).fill('Warszawa, Testowa 1');
    await page.getByRole('checkbox', { name: 'Potwierdzam dane i akceptuję warunki realizacji usługi.', exact: true }).check();
    const confirmationResponse = page.waitForResponse(res => res.url().includes('/api/booking/confirm') && res.request().method() === 'POST');
    await page.getByRole('button', { name: 'Potwierdź i zamów', exact: true }).click();
    const confirmed = await confirmationResponse; assert.ok(confirmed.ok(), await confirmed.text()); const order = await confirmed.json();
    assert.deepEqual(summary(order.summary), summary(quote.summary));
    const storedOrder = (await db.query('SELECT summary, selected_options FROM orders WHERE id=$1', [order.id])).rows[0];
    assert.deepEqual(extras(JSON.parse(storedOrder.selected_options).addOns), extras(selection.addOns));
    const booking = (await ok('/provider/jobs', owner.token)).find(row => row.bookingId === order.id); assert.ok(booking);
    assert.equal(booking.priceMinor, 30000); assert.equal(booking.durationMinutes, quote.durationMinutes); assert.deepEqual(extras(booking.addOns), extras(selection.addOns)); assert.deepEqual(summary(booking.summary), summary(quote.summary));
    evidence.checks.push('Public profile, reload, availability, checkout, database and provider booking retain both free additions and quantities; half-hour work still extends the reservation.');
    console.log('PASS: customer checkout and provider booking snapshot.');
    await provider.goto('http://localhost:3001/orders');
    await provider.getByRole('button', { name: /Dodaj zlecenie/ }).first().click();
    await provider.getByRole('button', { name: 'Zamówienie jednosesyjne', exact: true }).click();
    const form = provider.getByRole('dialog');
    await form.getByLabel('Klient', { exact: true }).selectOption(client.id); await form.getByLabel('Usługa', { exact: true }).selectOption(offer.id);
    await form.getByLabel('Powierzchnia w m²').fill('100'); await form.getByLabel('Data zamówienia').fill(addLocalDays(localDate(new Date()), 5));
    await form.getByRole('button', { name: 'Dodaj pracownika', exact: false }).click();
    await form.getByLabel('Przypisany pracownik').locator(`option[value="${employee.id}"]:not([disabled])`).waitFor({ state: 'attached' });
    await form.getByLabel('Przypisany pracownik').selectOption(employee.id); await form.getByRole('button', { name: 'Dalej', exact: true }).click();
    await form.getByRole('button', { name: 'Dodaj', exact: true }).click();
    const picker = provider.getByRole('dialog', { name: 'Dodaj usługę dodatkową' });
    for (const [title, quantity] of [['Mycie okien', 3], ['Prasowanie', 2]]) {
      await picker.getByRole('button', { name: `Wybierz: ${title}`, exact: true }).click();
      for (let index = 1; index < quantity; index++) await picker.getByRole('button', { name: `Zwiększ ilość: ${title}`, exact: true }).click();
    }
    await picker.getByRole('button', { name: 'Zapisz', exact: true }).click(); await form.getByRole('button', { name: 'Dalej', exact: true }).click();
    assert.match(await form.locator('.single-summary-total').innerText(), /300/);
    const manualResponse = provider.waitForResponse(res => res.url().endsWith('/api/provider/jobs') && res.request().method() === 'POST');
    await form.getByRole('button', { name: 'Dodaj zamówienie', exact: true }).click();
    const saved = await manualResponse; assert.equal(saved.status(), 201, await saved.text()); const manual = await saved.json();
    assert.equal(manual.priceMinor, 30000); assert.equal(manual.employeeId, employee.id);
    assert.deepEqual(extras(manual.addOns), extras(selection.addOns)); assert.ok(manual.orderDetails.pricing.extras.every(row => row.priceMinor === 0 && row.amount === 0));
    async function openManual() {
      await provider.goto(`http://localhost:3001/orders/${manual.id}/edit`); await provider.getByRole('dialog', { name: /Szczegóły zamówienia/ }).waitFor();
      await provider.getByRole('tab', { name: /Usługi dodatkowe/ }).click();
      const text = await provider.locator('#order-content').innerText(); assert.match(text, /Mycie okien[\s\S]*3 szt\./); assert.match(text, /Prasowanie[\s\S]*2/);
    }
    await openManual();
    evidence.checks.push('Manual order picker, save with assigned employee and reopened details retain selected free additions and the agreed price.');
    const before = await ok(`/provider/services/${offer.id}`, owner.token);
    const changes = { ...offerBody, status: 'published', revision: before.revision, configuration: { ...before.configuration, addOns: before.configuration.addOns.map(row => ({ ...row, priceMinor: 1000 })) } };
    assert.equal((await request(`/provider/services/${offer.id}`, owner.token, { ...changes, configuration: { ...changes.configuration, addOns: [{ ...changes.configuration.addOns[0], priceMinor: -1 }] } }, 'PUT')).status, 400);
    assert.equal((await request(`/provider/services/${offer.id}`, owner.token, { ...changes, priceMinor: 0 }, 'PUT')).status, 400);
    await ok(`/provider/services/${offer.id}`, owner.token, changes, 'PUT');
    assert.equal((await ok('/dashboard/booking/quote', null, selection)).totalValue, 350);
    const retained = await ok(`/provider/jobs/${manual.id}`, owner.token); assert.equal(retained.priceMinor, 30000); assert.deepEqual(retained.orderDetails, manual.orderDetails);
    const orderAfter = (await db.query('SELECT summary, selected_options FROM orders WHERE id=$1', [order.id])).rows[0]; assert.deepEqual(orderAfter, storedOrder);
    const bookingAfter = (await ok('/provider/jobs', owner.token)).find(row => row.bookingId === order.id); assert.deepEqual(bookingAfter.summary, booking.summary); assert.deepEqual(bookingAfter.addOns, booking.addOns);
    await provider.setViewportSize({ width: 390, height: 844 }); await openManual();
    evidence.checks.push('Later catalogue price changes affect new quotes only; saved manual and customer orders keep zero-cost snapshots, including mobile details. Negative addon and zero base prices remain rejected.');
    assert.deepEqual(evidence.errors, []); evidence.status = 'PASS';
    fs.writeFileSync('tmp/free-addons-integration.json', JSON.stringify(evidence, null, 2));
    console.log('PASS: zero-cost addon configuration, draft/reload/publication, public quote and checkout, duration/quantity persistence, manual order with staff, immutable snapshots and desktop/mobile details.');
  } catch (error) {
    if (browser) for (const [index, page] of browser.contexts().flatMap(context => context.pages()).entries()) {
      await page.screenshot({ path: `tmp/free-addons-failure-${index}.png` }).catch(() => {});
      fs.writeFileSync(`tmp/free-addons-failure-${index}.txt`, await page.locator('body').innerText().catch(() => ''));
    }
    fs.writeFileSync('tmp/free-addons-integration.json', JSON.stringify({ ...evidence, status: 'FAIL', failure: error.message }, null, 2)); throw error;
  } finally {
    if (browser) await browser.close();
    await db.query('DELETE FROM orders WHERE provider_id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_jobs WHERE account_id=ANY($1::uuid[])', [accounts]);
    await db.query('DELETE FROM board_listings WHERE id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_profiles WHERE id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_accounts WHERE id=ANY($1::uuid[])', [accounts]); await db.query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
