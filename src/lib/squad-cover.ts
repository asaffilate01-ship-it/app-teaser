import { verifiedClubAvailability } from "./availability-planner.ts";
import type { Availability } from "./club-office.ts";

type Fixture = {
  id: string;
  organisation_id: string;
  kind: string;
  starts_at: string;
  ends_at: string | null;
  cancelled_at?: string | null;
};

type Pick = {
  organisation_id: string;
  event_id: string;
  player_id: string;
  slot: string;
};

type Reply = {
  organisation_id: string;
  event_id: string;
  player_id: string;
  status: string;
};

export type FixtureTiming = "overlap" | "separate" | "unknown";

/** Never invent a duration to clear a potential commitment. */
export function fixtureTimingRelation(a: Fixture, b: Fixture): FixtureTiming {
  const startA = Date.parse(a.starts_at);
  const startB = Date.parse(b.starts_at);
  if (!Number.isFinite(startA) || !Number.isFinite(startB)) return "unknown";
  if (startA === startB) return "overlap";
  const earlier = startA < startB ? a : b;
  const earlierStart = Math.min(startA, startB);
  const laterStart = Math.max(startA, startB);
  const earlierEnd = Date.parse(earlier.ends_at ?? "");
  if (!Number.isFinite(earlierEnd) || earlierEnd <= earlierStart) return "unknown";
  return earlierEnd > laterStart ? "overlap" : "separate";
}

type Commitments = { clashes: string[]; uncertain: string[] };

export function selectionCommitments(
  event: Fixture,
  events: readonly Fixture[],
  picks: readonly Pick[],
): Map<string, Commitments> {
  const otherEvents = new Map(
    events
      .filter((item) => item.organisation_id === event.organisation_id && item.id !== event.id)
      .map((item) => [item.id, item]),
  );
  const result = new Map<string, Commitments>();
  for (const pick of picks) {
    if (
      pick.organisation_id !== event.organisation_id ||
      pick.event_id === event.id ||
      !["playing", "twelfth", "reserve"].includes(pick.slot)
    )
      continue;
    const other = otherEvents.get(pick.event_id);
    if (other && (other.cancelled_at || !["match", "tournament"].includes(other.kind))) continue;
    const timing = other ? fixtureTimingRelation(event, other) : "unknown";
    if (timing === "separate") continue;
    const row = result.get(pick.player_id) ?? { clashes: [], uncertain: [] };
    const target = timing === "overlap" ? row.clashes : row.uncertain;
    if (!target.includes(pick.event_id)) target.push(pick.event_id);
    result.set(pick.player_id, row);
  }
  return result;
}

export type CoverState = "available" | "review" | "unavailable";
export type CoverRole = "unselected" | "twelfth" | "reserve" | "ambiguous";

export interface CoverCandidate {
  playerId: string;
  role: CoverRole;
  reply: Availability | null;
  state: CoverState;
  commitments: Commitments;
  duplicateReply: boolean;
}

/** Advisory roster support, never a selection decision or acceptance of a team invitation. */
export function buildSquadCover(input: {
  event: Fixture;
  events: readonly Fixture[];
  picks: readonly Pick[];
  replies: readonly Reply[];
  squad: readonly string[];
  sideSize: number;
}) {
  const { event, events, picks, replies, squad } = input;
  const eligible = new Set(squad.filter(Boolean));
  const scoped = picks.filter(
    (pick) => pick.organisation_id === event.organisation_id && pick.event_id === event.id,
  );
  const current = new Map<string, Pick[]>();
  for (const pick of scoped) {
    const rows = current.get(pick.player_id) ?? [];
    rows.push(pick);
    current.set(pick.player_id, rows);
  }
  const verified = verifiedClubAvailability(event.organisation_id, replies).get(event.id);
  const replyCounts = new Map<string, number>();
  for (const reply of replies) {
    if (reply.organisation_id !== event.organisation_id || reply.event_id !== event.id) continue;
    replyCounts.set(reply.player_id, (replyCounts.get(reply.player_id) ?? 0) + 1);
  }
  const commitments = selectionCommitments(event, events, picks);
  const playing = [...eligible].filter((id) => current.get(id)?.some((p) => p.slot === "playing"));
  const candidates: CoverCandidate[] = [];
  for (const playerId of eligible) {
    const rows = current.get(playerId) ?? [];
    if (rows.some((pick) => pick.slot === "playing")) continue;
    const slot = rows[0]?.slot;
    const role: CoverRole =
      rows.length === 0
        ? "unselected"
        : rows.length === 1 && (slot === "reserve" || slot === "twelfth")
          ? slot
          : "ambiguous";
    const reply = verified?.get(playerId) ?? null;
    const duplicateReply = (replyCounts.get(playerId) ?? 0) > 1;
    const other = commitments.get(playerId) ?? { clashes: [], uncertain: [] };
    const state: CoverState =
      reply === "unavailable" || other.clashes.length > 0
        ? "unavailable"
        : reply === "available" &&
            !duplicateReply &&
            !other.uncertain.length &&
            role !== "ambiguous"
          ? "available"
          : "review";
    candidates.push({ playerId, role, reply, state, commitments: other, duplicateReply });
  }
  const stateRank: Record<CoverState, number> = { available: 0, review: 1, unavailable: 2 };
  const roleRank: Record<CoverRole, number> = {
    twelfth: 0,
    reserve: 1,
    unselected: 2,
    ambiguous: 3,
  };
  candidates.sort(
    (a, b) =>
      stateRank[a.state] - stateRank[b.state] ||
      roleRank[a.role] - roleRank[b.role] ||
      a.playerId.localeCompare(b.playerId),
  );
  const openPlaces = Math.max(0, input.sideSize - playing.length);
  const playingForReview = playing.filter(
    (id) =>
      verified?.get(id) !== "available" ||
      (replyCounts.get(id) ?? 0) > 1 ||
      (current.get(id)?.length ?? 0) !== 1 ||
      commitments.has(id),
  );
  return { openPlaces, playingForReview, candidates };
}
