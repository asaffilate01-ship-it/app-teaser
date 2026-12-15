type Fixture = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
};

type Team = { id: string; name: string };

/** Fixture labels use club-scoped team names and a deterministic UTC time, not player data. */
export function intelligenceFixtureLabels(fixtures: readonly Fixture[], teams: readonly Team[]) {
  const names = new Map(teams.map((team) => [team.id, team.name.trim()]));
  const entries = fixtures.map((fixture) => {
    const home = names.get(fixture.homeTeamId);
    const away = names.get(fixture.awayTeamId);
    const timestamp = fixture.scheduledAt ?? fixture.startedAt ?? "";
    const time = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp) ? Date.parse(timestamp) : NaN;
    const when = Number.isFinite(time)
      ? new Date(time).toISOString().slice(0, 16).replace("T", " ") + " UTC"
      : "Date not recorded";
    const status = fixture.status.replaceAll("_", " ");
    const label = `${home || "Home team"} v ${away || "Away team"} · ${when} · ${status}`;
    return { id: fixture.id, label, missingTeam: !home || !away };
  });
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.label, (counts.get(entry.label) ?? 0) + 1);
  return new Map(
    entries.map(({ id, label, missingTeam }) => [
      id,
      missingTeam || (counts.get(label) ?? 0) > 1 ? `${label} · Ref ${id.slice(0, 8)}` : label,
    ]),
  );
}
