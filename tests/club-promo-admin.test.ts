import assert from "node:assert/strict";
import test from "node:test";
import {
  clubPromoDraftError,
  confirmedClubPromoWrite,
  filterClubPromos,
  type ClubPromoDraft,
} from "../src/lib/club-promo-admin.ts";

const draft: ClubPromoDraft = {
  sponsor: "Riverside Sports",
  slot: "top",
  seconds: 10,
  link: "https://example.com",
  file: { type: "image/png", size: 1024 },
};

test("sponsor creative validation accepts supported media and rejects unsafe or invalid input", () => {
  assert.equal(clubPromoDraftError(draft), null);
  assert.equal(
    clubPromoDraftError({ ...draft, file: { type: "video/mp4", size: 1024 }, link: "" }),
    null,
  );
  for (const change of [
    { sponsor: " " },
    { sponsor: "x".repeat(121) },
    { file: null },
    { file: { type: "image/svg+xml", size: 100 } },
    { file: { type: "image/png", size: 0 } },
    { file: { type: "image/png", size: 51 * 1024 * 1024 } },
    { seconds: 2 },
    { seconds: 3.5 },
    { link: "javascript:alert(1)" },
    { link: "https://user:password@example.com" },
    { link: "http://example.com" },
  ]) {
    assert.ok(clubPromoDraftError({ ...draft, ...change }));
  }
});

test("sponsor inventory filters combine name, placement and enabled status", () => {
  const rows = [
    { sponsor: "Riverside Sports", slot: "top", active: true },
    { sponsor: "Riverside Motors", slot: "side", active: false },
    { sponsor: "Other", slot: "top", active: true },
  ] as const;
  assert.deepEqual(filterClubPromos(rows, " RIVERSIDE ", "all", "all"), [rows[0], rows[1]]);
  assert.deepEqual(filterClubPromos(rows, "riverside", "paused", "side"), [rows[1]]);
  assert.deepEqual(filterClubPromos(rows, "", "enabled", "side"), []);
});

test("sponsor writes require a returned matching organisation, row and requested state", () => {
  const receipt = { id: "ad", organisation_id: "club", active: false };
  assert.equal(confirmedClubPromoWrite(receipt, "club", { id: "ad", active: false }), true);
  assert.equal(confirmedClubPromoWrite(null, "club"), false);
  assert.equal(confirmedClubPromoWrite(receipt, "other"), false);
  assert.equal(confirmedClubPromoWrite(receipt, "club", { id: "other" }), false);
  assert.equal(confirmedClubPromoWrite(receipt, "club", { active: true }), false);
});
