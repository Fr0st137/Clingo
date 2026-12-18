const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { localDate, addLocalDays, warsawDate } = require('../apps/api/dist/dashboard/booking');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), emails = ['owner', 'customer', 'foreign'].map(role => `analytics-team-${role}-${run}@example.test`), accounts = [], profiles = [];
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(25000) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const r = await request(...args); assert.ok(r.status < 300, JSON.stringify(r)); return r.data; }
(async () => {
  await db.connect(); let browser, page;
  try {
    const users = []; for (const email of emails) users.push(await ok('/auth/register', null, { email, password: `Analytics team ${run}` }));
    const [owner, customer, foreign] = users;
    for (const user of [owner, foreign]) accounts.push((await ok('/provider/account', user.token, { name: 'Firma analizy ekipy' })).account.id);
    const crew = [];
    for (const name of ['Anna analizy', 'Barbara analizy', 'Celina historyczna']) crew.push(await ok('/provider/employees', owner.token, { name, email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '16:00' })) }));
    await ok('/provider/settings/location', owner.token, { street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', radiusKm: 25, revision: 1 }, 'PUT');
    const input = { title: 'Usługa analizy ekipy', category: 'homes', description: 'Odrębny test A42.', priceMinor: 15000, durationMinutes: 60, status: 'draft', configuration: { ...defaultOfferConfiguration(), requiresClientPhotos: false, standardsAccepted: true, bufferEnabled: false, ratePerSquareMeterMinor: 300, durationPer100SquareMetersMinutes: 120, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 2 }] } };
    const draft = await ok('/provider/services', owner.token, input), offer = await ok(`/provider/services/${draft.id}`, owner.token, { ...input, status: 'published', revision: draft.revision }, 'PUT'); profiles.push(offer.publicProfileId);
    const today = localDate(new Date()), current = addLocalDays(today, -1), previous = addLocalDays(today, -2), future = addLocalDays(today, 1);
    const selection = { providerId: offer.publicProfileId, pricingId: 'area-100', frequencyId: 'once', addOns: [] }, quote = await ok('/dashboard/booking/quote', null, selection);
    assert.equal(quote.durationMinutes, 60); assert.equal(quote.estimatedWorkers, 2);
    const availability = await ok('/dashboard/booking/availability', null, { ...selection, month: future.slice(0, 7) });
    const slots = []; for (const slot of availability.days.filter(day => day.date >= future).flatMap(day => day.slots)) if (!slots.length || Date.parse(slot.startsAt) >= Date.parse(slots.at(-1).endsAt)) { slots.push(slot); if (slots.length === 5) break; } assert.equal(slots.length, 5);
    const orders = [];
    for (let index = 0; index < 5; index++) {
      const order = await ok('/dashboard/orders', customer.token, { ...selection, startsAt: slots[index].startsAt, address: 'Testowa 1, Warszawa', contactName: 'Klient analiz', contactPhone: '500600700', accessMethod: 'someone-present', notes: '', expectedTotal: quote.totalValue, requestId: randomUUID() });
      const assigned = await ok(`/provider/bookings/${order.id}/staffing`, owner.token, { revision: order.revision, employeeIds: [crew[0].id, crew[index === 4 ? 2 : 1].id] }, 'PUT');
      const date = index === 1 ? previous : current, hour = index === 1 ? 8 : index === 4 ? 14 : 8 + index;
      // Only the disposable test order is moved into a historical period. Status
      // transitions still go through the real provider API.
      await db.query('UPDATE orders SET "startsAt"=$2,"endsAt"=$3 WHERE id=$1', [order.id, warsawDate(date, `${String(hour).padStart(2, '0')}:00`), warsawDate(date, `${String(hour + 1).padStart(2, '0')}:00`)]);
      if (index !== 2) await ok(`/provider/bookings/${order.id}`, owner.token, { revision: assigned[0].revision, status: index === 3 ? 'cancelled' : 'completed' }, 'PUT');
      orders.push(order.id);
    }
    const client = (await ok('/provider/clients', owner.token))[0];
    const manualBody = { clientId: client.id, offerId: offer.id, employeeId: null, date: current, startMinute: 720, durationMinutes: 60, priceMinor: 5000, address: 'Testowa 2, Warszawa', notes: 'Bez przypisania', status: 'scheduled' };
    const manual = await ok('/provider/jobs', owner.token, manualBody); await ok(`/provider/jobs/${manual.id}`, owner.token, { ...manualBody, status: 'completed', revision: manual.revision }, 'PUT');
    await ok(`/provider/employees/${crew[2].id}`, owner.token, { revision: crew[2].revision }, 'DELETE');
    const b = crew[1]; await ok(`/provider/employees/${b.id}`, owner.token, { name: 'Barbara po zmianie', email: b.email, phone: b.phone, showInCalendar: b.showInCalendar, services: b.services, schedule: b.schedule, revision: b.revision }, 'PUT');
    const jobs = await ok('/provider/jobs', owner.token), historical = jobs.find(row => row.bookingId === orders[4]);
    assert.ok(historical.employees.some(row => row.id === crew[2].id)); assert.ok(!(await ok('/provider/employees', owner.token)).some(row => row.id === crew[2].id));
    browser = await chromium.launch({ channel: 'chrome', headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:3001/analytics'); await page.getByRole('heading', { name: 'Analizy i podsumowania', exact: true }).waitFor();
    await page.getByLabel('Okres', { exact: true }).selectOption('custom'); await page.getByLabel('Od', { exact: true }).fill(current); await page.getByLabel('Do', { exact: true }).fill(current);
    const kpi = index => page.locator('.analytics-kpi').nth(index).locator('strong').first();
    await page.waitForFunction(() => document.querySelector('.analytics-kpi strong')?.textContent.includes('650,00'));
    assert.equal(await kpi(1).innerText(), '3');
    const entries = page.locator('.employee-rank-row.rank-entry'); assert.equal(await entries.count(), 4);
    assert.match(await page.getByLabel('Pracownik', { exact: true }).locator(`option[value="${b.id}"]`).innerText(), /Barbara po zmianie/);
    assert.equal(await page.getByLabel('Pracownik', { exact: true }).locator(`option[value="${crew[2].id}"]`).count(), 1);
    // The second member must receive the actual jobs, its own ranking and usage.
    await page.getByLabel('Pracownik', { exact: true }).selectOption(b.id);
    await page.waitForFunction(() => document.querySelector('.analytics-kpi strong')?.textContent.includes('300,00'));
    assert.equal(await kpi(1).innerText(), '1'); assert.equal(await kpi(3).innerText(), '25%');
    assert.equal(await entries.count(), 1); assert.match(await entries.innerText(), /Barbara po zmianie[\s\S]*300,00[\s\S]*25%[\s\S]*1[\s\S]*1 h/);
    assert.match(await page.locator('.analytics-kpi').first().innerText(), /0%/);
    await page.getByRole('button', { name: 'Wykonane 1', exact: true }).click(); await page.getByRole('heading', { name: 'Zamówienia w zestawieniu (1)', exact: true }).waitFor();
    const row = page.locator('.analytics-details-modal tbody tr'); assert.equal(await row.count(), 1); assert.match(await row.innerText(), /Anna analizy, Barbara analizy/);
    const detailUrl = new URL(await row.locator('a').getAttribute('href'), 'http://localhost'); assert.equal(detailUrl.searchParams.get('booking'), orders[0]);
    const downloadEvent = page.waitForEvent('download'); await page.getByRole('button', { name: 'Pobierz CSV', exact: true }).click(); const download = await downloadEvent;
    const csv = fs.readFileSync(await download.path(), 'utf8'); assert.match(csv, /Anna analizy, Barbara analizy/); assert.doesNotMatch(csv, /Celina historyczna/); assert.equal(csv.trimEnd().split('\r\n').length, 2);
    await page.keyboard.press('Escape');
    await page.getByLabel('Pracownik', { exact: true }).selectOption(crew[2].id);
    await page.waitForFunction(() => document.querySelectorAll('.employee-rank-row.rank-entry').length === 1 && document.querySelector('.employee-rank-row.rank-entry')?.textContent.includes('Celina historyczna'));
    assert.match(await kpi(0).innerText(), /300,00/); assert.equal(await kpi(1).innerText(), '1'); assert.equal(await kpi(3).innerText(), '—');
    await page.getByLabel('Pracownik', { exact: true }).selectOption('unassigned'); assert.match(await kpi(0).innerText(), /50,00/); assert.equal(await kpi(1).innerText(), '1');
    await page.getByLabel('Pracownik', { exact: true }).selectOption(''); assert.match(await kpi(0).innerText(), /650,00/); assert.equal(await kpi(1).innerText(), '3');
    await page.getByLabel('Pracownik', { exact: true }).selectOption(b.id); await page.setViewportSize({ width: 390, height: 844 });
    assert.match(await kpi(0).innerText(), /300,00/); assert.equal(await entries.count(), 1); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const foreignContext = await browser.newContext(); await foreignContext.addCookies([{ name: 'clingo-provider-session', value: foreign.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const foreignPage = await foreignContext.newPage(); await foreignPage.goto('http://localhost:3001/analytics'); await foreignPage.getByText('Brak zamówień dla wybranych filtrów.', { exact: false }).waitFor(); assert.equal(await foreignPage.getByLabel('Pracownik', { exact: true }).locator(`option[value="${b.id}"]`).count(), 0);
    assert.deepEqual(errors, []);
    fs.writeFileSync('tmp/provider-analytics-team-integration.json', JSON.stringify({ status: 'PASS', checks: ['real API crew assignments and completed/cancelled/scheduled snapshots', 'second member filter, ranking and usage', 'comparison with previous period', 'company totals counted once', 'current roster names and removed secondary-member history', 'unassigned work', 'details/CSV retain all crew and one order row', 'correct detail link', 'desktop/mobile and account isolation'], companyValueMinor: 65000, secondaryValueMinor: 30000, secondaryUtilization: 25 }, null, 2));
    console.log('PASS: real API/PostgreSQL/Chrome multi-worker analytics, secondary/deleted-member filters and rankings, previous-period comparison, schedule utilization, unique company totals, details/CSV, desktop/mobile and account isolation.');
  } catch (error) {
    if (page) { await page.screenshot({ path: 'tmp/provider-analytics-team-failure.png' }).catch(() => {}); fs.writeFileSync('tmp/provider-analytics-team-failure.txt', await page.locator('body').innerText().catch(() => '')); } throw error;
  } finally {
    if (browser) await browser.close();
    await db.query('DELETE FROM orders WHERE provider_id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_jobs WHERE account_id=ANY($1::uuid[])', [accounts]);
    await db.query('DELETE FROM board_listings WHERE id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_profiles WHERE id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_accounts WHERE id=ANY($1::uuid[])', [accounts]); await db.query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
