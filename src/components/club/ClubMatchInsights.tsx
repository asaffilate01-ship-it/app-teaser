import { MatchCharts } from "@/components/club/MatchCharts";
import { OverAnalysis } from "@/components/club/OverAnalysis";
import { InningsCoachingEvidence } from "@/components/club/InningsCoachingEvidence";
import { WagonWheelField } from "@/components/WagonWheelField";
import type { WheelBall } from "@/lib/wagon-geometry";
import { useMemo, useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, Trophy, Target, Activity, Users, RefreshCw } from "lucide-react";
import { TeamCrest } from "@/components/scorer/Broadcast";
import type { MatchRecord, PlatformDashboardData } from "@/lib/platform-cloud";
import { loadMatchInsights, type InsightInnings } from "@/lib/match-insights-cloud";
import { InsightProgressError } from "@/lib/insight-progress";
import { scoreChartRange } from "@/lib/score-chart-range";
import {
  overProgression,
  requiredRateByOver,
  topAllRounders,
  topBatters,
  topBowlers,
  type InsightBall,
  type InsightInningsData,
  type OverPoint,
} from "@/lib/match-insights";
import { teamInitials } from "@/lib/match-broadcast";
import { nextScheduledMatch } from "@/lib/match-desk";

const STARTED = new Set(["live", "innings_break", "completed"]);
const LIVE = new Set(["live", "innings_break"]);

