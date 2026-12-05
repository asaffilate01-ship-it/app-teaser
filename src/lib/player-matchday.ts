import { clubEventsIcs, eventSquad } from "./club-office.ts";

type MatchdayEvent = {
  id: string;
  organisation_id: string;
  team_id: string | null;
  starts_at: string;
  cancelled_at: string | null;
  selection_published_at: string | null;
};

type MatchdayTeam = {
  id: string;
  playerIds: readonly string[];
  external?: boolean;
};

/** Only schedule events for linked players in the current club and eligible squad. */
export function personalMatchdayEvents<T extends MatchdayEvent>(input: {
  organisationId: string;
  events: readonly T[];
  teams: readonly MatchdayTeam[];
  clubPlayerIds: readonly string[];
  linkedPlayerIds: readonly string[];
  now: number;
}): { event: T; playerIds: string[] }[] {
  if (!Number.isFinite(input.now)) return [];
  const own = new Set(input.linkedPlayerIds.filter(Boolean));
  return input.events
    .filter(
      (event) =>
        event.organisation_id === input.organisationId &&
        !event.cancelled_at &&
        Number.isFinite(Date.parse(event.starts_at)) &&
        Date.parse(event.starts_at) >= input.now,
    )
    .map((event) => ({
      event,
      playerIds: eventSquad(event.team_id, input.teams, input.clubPlayerIds).filter((id) =>
        own.has(id),
      ),
    }))
    .filter((entry) => entry.playerIds.length > 0)
    .sort(
      (a, b) =>
        Date.parse(a.event.starts_at) - Date.parse(b.event.starts_at) ||
        a.event.id.localeCompare(b.event.id),
    );
}

/** A draft team sheet must never appear as a selection in the member's dashboard. */
export function personalPublishedPick<
  T extends {
    organisation_id: string;
    event_id: string;
    player_id: string;
  },
>(event: MatchdayEvent, playerId: string, picks: readonly T[]): T | undefined {
  if (!event.selection_published_at || event.cancelled_at) return undefined;
  const matches = picks.filter(
    (pick) =>
      pick.organisation_id === event.organisation_id &&
      pick.event_id === event.id &&
      pick.player_id === playerId,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export type PersonalSchedulePeriod = 7 | 30 | 90;

/** A stale or unknown profile never silently widens to all linked players. */
export function personalScheduleView<T extends MatchdayEvent>(
  schedule: readonly { event: T; playerIds: string[] }[],
  playerId: string,
  now: number,
  days: PersonalSchedulePeriod,
) {
  if (!Number.isFinite(now)) return [];
  const until = now + days * 86_400_000;
  return schedule
    .filter(({ event }) => {
      const start = Date.parse(event.starts_at);
      return start >= now && start < until;
    })
    .map(({ event, playerIds }) => ({
      event,
      playerIds: playerId ? playerIds.filter((id) => id === playerId) : playerIds,
    }))
    .filter(({ playerIds }) => playerIds.length > 0);
}

/** Only project already scoped event fields. Never export player IDs, notes or selections. */
export function personalScheduleIcs<
  T extends MatchdayEvent & {
    title: string;
    ends_at?: string | null;
    location?: string | null;
  },
>(input: {
  organisationId: string;
  events: readonly T[];
  teams: readonly MatchdayTeam[];
  clubPlayerIds: readonly string[];
  linkedPlayerIds: readonly string[];
  playerId: string;
  days: PersonalSchedulePeriod;
  now: number;
}) {
  const schedule = personalScheduleView(
    personalMatchdayEvents(input),
    input.playerId,
    input.now,
    input.days,
  );
  return clubEventsIcs(
    schedule.map(({ event }) => ({
      id: event.id,
      title: event.title,
      starts_at: event.starts_at,
      ends_at: event.ends_at ?? null,
      location: event.location ?? null,
    })),
    new Date(input.now),
  );
}
