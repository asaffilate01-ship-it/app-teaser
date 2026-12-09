import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMyMatchDuties, fetchScoringTeam, getCloudClient } from "@/lib/cloud";
import type { ScoringDuty } from "@/lib/scoring-duties";
import { createLivePolling } from "@/lib/live-polling";
import {
  currentDutyEvidence,
  parseDutyEvidence,
  type DutyEvidence,
  type ScopedDutyEvidence,
} from "@/lib/scoring-duty-scope";

const everything: ScoringDuty[] = ["lead", "batting", "bowling", "video"];

function cacheKey(matchId: string, userId: string) {
  return `criclume:duties:${matchId}:${userId}`;
}

function readCache(matchId: string, userId: string): DutyEvidence | null {
  try {
    return parseDutyEvidence(JSON.parse(localStorage.getItem(cacheKey(matchId, userId)) ?? "null"));
  } catch {
    return null;
  }
}

/** Duties saved on this phone from the last check (null if never checked here). */
export function cachedDuties(matchId: string, userId: string): ScoringDuty[] | null {
  return readCache(matchId, userId)?.duties ?? null;
}

export function useMatchDuties(cloudMatchId: string | null, userId: string | null) {
  const [snapshot, setSnapshot] = useState<ScopedDutyEvidence | null>(null);
  const scopeRef = useRef<{
    matchId: string;
    userId: string;
    poller: ReturnType<typeof createLivePolling>;
  } | null>(null);

  useEffect(() => {
    if (!cloudMatchId || !userId) return;
    let active = true;
    let evidence = readCache(cloudMatchId, userId);
    let revision = 0;
    const publish = (source: ScopedDutyEvidence["source"], error: string | null) => {
      if (active) setSnapshot({ matchId: cloudMatchId, userId, evidence, source, error });
    };
    const poller = createLivePolling({
      load: async () => {
        if (!active) return;
        const request = ++revision;
        const valid = () => active && request === revision;
        if (!navigator.onLine) {
          publish(
            evidence ? "cached" : "unavailable",
            "Offline: using only duties saved for this match and account.",
          );
          return;
        }
        if (evidence) publish("cached", null);
        try {
          const client = getCloudClient();
          const auth = await client.auth.getUser();
          if (!valid()) return;
          if (auth.error) throw auth.error;
          if (auth.data.user?.id !== userId) {
            evidence = null;
            publish("unavailable", "The signed-in account changed.");
            return;
          }
          const mine = await fetchMyMatchDuties(cloudMatchId);
          const team = mine.length ? await fetchScoringTeam(cloudMatchId) : [];
          const after = await client.auth.getUser();
          if (!valid()) return;
          if (after.error) throw after.error;
          if (after.data.user?.id !== userId) {
            evidence = null;
            publish("unavailable", "The signed-in account changed.");
            return;
          }
          const next = parseDutyEvidence({ duties: mine, team });
          if (!next) throw new Error("Invalid scoring team response.");
          evidence = next;
          publish("verified", null);
          try {
            localStorage.setItem(cacheKey(cloudMatchId, userId), JSON.stringify(next));
          } catch {
            // Optional cache; current in-memory evidence remains usable.
          }
        } catch {
          if (valid())
            publish(
              evidence ? "cached" : "unavailable",
              "Could not check scoring duties. Reconnect or retry.",
            );
        }
      },
      interval: () => 60_000,
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    const scope = { matchId: cloudMatchId, userId, poller };
    scopeRef.current = scope;
    const refresh = () => void poller.request();
    const visible = () => {
      if (!document.hidden) refresh();
    };
    const offline = () => {
      revision += 1;
      publish(
        evidence ? "cached" : "unavailable",
        "Offline: using only duties saved for this match and account.",
      );
    };
    refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    return () => {
      active = false;
      revision += 1;
      poller.dispose();
      if (scopeRef.current === scope) scopeRef.current = null;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, [cloudMatchId, userId]);

  const refresh = useCallback(async () => {
    const scope = scopeRef.current;
    if (scope?.matchId === cloudMatchId && scope.userId === userId) await scope.poller.request();
  }, [cloudMatchId, userId]);

  const current = currentDutyEvidence(snapshot, cloudMatchId, userId);
  return {
    duties: cloudMatchId ? (current?.evidence?.duties ?? null) : everything,
    team: current?.evidence?.team ?? [],
    source: cloudMatchId ? (current?.source ?? "unavailable") : "local",
    error: current?.error ?? null,
    refresh,
  };
}
