import { grossBallTotal, wagonWheel, type InsightBall } from "./match-insights.ts";

const ratio = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? (numerator * 100) / denominator : null;

/** Evidence from recorded deliveries, not player ability predictions. */
export function inningsCoachingEvidence(balls: InsightBall[]) {
  const legal = balls.filter((ball) => ball.legal);
  const dotBalls = legal.filter((ball) => grossBallTotal(ball) === 0).length;
  const extras = balls.reduce(
    (sum, ball) => sum + ball.wide + ball.noBall + ball.bye + ball.legBye + (ball.penalty ?? 0),
    0,
  );
  const wideNoBallRuns = balls.reduce((sum, ball) => sum + ball.wide + ball.noBall, 0);
  const total = balls.reduce((sum, ball) => sum + grossBallTotal(ball), 0);
  const fourSixRuns = balls.reduce(
    (sum, ball) => sum + (ball.batterRuns === 4 || ball.batterRuns === 6 ? ball.batterRuns : 0),
    0,
  );
  const wheel = wagonWheel(balls);
  return {
    deliveries: balls.length,
    legalBalls: legal.length,
    dotBalls,
    dotBallPercent: ratio(dotBalls, legal.length),
    extras,
    wideNoBallRuns,
    extraPercent: ratio(extras, total),
    fourSixRuns,
    fourSixPercent: ratio(fourSixRuns, total),
    placedRuns: wheel.placedRuns,
    unplacedRuns: wheel.unplacedRuns,
    placementPercent: ratio(wheel.placedRuns, wheel.placedRuns + wheel.unplacedRuns),
  };
}
