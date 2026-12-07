import { useState } from "react";
import { downloadCsv, toCsv } from "@/lib/stats-export";
import { can, roleLabels, type PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoPointsDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [teamId, setTeamId] = useState("");
  const [points, setPoints] = useState("1");
  const [reason, setReason] = useState("");
  const [reversalId, setReversalId] = useState("");
  const [reversalReason, setReversalReason] = useState("");
  const manager = can(role, "competition.manage");
  if (!manager && !can(role, "audit.review")) return null;
  const rows = workspace.pointAdjustments;
  const reversed = new Set(rows.flatMap((row) => (row.reverses ? [row.reverses] : [])));
  const active = rows.filter((row) => row.points < 0 && !reversed.has(row.id));
  const name = (id: string) => workspace.teams.find((team) => team.id === id)?.name ?? "Team";
  const canDeduct =
    rows.length + active.length + 2 <= 100 &&
    workspace.teams.some((team) => team.id === teamId) &&
    /^(?:[1-9]|1[0-9]|20)$/.test(points) &&
    reason.trim().length >= 3;
  const canReverse =
    active.some((row) => row.id === reversalId) && reversalReason.trim().length >= 3;

  return (
    <section className="space-y-4 rounded-xl border border-border p-4">
      <div>
        <p className="panel-kicker">Competition administration</p>
        <h3 className="font-semibold">Practice points deductions</h3>
        <p className="office-meta">
          Non-match penalties change league points, not scores. A reversal restores the points and
          preserves the original decision. Fictional reasons only.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border p-3">
          <p className="office-meta">Active deductions</p>
          <p className="font-display text-2xl font-bold tabular-nums">{active.length}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="office-meta">Net points removed</p>
          <p className="font-display text-2xl font-bold tabular-nums">
            {active.reduce((sum, row) => sum - row.points, 0)}
          </p>
        </div>
      </div>
      {manager && (
        <div className="grid gap-3 lg:grid-cols-2">
          <form
            className="min-w-0 space-y-3 rounded-lg border border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (canDeduct && dispatch("competition:deduct", teamId, points, reason.trim())) {
                setReason("");
                setPoints("1");
              }
            }}
          >
            <h4 className="font-semibold">Record a deduction</h4>
            <label className="block">
              <span className="office-label">Team</span>
              <select
                className="scorer-input"
                value={teamId}
                onChange={(event) => setTeamId(event.target.value)}
                required
              >
                <option value="">Choose a team</option>
                {workspace.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="office-label">Points to deduct (1–20)</span>
              <input
                className="scorer-input"
                type="number"
                min={1}
                max={20}
                step={1}
                required
                value={points}
                onChange={(event) => setPoints(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="office-label">Fictional penalty reason</span>
              <input
                className="scorer-input"
                required
                minLength={3}
                maxLength={160}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <button type="submit" className="action-primary min-h-11" disabled={!canDeduct}>
              Deduct practice points
            </button>
            {rows.length + active.length + 2 > 100 && (
              <p className="office-meta">The practice ledger is full for new deductions.</p>
            )}
          </form>
          <form
            className="min-w-0 space-y-3 rounded-lg border border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                canReverse &&
                dispatch("competition:reverse", reversalId, "", reversalReason.trim())
              ) {
                setReversalReason("");
                setReversalId("");
              }
            }}
          >
            <h4 className="font-semibold">Reverse a deduction</h4>
            <label className="block">
              <span className="office-label">Active deduction</span>
              <select
                className="scorer-input"
                value={reversalId}
                onChange={(event) => setReversalId(event.target.value)}
                required
              >
                <option value="">Choose a deduction</option>
                {active.map((row) => (
                  <option key={row.id} value={row.id}>
                    {name(row.teamId)} · {row.points} · {row.reason}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="office-label">Fictional reversal reason</span>
              <input
                className="scorer-input"
                required
                minLength={3}
                maxLength={160}
                value={reversalReason}
                onChange={(event) => setReversalReason(event.target.value)}
              />
            </label>
            <button type="submit" className="action-secondary min-h-11" disabled={!canReverse}>
              Restore practice points
            </button>
          </form>
        </div>
      )}
      <details className="space-y-2 rounded-lg border border-border p-3">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">
          Points decision history ({rows.length})
        </summary>
        {!!rows.length && (
          <button
            type="button"
            className="action-secondary min-h-11"
            onClick={() =>
              downloadCsv(
                "criclume-practice-points.csv",
                toCsv([
                  ["Decision ID", "Team", "Points", "Role", "Reason", "Reverses"],
                  ...rows.map((row) => [
                    row.id,
                    name(row.teamId),
                    row.points,
                    roleLabels[row.role],
                    row.reason,
                    row.reverses ?? "",
                  ]),
                ]),
              )
            }
          >
            Export points decisions
          </button>
        )}
        {!rows.length && <p className="office-meta">No points decisions recorded.</p>}
        <ol className="space-y-2">
          {rows
            .slice(-12)
            .reverse()
            .map((row) => (
              <li key={row.id} className="space-y-1 rounded-lg border border-border p-3">
                <p className="break-words font-semibold">
                  {name(row.teamId)} · {row.points > 0 ? "+" : ""}
                  {row.points} points
                </p>
                <p className="office-meta">
                  {roleLabels[row.role]} ·{" "}
                  {row.reverses ? "Reversal" : reversed.has(row.id) ? "Reversed" : "Active"}
                </p>
                <p className="break-words text-sm">{row.reason}</p>
              </li>
            ))}
        </ol>
      </details>
    </section>
  );
}
