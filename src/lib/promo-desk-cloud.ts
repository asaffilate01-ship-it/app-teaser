import { getCloudClient } from "@/lib/cloud";
import type { PromoSlot, PromoSurface } from "@/lib/promo-targeting";
import { readPayoutEstimates } from "@/lib/payout-estimates";
import { readStaffPlanRows } from "./staff-organisation-control";
import { collectVerifiedDashboardPages } from "./dashboard-load";
import { campaignPlayBucket, campaignPlayTotals } from "./campaign-play-report";
import { campaignActivationError, campaignDraftError } from "./campaign-readiness";
import { clubPromoMediaKinds } from "./club-promo-admin";
import {
  campaignCleanupPaths,
  campaignFields,
  confirmedCampaignWrite,
  confirmedCreativeWrite,
  creativeUploadProblem,
} from "./staff-campaign-writes";

/** Data for CricLume's ads desk. Every read and write is limited to CricLume staff by the database. */
export interface PromoCampaign {
  id: string;
  updated_at?: string;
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

export type CampaignDraft = Omit<PromoCampaign, "id" | "updated_at">;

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

function campaignVersion(campaign: PromoCampaign): string {
  if (!campaign.updated_at) throw new Error("Refresh the campaign to obtain its current revision.");
  return campaign.updated_at;
}

async function verifyActivation(campaign: PromoCampaign) {
  if (campaign.status !== "live") return;
  const client = getCloudClient();
  const rows = await collectVerifiedDashboardPages((from, to) =>
    client
      .from("promo_creatives")
      .select("*", { count: "exact" })
      .eq("campaign_id", campaign.id)
      .order("id")
      .range(from, to),
  );
  const problem = campaignActivationError(
    campaign,
    rows as PromoCreative[],
    new Date().toISOString().slice(0, 10),
  );
  if (problem) throw new Error(problem);
}

export async function saveCampaign(
  existing: PromoCampaign | null,
  draft: CampaignDraft,
  createId: string | null,
): Promise<string> {
  const client = getCloudClient();
  const fields = campaignFields(draft);
  const problem = campaignDraftError(fields);
  if (problem) throw new Error(problem);
  const id = existing?.id ?? createId;
  if (!id) throw new Error("Reopen the campaign form before saving.");
  if (existing ? fields.status !== existing.status : fields.status !== "draft")
    throw new Error("Use the campaign status controls to change activation.");
  await verifyActivation({ ...fields, id });
  const row = { ...fields, updated_at: new Date().toISOString() };
  if (existing) {
    const { data, error } = await client
      .from("promo_campaigns")
      .update(row)
      .eq("id", id)
      .eq("updated_at", campaignVersion(existing))
      .eq("status", existing.status)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!confirmedCampaignWrite(data, id, fields))
      throw new Error("Campaign change not confirmed. Refresh and reopen the current record.");
    return id;
  }
  const result = await client
    .from("promo_campaigns")
    .insert({ ...row, id })
    .select("*")
    .maybeSingle();
  if (!result.error && confirmedCampaignWrite(result.data, id, fields)) return id;
  // A retry in the same form must not create another campaign after an ambiguous response.
  const previous = await client.from("promo_campaigns").select("*").eq("id", id).maybeSingle();
  if (!previous.error && confirmedCampaignWrite(previous.data, id, fields)) return id;
  throw new Error("Campaign creation not confirmed. Review the register before starting another.");
}

export async function setCampaignStatus(
  campaign: PromoCampaign,
  status: PromoCampaign["status"],
): Promise<void> {
  await verifyActivation({ ...campaign, status });
  const { data, error } = await getCloudClient()
    .from("promo_campaigns")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", campaign.id)
    .eq("updated_at", campaignVersion(campaign))
    .eq("status", campaign.status)
    .select("id,status")
    .maybeSingle();
  if (error) throw error;
  if (data?.id !== campaign.id || data.status !== status)
    throw new Error("Campaign status not confirmed. Refresh the current record.");
}

