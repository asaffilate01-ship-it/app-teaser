import { eventSquad, availabilitySummary, type Availability } from "./club-office.ts";

type PlannerEvent = {
  id: string;
  organisation_id: string;
  team_id: string | null;
  title: string;
  starts_at: string;
  cancelled_at: string | null;
  kind: string;
};
type PlannerTeam = { id: string; playerIds: readonly string[]; external?: boolean };
type PlannerReply = {
  organisation_id: string;
  event_id: string;
  player_id: string;
  status: string;
};
const statuses = new Set<string>(["available", "maybe", "unavailable", "waitlist"]);

export function planClubAvailability<T extends PlannerEvent>(input: {
  organisationId: string;
  events: readonly T[];
  teams: readonly PlannerTeam[];
  playerIds: readonly string[];
  replies: readonly PlannerReply[];
  now: number;
  days: 7 | 28 | 90;
}) {
  if (!Number.isFinite(input.now)) return [];
  const until = input.now + input.days * 86_400_000;
  const byEvent = new Map<string, Map<string, Availability>>();
  const conflicts = new Map<string, Set<string>>();
  for (const reply of input.replies) {
    if (reply.organisation_id !== input.organisationId || !statuses.has(reply.status)) continue;
    const answers = byEvent.get(reply.event_id) ?? new Map<string, Availability>();
    const ambiguous = conflicts.get(reply.event_id) ?? new Set<string>();
    const previous = answers.get(reply.player_id);
    if (previous && previous !== reply.status) ambiguous.add(reply.player_id);
    answers.set(reply.player_id, reply.status as Availability);
    byEvent.set(reply.event_id, answers);
    conflicts.set(reply.event_id, ambiguous);
  }
  return input.events
    .filter((event) => {
      const starts = Date.parse(event.starts_at);
      return (
        event.organisation_id === input.organisationId &&
        !event.cancelled_at &&
        (event.kind === "match" || event.kind === "tournament") &&
        starts >= input.now &&
        starts < until
      );
    })
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id))
    .map((event) => {
      const squad = eventSquad(event.team_id, input.teams, input.playerIds);
      const raw = byEvent.get(event.id);
      const ambiguous = conflicts.get(event.id);
      const answers = new Map<string, Availability>();
      for (const id of squad) {
        const value = raw?.get(id);
        if (value && !ambiguous?.has(id)) answers.set(id, value);
      }
      return { event, squad, answers, summary: availabilitySummary(squad, answers) };
    });
}
