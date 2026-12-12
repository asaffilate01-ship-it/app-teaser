/** Match the existing respond_competition_invite RPC contract. */
export const invitationTeamLimit = 12;

export function invitationResponseTeams(accept: boolean, picked: readonly string[]): string[] {
  if (!accept) return [];
  const teams = [...new Set(picked)];
  if (!teams.length || teams.length > invitationTeamLimit || teams.some((id) => !id.trim()))
    throw new Error("Select between 1 and 12 eligible teams.");
  return teams;
}

type ResponseStatus = "accepted" | "declined" | "withdrawn";

/** A successful void RPC is not proof that the expected invitation state was recorded. */
export function confirmInvitationResponse(
  row: unknown,
  inviteId: string,
  status: ResponseStatus,
  teamIds: readonly string[] = [],
): void {
  const fail = () => {
    throw new Error("Invitation response could not be verified. Refresh before retrying.");
  };
  if (!row || typeof row !== "object") return fail();
  const record = row as { id?: unknown; status?: unknown; team_ids?: unknown };
  if (record.id !== inviteId || record.status !== status) return fail();
  if (status !== "accepted") return;
  const expected = new Set(invitationResponseTeams(true, teamIds));
  const actual = record.team_ids;
  if (!Array.isArray(actual) || actual.length !== expected.size) return fail();
  if (new Set(actual).size !== expected.size || actual.some((id) => !expected.has(id)))
    return fail();
}
