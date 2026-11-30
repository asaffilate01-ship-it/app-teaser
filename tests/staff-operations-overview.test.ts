import assert from "node:assert/strict";
import test from "node:test";
import type { PromoCampaign, PromoCreative, PayoutRow } from "../src/lib/promo-desk-cloud";
import {
  readStaffRegister,
  staffCampaignOverview,
  staffPayoutOverview,
} from "../src/lib/staff-operations-overview.ts";

const campaign: PromoCampaign = {
  id: "a",
  advertiser: "Cricket Shop",
  name: "Winter cup",
  status: "live",
  starts_on: "2026-11-01",
  ends_on: "2026-12-31",
  price_amount: 50,
  currency: "GBP",
  click_url: null,
  countries: [],
  regions: [],
  cities: [],
  surfaces: ["ground"],
  weight: 1,
};
const creative: PromoCreative = {
  id: "creative",
  campaign_id: "a",
  slot: "top",
  media_path: "a/top.png",
  media_kind: "image",
  duration_seconds: 10,
  alt_text: "Cricket shop",
  active: true,
};

test("staff register availability is independent and an empty register remains valid", async () => {
  const [empty, failed] = await Promise.all([
    readStaffRegister(async () => []),
    readStaffRegister(async () => {
      throw new Error("Unavailable");
    }),
  ]);
  assert.deepEqual(empty, { state: "ready", data: [] });
  assert.deepEqual(failed, { state: "unavailable" });
});

test("campaign overview distinguishes enabled, date/media eligible and review counts", () => {
  const campaigns: PromoCampaign[] = [
    campaign,
    { ...campaign, id: "future", starts_on: "2026-12-01" },
    { ...campaign, id: "blocked" },
    { ...campaign, id: "paused", status: "paused" },
  ];
  const creatives = [creative, { ...creative, id: "next", campaign_id: "future" }];
  assert.deepEqual(staffCampaignOverview(campaigns, creatives, null, "2026-11-30"), {
    loaded: 4,
    enabled: 3,
    eligible: 1,
    review: 1,
    creativeCount: 2,
    playCountsAvailable: false,
  });
  assert.equal(staffCampaignOverview([], [], {}, "2026-11-30").playCountsAvailable, true);
});

test("payout summary counts organisations without combining currencies or claiming payments", () => {
  const row: PayoutRow = {
    organisation_id: "club",
    organisation_name: "Riverside",
    currency: "GBP",
    plays: 20,
    estimated_earnings: 5,
  };
  assert.deepEqual(
    staffPayoutOverview([row, { ...row, currency: "PKR" }, { ...row, organisation_id: "other" }]),
    { loaded: 3, organisations: 2, currencies: ["GBP", "PKR"] },
  );
  assert.deepEqual(staffPayoutOverview([]), { loaded: 0, organisations: 0, currencies: [] });
});
