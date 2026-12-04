export interface ClubEventPlan {
  starts_at: string;
  ends_at: string | null;
  reply_by: string | null;
  title: string;
  location: string | null;
  notes: string | null;
}

export function eventPlanIssue(plan: ClubEventPlan): string | null {
  const start = Date.parse(plan.starts_at);
  if (!Number.isFinite(start)) return "Choose a valid start time.";
  if (plan.ends_at !== null) {
    const end = Date.parse(plan.ends_at);
    if (!Number.isFinite(end) || end <= start) return "End time must be after the start.";
  }
  if (plan.reply_by !== null) {
    const reply = Date.parse(plan.reply_by);
    if (!Number.isFinite(reply) || reply > start) return "Reply deadline cannot follow the start.";
  }
  if (!plan.title.trim() || plan.title.length > 140) return "Enter an event title.";
  if ((plan.location?.length ?? 0) > 200) return "Venue is too long.";
  if ((plan.notes?.length ?? 0) > 1000) return "Instructions are too long.";
  return null;
}

/** Display a stored instant in the browser's local datetime input, not UTC. */
export function eventLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join("T");
}

export function sameEventInstant(actual: string | null, expected: string | null): boolean {
  if (actual === null || expected === null) return actual === expected;
  const timestamp = Date.parse(actual);
  return Number.isFinite(timestamp) && timestamp === Date.parse(expected);
}

export function confirmedEventPlan(
  row: (ClubEventPlan & { id: string; organisation_id: string }) | null,
  organisationId: string,
  expected: ClubEventPlan,
  id?: string,
): boolean {
  return (
    row !== null &&
    Boolean(row.id) &&
    row.organisation_id === organisationId &&
    (id === undefined || row.id === id) &&
    sameEventInstant(row.starts_at, expected.starts_at) &&
    sameEventInstant(row.ends_at, expected.ends_at) &&
    sameEventInstant(row.reply_by, expected.reply_by) &&
    row.title === expected.title &&
    row.location === expected.location &&
    row.notes === expected.notes
  );
}
