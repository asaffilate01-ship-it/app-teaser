import {
  inningsOversLimit,
  inningsTarget,
  inningsWicketLimit,
  isSuperOver,
  summarizeInnings,
  type CricketMatch,
} from "./cricket.ts";
import { predictWin, type Prediction } from "./win-predictor.ts";

export interface WinPoint {
  /** e.g. "1st 5.0" */
  label: string;
  /** Chance that the first team in `match.teams` wins. */
  firstTeamWin: number;
}

function stateFor(match: CricketMatch, inningsIndex: number, deliveriesCount: number) {
  const innings = match.innings[inningsIndex];
  if (!innings || isSuperOver(innings)) return null;
  if (!match.teams.some((team) => team.id === innings.battingTeamId)) return null;
  const maxWickets = inningsWicketLimit(match, innings);
  if (maxWickets > 10) return null;
  const balls = innings.deliveries.slice(0, deliveriesCount);
  const summary = summarizeInnings(
    {
      ...innings,
      deliveries: balls,
      retirements: (innings.retirements ?? []).filter((item) => item.afterBall <= deliveriesCount),
    },
    match.settings.ballsPerOver,
  );
  const target = inningsIndex === 1 ? inningsTarget(match, 1) : null;
  return {
    innings,
    prediction: predictWin({
      oversPerInnings: inningsOversLimit(match, innings),
      inningsPerSide: match.settings.inningsPerSide,
      ballsPerOver: match.settings.ballsPerOver,
      inningsNumber: inningsIndex + 1,
      runs: summary.runs,
      wickets: summary.wickets,
      legalBalls: summary.legalBalls,
      target,
      maxWickets,
      battingIsHome: innings.battingTeamId === match.teams[0].id,
      conditions: match.conditions,
    }),
  };
}

/** Current prediction for the live innings, from the batting side's point of view. */
export function currentPrediction(match: CricketMatch): Prediction | null {
  // A decided match (including a rain result) has no "chance" left to estimate.
  if (
    match.status === "completed" ||
    match.stoppage ||
    match.days?.atStumps ||
    match.settings.rules?.pairs
  )
    return null;
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  return innings ? (stateFor(match, index, innings.deliveries.length)?.prediction ?? null) : null;
}

/** One point per completed over (plus the latest ball) across both innings, for the win "worm". */
export function winTimeline(match: CricketMatch): WinPoint[] {
  // Historical rule/condition snapshots are not stored for each point. A revised chase target
  // must not be retroactively presented as the forecast before the rain adjustment.
  if (
    match.settings.rules?.pairs ||
    match.rain?.revisedOvers != null ||
    match.rain?.officialTarget != null
  )
    return [];
  const points: WinPoint[] = [];
  const bpo = match.settings.ballsPerOver;
  if (!Number.isSafeInteger(bpo) || bpo <= 0) return points;
  match.innings.slice(0, 2).forEach((innings, inningsIndex) => {
    const push = (count: number, label: string) => {
      const prediction = stateFor(match, inningsIndex, count)?.prediction;
      if (!prediction) return;
      const firstBatting = innings.battingTeamId === match.teams[0].id;
      points.push({
        label,
        firstTeamWin: firstBatting ? prediction.battingWin : prediction.bowlingWin,
      });
    };
    const tag = inningsIndex === 0 ? "1st" : "2nd";
    push(0, `${tag} 0.0`);
    let legal = 0;
    innings.deliveries.forEach((ball, index) => {
      if (ball.legal) legal += 1;
      const last = index === innings.deliveries.length - 1;
      if ((ball.legal && legal % bpo === 0) || last) {
        const overs = `${Math.floor(legal / bpo)}.${legal % bpo}`;
        push(index + 1, `${tag} ${overs}${ball.legal ? "" : " · extra"}`);
      }
    });
  });
  return points;
}
