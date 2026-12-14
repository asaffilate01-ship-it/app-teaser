type CalendarEvent = {
  id: string;
  organisation_id: string;
  starts_at: string;
  cancelled_at?: string | null;
  title: string;
  kind: string;
  team_id: string | null;
  location: string | null;
};

export function clubUpcomingEvents<T extends CalendarEvent>(
  events: readonly T[],
  organisationId: string,
  now: number,
): T[] {
  if (!Number.isFinite(now)) return [];
  return events
    .filter(
      (event) =>
        event.organisation_id === organisationId &&
        !event.cancelled_at &&
        Number.isFinite(Date.parse(event.starts_at)) &&
        Date.parse(event.starts_at) >= now - 6 * 3_600_000,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id));
}

export function filterClubEvents<T extends CalendarEvent>(
  events: readonly T[],
  input: { query: string; kind: string; teamId: string },
  teamName: (id: string) => string,
): T[] {
  const normalise = (value: string) => value.normalize("NFKC").toLowerCase().trim();
  const words = normalise(input.query).split(/\s+/).filter(Boolean);
  return events.filter((event) => {
    if (input.kind && event.kind !== input.kind) return false;
    if (input.teamId === "whole" && event.team_id !== null) return false;
    if (input.teamId && input.teamId !== "whole" && event.team_id !== input.teamId) return false;
    const labels = normalise(
      [
        event.title,
        event.location ?? "",
        event.team_id ? teamName(event.team_id) : "Whole club",
      ].join(" "),
    );
    return words.every((word) => labels.includes(word));
  });
}

/** Focus an already scoped calendar on one exact record. Missing or duplicate
 * targets never widen automatically to unrelated events.
 */
export function focusedClubEvents<T extends CalendarEvent>(
  events: readonly T[],
  eventId: string,
): T[] {
  if (!eventId) return [...events];
  const matches = events.filter((event) => event.id === eventId);
  return matches.length === 1 ? matches : [];
}
