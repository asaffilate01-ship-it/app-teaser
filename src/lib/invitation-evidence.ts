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

/** The invite RPC returns the count of newly inserted or re-opened invitations. */
export function requireInvitationCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    throw new Error("No new invitations were confirmed. Refresh and check their status.");
  return value;
}
