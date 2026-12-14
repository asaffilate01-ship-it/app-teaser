import { personalMatchdayEvents, personalPublishedPick } from "./player-matchday.ts";
import { personalReplyOpen } from "./personal-cricket.ts";
import { verifiedClubAvailability } from "./availability-planner.ts";
import type { ClubOfficeData } from "./club-office-cloud.ts";

export type MatchdayAction = {
  id: string;
  playerId: string;
  eventId?: string;
  destination: "events" | "selection" | "travel" | "store";
  kind: "reply" | "selection-review" | "lift-request" | "overdue-kit";
  title: string;
  detail: string;
  due: number;
  urgent: boolean;
};

/** Local decision support, not a model, a medical assessment or a selection decision. */
export function buildMatchdayActions(input: {
  organisationId: string;
  playerIds: readonly string[];
  teams: readonly { id: string; playerIds: readonly string[]; external?: boolean }[];
  data: Pick<
    ClubOfficeData,
    "myPlayerIds" | "events" | "availability" | "selections" | "rides" | "rideBookings" | "loans"
  >;
  now: number;
  today: string;
}): MatchdayAction[] {
  const { organisationId, data, now } = input;
  if (!Number.isFinite(now)) return [];
  const allowed = new Set(input.playerIds);
  const own = new Set(data.myPlayerIds.filter((id) => allowed.has(id)));
  const schedule = personalMatchdayEvents({
    organisationId,
    events: data.events,
    teams: input.teams,
    clubPlayerIds: input.playerIds,
    linkedPlayerIds: [...own],
    now,
  });
  const actions = new Map<string, MatchdayAction>();
  const add = (action: MatchdayAction) => actions.set(action.id, action);
  const horizon = now + 14 * 86_400_000;
  const replies = verifiedClubAvailability(organisationId, data.availability);
  const replyCounts = new Map<string, Map<string, number>>();
  for (const reply of data.availability) {
    if (reply.organisation_id !== organisationId || !own.has(reply.player_id)) continue;
    const players = replyCounts.get(reply.event_id) ?? new Map<string, number>();
    players.set(reply.player_id, (players.get(reply.player_id) ?? 0) + 1);
    replyCounts.set(reply.event_id, players);
  }
  for (const { event, playerIds } of schedule) {
    const start = Date.parse(event.starts_at);
    if (start >= horizon) continue;
    const deadline = event.reply_by ? Date.parse(event.reply_by) : start;
    const due = Number.isFinite(deadline) ? Math.min(deadline, start) : start;
    for (const playerId of playerIds) {
      const status = replies.get(event.id)?.get(playerId);
      const pick = personalPublishedPick(event, playerId, data.selections);
      const ambiguous = (replyCounts.get(event.id)?.get(playerId) ?? 0) > 1;
      if (ambiguous || (personalReplyOpen(event, now) && (!status || status === "maybe"))) {
        add({
          id: `reply:${event.id}:${playerId}`,
          playerId,
          eventId: event.id,
          destination: "events",
          kind: "reply",
          title: event.title,
          detail: ambiguous
            ? "Multiple availability records need review. Refresh and ask club staff before replying."
            : status === "maybe"
              ? "Review your tentative reply."
              : "Send an availability reply.",
          due,
          urgent: due - now <= 86_400_000,
        });
      } else if (pick?.slot === "playing" && status !== "available") {
        add({
          id: `selection:${event.id}:${playerId}`,
          playerId,
          eventId: event.id,
          destination: "selection",
          kind: "selection-review",
          title: event.title,
          detail: "You are selected to play without a verified available reply. Review with staff.",
          due: start,
          urgent: start - now <= 86_400_000,
        });
      }
      const rides = data.rides.filter(
        (row) =>
          row.organisation_id === organisationId && row.event_id === event.id && !row.cancelled_at,
      );
      for (const ride of rides) {
        const pending = data.rideBookings.some(
          (row) =>
            row.organisation_id === organisationId &&
            row.ride_id === ride.id &&
            row.player_id === playerId &&
            row.status === "requested",
        );
        if (!pending) continue;
        const direction = { to: "outbound", from: "return", both: "return trip" }[
          ride.direction as "to" | "from" | "both"
        ];
        add({
          id: `lift:${ride.id}:${playerId}`,
          playerId,
          eventId: event.id,
          destination: "travel",
          kind: "lift-request",
          title: event.title,
          detail: direction
            ? `Your ${direction} lift request is awaiting confirmation.`
            : "Your lift request is awaiting confirmation.",
          due: start,
          urgent: start - now <= 86_400_000,
        });
      }
    }
  }
  for (const loan of data.loans) {
    if (
      loan.organisation_id !== organisationId ||
      !own.has(loan.player_id) ||
      loan.returned_at ||
      !loan.due_back_on ||
      !/^\d{4}-\d{2}-\d{2}$/.test(loan.due_back_on) ||
      loan.due_back_on >= input.today
    )
      continue;
    const due = Date.parse(loan.due_back_on + "T00:00:00Z");
    if (!Number.isFinite(due)) continue;
    add({
      id: `loan:${loan.id}`,
      playerId: loan.player_id,
      destination: "store",
      kind: "overdue-kit",
      title: "Overdue borrowed kit",
      detail: `Return due ${loan.due_back_on}. Review your equipment record.`,
      due,
      urgent: true,
    });
  }
  return [...actions.values()].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || a.due - b.due || a.id.localeCompare(b.id),
  );
}
