import type { CampaignDraft, PromoCampaign, PromoCreative } from "./promo-desk-cloud";

export type CampaignFilter = "all" | PromoCampaign["status"];

export function filterCampaigns(
  campaigns: readonly PromoCampaign[],
  search: string,
  status: CampaignFilter,
): PromoCampaign[] {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return campaigns.filter((campaign) => {
    if (status !== "all" && campaign.status !== status) return false;
    const label = `${campaign.advertiser} ${campaign.name}`.toLowerCase();
    return words.every((word) => label.includes(word));
  });
}

function calendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Check raw targeting text before parsing; a typo must not become an unrestricted campaign. */
export function validCampaignCountryInput(value: string): boolean {
  return value
    .split(/[,;\n]/)
    .map((code) => code.trim())
    .filter(Boolean)
    .every((code) => /^[a-z]{2}$/i.test(code));
}

export function campaignDraftError(draft: CampaignDraft): string | null {
  if (!draft.advertiser.trim() || !draft.name.trim())
    return "Enter an advertiser and campaign name.";
  if (!calendarDay(draft.starts_on)) return "Enter a valid start date.";
  if (draft.ends_on && (!calendarDay(draft.ends_on) || draft.ends_on < draft.starts_on))
    return "End date must be on or after the start date.";
  if (!Number.isFinite(draft.price_amount) || draft.price_amount < 0)
    return "Enter a valid non-negative campaign price.";
  if (!/^[A-Z]{3}$/.test(draft.currency)) return "Choose a valid currency.";
  if (!Number.isInteger(draft.weight) || draft.weight < 1 || draft.weight > 10)
    return "Choose a rotation weight between 1 and 10.";
  if (
    !draft.surfaces.length ||
    draft.surfaces.some((surface) => !["ground", "scoreboard", "app"].includes(surface))
  )
    return "Choose at least one valid screen.";
  if (draft.click_url) {
    try {
      const url = new URL(draft.click_url);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid URL");
    } catch {
      return "Use a valid HTTPS link without embedded credentials.";
    }
  }
  return null;
}

export function campaignActivationError(
  campaign: PromoCampaign,
  creatives: readonly PromoCreative[],
  today: string,
): string | null {
  const error = campaignDraftError(campaign);
  if (error) return error;
  if (campaign.ends_on && campaign.ends_on < today) return "Campaign has ended. Update its dates.";
  if (
    !creatives.some(
      (item) =>
        item.campaign_id === campaign.id &&
        item.active &&
        item.media_path.trim() &&
        (item.media_kind === "image" || item.media_kind === "video"),
    )
  )
    return "Upload and enable at least one banner first.";
  return null;
}
