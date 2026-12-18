import type { Job } from "./provider-jobs";

export function clientJobs(jobs: Job[], client: { id: string; email: string }) {
  return jobs.filter(job => job.clientId === client.id || (job.source === "booking" && job.clientId.startsWith("customer:") && !!client.email && job.clientEmail.trim().toLowerCase() === client.email.trim().toLowerCase()));
}
