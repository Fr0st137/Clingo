const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
function load(file) { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, name => name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name)); return m.exports; }
const { analyzeJobs, jobEmployees, jobHasEmployee, employeeLabel, employeeKey, analyticsCsv } = load(path.resolve(__dirname, '../apps/provider/lib/provider-analytics.ts'));
const { dashboardAnalytics, scheduleUsage } = load(path.resolve(__dirname, '../apps/provider/lib/provider-analytics-dashboard.ts'));
const filters = { start: '2026-09-01', end: '2026-09-01', offer: '', employee: '' };
const crew = [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Barbara' }, { id: 'c', name: 'Celina' }];
const job = (id, changes = {}) => ({ id, date: '2026-09-01', status: 'completed', clientId: 'client', offerId: 'offer', employeeId: 'a', employeeName: 'Anna, Barbara', employees: crew.slice(0, 2), employeeIds: ['a', 'b'], serviceTitle: 'Sprzątanie', priceMinor: 10001, startMinute: 480, durationMinutes: 120, notes: '', ...changes });
const employees = crew.map(row => ({ ...row, schedule: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '08:00', end: '16:00' })) }));
test('every assigned member can filter the order while company, client and service totals remain counted once', () => {
  const jobs = [job('shared')], all = analyzeJobs(jobs, filters);
  assert.equal(all.totals.value, 10001); assert.equal(all.totals.count, 1); assert.equal(all.totals.hours, 2); assert.equal(all.activeClients, 1); assert.equal(all.services[0].value, 10001);
  assert.deepEqual(all.employees.map(row => [row.id, row.count, row.hours, row.value]), [['a', 1, 2, 10001], ['b', 1, 2, 10001]]);
  for (const member of crew.slice(0, 2)) {
    const report = analyzeJobs(jobs, { ...filters, employee: member.id }); assert.equal(report.current.length, 1); assert.equal(report.totals.value, 10001); assert.deepEqual(report.employees.map(row => row.id), [member.id]);
  }
  assert.equal(analyzeJobs(jobs, { ...filters, employee: 'c' }).current.length, 0);
});
test('secondary employees participate in both comparison periods even when the primary assignment changes', () => {
  const jobs = [job('now'), job('before', { date: '2026-08-31', priceMinor: 5000, employeeId: 'b', employees: [crew[1], crew[2]], employeeIds: ['b', 'c'] })];
  const report = dashboardAnalytics(jobs, { ...filters, employee: 'b' }, employees, []);
  assert.equal(report.totals.value, 10001); assert.equal(report.previousTotals.value, 5000); assert.equal(report.series[0].current.count, 1); assert.equal(report.series[0].previous.count, 1);
  assert.deepEqual(report.staff.map(row => row.id), ['b']); assert.equal(report.staff[0].previousValue, 5000); assert.equal(report.staff[0].hours, 2); assert.equal(report.staff[0].utilization, 25);
});
test('duplicate metadata cannot multiply work and explicit crew snapshots take precedence over an obsolete primary ID', () => {
  const input = job('duplicated', { employeeId: 'obsolete', employeeIds: ['obsolete', 'a', 'b'], employees: [crew[0], crew[0], crew[1], crew[1]] });
  assert.deepEqual(jobEmployees(input), crew.slice(0, 2)); assert.equal(jobHasEmployee(input, 'obsolete'), false);
  const report = analyzeJobs([input], filters); assert.equal(report.totals.value, 10001); assert.ok(report.employees.every(row => row.count === 1 && row.hours === 2 && row.value === 10001));
  assert.deepEqual(input.employeeIds, ['obsolete', 'a', 'b']); assert.equal(input.employees.length, 4);
});
test('ID-only crews, legacy single assignments, deleted snapshots and unassigned jobs retain their identity', () => {
  const idsOnly = job('ids', { employees: undefined, employeeIds: ['a', 'b', 'b'] }); assert.deepEqual(jobEmployees(idsOnly).map(row => row.id), ['a', 'b']);
  const single = job('single', { employees: undefined, employeeIds: undefined, employeeName: 'Anna' }); assert.equal(employeeKey(single), 'a'); assert.equal(employeeLabel(single), 'Anna');
  const removed = job('deleted', { employeeId: null }); assert.equal(jobHasEmployee(removed, 'b'), true); assert.equal(employeeLabel(removed), 'Anna, Barbara');
  const former = job('legacy-deleted', { employees: [], employeeIds: [], employeeId: null, employeeName: 'Dawna Anna' }); assert.equal(employeeKey(former), 'former:Dawna Anna'); assert.equal(employeeLabel(former), 'Dawna Anna (usunięty)');
  const empty = job('empty', { employees: [], employeeIds: [], employeeId: null, employeeName: '' }); assert.equal(employeeKey(empty), 'unassigned'); assert.equal(employeeLabel(empty), 'Bez przypisania');
});
test('secondary-member utilization includes assigned work, excludes cancelled/released work and honors absences', () => {
  const jobs = [job('done'), job('later', { status: 'scheduled', startMinute: 600, durationMinutes: 60 }), job('cancel', { status: 'cancelled', startMinute: 660, durationMinutes: 240 }), job('released', { status: 'scheduled', releasedByCompletion: true, startMinute: 660, durationMinutes: 240 })];
  const report = dashboardAnalytics(jobs, { ...filters, employee: 'b' }, employees, []);
  assert.equal(report.current.length, 3); assert.equal(report.usage.booked, 180); assert.equal(report.usage.available, 480); assert.equal(report.usage.rate, 37.5); assert.equal(report.staff[0].count, 1);
  const usage = scheduleUsage(jobs, [employees[1]], [{ employeeIds: ['b'], employees: [], start: '2026-09-01T10:00', end: '2026-09-01T12:00' }], filters.start, filters.end);
  assert.equal(usage.available, 360); assert.equal(usage.booked, 120);
});
test('historical members remain in results without a current roster and missing schedules do not invent utilization', () => {
  const report = dashboardAnalytics([job('history')], { ...filters, employee: 'b' }, [], []);
  assert.deepEqual(report.staff.map(row => row.id), ['b']); assert.equal(report.staff[0].name, 'Barbara'); assert.equal(report.staff[0].count, 1); assert.equal(report.staff[0].utilization, null);
});
test('details and CSV retain the whole crew even when the aggregate employee name is absent', () => {
  const row = job('csv', { employeeName: '' }); assert.equal(employeeLabel(row), 'Anna, Barbara');
  const csv = analyticsCsv([row]); assert.match(csv, /"Anna, Barbara"/); assert.equal(csv.split('\r\n').length, 2);
});
