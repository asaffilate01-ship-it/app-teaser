import {
  allowedRedirect,
  errorResponse,
  handleOptions,
  json,
  requirePost,
  requireTrustedOrigin,
} from "../_shared/http.ts";
import { requireOrganisationRole, requireUser } from "../_shared/supabase.ts";
import {
  billingManagerRoles,
  billingOrganisationId,
  scopedBillingReturn,
  verifiedCheckoutSession,
} from "../_shared/billing-session.ts";

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;
  try {
    requirePost(request);
    requireTrustedOrigin(request);
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const configuredPriceId = Deno.env.get("STRIPE_PRICE_CLUB");
    if (!stripeKey || !configuredPriceId) throw new Error("Stripe is not configured.");
    const { client, user } = await requireUser(request);
    const body = (await request.json()) as {
      organisationId?: string;
      priceId?: string;
      successUrl?: string;
      cancelUrl?: string;
    };
    const organisationId = billingOrganisationId(body?.organisationId);
    if (!organisationId || !body?.priceId || !body.successUrl || !body.cancelUrl)
      throw new Error("Organisation, price and return URLs are required.");
    if (body.priceId !== configuredPriceId) throw new Error("The selected plan is not available.");
    await requireOrganisationRole(client, user.id, organisationId, [...billingManagerRoles]);
    const successUrl = allowedRedirect(
      scopedBillingReturn(body.successUrl, organisationId, "success"),
      "Checkout success URL",
    );
    const cancelUrl = allowedRedirect(
      scopedBillingReturn(body.cancelUrl, organisationId, "cancelled"),
      "Checkout cancellation URL",
    );
    if (new URL(successUrl).origin !== new URL(cancelUrl).origin)
      throw new Error("Billing return origins must match.");

    const { data: subscription, error: subscriptionError } = await client
      .from("subscriptions")
      .select("stripe_customer_id,status")
      .eq("organisation_id", organisationId)
      .maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (
      subscription &&
      ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(
        subscription.status,
      )
    )
      return json(
        { error: "Use the billing portal to manage this existing subscription." },
        409,
        request,
      );
    const parameters = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": configuredPriceId,
      "line_items[0][quantity]": "1",
      success_url: successUrl,
      cancel_url: cancelUrl,
      "subscription_data[metadata][organisation_id]": organisationId,
      "metadata[organisation_id]": organisationId,
      client_reference_id: organisationId,
      allow_promotion_codes: "true",
    });
    if (subscription?.stripe_customer_id)
      parameters.set("customer", subscription.stripe_customer_id);
    else if (user.email) parameters.set("customer_email", user.email);

    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization: `Bearer ${stripeKey}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: parameters,
    });
    if (!stripeResponse.ok)
      return json({ error: "Stripe checkout could not be confirmed." }, 503, request);
    const session = verifiedCheckoutSession(await stripeResponse.json(), {
      organisationId,
      customerId: subscription?.stripe_customer_id ?? null,
      successUrl,
      cancelUrl,
    });
    const response = json(session, 200, request);
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    return errorResponse(error, 400, request);
  }
});
