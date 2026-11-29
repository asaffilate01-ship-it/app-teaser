import test from "node:test";
import assert from "node:assert/strict";
import {
  clubEarningsCsv,
  filterClubEarnings,
  periodRange,
  readClubEarnings,
  totalsByCurrency,
} from "../src/lib/promo-earnings.ts";

test("periods cover whole months and the whole year", () => {
  const now = new Date(Date.UTC(2026, 10, 23));
  assert.deepEqual(periodRange("month", now), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(periodRange("lastMonth", now), { from: "2026-10-01", to: "2026-10-31" });
  assert.deepEqual(periodRange("year", now), { from: "2026-01-01", to: "2026-12-31" });
});

test("earnings in different currencies are never added together", () => {
  const rows = [
    {
      campaign_id: "1",
      advertiser: "A",
      campaign_name: "x",
      currency: "PKR",
      club_plays: 100,
      share_percent: 30,
      estimated_earnings: 1500,
    },
    {
      campaign_id: "2",
      advertiser: "B",
      campaign_name: "y",
      currency: "PKR",
      club_plays: 50,
      share_percent: 30,
      estimated_earnings: 750.5,
    },
    {
      campaign_id: "3",
      advertiser: "C",
      campaign_name: "z",
      currency: "GBP",
      club_plays: 10,
      share_percent: 50,
      estimated_earnings: 12,
    },
  ];
  assert.deepEqual(totalsByCurrency(rows), [
    { currency: "PKR", amount: 2250.5, plays: 150 },
    { currency: "GBP", amount: 12, plays: 10 },
  ]);
});

const estimate = {
  campaign_id: "campaign",
  advertiser: "Riverside Sports",
  campaign_name: "Winter cup",
  currency: "GBP",
  club_plays: 42,
  share_percent: 30,
  estimated_earnings: 12.345,
};

test("club earnings preserve numeric strings and distinguish empty from invalid data", () => {
  assert.deepEqual(
    readClubEarnings([{ ...estimate, club_plays: "42", estimated_earnings: "12.345" }]),
    [estimate],
  );
  assert.deepEqual(readClubEarnings([]), []);
  for (const value of [
    null,
    {},
    [estimate, estimate],
    [{ ...estimate, club_plays: 0.5 }],
    [{ ...estimate, share_percent: 101 }],
    [{ ...estimate, estimated_earnings: null }],
    [{ ...estimate, estimated_earnings: -1 }],
    [{ ...estimate, currency: "invalid" }],
  ]) {
    assert.throws(() => readClubEarnings(value));
  }
});

test("club earnings filters keep campaign estimates scoped to their currency", () => {
  const rows = readClubEarnings([
    estimate,
    { ...estimate, currency: "PKR" },
    { ...estimate, campaign_id: "other", advertiser: "Other sports", campaign_name: "Summer" },
  ]);
  assert.deepEqual(filterClubEarnings(rows, " RIVERSIDE ", "GBP"), [estimate]);
  assert.equal(filterClubEarnings(rows, "winter", "").length, 2);
  assert.equal(filterClubEarnings(rows, "", "USD").length, 0);
});

test("club earnings exports include the period and protect formula-like text", () => {
  const rows = readClubEarnings([{ ...estimate, advertiser: " =SUM(1,2)" }]);
  const csv = clubEarningsCsv(rows, "2026-11-01", "2026-11-30");
  assert.ok(csv.includes("Estimated earnings"));
  assert.ok(csv.includes(`"' =SUM(1,2)",Winter cup,GBP,42,30,12.345,2026-11-01,2026-11-30`));
});
