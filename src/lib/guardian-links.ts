export type GuardianRelationship = "parent" | "guardian" | "carer";

export interface GuardianIdentity {
  organisation_id: string;
  player_id: string;
  user_id: string;
  relationship: string;
}

export function validGuardianRelationship(value: string): value is GuardianRelationship {
  return value === "parent" || value === "guardian" || value === "carer";
}

export function guardianLinkIssue(input: {
  playerId: string;
  memberId: string;
  memberStatus: string | undefined;
  relationship: string;
  existing: boolean;
}): string | null {
  if (!input.playerId || !input.memberId) return "Choose a player and guardian.";
  if (input.memberStatus !== "active") return "Choose an active club member.";
  if (!validGuardianRelationship(input.relationship)) return "Choose a valid relationship.";
  if (input.existing) return "This member is already linked to the player.";
  return null;
}

export function confirmedGuardianLink(
  row: (GuardianIdentity & { id: string }) | null,
  expected: GuardianIdentity,
  id?: string,
): boolean {
  return (
    row !== null &&
    Boolean(row.id) &&
    (id === undefined || row.id === id) &&
    row.organisation_id === expected.organisation_id &&
    row.player_id === expected.player_id &&
    row.user_id === expected.user_id &&
    row.relationship === expected.relationship
  );
}
