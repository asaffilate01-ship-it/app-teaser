import {
  inningsTarget,
  isBowlerWicket,
  isSuperOver,
  type CricketMatch,
  type DismissalType,
  type FieldZone,
} from "./cricket.ts";
import { fieldAreas, zoneArea } from "./field-positions.ts";

/** One recorded ball, reduced to what the club dashboard charts need. */
export interface InsightBall {
  over: number;
  legal: boolean;
  batterRuns: number;
  wide: number;
  noBall: number;
  bye: number;
  legBye: number;
  penalty?: number;
  /** Runs deducted from the team score, not from individual batters or bowlers. */
  wicketPenalty?: number | undefined;
  strikerId: string;
  bowlerId: string;
  fieldZone: FieldZone;
  dismissalType: DismissalType | null;
  /** Optional: needed to pair batters for partnerships. */
  nonStrikerId?: string | undefined;
  /** Optional: the batter who was out (can be the non-striker, e.g. run out). */
  dismissedId?: string | undefined;
}

export interface OverPoint {
  over: number;
  runs: number;
  wickets: number;
  totalRuns: number;
  /** Legal balls bowled up to the end of this over. */
  legalBalls: number;
  runRate: number;
}

export const grossBallTotal = (ball: InsightBall) =>
  ball.batterRuns + ball.wide + ball.noBall + ball.bye + ball.legBye + (ball.penalty ?? 0);

export const ballTotal = (ball: InsightBall) => grossBallTotal(ball) - (ball.wicketPenalty ?? 0);

/** Runs, wickets and running run rate for each over that has at least one ball. */
export function overProgression(balls: InsightBall[], ballsPerOver = 6): OverPoint[] {
  const byOver = new Map<number, { runs: number; wickets: number; legal: number }>();
  for (const ball of balls) {
    const entry = byOver.get(ball.over) ?? { runs: 0, wickets: 0, legal: 0 };
    entry.runs += ballTotal(ball);
    if (ball.dismissalType) entry.wickets += 1;
    if (ball.legal) entry.legal += 1;
    byOver.set(ball.over, entry);
  }
  let totalRuns = 0;
  let totalLegal = 0;
  return [...byOver.entries()]
    .sort(([a], [b]) => a - b)
    .map(([over, entry]) => {
      totalRuns += entry.runs;
      totalLegal += entry.legal;
      const oversBowled = totalLegal / ballsPerOver;
      return {
        over: over + 1,
        runs: entry.runs,
        wickets: entry.wickets,
        totalRuns,
        legalBalls: totalLegal,
        runRate: oversBowled > 0 ? Math.round((totalRuns / oversBowled) * 100) / 100 : 0,
      };
    });
}

/** Wagon wheel segments, clockwise from just right of the keeper (right-handed batter view). */
export const wheelZones = fieldAreas;

export type WheelZone = (typeof wheelZones)[number];

export interface WagonWheel {
  zones: { zone: WheelZone; runs: number; share: number }[];
  placedRuns: number;
  unplacedRuns: number;
}

/** Bat runs by broad field area (specific positions roll up). Runs without a recorded outfield zone are counted as unplaced. */
export function wagonWheel(balls: InsightBall[]): WagonWheel {
  const totals = new Map<WheelZone, number>(wheelZones.map((zone) => [zone, 0]));
  let unplacedRuns = 0;
  for (const ball of balls) {
    if (ball.batterRuns <= 0) continue;
    const zone = zoneArea(ball.fieldZone) as WheelZone;
    if (totals.has(zone)) totals.set(zone, (totals.get(zone) ?? 0) + ball.batterRuns);
    else unplacedRuns += ball.batterRuns;
  }
  const placedRuns = [...totals.values()].reduce((sum, value) => sum + value, 0);
  return {
    zones: wheelZones.map((zone) => {
      const runs = totals.get(zone) ?? 0;
      return { zone, runs, share: placedRuns > 0 ? Math.round((runs / placedRuns) * 100) : 0 };
    }),
    placedRuns,
    unplacedRuns,
  };
}

export interface BatterLine {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
}

