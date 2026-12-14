export type AnalysisMediaLink = {
  delivery_id: string;
  asset_id: string;
  offset_start_ms: number;
  offset_end_ms: number;
};

/** Use the actual composite key, not a fabricated database ID. */
export function keyedAnalysisMediaLink(
  link: AnalysisMediaLink,
  allowedDeliveries: ReadonlySet<string>,
): AnalysisMediaLink & { id: string } {
  if (
    !link ||
    typeof link.delivery_id !== "string" ||
    !link.delivery_id.trim() ||
    !allowedDeliveries.has(link.delivery_id) ||
    typeof link.asset_id !== "string" ||
    !link.asset_id.trim() ||
    !Number.isSafeInteger(link.offset_start_ms) ||
    !Number.isSafeInteger(link.offset_end_ms) ||
    link.offset_start_ms < 0 ||
    link.offset_end_ms <= link.offset_start_ms
  )
    throw new Error("Linked video evidence could not be verified. Refresh the analysis.");
  return { ...link, id: JSON.stringify([link.delivery_id, link.asset_id]) };
}

/** A changed cut is not the clip the coach selected. */
export function requireSameAnalysisMediaLink(
  expected: AnalysisMediaLink,
  current: AnalysisMediaLink | null,
): void {
  const allowed = new Set([expected.delivery_id]);
  const selected = keyedAnalysisMediaLink(expected, allowed);
  if (!current) throw new Error("The linked clip is unavailable. Refresh the analysis.");
  const latest = keyedAnalysisMediaLink(current, allowed);
  if (
    latest.id !== selected.id ||
    latest.offset_start_ms !== selected.offset_start_ms ||
    latest.offset_end_ms !== selected.offset_end_ms
  )
    throw new Error("The linked clip changed. Refresh the analysis.");
}

export function requireAnalysisMediaScope(
  asset: { id: string; organisation_id: string; room_id: string } | null,
  room: { id: string; match_id: string } | null,
  assetId: string,
  organisationId: string,
  matchId: string,
): void {
  if (
    !assetId ||
    !organisationId ||
    !matchId ||
    asset?.id !== assetId ||
    asset.organisation_id !== organisationId ||
    !asset.room_id ||
    room?.id !== asset.room_id ||
    room.match_id !== matchId
  )
    throw new Error("The recording is unavailable in this match. Refresh the analysis.");
}
