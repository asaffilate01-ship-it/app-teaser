export type AnalysisReadScope = {
  id: string;
  owner_organisation_id: string | null;
  updated_at: string;
};

/** Verify the same selected match and account before exposing a paged read. */
export function requireAnalysisReadScope(
  scope: AnalysisReadScope | null,
  matchId: string,
  organisationId: string,
  revision?: string,
): string {
  if (
    !matchId ||
    !organisationId ||
    scope?.id !== matchId ||
    scope.owner_organisation_id !== organisationId ||
    !Number.isFinite(Date.parse(scope.updated_at)) ||
    (revision !== undefined && scope.updated_at !== revision)
  )
    throw new Error("Match scope or revision changed. Refresh the analysis.");
  return scope.updated_at;
}

/** Superseded or voided deliveries can leave gaps; ordering must still be unique. */
export function requireAnalysisDeliveryOrder(
  rows: readonly { id: string; match_id: string; sequence: number }[],
  matchId: string,
): void {
  let previous = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    if (
      !row.id ||
      seen.has(row.id) ||
      row.match_id !== matchId ||
      !Number.isSafeInteger(row.sequence) ||
      row.sequence <= previous
    )
      throw new Error("Match deliveries could not be verified. Refresh the analysis.");
    seen.add(row.id);
    previous = row.sequence;
  }
}
