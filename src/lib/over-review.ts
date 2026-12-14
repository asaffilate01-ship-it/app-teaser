import { summarizeInnings, type CricketMatch, type Delivery } from "./cricket.ts";

export type CompletedOverReview = {
  key: string;
  over: number;
  legalBalls: number;
  deliveryCount: number;
  netRuns: number;
  extras: number;
  deliveryWickets: number;
  wicketPenalty: number;
  boundaryScore: { runs: number; wickets: number; overs: string };
  balls: Delivery[];
  atBoundary: boolean;
};

/** Latest completed over from the canonical scorer record, never from a local timer.
 * Retirements recorded at the boundary are included in the cumulative score, not delivery wickets.
 */
export function latestCompletedOverReview(match: CricketMatch): CompletedOverReview | null {
  const innings = match.innings.at(-1);
  const bpo = match.settings.ballsPerOver;
  if (!innings || !Number.isSafeInteger(bpo) || bpo < 1 || bpo > 10) return null;

  let legal = 0;
  let start = 0;
  let completedStart = 0;
  let completedEnd = 0;
  const ids = new Set<string>();
  for (const [index, ball] of innings.deliveries.entries()) {
    if (
      !ball.id ||
      ids.has(ball.id) ||
      ball.sequence !== index + 1 ||
      ball.over !== Math.floor(legal / bpo) ||
      ball.ball !== (legal % bpo) + 1 ||
      ball.legal !== (ball.extras.wide === 0 && ball.extras.noBall === 0) ||
      ![
        ball.batterRuns,
        ball.extras.wide,
        ball.extras.noBall,
        ball.extras.bye,
        ball.extras.legBye,
        ball.extras.penalty,
        ball.wicketPenalty ?? 0,
      ].every((value) => Number.isSafeInteger(value) && value >= 0)
    )
      return null;
    ids.add(ball.id);
    if (!ball.legal) continue;
    legal += 1;
    if (legal % bpo === 0) {
      completedStart = start;
      completedEnd = index + 1;
      start = completedEnd;
    }
  }
  if (!completedEnd) return null;
  const balls = innings.deliveries.slice(completedStart, completedEnd);
  const overSummary = summarizeInnings({ ...innings, deliveries: balls, retirements: [] }, bpo);
  const boundary = summarizeInnings(
    {
      ...innings,
      deliveries: innings.deliveries.slice(0, completedEnd),
      retirements: (innings.retirements ?? []).filter((item) => item.afterBall <= completedEnd),
    },
    bpo,
  );
  if (
    !Number.isSafeInteger(overSummary.runs) ||
    !Number.isSafeInteger(overSummary.extras.total) ||
    !Number.isSafeInteger(boundary.runs)
  )
    return null;
  return {
    // Any score revision invalidates an earlier manual comparison, including corrections.
    key: JSON.stringify([
      match.id,
      innings.id,
      match.updatedAt,
      completedEnd,
      boundary.runs,
      boundary.wickets,
      overSummary.runs,
      overSummary.extras.total,
      balls.map((ball) => [
        ball.id,
        ball.bowlerId,
        ball.batterRuns,
        ball.extras,
        ball.dismissal?.type,
        ball.wicketPenalty ?? 0,
      ]),
    ]),
    over: Math.floor(legal / bpo),
    legalBalls: bpo,
    deliveryCount: balls.length,
    netRuns: overSummary.runs,
    extras: overSummary.extras.total,
    deliveryWickets: overSummary.wickets,
    wicketPenalty: balls.reduce((sum, ball) => sum + (ball.wicketPenalty ?? 0), 0),
    boundaryScore: { runs: boundary.runs, wickets: boundary.wickets, overs: boundary.overs },
    balls,
    atBoundary: completedEnd === innings.deliveries.length,
  };
}

export function compareOverTally(
  expected: CompletedOverReview["boundaryScore"],
  runs: string,
  wickets: string,
): "incomplete" | "invalid" | "matches" | "different" {
  if (!runs.trim() || !wickets.trim()) return "incomplete";
  if (!/^-?\d{1,9}$/.test(runs.trim()) || !/^\d{1,5}$/.test(wickets.trim())) return "invalid";
  return Number(runs) === expected.runs && Number(wickets) === expected.wickets
    ? "matches"
    : "different";
}
