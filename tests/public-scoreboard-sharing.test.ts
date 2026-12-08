import assert from "node:assert/strict";
import test from "node:test";
import {
  publicScoreboardShareUrl,
  publicScoreboardWhatsAppUrl,
} from "../src/lib/public-scoreboard-sharing.ts";

test("share uses only the public route and a valid HTTPS origin", () => {
  assert.equal(
    publicScoreboardShareUrl("https://criclume.com", "club-final"),
    "https://criclume.com/scoreboard/club-final",
  );
  assert.equal(
    publicScoreboardShareUrl("https://criclume.com", "summer cup"),
    "https://criclume.com/scoreboard/summer%20cup",
  );
  for (const origin of [
    "http://criclume.com",
    "https://criclume.com/private",
    "https://criclume.com?token=secret",
    "https://user:password@criclume.com",
    "javascript:alert(1)",
  ])
    assert.equal(publicScoreboardShareUrl(origin, "final"), null);
});

test("unsafe slugs cannot escape the public scoreboard path", () => {
  for (const slug of ["", ".", "..", "a/b", "a\\b", "a?key=x", "a#b", " a", "a".repeat(201)]) {
    assert.equal(publicScoreboardShareUrl("https://criclume.com", slug), null);
  }
});

test("WhatsApp share opens a compose link without addressing any recipient", () => {
  const url = "https://criclume.com/scoreboard/club-final";
  const share = new URL(publicScoreboardWhatsAppUrl(url));
  assert.equal(share.origin, "https://wa.me");
  assert.equal(share.pathname, "/");
  assert.equal(share.searchParams.get("text"), "Follow the cricket score on CricLume: " + url);
});
