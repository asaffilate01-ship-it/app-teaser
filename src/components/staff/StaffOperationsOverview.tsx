import { useCallback, useEffect, useRef, useState } from "react";
import { Coins, Globe, Megaphone, RefreshCw, Users } from "lucide-react";
import { loadClubPlans, loadDesk, loadPayouts } from "@/lib/promo-desk-cloud";
import { staffDomainCloud } from "@/lib/club-domains-cloud";
import { periodRange } from "@/lib/promo-earnings";
import { staffPlanOverview } from "@/lib/staff-organisation-control";
import { staffDomainSummary } from "@/lib/staff-domain-operations";
import {
  readStaffRegister,
  staffCampaignOverview,
  staffPayoutOverview,
} from "@/lib/staff-operations-overview";

export type StaffDestination = "campaigns" | "payouts" | "plans" | "domains";

async function loadOverview() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const period = periodRange("lastMonth", now);
  const [campaigns, plans, domains, payouts] = await Promise.all([
    readStaffRegister(async () => {
      const data = await loadDesk();
      return staffCampaignOverview(data.campaigns, data.creatives, data.plays, today);
    }),
    readStaffRegister(async () => staffPlanOverview(await loadClubPlans())),
    readStaffRegister(async () => staffDomainSummary(await staffDomainCloud.list())),
    readStaffRegister(async () => staffPayoutOverview(await loadPayouts(period.from, period.to))),
  ]);
  return { campaigns, plans, domains, payouts, period, loadedAt: now.toISOString() };
}

export function StaffOperationsOverview({
  onOpen,
}: {
  onOpen: (destination: StaffDestination) => void;
}) {
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof loadOverview>> | null>(null);
  const [loading, setLoading] = useState(true);
  const active = useRef(false);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setSnapshot(null);
    try {
      const next = await loadOverview();
      if (active.current && generation.current === request) setSnapshot(next);
    } catch {
      if (active.current && generation.current === request) setSnapshot(null);
    } finally {
      if (active.current && generation.current === request) setLoading(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      generation.current += 1;
    };
  }, [reload]);

  const campaigns = snapshot?.campaigns.state === "ready" ? snapshot.campaigns.data : null;
  const plans = snapshot?.plans.state === "ready" ? snapshot.plans.data : null;
  const domains = snapshot?.domains.state === "ready" ? snapshot.domains.data : null;
  const payouts = snapshot?.payouts.state === "ready" ? snapshot.payouts.data : null;
  const unavailable = snapshot
    ? [snapshot.campaigns, snapshot.plans, snapshot.domains, snapshot.payouts].filter(
        (register) => register.state === "unavailable",
      ).length
    : null;
  const cards = [
    {
      id: "campaigns",
      icon: Megaphone,
      label: "Advertising",
      headline: campaigns ? String(campaigns.loaded) : null,
      unit: "Campaigns loaded",
      detail: campaigns
        ? [
            `${campaigns.enabled} enabled · ${campaigns.eligible} date/media eligible`,
            `${campaigns.review} enabled campaigns need review`,
            `${campaigns.creativeCount} creatives · ${campaigns.playCountsAvailable ? "Play counts loaded" : "Play counts unavailable"}`,
          ]
        : [],
    },
    {
      id: "plans",
      icon: Users,
      label: "Organisations",
      headline: plans ? String(plans.organisations) : null,
      unit: "Allocations loaded",
      detail: plans
        ? [
            `${plans.starter} starter · ${plans.club} club · ${plans.league} league`,
            `${plans.video} recorded video add-ons`,
            "Plan allocations do not verify subscription payments.",
          ]
        : [],
    },
    {
      id: "domains",
      icon: Globe,
      label: "Website operations",
      headline: domains ? String(domains.review) : null,
      unit: "Requests needing review",
      detail: domains
        ? [
            `${domains.loaded} domain records loaded`,
            `${domains.live} recorded live · ${domains.blocked} missing prerequisites`,
            "Recorded status is not independent DNS or HTTPS verification.",
          ]
        : [],
    },
    {
      id: "payouts",
      icon: Coins,
      label: "Club earnings",
      headline: payouts ? String(payouts.organisations) : null,
      unit: "Organisations with estimates",
      detail:
        payouts && snapshot
          ? [
              `${snapshot.period.from} to ${snapshot.period.to} UTC`,
              `${payouts.loaded} estimate rows · ${payouts.currencies.join(", ") || "No currencies returned"}`,
              "Estimates only — not approved or settled payments.",
            ]
          : [],
    },
  ] as const;

  return (
    <section className="space-y-4" aria-busy={loading} aria-label="Staff operations overview">
      <div className="broadcast-panel space-y-3 p-5 sm:p-6">
        <p className="panel-kicker">CricLume staff</p>
        <h2 className="font-display text-2xl font-bold sm:text-3xl">Platform operations</h2>
        <p className="office-meta">
          Manage the existing commercial and website registers from one workspace. Counts cover
          loaded records only; no payments or domain changes are made from this overview.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="office-meta" role="status">
            {loading
              ? "Loading staff registers…"
              : snapshot
                ? `Refresh started ${new Date(snapshot.loadedAt).toLocaleString()} · ${4 - (unavailable ?? 4)} of 4 registers loaded`
                : "Overview unavailable"}
          </p>
          <button
            type="button"
            disabled={loading}
            className="action-secondary min-h-11"
            onClick={() => void reload()}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh overview
          </button>
        </div>
      </div>
      {unavailable !== null && unavailable > 0 && (
        <p role="alert" className="rounded-xl border border-border p-3 text-sm">
          Some registers could not be verified. Their figures are unavailable rather than zero. Open
          the relevant register or refresh this overview.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {cards.map(({ id, icon: Icon, label, headline, unit, detail }) => (
          <article key={id} className="office-card flex min-w-0 flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="rounded-xl border border-border bg-primary/10 p-2.5 text-gold">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="font-bold">{label}</h3>
            </div>
            {headline !== null ? (
              <>
                <div>
                  <p className="font-display text-3xl font-bold tabular-nums">{headline}</p>
                  <p className="office-meta">{unit}</p>
                </div>
                <div className="space-y-1">
                  {detail.map((line) => (
                    <p key={line} className="office-meta">
                      {line}
                    </p>
                  ))}
                </div>
              </>
            ) : (
              <p className="office-meta py-3">
                {loading ? "Loading register…" : "Register unavailable"}
              </p>
            )}
            <button
              type="button"
              className="action-secondary mt-auto min-h-11 self-start"
              onClick={() => onOpen(id)}
            >
              Open {label.toLowerCase()}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
