import { useEffect, useState, type ReactNode } from "react";
import { useBrowserOnline } from "@/hooks/use-browser-online";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { createLivePolling } from "@/lib/live-polling";
import { Lock, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  currentPlanAccess,
  planEvidenceMaxAgeMs,
  gateWhenPlanUnknown,
  planGate,
  parsePlanAccess,
  type PlanFeature,
  type PlanAccess,
  type PlanAccessEvidence,
} from "@/lib/plans";

/** The club's plan, readable by every member (billing details stay admin-only). */
export function useClubPlan(organisationId: string): PlanAccess | null {
  const [snapshot, setSnapshot] = useState<PlanAccessEvidence | null>(null);
  const online = useBrowserOnline();
  const now = useMatchdayClock();
  useEffect(() => {
    let active = true;
    let revision = 0;
    let controller: AbortController | null = null;
    let expiry: number | undefined;
    const clearExpiry = () => {
      if (expiry !== undefined) window.clearTimeout(expiry);
      expiry = undefined;
    };
    const invalidate = () => {
      revision += 1;
      controller?.abort();
      clearExpiry();
      setSnapshot(null);
    };
    const poller = createLivePolling({
      load: async () => {
        if (!active || !navigator.onLine) return;
        const current = ++revision;
        const request = new AbortController();
        controller = request;
        const timeout = window.setTimeout(() => request.abort(), 10_000);
        try {
          const { data, error } = await supabase
            .rpc("club_plan_access", { p_org: organisationId })
            .abortSignal(request.signal);
          if (active && current === revision) {
            const access = error || request.signal.aborted ? null : parsePlanAccess(data);
            clearExpiry();
            setSnapshot({ organisationId, access, verifiedAt: Date.now() });
            expiry = window.setTimeout(() => setSnapshot(null), planEvidenceMaxAgeMs);
          }
        } catch {
          if (active && current === revision) setSnapshot(null);
        } finally {
          window.clearTimeout(timeout);
          if (controller === request) controller = null;
        }
      },
      interval: () => 45_000,
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    const refresh = () => void poller.request();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        invalidate();
        refresh();
      }
    };
    const reconnect = () => {
      invalidate();
      refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", invalidate);
    return () => {
      active = false;
      revision += 1;
      controller?.abort();
      clearExpiry();
      poller.dispose();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", invalidate);
    };
  }, [organisationId]);
  // The shared clock is sampled. The exact expiry timer also clears the latest snapshot.
  const time = now === null ? null : Math.max(now, snapshot?.verifiedAt ?? now);
  return currentPlanAccess(snapshot, organisationId, online, time);
}

const featureName: Record<PlanFeature, string> = {
  basicScoring: "Basic scoring",
  scoringAnalytics: "Scoring analytics",
  video: "Video & video analytics",
  customDomain: "Own-domain website",
};
const needs: Record<PlanFeature, string> = {
  basicScoring: "every plan",
  scoringAnalytics: "the Club or League plan",
  video: "the video add-on on a Club or League plan",
  customDomain: "the League plan",
};

/** Wraps a paid screen: shows it as normal, with a "Paid plan" note before go-live, or a lock card after. */
export function PlanGate({
  organisationId,
  feature,
  children,
}: {
  organisationId: string;
  feature: PlanFeature | undefined;
  children: ReactNode;
}) {
  const access = useClubPlan(organisationId);
  if (!feature) return <>{children}</>;
  // Loading or failed entitlement lookups must not unlock paid features
  // after production enforcement is enabled. Before launch, preserve the
  // existing, clearly labelled free-preview experience.
  if (!access && gateWhenPlanUnknown(feature) === "locked") {
    return (
      <section className="office-card plan-lock" role="status">
        <h2 className="font-display text-2xl font-bold">Unable to verify club access</h2>
        <p className="office-meta">
          Paid feature permissions are temporarily unavailable. Reconnect or contact your club
          administrator. This check does not change your scoring records.
        </p>
      </section>
    );
  }
  if (!access) {
    if (feature === "basicScoring") return <>{children}</>;
    return (
      <div className="space-y-4">
        <p role="status" className="plan-note">
          Plan access is not verified. This paid feature is available in preview mode only.
        </p>
        {children}
      </div>
    );
  }
  const gate = planGate(access.plan, feature, { videoAddon: access.videoAddon });
  if (gate === "open") return <>{children}</>;
  if (gate === "locked")
    return (
      <section
        className="office-card plan-lock"
        aria-label={`${featureName[feature]} needs a paid plan`}
      >
        <span className="icon-tile flex size-11 items-center justify-center">
          <Lock className="size-5 text-gold" />
        </span>
        <h2 className="font-display text-2xl font-bold">{featureName[feature]}</h2>
        <p className="office-meta">
          This part of CricLume comes with {needs[feature]}. Basic scoring stays free.
        </p>
        <a href="/pricing" className="action-primary">
          See plans
        </a>
      </section>
    );
  return (
    <div className="space-y-4">
      <div className="plan-note" role="note">
        <Sparkles className="size-4 shrink-0 text-gold" aria-hidden="true" />
        <p>
          <strong>Paid plan feature.</strong> {featureName[feature]} comes with {needs[feature]}.
          It's open to every club while CricLume launches.
        </p>
        <a href="/pricing" className="plan-note-link">
          Plans
        </a>
      </div>
      {children}
    </div>
  );
}
