import { matchResult } from "./cricket.ts";
import { seedKnockoutBracket, type PlatformRole } from "./platform.ts";
import type { DemoFixture } from "./demo-fixtures.ts";
import type { DemoWorkspace } from "./demo-training.ts";

export type PracticeCup = {
  id: string;
  createdBy: PlatformRole;
  seeds: string[];
  semifinals: { home: string; away: string | null; fixtureId: string | null }[];
  finalId: string | null;
};

export function createPracticeCup(
  workspace: DemoWorkspace,
  raw: string,
  id: string,
  role: PlatformRole,
) {
  let seeds: unknown;
  try {
    seeds = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !Array.isArray(seeds) ||
    ![3, 4].includes(seeds.length) ||
    new Set(seeds).size !== seeds.length ||
    !seeds.every(
      (seed) =>
        typeof seed === "string" &&
        workspace.teams.some((team) => team.id === seed && team.players.length >= 2),
    )
  )
    return null;
  const fixtures: DemoFixture[] = [];
  const semifinals: PracticeCup["semifinals"] = [];
  for (const tie of seedKnockoutBracket(seeds as string[])) {
    if (!tie.homeTeamId) return null;
    const fixtureId = tie.awayTeamId ? id + "-semi-" + tie.position : null;
    semifinals.push({ home: tie.homeTeamId, away: tie.awayTeamId, fixtureId });
    if (fixtureId && tie.awayTeamId)
      fixtures.push({
        id: fixtureId,
        home: tie.homeTeamId,
        away: tie.awayTeamId,
        cupStage: "semifinal",
        roundName: "Cup semifinal " + tie.position,
      });
  }
  const cup: PracticeCup = { id, createdBy: role, seeds, semifinals, finalId: null };
  return { cup, fixtures };
}

/** Only an approved completed scorecard can advance a side. */
export function practiceCupWinner(workspace: DemoWorkspace, fixtureId: string): string | null {
  const fixture = workspace.fixtures.find((item) => item.id === fixtureId && item.cupStage);
  const match = workspace.matches[fixtureId];
  if (
    !fixture ||
    !match ||
    match.status !== "completed" ||
    !workspace.reviewedResults.includes(fixtureId)
  )
    return null;
  const winner = matchResult(match)?.winnerTeamId;
  return winner === match.teams[0].id
    ? fixture.home
    : winner === match.teams[1].id
      ? fixture.away
      : null;
}

export function practiceCupFinalists(workspace: DemoWorkspace): string[] | null {
  const cup = workspace.cup;
  if (!cup) return null;
  const teams = cup.semifinals.map((tie) =>
    tie.fixtureId ? practiceCupWinner(workspace, tie.fixtureId) : tie.home,
  );
  return teams.length === 2 &&
    teams.every((team): team is string => !!team) &&
    teams[0] !== teams[1]
    ? teams
    : null;
}
