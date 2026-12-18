import { jobStatuses, timeLabel, type Job } from "./provider-jobs";
import { parseDay, shiftDate } from "./provider-schedule";

export type AnalyticsFilters = { start: string; end: string; offer: string; employee: string };
export type AnalyticsMetric = "value" | "count" | "hours";
export function jobEmployees(job: Job): Array<{ id: string; name: string }> {
  const snapshots = (job.employees ?? []).filter(row => typeof row.id === "string" && !!row.id);
  const storedIds = (job.employeeIds ?? []).filter(id => typeof id === "string" && !!id);
  const ids = [...new Set(snapshots.length ? snapshots.map(row => row.id) : storedIds.length ? storedIds : job.employeeId ? [job.employeeId] : [])];
  if (!ids.length) return [{ id: job.employeeName ? `former:${job.employeeName}` : "unassigned", name: job.employeeName ? `${job.employeeName} (usunięty)` : "Bez przypisania" }];
  return ids.map(id => ({ id, name: snapshots.find(row => row.id === id && row.name)?.name || (ids.length === 1 && id === job.employeeId ? job.employeeName : "") || id }));
}
export const employeeKey = (job: Job) => jobEmployees(job)[0].id;
export const employeeLabel = (job: Job) => jobEmployees(job).map(row => row.name).join(", ");
export const jobHasEmployee = (job: Job, id: string) => jobEmployees(job).some(row => row.id === id);
export const money = (minor: number) => new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" }).format(minor / 100);
export const numberLabel = (value: number) => new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 }).format(value);

export function rangeDays(start: string, end: string) {
  const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parseDay(value).getTime()) && parseDay(value).toISOString().slice(0, 10) === value;
  if (!valid(start) || !valid(end)) return 0;
  const count = Math.round((parseDay(end).getTime() - parseDay(start).getTime()) / 86400000) + 1;
  return count > 0 && count <= 366 ? count : 0;
}

function totals(jobs: Job[]) {
  const completed = jobs.filter(job => job.status === "completed");
  const value = completed.reduce((sum, job) => sum + job.priceMinor, 0);
  return { value, count: completed.length, hours: completed.reduce((sum, job) => sum + job.durationMinutes, 0) / 60, average: completed.length ? value / completed.length : 0 };
}

function ranking(jobs: Job[], members: (job: Job) => Array<{ id: string; name: string }>, selected = "") {
  const groups = new Map<string, { id: string; name: string; jobs: Job[] }>();
  for (const job of jobs.filter(job => job.status === "completed")) {
    for (const { id, name } of members(job)) {
      if (selected && id !== selected) continue;
      const group = groups.get(id) ?? { id, name, jobs: [] };
      group.jobs.push(job);
      groups.set(id, group);
    }
  }
  return [...groups.values()].map(group => ({ id: group.id, name: group.name, ...totals(group.jobs) })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pl"));
}

export function analyzeJobs(jobs: Job[], filters: AnalyticsFilters) {
  const days = rangeDays(filters.start, filters.end);
  if (!days) return null;
  const previousStart = shiftDate(filters.start, -days);
  const previousEnd = shiftDate(filters.start, -1);
  const scoped = jobs.filter(job => !job.releasedByCompletion && (!filters.offer || job.offerId === filters.offer) && (!filters.employee || jobHasEmployee(job, filters.employee)));
  const current = scoped.filter(job => job.date >= filters.start && job.date <= filters.end).sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute || a.id.localeCompare(b.id));
  const previous = scoped.filter(job => job.date >= previousStart && job.date <= previousEnd);
  const counts = { scheduled: 0, completed: 0, cancelled: 0 };
  current.forEach(job => counts[job.status]++);
  const activeClients = new Set(current.filter(job => job.status === "completed").map(job => job.clientId));
  const returning = [...activeClients].filter(id => scoped.filter(job => job.clientId === id && job.status === "completed" && job.date <= filters.end).length > 1).length;
  const bucketSize = Math.ceil(days / 12);
  const series = Array.from({ length: Math.ceil(days / bucketSize) }, (_, index) => {
    const offset = index * bucketSize;
    const length = Math.min(bucketSize, days - offset);
    const start = shiftDate(filters.start, offset);
    const end = shiftDate(start, length - 1);
    const comparisonStart = shiftDate(previousStart, offset);
    const comparisonEnd = shiftDate(comparisonStart, length - 1);
    return { start, end, comparisonStart, comparisonEnd, current: totals(current.filter(job => job.date >= start && job.date <= end)), previous: totals(previous.filter(job => job.date >= comparisonStart && job.date <= comparisonEnd)) };
  });
  return { current, previous, previousStart, previousEnd, totals: totals(current), previousTotals: totals(previous), counts, activeClients: activeClients.size, returning, series, services: ranking(current, job => [{ id: job.offerId, name: job.serviceTitle }]), employees: ranking(current, jobEmployees, filters.employee) };
}

export function percentageChange(current: number, previous: number) {
  if (!previous) return current ? "Brak wartości bazowej" : "Bez zmian";
  const value = (current - previous) / previous * 100;
  return `${value > 0 ? "+" : ""}${numberLabel(value)}%`;
}

export function analyticsCsv(jobs: Job[]) {
  // Quote every cell and neutralize formula prefixes, including leading whitespace.
  const cell = (value: string) => `"${(/^[\s\uFEFF]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
  const rows = [["Data", "Godzina", "Usługa", "Pracownik", "Status", "Czas zlecenia (min)", "Wartość (PLN)"], ...jobs.map(job => [job.date, timeLabel(job.startMinute), job.serviceTitle, employeeLabel(job), jobStatuses[job.status], String(job.durationMinutes), (job.priceMinor / 100).toFixed(2).replace(".", ",")])];
  return "\uFEFF" + rows.map(row => row.map(cell).join(";")).join("\r\n");
}
