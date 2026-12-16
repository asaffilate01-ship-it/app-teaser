import { useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { can } from "@/lib/platform";
import {
  matchesAvailabilityFilter,
  planClubAvailability,
  type AvailabilityPlanningFilter,
} from "@/lib/availability-planner";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { nameOfPlayer, when } from "@/lib/office-format";

const labels = {
  available: "Available",
  maybe: "Maybe",
  unavailable: "Unavailable",
  waitlist: "Waiting list",
  unanswered: "No verified reply",
} as const;

export function AvailabilityPlanner({
  organisationId,
  role,
  club,
  data,
  onSelectEvent,
  recordsBusy,
}: OfficeProps & { onSelectEvent: (eventId: string) => void; recordsBusy: boolean }) {
  const [days, setDays] = useState<7 | 28 | 90>(28);
  const [team, setTeam] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<AvailabilityPlanningFilter>("all");
  const now = useMatchdayClock();
  const teams = club.teams.filter((item) => !item.external);
  const query = search.trim().toLowerCase();
  if (!can(role, "events.manage")) return null;
  if (now === null) return <p role="status">Preparing availability dates…</p>;
  const scoped = planClubAvailability({
    organisationId,
    events: data.events,
    teams,
    playerIds: club.players.map((player) => player.id),
    replies: data.availability,
    now,
    days,
  }).filter(({ event }) => {
    const teamName = teams.find((item) => item.id === event.team_id)?.name ?? "";
    const matchesTeam = !team || (team === "whole" ? !event.team_id : event.team_id === team);
    return matchesTeam && `${event.title} ${teamName}`.toLowerCase().includes(query);
  });

  const rows = scoped.filter((row) => matchesAvailabilityFilter(row, filter));
  const filters = [
    ["all", "All fixtures"],
    ["unanswered", "Awaiting replies"],
    ["no-squad", "No squad loaded"],
    ["reviewed", "All replies recorded"],
  ] as const;

  return (
    <div className="space-y-4">
      <OfficeCard
        title="Availability planner"
        description="Plan upcoming matches across your club. Counts reflect loaded player responses, not accepted selections."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <OfficeField label="Planning period">
            <select
              className="scorer-input"
              value={days}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (value === 7 || value === 28 || value === 90) setDays(value);
              }}
            >
              <option value={7}>Next 7 days</option>
              <option value={28}>Next 28 days</option>
              <option value={90}>Next 90 days</option>
            </select>
          </OfficeField>
          <OfficeField label="Team">
            <select
              className="scorer-input"
              value={team}
              onChange={(event) => setTeam(event.target.value)}
            >
              <option value="">All teams</option>
              <option value="whole">Whole club events</option>
              {teams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </OfficeField>
          <OfficeField label="Search fixtures">
            <input
              type="search"
              className="scorer-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </OfficeField>
        </div>
        {recordsBusy && (
          <p className="office-meta mt-3" role="status">
            Records are refreshing or may be stale. Verify the current squad before acting.
          </p>
        )}
        <div
          className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-4"
          aria-label="Fixture response filters"
        >
          {filters.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`office-stat min-h-16 text-left ${filter === value ? "ring-2 ring-primary" : ""}`}
            >
              <span className="office-label">{label}</span>
              <strong className="tabular-nums">
                {scoped.filter((row) => matchesAvailabilityFilter(row, value)).length}
              </strong>
            </button>
          ))}
        </div>
        <p className="office-meta mt-3" role="status">
          Showing {rows.length} of {scoped.length} loaded fixtures
        </p>
      </OfficeCard>
      {rows.length === 0 && <Empty>No matches in this view.</Empty>}
      <div className="grid items-start gap-3 xl:grid-cols-2">
        {rows.map(({ event, squad, answers, summary }) => {
          const teamName = teams.find((item) => item.id === event.team_id)?.name;
          const expanded = open === event.id;
          return (
            <OfficeCard
              key={event.id}
              title={event.title}
              description={[when(event.starts_at), teamName ?? event.location]
                .filter(Boolean)
                .join(" · ")}
            >
              <button
                type="button"
                className="app-chip-button mb-3 min-h-11"
                onClick={() => onSelectEvent(event.id)}
              >
                Manage team selection
              </button>
              {squad.length === 0 ? (
                <Empty>No eligible squad loaded. Check the team roster.</Empty>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[
                      ["Available", summary.available],
                      ["Maybe", summary.maybe],
                      ["Unavailable", summary.unavailable],
                      ["Waiting list", summary.waitlist],
                      ["No verified reply", summary.noReply.length],
                      ["Eligible players", squad.length],
                    ].map(([label, value]) => (
                      <div className="office-stat" key={label}>
                        <span className="office-label">{label}</span>
                        <strong className="tabular-nums">{value}</strong>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="action-secondary mt-3 min-h-11 w-full justify-center"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : event.id)}
                  >
                    {expanded ? "Hide player responses" : "View player responses"}
                  </button>
                  {expanded && (
                    <div className="mt-3 space-y-2">
                      {squad.map((id) => {
                        const status = answers.get(id) ?? "unanswered";
                        return (
                          <div className="office-row flex-wrap" key={id}>
                            <span className="min-w-0 break-words font-semibold">
                              {nameOfPlayer(club, id)}
                            </span>
                            <Pill tone={status === "available" ? "good" : undefined}>
                              {labels[status]}
                            </Pill>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </OfficeCard>
          );
        })}
      </div>
    </div>
  );
}
