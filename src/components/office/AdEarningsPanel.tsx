import { useEffect, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { downloadCsv } from "@/lib/stats-export";
import { getCloudClient } from "@/lib/cloud";
import {
  clubEarningsCsv,
  filterClubEarnings,
  formatMoney,
  loadVerifiedClubEarnings,
  periodRange,
  totalsByCurrency,
  type EarningsPeriod,
  type PromoEarningRow,
} from "@/lib/promo-earnings";
import { Empty, OfficeCard, type OfficeProps } from "./ui";

const periods: Array<[EarningsPeriod, string]> = [
  ["month", "This month"],
  ["lastMonth", "Last month"],
  ["year", "This year"],
];
const financeRoles = new Set(["owner", "club_admin", "league_admin", "treasurer"]);

/** The club's share of CricLume ad money from its own screens (estimated until the campaign ends). */
export function AdEarningsPanel({
  organisationId,
  role,
}: Pick<OfficeProps, "organisationId" | "role">) {
  const allowed = financeRoles.has(role);
  const [period, setPeriod] = useState<EarningsPeriod>("month");
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { from, to } = periodRange(period);
  const scope = JSON.stringify([organisationId, role, from, to, attempt]);
  const [result, setResult] = useState<{
    scope: string;
    rows: PromoEarningRow[] | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    const load = async () => {
      try {
        const rows = await loadVerifiedClubEarnings((start, end) =>
          getCloudClient()
            .rpc(
              "club_promo_earnings",
              { p_organisation_id: organisationId, p_from: from, p_to: to },
              { count: "exact" },
            )
            .order("campaign_id")
            .order("currency")
            .range(start, end),
        );
        if (active) setResult({ scope, rows, error: null });
      } catch {
        if (active)
          setResult({
            scope,
            rows: null,
            error: "Ad earnings could not be verified. Refresh to try again.",
          });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [allowed, organisationId, from, to, scope]);

  const current = result?.scope === scope ? result : null;
  const rows = current?.rows ?? null;
  const error = current?.error ?? null;
  const filtered = filterClubEarnings(rows ?? [], search, currency);
  const codes = [...new Set((rows ?? []).map((row) => row.currency))].sort();

  if (!allowed) {
    return (
      <OfficeCard title="Ad earnings">
        <Empty>Only the club owner, admins and treasurer can see ad earnings.</Empty>
      </OfficeCard>
    );
  }

  const totals = totalsByCurrency(filtered);
  return (
    <div className="space-y-4">
      <OfficeCard
        title="Ad earnings"
        description="CricLume sells the top and side banners on your big screen, public scoreboard and app. Your club earns a share of the ad money from your own screens."
      >
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="office-stat">
            <span className="office-meta">Free plan</span>
            <strong>0%</strong>
          </div>
          <div className="office-stat">
            <span className="office-meta">Club or League plan</span>
            <strong>30%</strong>
          </div>
          <div className="office-stat">
            <span className="office-meta">Paid plan + video add-on</span>
            <strong>50%</strong>
          </div>
        </div>
        <p className="office-meta mt-3">
          When no paid advert is booked, your own club adverts run first, then CricLume adverts from
          iTechLounge. No revenue share is due on CricLume adverts or on your own club adverts, and
          they are not counted below.
        </p>
      </OfficeCard>

      <OfficeCard
        title="Your share"
        description="Estimates based on recorded ad plays. They do not confirm a settled payment or a reconciled ledger."
        action={
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Period">
            {periods.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="office-choice px-3 text-xs font-bold"
                aria-pressed={period === value}
                onClick={() => {
                  setPeriod(value);
                  setCurrency("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="office-meta">
            {from} to {to} · UTC
          </p>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={!current}
            onClick={() => setAttempt((value) => value + 1)}
          >
            Refresh estimates
          </button>
        </div>
        {error && (
          <p role="alert" className="office-meta">
            {error}
          </p>
        )}
        {!rows && !error && (
          <p className="office-meta flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" /> Loading…
          </p>
        )}
        {rows && rows.length === 0 && (
          <Empty>No campaign estimates returned for this period.</Empty>
        )}
        {rows && rows.length > 0 && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="office-label">Find advertiser or campaign</span>
                <input
                  type="search"
                  className="scorer-input min-h-11"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="block">
                <span className="office-label">Currency</span>
                <select
                  className="scorer-input min-h-11"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  <option value="">All currencies</option>
                  {codes.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                  {currency && !codes.includes(currency) && (
                    <option value={currency}>{currency} (unavailable)</option>
                  )}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="office-meta" role="status">
                Showing {filtered.length} of {rows.length} verified estimate records.
              </p>
              <button
                type="button"
                className="action-secondary min-h-11"
                disabled={!filtered.length}
                onClick={() =>
                  downloadCsv(
                    `criclume-club-earnings-${from}-${to}.csv`,
                    clubEarningsCsv(filtered, from, to),
                  )
                }
              >
                <Download className="size-4" aria-hidden="true" /> Export estimates
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {totals.map((total) => (
                <div key={total.currency} className="office-stat">
                  <span className="office-meta">{total.plays.toLocaleString()} plays</span>
                  <strong>{formatMoney(total.amount, total.currency)}</strong>
                </div>
              ))}
            </div>
            <ul className="divide-y divide-border">
              {filtered.map((row) => (
                <li
                  key={`${row.campaign_id}:${row.currency}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{row.advertiser}</p>
                    <p className="office-meta">
                      {row.campaign_name} · {Number(row.club_plays).toLocaleString()} plays ·{" "}
                      {row.share_percent}% share
                    </p>
                  </div>
                  <strong>{formatMoney(Number(row.estimated_earnings), row.currency)}</strong>
                </li>
              ))}
            </ul>
            {!filtered.length && <Empty>No loaded estimates match these filters.</Empty>}
            <p className="office-meta">
              Keep financial exports private. Totals and exports cover the filtered reporting
              records, not a reconciled payout ledger.
            </p>
          </div>
        )}
      </OfficeCard>
    </div>
  );
}
