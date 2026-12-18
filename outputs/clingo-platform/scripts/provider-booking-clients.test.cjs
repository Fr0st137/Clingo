const { test } = require('node:test'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const { ensureBookingClient } = require('../apps/api/dist/provider/provider-booking-client');
const { bookingJobs } = require('../apps/api/dist/dashboard/booking-bridge');
const { ProviderClientEntity } = require('../apps/api/dist/provider/provider-clients.entity');
function fixture(clients = []) {
  const rows = new Map(clients.map(row => [row.id, structuredClone(row)]));
  const matches = (row, where) => Object.entries(where).every(([key, value]) => value?._type === 'isNull' ? row[key] == null : row[key] === value);
  const manager = {
    async findOneBy(entity, where) { assert.equal(entity, ProviderClientEntity); return structuredClone([...rows.values()].find(row => matches(row, where)) ?? null); },
    async find(entity, { where }) { assert.equal(entity, ProviderClientEntity); return [...rows.values()].filter(row => matches(row, where)).map(row => structuredClone(row)); },
    create: (_entity, row) => ({ id: randomUUID(), ...row }),
    async save(_entity, row) { rows.set(row.id, structuredClone(row)); return structuredClone(row); }
  };
  return { rows, manager };
}
const contact = changes => ({ id: randomUUID(), accountId: 'a', platformEmail: null, name: 'Kontakt ręczny', email: 'client@example.test', phone: '', street: 'Zapisana 1', postalCode: '00-001', city: 'Warszawa', notes: 'Notatka wykonawcy', revision: 5, ...changes });
const order = changes => ({ userEmail: 'client@example.test', selectedOptions: { contactName: 'Klient z rezerwacji', contactPhone: '500600700', notes: 'Uwagi do pojedynczego zamówienia' }, ...changes });
test('booking creates one scoped client from submitted contact data and reuses its identity on retries', async () => {
  const { manager, rows } = fixture(); const one = await ensureBookingClient(manager, 'a', order({ userEmail: ' CLIENT@example.test ' }));
  assert.equal(one.email, 'client@example.test'); assert.equal(one.platformEmail, one.email); assert.equal(one.name, 'Klient z rezerwacji'); assert.equal(one.phone, '500600700'); assert.equal(one.notes, ''); assert.equal(one.street, '');
  assert.equal((await ensureBookingClient(manager, 'a', order())).id, one.id); assert.equal(rows.size, 1);
});
test('an unambiguous manual email match is adopted without overwriting name, notes, address or an existing phone', async () => {
  const before = contact({ email: ' CLIENT@EXAMPLE.TEST ', phone: '600700800' }), { manager, rows } = fixture([before]);
  const linked = await ensureBookingClient(manager, 'a', order()); assert.equal(linked.id, before.id); assert.equal(linked.revision, 6);
  for (const key of ['name', 'email', 'phone', 'street', 'postalCode', 'city', 'notes']) assert.equal(linked[key], before[key]);
  Object.assign(rows.get(linked.id), { email: 'other-contact@example.test', phone: '700800900', notes: 'Nowsza notatka' });
  const later = await ensureBookingClient(manager, 'a', order({ selectedOptions: { contactName: 'Inna osoba kontaktowa', contactPhone: '111222333' } }));
  assert.equal(later.id, before.id); assert.equal(later.email, 'other-contact@example.test'); assert.equal(later.notes, 'Nowsza notatka'); assert.equal(later.phone, '700800900'); assert.equal(rows.size, 1);
});
test('account isolation and explicit login email prevent matching customers by a shared name or phone', async () => {
  const { manager, rows } = fixture([contact({ accountId: 'b', platformEmail: 'client@example.test' })]);
  const a = await ensureBookingClient(manager, 'a', order()); const other = await ensureBookingClient(manager, 'a', order({ userEmail: 'other@example.test' }));
  assert.notEqual(a.id, other.id); assert.equal(rows.size, 3);
});
test('ambiguous old cards and another platform identity are preserved instead of being silently merged', async () => {
  const old = [contact(), contact()], { manager, rows } = fixture(old); const linked = await ensureBookingClient(manager, 'a', order());
  assert.ok(!old.some(row => row.id === linked.id)); assert.equal(rows.size, 3); for (const row of old) assert.deepEqual(rows.get(row.id), row);
  assert.equal((await ensureBookingClient(manager, 'a', order())).id, linked.id);
  const f = fixture([contact({ platformEmail: 'another-user@example.test' })]); const own = await ensureBookingClient(f.manager, 'a', order()); assert.equal(f.rows.size, 2); assert.equal(own.platformEmail, 'client@example.test');
});
test('legacy independent profiles and invalid emails do not create provider contacts; forged IDs are ignored', async () => {
  const { manager, rows } = fixture();
  for (const input of [order({ userEmail: null }), order({ userEmail: 'invalid' }), order({ userEmail: '' })]) assert.equal(await ensureBookingClient(manager, 'a', input), null);
  assert.equal(await ensureBookingClient(manager, null, order()), null); assert.equal(rows.size, 0);
  const saved = await ensureBookingClient(manager, 'a', order({ selectedOptions: { providerClientId: 'foreign', contactName: 'Jan\nTest', contactPhone: '500600700' } })); assert.notEqual(saved.id, 'foreign'); assert.equal(saved.name, 'Jan Test');
});
test('all project sessions carry the saved client identity and older orders keep the legacy fallback', () => {
  const base = { id: 'order', userEmail: 'client@example.test', providerId: 'profile', status: 'Zaplanowane', mode: 'Wielosesyjne', serviceType: 'Usługa', address: 'Adres', revision: 1, summary: { total: '100 zł' }, selectedOptions: { providerClientId: 'stable-client', sessions: [{ id: 'one', startsAt: '2026-11-26T08:00:00Z', endsAt: '2026-11-26T09:00:00Z' }, { id: 'two', startsAt: '2026-11-27T08:00:00Z', endsAt: '2026-11-27T09:00:00Z' }] } };
  assert.deepEqual(bookingJobs(base).map(row => row.clientId), ['stable-client', 'stable-client']);
  delete base.selectedOptions.providerClientId; assert.ok(bookingJobs(base).every(row => row.clientId === 'customer:client@example.test'));
});
const frontend = { exports: {} }; new Function('module', 'exports', ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../apps/provider/lib/provider-clients.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(frontend, frontend.exports);
test('client history uses a saved identity after email editing and never copies linked bookings to another matching card', () => {
  const { clientJobs } = frontend.exports;
  const jobs = [{ id: 'booking', source: 'booking', clientId: 'stable', clientEmail: 'original@example.test' }, { id: 'manual', clientId: 'stable' }, { id: 'legacy', source: 'booking', clientId: 'customer:legacy@example.test', clientEmail: ' LEGACY@example.test ' }];
  assert.deepEqual(clientJobs(jobs, { id: 'stable', email: 'changed@example.test' }).map(row => row.id), ['booking', 'manual']);
  assert.deepEqual(clientJobs(jobs, { id: 'other', email: 'original@example.test' }), []);
  assert.deepEqual(clientJobs(jobs, { id: 'legacy-contact', email: 'legacy@example.test' }).map(row => row.id), ['legacy']);
});
test('historical repair rejects an invalid account scope instead of widening it to other accounts', async () => {
  const { backfillBookingClients } = require('./migrate-provider-booking-clients.cjs');
  for (const scope of [null, false, '', 'account', [null], ['bad']]) await assert.rejects(() => backfillBookingClients({ query() { throw Error('Scope must be validated before reading data'); } }, scope), /Invalid backfill account scope/);
  let queried = false; const result = await backfillBookingClients({ async query(sql, params) { queried = true; assert.match(sql, /p.account_id=ANY\(\$1::uuid\[\]\)/); assert.deepEqual(params, [[]]); return []; } }, []);
  assert.equal(queried, true); assert.equal(result.accounts, 0);
});
