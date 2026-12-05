export type TeamPickSlot = "playing" | "twelfth" | "reserve";

export interface TeamPickKey {
  organisation_id: string;
  event_id: string;
  player_id: string;
}

export interface TeamPickFields {
  slot: string;
  batting_order: number | null;
  captain: boolean;
  wicketkeeper: boolean;
}

export type TeamPick = TeamPickKey & TeamPickFields & { id: string };

export function sameTeamPickScope(row: TeamPickKey, key: TeamPickKey): boolean {
  return (
    row.organisation_id === key.organisation_id &&
    row.event_id === key.event_id &&
    row.player_id === key.player_id
  );
}

/** Moving a player out of the XI also removes their position and playing duties. */
export function teamPickSlotFields(slot: TeamPickSlot, previous: TeamPickFields | null) {
  const playing = slot === "playing" && previous?.slot === "playing";
  return {
    slot,
    batting_order: playing ? previous.batting_order : null,
    captain: playing ? previous.captain : false,
    wicketkeeper: playing ? previous.wicketkeeper : false,
  };
}

export function confirmedTeamPick(
  row: TeamPick | null,
  key: TeamPickKey,
  expected: TeamPickFields,
  previousId?: string,
): boolean {
  return (
    row !== null &&
    Boolean(row.id) &&
    sameTeamPickScope(row, key) &&
    (previousId === undefined || previousId === row.id) &&
    row.slot === expected.slot &&
    row.batting_order === expected.batting_order &&
    row.captain === expected.captain &&
    row.wicketkeeper === expected.wicketkeeper
  );
}

export function validBattingPosition(value: number | null, sideSize: number): boolean {
  return (
    Number.isSafeInteger(sideSize) &&
    sideSize >= 4 &&
    sideSize <= 15 &&
    (value === null || (Number.isSafeInteger(value) && value >= 1 && value <= sideSize))
  );
}

/** An unassigned position is permitted; invalid or repeated positions need correction. */
export function battingOrderIssues(picks: readonly TeamPickFields[], sideSize: number): string[] {
  const used = new Set<number>();
  const repeated = new Set<number>();
  let invalid = 0;
  for (const pick of picks) {
    const position = pick.batting_order;
    if (position === null) continue;
    if (pick.slot !== "playing" || !validBattingPosition(position, sideSize)) {
      invalid += 1;
      continue;
    }
    if (used.has(position)) repeated.add(position);
    used.add(position);
  }
  return [
    ...(invalid ? ["Clear or correct invalid batting positions."] : []),
    ...[...repeated]
      .sort((a, b) => a - b)
      .map((number) => `Batting position ${number} is assigned twice.`),
  ];
}

export function freeBattingPositions(
  picks: readonly TeamPick[],
  playerId: string,
  sideSize: number,
): number[] {
  if (!validBattingPosition(null, sideSize)) return [];
  const used = new Set(
    picks
      .filter((pick) => pick.slot === "playing" && pick.player_id !== playerId)
      .map((pick) => pick.batting_order),
  );
  return Array.from({ length: sideSize }, (_, index) => index + 1).filter(
    (position) => !used.has(position),
  );
}

export function orderTeamSheet<T extends TeamPick>(picks: readonly T[]): T[] {
  const position = (pick: T) =>
    pick.slot === "playing" && validBattingPosition(pick.batting_order, 15)
      ? (pick.batting_order ?? Infinity)
      : Infinity;
  return [...picks].sort(
    (a, b) => position(a) - position(b) || a.player_id.localeCompare(b.player_id),
  );
}

// Compare the entire reviewed roster, not just a count or a list of names.
export function sameReviewedTeamSheet(
  expected: readonly TeamPick[],
  actual: readonly TeamPick[],
): boolean {
  if (expected.length !== actual.length) return false;
  const byId = new Map(actual.map((pick) => [pick.id, pick]));
  if (
    byId.size !== actual.length ||
    new Set(expected.map((pick) => pick.id)).size !== expected.length
  )
    return false;
  return expected.every((pick) =>
    confirmedTeamPick(byId.get(pick.id) ?? null, pick, pick, pick.id),
  );
}

/** Structural errors must be corrected; incomplete sides and missing roles remain review warnings. */
export function teamSheetPublicationIssues(
  picks: readonly TeamPick[],
  eligiblePlayerIds: readonly string[],
  sideSize: number,
): string[] {
  const eligible = new Set(eligiblePlayerIds);
  const playing = picks.filter((pick) => pick.slot === "playing");
  const issues = battingOrderIssues(picks, sideSize);
  if (!validBattingPosition(null, sideSize)) issues.push("Choose a valid side size.");
  if (!playing.length) issues.push("Select at least one playing member.");
  if (playing.length > sideSize) issues.push("Too many players selected to play.");
  if (picks.some((pick) => !eligible.has(pick.player_id)))
    issues.push("Remove players outside the eligible squad.");
  if (new Set(picks.map((pick) => pick.player_id)).size !== picks.length)
    issues.push("Resolve duplicate player selections.");
  if (picks.some((pick) => !["playing", "twelfth", "reserve"].includes(pick.slot)))
    issues.push("Resolve invalid selection slots.");
  if (picks.some((pick) => pick.slot !== "playing" && (pick.captain || pick.wicketkeeper)))
    issues.push("Playing duties must belong to playing members.");
  if (playing.filter((pick) => pick.captain).length > 1) issues.push("Choose only one captain.");
  if (playing.filter((pick) => pick.wicketkeeper).length > 1)
    issues.push("Choose only one wicketkeeper.");
  return issues;
}

type PublishedEvent = {
  id: string;
  organisation_id: string;
  cancelled_at: string | null;
  selection_published_at: string | null;
};

export function confirmedTeamSheetPublication(
  row: PublishedEvent | null,
  event: Pick<PublishedEvent, "id" | "organisation_id">,
  expected: string | null,
): boolean {
  if (
    !row ||
    row.id !== event.id ||
    row.organisation_id !== event.organisation_id ||
    row.cancelled_at
  )
    return false;
  if (expected === null || row.selection_published_at === null)
    return row.selection_published_at === expected;
  const actual = Date.parse(row.selection_published_at);
  return Number.isFinite(actual) && actual === Date.parse(expected);
}
