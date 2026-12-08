import { useMemo, useState, type ReactNode } from "react";
import { Search, CalendarDays, Radio } from "lucide-react";
import type { MatchRecord, PlatformDashboardData } from "@/lib/platform-cloud";
import {
  matchDeskCounts,
  matchDeskFilters,
  matchesInCompetition,
  selectDeskMatches,
  type MatchDeskFilter,
} from "@/lib/match-desk";

const labels: Record<MatchDeskFilter, string> = {
  all: "All matches",
  live: "In progress",
  scheduled: "Scheduled",
  draft: "Drafts",
  archive: "Archive",
};
const pageSize = 12;

export function MatchDayDesk({
  data,
  renderMatch,
}: {
  data: PlatformDashboardData;
  renderMatch: (match: MatchRecord) => ReactNode;
}) {
  const [filter, setFilter] = useState<MatchDeskFilter>("all");
  const [query, setQuery] = useState("");
  const [competition, setCompetition] = useState("all");
  const [limit, setLimit] = useState(pageSize);
  const scoped = useMemo(
    () => matchesInCompetition(data.matches, competition),
    [data.matches, competition],
  );
  const counts = useMemo(() => matchDeskCounts(scoped), [scoped]);
  const unavailable =
    competition !== "all" &&
    competition !== "unassigned" &&
    !data.competitions.some((item) => item.id === competition);
  const matches = useMemo(
    () => selectDeskMatches(scoped, data.teams, data.grounds, filter, query),
    [scoped, data.teams, data.grounds, filter, query],
  );

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Match status shortcuts"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5"
      >
        {matchDeskFilters.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => {
              setFilter(item);
              setLimit(pageSize);
            }}
            className={`min-h-16 min-w-0 rounded-xl border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${
              filter === item
                ? "border-primary/60 bg-primary/10"
                : "border-border bg-card hover:bg-muted"
            }`}
          >
            <span className="block text-xs text-muted-foreground">{labels[item]}</span>
            <span className="mt-1 block text-xl font-bold tabular-nums">{counts[item]}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="relative block min-w-0">
          <span className="sr-only">Search matches by team or ground</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(pageSize);
            }}
            placeholder="Search teams or grounds"
            className="scorer-input w-full pl-10"
          />
        </label>
        <label className="block min-w-0">
          <span className="sr-only">Filter matches by competition</span>
          <select
            value={competition}
            onChange={(event) => {
              setCompetition(event.target.value);
              setLimit(pageSize);
            }}
            className="scorer-input min-h-11 w-full"
          >
            <option value="all">All competitions</option>
            <option value="unassigned">No competition assigned</option>
            {data.competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.seasonName}
              </option>
            ))}
            {unavailable && <option value={competition}>Competition unavailable</option>}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="sr-only">Filter matches by status</span>
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as MatchDeskFilter);
              setLimit(pageSize);
            }}
            className="scorer-input w-full"
          >
            {matchDeskFilters.map((item) => (
              <option key={item} value={item}>
                {labels[item]} ({counts[item]})
              </option>
            ))}
          </select>
        </label>
      </div>
      {unavailable && (
        <p role="status" className="text-sm text-muted-foreground">
          The selected competition is no longer listed. Choose another competition to change scope.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status" aria-live="polite">
          Showing {Math.min(limit, matches.length)} of {matches.length} matches
        </span>
        {counts.live > 0 && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-gold">
            <Radio className="size-4" aria-hidden="true" />
            {counts.live} in progress
          </span>
        )}
      </div>
      {matches.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {matches.slice(0, limit).map((match) => renderMatch(match))}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 p-6 text-center">
          <CalendarDays className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-semibold">No matching fixtures</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search, competition or match status.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCompetition("all");
              setFilter("all");
              setLimit(pageSize);
            }}
            className="action-secondary mt-4"
          >
            Clear filters
          </button>
        </div>
      )}
      {matches.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((current) => current + pageSize)}
          className="action-secondary w-full justify-center"
        >
          Show {Math.min(pageSize, matches.length - limit)} more matches
        </button>
      )}
    </div>
  );
}
