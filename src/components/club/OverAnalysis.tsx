import { Download } from "lucide-react";
import { overAnalysisCsv, overAnalysisRows } from "@/lib/over-analysis";
import type { InsightInningsData } from "@/lib/match-insights";
import { downloadCsv } from "@/lib/stats-export";

export function OverAnalysis({
  innings,
  ballsPerOver,
}: {
  innings: InsightInningsData;
  ballsPerOver: number;
}) {
  const rows = overAnalysisRows(innings.balls, ballsPerOver);
  const latest = rows.at(-1);
  if (!latest) return null;

  return (
    <section className="broadcast-panel space-y-3" aria-label="Over-by-over analysis">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="panel-kicker">Over-by-over analysis</h3>
          <p className="mt-1 text-sm font-semibold tabular-nums">
            {latest.totalRuns}/{latest.totalWickets} · {latest.oversBowled} overs
          </p>
          <p className="insights-muted mt-1 text-xs">
            Delivery-derived figures for innings {innings.number}, including extras.
          </p>
        </div>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() =>
            downloadCsv(`criclume-innings-${innings.number}-overs.csv`, overAnalysisCsv(rows))
          }
        >
          <Download className="size-4" aria-hidden="true" /> Export CSV
        </button>
      </div>
      <details className="rounded-xl border border-border">
        <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">
          View figures by over ({rows.length})
        </summary>
        <div
          className="overflow-x-auto px-3 pb-3"
          tabIndex={0}
          role="region"
          aria-label="Scrollable over-by-over statistics"
        >
          <table className="w-full min-w-[36rem] text-left text-xs tabular-nums">
            <caption className="sr-only">Over-by-over figures for innings {innings.number}</caption>
            <thead>
              <tr className="border-b border-border">
                {["Over", "Legal balls", "Runs", "Wkts", "Score", "Overs", "Run rate"].map(
                  (label) => (
                    <th
                      key={label}
                      scope="col"
                      className="whitespace-nowrap px-2 py-3 font-semibold"
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.over} className="border-b border-border last:border-0">
                  <th scope="row" className="px-2 py-3 font-semibold">
                    {row.over}
                  </th>
                  <td className="px-2 py-3">{row.legalInOver}</td>
                  <td className="px-2 py-3">{row.runs}</td>
                  <td className="px-2 py-3">{row.wickets}</td>
                  <td className="px-2 py-3">
                    {row.totalRuns}/{row.totalWickets}
                  </td>
                  <td className="px-2 py-3">{row.oversBowled}</td>
                  <td className="px-2 py-3">{row.runRate?.toFixed(2) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="insights-muted text-xs">
        The latest over may be incomplete. Run rate is unavailable until a legal ball is recorded.
      </p>
    </section>
  );
}
