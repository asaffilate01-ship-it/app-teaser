import assert from "node:assert/strict";
import test from "node:test";
import {
  campaignPlayBucket,
  campaignPlayLabel,
  campaignPlayTotals,
  type CampaignPlayRow,
} from "../src/lib/campaign-play-report.ts";

const campaigns = [{ id: "a" }, { id: "b" }];
const bucket: CampaignPlayRow = {
  campaign_id: "a",
  day: "2026-11-30",
  organisation_id: null,
  surface: "ground",
  slot: "top",
  share_percent: 0,
  plays: 12,
};

test("campaign play totals retain separate allocation and placement buckets", () => {
  const rows = [
    bucket,
    { ...bucket, organisation_id: "club", share_percent: 30, plays: 5 },
    { ...bucket, slot: "side", plays: 3 },
    { ...bucket, day: "2026-11-29", plays: 1 },
  ];
  assert.equal(new Set(rows.map(campaignPlayBucket)).size, rows.length);
  assert.deepEqual(campaignPlayTotals(campaigns, rows), { a: 21, b: 0 });
});

test("duplicate, invalid, foreign and unsafe totals fail rather than being silently counted", () => {
  for (const row of [
    { ...bucket, campaign_id: "missing" },
    { ...bucket, plays: -1 },
    { ...bucket, plays: 1.5 },
    { ...bucket, plays: NaN },
    { ...bucket, share_percent: 101 },
  ]) {
    assert.throws(() => campaignPlayTotals(campaigns, [row]));
  }
  assert.throws(() => campaignPlayTotals(campaigns, [bucket, bucket]));
  assert.throws(() =>
    campaignPlayTotals(campaigns, [
      { ...bucket, plays: Number.MAX_SAFE_INTEGER },
      { ...bucket, slot: "side", plays: 1 },
    ]),
  );
});

test("reporting distinguishes real zero plays from missing or unavailable data", () => {
  assert.equal(campaignPlayLabel(campaignPlayTotals(campaigns, []), "a"), "0 recorded plays");
  assert.equal(campaignPlayLabel(null, "a"), "Play counts unavailable");
  assert.equal(campaignPlayLabel({ b: 0 }, "a"), "Play counts unavailable");
  assert.equal(campaignPlayLabel({ a: -1 }, "a"), "Play counts unavailable");
});
