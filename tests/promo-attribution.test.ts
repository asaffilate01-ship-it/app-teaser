import assert from "node:assert/strict";
import test from "node:test";
import {
  createPromoPlayQueue,
  currentScopedValue,
  drainPromoPlayQueue,
  queuePromoPlay,
  promoScopeKey,
  promoViewerIdentityMatches,
  scorerPromoOrganisation,
} from "../src/lib/promo-attribution.ts";

test("cloud match ads never fall back to unrelated memberships", () => {
  assert.equal(
    scorerPromoOrganisation({
      cloudMatchId: "match",
      matchOwner: null,
      membershipIds: ["unrelated"],
    }),
    null,
  );
  assert.equal(
    scorerPromoOrganisation({
      cloudMatchId: "match",
      matchOwner: "owner",
      membershipIds: ["other"],
    }),
    "owner",
  );
});

test("local scoring credits only an unambiguous membership", () => {
  const input = { cloudMatchId: null, matchOwner: null };
  assert.equal(scorerPromoOrganisation({ ...input, membershipIds: [] }), null);
  assert.equal(scorerPromoOrganisation({ ...input, membershipIds: ["a", "b"] }), null);
  assert.equal(scorerPromoOrganisation({ ...input, membershipIds: ["a", "a"] }), "a");
});

test("cached ad creatives never cross user, organisation or board scopes", () => {
  const input = {
    surface: "app",
    organisationId: "club-a",
    userId: "user-a",
    signedIn: true,
    enabled: true,
  };
  const scope = promoScopeKey(input);
  const snapshot = { scope, value: ["creative-a"] };
  assert.deepEqual(currentScopedValue(snapshot, scope), ["creative-a"]);
  for (const patch of [
    { userId: "user-b" },
    { organisationId: "club-b" },
    { signedIn: false },
    { enabled: false },
    { surface: "scoreboard", slug: "other" },
  ]) {
    assert.equal(currentScopedValue(snapshot, promoScopeKey({ ...input, ...patch })), null);
  }
});

test("queued advert plays must not cross sign-in, sign-out or account changes", () => {
  assert.equal(promoViewerIdentityMatches("user-a", "user-a"), true);
  assert.equal(promoViewerIdentityMatches(null, null), true);
  assert.equal(promoViewerIdentityMatches("user-a", "user-b"), false);
  assert.equal(promoViewerIdentityMatches("user-a", null), false);
  assert.equal(promoViewerIdentityMatches(null, "user-a"), false);
});

test("promo batches keep at most twenty distinct plays in insertion order", () => {
  const queue = createPromoPlayQueue("scope-a");
  for (let i = 0; i < 25; i++) {
    queuePromoPlay(queue, "scope-a", String(i));
    queuePromoPlay(queue, "scope-a", String(i));
  }
  assert.deepEqual(
    drainPromoPlayQueue(queue, "scope-a"),
    Array.from({ length: 20 }, (_, i) => String(i)),
  );
  assert.deepEqual(drainPromoPlayQueue(queue, "scope-a"), []);
});

test("a queue from an obsolete scope cannot accumulate or replay a foreign batch", () => {
  const old = createPromoPlayQueue("scope-a");
  queuePromoPlay(old, "scope-a", "original");
  queuePromoPlay(old, "scope-b", "foreign");
  assert.deepEqual(drainPromoPlayQueue(old, "scope-b"), []);
  assert.deepEqual(drainPromoPlayQueue(old, "scope-a"), []);
  const fresh = createPromoPlayQueue("scope-b");
  queuePromoPlay(fresh, "scope-b", "new");
  assert.deepEqual(drainPromoPlayQueue(fresh, "scope-b"), ["new"]);
});
