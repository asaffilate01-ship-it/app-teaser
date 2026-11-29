import { toCsv } from "./stats-export.ts";

export interface PayoutEstimate {
  organisation_id: string;
  organisation_name: string;
  currency: string;
  plays: number;
  estimated_earnings: number;
}

function nonNegativeNumber(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** Reject malformed or duplicated estimates rather than presenting invented zero earnings. */
export function readPayoutEstimates(value: unknown): PayoutEstimate[] {
  if (!Array.isArray(value)) throw new Error("Payout estimates could not be verified.");
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid payout estimate.");
    const row = item as Record<string, unknown>;
    const id = row["organisation_id"];
    const name = row["organisation_name"];
    const currency = row["currency"];
    const plays = nonNegativeNumber(row["plays"]);
    const earnings = nonNegativeNumber(row["estimated_earnings"]);
    if (
      typeof id !== "string" ||
      !id.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof currency !== "string" ||
      !/^[A-Z]{3}$/.test(currency) ||
      plays === null ||
      !Number.isSafeInteger(plays) ||
      earnings === null
    )
      throw new Error("Invalid payout estimate.");
    const key = JSON.stringify([id, currency]);
    if (seen.has(key)) throw new Error("Duplicate payout estimate.");
    seen.add(key);
    return {
      organisation_id: id,
      organisation_name: name,
      currency,
      plays,
      estimated_earnings: earnings,
    };
  });
}

export function filterPayoutEstimates(
  rows: readonly PayoutEstimate[],
  search: string,
  currency: string,
): PayoutEstimate[] {
  const query = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!currency || row.currency === currency) &&
      (!query || row.organisation_name.toLowerCase().includes(query)),
  );
}

/** Export source estimates, not a payment instruction or a settled accounting ledger. */
export function payoutEstimatesCsv(
  rows: readonly PayoutEstimate[],
  from: string,
  to: string,
): string {
  const safeText = (value: string) => (/^[\s\uFEFF]*[=+\-@]/u.test(value) ? `'${value}` : value);
  return toCsv([
    ["Organisation", "Currency", "Recorded plays", "Estimated earnings", "From UTC", "To UTC"],
    ...rows.map((row) => [
      safeText(row.organisation_name),
      row.currency,
      row.plays,
      row.estimated_earnings,
      from,
      to,
    ]),
  ]);
}