function teamName(data: PlatformDashboardData, id: string) {
  return data.teams.find((team) => team.id === id)?.name ?? "Team";
}
function playerName(data: PlatformDashboardData, id: string) {
  return data.players.find((player) => player.id === id)?.name ?? "Player";
}
function shortDate(value: string | null) {
  return value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString([], {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Date TBC";
}
function liveScore(match: MatchRecord) {
  const state = match.liveState;
  return {
    runs: Number(state["runs"] ?? 0),
    wickets: Number(state["wickets"] ?? 0),
    overs: String(state["overs"] ?? "0.0"),
    message: typeof state["message"] === "string" ? (state["message"] as string) : null,
  };
}
function ballsPerOver(match: MatchRecord): number {
  const settings = (match.liveState["settings"] ?? {}) as Record<string, unknown>;
  const value = Number(settings["ballsPerOver"]);
  return Number.isSafeInteger(value) && value > 0 ? value : 6;
}
function oversPerInnings(match: MatchRecord): number | null {
  const settings = (match.liveState["settings"] ?? {}) as Record<string, unknown>;
  const value = Number(settings["oversPerInnings"]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** Picks the match to feature: a live one first, otherwise the most recently updated started match. */
export function pickFeaturedMatch(matches: MatchRecord[]): MatchRecord | null {
  const started = matches
    .filter((match) => STARTED.has(match.status))
    .sort(
      (a, b) =>
        Number(LIVE.has(b.status)) - Number(LIVE.has(a.status)) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  return started[0] ?? null;
}

export function ClubMatchInsights({
  data,
  onViewStats,
}: {
  data: PlatformDashboardData;
  onViewStats?: (() => void) | undefined;
}) {
  const started = useMemo(
    () => data.matches.filter((match) => STARTED.has(match.status)),
    [data.matches],
  );
  const [matchId, setMatchId] = useState<string | null>(
    () => pickFeaturedMatch(data.matches)?.id ?? null,
  );
  const match = started.find((item) => item.id === matchId) ?? pickFeaturedMatch(data.matches);
  return (
    <div className="space-y-4">
      <MatchDayStrip data={data} />
      {match ? (
        <InsightsBoard
          key={match.id}
          data={data}
          match={match}
          choices={started}
          onChoose={setMatchId}
          onViewStats={onViewStats}
        />
      ) : (
        <section className="broadcast-panel insights-empty">
          <Activity className="size-6 text-gold" aria-hidden="true" />
          <div>
            <p className="panel-kicker">Match insights</p>
            <p className="insights-muted mt-1 text-sm">
              Run-rate charts, the wagon wheel and top performers appear here once your first match
              is scored.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

function MatchDayStrip({ data }: { data: PlatformDashboardData }) {
  const live = data.matches.find((match) => LIVE.has(match.status));
  const now = useMatchdayClock();
  const next = now === null ? null : nextScheduledMatch(data.matches, now);
  const last = data.matches
    .filter((match) => match.status === "completed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const cards = [
    { key: "live", label: "Live match", match: live, empty: "No match live right now" },
    {
      key: "next",
      label: "Up next",
      match: next,
      empty: now === null ? "Checking schedule…" : "No future scheduled match",
    },
    { key: "last", label: "Last result", match: last, empty: "No completed matches yet" },
  ] as const;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cards.map((card) => (
        <article
          key={card.key}
          className={`broadcast-panel matchday-card ${card.key === "live" && card.match ? "matchday-card-live" : ""}`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`hero-chip ${card.key === "live" && card.match ? "hero-chip-live" : ""}`}
            >
              {card.key === "live" && card.match && (
                <span className="live-dot" aria-hidden="true" />
              )}
              {card.label}
            </span>
          </div>
          {card.match ? (
            <MatchDayBody data={data} match={card.match} mode={card.key} />
          ) : (
            <p className="insights-muted py-6 text-center text-sm">{card.empty}</p>
          )}
        </article>
      ))}
    </div>
  );
}

function MatchDayBody({
  data,
  match,
  mode,
}: {
  data: PlatformDashboardData;
  match: MatchRecord;
  mode: "live" | "next" | "last";
}) {
  const score = liveScore(match);
  const home = teamName(data, match.homeTeamId);
  const away = teamName(data, match.awayTeamId);
  const ground = match.groundId
    ? data.grounds.find((item) => item.id === match.groundId)?.name
    : null;
  return (
    <>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <TeamCrest name={home} size="sm" />
          <span className="w-full truncate text-xs font-bold uppercase tracking-wider">{home}</span>
        </div>
        {mode === "next" ? (
          <span className="hero-vs">vs</span>
        ) : (
          <div className="flex flex-col items-center">
            <span className="font-display text-2xl font-bold tabular-nums text-gold">
              {score.runs}/{score.wickets}
            </span>
            <span className="insights-muted text-[11px] uppercase tracking-wider">
              {score.overs} ov
            </span>
          </div>
        )}
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <TeamCrest name={away} size="sm" />
          <span className="w-full truncate text-xs font-bold uppercase tracking-wider">{away}</span>
        </div>
      </div>
      <div className="matchday-foot">
        {mode !== "next" && score.message ? (
          <span className={`truncate ${mode === "last" ? "matchday-result" : ""}`}>
            {score.message}
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {shortDate(match.scheduledAt ?? match.startedAt)}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{ground ?? "Ground TBC"}</span>
            </span>
          </>
        )}
      </div>
    </>
  );
}

function InsightsBoard({
  data,
  match,
  choices,
  onChoose,
  onViewStats,
}: {
  data: PlatformDashboardData;
  match: MatchRecord;
  choices: MatchRecord[];
  onChoose: (id: string) => void;
  onViewStats?: (() => void) | undefined;
}) {
  const isLive = LIVE.has(match.status);
  const query = useQuery({
    queryKey: ["match-insights", data.organisationId, match.id],
    gcTime: 0,
    queryFn: () => loadMatchInsights(match.id),
    refetchInterval: isLive ? 15_000 : false,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });
  const inconsistent = query.error instanceof InsightProgressError;
  const innings = query.isError ? [] : (query.data ?? []);
  const [inningsId, setInningsId] = useState<string | null>(null);
  const current: InsightInnings | undefined =
    innings.find((item) => item.id === inningsId) ??
    [...innings].reverse().find((item) => item.balls.length > 0) ??
    innings[0];
  return (
    <section className="space-y-4" aria-label="Match insights">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="panel-kicker">Match insights</p>
          <h2 className="mt-1 font-display text-xl font-bold">
            {teamName(data, match.homeTeamId)} v {teamName(data, match.awayTeamId)}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {choices.length > 1 && (
            <select
              aria-label="Choose match"
              className="insights-select"
              value={match.id}
              onChange={(event) => onChoose(event.target.value)}
            >
              {choices.map((item) => (
                <option key={item.id} value={item.id}>
                  {teamName(data, item.homeTeamId)} v {teamName(data, item.awayTeamId)}
                </option>
              ))}
            </select>
          )}
          {innings.length > 1 && (
            <div className="insights-toggle flex-wrap" role="group" aria-label="Choose innings">
              {innings.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={current?.id === item.id}
                  className={`min-h-11 ${current?.id === item.id ? "is-active" : ""}`}
                  onClick={() => setInningsId(item.id)}
                >
                  {teamInitials(teamName(data, item.battingTeamId))} · Innings {item.number}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="broadcast-panel flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="min-w-0 space-y-1 text-xs">
          <p role="status" className="font-semibold">
            {query.isPaused
              ? "Offline — refresh paused"
              : query.isError
                ? "Refresh failed"
                : query.isFetching
                  ? "Refreshing match insights…"
                  : query.data
                    ? "Match insights loaded"
                    : "Waiting for match insights"}
          </p>
          {query.dataUpdatedAt > 0 && (
            <p className="insights-muted">
              Last successful fetch:{" "}
              {new Date(query.dataUpdatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
              {" · "}
              {isLive ? "Auto-refresh every 15 seconds when visible" : "Completed match"}
            </p>
          )}
        </div>
        <button
          type="button"
          className="action-secondary min-h-11 shrink-0"
          disabled={query.isFetching || query.isPaused}
          onClick={() => void query.refetch()}
        >
          <RefreshCw className="size-4" aria-hidden="true" /> Refresh insights
        </button>
      </div>
      {query.data && !query.isError && query.isPaused && (
        <p className="broadcast-panel p-3 text-sm" role="status">
          Showing the last successfully loaded figures while offline. They may be out of date.
        </p>
      )}
      {current && !query.isError && current.progressVerification === "unavailable" && (
        <p className="broadcast-panel p-3 text-xs" role="status">
          Stored delivery and innings totals reconcile, but no published over-progress projection is
          available for this match. Team deductions and non-delivery dismissals cannot be
          independently reconciled here.
        </p>
      )}
      {inconsistent ? (
        <div className="broadcast-panel insights-empty" role="alert">
          <p className="text-sm">
            {query.error instanceof InsightProgressError
              ? query.error.message
              : "Stored match records could not be reconciled."}{" "}
            Analysis and exports are paused until verification succeeds.
          </p>
        </div>
      ) : query.isError ? (
        <div className="broadcast-panel insights-empty" role="alert">
          <p className="text-sm">
            Match insights could not be verified. Analysis and exports are paused. Use Refresh
            insights to try again.
          </p>
        </div>
      ) : query.isPending && query.isPaused ? (
        <div className="broadcast-panel insights-empty" role="status">
          <p className="text-sm">Connect to the internet to load match insights.</p>
        </div>
      ) : query.isPending ? (
        <div className="grid gap-4 lg:grid-cols-5" aria-busy="true">
          <div className="broadcast-panel insights-skeleton lg:col-span-3" />
          <div className="broadcast-panel insights-skeleton lg:col-span-2" />
        </div>
      ) : !current || current.balls.length === 0 ? (
        <div className="broadcast-panel insights-empty">
          <Activity className="size-6 text-gold" aria-hidden="true" />
          <p className="insights-muted text-sm">
            No balls recorded in this innings yet. Charts fill in as the scorer records deliveries.
          </p>
        </div>
      ) : (
        <InningsInsights
          data={data}
          match={match}
          innings={current}
          all={innings}
          onViewStats={onViewStats}
        />
      )}
    </section>
  );
}

function InningsInsights({
  data,
  match,
  innings,
  all,
  onViewStats,
}: {
  data: PlatformDashboardData;
  match: MatchRecord;
  innings: InsightInnings;
  all: InsightInnings[];
  onViewStats?: (() => void) | undefined;
}) {
  return (
    <InningsDashboard
      innings={innings}
      allInnings={all}
      maxOvers={oversPerInnings(match)}
      ballsPerOver={ballsPerOver(match)}
      teamName={(id) => teamName(data, id)}
      playerName={(id) => playerName(data, id)}
      onViewStats={onViewStats}
    />
  );
}

/** Demo-style match dashboard: run-rate chart with chase line, colour wagon wheel and top performers. */
export function InningsDashboard({
  innings,
  allInnings,
  maxOvers,
  ballsPerOver: perOver,
  teamName: nameOfTeam,
  playerName: nameOfPlayer,
  onViewStats,
}: {
  innings: InsightInningsData;
  allInnings: InsightInningsData[];
  maxOvers: number | null;
  ballsPerOver: number;
  teamName: (id: string) => string;
  playerName: (id: string) => string;
  onViewStats?: (() => void) | undefined;
}) {
  const points = overProgression(innings.balls, perOver);
  const wheelBalls = toWheelBalls(innings.balls);
  const batters = topBatters(innings.balls);
  const bowlers = topBowlers(innings.balls, perOver);
  const allRounders = topAllRounders(
    allInnings.flatMap((item) => item.balls),
    perOver,
  );
  const last = points.at(-1);
  const legalBalls = innings.balls.filter((ball) => ball.legal).length;
  const ballsLeft = maxOvers ? Math.max(0, maxOvers * perOver - legalBalls) : null;
  const required =
    innings.target && ballsLeft && last
      ? Math.max(0, ((innings.target - last.totalRuns) * perOver) / ballsLeft)
      : null;
  const requiredLine =
    innings.target && maxOvers
      ? requiredRateByOver(points, innings.target, maxOvers, perOver)
      : null;
  const projected = maxOvers && last ? Math.round(last.runRate * maxOvers) : null;
  const oversText = (balls: number) => `${Math.floor(balls / perOver)}.${balls % perOver}`;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-5">
        <article className="broadcast-panel lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="panel-kicker">Run rate over time</h3>
            <div className="insights-legend">
              <span>
                <i className="legend-bar" />
                Runs per over
              </span>
              <span>
                <i className="legend-line" />
                Run rate
              </span>
              {requiredLine && (
                <span>
                  <i className="legend-dash" />
                  Required rate
                </span>
              )}
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_9.5rem]">
            <RunRateChart points={points} maxOvers={maxOvers} required={requiredLine} />
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              <RateStat
                label="Current run rate"
                value={(last?.runRate ?? 0).toFixed(2)}
                tone="crimson"
              />
              {required !== null ? (
                <RateStat label="Required rate" value={required.toFixed(2)} tone="gold" />
              ) : (
                <RateStat
                  label="Projected score"
                  value={projected !== null ? String(projected) : "—"}
                  tone="gold"
                />
              )}
              {innings.target ? (
                <RateStat label="Target" value={String(innings.target)} />
              ) : (
                <RateStat label="Score" value={`${last?.totalRuns ?? 0}`} />
              )}
              <RateStat
                label={ballsLeft !== null ? "Overs left" : "Overs bowled"}
                value={ballsLeft !== null ? oversText(ballsLeft) : oversText(legalBalls)}
              />
            </dl>
          </div>
        </article>
        <div className="lg:col-span-2">
          <WagonWheelField
            balls={wheelBalls}
            playerName={nameOfPlayer}
            kicker={`${oversText(legalBalls)} overs · shot map`}
            compact
          />
        </div>
      </div>
      <InningsCoachingEvidence balls={innings.balls} />
      <OverAnalysis innings={innings} ballsPerOver={perOver} />
      <MatchCharts
        innings={innings}
        allInnings={allInnings}
        ballsPerOver={perOver}
        maxOvers={maxOvers}
        teamName={nameOfTeam}
        playerName={nameOfPlayer}
      />
      <article className="broadcast-panel">
        <div className="flex items-center justify-between gap-2">
          <h3 className="panel-kicker">Top performers</h3>
          {onViewStats && (
            <button
              type="button"
              className="action-secondary min-h-9 px-3 text-xs"
              onClick={onViewStats}
            >
              View full stats
            </button>
          )}
        </div>
        <div className="mt-3 grid gap-5 md:grid-cols-3">
          <div>
            <p className="performer-head">
              <Trophy className="size-3.5" aria-hidden="true" />
              Batters · {nameOfTeam(innings.battingTeamId)}
            </p>
            <ul className="mt-2 divide-y divide-[var(--broadcast-border)]">
              {batters.map((line) => (
                <PerformerRow
                  key={line.playerId}
                  name={nameOfPlayer(line.playerId)}
                  detail={`${line.fours}×4 · ${line.sixes}×6`}
                  figure={`${line.runs}${line.out ? "" : "*"} (${line.balls})`}
                />
              ))}
            </ul>
          </div>
          <div>
            <p className="performer-head">
              <Target className="size-3.5" aria-hidden="true" />
              Bowlers · {nameOfTeam(innings.bowlingTeamId)}
            </p>
            <ul className="mt-2 divide-y divide-[var(--broadcast-border)]">
              {bowlers.map((line) => (
                <PerformerRow
                  key={line.playerId}
                  name={nameOfPlayer(line.playerId)}
                  detail={`${line.overs} overs`}
                  figure={`${line.wickets}/${line.runs}`}
                />
              ))}
            </ul>
          </div>
          <div>
            <p className="performer-head">
              <Users className="size-3.5" aria-hidden="true" />
              All-rounders
            </p>
            {allRounders.length ? (
              <ul className="mt-2 divide-y divide-[var(--broadcast-border)]">
                {allRounders.map((line) => (
                  <PerformerRow
                    key={line.playerId}
                    name={nameOfPlayer(line.playerId)}
                    detail={`${line.runs} (${line.balls}) & ${line.wickets}/${line.runsConceded} (${line.overs})`}
                    figure={`${line.runs + line.wickets * 20}`}
                  />
                ))}
              </ul>
            ) : (
              <p className="insights-muted mt-3 text-xs">
                Shows players who have both batted and bowled in this match.
              </p>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}

function RateStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "crimson" | "gold";
}) {
  return (
    <div className="rate-stat">
      <dt>{label}</dt>
      <dd className={tone === "crimson" ? "rate-stat-crimson" : tone === "gold" ? "text-gold" : ""}>
        {value}
      </dd>
    </div>
  );
}

function PerformerRow({ name, detail, figure }: { name: string; detail: string; figure: string }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="performer-avatar" aria-hidden="true">
        {teamInitials(name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="insights-muted block text-[11px]">{detail}</span>
      </span>
      <span className="font-display text-base font-bold tabular-nums">{figure}</span>
    </li>
  );
}

function RunRateChart({
  points,
  maxOvers,
  required,
}: {
  points: OverPoint[];
  maxOvers: number | null;
  required: { over: number; rate: number | null }[] | null;
}) {
  const width = 520;
  const height = 240;
  const pad = { left: 30, right: 10, top: 12, bottom: 26 };
  // Without a known match length, leave room for a few more overs so bars keep a sensible width.
  const overs = Math.max(maxOvers ?? (points.at(-1)?.over ?? 0) + 3, points.at(-1)?.over ?? 1, 5);
  const requiredRates = (required ?? []).flatMap((item) => (item.rate == null ? [] : [item.rate]));
  const { lower, upper, ticks } = scoreChartRange([
    ...points.map((point) => point.runs),
    ...points.map((point) => point.runRate),
    ...requiredRates,
  ]);
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const x = (over: number) => pad.left + ((over - 0.5) / overs) * plotW;
  const y = (value: number) => pad.top + plotH - ((value - lower) / (upper - lower)) * plotH;
  const barW = Math.min(26, Math.max(3, (plotW / overs) * 0.55));
  const xStep = overs > 50 ? 10 : overs > 20 ? 5 : overs > 10 ? 2 : 1;
  const line = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${x(point.over).toFixed(1)},${y(point.runRate).toFixed(1)}`,
    )
    .join(" ");
  // Required rate is measured at over boundaries, so it is drawn from x = 0 (start of the chase).
  const atBoundary = (over: number) => pad.left + (over / overs) * plotW;
  const requiredPath = (required ?? [])
    .filter((item) => item.rate != null)
    .map(
      (item, index) =>
        `${index === 0 ? "M" : "L"}${atBoundary(item.over).toFixed(1)},${y(item.rate!).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="insights-chart"
      role="img"
      aria-label={`Run rate chart over ${points.length} overs`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(tick)}
            y2={y(tick)}
            className="chart-grid"
          />
          <text x={pad.left - 6} y={y(tick) + 3} textAnchor="end" className="chart-label">
            {tick}
          </text>
        </g>
      ))}
      {Array.from({ length: Math.floor(overs / xStep) + 1 }, (_, index) => index * xStep)
        .filter((over) => over > 0)
        .map((over) => (
          <text key={over} x={x(over)} y={height - 8} textAnchor="middle" className="chart-label">
            {over}
          </text>
        ))}
      {points.map((point) => (
        <rect
          key={point.over}
          x={x(point.over) - barW / 2}
          y={Math.min(y(0), y(point.runs))}
          width={barW}
          height={Math.abs(y(0) - y(point.runs))}
          rx={2}
          className={point.wickets > 0 ? "chart-bar chart-bar-wicket" : "chart-bar"}
        >
          <title>{`Over ${point.over}: ${point.runs} runs${point.wickets ? `, ${point.wickets} wicket${point.wickets > 1 ? "s" : ""}` : ""}`}</title>
        </rect>
      ))}
      {requiredPath && <path d={requiredPath} className="chart-required" />}
      <path d={line} className="chart-line" />
      {points.map((point) => (
        <circle
          key={point.over}
          cx={x(point.over)}
          cy={y(point.runRate)}
          r={3}
          className="chart-dot"
        />
      ))}
    </svg>
  );
}

/** Club dashboard balls in the wagon wheel's shape (ball number counted within each over). */
function toWheelBalls(balls: InsightBall[]): WheelBall[] {
  const inOver = new Map<number, number>();
  return balls.map((ball, index) => {
    const n = (inOver.get(ball.over) ?? 0) + (ball.legal ? 1 : 0);
    inOver.set(ball.over, n);
    return {
      id: `b${index}`,
      over: ball.over,
      ball: Math.max(1, n),
      strikerId: ball.strikerId,
      bowlerId: ball.bowlerId,
      batterRuns: ball.batterRuns,
      fieldZone: ball.fieldZone,
      wicket: Boolean(ball.dismissalType),
    };
  });
}
