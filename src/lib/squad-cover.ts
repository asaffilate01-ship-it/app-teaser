import { verifiedClubAvailability } from "./availability-planner.ts";
import type { Availability } from "./club-office.ts";

type Fixture = {
  id: string;
  organisation_id: string;
  kind: string;
  starts_at: string;
  ends_at: string | null;
  cancelled_at?: string | null;
  selection_published_at?: string | null;
  title?: string;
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

export type SelectionPublication = "draft" | "published" | "unknown";

export type SelectionCommitment = {
  eventId: string;
  title: string;
  startsAt: string | null;
  timing: Exclude<FixtureTiming, "separate">;
  publication: SelectionPublication;
};

type Commitments = {
  clashes: string[];
  uncertain: string[];
  details: SelectionCommitment[];
};

function emptyCommitments(): Commitments {
  return { clashes: [], uncertain: [], details: [] };
}

function publicationOf(event: Fixture | undefined): SelectionPublication {
  if (event?.selection_published_at === null) return "draft";
  if (
    typeof event?.selection_published_at === "string" &&
    Number.isFinite(Date.parse(event.selection_published_at))
  )
    return "published";
  return "unknown";
}

export function selectionCommitmentLabel(item: SelectionCommitment): string {
  const publication =
    item.publication === "published"
      ? "Published selection"
      : item.publication === "draft"
        ? "Draft selection"
        : "Publication unverified";
  return publication + (item.timing === "overlap" ? " · fixture overlap" : " · timing unverified");
}

export function selectionCommitments(
  event: Fixture,
  events: readonly Fixture[],
  picks: readonly Pick[],
): Map<string, Commitments> {
  const otherEvents = new Map<string, Fixture[]>();
  for (const item of events) {
    if (item.organisation_id !== event.organisation_id || item.id === event.id) continue;
    const rows = otherEvents.get(item.id) ?? [];
    rows.push(item);
    otherEvents.set(item.id, rows);
  }
  const result = new Map<string, Commitments>();
  for (const pick of picks) {
    if (
      pick.organisation_id !== event.organisation_id ||
      pick.event_id === event.id ||
      !["playing", "twelfth", "reserve"].includes(pick.slot)
    )
      continue;
    const matching = otherEvents.get(pick.event_id);
    const other = matching?.length === 1 ? matching[0] : undefined;
    if (other && (other.cancelled_at || !["match", "tournament"].includes(other.kind))) continue;
    const timing = other ? fixtureTimingRelation(event, other) : "unknown";
    if (timing === "separate") continue;
    const row = result.get(pick.player_id) ?? emptyCommitments();
    if (row.details.some((item) => item.eventId === pick.event_id)) continue;
    const target = timing === "overlap" ? row.clashes : row.uncertain;
    target.push(pick.event_id);
    row.details.push({
      eventId: pick.event_id,
      title: other?.title?.trim() || "Other fixture",
      startsAt: other && Number.isFinite(Date.parse(other.starts_at)) ? other.starts_at : null,
      timing,
      publication: publicationOf(other),
    });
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
    const other = commitments.get(playerId) ?? emptyCommitments();
    const publishedOverlap = other.details.some(
      (item) => item.publication === "published" && item.timing === "overlap",
    );
    const state: CoverState =
      reply === "unavailable" || publishedOverlap
        ? "unavailable"
        : reply === "available" &&
            !duplicateReply &&
            !other.details.length &&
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
  const playingCommitments = playing.flatMap((playerId) => {
    const details = commitments.get(playerId)?.details ?? [];
    return details.length ? [{ playerId, details }] : [];
  });
  return { openPlaces, playingForReview, playingCommitments, candidates };
}
