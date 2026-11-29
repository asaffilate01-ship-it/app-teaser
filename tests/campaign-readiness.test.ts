import assert from "node:assert/strict";
import test from "node:test";
import {
  campaignActivationError,
  campaignDraftError,
  filterCampaigns,
  validCampaignCountryInput,
} from "../src/lib/campaign-readiness.ts";
import type { PromoCampaign, PromoCreative } from "../src/lib/promo-desk-cloud";

const campaign: PromoCampaign = {
  id: "campaign",
  advertiser: "Cricket Shop",
  name: "Winter cup",
  status: "draft",
  starts_on: "2026-12-01",
  ends_on: "2026-12-31",
  price_amount: 50,
  currency: "GBP",
  click_url: "https://example.com",
  countries: ["GB"],
  regions: [],
  cities: [],
  surfaces: ["ground"],
  weight: 1,
};
const creative: PromoCreative = {
  id: "creative",
  campaign_id: campaign.id,
  slot: "top",
  media_path: "campaign/top.png",
  media_kind: "image",
  duration_seconds: 10,
  alt_text: "Cricket shop",
  active: true,
};

test("campaign dates and commercial fields must be valid", () => {
  assert.equal(campaignDraftError(campaign), null);
  for (const patch of [
    { starts_on: "2026-02-30" },
    { ends_on: "2026-11-30" },
    { price_amount: Infinity },
    { price_amount: -1 },
    { weight: 1.5 },
    { click_url: "javascript:alert(1)" },
    { click_url: "https://user:pass@example.com" },
    { surfaces: [] },
  ]) {
    assert.ok(campaignDraftError({ ...campaign, ...patch }));
  }
});

test("malformed country lists cannot silently become worldwide campaigns", () => {
  assert.equal(validCampaignCountryInput(""), true);
  assert.equal(validCampaignCountryInput("gb, PK; AE"), true);
  assert.equal(validCampaignCountryInput("Pakistan"), false);
  assert.equal(validCampaignCountryInput("GB,123"), false);
});

test("activation requires enabled media belonging to the campaign and valid dates", () => {
  const today = "2026-11-29";
  assert.equal(campaignActivationError(campaign, [creative], today), null);
  assert.ok(campaignActivationError(campaign, [], today));
  assert.ok(campaignActivationError(campaign, [{ ...creative, active: false }], today));
  assert.ok(campaignActivationError(campaign, [{ ...creative, campaign_id: "other" }], today));
  assert.ok(campaignActivationError(campaign, [creative], "2027-01-01"));
});

test("staff can filter campaigns by advertiser, name and status", () => {
  const live: PromoCampaign = { ...campaign, id: "live", status: "live" };
  assert.deepEqual(filterCampaigns([campaign, live], "shop winter", "live"), [live]);
  assert.deepEqual(filterCampaigns([campaign, live], "missing", "all"), []);
});
