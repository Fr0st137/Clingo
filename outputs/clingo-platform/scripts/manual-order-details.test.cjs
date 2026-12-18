const { test } = require('node:test'), assert = require('node:assert/strict');
const { setup } = require('./provider-jobs-fixture.cjs');
const { jobInput } = require('../apps/api/dist/provider/provider-jobs.input');
const { defaultOfferConfiguration } = require('../apps/api/dist/provider/provider-offers.input');
const { jobView } = require('../apps/api/dist/provider/provider-jobs.service');
const { createManualOrderDetails, legacyManualOrderDetails } = require('../apps/api/dist/provider/manual-order-details');
const status = code => error => error.getStatus() === code;
function fixture() {
  const f = setup(), configuration = { ...defaultOfferConfiguration(), ratePerSquareMeterMinor: 300, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }], addOns: [{ id: 'windows', title: 'Mycie okien', priceMinor: 3000, billingUnit: 'piece' }] };
  f.offers.get(f.ids.offerA).configuration = configuration;
  const details = () => ({ offerRevision: 1, areaSquareMeters: 80, quantities: { windows: 2 }, positions: [{ id: 'terrace', title: 'Taras', quantity: '3', price: '12,50' }], discount: { mode: 'percent', value: '10' }, invoice: { companyName: 'Firma Klienta', taxId: '1234567890', address: 'Firmowa 1, Warszawa' } });
  return { ...f, configuration, details, input: () => ({ ...f.draft(), priceMinor: 30375, notes: 'Osobna notatka', details: details() }) };
}
test('manual order saves structured area, catalogue extras, custom positions, discount and invoice on create, get and list', async () => {
  const { service, input, rows } = fixture();
  const created = await service.save('a', input());
  for (const saved of [created, await service.get('a', created.id), (await service.list('a'))[0]]) {
    assert.equal(saved.priceMinor, 30375); assert.equal(saved.notes, 'Osobna notatka');
    assert.equal(saved.orderDetails.areaSquareMeters, 80);
    assert.equal(saved.orderDetails.pricing.base, 24000); assert.equal(saved.orderDetails.pricing.subtotal, 33750); assert.equal(saved.orderDetails.pricing.discountMinor, 3375);
    assert.deepEqual(saved.addOns.map(x => [x.label, x.quantity]), [['Mycie okien', 2], ['Taras', 3]]);
    assert.equal(saved.addOns[0].id, 'windows');
    assert.equal(saved.summary.lines.find(x => x.id === 'area').value, '80 m²');
    assert.equal(saved.invoice.companyName, 'Firma Klienta');
    assert.equal(saved.orderDetails.discount.mode, 'percent'); assert.equal(saved.orderDetails.discount.value, '10');
  }
  assert.equal(rows.get(created.id).orderDetails.pricing.total, 30375);
});
test('catalogue changes and note, employee, time and status updates preserve the saved parameters and agreed price', async () => {
  const { service, input, draft, offers, ids } = fixture();
  const created = await service.save('a', input()), original = structuredClone(created.orderDetails);
  Object.assign(offers.get(ids.offerA), { revision: 2, configuration: { ...defaultOfferConfiguration(), ratePerSquareMeterMinor: 9000, addOns: [] } });
  let saved = await service.save('a', { ...draft(), priceMinor: created.priceMinor, employeeId: null, startMinute: 600, notes: 'Zmieniona notatka', revision: created.revision }, created.id);
  assert.deepEqual(saved.orderDetails, original); assert.equal(saved.priceMinor, created.priceMinor);
  saved = await service.save('a', { ...draft(), priceMinor: created.priceMinor, employeeId: null, startMinute: 600, notes: '', status: 'cancelled', revision: saved.revision }, created.id);
  assert.deepEqual(saved.orderDetails, original); assert.equal(saved.invoice.taxId, '1234567890'); assert.equal(saved.addOns.length, 2);
  await assert.rejects(() => service.save('a', { ...draft(), revision: created.revision }, created.id), status(409));
});
test('server rejects stale catalogue quotes, forged totals, unavailable addons and invalid details without writing an order', async () => {
  const { service, input, rows } = fixture();
  const cases = [
    { priceMinor: 1 }, { details: { ...input().details, offerRevision: 2 } },
    { details: { ...input().details, quantities: { fabricated: 1 } } },
    { details: { ...input().details, positions: [{ id: 'bad', title: 'X', quantity: '2', price: '-1' }] } },
    { details: { ...input().details, discount: { mode: 'percent', value: '100' } } }
  ];
  for (const change of cases) await assert.rejects(() => service.save('a', { ...input(), ...change }), status(change.details?.offerRevision === 2 ? 409 : 400));
  assert.equal(rows.size, 0);
  for (const details of [null, [], { ...input().details, areaSquareMeters: 1.5 }, { ...input().details, areaSquareMeters: 10001 }, { ...input().details, quantities: { windows: 1.5 } }, { ...input().details, invoice: { companyName: 'X' } }, { ...input().details, unexpected: true }, { ...input().details, positions: [null] }, { ...input().details, discount: null }]) assert.throws(() => jobInput({ ...input(), details }), status(400));
});
test('explicit final-price edits retain item prices and expose the agreed adjustment instead of silently dropping details', async () => {
  const { service, input, draft } = fixture(); const created = await service.save('a', input());
  const changed = await service.save('a', { ...draft(), priceMinor: 30000, revision: created.revision }, created.id);
  assert.deepEqual(changed.orderDetails, created.orderDetails); assert.equal(changed.priceMinor, 30000);
  assert.match(changed.summary.lines.find(x => x.id === 'adjustment').value, /3,75/);
  assert.equal(changed.orderDetails.pricing.discountMinor, 3375);
});
test('legacy generated notes are recovered without current catalogue prices and survive replacing the note', async () => {
  const { service, draft, rows } = fixture();
  const notes = 'Powierzchnia: 80 m².\nMycie okien: 2 szt. (60,00 zł).\nDodatkowe sprzątanie: 1 × 30 min (25,00 zł).\nTaras × 3: 37,50 zł.\nRabat: 22,25 zł. Kwota przed rabatem: 222,50 zł.\nDane do faktury: Klient, sp. z o.o., NIP: 1234567890, Firmowa 1, Warszawa.\nWłasna notatka użytkownika';
  const old = await service.save('a', { ...draft(), priceMinor: 20025, notes });
  assert.equal(rows.get(old.id).orderDetails, null);
  const recovered = await service.get('a', old.id);
  assert.equal(recovered.orderDetails.areaSquareMeters, 80); assert.equal(recovered.orderDetails.pricing.base, 10000);
  assert.equal(recovered.orderDetails.pricing.discountMinor, 2225); assert.equal(recovered.invoice.companyName, 'Klient, sp. z o.o.');
  assert.deepEqual(recovered.addOns.map(x => x.quantity), [2, 1, 3]); assert.equal(recovered.notes, notes);
  const changed = await service.save('a', { ...draft(), priceMinor: 20025, notes: 'Nowa notatka', revision: old.revision }, old.id);
  assert.deepEqual(changed.orderDetails, recovered.orderDetails); assert.equal(changed.notes, 'Nowa notatka');
  assert.ok(rows.get(old.id).orderDetails);
});
test('legacy parser is conservative, preserves recorded prices and never interprets arbitrary notes or project sessions', () => {
  assert.equal(legacyManualOrderDetails('Uwaga\nPowierzchnia: 80 m².', 15000), null);
  assert.equal(legacyManualOrderDetails('Powierzchnia: 0 m².', 15000), null);
  const recovered = legacyManualOrderDetails('Powierzchnia: 80 m².\nMycie okien: 1 szt. (30,00 zł).', 18000);
  assert.equal(recovered.pricing.base, 15000); assert.equal(recovered.pricing.total, 18000);
  assert.equal(jobView({ id: 'x', notes: 'Powierzchnia: 80 m².', priceMinor: 5000, multiOrderId: 'project' }).summary, undefined);
});
test('amount and fractional-percent discounts, zero-cost custom positions and catalogue price rounding use whole grosze', () => {
  const { configuration, details } = fixture();
  let result = createManualOrderDetails(configuration, { ...details(), discount: { mode: 'amount', value: '5,25' }, positions: [{ id: 'free', title: 'Gratis', quantity: '1', price: '0' }] });
  assert.equal(result.pricing.total, 29475); assert.equal(result.pricing.positions[0].amount, 0);
  result = createManualOrderDetails(configuration, { ...details(), discount: { mode: 'percent', value: '12,5' } });
  assert.equal(result.pricing.discountMinor, 4219); assert.equal(result.pricing.total, 29531);
});

test('free catalogue addons remain in saved single-order details, including their quantity and half-hour work', async () => {
  const { service, input, configuration, details } = fixture();
  configuration.addOns = [{ id: 'windows', title: 'Mycie okien', priceMinor: 0, billingUnit: 'piece' }, { id: 'ironing', title: 'Prasowanie', priceMinor: 0, billingUnit: 'halfHour' }];
  const data = { ...details(), quantities: { windows: 3, ironing: 2 }, positions: [], discount: { mode: 'percent', value: '0' } };
  const saved = await service.save('a', { ...input(), priceMinor: 24000, details: data });
  const read = await service.get('a', saved.id); assert.equal(read.priceMinor, 24000); assert.deepEqual(read.addOns.map(row => [row.id, row.quantity]), [['windows', 3], ['ironing', 2]]);
  assert.ok(read.orderDetails.pricing.extras.every(row => row.priceMinor === 0 && row.amount === 0));
});
