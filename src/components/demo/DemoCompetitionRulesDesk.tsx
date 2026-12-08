import { useState } from "react";
import { can, roleLabels, type PlatformRole } from "@/lib/platform";
import { demoCompetitionId } from "@/lib/demo-fixtures";
import {
  currentPracticeRules,
  parsePracticePoints,
  practiceRulesLocked,
} from "@/lib/demo-competition-rules";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;
const fields = [
  ["win", "Win"],
  ["tie", "Tie"],
  ["noResult", "No result"],
  ["loss", "Loss"],
] as const;

export function DemoCompetitionRulesDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const rules = currentPracticeRules(workspace.ruleHistory);
  const [values, setValues] = useState(() => ({
    win: String(rules.points.win),
    tie: String(rules.points.tie),
    noResult: String(rules.points.noResult),
    loss: String(rules.points.loss),
  }));
  const [reason, setReason] = useState("");
  const locked = practiceRulesLocked(
    Object.keys(workspace.matches).length,
    workspace.pointAdjustments.length,
    workspace.ruleHistory.length,
  );
  const manager = can(role, "competition.manage");
  const payload = JSON.stringify([
    rules.version,
    ...fields.map(([field]) => (values[field] === "" ? null : Number(values[field]))),
  ]);
  const changed = fields.some(([field]) => Number(values[field]) !== rules.points[field]);
  const valid =
    !locked &&
    changed &&
    !!parsePracticePoints(payload, rules.version) &&
    reason.trim().length >= 3;
  return (
    <section className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Competition points policy</h3>
          <p className="office-meta">Version {rules.version} · Two-over practice format</p>
        </div>
        <span className="rounded-md border border-border px-2 py-1 text-xs font-medium">
          {locked ? "Locked" : "Pre-match"}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {fields.map(([field, label]) => (
          <div key={field} className="rounded-md border border-border p-2">
            <dt className="office-meta">{label}</dt>
            <dd className="font-display text-xl font-bold tabular-nums">{rules.points[field]}</dd>
          </div>
        ))}
      </dl>
      <p className="office-meta">
        Points first, wins second. The policy is frozen after the first match starts or any points
        adjustment is made, so existing scores and penalties cannot be reinterpreted.
      </p>
      {manager && !locked && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              valid &&
              dispatch("competition:rules", demoCompetitionId(workspace.id), payload, reason.trim())
            ) {
              setReason("");
            }
          }}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {fields.map(([field, label]) => (
              <label key={field} className="block min-w-0">
                <span className="office-label">{label} points</span>
                <input
                  className="scorer-input"
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  required
                  value={values[field]}
                  onChange={(event) =>
                    setValues((previous) => ({ ...previous, [field]: event.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <p className="office-meta">
            Whole numbers from 0 to 20; a win must award more than other outcomes, and a loss cannot
            award more than a tie or no result.
          </p>
          <label className="block">
            <span className="office-label">Fictional policy change reason</span>
            <input
              className="scorer-input"
              minLength={3}
              maxLength={160}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button type="submit" className="action-primary min-h-11" disabled={!valid}>
            Save new rules version
          </button>
        </form>
      )}
      {locked && (
        <p className="office-meta" role="status">
          Further changes are locked for this practice scenario. Use a new organisation to rehearse
          another policy.
        </p>
      )}
      {(manager || can(role, "audit.review")) && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            Policy history ({workspace.ruleHistory.length})
          </summary>
          <ol className="space-y-2">
            {[...workspace.ruleHistory].reverse().map((entry) => (
              <li key={entry.version} className="rounded-md border border-border p-2">
                <p className="text-sm font-semibold">
                  Version {entry.version} · {entry.role ? roleLabels[entry.role] : "Seeded policy"}
                </p>
                <p className="office-meta">
                  {fields.map(([field, label]) => label + " " + entry.points[field]).join(" · ")}
                </p>
                <p className="break-words text-sm">{entry.reason}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
