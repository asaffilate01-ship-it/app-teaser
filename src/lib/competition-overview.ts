import type { FixtureRecord, MatchRecord } from "./platform-cloud";

const terminal = new Set(["completed", "abandoned", "cancelled", "canceled"]);
const resultStatuses = new Set(["completed", "abandoned"]);

export function competitionOverview(
  competitionId: string,
  fixtures: readonly FixtureRecord[],
  matches: readonly MatchRecord[],
  now: number,
) {
  const rows = fixtures.filter((fixture) => fixture.competitionId === competitionId);
  const open = rows.filter((fixture) => !terminal.has(fixture.status));
  const finished = rows.filter((fixture) => resultStatuses.has(fixture.status));
  const cancelled = rows.filter((fixture) => ["cancelled", "canceled"].includes(fixture.status));
  const pendingResults = finished.filter((fixture) => !fixture.signedOffAt);
  const missingSchedule = open.filter(
    (fixture) => !fixture.startsAt || !Number.isFinite(Date.parse(fixture.startsAt)),
  );
  const missingGround = open.filter((fixture) => !fixture.groundId);
  const missingRule = open.filter((fixture) => !fixture.ruleVersionId);
  const pastScheduled = open.filter(
    (fixture) =>
      fixture.status === "scheduled" &&
      fixture.startsAt !== null &&
      Number.isFinite(now) &&
      Date.parse(fixture.startsAt) < now,
  );
  const upcoming = open
    .filter((fixture) => fixture.startsAt && Date.parse(fixture.startsAt) >= now)
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!) || a.id.localeCompare(b.id));
  const liveMatches = matches.filter(
    (match) =>
      match.competitionId === competitionId &&
      (match.status === "live" || match.status === "innings_break"),
  );
  return {
    total: rows.length,
    teams: new Set(rows.flatMap((fixture) => [fixture.homeTeamId, fixture.awayTeamId])).size,
    finished: finished.length,
    cancelled: cancelled.length,
    signedOff: finished.length - pendingResults.length,
    pendingResults,
    missingSchedule,
    missingGround,
    missingRule,
    pastScheduled,
    upcoming,
    liveMatches,
  };
}
