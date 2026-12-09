import { useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { CalendarDays, ClipboardCheck, MapPin, Radio, Trophy, Users } from "lucide-react";
import { competitionOverview } from "@/lib/competition-overview";
import type { PlatformDashboardData } from "@/lib/platform-cloud";

export function CompetitionControlCentre({ data }: { data: PlatformDashboardData }) {
  const [selectedId, setSelectedId] = useState("");
  const now = useMatchdayClock();
  const competition = selectedId
    ? data.competitions.find((item) => item.id === selectedId)
    : data.competitions[0];
  if (!competition) {
    return (
      <section className="broadcast-panel space-y-3 p-4">
        <h2 className="font-semibold">Competition control centre</h2>
        <p className="text-sm text-muted-foreground">No selected competition is available.</p>
        {data.competitions.length > 0 && (
          <button type="button" className="action-secondary" onClick={() => setSelectedId("")}>
            Choose another competition
          </button>
        )}
      </section>
    );
  }
  if (now === null) return <p role="status">Preparing competition dates…</p>;
  const summary = competitionOverview(competition.id, data.fixtures, data.matches, now);
  const cards = [
    [Trophy, "Fixtures", summary.total],
    [Users, "Teams in fixtures", summary.teams],
    [Radio, "Live matches", summary.liveMatches.length],
    [ClipboardCheck, "Results signed off", summary.signedOff],
  ] as const;
  const queues = [
    [CalendarDays, "Missing start time", summary.missingSchedule],
    [MapPin, "Missing venue", summary.missingGround],
    [ClipboardCheck, "Missing rule version", summary.missingRule],
    [CalendarDays, "Past scheduled starts", summary.pastScheduled],
    [ClipboardCheck, "Results awaiting sign-off", summary.pendingResults],
  ] as const;
  const teamName = (id: string) => data.teams.find((team) => team.id === id)?.name ?? "Team";
  const resultCount = summary.finished + summary.cancelled;
  return (
    <section
      className="broadcast-panel space-y-5 p-4 sm:p-5"
      aria-label="Competition control centre"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="panel-kicker">Competition control centre</p>
          <h2 className="mt-1 font-display text-2xl font-bold">{competition.name}</h2>
          <p className="text-xs text-muted-foreground">
            {competition.seasonName} · {competition.format.replaceAll("_", " ")}
          </p>
        </div>
        <label className="block w-full sm:w-64">
          <span className="office-label">Select competition</span>
          <select
            className="scorer-input min-h-11 w-full"
            value={competition.id}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {data.competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.seasonName}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {cards.map(([Icon, label, value]) => (
          <div key={label} className="office-stat">
            <Icon className="mb-1 size-4 text-gold" aria-hidden="true" />
            <span className="office-label">{label}</span>
            <strong className="tabular-nums">{value}</strong>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span className="font-semibold">Fixture progress</span>
          <span className="tabular-nums">
            {resultCount} of {summary.total} closed
          </span>
        </div>
        <progress
          className="h-2 w-full accent-amber-400"
          value={resultCount}
          max={summary.total || 1}
        >
          {resultCount}
        </progress>
        <p className="text-xs text-muted-foreground">
          {summary.finished} completed or abandoned · {summary.cancelled} cancelled
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {queues.map(([Icon, label, rows]) => (
          <section key={label} className="rounded-xl border border-border p-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="size-4 shrink-0 text-gold" aria-hidden="true" />
              {label}
            </h3>
            <p className="mt-2 text-2xl font-bold tabular-nums">{rows.length}</p>
            {rows.slice(0, 3).map((fixture) => (
              <a
                key={fixture.id}
                href={`#fixture-${fixture.id}`}
                className="block py-1 text-xs font-semibold text-gold underline"
              >
                {teamName(fixture.homeTeamId)} v {teamName(fixture.awayTeamId)}
              </a>
            ))}
            {rows.length > 3 && (
              <p className="text-xs text-muted-foreground">
                +{rows.length - 3} more in fixture list
              </p>
            )}
          </section>
        ))}
      </div>
      <section className="space-y-2">
        <h3 className="font-semibold">Next scheduled fixtures</h3>
        {summary.upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">No future starts in the loaded schedule.</p>
        ) : (
          <ul className="divide-y divide-border">
            {summary.upcoming.slice(0, 5).map((fixture) => (
              <li
                key={fixture.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <a
                  href={`#fixture-${fixture.id}`}
                  className="text-sm font-semibold text-gold underline"
                >
                  {teamName(fixture.homeTeamId)} v {teamName(fixture.awayTeamId)}
                </a>
                <span className="text-xs text-muted-foreground">
                  {new Date(fixture.startsAt!).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Based on loaded workspace records. Past scheduled starts need review, not automatic
        cancellation. Confirm outcomes in the Results desk. No fixtures or results are changed here.
      </p>
    </section>
  );
}
