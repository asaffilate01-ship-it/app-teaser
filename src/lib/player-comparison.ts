import { topBatters, topBowlers, type InsightBall } from "./match-insights.ts";

export function battingComparison(balls: InsightBall[]) {
  return topBatters(balls, Infinity).map((line) => ({
    ...line,
    strikeRate: line.balls > 0 ? (line.runs * 100) / line.balls : null,
  }));
}

export function bowlingComparison(balls: InsightBall[], ballsPerOver: number) {
  if (!Number.isSafeInteger(ballsPerOver) || ballsPerOver < 1) return [];
  return topBowlers(balls, ballsPerOver, Infinity).map((line) => ({
    ...line,
    economy: line.legalBalls > 0 ? (line.runs * ballsPerOver) / line.legalBalls : null,
  }));
}
