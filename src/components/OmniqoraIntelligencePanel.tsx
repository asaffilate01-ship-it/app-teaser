import { useCallback, useEffect, useState, useRef } from "react";
import { LoaderCircle, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { buildCricketPreview } from "@/lib/cricket-insights";
import { assessCricketAIRequest, assessIntelligenceHistory } from "@/lib/ai-readiness";
import { advisoryCurrent } from "@/lib/intelligence-evidence";
import { McpEvidencePanel } from "@/components/McpEvidencePanel";
import { coachBriefingMarkdown } from "@/lib/coach-briefing";
import type { MatchRecord, TeamRecord } from "@/lib/platform-cloud";
import { intelligenceFixtureLabels } from "@/lib/intelligence-fixture-labels";
import {
  intelligenceTaskOptions,
  listIntelligence,
  readIntelligence,
  requestBudgetedIntelligence,
  verifyIntelligenceConnection,
  type IntelligenceConnection,
  type IntelligenceRequest,
  type IntelligenceTask,
} from "@/lib/omniqora";

const allowedRoles = new Set([
  "owner",
  "league_admin",
  "club_admin",
  "coach",
  "safeguarding_officer",
]);

export function OmniqoraIntelligencePanel({
  organisationId,
  role,
  matches,
  teams,
}: {
  organisationId: string;
  role: string;
  matches: MatchRecord[];
  teams: TeamRecord[];
}) {
  const [selection, setSelection] = useState(matches[0]?.id ?? "");
  const matchId = matches.some((match) => match.id === selection)
    ? selection
    : (matches[0]?.id ?? "");
  return (
    <ScopedIntelligencePanel
      key={`${organisationId}:${role}:${matchId}`}
      organisationId={organisationId}
      role={role}
      matches={matches}
      teams={teams}
      matchId={matchId}
      setMatchId={setSelection}
    />
  );
}

function ScopedIntelligencePanel({
  organisationId,
  role,
  matches,
  teams,
  matchId,
  setMatchId,
}: {
  organisationId: string;
  role: string;
  matches: MatchRecord[];
  teams: TeamRecord[];
  matchId: string;
  setMatchId: (id: string) => void;
}) {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [task, setTask] = useState<IntelligenceTask>("match_insights");
  const [history, setHistory] = useState<IntelligenceRequest[]>([]);
  const [historyWarning, setHistoryWarning] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyRevision, setHistoryRevision] = useState<string | undefined>();
  const [historyComplete, setHistoryComplete] = useState(false);
  const historyGeneration = useRef(0);
  const historyLock = useRef(false);
  const verifyLock = useRef(false);
  const requestLock = useRef(false);
  const [report, setReport] = useState<IntelligenceRequest | null>(null);
  const [reportVerified, setReportVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [connection, setConnection] = useState<IntelligenceConnection | null>(null);
  const [checking, setChecking] = useState(false);
  const mayRequest = allowedRoles.has(role);
  const selectedMatch = matches.find((item) => item.id === matchId);
  const fixtureLabels = intelligenceFixtureLabels(matches, teams);
  const preview = selectedMatch ? buildCricketPreview(selectedMatch, task) : null;
  const readiness = assessCricketAIRequest({
    role,
    hasMatch: Boolean(selectedMatch),
    connection,
  });
  const historyCurrent =
    historyLoaded && historyRevision !== undefined && historyRevision === selectedMatch?.updatedAt;
  const historyReadiness = assessIntelligenceHistory({
    historyLoaded: historyCurrent && historyComplete,
    requests: history,
    task,
  });
  const reportCurrent =
    reportVerified && report !== null && advisoryCurrent(report, selectedMatch?.updatedAt);
  const canStartPaid = readiness.ready && historyReadiness.ready && !checking;
  const downloadBriefing = () => {
    if (!preview) return;
    const content = coachBriefingMarkdown(preview);
    const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "criclume-coach-briefing.md";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const reloadHistory = useCallback(async () => {
    if (!matchId || !mayRequest || historyLock.current) return;
    historyLock.current = true;
    const request = ++historyGeneration.current;
    const current = () => mounted.current && historyGeneration.current === request;
    setLoading(true);
    setHistoryLoaded(false);
    setHistoryComplete(false);
    setHistoryWarning("");
    try {
      const result = await listIntelligence({ organisationId, matchId });
      if (!current()) return;
      setHistory(result.requests);
      setHistoryRevision(result.sourceRevision);
      setHistoryComplete(result.complete);
      setHistoryLoaded(true);
    } catch {
      if (current()) {
        setHistory([]);
        setHistoryRevision(undefined);
        setReportVerified(false);
        setConnection(null);
        setHistoryWarning(
          "Cloud advisory history could not be verified. Free match previews still work. Refresh before starting another run.",
        );
      }
    } finally {
      if (current()) {
        historyLock.current = false;
        setLoading(false);
      }
    }
  }, [organisationId, matchId, mayRequest]);

  useEffect(() => {
    void reloadHistory();
    return () => {
      historyGeneration.current += 1;
      historyLock.current = false;
    };
  }, [reloadHistory]);

  const verify = async () => {
    if (!matchId || !mayRequest || checking || busy || verifyLock.current) return;
    verifyLock.current = true;
    setChecking(true);
    setMessage("");
    setConnection(null);
    try {
      const response = await verifyIntelligenceConnection({ organisationId, matchId });
      if (mounted.current) setConnection(response);
    } catch (error) {
      if (!mounted.current) return;
      setMessage(
        error instanceof Error ? error.message : "Omniqora connection is not yet verified.",
      );
    } finally {
      verifyLock.current = false;
      if (mounted.current) setChecking(false);
    }
  };

  const requestBudgeted = async () => {
    if (
      !matchId ||
      !selectedMatch ||
      !mayRequest ||
      !canStartPaid ||
      busy ||
      loading ||
      requestLock.current
    )
      return;
    requestLock.current = true;
    setBusy(true);
    setMessage("");
    setReport(null);
    setReportVerified(false);
    try {
      const receipt = await requestBudgetedIntelligence({
        organisationId,
        matchId,
        task,
        sourceRevision: selectedMatch.updatedAt,
      });
      if (!mounted.current) return;
      setReport(receipt);
      setReportVerified(true);
      await reloadHistory();
    } catch (error) {
      if (!mounted.current) return;
      setMessage(
        error instanceof Error
          ? error.message
          : "The budgeted request could not be confirmed. Do not retry automatically.",
      );
      setHistoryLoaded(false);
      setHistoryWarning("Request outcome needs reconciliation. Refresh history before retrying.");
    } finally {
      requestLock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const refresh = async (requestId: string) => {
    if (!matchId || !mayRequest || busy || loading || requestLock.current) return;
    requestLock.current = true;
    setBusy(true);
    setMessage("");
    setReportVerified(false);
    setReport((previous) => (previous?.requestId === requestId ? previous : null));
    try {
      const result = await readIntelligence({ organisationId, matchId, requestId });
      if (!mounted.current) return;
      setReport(result);
      setReportVerified(true);
      await reloadHistory();
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error instanceof Error ? error.message : "Could not refresh this advisory.");
      setHistoryLoaded(false);
      setConnection(null);
      setHistoryWarning("The advisory could not be verified. Refresh history before retrying.");
    } finally {
      requestLock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-fuchsia-400/20 bg-gradient-to-br from-fuchsia-950/30 to-card p-5 md:p-8">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-fuchsia-300">
          <Sparkles className="size-4" /> Intelligence by Omniqora
        </div>
        <h2 className="font-display text-3xl font-bold">Cricket AI and coaching</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
          Review free, evidence-based cricket insights now. Scoped Omniqora GenAI and bounded
          analyst agents are prepared in the platform, but model execution remains blocked until
          budgeted admission, provider verification and safeguards are approved.
        </p>
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs text-slate-300">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          All results require human review. CricLume scoring, match publication, communications and
          player records remain outside autonomous AI control.
        </div>
      </div>

      {!mayRequest ? (
        <div className="rounded-xl border border-white/10 p-4 text-sm text-slate-300">
          A club administrator, authorised coach or safeguarding officer must request AI analysis.
        </div>
      ) : (
        <>
          <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <h3 className="font-semibold">Choose a match and coaching task</h3>
            <label className="block text-xs font-medium text-foreground" htmlFor="omniqora-match">
              Match
            </label>
            <select
              id="omniqora-match"
              value={matchId}
              onChange={(event) => setMatchId(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"
              aria-describedby={selectedMatch ? "omniqora-match-context" : undefined}
              disabled={busy || checking || !matches.length}
            >
              {matches.length === 0 && <option value="">No club matches yet</option>}
              {matches.map((match) => (
                <option key={match.id} value={match.id}>
                  {fixtureLabels.get(match.id)}
                </option>
              ))}
            </select>
            {selectedMatch && (
              <p id="omniqora-match-context" className="break-words text-xs text-muted-foreground">
                {fixtureLabels.get(selectedMatch.id)}
              </p>
            )}
            <label className="block text-xs font-medium text-foreground" htmlFor="omniqora-task">
              Intelligence task
            </label>
            <select
              id="omniqora-task"
              value={task}
              onChange={(event) => setTask(event.target.value as IntelligenceTask)}
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"
              disabled={busy}
            >
              {intelligenceTaskOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {preview && (
            <div className="mb-5 space-y-3 rounded-2xl border border-emerald-400/20 bg-white/[0.04] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold">{preview.headline}</h3>
                <span className="rounded-full border border-emerald-300/20 px-3 py-1 text-xs text-emerald-200">
                  Free rules-based preview · No model calls
                </span>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Recorded score facts
                  </p>
                  {preview.facts.map((fact) => (
                    <p key={fact} className="text-sm text-slate-200">
                      {fact}
                    </p>
                  ))}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    For coach discussion
                  </p>
                  {preview.coachingPrompts.map((tip) => (
                    <p key={tip} className="text-sm text-slate-200">
                      {tip}
                    </p>
                  ))}
                </div>
              </div>
              <p className="text-xs text-slate-400">
                {preview.limitations.join(" ")} Last match update: {preview.sourceUpdatedAt}.
              </p>
              <button type="button" className="workspace-nav-item" onClick={downloadBriefing}>
                Download source-labelled coach briefing
              </button>
            </div>
          )}
          {selectedMatch && (
            <McpEvidencePanel
              key={`${selectedMatch.id}:${selectedMatch.updatedAt}`}
              organisationId={organisationId}
              matchId={selectedMatch.id}
              sourceRevision={selectedMatch.updatedAt}
            />
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <h3 className="text-base font-bold">Start a reviewed AI task</h3>
              <ul className="space-y-1 text-xs text-slate-300" aria-label="AI readiness checks">
                {readiness.checks.map((check) => (
                  <li key={check.label} className="flex items-center gap-2">
                    <span className={check.passed ? "text-emerald-300" : "text-amber-200"}>
                      {check.passed ? "Verified" : "Pending"}
                    </span>
                    <span>{check.label}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={checking || busy || !matchId}
                onClick={() => void verify()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 py-3 text-sm font-bold text-gold-foreground disabled:opacity-50"
              >
                {checking ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                Verify Omniqora connection · No model charge
              </button>
              {connection && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-300/20 p-3 text-xs text-emerald-100"
                >
                  {readiness.ready
                    ? "Scoped access and budgeted worker readiness verified. Any run remains subject to server-side admission and budget checks."
                    : "Scoped Omniqora credential and entitlement verified. Paid execution remains disabled until the budgeted worker is ready."}
                </p>
              )}
              <button
                type="button"
                disabled={!canStartPaid || !matchId || busy || loading}
                onClick={() => void requestBudgeted()}
                title={
                  canStartPaid
                    ? "Request a capped, approved model run"
                    : readiness.ready
                      ? historyReadiness.reason
                      : "Requires independently verified budgeted Agent Factory execution"
                }
                className="w-full rounded-xl border border-white/10 px-4 py-3 text-xs font-bold text-slate-400 disabled:cursor-not-allowed disabled:opacity-50 enabled:hover:border-fuchsia-300"
              >
                {canStartPaid
                  ? "Request reviewed GenAI · Budget enforced"
                  : readiness.ready
                    ? "Review task history before generating"
                    : "Generate with Omniqora · Awaiting certified worker"}
              </button>
              {!historyReadiness.ready && (
                <p role="status" className="text-xs text-amber-200">
                  {historyReadiness.reason}
                </p>
              )}
              {message && (
                <p
                  role="alert"
                  className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100"
                >
                  {message}
                </p>
              )}
              <p className="text-xs text-slate-400">
                The connection check verifies scoped access only; it does not execute a model.
                Pricing, worker availability and model suitability must be certified separately.
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold">Analysis and agent history</h3>
                <button
                  type="button"
                  disabled={loading || busy || !matchId}
                  onClick={() => void reloadHistory()}
                  className="min-h-11 rounded-lg border border-white/15 px-3 text-xs disabled:opacity-50"
                >
                  {loading ? "Loading history…" : "Refresh history"}
                </button>
              </div>
              {historyWarning && (
                <p role="alert" className="text-xs text-amber-200">
                  {historyWarning}
                </p>
              )}
              {historyLoaded && !historyCurrent && (
                <p role="status" className="text-xs text-amber-200">
                  History is not bound to the currently loaded score revision. Refresh it before
                  reviewing current advice.
                </p>
              )}
              {historyLoaded && !historyComplete && (
                <p className="office-meta">
                  Only the most recent requests are shown, or history completeness is unverified.
                  New paid requests remain blocked by this preflight.
                </p>
              )}
              {history.length === 0 && historyCurrent && historyComplete && !loading && (
                <p className="text-sm text-slate-400">No previous advisory runs for this match.</p>
              )}
              {historyLoaded &&
                history.map((item) => (
                  <button
                    type="button"
                    key={item.requestId}
                    disabled={busy || loading}
                    onClick={() => void refresh(item.requestId)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 p-3 text-left text-xs hover:border-fuchsia-300/40 disabled:opacity-50"
                  >
                    <span>
                      <strong className="block text-slate-100">
                        {intelligenceTaskOptions.find((option) => option.value === item.task)
                          ?.label ?? item.task}
                      </strong>
                      <span className="mt-1 block text-slate-400">
                        {item.requestedAt
                          ? new Date(item.requestedAt).toLocaleString()
                          : "Recent request"}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-fuchsia-200">
                      {item.status.replaceAll("_", " ")}
                      {item.sourceRevision && item.sourceRevision !== selectedMatch?.updatedAt
                        ? " · Prior revision"
                        : ""}{" "}
                      <RefreshCw className="size-3" />
                    </span>
                  </button>
                ))}
              {report && (
                <div className="space-y-3 border-t border-white/10 pt-4 text-sm">
                  <p className="break-all text-xs text-slate-400">
                    Request reference: {report.requestId}
                  </p>
                  <button
                    type="button"
                    className="min-h-11 rounded-lg border border-white/15 px-3 text-xs disabled:opacity-50"
                    disabled={busy || loading}
                    onClick={() => void refresh(report.requestId)}
                  >
                    Refresh this run
                  </button>
                  {!reportVerified ? (
                    <p role="status" className="text-amber-200">
                      This run could not be freshly verified. Refresh before relying on advice or
                      reservation details.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs font-semibold uppercase text-fuchsia-300">
                        {report.status.replaceAll("_", " ")} · Human review required
                      </p>
                      {report.status === "completed" && !reportCurrent ? (
                        <p className="text-amber-200" role="status">
                          This advisory is outdated or its score revision could not be verified.
                          Advice is withheld. Refresh the match and this run before reviewing.
                        </p>
                      ) : reportCurrent && report.summary ? (
                        <p className="whitespace-pre-wrap leading-relaxed text-slate-200">
                          {report.summary}
                        </p>
                      ) : (
                        <p className="text-slate-400">
                          {report.status === "stale"
                            ? "The match score has changed since this analysis was requested. The previous result is outdated."
                            : report.status === "completed"
                              ? "No structured summary was returned by the AI worker."
                              : "Omniqora has not returned a completed summary. Select this run again to refresh."}
                        </p>
                      )}
                      {reportCurrent && report.recommendations?.length ? (
                        <ul className="list-inside list-disc space-y-2 text-slate-200">
                          {report.recommendations.map((suggestion, index) => (
                            <li key={index}>{suggestion}</li>
                          ))}
                        </ul>
                      ) : null}
                      {typeof report.reservedMinor === "number" && report.currency && (
                        <p className="rounded-xl border border-amber-300/20 p-3 text-xs text-amber-100">
                          Reserved maximum for this run:{" "}
                          {new Intl.NumberFormat("en-GB", {
                            style: "currency",
                            currency: report.currency,
                          }).format(report.reservedMinor / 100)}
                          . This is a reservation, not an actual model invoice; final usage requires
                          a verified receipt.
                        </p>
                      )}
                      {reportCurrent && report.model && (
                        <p className="text-xs text-slate-400">
                          Model: {report.provider ? `${report.provider} /` : ""} {report.model}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
