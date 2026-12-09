import { readBillingOrganisation } from "./billing-return.ts";

type RecordValue = {
  id?: unknown;
  type?: unknown;
  data?: unknown;
  object?: unknown;
  mode?: unknown;
  metadata?: unknown;
  organisation_id?: unknown;
  subscription?: unknown;
  customer?: unknown;
  status?: unknown;
  items?: unknown;
  price?: unknown;
  current_period_end?: unknown;
  cancel_at_period_end?: unknown;
};
const object = (value: unknown): RecordValue =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as RecordValue) : {};
const id = (value: unknown, prefix: string): value is string =>
  typeof value === "string" && value.startsWith(prefix) && /^[a-zA-Z0-9_]{4,128}$/.test(value);

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.pending_update_applied",
  "customer.subscription.pending_update_expired",
]);

const statuses = new Set([
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
]);

export type StripeSubscriptionTrigger = {
  eventId: string;
  eventType: string;
  organisationId: string;
  subscriptionId: string;
};

/** A signed event identifies what to recheck; its status never directly grants a plan. */
export function stripeSubscriptionTrigger(value: unknown): StripeSubscriptionTrigger | null {
  const event = object(value);
  if (!id(event.id, "evt_") || typeof event.type !== "string")
    throw new Error("Invalid Stripe event.");
  const source = object(object(event.data).object);
  const checkout = event.type === "checkout.session.completed";
  if (!subscriptionEvents.has(event.type) && !checkout) return null;
  if (checkout && source.mode !== "subscription") return null;
  const rawOrganisation = object(source.metadata).organisation_id;
  if (rawOrganisation == null) return null;
  const organisationId = readBillingOrganisation(rawOrganisation);
  const subscriptionId = checkout ? source.subscription : source.id;
  if (!organisationId || !id(subscriptionId, "sub_"))
    throw new Error("Invalid subscription event context.");
  return { eventId: event.id, eventType: event.type, organisationId, subscriptionId };
}

export type StripePricePolicy = {
  club: string;
  league?: string | undefined;
  video?: string | undefined;
};

export type VerifiedSubscription = {
  organisation_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  plan: "starter" | "club" | "league";
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  entitlements: { priceId: string | null; videoAddon: boolean };
};

function periodEnd(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) return null;
  const date = new Date(value * 1000);
  return Number.isFinite(date.valueOf()) ? date.toISOString() : null;
}

/** Exact configured prices only; provider lookup labels and unrecognised items grant nothing. */
export function verifiedStripeSubscription(
  value: unknown,
  trigger: StripeSubscriptionTrigger,
  prices: StripePricePolicy,
): VerifiedSubscription {
  const source = object(value);
  const customer =
    typeof source.customer === "string" ? source.customer : object(source.customer).id;
  if (
    source.id !== trigger.subscriptionId ||
    readBillingOrganisation(object(source.metadata).organisation_id) !== trigger.organisationId ||
    !id(customer, "cus_") ||
    typeof source.status !== "string" ||
    !statuses.has(source.status) ||
    !id(prices.club, "price_")
  )
    throw new Error("Subscription identity or configuration could not be verified.");
  const rawItems = object(source.items).data;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 20)
    throw new Error("Subscription items could not be verified.");
  const items = rawItems.map((item) => {
    const row = object(item);
    return { price: object(row.price).id, end: row.current_period_end };
  });
  const allowed = [prices.club, prices.league, prices.video].filter(
    (price): price is string => typeof price === "string" && price.length > 0,
  );
  if (new Set(allowed).size !== allowed.length || allowed.some((price) => !id(price, "price_")))
    throw new Error("Subscription price configuration is ambiguous.");
  const bases = items.filter(
    (item) => item.price === prices.club || (prices.league && item.price === prices.league),
  );
  const addons = prices.video ? items.filter((item) => item.price === prices.video) : [];
  const recognised = items.every(
    (item) => typeof item.price === "string" && allowed.includes(item.price),
  );
  const base = recognised && bases.length === 1 && addons.length <= 1 ? bases[0] : undefined;
  const plan = base ? (base.price === prices.club ? "club" : "league") : "starter";
  return {
    organisation_id: trigger.organisationId,
    stripe_customer_id: customer,
    stripe_subscription_id: trigger.subscriptionId,
    plan,
    status: source.status,
    current_period_end: base ? periodEnd(base.end ?? source.current_period_end) : null,
    cancel_at_period_end: source.cancel_at_period_end === true,
    entitlements: {
      priceId: base && typeof base.price === "string" ? base.price : null,
      videoAddon: Boolean(base && addons.length === 1),
    },
  };
}

export type ExistingSubscription = {
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  updated_at: string;
};

const terminal = (status: string) => ["canceled", "incomplete_expired"].includes(status);

/** Never replace a newer subscription with a late terminal event from the previous one. */
export function subscriptionReplacement(
  prior: ExistingSubscription | null,
  next: VerifiedSubscription,
): "apply" | "ignore-old-terminal" | "review" {
  if (!prior) return "apply";
  if (prior.stripe_customer_id && prior.stripe_customer_id !== next.stripe_customer_id)
    return "review";
  if (!prior.stripe_subscription_id || prior.stripe_subscription_id === next.stripe_subscription_id)
    return "apply";
  if (terminal(next.status)) return "ignore-old-terminal";
  return terminal(prior.status) ? "apply" : "review";
}

/** Re-read provider state on optimistic-write contention rather than replaying an old snapshot. */
export async function reconcileStripeSubscription(input: {
  read: () => Promise<ExistingSubscription | null>;
  retrieve: () => Promise<VerifiedSubscription>;
  write: (prior: ExistingSubscription | null, next: VerifiedSubscription) => Promise<boolean>;
}): Promise<"applied" | "ignored-old-terminal"> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const prior = await input.read();
    const next = await input.retrieve();
    const replacement = subscriptionReplacement(prior, next);
    if (replacement === "ignore-old-terminal") return "ignored-old-terminal";
    if (replacement === "review") throw new Error("Conflicting subscription requires review.");
    if (await input.write(prior, next)) return "applied";
  }
  throw new Error("Concurrent subscription update requires retry.");
}
