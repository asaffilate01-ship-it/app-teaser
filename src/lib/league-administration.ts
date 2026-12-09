/** The editor accepts half-point increments; the database remains authoritative. */
export function pointsAdjustmentInput(
  teamId: string,
  points: string,
  reason: string,
  teamIds: readonly string[],
): { teamId: string; points: number; reason: string } | null {
  if (!teamId || !teamIds.includes(teamId) || !/^[+-]?\d+(?:\.\d+)?$/.test(points.trim()))
    return null;
  const value = Number(points);
  const detail = reason.trim();
  if (
    !Number.isFinite(value) ||
    !Number.isInteger(value * 2) ||
    value === 0 ||
    Math.abs(value) > 100 ||
    detail.length < 3 ||
    detail.length > 300
  )
    return null;
  return { teamId, points: value, reason: detail };
}

export function filterPointAdjustments<T extends { team_id: string; reason: string }>(
  rows: readonly T[],
  team: string,
  query: string,
): T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(
    (row) =>
      (!team || row.team_id === team) &&
      words.every((word) => row.reason.toLowerCase().includes(word)),
  );
}

export function confirmedRecordId(expected: string, returned: unknown): boolean {
  return Boolean(expected && returned === expected);
}
