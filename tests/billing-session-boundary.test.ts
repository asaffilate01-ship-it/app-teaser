import assert from "node:assert/strict";
import test from "node:test";
import { billingReturnUrl } from "../src/lib/billing-return.ts";
import { can, platformRoles } from "../src/lib/platform.ts";
import {
  billingManagerRoles,
  billingOrganisationId,
  scopedBillingReturn,
  verifiedCheckoutSession,
  verifiedPortalSession,
} from "../supabase/functions/_shared/billing-session.ts";

const org = "ab000000-0000-4000-8000-000000000001";
const other = "ab000000-0000-4000-8000-000000000002";
const success = billingReturnUrl("https://criclume.com", org, "success");
const cancelled = billingReturnUrl("https://criclume.com", org, "cancelled");
const portal = billingReturnUrl("https://criclume.com", org, "portal");

test("billing server roles match the product permission matrix", () => {
  assert.deepEqual(
    platformRoles.filter((role) => can(role, "billing.manage")),
    [...billingManagerRoles],
  );
  assert.equal(billingOrganisationId(org.toUpperCase()), org);
  assert.equal(billingOrganisationId("invalid"), null);
});

test("billing returns are bound to the intended organisation and outcome", () => {
  assert.equal(scopedBillingReturn(success, org, "success"), success);
  assert.equal(scopedBillingReturn(cancelled, org, "cancelled"), cancelled);
  assert.equal(scopedBillingReturn(portal, org, "portal"), portal);
  for (const url of [
    success.replace(org, other),
    success.replace("/platform", "/anything"),
    success.replace("billing=success", "billing=portal"),
    success + "&billingOrg=" + other,
    success + "&extra=1",
    success + "#token",
    success.replace("https://", "https://user:password@"),
    success.replace("https://", "http://"),
    null,
  ])
    assert.throws(() => scopedBillingReturn(url, org, "success"));
});

test("only scoped open hosted checkout sessions can be returned", () => {
  const expected = { organisationId: org, successUrl: success, cancelUrl: cancelled };
  const value = {
    id: "cs_test_Fixture123",
    object: "checkout.session",
    mode: "subscription",
    status: "open",
    client_reference_id: org,
    metadata: { organisation_id: org },
    success_url: success,
    cancel_url: cancelled,
    customer: "cus_Fixture",
    url: "https://checkout.stripe.com/c/pay/cs_test_Fixture123#fixture",
  };
  assert.deepEqual(verifiedCheckoutSession(value, expected), { id: value.id, url: value.url });
  assert.throws(() => verifiedCheckoutSession(value, { ...expected, customerId: "cus_Other" }));
  for (const change of [
    { object: "payment_intent" },
    { mode: "payment" },
    { status: "complete" },
    { client_reference_id: other },
    { metadata: { organisation_id: other } },
    { success_url: portal },
    { cancel_url: success },
    { url: "https://checkout.stripe.com.example.invalid/" },
    { url: "https://user:password@checkout.stripe.com/" },
    { url: "https://checkout.stripe.com:444/" },
    { id: "invalid" },
  ])
    assert.throws(() => verifiedCheckoutSession({ ...value, ...change }, expected));
});

test("billing portal responses must belong to the expected customer and return URL", () => {
  const value = {
    id: "bps_Fixture123",
    object: "billing_portal.session",
    customer: "cus_Fixture",
    return_url: portal,
    url: "https://billing.stripe.com/p/session/fixture",
  };
  assert.deepEqual(verifiedPortalSession(value, value.customer, portal), { url: value.url });
  assert.throws(() => verifiedPortalSession(value, "cus_Other", portal));
  assert.throws(() => verifiedPortalSession(value, value.customer, success));
  assert.throws(() => verifiedPortalSession({ ...value, url: success }, value.customer, portal));
});
