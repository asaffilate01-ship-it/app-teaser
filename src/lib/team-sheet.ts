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
