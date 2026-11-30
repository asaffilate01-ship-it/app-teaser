import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronRight,
  Download,
  GraduationCap,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import {
  academyCohortsCsv,
  academyOverview,
  filterAcademyCohorts,
  type CohortReviewFilter,
} from "@/lib/academy-dashboard";
import { can, type PlatformRole } from "@/lib/platform";
import type { PlatformDashboardData } from "@/lib/platform-cloud";
import { downloadCsv } from "@/lib/stats-export";

export function AcademyDashboard({
  data,
  role,
  onOpenPlayers,
  onOpenCompetitions,
  onOpenTraining,
  onOpenSafeguarding,
}: {
  data: PlatformDashboardData;
  role: PlatformRole;
  onOpenPlayers: () => void;
  onOpenCompetitions: () => void;
  onOpenTraining: () => void;
  onOpenSafeguarding: () => void;
}) {
  const [ageFilter, setAgeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [review, setReview] = useState<CohortReviewFilter>("all");
  const snapshot = useMemo(() => academyOverview(data), [data]);
  if (!can(role, "player.manage")) {
    return (
      <section className="workspace-empty" role="status">
        <h2>Academy management is restricted</h2>
        <p>Ask a club administrator for appropriate coaching or player management access.</p>
      </section>
    );
  }

  const options = [...new Set(snapshot.cohorts.map((team) => team.ageGroup))];
  const cohorts = filterAcademyCohorts(snapshot.cohorts, search, ageFilter, review);
  const destinations = [
    {
      icon: Target,
      title: "Coach & develop",
      detail: "Sessions, attendance, goals and feedback",
      open: onOpenTraining,
    },
    {
      icon: Users,
      title: "Build your cohorts",
      detail: "Manage players and team membership",
      open: onOpenPlayers,
    },
    {
      icon: CalendarDays,
      title: "Prepare match day",
      detail: "Competitions and scheduled fixtures",
      open: onOpenCompetitions,
    },
    {
      icon: ShieldCheck,
      title: "Review safeguarding",
      detail: "Consent and eligibility records",
      open: onOpenSafeguarding,
    },
  ];
  const cards = [
    { label: "Local cohorts", count: snapshot.teams },
    { label: "Registered players", count: snapshot.registeredPlayers },
    { label: "Active coaches", count: snapshot.activeCoaches },
    { label: "Unassigned players", count: snapshot.unassignedPlayers },
  ];

  return (
    <section className="space-y-5">
      <header className="relative overflow-hidden rounded-3xl border border-amber-300/20 bg-gradient-to-br from-primary/15 via-card to-card p-5 sm:p-7">
        <div className="relative space-y-3">
          <p className="panel-kicker flex items-center gap-2">
            <GraduationCap className="size-4 text-gold" aria-hidden="true" /> CricLume academy
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Develop the next generation.
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            One workspace for your academy cohorts, coaching sessions, player development and
            match-day preparation.
          </p>
          <button type="button" className="action-primary min-h-11" onClick={onOpenTraining}>
            Open coaching workspace <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="office-card min-w-0 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">{card.label}</p>
            <p className="font-display text-3xl font-bold tabular-nums">{card.count}</p>
          </div>
        ))}
      </div>
      <section className="space-y-3" aria-label="Academy workflows">
        <h3 className="text-lg font-bold">Your academy workflows</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {destinations.map(({ icon: Icon, title, detail, open }) => (
            <button
              key={title}
              type="button"
              onClick={open}
              className="office-card flex min-h-20 items-center gap-3 text-left transition-colors hover:border-amber-300/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <span className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-gold">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      <section className="office-card space-y-3" aria-label="Safeguarding readiness">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Safeguarding readiness</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {snapshot.juniorPlayers} registered juniors · {snapshot.coachingConsentsToReview}{" "}
              coaching consent records to review
            </p>
          </div>
          <button type="button" className="action-secondary min-h-11" onClick={onOpenSafeguarding}>
            Review consent
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          These are recorded consent states, not permission to process junior media. Verify current
          consent in Safeguarding.
        </p>
      </section>
      <section className="office-card space-y-4" aria-label="Cohort register">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">Cohort register</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Local teams and loaded player/fixture records only. Exports contain aggregate counts.
            </p>
          </div>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={!cohorts.length}
            onClick={() => downloadCsv("criclume-academy-cohorts.csv", academyCohortsCsv(cohorts))}
          >
            <Download className="size-4" aria-hidden="true" /> Export CSV
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="office-label">Find cohort</span>
            <input
              className="scorer-input min-h-11"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="office-label">Age group</span>
            <select
              className="scorer-input min-h-11"
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value)}
            >
              <option value="all">All groups</option>
              {options.map((age) => (
                <option key={age} value={age}>
                  {age}
                </option>
              ))}
              {ageFilter !== "all" && !options.includes(ageFilter) && (
                <option value={ageFilter}>{ageFilter} (unavailable)</option>
              )}
            </select>
          </label>
          <label className="block">
            <span className="office-label">Review queue</span>
            <select
              className="scorer-input min-h-11"
              value={review}
              onChange={(e) => setReview(e.target.value as CohortReviewFilter)}
            >
              <option value="all">All cohorts</option>
              <option value="review">Consent review</option>
              <option value="empty">No registered players</option>
              <option value="upcoming">Upcoming fixtures</option>
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground" role="status">
          Showing {cohorts.length} of {snapshot.cohorts.length} loaded cohorts.
        </p>
        {cohorts.length === 0 ? (
          <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            No cohorts match these filters.
            <button
              type="button"
              className="action-secondary ml-2"
              onClick={() => {
                setSearch("");
                setAgeFilter("all");
                setReview("all");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:hidden">
              {cohorts.map((cohort) => (
                <article key={cohort.teamId} className="rounded-xl border border-border p-3">
                  <p className="font-semibold">{cohort.name}</p>
                  <p className="text-xs text-muted-foreground">{cohort.ageGroup}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    {[
                      ["Registered", cohort.registered],
                      ["Juniors", cohort.juniors],
                      ["Consent review", cohort.coachingConsentsToReview],
                      ["Upcoming fixtures", cohort.upcomingFixtures],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="font-bold tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
            <div
              className="hidden overflow-x-auto md:block"
              role="region"
              aria-label="Academy cohorts table"
              tabIndex={0}
            >
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground">
                  <tr>
                    {[
                      "Team",
                      "Age group",
                      "Registered",
                      "Juniors",
                      "Consent review",
                      "Upcoming fixtures",
                    ].map((label) => (
                      <th key={label} scope="col" className="px-3 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((cohort) => (
                    <tr key={cohort.teamId} className="border-b border-border">
                      <th scope="row" className="px-3 py-3 font-semibold">
                        {cohort.name}
                      </th>
                      <td className="px-3 py-3">{cohort.ageGroup}</td>
                      <td className="px-3 py-3 tabular-nums">{cohort.registered}</td>
                      <td className="px-3 py-3 tabular-nums">{cohort.juniors}</td>
                      <td className="px-3 py-3 tabular-nums">{cohort.coachingConsentsToReview}</td>
                      <td className="px-3 py-3 tabular-nums">{cohort.upcomingFixtures}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </section>
  );
}
