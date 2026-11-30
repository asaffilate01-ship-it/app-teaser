import { getCloudClient } from "@/lib/cloud";
import type { PromoSlot, PromoSurface } from "@/lib/promo-targeting";
import { readPayoutEstimates } from "@/lib/payout-estimates";
import { readStaffPlanRows } from "./staff-organisation-control";
import { collectVerifiedDashboardPages } from "./dashboard-load";
import { campaignPlayBucket, campaignPlayTotals } from "./campaign-play-report";

/** Data for CricLume's ads desk. Every read and write is limited to CricLume staff by the database. */
export interface PromoCampaign {
  id: string;
  advertiser: string;
  name: string;
  status: "draft" | "live" | "paused" | "ended";
  starts_on: string;
  ends_on: string | null;
  price_amount: number;
  currency: string;
  click_url: string | null;
  countries: string[];
  regions: string[];
  cities: string[];
  surfaces: PromoSurface[];
  weight: number;
}

export interface PromoCreative {
  id: string;
  campaign_id: string;
  slot: PromoSlot;
  media_path: string;
  media_kind: "image" | "video";
  duration_seconds: number;
  alt_text: string;
  active: boolean;
}

export type CampaignDraft = Omit<PromoCampaign, "id">;

export async function isPromoStaff(userId: string): Promise<boolean> {
  const { data, error } = await getCloudClient().rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  return !error && data === true;
}

export async function loadDesk(): Promise<{
  campaigns: PromoCampaign[];
  creatives: PromoCreative[];
  plays: Record<string, number> | null;
}> {
  const client = getCloudClient();
  const [campaignRows, creativeRows] = await Promise.all([
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("promo_campaigns")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("promo_creatives")
        .select("*", { count: "exact" })
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);
  const campaigns = campaignRows as PromoCampaign[];
  const creatives = creativeRows as PromoCreative[];
  const ids = new Set(campaigns.map((campaign) => campaign.id));
  if (creatives.some((creative) => !ids.has(creative.campaign_id)))
    throw new Error("Campaign inventory changed during loading. Refresh the register.");

  // Reporting may be unavailable independently of the operational register.
  let plays: Record<string, number> | null = null;
  try {
    const rows = await collectVerifiedDashboardPages(async (from, to) => {
      const result = await client
        .from("promo_play_counts")
        .select("campaign_id,day,organisation_id,surface,slot,share_percent,plays", {
          count: "exact",
        })
        .order("campaign_id")
        .order("day")
        .order("organisation_id", { nullsFirst: true })
        .order("surface")
        .order("slot")
        .order("share_percent")
        .range(from, to);
      return {
        ...result,
        data: result.data?.map((row) => ({ ...row, id: campaignPlayBucket(row) })) ?? null,
      };
    });
    plays = campaignPlayTotals(campaigns, rows);
  } catch {
    // A failed or capped read is not zero plays, and should not block creative management.
  }
  return { campaigns, creatives, plays };
}

export async function saveCampaign(id: string | null, draft: CampaignDraft): Promise<string> {
  const client = getCloudClient();
  const row = { ...draft, updated_at: new Date().toISOString() };
  if (id) {
    const { error } = await client.from("promo_campaigns").update(row).eq("id", id);
    if (error) throw error;
    return id;
  }
  const { data, error } = await client.from("promo_campaigns").insert(row).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function setCampaignStatus(
  id: string,
  status: PromoCampaign["status"],
): Promise<void> {
  const { error } = await getCloudClient()
    .from("promo_campaigns")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteCampaign(id: string, paths: string[]): Promise<void> {
  const client = getCloudClient();
  const { error } = await client.from("promo_campaigns").delete().eq("id", id);
  if (error) throw error;
  if (paths.length) await client.storage.from("promo-media").remove(paths);
}

const allowedTypes: Record<string, "image" | "video"> = {
  "image/png": "image",
  "image/jpeg": "image",
  "image/gif": "image",
  "image/webp": "image",
  "video/mp4": "video",
};

/** Upload an image, GIF or MP4 for one banner of a campaign. */
export async function uploadCreative(
  campaignId: string,
  slot: PromoSlot,
  file: File,
  options: { durationSeconds: number; altText: string },
): Promise<void> {
  const kind = allowedTypes[file.type];
  if (!kind) throw new Error("Use a PNG, JPG, GIF, WebP image or an MP4 video.");
  if (file.size > 50 * 1024 * 1024) throw new Error("Files can be up to 50 MB.");
  const client = getCloudClient();
  const extension = (file.name.split(".").pop() ?? (kind === "video" ? "mp4" : "png"))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const path = `${campaignId}/${slot}-${crypto.randomUUID().slice(0, 8)}.${extension || "bin"}`;
  const upload = await client.storage
    .from("promo-media")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upload.error) throw upload.error;
  const { error } = await client.from("promo_creatives").insert({
    campaign_id: campaignId,
    slot,
    media_path: path,
    media_kind: kind,
    duration_seconds: Math.max(3, Math.min(60, Math.round(options.durationSeconds))),
    alt_text: options.altText.slice(0, 200),
  });
  if (error) {
    await client.storage.from("promo-media").remove([path]);
    throw error;
  }
}

export async function setCreativeActive(id: string, active: boolean): Promise<void> {
  const { error } = await getCloudClient().from("promo_creatives").update({ active }).eq("id", id);
  if (error) throw error;
}

export async function deleteCreative(creative: PromoCreative): Promise<void> {
  const client = getCloudClient();
  const { error } = await client.from("promo_creatives").delete().eq("id", creative.id);
  if (error) throw error;
  await client.storage.from("promo-media").remove([creative.media_path]);
}

export async function previewLinks(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await getCloudClient().storage.from("promo-media").createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

export interface PayoutRow {
  organisation_id: string;
  organisation_name: string;
  currency: string;
  plays: number;
  estimated_earnings: number;
}

export async function loadPayouts(from: string, to: string): Promise<PayoutRow[]> {
  const { data, error } = await getCloudClient().rpc("admin_promo_payouts", {
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return readPayoutEstimates(data);
}

export interface ClubPlanRow {
  organisation_id: string;
  organisation_name: string;
  kind: string;
  plan: "starter" | "club" | "league";
  status: string;
  video_addon: boolean;
}

export async function loadClubPlans(): Promise<ClubPlanRow[]> {
  const { data, error } = await getCloudClient().rpc("admin_club_plans");
  if (error) throw error;
  return readStaffPlanRows(data);
}

export async function setClubPlan(
  organisationId: string,
  plan: ClubPlanRow["plan"],
  videoAddon: boolean,
): Promise<void> {
  const { error } = await getCloudClient().rpc("admin_set_club_plan", {
    p_organisation_id: organisationId,
    p_plan: plan,
    p_video_addon: videoAddon,
  });
  if (error) throw error;
}
