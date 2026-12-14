import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { getCloudClient, isCloudConfigured } from "@/lib/cloud";
import {
  mcpEvidenceCurrent,
  mcpEvidenceLifetimeMs,
  verifyMcpEvidence,
  type McpEvidence,
} from "@/lib/mcp-evidence";

export function McpEvidencePanel({
  organisationId,
  matchId,
  sourceRevision,
}: {
  organisationId: string;
  matchId: string;
  sourceRevision: string;
}) {
  const [result, setResult] = useState<McpEvidence | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const subscription = isCloudConfigured()
      ? getCloudClient().auth.onAuthStateChange((event) => {
          if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
            generation.current += 1;
            lock.current = false;
            setBusy(false);
            setResult(null);
            setMessage("");
          }
        })
      : null;
    return () => {
      mounted.current = false;
      generation.current += 1;
      lock.current = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!result) return;
    const checkFreshness = () => {
      if (!mcpEvidenceCurrent(result, { organisationId, matchId, sourceRevision }, Date.now()))
        setExpired(true);
    };
    const expiresAt =
      Math.min(Date.parse(result.summary.observedAt), Date.parse(result.inventory.observedAt)) +
      mcpEvidenceLifetimeMs;
    const timer = window.setTimeout(checkFreshness, Math.max(0, expiresAt - Date.now()));
    window.addEventListener("focus", checkFreshness);
    document.addEventListener("visibilitychange", checkFreshness);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", checkFreshness);
      document.removeEventListener("visibilitychange", checkFreshness);
    };
  }, [result, organisationId, matchId, sourceRevision]);

  const check = async () => {
    if (lock.current || !mounted.current) return;
    lock.current = true;
    const id = ++generation.current;
    const active = () => mounted.current && generation.current === id;
    setBusy(true);
    setResult(null);
    setExpired(false);
    setMessage("");
    try {
      const client = getCloudClient();
      const auth = await client.auth.getUser();
      if (!active()) return;
      if (auth.error || !auth.data.user) throw new Error("Account unavailable.");
      const userId = auth.data.user.id;
      const evidence = await verifyMcpEvidence(
        { organisationId, matchId, sourceRevision },
        async (body) => {
          if (!active()) throw new Error("Match selection changed.");
          const { data, error } = await client.functions.invoke("criclume-mcp", { body });
          if (error) throw new Error("MCP access unavailable.");
          return data;
        },
        () => crypto.randomUUID(),
      );
      const after = await client.auth.getUser();
      if (!active()) return;
      if (
        after.error ||
        after.data.user?.id !== userId ||
        !mcpEvidenceCurrent(evidence, { organisationId, matchId, sourceRevision }, Date.now())
      )
        throw new Error("Account or evidence changed.");
      setResult(evidence);
    } catch {
      if (active())
        setMessage(
          "MCP evidence could not be verified. Check the connector switch, deployed function and match access.",
        );
    } finally {
      if (active()) {
        lock.current = false;
        setBusy(false);
      }
    }
  };
  const current =
    result !== null &&
    !expired &&
    result.summary.sourceRevision === sourceRevision &&
    result.summary.organisationId === organisationId &&
    result.summary.matchId === matchId;
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4" aria-hidden="true" /> Read-only MCP evidence
        </h3>
        <button
          type="button"
          disabled={busy}
          onClick={() => void check()}
          className="action-secondary min-h-11"
        >
          {busy ? "Checking…" : "Check selected match"}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Verify the deployed connector, not a model. Only score aggregates and private media counts
        are requested for the selected match. No model charge, media content or scoring change.
      </p>
      {message && (
        <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-200">
          {message}
        </p>
      )}
      {result && !current && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          This evidence has expired or the match revision changed. Check the selected match again.
        </p>
      )}
      {result && current && (
        <div className="mt-3 space-y-3" role="status">
          <p className="text-sm font-semibold">Two scoped read-only tool responses verified</p>
          <p className="text-xs text-muted-foreground">
            Same score revision · checked{" "}
            {new Date(result.inventory.observedAt).toLocaleTimeString()}. Evidence expires after two
            minutes; this is not a model or release certificate.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Runs", result.summary.evidence.runs ?? "Not recorded"],
              ["Wickets", result.summary.evidence.wickets ?? "Not recorded"],
              ["Images in sample", result.inventory.images],
              ["Videos in sample", result.inventory.videos],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Media sample: {result.inventory.sampledFiles}
            {result.inventory.hasMore ? " (more records exist)" : ""}. External media execution
            remains disabled. This check does not certify an AI worker or grant a paid entitlement.
          </p>
        </div>
      )}
    </section>
  );
}