/** Only remove known, scoped files after the row mutation is confirmed and no reference is visible. */
async function cleanupCreativeMedia(campaignId: string, paths: string[]): Promise<void> {
  const client = getCloudClient();
  const safe = campaignCleanupPaths(campaignId, paths);
  let pending = safe.length !== new Set(paths).size || safe.length > 100;
  for (const path of safe.slice(0, 100)) {
    try {
      const remaining = await client
        .from("promo_creatives")
        .select("id", { count: "exact", head: true })
        .eq("media_path", path);
      if (remaining.error || remaining.count !== 0) {
        pending = true;
        continue;
      }
      const removed = await client.storage.from("promo-media").remove([path]);
      if (removed.error || removed.data?.length !== 1) pending = true;
    } catch {
      pending = true;
    }
  }
  if (pending)
    throw new Error("Record removed; some media cleanup could not be verified. Review storage.");
}

export async function deleteCampaign(campaign: PromoCampaign, paths: string[]): Promise<void> {
  const client = getCloudClient();
  const { data, error } = await client
    .from("promo_campaigns")
    .delete()
    .eq("id", campaign.id)
    .eq("updated_at", campaignVersion(campaign))
    .eq("status", campaign.status)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (data?.id !== campaign.id)
    throw new Error("Campaign deletion not confirmed. No media cleanup was attempted.");
  await cleanupCreativeMedia(campaign.id, paths);
}

/** Upload validated artwork; preserve the object on an ambiguous insert response. */
export async function uploadCreative(
  campaignId: string,
  slot: PromoSlot,
  file: File,
  options: { durationSeconds: number; altText: string },
): Promise<void> {
  const problem = creativeUploadProblem(slot, file, options);
  if (problem) throw new Error(problem);
  const kind = clubPromoMediaKinds[file.type];
  if (!kind) throw new Error("Unsupported media type.");
  const client = getCloudClient();
  const id = crypto.randomUUID();
  const extension =
    (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") ||
    (kind === "video" ? "mp4" : "png");
  const path = `${campaignId}/${slot}-${id}.${extension}`;
  const upload = await client.storage
    .from("promo-media")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upload.error) throw upload.error;
  const expected = { id, campaign_id: campaignId, media_path: path, active: true };
  const { data, error } = await client
    .from("promo_creatives")
    .insert({
      ...expected,
      slot,
      media_kind: kind,
      duration_seconds: options.durationSeconds,
      alt_text: options.altText.trim(),
    })
    .select("id,campaign_id,media_path,active")
    .maybeSingle();
  if (error || !confirmedCreativeWrite(data, expected))
    throw new Error("Media uploaded; banner creation not confirmed. Check the refreshed register.");
}

export async function setCreativeActive(creative: PromoCreative, active: boolean): Promise<void> {
  const { data, error } = await getCloudClient()
    .from("promo_creatives")
    .update({ active })
    .eq("id", creative.id)
    .eq("campaign_id", creative.campaign_id)
    .eq("media_path", creative.media_path)
    .eq("active", creative.active)
    .select("id,campaign_id,media_path,active")
    .maybeSingle();
  if (error) throw error;
  if (!confirmedCreativeWrite(data, { ...creative, active }))
    throw new Error("Banner status not confirmed. Refresh the current record.");
}

export async function deleteCreative(creative: PromoCreative): Promise<void> {
  const client = getCloudClient();
  const { data, error } = await client
    .from("promo_creatives")
    .delete()
    .eq("id", creative.id)
    .eq("campaign_id", creative.campaign_id)
    .eq("media_path", creative.media_path)
    .eq("active", creative.active)
    .select("id,campaign_id,media_path,active")
    .maybeSingle();
  if (error) throw error;
  if (!confirmedCreativeWrite(data, creative))
    throw new Error("Banner deletion not confirmed. No media cleanup was attempted.");
  await cleanupCreativeMedia(creative.campaign_id, [creative.media_path]);
}

export async function previewLinks(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  const links: Record<string, string> = {};
  for (let offset = 0; offset < unique.length; offset += 80) {
    try {
      const { data, error } = await getCloudClient()
        .storage.from("promo-media")
        .createSignedUrls(unique.slice(offset, offset + 80), 3600);
      if (error) continue;
      for (const row of data ?? []) {
        if (row.path && row.signedUrl) links[row.path] = row.signedUrl;
      }
    } catch {
      // A preview failure is not a missing campaign or a reason to invent a media URL.
    }
  }
  return links;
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
