/** An invitation search is valid only for the competition and filters that produced it. */
export function invitationSearchKey(competitionId: string, query: string, country: string) {
  return JSON.stringify([competitionId, query.trim(), country]);
}

export function eligibleInvitationTeams(
  picked: readonly string[],
  teams: readonly { id: string; external?: boolean }[],
): string[] {
  const eligible = new Set(teams.filter((team) => !team.external).map((team) => team.id));
  return [...new Set(picked)].filter((id) => eligible.has(id));
}

/** Do not coerce strings, booleans or missing RPC results into successful counts. */
export function readInvitationCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error("Invitation count could not be verified. Refresh and check its status.");
  return value;
}

/** The invite RPC returns the count of newly inserted or re-opened invitations. */
export function requireInvitationCount(value: unknown): number {
  const count = readInvitationCount(value);
  if (count === 0)
    throw new Error("No new invitations were confirmed. Refresh and check their status.");
  return count;
}

export function invitationSummary(rows: readonly { status: string }[]): {
  pending: number;
  accepted: number;
  closed: number;
  unknown: number;
} {
  const result = { pending: 0, accepted: 0, closed: 0, unknown: 0 };
  for (const row of rows) {
    if (row.status === "pending") result.pending++;
    else if (row.status === "accepted") result.accepted++;
    else if (row.status === "declined" || row.status === "withdrawn") result.closed++;
    else result.unknown++;
  }
  return result;
}

export type InvitationFilter = "all" | "pending" | "accepted" | "closed";

export function matchesInvitationFilter(status: string, filter: InvitationFilter): boolean {
  if (filter === "all") return true;
  if (filter === "closed") return status === "declined" || status === "withdrawn";
  return status === filter;
}
