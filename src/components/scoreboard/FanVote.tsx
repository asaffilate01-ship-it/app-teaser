import { useEffect, useRef, useState } from "react";
import { Trophy } from "lucide-react";
import { getCloudClient } from "@/lib/cloud";
import { createLivePolling } from "@/lib/live-polling";
import {
  createFanVoter,
  fanVoteStandings,
  verifyFanVote,
  type VerifiedFanVote,
} from "@/lib/fan-vote";

const myVoteKey = (slug: string) => `criclume.fan-vote.${slug}`;

export function FanVote({ slug }: { slug: string }) {
  return <ScopedFanVote key={slug} slug={slug} />;
}

function ScopedFanVote({ slug }: { slug: string }) {
  const [report, setReport] = useState<VerifiedFanVote | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scope = useRef<{
    active: boolean;
    writing: boolean;
    generation: number;
    poller: ReturnType<typeof createLivePolling>;
  } | null>(null);
  const [voter] = useState(() =>
    createFanVoter(
      () => window.localStorage,
      () => crypto.randomUUID().replace(/-/g, ""),
    ),
  );

  useEffect(() => {
    const poller = createLivePolling({
      load: async () => {
        if (!current.active || current.writing) return;
        const generation = ++current.generation;
        const valid = () => current.active && current.generation === generation;
        try {
          if (!navigator.onLine) throw new Error("Offline");
          const client = getCloudClient();
          const [names, tally] = await Promise.all([
            client.rpc("get_ground_screen_names", { p_slug: slug }),
            client.rpc("potm_vote_tally", { p_slug: slug }),
          ]);
          if (names.error || tally.error) throw new Error("Vote unavailable");
          const next = verifyFanVote(names.data, tally.data);
          if (!valid()) return;
          setReport(next);
          setError(null);
          try {
            const saved = window.localStorage.getItem(myVoteKey(slug));
            if (saved && next && Object.hasOwn(next.names, saved)) setMine(saved);
          } catch {
            // A successful vote can still be shown for this visit.
          }
        } catch {
          if (valid()) {
            setReport(null);
            setError("Voting could not be verified. Reconnect or refresh.");
          }
        }
      },
      interval: () => (document.hidden ? 60_000 : 30_000),
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    const current = { active: true, writing: false, generation: 0, poller };
    scope.current = current;
    const refresh = () => void poller.request();
    const visible = () => {
      if (!document.hidden) refresh();
    };
    const offline = () => {
      current.generation += 1;
      setReport(null);
      setError("This device is offline. Reconnect to check voting.");
    };
    refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    return () => {
      current.active = false;
      current.generation += 1;
      poller.dispose();
      scope.current = null;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, [slug]);

  const vote = async (ref: string) => {
    const current = scope.current;
    if (!current?.active || current.writing || !report?.open || !Object.hasOwn(report.names, ref))
      return;
    current.writing = true;
    const generation = ++current.generation;
    const valid = () => current.active && current.generation === generation;
    setBusy(true);
    setError(null);
    try {
      const { data, error: requestError } = await getCloudClient().rpc("cast_potm_vote", {
        p_slug: slug,
        p_ref: ref,
        p_voter: voter(),
      });
      if (requestError) throw new Error("Vote not confirmed");
      if (!valid()) return;
      const acknowledged = verifyFanVote(report.names, data);
      if (!acknowledged || !Object.hasOwn(acknowledged.names, ref))
        throw new Error("Vote no longer available");
      setMine(ref);
      try {
        window.localStorage.setItem(myVoteKey(slug), ref);
      } catch {
        // Acknowledged in memory, not guaranteed to survive reload.
      }
      setReport(null);
    } catch {
      if (valid()) {
        setReport(null);
        setError("Your vote could not be confirmed. Refresh before trying again.");
      }
    } finally {
      current.writing = false;
      if (current.active) {
        setBusy(false);
        void current.poller.request();
      }
    }
  };

  if (!report) {
    if (!error && !busy) return null;
    return (
      <section className="broadcast-panel" aria-label="Fan voting status">
        <p role="status" className="text-sm">
          {busy ? "Checking vote…" : error}
        </p>
        <button
          type="button"
          className="action-secondary mt-2 min-h-11"
          disabled={busy}
          onClick={() => void scope.current?.poller.request()}
        >
          Refresh voting
        </button>
      </section>
    );
  }
  const rows = fanVoteStandings(report.votes, report.names);
  return (
    <section className="broadcast-panel" aria-label="Fans' Player of the Match">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="panel-kicker flex items-center gap-2">
          <Trophy className="size-4" aria-hidden="true" /> Fans' Player of the Match
        </p>
        <span className="scoreboard-muted text-xs">
          {report.total} vote{report.total === 1 ? "" : "s"} ·{" "}
          {report.open ? "voting open" : "voting closed"}
        </span>
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.ref}>
            <button
              type="button"
              disabled={!report.open || busy}
              aria-pressed={mine === row.ref}
              onClick={() => void vote(row.ref)}
              className="fan-vote-row min-h-11"
              style={{ ["--share" as string]: `${row.share}%` }}
            >
              <span className="min-w-0 break-words font-semibold">{row.name}</span>
              <span className="shrink-0 tabular-nums">{row.share}%</span>
            </button>
          </li>
        ))}
      </ul>
      {mine && Object.hasOwn(report.names, mine) && report.open && (
        <p role="status" className="scoreboard-muted mt-2 text-xs">
          Your selection on this device: {report.names[mine]}. Tap another player to change it.
        </p>
      )}
      <p className="scoreboard-muted mt-2 text-xs">
        Voting uses an anonymous browser identifier. Private browsing may not retain it.
      </p>
    </section>
  );
}
