const assert = require('node:assert/strict'), fs = require('node:fs'), { randomUUID } = require('node:crypto'), { Client } = require('pg');
const { chromium } = require('C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { finishFixtureRegistration } = require('./test-registration.cjs');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { localDate, addLocalDays } = require('../apps/api/dist/dashboard/booking');
const db = new Client({ host: '127.0.0.1', port: 55432, user: 'clingo', password: 'clingo', database: 'clingo' });
const run = randomUUID(), emails = ['owner', 'customer', 'foreign'].map(role => `calendar-logic-${role}-${run}@example.test`), accounts = [], profiles = [];
async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://localhost:4000' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
  return { status: response.status, data: await finishFixtureRegistration(path, await response.json()) };
}
async function ok(...args) { const r = await request(...args); assert.ok(r.status < 300, JSON.stringify(r)); return r.data; }
const href = job => job.source === 'booking' ? '/orders?' + new URLSearchParams({ edit: job.id, booking: job.bookingId }) : `/orders/${job.id}/edit`;
const update = (job, changes) => ({ clientId: job.clientId, offerId: job.offerId, employeeId: job.employeeId, date: job.date, startMinute: job.startMinute, durationMinutes: job.durationMinutes, priceMinor: job.priceMinor, notes: job.notes, status: job.status, revision: job.revision, ...changes });
(async () => {
  await db.connect(); let browser, page;
  try {
    const users = []; for (const email of emails) users.push(await ok('/auth/register', null, { email, password: `Calendar logic ${run}` }));
    const [owner, customer, foreign] = users;
    for (const user of [owner, foreign]) accounts.push((await ok('/provider/account', user.token, { name: 'Test logiki kalendarza' })).account.id);
    const crew = []; for (let i = 0; i < 2; i++) crew.push(await ok('/provider/employees', owner.token, { name: `Osoba ${i + 1}`, email: '', phone: '', showInCalendar: true, services: ['homes'], schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '20:00' })) }));
    await ok('/provider/settings/location', owner.token, { street: 'Testowa 1', postalCode: '00-001', city: 'Warszawa', radiusKm: 25, revision: 1 }, 'PUT');
    const input = { title: 'Usługa logiki kalendarza', category: 'homes', description: 'Test na osobnych danych.', priceMinor: 15000, durationMinutes: 60, status: 'draft', configuration: { ...defaultOfferConfiguration(), requiresClientPhotos: false, standardsAccepted: true, durationPer100SquareMetersMinutes: 60, bufferEnabled: false, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }] } };
    const draft = await ok('/provider/services', owner.token, input), offer = await ok(`/provider/services/${draft.id}`, owner.token, { ...input, status: 'published', revision: draft.revision }, 'PUT');
    profiles.push(offer.publicProfileId);
    const selection = { providerId: offer.publicProfileId, pricingId: 'area-1500', frequencyId: 'once', addOns: [] }, future = addLocalDays(localDate(new Date()), 2);
    const quote = await ok('/dashboard/booking/quote', null, selection);
    const availability = await ok('/dashboard/booking/multi-availability', null, { ...selection, month: future.slice(0, 7) });
    const slot = availability.days.filter(day => day.date >= future).flatMap(day => day.slots)[0]; assert.ok(slot);
    const plan = await ok('/dashboard/booking/multi-schedule', null, { ...selection, startsAt: slot.startsAt }); assert.ok(plan.sessions.length >= 2);
    const booking = await ok('/dashboard/orders', customer.token, { ...selection, sessions: plan.sessions, expectedTotal: quote.totalValue, requestId: randomUUID(), address: 'Testowa 1, Warszawa', contactName: 'Klient projektu kalendarza', contactPhone: '500600700', notes: '', accessMethod: 'someone-present' });
    const jobs = (await ok('/provider/jobs', owner.token)).filter(row => row.bookingId === booking.id).sort((a, b) => a.sessionIndex - b.sessionIndex);
    const first = jobs[0], second = jobs[1], date = first.date;
    const availableCrew = crew.find(row => !first.employeeIds.includes(row.id)); assert.ok(availableCrew);
    const client = await ok('/provider/clients', owner.token, { name: 'Klient ręczny kalendarza', email: '', phone: '', street: 'Testowa 2', postalCode: '00-001', city: 'Warszawa', notes: '' });
    const manual = { clientId: client.id, offerId: offer.id, employeeId: availableCrew.id, date, startMinute: 495, durationMinutes: 30, priceMinor: 10000, notes: '', status: 'scheduled' };
    await ok('/provider/jobs', owner.token, manual);
    const cancel = await ok('/provider/jobs', owner.token, { ...manual, startMinute: 780 });
    const cancelled = await ok(`/provider/jobs/${cancel.id}`, owner.token, update(cancel, { status: 'cancelled' }), 'PUT');
    const manualFuture = await ok('/provider/jobs', owner.token, { ...manual, date: addLocalDays(jobs.at(-1).date, 1), notes: 'Przyszłe ręczne' });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'clingo-provider-session', value: owner.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    page = await context.newPage(); await page.clock.setFixedTime(new Date(Date.parse(first.endsAt) + 60000));
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:3001/services');
    await page.locator('.next-order-link').waitFor();
    const next = new URL(await page.locator('.next-order-link').getAttribute('href'), 'http://localhost');
    assert.equal(next.pathname, '/orders'); assert.equal(next.searchParams.get('edit'), second.id); assert.equal(next.searchParams.get('booking'), booking.id);
    await page.locator('.next-order-link').click(); await page.getByRole('dialog', { name: /Szczegóły zamówienia/ }).waitFor();
    await page.locator('.order-details-service').click(); assert.match(await page.locator('.order-details-panel').innerText(), new RegExp(`Sesja 2/${jobs.length}`));
    await page.getByRole('button', { name: 'Zamknij szczegóły zamówienia', exact: true }).click();
    await page.waitForURL('http://localhost:3001/orders');
    await page.locator('.next-order-link').click(); await page.getByRole('dialog', { name: /Szczegóły zamówienia/ }).waitFor();
    // Keep this component mounted while navigating to another session through Next.
    await page.clock.setFixedTime(new Date(Date.parse(first.startsAt) - 60000)); await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(id => new URL(document.querySelector('.next-order-link')?.href).searchParams.get('edit') === id, first.id);
    await page.evaluate(() => document.querySelector('.next-order-link').click());
    await page.waitForURL(url => url.searchParams.get('edit') === first.id);
    await page.locator('.order-details-service').click();
    await page.waitForFunction(count => document.querySelector('.order-details-panel')?.textContent.includes(`Sesja 1/${count}`), jobs.length);
    await page.clock.setFixedTime(new Date(Date.parse(first.endsAt) + 60000)); await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(id => new URL(document.querySelector('.next-order-link')?.href).searchParams.get('edit') === id, second.id);
    await page.evaluate(() => document.querySelector('.next-order-link').click());
    await page.waitForURL(url => url.searchParams.get('edit') === second.id);
    await page.locator('.order-details-service').click();
    await page.waitForFunction(count => document.querySelector('.order-details-panel')?.textContent.includes(`Sesja 2/${count}`), jobs.length);
    await page.getByRole('button', { name: 'Zamknij szczegóły zamówienia', exact: true }).click(); await page.waitForURL('http://localhost:3001/orders');
    // A clock change must update the sidebar without waiting for new job data.
    await page.clock.setFixedTime(new Date(Date.parse(jobs.at(-1).endsAt) + 60000)); await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(id => document.querySelector('.next-order-link')?.getAttribute('href') === `/orders/${id}/edit`, manualFuture.id);
    await page.locator('.next-order-link').click(); await page.getByRole('dialog', { name: /Szczegóły zamówienia — Klient ręczny/ }).waitFor();
    assert.equal(await page.locator('.order-details-note-text').count(), 0);
    await page.getByRole('button', { name: 'Zamknij szczegóły zamówienia', exact: true }).click();
    await page.clock.setFixedTime(new Date(Date.parse(first.endsAt) + 60000));
    await page.goto('http://localhost:3001/'); await page.locator('.calendar-grid').waitFor();
    assert.equal(await page.locator('.calendar-event.is-warning').count(), 0);
    assert.equal((await ok('/provider/jobs', owner.token)).find(row => row.id === cancelled.id).status, 'cancelled');
    for (const view of ['Tydzień', 'Dzień']) { await page.getByRole('button', { name: view, exact: true }).click(); await page.locator('.week-time-grid,.day-time-grid').waitFor(); assert.equal(await page.locator('.calendar-live-appointment.is-warning').count(), 0); }
    await page.goto('http://localhost:3001/orders/history'); await page.locator('.job-card.is-cancelled').waitFor();
    assert.match(await page.locator('.job-card.is-cancelled').innerText(), /Klient ręczny kalendarza/);
    const foreignContext = await browser.newContext(); await foreignContext.addCookies([{ name: 'clingo-provider-session', value: foreign.token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const foreignPage = await foreignContext.newPage(); await foreignPage.goto('http://localhost:3001' + href(second));
    await foreignPage.getByText('Nie znaleziono rezerwacji w Twojej działalności.', { exact: true }).waitFor(); assert.equal(await foreignPage.getByRole('dialog').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: real API/Chrome, Warsaw-time next order, exact public project session, reopen and client-side session changes, clock refresh, manual detail route, cancelled entries absent from all calendar views and preserved in history, foreign-account isolation; no layout/style changes.');
  } catch (error) {
    if (page) { await page.screenshot({ path: 'tmp/provider-calendar-logic-failure.png' }).catch(() => {}); fs.writeFileSync('tmp/provider-calendar-logic-failure.txt', await page.locator('body').innerText().catch(() => '')); }
    throw error;
  } finally {
    if (browser) await browser.close();
    await db.query('DELETE FROM orders WHERE provider_id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_jobs WHERE account_id=ANY($1::uuid[])', [accounts]);
    await db.query('DELETE FROM board_listings WHERE id=ANY($1::text[])', [profiles]); await db.query('DELETE FROM provider_profiles WHERE id=ANY($1::text[])', [profiles]);
    await db.query('DELETE FROM provider_accounts WHERE id=ANY($1::uuid[])', [accounts]); await db.query('DELETE FROM users WHERE email=ANY($1::text[])', [emails]); await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
