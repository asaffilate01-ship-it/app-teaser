import { toCsv } from "./stats-export.ts";
import { collectVerifiedDashboardPages } from "./dashboard-load.ts";

/** Pure helpers for the club's ad earnings view. */
export interface PromoEarningRow {
  campaign_id: string;
  advertiser: string;
  campaign_name: string;
  currency: string;
  club_plays: number;
  share_percent: number;
  estimated_earnings: number;
}

export type EarningsPeriod = "month" | "lastMonth" | "year";

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** First and last day (inclusive, UTC) of the chosen period. */
export function periodRange(
  period: EarningsPeriod,
  now = new Date(),
): { from: string; to: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (period === "year")
    return { from: iso(new Date(Date.UTC(y, 0, 1))), to: iso(new Date(Date.UTC(y, 11, 31))) };
  const offset = period === "lastMonth" ? -1 : 0;
  return {
    from: iso(new Date(Date.UTC(y, m + offset, 1))),
    to: iso(new Date(Date.UTC(y, m + offset + 1, 0))),
  };
}

/** Totals per currency (campaigns can be sold in different currencies). */
export function totalsByCurrency(
  rows: PromoEarningRow[],
): Array<{ currency: string; amount: number; plays: number }> {
  const map = new Map<string, { amount: number; plays: number }>();
  for (const row of rows) {
    const entry = map.get(row.currency) ?? { amount: 0, plays: 0 };
    entry.amount += Number(row.estimated_earnings) || 0;
    entry.plays += Number(row.club_plays) || 0;
    map.set(row.currency, entry);
  }
  return [...map.entries()]
    .map(([currency, value]) => ({
      currency,
      amount: Math.round(value.amount * 100) / 100,
      plays: value.plays,
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function nonNegative(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** Malformed earnings responses must not be interpreted as empty or zero-valued records. */
export function readClubEarnings(value: unknown): PromoEarningRow[] {
  if (!Array.isArray(value)) throw new Error("Club earnings could not be verified.");
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid campaign estimate.");
    const row = item as Record<string, unknown>;
    const id = row["campaign_id"];
    const advertiser = row["advertiser"];
    const name = row["campaign_name"];
    const currency = row["currency"];
    const plays = nonNegative(row["club_plays"]);
    const share = nonNegative(row["share_percent"]);
    const earnings = nonNegative(row["estimated_earnings"]);
    if (
      typeof id !== "string" ||
      !id.trim() ||
      typeof advertiser !== "string" ||
      !advertiser.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof currency !== "string" ||
      !/^[A-Z]{3}$/.test(currency) ||
      plays === null ||
      !Number.isSafeInteger(plays) ||
      share === null ||
      share > 100 ||
      earnings === null
    )
      throw new Error("Invalid campaign estimate.");
    const key = JSON.stringify([id, currency]);
    if (seen.has(key)) throw new Error("Duplicate campaign estimate.");
    seen.add(key);
    return {
      campaign_id: id,
      advertiser,
      campaign_name: name,
      currency,
      club_plays: plays,
      share_percent: share,
      estimated_earnings: earnings,
    };
  });
}

/** Read every campaign estimate using exact counts and unique campaign/currency keys.
 * Counts and page identity checks prevent incomplete reports, but do not certify settlement.
 */
export async function loadVerifiedClubEarnings(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
    count: number | null;
  }>,
): Promise<PromoEarningRow[]> {
  const records = await collectVerifiedDashboardPages(async (from, to) => {
    const response = await load(from, to);
    return {
      count: response.count,
      error: response.error,
      data: response.error
        ? null
        : readClubEarnings(response.data).map((row) => ({
            id: JSON.stringify([row.campaign_id, row.currency]),
            row,
          })),
    };
  });
  return records.map(({ row }) => row);
}

export function filterClubEarnings(
  rows: readonly PromoEarningRow[],
  search: string,
  currency: string,
): PromoEarningRow[] {
  const query = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!currency || row.currency === currency) &&
      (!query || `${row.advertiser} ${row.campaign_name}`.toLowerCase().includes(query)),
  );
}

/** Preserve the recorded estimates and reporting period, not payment or settlement instructions. */
export function clubEarningsCsv(
  rows: readonly PromoEarningRow[],
  from: string,
  to: string,
): string {
  const safeText = (value: string) => (/^[\s\uFEFF]*[=+\-@]/u.test(value) ? `'${value}` : value);
  return toCsv([
    [
      "Advertiser",
      "Campaign",
      "Currency",
      "Recorded plays",
      "Share percent",
      "Estimated earnings",
      "From UTC",
      "To UTC",
    ],
    ...rows.map((row) => [
      safeText(row.advertiser),
      safeText(row.campaign_name),
      row.currency,
      row.club_plays,
      row.share_percent,
      row.estimated_earnings,
      from,
      to,
    ]),
  ]);
}
