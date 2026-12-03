import { eventSquad } from "./club-office.ts";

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
  return picks.find(
    (pick) =>
      pick.organisation_id === event.organisation_id &&
      pick.event_id === event.id &&
      pick.player_id === playerId,
  );
}
