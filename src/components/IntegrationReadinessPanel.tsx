import { useEffect, useRef, useState } from "react";
import { invokePlatformFunction } from "@/lib/cloud";
import {
  integrationChecksForDisplay,
  integrationReportCurrent,
  integrationReportLifetimeMs,
  integrationStatusLabels,
  parseIntegrationReport,
  releaseEvidence,
  safeIntegrationSummary,
  summarizeIntegrationReport,
  type IntegrationReport,
} from "@/lib/integration-report";

export function IntegrationReadinessPanel({ organisationId }: { organisationId: string }) {
  return <ScopedReadinessPanel key={organisationId} organisationId={organisationId} />;
}

function ScopedReadinessPanel({ organisationId }: { organisationId: string }) {
  const mounted = useRef(false);
  const request = useRef(0);
  const locked = useRef(false);
  const [report, setReport] = useState<IntegrationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [needsActionOnly, setNeedsActionOnly] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current += 1;
      locked.current = false;
    };
  }, []);

  useEffect(() => {
    if (!report) return;
    const checkFreshness = () => {
      if (!integrationReportCurrent(report, Date.now())) setStale(true);
    };
    const expiresAt = Date.parse(report.checkedAt) + integrationReportLifetimeMs;
    const timer = window.setTimeout(checkFreshness, Math.max(0, expiresAt - Date.now()));
    document.addEventListener("visibilitychange", checkFreshness);
    window.addEventListener("focus", checkFreshness);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkFreshness);
      window.removeEventListener("focus", checkFreshness);
    };
  }, [report]);

  const refresh = async () => {
    if (!mounted.current || locked.current) return;
    locked.current = true;
    const id = ++request.current;
    const active = () => mounted.current && request.current === id;
    setReport(null);
    setStale(false);
    setNeedsActionOnly(false);
    setCopyStatus("");
    setBusy(true);
    setError("");
    try {
      const result = await invokePlatformFunction<unknown>("integration-readiness", {
        organisationId,
      });
      if (!active()) return;
      const parsed = parseIntegrationReport(result);
      if (!parsed || !integrationReportCurrent(parsed, Date.now())) {
        setError("Invalid or expired configuration report. Check the deployed function and retry.");
        return;
      }
      setReport(parsed);
    } catch {
      if (!active()) return;
      setError(
        "Readiness could not be checked. Verify administrator access and function deployment.",
      );
    } finally {
      if (active()) {
        locked.current = false;
        setBusy(false);
      }
    }
  };

  const summary = report && !stale ? summarizeIntegrationReport(report) : null;

  const visibleChecks =
    report && summary ? integrationChecksForDisplay(report, needsActionOnly) : [];
  const copyReport = async () => {
    if (!report || stale || !mounted.current) return;
    const id = request.current;
    const active = () => mounted.current && request.current === id;
    const safe = safeIntegrationSummary(report, Date.now());
    if (!safe) {
      setStale(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(safe);
      if (active()) setCopyStatus("Configuration summary copied.");
    } catch {
      if (active()) setCopyStatus("Clipboard unavailable. Use the on-screen report instead.");
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Integration readiness</h3>
        <button
          type="button"
          className="action-primary min-h-11"
          disabled={busy}
          onClick={() => void refresh()}
        >
          {busy ? "Checking…" : "Check configuration"}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Read-only configuration checks, not production release approval. Live provider acceptance
        and recovery evidence must be verified separately.
      </p>
      {busy && (
        <p role="status" className="mt-3 text-sm text-foreground">
          Requesting a fresh configuration report…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-200">
          {error}
        </p>
      )}
      {report && (
        <p className="mt-3 text-xs text-muted-foreground">
          Checked {new Date(report.checkedAt).toLocaleString()} · reports expire after 10 minutes.
        </p>
      )}
      {stale && (
        <p role="status" className="mt-3 text-sm text-amber-700 dark:text-amber-200">
          This configuration report is no longer current. Run the checks again before relying on the
          results.
        </p>
      )}
      {report && summary && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["Checks responded", summary.responded],
              ["Configured", summary.configured],
              ["Need attention", summary.needsAttention],
              ["Disabled", summary.disabled],
              ["Unverified", summary.unverified],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          {summary.missingChecks.length > 0 && (
            <div role="alert" className="mt-3 rounded-lg border border-amber-300/20 p-3">
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-200">
                Incomplete report
              </p>
              <p className="mt-1 text-xs text-foreground">
                Not returned: {summary.missingChecks.join(", ")}. Verify the deployed function
                version before relying on this report.
              </p>
            </div>
          )}
          <details className="mt-4 rounded-xl border border-border p-3">
            <summary className="cursor-pointer py-2 text-sm font-semibold">
              P0–P12 delivery evidence
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Configuration is not release approval. This roadmap does not replace the protected
              release gate or real operational acceptance.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {releaseEvidence(report).map((phase) => (
                <section key={phase.title} className="min-w-0 rounded-lg border border-border p-3">
                  <h4 className="text-sm font-semibold">{phase.title}</h4>
                  <p className="mt-2 text-xs text-muted-foreground">{phase.evidence}</p>
                  <ul className="mt-2 space-y-1 text-xs">
                    {phase.checks.map((check) => (
                      <li key={check.id} className="flex flex-wrap justify-between gap-x-2">
                        <span>{check.label}</span>
                        <span className="font-semibold">
                          {check.status === "not-returned"
                            ? "Not returned"
                            : integrationStatusLabels[check.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs font-semibold">Live acceptance required</p>
                </section>
              ))}
            </div>
          </details>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter integration checks"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={!needsActionOnly}
                className={
                  !needsActionOnly ? "action-primary min-h-11" : "action-secondary min-h-11"
                }
                onClick={() => setNeedsActionOnly(false)}
              >
                All checks ({report.checks.length})
              </button>
              <button
                type="button"
                aria-pressed={needsActionOnly}
                className={
                  needsActionOnly ? "action-primary min-h-11" : "action-secondary min-h-11"
                }
                onClick={() => setNeedsActionOnly(true)}
              >
                Needs action ({summary.needsAttention + summary.unverified})
              </button>
            </div>
            <button
              type="button"
              className="action-secondary min-h-11"
              onClick={() => void copyReport()}
            >
              Copy configuration summary
            </button>
          </div>
          {copyStatus && (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              {copyStatus}
            </p>
          )}
          {visibleChecks.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              No returned checks require configuration or verification action. This does not
              establish production readiness.
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {visibleChecks.map((c) => (
              <div key={c.id} className="min-w-0 break-words rounded-xl border border-border p-3">
                <p className="text-sm font-semibold">{c.label}</p>
                <p
                  className={
                    "mt-1 text-xs font-semibold " +
                    (c.status === "missing" || c.status === "unavailable"
                      ? "text-rose-700 dark:text-rose-200"
                      : c.status === "verified"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-700 dark:text-amber-200")
                  }
                >
                  {integrationStatusLabels[c.status]}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{c.detail}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
