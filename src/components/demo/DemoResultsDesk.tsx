import { useState } from "react";
import { DemoPointsDesk } from "@/components/demo/DemoPointsDesk";
import { DemoConfirmationDesk } from "@/components/demo/DemoConfirmationDesk";
import { practiceConfirmationsComplete } from "@/lib/demo-result-confirmations";
import { DemoCompetitionRulesDesk } from "@/components/demo/DemoCompetitionRulesDesk";
import { currentPracticeRules } from "@/lib/demo-competition-rules";
import { downloadCsv, toCsv } from "@/lib/stats-export";
import { matchResult } from "@/lib/cricket";
import { can, roleLabels, type PlatformRole } from "@/lib/platform";
import {
  demoLeagueTable,
  demoResultReviewHistory,
  type DemoCommand,
  type DemoWorkspace,
} from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoResultsDesk({
  workspace,
  role,
  dispatch,
  journal,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
  journal: readonly DemoCommand[];
}) {
  const [filter, setFilter] = useState<"all" | "pending" | "reviewed">("all");
  const table = demoLeagueTable(workspace);
  const rules = currentPracticeRules(workspace.ruleHistory);
  const completed = workspace.fixtures.flatMap((fixture) => {
    const match = workspace.matches[fixture.id];
    const result = match?.status === "completed" ? matchResult(match) : null;
    return result ? [{ fixture, result }] : [];
  });
  const name = (id: string) => workspace.teams.find((team) => team.id === id)?.name ?? "Team";
  const manager = can(role, "fixtures.manage");
  const history =
    manager || can(role, "audit.review") ? demoResultReviewHistory(workspace, journal) : [];

  const pending = completed.filter(
    ({ fixture }) => !workspace.reviewedResults.includes(fixture.id),
  );
  const visible = completed.filter(({ fixture }) => {
    const reviewed = workspace.reviewedResults.includes(fixture.id);
    return filter === "all" || reviewed === (filter === "reviewed");
  });

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="panel-kicker">Practice competition</p>
        <h2 className="font-display text-xl font-bold">Results and league table</h2>
        <p className="office-meta">
          Complete a scoring exercise, then switch to an authorised organiser to review its result.
          Only reviewed results count. Rankings use points and wins. Net run rate (NRR) is
          informational for this fixed two-over exercise. Recorded points adjustments are included
          in the standings.
        </p>
      </div>
      <DemoCompetitionRulesDesk
        key={workspace.id + ":" + role + ":" + rules.version}
        workspace={workspace}
        role={role}
        dispatch={dispatch}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter results">
        {(["all", "pending", "reviewed"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={filter === option}
            className={filter === option ? "action-primary min-h-11" : "action-secondary min-h-11"}
            onClick={() => setFilter(option)}
          >
            {option === "all"
              ? "All (" + completed.length + ")"
              : option === "pending"
                ? "Awaiting review (" + pending.length + ")"
                : "Reviewed (" + (completed.length - pending.length) + ")"}
          </button>
        ))}
      </div>
      <div className="grid gap-2 xl:grid-cols-2">
        {visible.map(({ fixture, result }) => {
          const reviewed = workspace.reviewedResults.includes(fixture.id);
          const confirmation = workspace.resultConfirmations[fixture.id];
          const mayReview =
            manager && (!(confirmation || fixture.cupStage) || can(role, "competition.manage"));
          const locked = fixture.cupStage === "semifinal" && !!workspace.cup?.finalId;
          return (
            <div key={fixture.id} className="space-y-2 rounded-lg border border-border p-3">
              <h3 className="break-words text-sm font-semibold">
                {name(fixture.home)} v {name(fixture.away)}
              </h3>
              <p className="text-sm">{result.text}</p>
              <p className="office-meta">
                {reviewed
                  ? fixture.cupStage
                    ? "Reviewed cup result"
                    : "Reviewed; counted in table"
                  : "Awaiting organiser review"}
              </p>
              <DemoConfirmationDesk
                key={confirmation?.round ?? "not-requested"}
                fixtureId={fixture.id}
                home={name(fixture.home)}
                away={name(fixture.away)}
                round={confirmation}
                reviewed={reviewed}
                role={role}
                dispatch={dispatch}
              />
              {fixture.cupStage && !result.winnerTeamId && (
                <p className="office-meta">A decisive result is required before cup approval.</p>
              )}
              {locked && (
                <p className="office-meta">Semifinal locked because its winner has advanced.</p>
              )}
              {mayReview &&
                !locked &&
                (reviewed ? (
                  <ReopenResultForm
                    onReopen={(reason) => dispatch("result:reopen-reason", fixture.id, reason)}
                  />
                ) : (
                  <button
                    type="button"
                    className="action-secondary min-h-11"
                    disabled={
                      (!!confirmation && !practiceConfirmationsComplete(confirmation)) ||
                      (!!fixture.cupStage && !result.winnerTeamId)
                    }
                    onClick={() => dispatch("result:review", fixture.id)}
                  >
                    {confirmation && !practiceConfirmationsComplete(confirmation)
                      ? "Awaiting both confirmations"
                      : "Approve practice result"}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      {!completed.length && (
        <p className="office-meta">No completed matches yet. Finish both innings in Matches.</p>
      )}
      {completed.length > 0 && visible.length === 0 && (
        <p className="office-meta" role="status">
          No results match this filter.
        </p>
      )}
      {(manager || can(role, "audit.review")) && (
        <details className="space-y-3 rounded-lg border border-border p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            Result review history ({history.length})
          </summary>
          <p className="office-meta">
            Last 12 practice decisions in journal order. Reopened results leave the standings until
            approved again.
          </p>
          {history.length > 0 && (
            <button
              type="button"
              className="action-secondary min-h-11"
              onClick={() =>
                downloadCsv(
                  "criclume-practice-result-review.csv",
                  toCsv([
                    ["Sequence", "Fixture", "Role", "Decision", "Side", "Fictional reason"],
                    ...history.map((entry) => {
                      const fixture = workspace.fixtures.find(
                        (item) => item.id === entry.fixtureId,
                      );
                      return [
                        entry.sequence,
                        fixture
                          ? name(fixture.home) + " v " + name(fixture.away)
                          : "Practice match",
                        roleLabels[entry.role],
                        entry.action,
                        entry.side ?? "",
                        entry.reason ?? "",
                      ];
                    }),
                  ]),
                )
              }
            >
              Export all practice review decisions
            </button>
          )}
          {history.length === 0 && <p className="office-meta">No review decisions recorded.</p>}
          <ol className="space-y-2">
            {history
              .slice(-12)
              .reverse()
              .map((entry) => {
                const fixture = workspace.fixtures.find((item) => item.id === entry.fixtureId);
                return (
                  <li key={entry.sequence} className="rounded-lg border border-border p-3">
                    <p className="break-words font-semibold">
                      {fixture ? name(fixture.home) + " v " + name(fixture.away) : "Practice match"}
                    </p>
                    <p className="office-meta">
                      #{entry.sequence} · {roleLabels[entry.role]} · {entry.action}
                      {entry.side ? " · " + entry.side : ""}
                    </p>
                    {(entry.reason || entry.action === "reopened") && (
                      <p className="break-words text-sm">
                        {entry.reason ?? "No reason recorded (legacy action)."}
                      </p>
                    )}
                  </li>
                );
              })}
          </ol>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="office-meta" role="status">
          {table.counted} reviewed results counted · {table.nrrCounted} eligible for practice NRR
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() =>
            downloadCsv(
              "criclume-practice-standings.csv",
              toCsv([
                [
                  "Practice rank",
                  "Team",
                  "Played",
                  "Won",
                  "Tied",
                  "Lost",
                  "No result",
                  "Adjustment",
                  "Points",
                  "Practice NRR",
                  "Rules version",
                ],
                ...table.rows.map((row, index) => [
                  index + 1,
                  name(row.teamId),
                  row.played,
                  row.won,
                  row.tied,
                  row.lost,
                  row.noResult,
                  row.pointsAdjustment ?? 0,
                  row.points,
                  row.ballsFaced && row.ballsBowled ? row.netRunRate.toFixed(3) : "",
                  rules.version,
                ]),
              ]),
            )
          }
        >
          Export practice standings
        </button>
      </div>
      <div className="grid gap-2">
        {table.rows.map((row, index) => (
          <div
            key={row.teamId}
            className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border p-3"
          >
            <span className="font-display text-lg font-bold tabular-nums">{index + 1}</span>
            <div className="min-w-0">
              <p className="break-words font-semibold">{name(row.teamId)}</p>
              <p className="office-meta">
                {row.played} played · {row.won} won · {row.tied} tied · {row.lost} lost{" "}
                {row.noResult} NR
              </p>
              {!!row.pointsAdjustment && (
                <p className="office-meta">Points adjustment: {row.pointsAdjustment}</p>
              )}
            </div>
            <div className="text-right tabular-nums">
              <p className="font-bold">{row.points} pts</p>
              <p className="office-meta">
                NRR {row.ballsFaced && row.ballsBowled ? row.netRunRate.toFixed(3) : "—"}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="office-meta">
        Practice NRR uses the allotted overs except for a successful chase. Matches without
        calculable NRR, including a chase won before a legal ball, do not contribute to it.
      </p>
      {(can(role, "competition.manage") || can(role, "audit.review")) && (
        <DemoPointsDesk workspace={workspace} role={role} dispatch={dispatch} />
      )}
    </section>
  );
}

function ReopenResultForm({ onReopen }: { onReopen: (reason: string) => boolean }) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 3;
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && onReopen(reason.trim())) setReason("");
      }}
    >
      <label className="block">
        <span className="office-label">Fictional correction reason</span>
        <input
          className="scorer-input"
          required
          minLength={3}
          maxLength={160}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Example: check the final delivery"
        />
      </label>
      <button type="submit" className="action-secondary min-h-11" disabled={!valid}>
        Reopen result for correction
      </button>
    </form>
  );
}
