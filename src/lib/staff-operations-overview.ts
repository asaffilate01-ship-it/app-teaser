import { campaignActivationError } from "./campaign-readiness.ts";
import type { PromoCampaign, PromoCreative, PayoutRow } from "./promo-desk-cloud";

export type StaffRegister<T> = { state: "ready"; data: T } | { state: "unavailable" };

/** Read independent registers without one failed request turning the others into zeros. */
export async function readStaffRegister<T>(read: () => Promise<T>): Promise<StaffRegister<T>> {
  try {
    return { state: "ready", data: await read() };
  } catch {
    return { state: "unavailable" };
  }
}

export function staffCampaignOverview(
  campaigns: readonly PromoCampaign[],
  creatives: readonly PromoCreative[],
  plays: Record<string, number> | null,
  today: string,
) {
  const enabled = campaigns.filter((campaign) => campaign.status === "live");
  const ready = enabled.filter(
    (campaign) =>
      campaign.starts_on <= today && !campaignActivationError(campaign, creatives, today),
  );
  const review = enabled.filter((campaign) => campaignActivationError(campaign, creatives, today));
  return {
    loaded: campaigns.length,
    enabled: enabled.length,
    eligible: ready.length,
    review: review.length,
    creativeCount: creatives.length,
    playCountsAvailable: plays !== null,
  };
}

/** Payout estimates are not a ledger; do not add money across currencies. */
export function staffPayoutOverview(rows: readonly PayoutRow[]) {
  return {
    loaded: rows.length,
    organisations: new Set(rows.map((row) => row.organisation_id)).size,
    currencies: [...new Set(rows.map((row) => row.currency))].sort(),
  };
}
