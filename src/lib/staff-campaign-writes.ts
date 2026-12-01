import type { CampaignDraft } from "./promo-desk-cloud";
import { clubPromoMediaKinds } from "./club-promo-admin.ts";

/** Whitelist editable campaign fields; never send a stale row's server metadata back. */
export function campaignFields(draft: CampaignDraft): CampaignDraft {
  return {
    advertiser: draft.advertiser,
    name: draft.name,
    status: draft.status,
    starts_on: draft.starts_on,
    ends_on: draft.ends_on,
    price_amount: draft.price_amount,
    currency: draft.currency,
    click_url: draft.click_url,
    countries: [...draft.countries],
    regions: [...draft.regions],
    cities: [...draft.cities],
    surfaces: [...draft.surfaces],
    weight: draft.weight,
  };
}

export function confirmedCampaignWrite(
  value: unknown,
  id: string,
  expected: CampaignDraft,
): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    row["id"] === id &&
    Object.entries(campaignFields(expected)).every(([key, field]) =>
      Array.isArray(field)
        ? Array.isArray(row[key]) && JSON.stringify(row[key]) === JSON.stringify(field)
        : row[key] === field,
    )
  );
}

export function creativeUploadProblem(
  slot: string,
  file: { type: string; size: number },
  options: { durationSeconds: number; altText: string },
): string | null {
  if (slot !== "top" && slot !== "side") return "Choose a valid banner placement.";
  if (!Object.hasOwn(clubPromoMediaKinds, file.type))
    return "Use a PNG, JPG, GIF, WebP image or an MP4 video.";
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > 50 * 1024 * 1024)
    return "Choose a non-empty media file of up to 50 MB.";
  if (
    !Number.isInteger(options.durationSeconds) ||
    options.durationSeconds < 3 ||
    options.durationSeconds > 60
  )
    return "Enter a duration between 3 and 60 seconds.";
  if (!options.altText.trim() || options.altText.trim().length > 200)
    return "Enter a description of the creative (up to 200 characters).";
  return null;
}

export function confirmedCreativeWrite(
  row: { id: string; campaign_id: string; media_path: string; active: boolean } | null,
  expected: { id: string; campaign_id: string; media_path: string; active: boolean },
): boolean {
  return Boolean(
    row &&
    row.id === expected.id &&
    row.campaign_id === expected.campaign_id &&
    row.media_path === expected.media_path &&
    row.active === expected.active,
  );
}

/** Only app-generated, campaign-scoped media paths may be considered for cleanup. */
export function campaignCleanupPaths(campaignId: string, paths: readonly string[]): string[] {
  return [...new Set(paths)].filter((path) => {
    const [owner, filename, ...rest] = path.split("/");
    return (
      owner === campaignId &&
      rest.length === 0 &&
      typeof filename === "string" &&
      /^(top|side)-(?:[a-f0-9]{8}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.[a-z0-9]+$/i.test(
        filename,
      )
    );
  });
}
