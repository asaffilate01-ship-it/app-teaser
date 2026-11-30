export interface CampaignPlayRow {
  campaign_id: string;
  day: string;
  organisation_id: string | null;
  surface: string;
  slot: string;
  share_percent: number;
  plays: number;
}

/** Identity for the stored campaign/day/organisation/placement/share bucket. */
export function campaignPlayBucket(row: CampaignPlayRow): string {
  return JSON.stringify([
    row.campaign_id,
    row.day,
    row.organisation_id,
    row.surface,
    row.slot,
    row.share_percent,
  ]);
}

/** Only aggregate complete, non-duplicated, valid rows. Never coerce missing values to zero. */
export function campaignPlayTotals(
  campaigns: readonly { id: string }[],
  rows: readonly CampaignPlayRow[],
): Record<string, number> {
  const totals = new Map(campaigns.map((campaign) => [campaign.id, 0]));
  const seen = new Set<string>();
  for (const row of rows) {
    const key = campaignPlayBucket(row);
    if (
      seen.has(key) ||
      !totals.has(row.campaign_id) ||
      !Number.isSafeInteger(row.plays) ||
      row.plays < 0 ||
      !Number.isFinite(row.share_percent) ||
      row.share_percent < 0 ||
      row.share_percent > 100
    )
      throw new Error("Campaign play records could not be reconciled.");
    seen.add(key);
    const next = totals.get(row.campaign_id)! + row.plays;
    if (!Number.isSafeInteger(next)) throw new Error("Campaign play total exceeds safe precision.");
    totals.set(row.campaign_id, next);
  }
  return Object.fromEntries(totals);
}

export function campaignPlayLabel(
  totals: Record<string, number> | null,
  campaignId: string,
): string {
  const value = totals?.[campaignId];
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? `${value.toLocaleString()} recorded plays`
    : "Play counts unavailable";
}
