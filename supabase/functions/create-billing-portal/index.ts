import {
  allowedRedirect,
  handleOptions,
  json,
  requirePost,
  requireTrustedOrigin,
} from "../_shared/http.ts";
import { requireUser, requireOrganisationRole } from "../_shared/supabase.ts";
import {
  billingManagerRoles,
  billingOrganisationId,
  scopedBillingReturn,
  verifiedPortalSession,
} from "../_shared/billing-session.ts";
Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;
  try {
    requirePost(request);
    requireTrustedOrigin(request);
    const { client, user } = await requireUser(request);
    const body = await request.json();
    const organisationId = billingOrganisationId(body?.organisationId);
    if (!organisationId) return json({ error: "Organisation required" }, 422, request);
    await requireOrganisationRole(client, user.id, organisationId, [...billingManagerRoles]);
    const returnUrl = allowedRedirect(
      scopedBillingReturn(body.returnUrl, organisationId, "portal"),
      "Billing return URL",
    );
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if (!key) return json({ error: "Billing not configured" }, 503, request);
    const { data: subscription, error } = await client
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("organisation_id", organisationId)
      .maybeSingle();
    if (error) throw error;
    if (!subscription?.stripe_customer_id)
      return json({ error: "No billing account exists" }, 409, request);
    const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        customer: subscription.stripe_customer_id,
        return_url: returnUrl,
      }),
    });
    if (!response.ok) throw new Error("Portal unavailable");
    const session = verifiedPortalSession(
      await response.json(),
      subscription.stripe_customer_id,
      returnUrl,
    );
    const result = json(session, 200, request);
    result.headers.set("cache-control", "no-store");
    return result;
  } catch {
    return json(
      { error: "Billing portal unavailable. Check club access and billing configuration." },
      503,
      request,
    );
  }
});
