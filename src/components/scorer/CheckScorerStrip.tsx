import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ClipboardCheck } from "lucide-react";
import { createLivePolling } from "@/lib/live-polling";
import { supabase } from "@/integrations/supabase/client";
import { openFlags, type CheckView } from "@/lib/check-scoring";
import { addCheckScorer, friendlyCheck, loadCheckView } from "@/lib/check-scoring-cloud";

/**
 * On the home scorer's screen: the away club's check scorer, how many of their queries are waiting,
 * and a link to answer them. Hidden until the match is in the cloud.
 */
export function CheckScorerStrip({ matchId }: { matchId: string }) {
  return <MatchCheckScorerStrip key={matchId} matchId={matchId} />;
}

function MatchCheckScorerStrip({ matchId }: { matchId: string }) {
  const [snapshot, setSnapshot] = useState<{ view: CheckView; userId: string } | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const emailId = useId();
  const scope = useRef<ReturnType<typeof createLivePolling> | null>(null);
  const busyLock = useRef(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    let revision = 0;
    const poller = createLivePolling({
      load: async () => {
        const request = ++revision;
        const valid = () => active && request === revision;
        if (!active) return;
        try {
          if (!navigator.onLine) throw new Error("Offline");
          const auth = await supabase.auth.getUser();
          if (auth.error || !auth.data.user) throw new Error("Account unavailable");
          if (!valid()) return;
          const userId = auth.data.user.id;
          const view = await loadCheckView(matchId);
          const after = await supabase.auth.getUser();
          if (!valid()) return;
          if (after.error || after.data.user?.id !== userId || view.match?.id !== matchId)
            throw new Error("Check scorer scope changed");
          setSnapshot({ view, userId });
          setUnavailable(false);
        } catch {
          if (valid()) {
            setSnapshot(null);
            setUnavailable(true);
          }
        }
      },
      interval: () => (document.hidden ? 60_000 : 20_000),
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    scope.current = poller;
    const refresh = () => void poller.request();
    const invalidate = () => {
      revision += 1;
      setSnapshot(null);
      setUnavailable(true);
    };
    const visibility = () => {
      if (!document.hidden) refresh();
    };
    const subscription = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        invalidate();
        setEmail("");
        setMessage(null);
        if (event !== "SIGNED_OUT") refresh();
      }
    });
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", invalidate);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      active = false;
      revision += 1;
      poller.dispose();
      if (scope.current === poller) scope.current = null;
      subscription.data.subscription.unsubscribe();
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", invalidate);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [matchId]);

  const view = snapshot?.view;
  if (!view?.match) {
    if (!unavailable) return null;
    return (
      <section className="broadcast-panel mb-5 space-y-2" aria-label="Away check scorer">
        <p role="status" className="text-xs text-slate-300">
          Away check scorer status is not verified.
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() => void scope.current?.request()}
        >
          Retry check scorer
        </button>
      </section>
    );
  }
  const waiting = openFlags(view.flags).length;
  const confirmed = view.checkers.some((checker) => checker.confirmed_at);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!snapshot || !view.me.can_name || busyLock.current || !scope.current) return;
    const poller = scope.current;
    busyLock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const auth = await supabase.auth.getUser();
      if (!poller.isActive() || auth.error || auth.data.user?.id !== snapshot.userId)
        throw new Error("Account changed");
      const added = await addCheckScorer(matchId, email.trim());
      if (!poller.isActive()) return;
      const after = await supabase.auth.getUser();
      if (!poller.isActive()) return;
      if (after.error || after.data.user?.id !== snapshot.userId || !added)
        throw new Error("Add check scorer not confirmed");
      setEmail("");
      setMessage("Check scorer added.");
      await poller.request();
    } catch (reason) {
      if (poller.isActive()) setMessage(friendlyCheck(reason));
    } finally {
      busyLock.current = false;
      if (poller.isActive()) setBusy(false);
    }
  };

  return (
    <section className="broadcast-panel mb-5 space-y-3" aria-label="Away check scorer">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ClipboardCheck className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Away check scorer
          </span>
          {view.checkers.length === 0 ? (
            <span className="text-xs text-slate-400">None named</span>
          ) : (
            view.checkers.map((checker) => (
              <span key={checker.user_id} className="hero-chip">
                {checker.name}
                {checker.confirmed_at ? " · confirmed" : ""}
              </span>
            ))
          )}
          {waiting > 0 && (
            <span role="status" className="hero-chip">
              {waiting} {waiting === 1 ? "query" : "queries"} waiting
            </span>
          )}
          {waiting === 0 && confirmed && (
            <span className="text-xs text-emerald-300">Scorecard confirmed</span>
          )}
        </div>
        <Link to="/check/$matchId" params={{ matchId }} className="workspace-nav-item min-h-11">
          {waiting > 0 ? "Answer queries" : "Open check view"}
        </Link>
      </div>
      {view.me.can_name && view.checkers.length < 2 && (
        <form
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row"
        >
          <label className="sr-only" htmlFor={emailId}>
            Away check scorer's email
          </label>
          <input
            id={emailId}
            type="email"
            required
            className="scorer-input min-h-11 flex-1"
            placeholder="Away club scorer's email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" className="action-secondary min-h-11" disabled={busy}>
            {busy ? "Adding…" : "Add check scorer"}
          </button>
        </form>
      )}
      <p className="text-[11px] text-slate-400">
        The away club's check scorer sees every ball and can query it, but can't add or change
        anything. Only your scorers can.
        {message ? ` ${message}` : ""}
      </p>
    </section>
  );
}
