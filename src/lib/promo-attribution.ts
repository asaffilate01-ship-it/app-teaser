/** An unresolved cloud match must never fall back to an unrelated club. */
export function scorerPromoOrganisation(input: {
  cloudMatchId: string | null;
  matchOwner: string | null;
  membershipIds: readonly string[];
}): string | null {
  if (input.cloudMatchId) return input.matchOwner || null;
  const memberships = [...new Set(input.membershipIds.filter(Boolean))];
  // Without a selected match, only an unambiguous club can receive credit.
  return memberships.length === 1 ? (memberships[0] ?? null) : null;
}

export function promoScopeKey(input: {
  surface: string;
  slug?: string | undefined;
  userId?: string | null | undefined;
  organisationId: string | null;
  signedIn: boolean;
  enabled: boolean;
}): string {
  return JSON.stringify([
    input.surface,
    input.slug ?? null,
    input.userId ?? null,
    input.organisationId,
    input.signedIn,
    input.enabled,
  ]);
}

export function currentScopedValue<T>(
  snapshot: { scope: string; value: T } | null,
  scope: string,
): T | null {
  return snapshot?.scope === scope ? snapshot.value : null;
}

/** A queued play belongs to the exact account present when it was recorded. */
export function promoViewerIdentityMatches(
  expected: string | null,
  actual: string | null,
): boolean {
  return expected === actual;
}
