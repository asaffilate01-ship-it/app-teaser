import {
  dutyAccess,
  isScoringDuty,
  type ScoringDuty,
  type ScoringTeamMember,
} from "./scoring-duties.ts";

export type DutyEvidence = {
  duties: ScoringDuty[];
  team: ScoringTeamMember[];
};

export type ScopedDutyEvidence = {
  matchId: string;
  userId: string;
  evidence: DutyEvidence | null;
  source: "verified" | "cached" | "unavailable";
  error: string | null;
};

export function currentDutyEvidence(
  snapshot: ScopedDutyEvidence | null,
  matchId: string | null,
  userId: string | null,
): ScopedDutyEvidence | null {
  return matchId && userId && snapshot?.matchId === matchId && snapshot.userId === userId
    ? snapshot
    : null;
}

/** A cache entry is not a permission grant, and malformed entries are never restored. */
export function parseDutyEvidence(value: unknown): DutyEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    !Array.isArray(row["duties"]) ||
    !row["duties"].every(isScoringDuty) ||
    !Array.isArray(row["team"]) ||
    row["team"].length > 2000
  )
    return null;
  const team: ScoringTeamMember[] = [];
  const seen = new Set<string>();
  for (const item of row["team"]) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const member = item as Record<string, unknown>;
    if (
      typeof member["userId"] !== "string" ||
      !member["userId"] ||
      seen.has(member["userId"]) ||
      typeof member["name"] !== "string" ||
      typeof member["clubRole"] !== "string" ||
      typeof member["alwaysFull"] !== "boolean" ||
      !Array.isArray(member["duties"]) ||
      !member["duties"].every(isScoringDuty)
    )
      return null;
    seen.add(member["userId"]);
    team.push({
      userId: member["userId"],
      name: member["name"],
      clubRole: member["clubRole"],
      alwaysFull: member["alwaysFull"],
      duties: [...new Set(member["duties"])],
    });
  }
  const duties = [...new Set(row["duties"])];
  return { duties, team: duties.length ? team : [] };
}

/** A cloud match with unknown duties is not a lead scorer and not a confirmed follower. */
export function scorerDutyDisposition(
  cloudMatchId: string | null,
  duties: readonly ScoringDuty[] | null,
) {
  const access = dutyAccess(cloudMatchId ? (duties ?? []) : ["lead"]);
  const follower = Boolean(cloudMatchId && duties !== null && !access.recordBalls);
  return { access, follower };
}

/** Never discard local changes just because a previously active scorer became a follower. */
export function mayFollowRemoteScore(follower: boolean, pendingCount: number | null): boolean {
  return follower && pendingCount === 0;
}
