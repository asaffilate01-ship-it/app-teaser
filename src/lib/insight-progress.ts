import { ballTotal, type InsightInningsData } from "./match-insights.ts";

export class InsightProgressError extends Error {
  constructor(message = "Published scores and delivery records disagree. Refresh the analysis.") {
    super(message);
    this.name = "InsightProgressError";
  }
}

/**
 * Compare the current stored scoreboard projection to delivery-derived figures.
 * Old matches may have no progress projection. A matching projection is only a
 * consistency check, not independent verification of the score or a transaction snapshot.
 */
export function verifyInsightProgress(
  innings: readonly InsightInningsData[],
  progress: unknown,
): "consistent" | "unavailable" {
  if (progress == null) return "unavailable";
  if (!Array.isArray(progress) || progress.length !== innings.length)
    throw new InsightProgressError();
  for (const [index, entry] of innings.entries()) {
    const expected: unknown = progress[index];
    if (!expected || typeof expected !== "object" || Array.isArray(expected))
      throw new InsightProgressError();
    const record = expected as Record<string, unknown>;
    const overs = record["overs"];
    if (record["battingTeamId"] !== entry.battingTeamId || !Array.isArray(overs))
      throw new InsightProgressError();

    const byOver = new Map<number, [number, number]>();
    for (const ball of entry.balls) {
      if (!Number.isSafeInteger(ball.over) || ball.over < 0 || ball.over >= overs.length)
        throw new InsightProgressError();
      const totals = byOver.get(ball.over) ?? [0, 0];
      totals[0] += ballTotal(ball);
      if (ball.dismissalType) totals[1] += 1;
      byOver.set(ball.over, totals);
    }
    for (const [over, row] of overs.entries()) {
      const totals = byOver.get(over) ?? [0, 0];
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        !Number.isSafeInteger(row[0]) ||
        !Number.isSafeInteger(row[1]) ||
        row[1] < 0 ||
        row[0] !== totals[0] ||
        row[1] !== totals[1]
      )
        throw new InsightProgressError();
    }
  }
  return "consistent";
}
