import type { CompetitionRules, PlatformRole } from "./platform.ts";

export const practiceRuleLimit = 20;
export type PracticePoints = CompetitionRules["points"];
export type PracticeRuleVersion = {
  version: number;
  points: PracticePoints;
  reason: string;
  role: PlatformRole | null;
};

export function initialPracticeRules(): PracticeRuleVersion[] {
  return [
    {
      version: 1,
      points: { win: 2, tie: 1, noResult: 1, loss: 0 },
      reason: "Default practice scoring policy",
      role: null,
    },
  ];
}

export function currentPracticeRules(history: readonly PracticeRuleVersion[]): CompetitionRules {
  const current = history.at(-1) ?? initialPracticeRules()[0]!;
  return {
    version: current.version,
    ballsPerOver: 6,
    oversPerInnings: 2,
    inningsPerSide: 1,
    points: { ...current.points },
    tieBreakers: ["points", "wins"],
  };
}

/** The expected version prevents stale forms from replacing a newer saved policy. */
export function parsePracticePoints(
  raw: string,
  expectedVersion: number,
): PracticePoints | null {
  let values: unknown;
  try {
    values = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(values) || values.length !== 5 || values[0] !== expectedVersion)
    return null;
  const [, win, tie, noResult, loss] = values;
  if (
    ![win, tie, noResult, loss].every(
      (value) => Number.isInteger(value) && value >= 0 && value <= 20,
    ) ||
    win <= Math.max(tie, noResult, loss) ||
    loss > Math.min(tie, noResult)
  )
    return null;
  return { win, tie, noResult, loss };
}

export function practiceRulesLocked(
  matchCount: number,
  adjustmentCount: number,
  versionCount: number,
): boolean {
  return matchCount > 0 || adjustmentCount > 0 || versionCount >= practiceRuleLimit;
}
