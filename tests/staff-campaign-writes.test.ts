import assert from "node:assert/strict";
import test from "node:test";
import type { CampaignDraft } from "../src/lib/promo-desk-cloud";
import {
  campaignCleanupPaths,
  campaignFields,
  confirmedCampaignWrite,
  confirmedCreativeWrite,
  creativeUploadProblem,
} from "../src/lib/staff-campaign-writes.ts";

const draft: CampaignDraft = {
  advertiser: "Riverside Sports",
  name: "Winter cup",
  status: "draft",
  starts_on: "2026-12-01",
  ends_on: null,
  price_amount: 50,
  currency: "GBP",
  click_url: null,
  countries: ["GB"],
  regions: [],
  cities: [],
  surfaces: ["ground"],
  weight: 1,
};

test("campaign writes whitelist fields and require the exact returned campaign", () => {
  const row = { ...draft, id: "campaign", updated_at: "version" };
  assert.deepEqual(campaignFields(row), draft);
  assert.equal(confirmedCampaignWrite(row, "campaign", draft), true);
  assert.equal(confirmedCampaignWrite(null, "campaign", draft), false);
  assert.equal(confirmedCampaignWrite(row, "other", draft), false);
  for (const change of [
    { status: "live" },
    { price_amount: null },
    { countries: [] },
    { currency: "PKR" },
    { surfaces: ["app"] },
  ]) {
    assert.equal(confirmedCampaignWrite({ ...row, ...change }, "campaign", draft), false);
  }
});

test("creative uploads require valid placement, nonempty supported files and descriptions", () => {
  const file = { type: "image/png", size: 2000 };
  const options = { durationSeconds: 10, altText: "Winter sports advert" };
  assert.equal(creativeUploadProblem("top", file, options), null);
  assert.ok(creativeUploadProblem("middle", file, options));
  assert.ok(creativeUploadProblem("top", { ...file, type: "image/svg+xml" }, options));
  assert.ok(creativeUploadProblem("top", { ...file, type: "__proto__" }, options));
  assert.ok(creativeUploadProblem("top", { ...file, size: 0 }, options));
  assert.ok(creativeUploadProblem("top", { ...file, size: 51 * 1024 * 1024 }, options));
  assert.ok(creativeUploadProblem("top", file, { ...options, durationSeconds: 3.5 }));
  assert.ok(creativeUploadProblem("top", file, { ...options, durationSeconds: 61 }));
  assert.ok(creativeUploadProblem("top", file, { ...options, altText: " " }));
});

test("creative receipts must match identity, campaign, path and requested state", () => {
  const expected = {
    id: "creative",
    campaign_id: "campaign",
    media_path: "campaign/top-1234abcd.png",
    active: true,
  };
  assert.equal(confirmedCreativeWrite(expected, expected), true);
  assert.equal(confirmedCreativeWrite(null, expected), false);
  assert.equal(confirmedCreativeWrite({ ...expected, active: false }, expected), false);
  assert.equal(confirmedCreativeWrite({ ...expected, campaign_id: "other" }, expected), false);
  assert.equal(confirmedCreativeWrite({ ...expected, media_path: "other/a.png" }, expected), false);
});

test("cleanup is restricted to unique campaign-scoped artwork filenames", () => {
  const paths = [
    "campaign/top-1234abcd.png",
    "campaign/top-1234abcd.png",
    "campaign/side-1234abcd.mp4",
    "other/top-1234abcd.png",
    "campaign/../top-1234abcd.png",
    "campaign/unrelated.txt",
    "campaign/top-1234abcd.png/extra",
  ];
  assert.deepEqual(campaignCleanupPaths("campaign", paths), [
    "campaign/top-1234abcd.png",
    "campaign/side-1234abcd.mp4",
  ]);
});
