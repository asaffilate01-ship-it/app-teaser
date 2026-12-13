/** The hosted billing UI and server must agree on who may manage subscriptions. */
export const billingManagerRoles = ["owner"] as const;

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type BillingReturn = "success" | "cancelled" | "portal";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function billingOrganisationId(value: unknown): string | null {
  return typeof value === "string" && uuid.test(value) ? value.toLowerCase() : null;
}

/** The caller separately verifies the application's approved origin. */
export function scopedBillingReturn(
  value: unknown,
  organisationId: string,
  expected: BillingReturn,
): string {
  if (typeof value !== "string" || value !== value.trim() || value.length > 2048)
    throw new Error("Invalid billing return URL.");
  const url = new URL(value);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.hash ||
    url.pathname !== "/platform" ||
    [...url.searchParams.keys()].length !== 3 ||
    url.searchParams.get("section") !== "operations" ||
    url.searchParams.get("billing") !== expected ||
    url.searchParams.get("billingOrg") !== billingOrganisationId(organisationId)
  )
    throw new Error("Invalid billing return URL.");
  return url.toString();
}

function hostedUrl(value: unknown, host: string): string {
  if (typeof value !== "string" || value !== value.trim() || value.length > 8192)
    throw new Error("Invalid billing session.");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname !== host ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error("Invalid billing session.");
  return url.toString();
}

export function verifiedCheckoutSession(
  value: unknown,
  expected: {
    organisationId: string;
    customerId?: string | null;
    successUrl: string;
    cancelUrl: string;
  },
) {
  const session = record(value);
  const metadata = record(session?.["metadata"]);
  const id = session?.["id"];
  if (
    !session ||
    typeof id !== "string" ||
    !/^cs_(?:test_|live_)[a-zA-Z0-9]+$/.test(id) ||
    session["object"] !== "checkout.session" ||
    session["mode"] !== "subscription" ||
    session["status"] !== "open" ||
    session["client_reference_id"] !== expected.organisationId ||
    metadata?.["organisation_id"] !== expected.organisationId ||
    session["success_url"] !== expected.successUrl ||
    session["cancel_url"] !== expected.cancelUrl ||
    (expected.customerId && session["customer"] !== expected.customerId)
  )
    throw new Error("Invalid checkout session.");
  return { id, url: hostedUrl(session["url"], "checkout.stripe.com") };
}

export function verifiedPortalSession(value: unknown, customerId: string, returnUrl: string) {
  const session = record(value);
  const id = session?.["id"];
  if (
    !session ||
    typeof id !== "string" ||
    !/^bps_[a-zA-Z0-9]+$/.test(id) ||
    session["object"] !== "billing_portal.session" ||
    session["customer"] !== customerId ||
    session["return_url"] !== returnUrl
  )
    throw new Error("Invalid billing portal session.");
  return { url: hostedUrl(session["url"], "billing.stripe.com") };
}
