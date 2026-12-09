export interface VolunteerJob {
  id: string;
  title: string;
  starts_at: string;
  places: number;
  notes: string | null;
  cancelled_at: string | null;
}

export interface VolunteerSignup {
  id: string;
  job_id: string;
  user_id: string;
}

export type VolunteerFilter = "all" | "needed" | "mine" | "full";

/** Only loaded, authorised jobs; the RPC remains responsible for accepting sign-ups. */
export function volunteerRoster(
  jobs: readonly VolunteerJob[],
  signups: readonly VolunteerSignup[],
  userId: string,
  now: number,
) {
  if (!Number.isFinite(now)) return [];
  const grouped = new Map<string, VolunteerSignup[]>();
  for (const signup of signups) {
    const list = grouped.get(signup.job_id) ?? [];
    list.push(signup);
    grouped.set(signup.job_id, list);
  }
  return jobs
    .filter(
      (job) =>
        !job.cancelled_at &&
        Number.isFinite(Date.parse(job.starts_at)) &&
        Date.parse(job.starts_at) >= now - 6 * 3_600_000 &&
        Number.isSafeInteger(job.places) &&
        job.places > 0,
    )
    .map((job) => {
      const names = grouped.get(job.id) ?? [];
      return {
        job,
        names,
        mine: names.find((signup) => signup.user_id === userId),
        remaining: Math.max(0, job.places - names.length),
      };
    })
    .sort(
      (a, b) =>
        Date.parse(a.job.starts_at) - Date.parse(b.job.starts_at) ||
        a.job.id.localeCompare(b.job.id),
    );
}

export function filterVolunteerRoster(
  roster: ReturnType<typeof volunteerRoster>,
  filter: VolunteerFilter,
  search: string,
) {
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return roster.filter((row) => {
    if (filter === "needed" && row.remaining === 0) return false;
    if (filter === "full" && row.remaining > 0) return false;
    if (filter === "mine" && !row.mine) return false;
    return words.every((word) => row.job.title.toLowerCase().includes(word));
  });
}

export function validVolunteerJob(input: {
  title: string;
  starts_at: string;
  places: number;
  notes: string | null;
}): boolean {
  return (
    input.title.trim().length >= 2 &&
    input.title.trim().length <= 80 &&
    Number.isFinite(Date.parse(input.starts_at)) &&
    Number.isSafeInteger(input.places) &&
    input.places >= 1 &&
    input.places <= 50 &&
    (input.notes?.length ?? 0) <= 500
  );
}
