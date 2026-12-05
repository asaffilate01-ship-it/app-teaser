import type { ProposedFixture } from "./fixture-builder.ts";
import { findFixtureStartConflict } from "./fixture-scheduling.ts";
import type { CompetitionRecord, FixtureRecord, GroundRecord, TeamRecord } from "./platform-cloud";
import type { DemoWorkspace } from "./demo-training.ts";

export const demoFixtureLimit = 50;
export type DemoGround = { id: string; name: string };
export type DemoFixture = {
  id: string;
  home: string;
  away: string;
  startsAt?: string | null;
  groundId?: string | null;
  roundName?: string | null;
};

export function demoCompetitionId(workspaceId: string) {
  return workspaceId + "-competition";
}

export function demoFixtureRecords(workspace: DemoWorkspace): FixtureRecord[] {
  return workspace.fixtures.map((fixture) => ({
    id: fixture.id,
    competitionId: demoCompetitionId(workspace.id),
    homeTeamId: fixture.home,
    awayTeamId: fixture.away,
    groundId: fixture.groundId ?? null,
    startsAt: fixture.startsAt ?? null,
    status: workspace.reviewedResults.includes(fixture.id)
      ? "completed"
      : fixture.startsAt
        ? "scheduled"
        : "draft",
    roundName: fixture.roundName ?? null,
    result: {},
  }));
}

/** Project practice records into the production fixture-builder input shape. */
export function demoFixtureBuilderData(workspace: DemoWorkspace) {
  const teams: TeamRecord[] = workspace.teams.map((team) => ({
    id: team.id,
    name: team.name,
    shortName: team.name.slice(0, 12),
    ageGroup: null,
    playerIds: team.players.map((player) => player.id),
  }));
  const grounds: GroundRecord[] = workspace.grounds.map((ground) => ({
    ...ground,
    timezone: "Europe/London",
  }));
  const competition: CompetitionRecord = {
    id: demoCompetitionId(workspace.id),
    name: workspace.name + " Practice League",
    format: "Custom",
    seasonId: workspace.id + "-season",
    seasonName: "Practice season",
    activeRuleVersion: 1,
    ruleVersionId: workspace.id + "-rules",
    rules: {
      version: 1,
      ballsPerOver: 6,
      oversPerInnings: 2,
      inningsPerSide: 1,
      points: { win: 2, tie: 1, noResult: 1, loss: 0 },
      tieBreakers: ["points", "wins"],
    },
  };
  return { teams, grounds, competitions: [competition], fixtures: demoFixtureRecords(workspace) };
}

export function demoFixtureMetadata(fixture: ProposedFixture): string {
  return JSON.stringify([fixture.startsAt, fixture.groundId, fixture.roundName]);
}

/** Old empty metadata remains valid; validate every fixture before journal persistence. */
export function validateDemoFixture(
  workspace: DemoWorkspace,
  home: string,
  away: string,
  raw: string,
  id: string,
): DemoFixture | null {
  if (home === away || workspace.fixtures.length >= demoFixtureLimit) return null;
  if (![home, away].every((teamId) => workspace.teams.some((team) => team.id === teamId)))
    return null;
  let startsAt: string | null = null;
  let groundId: string | null = null;
  let roundName: string | null = null;
  if (raw) {
    if (raw.length > 160) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!Array.isArray(parsed) || parsed.length !== 3) return null;
    const [start, ground, round] = parsed;
    if (start !== null) {
      if (
        typeof start !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(start)
      )
        return null;
      const time = Date.parse(start);
      if (!Number.isFinite(time) || new Date(time).toISOString() !== start) return null;
      startsAt = start;
    }
    if (ground !== null) {
      if (typeof ground !== "string" || !workspace.grounds.some((item) => item.id === ground))
        return null;
      groundId = ground;
    }
    if (typeof round !== "string" || !round.trim() || round.length > 40) return null;
    roundName = round;
  }
  if (
    findFixtureStartConflict(
      { homeTeamId: home, awayTeamId: away, startsAt, groundId },
      demoFixtureRecords(workspace),
    )
  )
    return null;
  return { id, home, away, startsAt, groundId, roundName };
}
