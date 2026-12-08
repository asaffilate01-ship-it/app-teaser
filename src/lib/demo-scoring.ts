import {
  allowedDismissals,
  currentInnings,
  inningsBallLimit,
  inningsTarget,
  inningsWicketLimit,
  matchResult,
  nextInningsPlan,
  summarizeInnings,
  type CricketMatch,
  type Extras,
  type DismissalType,
  type ShotOutcome,
} from "./cricket.ts";

type PracticeBall = {
  value: string;
  label: string;
  runs: number;
  extras?: Partial<Extras>;
  dismissal?: DismissalType;
  outcome?: ShotOutcome;
};

const batting: PracticeBall[] = [0, 1, 2, 3, 4, 5, 6].map((runs) => ({
  value: String(runs),
  label: String(runs),
  runs,
}));

export const practiceBallGroups: readonly {
  title: string;
  balls: readonly PracticeBall[];
}[] = [
  { title: "Bat runs", balls: batting },
  {
    title: "Extras",
    balls: [
      { value: "wide", label: "Wide +1", runs: 0, extras: { wide: 1 } },
      { value: "wide-2", label: "Wide +2", runs: 0, extras: { wide: 2 } },
      { value: "no-ball", label: "No-ball +1", runs: 0, extras: { noBall: 1 } },
      {
        value: "no-ball-4",
        label: "No-ball + 4 bat",
        runs: 4,
        extras: { noBall: 1 },
      },
      { value: "bye-1", label: "1 bye", runs: 0, extras: { bye: 1 } },
      { value: "bye-4", label: "4 byes", runs: 0, extras: { bye: 4 } },
      { value: "leg-bye-1", label: "1 leg bye", runs: 0, extras: { legBye: 1 } },
      { value: "leg-bye-4", label: "4 leg byes", runs: 0, extras: { legBye: 4 } },
    ],
  },
  {
    title: "Dismissals",
    balls: [
      { value: "wicket", label: "Bowled", runs: 0, dismissal: "bowled" },
      { value: "run-out", label: "Striker run out", runs: 0, dismissal: "run-out" },
    ],
  },
];

export function practiceBall(value: string) {
  return practiceBallGroups.flatMap((group) => group.balls).find((ball) => ball.value === value);
}

export function canRecordPracticeBall(match: CricketMatch, value: string) {
  const ball = practiceBall(value);
  return (
    !!ball &&
    match.status === "live" &&
    (!ball.dismissal || allowedDismissals(match).includes(ball.dismissal))
  );
}

/** Derived only from the current scorecard. No model or external service is used. */
export function practiceScoringContext(match: CricketMatch) {
  const innings = currentInnings(match);
  const summary = summarizeInnings(innings, match.settings.ballsPerOver);
  const target = inningsTarget(match, match.innings.length - 1);
  const limit = inningsBallLimit(match, innings);
  const ballsRemaining = limit === null ? null : Math.max(0, limit - summary.legalBalls);
  const wicketsRemaining = Math.max(0, inningsWicketLimit(match, innings) - summary.wickets);
  const live = match.status === "live";
  const runsNeeded = target === null ? null : Math.max(0, target - summary.runs);
  const requiredRate =
    live && runsNeeded !== null && ballsRemaining !== null && ballsRemaining > 0
      ? (runsNeeded * match.settings.ballsPerOver) / ballsRemaining
      : null;
  const next = match.status === "innings-break" ? nextInningsPlan(match) : null;
  return {
    ballsRemaining,
    wicketsRemaining,
    target,
    runsNeeded,
    requiredRate,
    nextAction: next
      ? next.kind === "complete"
        ? "Confirm match result"
        : next.kind === "super-over"
          ? "Start Super Over innings"
          : "Start next innings"
      : null,
    result: matchResult(match)?.text ?? null,
  };
}