/** Highest run scorers; ties go to the batter who faced fewer balls. Wides are not balls faced. */
export function topBatters(balls: InsightBall[], limit = 3): BatterLine[] {
  const lines = new Map<string, BatterLine>();
  const getLine = (playerId: string): BatterLine => {
    const existing = lines.get(playerId);
    if (existing) return existing;
    const line = { playerId, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
    lines.set(playerId, line);
    return line;
  };
  for (const ball of balls) {
    const line = getLine(ball.strikerId);
    line.runs += ball.batterRuns;
    if (ball.wide === 0) line.balls += 1;
    if (ball.batterRuns === 4) line.fours += 1;
    if (ball.batterRuns === 6) line.sixes += 1;
    if (ball.dismissalType) {
      getLine(ball.dismissedId ?? ball.strikerId).out = true;
    }
  }
  return [...lines.values()].sort((a, b) => b.runs - a.runs || a.balls - b.balls).slice(0, limit);
}

export interface BowlerLine {
  playerId: string;
  wickets: number;
  runs: number;
  legalBalls: number;
  overs: string;
}

/** Best bowlers by wickets, then fewest runs conceded. Byes and leg byes are not charged. */
export function topBowlers(balls: InsightBall[], ballsPerOver = 6, limit = 3): BowlerLine[] {
  const lines = new Map<string, BowlerLine>();
  for (const ball of balls) {
    const line = lines.get(ball.bowlerId) ?? {
      playerId: ball.bowlerId,
      wickets: 0,
      runs: 0,
      legalBalls: 0,
      overs: "0.0",
    };
    line.runs += ball.batterRuns + ball.wide + ball.noBall;
    if (ball.legal) line.legalBalls += 1;
    if (ball.dismissalType && isBowlerWicket(ball.dismissalType)) line.wickets += 1;
    lines.set(ball.bowlerId, line);
  }
  return [...lines.values()]
    .map((line) => ({
      ...line,
      overs: `${Math.floor(line.legalBalls / ballsPerOver)}.${line.legalBalls % ballsPerOver}`,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, limit);
}

/** One innings worth of chart data; the cloud loader and match snapshots both produce this shape. */
export interface InsightInningsData {
  id: string;
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  target: number | null;
  balls: InsightBall[];
}

/** Turns a scorer match snapshot into chart data. Only one-innings-a-side matches get a chase target. */
export function insightsFromMatch(match: CricketMatch): InsightInningsData[] {
  return match.innings.map((innings, index) => {
    return {
      id: innings.id,
      number: innings.number,
      battingTeamId: innings.battingTeamId,
      bowlingTeamId: innings.bowlingTeamId,
      // Super Overs have their own one-over target; the chart's required-rate line only suits full innings.
      target: isSuperOver(innings) ? null : inningsTarget(match, index),
      balls: innings.deliveries.map((ball) => ({
        over: ball.over,
        legal: ball.legal,
        batterRuns: ball.batterRuns,
        wide: ball.extras.wide,
        noBall: ball.extras.noBall,
        bye: ball.extras.bye,
        legBye: ball.extras.legBye,
        penalty: ball.extras.penalty,
        wicketPenalty: ball.wicketPenalty,
        strikerId: ball.strikerId,
        nonStrikerId: ball.nonStrikerId,
        bowlerId: ball.bowlerId,
        fieldZone: ball.fieldZone,
        dismissalType: ball.dismissal?.type ?? null,
        dismissedId: ball.dismissal?.batterId,
      })),
    };
  });
}

/**
 * Required run rate at the end of each over of a chase. Null once the target is reached or no balls remain.
 */
export function requiredRateByOver(
  points: OverPoint[],
  target: number,
  maxOvers: number,
  ballsPerOver = 6,
): { over: number; rate: number | null }[] {
  const maxBalls = maxOvers * ballsPerOver;
  const validAllocation =
    Number.isFinite(maxOvers) &&
    maxOvers > 0 &&
    Number.isSafeInteger(ballsPerOver) &&
    ballsPerOver > 0 &&
    Number.isSafeInteger(maxBalls) &&
    maxBalls > 0 &&
    Number.isSafeInteger(target);
  if (!validAllocation)
    return [{ over: 0, rate: null }, ...points.map((point) => ({ over: point.over, rate: null }))];
  const start = {
    over: 0,
    rate: target > 0 ? Math.round((target / maxOvers) * 100) / 100 : null,
  };
  return [
    start,
    ...points.map((point) => {
      const ballsLeft = maxBalls - point.legalBalls;
      const runsLeft = target - point.totalRuns;
      return {
        over: point.over,
        rate:
          ballsLeft > 0 && runsLeft > 0
            ? Math.round(((runsLeft * ballsPerOver) / ballsLeft) * 100) / 100
            : null,
      };
    }),
  ];
}

export interface AllRounderLine {
  playerId: string;
  runs: number;
  balls: number;
  wickets: number;
  runsConceded: number;
  overs: string;
}

/** Players who both batted and bowled, ranked by runs plus 20 per wicket (a simple, explainable impact score). */
export function topAllRounders(
  balls: InsightBall[],
  ballsPerOver = 6,
  limit = 3,
): AllRounderLine[] {
  const batting = new Map(
    topBatters(balls, Number.POSITIVE_INFINITY).map((line) => [line.playerId, line]),
  );
  return topBowlers(balls, ballsPerOver, Number.POSITIVE_INFINITY)
    .filter((bowl) => bowl.legalBalls > 0 && batting.has(bowl.playerId))
    .map((bowl) => {
      const bat = batting.get(bowl.playerId)!;
      return {
        playerId: bowl.playerId,
        runs: bat.runs,
        balls: bat.balls,
        wickets: bowl.wickets,
        runsConceded: bowl.runs,
        overs: bowl.overs,
      };
    })
    .sort(
      (a, b) =>
        b.runs + b.wickets * 20 - (a.runs + a.wickets * 20) || a.runsConceded - b.runsConceded,
    )
    .slice(0, limit);
}

export interface ManhattanOver {
  over: number;
  /** One entry per innings, in innings order; null when that innings has no ball in this over. */
  innings: ({ runs: number; wickets: number } | null)[];
}

/** Runs and wickets per over for each innings side by side (the "Manhattan" chart). */
export function manhattan(inningsBalls: InsightBall[][], ballsPerOver = 6): ManhattanOver[] {
  const series = inningsBalls.map((balls) => overProgression(balls, ballsPerOver));
  const lastOver = Math.max(0, ...series.map((points) => points.at(-1)?.over ?? 0));
  // Index each innings once instead of rescanning its overs for every chart column.
  const byInnings = series.map((points) => new Map(points.map((point) => [point.over, point])));
  return Array.from({ length: lastOver }, (_, index) => {
    const over = index + 1;
    return {
      over,
      innings: byInnings.map((points) => {
        const point = points.get(over);
        return point ? { runs: point.runs, wickets: point.wickets } : null;
      }),
    };
  });
}

export interface WormPoint {
  over: number;
  total: number;
  /** Wickets that fell in this over. */
  wickets: number;
}

/** Cumulative score at the end of every over, starting from 0 at over 0 (the "worm"). */
export function worm(balls: InsightBall[], ballsPerOver = 6): WormPoint[] {
  return [
    { over: 0, total: 0, wickets: 0 },
    ...overProgression(balls, ballsPerOver).map((point) => ({
      over: point.over,
      total: point.totalRuns,
      wickets: point.wickets,
    })),
  ];
}

export interface Partnership {
  /** 1 for the opening stand, 2 after the first wicket, … */
  wicket: number;
  batters: [string, string | null];
  /** Runs off the bat by each batter in `batters` order. */
  contributions: [number, number];
  /** Every run scored during the stand, extras included. */
  runs: number;
  balls: number;
  unbroken: boolean;
}

/**
 * Partnerships in batting order. Each stand ends with a wicket. When the non-striker was not recorded
 * (older cloud balls) the pair is taken from the strikers seen during the stand.
 */
export function partnerships(balls: InsightBall[]): Partnership[] {
  const result: Partnership[] = [];
  let current: { order: string[]; runs: Map<string, number>; total: number; balls: number } | null =
    null;
  const start = () => ({
    order: [] as string[],
    runs: new Map<string, number>(),
    total: 0,
    balls: 0,
  });
  const close = (unbroken: boolean) => {
    if (!current || (current.balls === 0 && current.total === 0 && unbroken)) return;
    const [a, b] = current.order;
    result.push({
      wicket: result.length + 1,
      batters: [a ?? "", b ?? null],
      contributions: [current.runs.get(a ?? "") ?? 0, b ? (current.runs.get(b) ?? 0) : 0],
      runs: current.total,
      balls: current.balls,
      unbroken,
    });
  };
  for (const ball of balls) {
    current ??= start();
    for (const id of [ball.strikerId, ball.nonStrikerId]) {
      if (id && !current.order.includes(id) && current.order.length < 2) current.order.push(id);
    }
    current.runs.set(ball.strikerId, (current.runs.get(ball.strikerId) ?? 0) + ball.batterRuns);
    current.total += ballTotal(ball);
    if (ball.legal) current.balls += 1;
    if (ball.dismissalType) {
      close(false);
      current = null;
    }
  }
  close(true);
  return result.filter((stand) => stand.batters[0] !== "");
}
