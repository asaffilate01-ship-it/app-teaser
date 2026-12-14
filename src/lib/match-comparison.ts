import type { InsightMatchRevision } from "./insight-records.ts";
import type { InsightInningsData } from "./match-insights.ts";
import { InsightProgressError } from "./insight-progress.ts";
import { battingComparison, bowlingComparison } from "./player-comparison.ts";

export type CompletedComparisonScope = {
  organisationId: string;
  sourceRevision: string;
};

type VerifiedInnings = InsightInningsData & {
  progressVerification: "consistent" | "unavailable";
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Deliberately narrow first release: two conventional innings, six-ball overs. */
export function comparableCompletedMatch(
  status: string,
  state: Record<string, unknown>,
): boolean {
  const settings = record(state["settings"]);
  const progress = state["progress"];
  const overs = settings["oversPerInnings"];
  return (
    status === "completed" &&
    state["winModelEligible"] === true &&
    state["superOver"] === false &&
    settings["inningsPerSide"] === 1 &&
    settings["ballsPerOver"] === 6 &&
    typeof overs === "number" &&
    Number.isSafeInteger(overs) &&
    overs > 0 &&
    state["rain"] === null &&
    Array.isArray(progress) &&
    progress.length === 2 &&
    progress.every((entry) => record(entry)["superOver"] === false)
  );
}

export function requireComparisonRevision(
  revision: InsightMatchRevision,
  owner: unknown,
  scope: CompletedComparisonScope,
): void {
  if (
    !scope.organisationId ||
    owner !== scope.organisationId ||
    !Number.isFinite(Date.parse(scope.sourceRevision)) ||
    revision.updatedAt !== scope.sourceRevision ||
    !comparableCompletedMatch(revision.status, revision.state)
  )
    throw new InsightProgressError("Selected match scope or revision is no longer eligible.");
}

/** Player statistics from an internally consistent completed match, not a predicted ability. */
export function recordedPlayerMatchSample(
  innings: readonly VerifiedInnings[],
  playerId: string,
) {
  const first = innings[0];
  const second = innings[1];
  if (
    !playerId ||
    innings.length !== 2 ||
    !first ||
    !second ||
    first.id === second.id ||
    first.number !== 1 ||
    second.number !== 2 ||
    first.battingTeamId !== second.bowlingTeamId ||
    first.bowlingTeamId !== second.battingTeamId ||
    first.battingTeamId === first.bowlingTeamId ||
    innings.some(
      (item) =>
        item.progressVerification !== "consistent" ||
        item.balls.some((ball) => (ball.wicketPenalty ?? 0) !== 0),
    )
  )
    throw new InsightProgressError("Match evidence is not comparable.");
  const balls = innings.flatMap((item) => item.balls);
  const batting = battingComparison(balls).find((line) => line.playerId === playerId) ?? null;
  const bowling = bowlingComparison(balls, 6).find((line) => line.playerId === playerId) ?? null;
  return { batting, bowling };
}

export type PlayerMatchSample = ReturnType<typeof recordedPlayerMatchSample>;
