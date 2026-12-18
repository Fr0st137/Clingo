const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { localDate, addLocalDays } = require('../apps/api/dist/dashboard/booking');
const { ProviderAccountEntity } = require('../apps/api/dist/provider/provider.entity');
const { OrderEntity } = require('../apps/api/dist/dashboard/order.entity');
const { ensureBookingClient } = require('../apps/api/dist/provider/provider-booking-client');
const { clientSource, backfillBookingClients } = require('./migrate-provider-booking-clients.cjs');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), emails = ['owner', 'other', 'a', 'b', 'c'].map(role => `client-bridge-${role}-${run}@example.test`), accounts = [], profiles = [];
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(25000) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const r = await request(...args); assert.ok(r.status < 300, JSON.stringify(r)); return r.data; }
const edit = (client, changes) => ({ name: client.name, email: client.email, phone: client.phone, street: client.street, postalCode: client.postalCode, city: client.city, notes: client.notes, revision: client.revision, ...changes });
(async () => {
  await db.connect(); let browser, page, source;
  try {
    const users = []; for (const email of emails) users.push(await ok('/auth/register', null, { email, password: `Client bridge ${run}` }));
    const [owner, other, a, b, c] = users, offers = [];
    for (const user of [owner, other]) {
      accounts.push((await ok('/provider/account', user.token, { name: 'Firma testu klientów' })).account.id);
      for (let index = 0; index < 2; index++) await ok('/provider/employees', user.token, { name: `Osoba ${index}`, email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '20:00' })) });
      await ok('/provider/settings/location', user.token, { street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', radiusKm: 25, revision: 1 }, 'PUT');
      const input = { title: 'Usługa kartoteki', category: 'homes', description: 'Test powiązań klientów.', priceMinor: 15000, durationMinutes: 60, status: 'draft', configuration: { ...defaultOfferConfiguration(), requiresClientPhotos: false, standardsAccepted: true, bufferEnabled: false, durationPer100SquareMetersMinutes: 60, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }] } };
      const draft = await ok('/provider/services', user.token, input); const offer = await ok(`/provider/services/${draft.id}`, user.token, { ...input, revision: draft.revision, status: 'published' }, 'PUT'); offers.push(offer); profiles.push(offer.publicProfileId);
    }
    let manualB = await ok('/provider/clients', owner.token, { name: 'Zachowany kontakt B', email: emails[3], phone: '600700800', street: 'Ręczna 7', postalCode: '00-001', city: 'Warszawa', notes: 'Własne ważne notatki' });
    browser = await chromium.launch({ channel: 'chrome', headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:3001/clients'); await page.locator('.client-row').waitFor();
    const future = addLocalDays(localDate(new Date()), 1), selection = { providerId: profiles[0], pricingId: 'area-100', frequencyId: 'once', addOns: [] };
    const quote = await ok('/dashboard/booking/quote', null, selection), availability = await ok('/dashboard/booking/availability', null, { ...selection, month: future.slice(0, 7) });
    const slots = []; for (const slot of availability.days.filter(day => day.date >= future).flatMap(day => day.slots)) if (!slots.length || Date.parse(slot.startsAt) >= Date.parse(slots.at(-1).endsAt)) { slots.push(slot); if (slots.length === 6) break; } assert.equal(slots.length, 6);
    const booking = (index, name, changes = {}) => ({ ...selection, startsAt: slots[index].startsAt, address: 'Testowa 1, Warszawa', contactName: name, contactPhone: '500600700', notes: 'Uwagi pojedynczej rezerwacji', accessMethod: 'someone-present', expectedTotal: quote.totalValue, requestId: randomUUID(), ...changes });
    const firstA = booking(0, 'Automatyczny klient A'), secondA = booking(1, 'Automatyczny klient A');
    const [orderA, orderA2] = await Promise.all([ok('/dashboard/orders', a.token, firstA), ok('/dashboard/orders', a.token, secondA)]);
    let clients = await ok('/provider/clients', owner.token), clientA = clients.find(row => row.email === emails[2]); assert.ok(clientA); assert.equal(clients.length, 2); assert.equal(clientA.notes, '');
    assert.equal((await ok('/dashboard/orders', a.token, firstA)).id, orderA.id); assert.equal((await ok('/provider/clients', owner.token)).length, 2);
    const orderIdsA = [orderA.id, orderA2.id]; const jobsA = (await ok('/provider/jobs', owner.token)).filter(row => orderIdsA.includes(row.bookingId)); assert.ok(jobsA.every(row => row.clientId === clientA.id));
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.getByRole('button', { name: 'Automatyczny klient A', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Automatyczny klient A', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.client-order-list li').length === 2); assert.match(await page.locator('.client-statistics').innerText(), /Zamówienia\s*2/); await page.locator('.clingo-client-badge').waitFor();
    assert.equal((await request('/provider/clients', owner.token, { name: 'Duplikat', email: emails[2].toUpperCase(), phone: '', street: '', postalCode: '', city: '', notes: '' })).status, 400);
    assert.equal((await request('/dashboard/orders', c.token, booking(4, 'Klient C', { expectedTotal: quote.totalValue + 1 }))).status, 409);
    assert.ok(!(await ok('/provider/clients', owner.token)).some(row => row.email === emails[4]));
    const orderB = await ok('/dashboard/orders', b.token, booking(2, 'Kontakt z rezerwacji B')); let savedB = await ok(`/provider/clients/${manualB.id}`, owner.token);
    assert.equal(savedB.name, manualB.name); assert.equal(savedB.notes, manualB.notes); assert.equal(savedB.street, manualB.street); assert.equal(savedB.phone, manualB.phone); assert.equal(savedB.revision, 2);
    savedB = await ok(`/provider/clients/${manualB.id}`, owner.token, edit(savedB, { email: 'changed-contact@example.test', phone: '700800900', notes: 'Nowe własne notatki' }), 'PUT');
    const orderB2 = await ok('/dashboard/orders', b.token, booking(3, 'Inna osoba kontaktowa B'));
    assert.deepEqual(await ok(`/provider/clients/${manualB.id}`, owner.token), savedB); assert.equal((await ok('/provider/clients', owner.token)).length, 2);
    const multiSelection = { ...selection, pricingId: 'area-1500' }, multiDate = addLocalDays(future, 3), multiQuote = await ok('/dashboard/booking/quote', null, multiSelection);
    const multiAvailable = await ok('/dashboard/booking/multi-availability', null, { ...multiSelection, month: multiDate.slice(0, 7) });
    const start = multiAvailable.days.filter(day => day.date >= multiDate).flatMap(day => day.slots)[0]; assert.ok(start);
    const plan = await ok('/dashboard/booking/multi-schedule', null, { ...multiSelection, startsAt: start.startsAt });
    const multi = await ok('/dashboard/orders', b.token, { ...booking(3, 'Projekt klienta B'), ...multiSelection, sessions: plan.sessions, startsAt: undefined, expectedTotal: multiQuote.totalValue });
    const bOrders = [orderB.id, orderB2.id, multi.id], bJobs = (await ok('/provider/jobs', owner.token)).filter(row => bOrders.includes(row.bookingId)); assert.ok(bJobs.length >= 4); assert.ok(bJobs.every(row => row.clientId === manualB.id));
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.getByRole('button', { name: manualB.name, exact: true }).click();
    await page.waitForFunction(count => document.querySelectorAll('.client-order-list li').length === count, bJobs.length); assert.match(await page.locator('.client-statistics').innerText(), /Zamówienia\s*3/); assert.match(await page.locator('.client-contact-row').innerText(), /changed-contact@example.test/);
    let alias = await ok('/provider/clients', owner.token, { name: 'Osobny kontakt z tym samym e-mailem', email: 'another-contact@example.test', phone: '', street: '', postalCode: '', city: '', notes: '' });
    alias = await ok(`/provider/clients/${alias.id}`, owner.token, edit(alias, { email: emails[2] }), 'PUT');
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.getByRole('button', { name: alias.name, exact: true }).click(); await page.getByRole('tab', { name: 'Nadchodzące (0)', exact: true }).waitFor(); assert.equal(await page.locator('.clingo-client-badge').count(), 0);
    const otherOrder = await ok('/dashboard/orders', a.token, { ...booking(0, 'Automatyczny klient A'), providerId: profiles[1] });
    const otherClients = await ok('/provider/clients', other.token); assert.equal(otherClients.length, 1); assert.notEqual(otherClients[0].id, clientA.id); assert.equal((await request(`/provider/clients/${clientA.id}`, other.token)).status, 404);
    assert.ok((await ok('/provider/jobs', other.token)).filter(row => row.bookingId === otherOrder.id).every(row => row.clientId === otherClients[0].id));
    // Restore an old unlinked order and an absent old card, then repair only this test account.
    const orderC = await ok('/dashboard/orders', c.token, booking(4, 'Odzyskany klient C')), clientC = (await ok('/provider/clients', owner.token)).find(row => row.email === emails[4]); assert.ok(clientC);
    const before = (await db.query('SELECT id,revision,status,"startsAt" AS starts_at,"endsAt" AS ends_at,summary,selected_options FROM orders WHERE id=ANY($1::uuid[]) ORDER BY id', [[orderB.id, orderC.id]])).rows;
    for (const row of before) { const options = JSON.parse(row.selected_options); delete options.providerClientId; await db.query('UPDATE orders SET selected_options=$2 WHERE id=$1', [row.id, JSON.stringify(options)]); }
    await db.query('DELETE FROM provider_clients WHERE id=$1 AND account_id=$2', [clientC.id, accounts[0]]);
    source = await clientSource().initialize(); const repaired = await backfillBookingClients(source, [accounts[0]]); assert.equal(repaired.linkedOrders, 2); assert.equal(repaired.createdClients, 1);
    const repeated = await backfillBookingClients(source, [accounts[0]]); assert.equal(repeated.linkedOrders, 0); assert.equal(repeated.createdClients, 0);
    const schema = fs.readFileSync('apps/api/src/database/migrations/20261125-provider-booking-clients.sql', 'utf8'); await source.query(schema); await source.query(schema);
    const after = (await db.query('SELECT id,revision,status,"startsAt" AS starts_at,"endsAt" AS ends_at,summary,selected_options FROM orders WHERE id=ANY($1::uuid[]) ORDER BY id', [[orderB.id, orderC.id]])).rows;
    for (let index = 0; index < before.length; index++) { const oldOptions = JSON.parse(before[index].selected_options), currentOptions = JSON.parse(after[index].selected_options); assert.ok(currentOptions.providerClientId); delete oldOptions.providerClientId; delete currentOptions.providerClientId; assert.deepEqual(currentOptions, oldOptions); for (const key of ['revision', 'status', 'starts_at', 'ends_at', 'summary']) assert.deepEqual(after[index][key], before[index][key]); }
    assert.deepEqual(await ok(`/provider/clients/${manualB.id}`, owner.token), savedB); assert.deepEqual(await ok('/provider/clients', other.token), otherClients);
    const rollbackEmail = `rollback-${run}@example.test`;
    await assert.rejects(() => source.transaction(async manager => {
      await manager.findOne(ProviderAccountEntity, { where: { id: accounts[0] }, lock: { mode: 'pessimistic_write' } });
      await ensureBookingClient(manager, accounts[0], { userEmail: rollbackEmail, selectedOptions: { contactName: 'Test rollback' } });
      await manager.insert(OrderEntity, { provider: null, status: 'Test', mode: 'Test', serviceType: 'Test', address: 'Test', userEmail: rollbackEmail });
    }), error => error.driverError?.code === '23502');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM provider_clients WHERE account_id=$1 AND platform_email=$2', [accounts[0], rollbackEmail])).rows[0].n, 0);
    await ok(`/dashboard/orders/${orderA.id}/cancel`, a.token, undefined, 'PATCH');
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.getByRole('button', { name: clientA.name, exact: true }).click();
    await page.getByRole('tab', { name: 'Zakończone (1)', exact: true }).waitFor(); await page.getByRole('tab', { name: 'Zakończone (1)', exact: true }).click(); assert.match(await page.locator('.client-order-list').innerText(), /Odwołane/);
    await page.locator('.client-order-item').click(); await page.getByRole('dialog', { name: /Szczegóły zamówienia/ }).waitFor(); assert.match(await page.locator('.order-details-status').innerText(), /Odwołane/);
    await db.query("UPDATE provider_memberships SET role='employee' WHERE account_id=$1", [accounts[0]]); assert.equal((await request('/provider/clients', owner.token)).status, 403); assert.equal((await request(`/provider/clients/${manualB.id}`, owner.token)).status, 403); await db.query("UPDATE provider_memberships SET role='owner' WHERE account_id=$1", [accounts[0]]);
    assert.deepEqual(errors, []);
    fs.writeFileSync('tmp/provider-booking-clients-integration.json', JSON.stringify({ status: 'PASS', checks: ['atomic booking/client link', 'parallel bookings and same-request retry create one contact', 'manual contact adoption preserves notes, address and phone', 'edited email retains both single and multi-session histories', 'linked records do not copy history to another matching email', 'live client list and badge, statistics and cancelled-order details', 'separate provider accounts and management roles', 'scoped backfill, repeatable schema/data migration, unchanged order snapshots', 'database rollback leaves no orphan client'], repaired }, null, 2));
    console.log('PASS: real API/PostgreSQL/Chrome client import, deduplication/concurrency, stable history after email edits, manual and multi-session bookings, live UI without layout changes, scoped historical repair, rollback and account/role isolation.');
  } catch (error) {
    if (page) { await page.screenshot({ path: 'tmp/provider-booking-clients-failure.png' }).catch(() => {}); fs.writeFileSync('tmp/provider-booking-clients-failure.txt', await page.locator('body').innerText().catch(() => '')); } throw error;
  } finally {
    if (browser) await browser.close(); if (source) await source.destroy();
    await db.query('DELETE FROM orders WHERE provider_id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_jobs WHERE account_id=ANY($1::uuid[])', [accounts]);
    await db.query('DELETE FROM board_listings WHERE id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_profiles WHERE id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_accounts WHERE id=ANY($1::uuid[])', [accounts]); await db.query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
