const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
function load(file) { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, name => name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name)); return m.exports; }
const { jobDetailsHref, nextScheduledJob } = load(path.resolve(__dirname, '../apps/provider/lib/provider-jobs.ts'));
const job = (id, changes = {}) => ({ id, date: '2026-11-25', startMinute: 600, durationMinutes: 60, status: 'scheduled', ...changes });
test('manual links keep the existing route and booking links select an exact session without placing composite IDs in UUID routes', () => {
  assert.equal(jobDetailsHref(job('manual-id')), '/orders/manual-id/edit');
  const url = new URL(jobDetailsHref(job('booking:booking-id:second/session', { source: 'booking', bookingId: 'booking-id' })), 'http://localhost');
  assert.equal(url.pathname, '/orders'); assert.equal(url.searchParams.get('edit'), 'booking:booking-id:second/session'); assert.equal(url.searchParams.get('booking'), 'booking-id');
  assert.equal(new URL(jobDetailsHref(job('booking:legacy:1', { source: 'booking' })), 'http://localhost').searchParams.get('edit'), 'booking:legacy:1');
});
test('next order excludes expired slots, cancelled/completed jobs and released sessions without mutating the source', () => {
  const jobs = [job('past'), job('cancelled', { status: 'cancelled', startMinute: 720 }), job('completed', { status: 'completed', startMinute: 720 }), job('released', { releasedByCompletion: true, startMinute: 720 }), job('next', { startMinute: 780 })];
  const snapshot = structuredClone(jobs); assert.equal(nextScheduledJob(jobs, new Date('2026-11-25T11:00:00Z')).id, 'next'); assert.deepEqual(jobs, snapshot);
});
test('an ongoing order stays available until its exact end, then the next future order is selected', () => {
  const jobs = [job('future', { startMinute: 780 }), job('ongoing', { startMinute: 720 })];
  assert.equal(nextScheduledJob(jobs, new Date('2026-11-25T11:30:00Z')).id, 'ongoing');
  assert.equal(nextScheduledJob(jobs, new Date('2026-11-25T12:00:00Z')).id, 'future');
});
test('manual times use Warsaw in winter and summer, independently of the host timezone', () => {
  assert.equal(nextScheduledJob([job('winter')], new Date('2026-11-25T09:59:59Z')).id, 'winter');
  assert.equal(nextScheduledJob([job('winter')], new Date('2026-11-25T10:00:00Z')), undefined);
  const summer = job('summer', { date: '2026-07-01' });
  assert.equal(nextScheduledJob([summer], new Date('2026-07-01T08:59:59Z')).id, 'summer');
  assert.equal(nextScheduledJob([summer], new Date('2026-07-01T09:00:00Z')), undefined);
});
test('explicit booking timestamps distinguish repeated DST hours and allow an ongoing session crossing midnight', () => {
  const lateHour = job('second-hour', { date: '2026-10-25', startMinute: 135, startsAt: '2026-10-25T01:15:00Z', endsAt: '2026-10-25T02:15:00Z' });
  assert.equal(nextScheduledJob([lateHour], new Date('2026-10-25T00:50:00Z')).id, 'second-hour');
  assert.equal(nextScheduledJob([lateHour], new Date('2026-10-25T02:15:00Z')), undefined);
  const overnight = job('overnight', { date: '2026-11-24', startMinute: 1380, startsAt: '2026-11-24T22:00:00Z', endsAt: '2026-11-25T01:00:00Z' });
  assert.equal(nextScheduledJob([overnight], new Date('2026-11-25T00:00:00Z')).id, 'overnight');
});
test('equal start times have a stable order and invalid legacy intervals cannot break the sidebar', () => {
  const now = new Date('2026-11-25T08:00:00Z');
  assert.equal(nextScheduledJob([job('b'), job('a')], now).id, 'a');
  assert.equal(nextScheduledJob([job('bad', { date: 'bad' }), job('invalid', { startsAt: 'bad', endsAt: 'bad' }), job('zero', { durationMinutes: 0 })], now), undefined);
  assert.equal(nextScheduledJob([], now), undefined);
});
