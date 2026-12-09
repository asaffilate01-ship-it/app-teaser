import { createClient } from "@supabase/supabase-js";
import {
  reconcileStripeSubscription,
  stripeSubscriptionTrigger,
  verifiedStripeSubscription,
} from "./stripe-subscription.ts";

type RuntimeEnvironment = Record<string, unknown>;

function requiredEnvironmentValue(env: unknown, key: string): string {
  const value = (env as RuntimeEnvironment | undefined)?.[key];
  if (typeof value !== "string" || !value) throw new Error(`${key} is not configured.`);
  return value;
}

function parseSignature(header: string): { timestamp: string; signatures: string[] } {
  const pairs = header.split(",").map((part) => part.trim().split("="));
  const timestamp = pairs.find(([key]) => key === "t")?.[1];
  const signatures = pairs.filter(([key]) => key === "v1").map(([, value]) => value ?? "");
  if (!timestamp || signatures.length === 0) throw new Error("Stripe signature is invalid.");
  return { timestamp, signatures };
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export async function verifyStripeSignature(
  payload: string,
  header: string,
  secret: string,
): Promise<void> {
  const parsed = parseSignature(header);
  const timestampMs = Number(parsed.timestamp) * 1000;
  if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > 5 * 60 * 1000)
    throw new Error("Stripe webhook timestamp is outside the allowed window.");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = hex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${parsed.timestamp}.${payload}`),
    ),
  );
  if (!parsed.signatures.some((candidate) => constantTimeEqual(signature, candidate)))
    throw new Error("Stripe webhook signature verification failed.");
}

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}

export async function handleStripeWebhook(request: Request, env: unknown): Promise<Response> {
  if (request.method !== "POST") return response({ error: "Method not allowed." }, 405);
  let trigger: ReturnType<typeof stripeSubscriptionTrigger>;
  try {
    const webhookSecret = requiredEnvironmentValue(env, "STRIPE_WEBHOOK_SECRET");
    const signatureHeader = request.headers.get("stripe-signature");
    if (!signatureHeader) throw new Error("Stripe signature is missing.");
    const raw = await request.text();
    await verifyStripeSignature(raw, signatureHeader, webhookSecret);
    trigger = stripeSubscriptionTrigger(JSON.parse(raw));
  } catch {
    return response({ error: "Webhook rejected." }, 400);
  }
  if (!trigger) return response({ received: true, ignored: true });
  try {
    const client = createClient(
      requiredEnvironmentValue(env, "SUPABASE_URL"),
      requiredEnvironmentValue(env, "SUPABASE_SECRET_KEY"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const stripeKey = requiredEnvironmentValue(env, "STRIPE_SECRET_KEY");
    const runtime = env as RuntimeEnvironment;
    const leaguePrice = runtime["STRIPE_PRICE_LEAGUE"];
    const videoPrice = runtime["STRIPE_PRICE_VIDEO"];
    const prices = {
      club: requiredEnvironmentValue(env, "STRIPE_PRICE_CLUB"),
      league: typeof leaguePrice === "string" ? leaguePrice : undefined,
      video: typeof videoPrice === "string" ? videoPrice : undefined,
    };
    const { data: prior, error: lookupError } = await client
      .from("billing_events")
      .select("id")
      .eq("id", trigger.eventId)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (prior) return response({ received: true, duplicate: true });
    const outcome = await reconcileStripeSubscription({
      read: async () => {
        const { data, error } = await client
          .from("subscriptions")
          .select("stripe_customer_id,stripe_subscription_id,status,updated_at")
          .eq("organisation_id", trigger.organisationId)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
      retrieve: async () => {
        const current = await fetch(
          "https://api.stripe.com/v1/subscriptions/" + trigger.subscriptionId,
          {
            method: "GET",
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
            headers: { authorization: "Bearer " + stripeKey },
          },
        );
        if (!current.ok) throw new Error("Stripe subscription could not be verified.");
        return verifiedStripeSubscription(await current.json(), trigger, prices);
      },
      write: async (previous, next) => {
        if (!previous) {
          const { error } = await client.from("subscriptions").insert(next);
          if (error?.code === "23505") return false;
          if (error) throw error;
          return true;
        }
        const { data, error } = await client
          .from("subscriptions")
          .update(next)
          .eq("organisation_id", trigger.organisationId)
          .eq("updated_at", previous.updated_at)
          .select("organisation_id")
          .maybeSingle();
        if (error?.code === "23505") return false;
        if (error) throw error;
        return Boolean(data);
      },
    });
    const { error } = await client.from("billing_events").insert({
      id: trigger.eventId,
      event_type: trigger.eventType,
      payload: {
        organisationId: trigger.organisationId,
        subscriptionId: trigger.subscriptionId,
        reconciliation: outcome,
      },
    });
    if (error && error.code !== "23505") throw error;
    return response({ received: true });
  } catch {
    // A non-2xx response permits provider retry. Do not log event payloads or credentials.
    console.error("Stripe subscription reconciliation failed; provider retry required.");
    return response({ error: "Subscription reconciliation unavailable." }, 503);
  }
}
