const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const path = require('node:path');
const addons = load('../apps/web/lib/add-on-selection.ts');
const { searchAddOnsByService } = load('../apps/web/lib/search-add-ons.ts', {
  './add-on-selection': addons,
  '../../api/src/dashboard/catalogue-search': require('../apps/api/dist/dashboard/catalogue-search')
});
function load(file, dependencies = {}) {
  const context = { exports: {}, require: name => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  }};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.resolve(__dirname, file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  }).outputText, context);
  return context.exports;
}
test('H04: addons follow the concrete published service and merge historical IDs without mixing categories', () => {
  const groups = searchAddOnsByService([
    { serviceCategory: 'homes', service: 'Oferta A', addOns: [{ id: 'windows', label: 'Okna' }] },
    { service: 'Sprzątanie mieszkań i domów', addOns: [{ id: 'window-cleaning', label: 'Mycie okien' }, { id: 'oven', label: 'Piekarnik' }] },
    { serviceCategory: 'painting', service: 'Oferta B', addOns: [{ id: 'preparation', label: 'Przygotowanie ścian' }] },
    { service: 'Mycie dachów', addOns: [{ id: 'impregnation', label: 'Impregnacja' }] },
    { service: 'Nieznana usługa', addOns: [{ id: 'unavailable', label: 'Nieznany' }] }
  ]);
  assert.equal(groups.homes.length, 2);
  assert.equal(groups.homes[0].id, 'window-cleaning');
  assert.equal(groups.homes[1].id, 'oven-cleaning');
  assert.equal(groups['painting-walls'][0].id, 'preparation');
  assert.equal(groups['pressure-roofs'][0].id, 'impregnation');
  assert.equal(groups['pressure-paving'], undefined);
  assert.equal(Object.keys(groups).length, 3);
});

test('H10: specialist count deduplicates a company with several visible offers without merging namesakes', async () => {
  const compiled = path.resolve(__dirname, '../apps/api/dist/dashboard/dashboard.service.js');
  const requireApi = require('node:module').createRequire(compiled);
  const context = { exports: {}, require: name => name === './staffing'
    ? { withRosterHours: async (_manager, profile) => profile } : requireApi(name) };
  vm.runInNewContext(fs.readFileSync(compiled, 'utf8'), context);
  const profiles = [
    { id: 'a1', accountId: 'company-a' }, { id: 'a2', accountId: 'company-a' },
    { id: 'b', accountId: 'company-b' }, { id: 'legacy', accountId: null },
    { id: 'invalid', accountId: 'invalid', staffingValid: false }
  ];
  const repository = rows => ({ find: async () => rows });
  const board = await context.exports.DashboardService.prototype.getBoard.call({
    boardSearchFieldsRepository: repository([]), boardFiltersRepository: repository([]),
    boardListingsRepository: repository([...profiles, { id: 'withdrawn' }].map(({ id }) => ({ id, provider: 'Same company name' }))),
    providerProfilesRepository: repository(profiles),
    customer: { ratingTotals: async () => new Map(), rating: () => ({ rating: 0, reviews: 0 }) }
  });
  assert.equal(board.specialistCount, 3);
  assert.equal(board.listings.length, 4);
  assert.equal(board.listings.some(row => ['invalid', 'withdrawn'].includes(row.id)), false);
});
