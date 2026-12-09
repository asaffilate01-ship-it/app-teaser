import assert from "node:assert/strict";
import test from "node:test";
import {
  reconcileStripeSubscription,
  stripeSubscriptionTrigger,
  verifiedStripeSubscription,
  type ExistingSubscription,
} from "../src/lib/stripe-subscription.ts";

const org = "f0000000-0000-4000-8000-000000000001";
const trigger = {
  eventId: "evt_demo",
  eventType: "customer.subscription.updated",
  organisationId: org,
  subscriptionId: "sub_demo",
};
const prices = { club: "price_club", league: "price_league", video: "price_video" };
const provider = {
  id: "sub_demo",
  customer: "cus_demo",
  metadata: { organisation_id: org },
  status: "active",
  items: {
    data: [{ price: { id: "price_club", lookup_key: "league" }, current_period_end: 1800000000 }],
  },
};

test("checkout status is ignored; only the signed subscription identity becomes a trigger", () => {
  const event = {
    id: "evt_checkout",
    type: "checkout.session.completed",
    data: {
      object: {
        mode: "subscription",
        subscription: "sub_demo",
        payment_status: "paid",
        metadata: { organisation_id: org },
      },
    },
  };
  assert.deepEqual(stripeSubscriptionTrigger(event), {
    ...trigger,
    eventId: "evt_checkout",
    eventType: "checkout.session.completed",
  });
  assert.equal(stripeSubscriptionTrigger({ ...event, type: "invoice.paid" }), null);
  assert.equal(
    stripeSubscriptionTrigger({ ...event, data: { object: { mode: "payment" } } }),
    null,
  );
});

test("exact provider price and actual status determine entitlement, not lookup labels", () => {
  const result = verifiedStripeSubscription(provider, trigger, prices);
  assert.equal(result.plan, "club");
  assert.equal(result.current_period_end, "2027-01-15T08:00:00.000Z");
  assert.equal(result.entitlements.videoAddon, false);
  const unknown = {
    ...provider,
    items: { data: [{ price: { id: "price_unknown", lookup_key: "league" } }] },
  };
  assert.equal(verifiedStripeSubscription(unknown, trigger, prices).plan, "starter");
  assert.equal(
    verifiedStripeSubscription({ ...provider, status: "canceled" }, trigger, prices).status,
    "canceled",
  );
  assert.throws(() => verifiedStripeSubscription({ ...provider, metadata: {} }, trigger, prices));
});

test("legacy and item-level billing periods and explicit addon mapping are supported", () => {
  const legacy = {
    ...provider,
    current_period_end: 1800000000,
    items: { data: [{ price: { id: "price_league" } }, { price: { id: "price_video" } }] },
  };
  const result = verifiedStripeSubscription(legacy, trigger, prices);
  assert.equal(result.plan, "league");
  assert.equal(result.entitlements.videoAddon, true);
  assert.equal(result.current_period_end, "2027-01-15T08:00:00.000Z");
});

test("contention refetches authoritative provider state and late terminal events do not overwrite a newer subscription", async () => {
  let reads = 0;
  let writes = 0;
  const result = await reconcileStripeSubscription({
    read: async () => null,
    retrieve: async () => {
      reads++;
      return verifiedStripeSubscription(
        { ...provider, status: reads === 1 ? "active" : "canceled" },
        trigger,
        prices,
      );
    },
    write: async (_, next) => {
      writes++;
      if (writes === 1) return false;
      assert.equal(next.status, "canceled");
      return true;
    },
  });
  assert.equal(result, "applied");
  assert.equal(reads, 2);
  const prior: ExistingSubscription = {
    stripe_customer_id: "cus_demo",
    stripe_subscription_id: "sub_new",
    status: "active",
    updated_at: "2026-12-09T10:00:00Z",
  };
  assert.equal(
    await reconcileStripeSubscription({
      read: async () => prior,
      retrieve: async () =>
        verifiedStripeSubscription({ ...provider, status: "canceled" }, trigger, prices),
      write: async () => {
        throw new Error("must not write");
      },
    }),
    "ignored-old-terminal",
  );
});
