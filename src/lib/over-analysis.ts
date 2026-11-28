import { overProgression, type InsightBall } from "./match-insights.ts";
import { toCsv } from "./stats-export.ts";

export function overAnalysisRows(balls: InsightBall[], ballsPerOver = 6) {
  if (!Number.isSafeInteger(ballsPerOver) || ballsPerOver < 1) return [];
  let previousLegalBalls = 0;
  let totalWickets = 0;
  return overProgression(balls, ballsPerOver).map((point) => {
    const legalInOver = point.legalBalls - previousLegalBalls;
    previousLegalBalls = point.legalBalls;
    totalWickets += point.wickets;
    const overs = Math.floor(point.legalBalls / ballsPerOver);
    const remainder = point.legalBalls % ballsPerOver;
    return {
      over: point.over,
      legalInOver,
      runs: point.runs,
      wickets: point.wickets,
      totalRuns: point.totalRuns,
      totalWickets,
      oversBowled: `${overs}.${remainder}`,
      runRate: point.legalBalls > 0 ? point.runRate : null,
    };
  });
}

export type OverAnalysisRow = ReturnType<typeof overAnalysisRows>[number];

export function overAnalysisCsv(rows: readonly OverAnalysisRow[]): string {
  return toCsv([
    [
      "Over",
      "Legal balls in over",
      "Runs",
      "Wickets",
      "Total runs",
      "Total wickets",
      "Overs bowled",
      "Run rate",
    ],
    ...rows.map((row) => [
      row.over,
      row.legalInOver,
      row.runs,
      row.wickets,
      row.totalRuns,
      row.totalWickets,
      row.oversBowled,
      row.runRate?.toFixed(2) ?? "",
    ]),
  ]);
}
