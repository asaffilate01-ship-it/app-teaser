import { describeError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { handleStripeWebhook } from "./lib/stripe-webhook.server";
import { clubDomainRedirect, isPlatformHost } from "./lib/club-domains";
import { resolveClubHost } from "./lib/club-domains.server";
import { frameHeaders } from "./lib/frame-policy";
import { extendCameraConnectPolicy } from "./lib/camera-connect-policy";
import { extendMonitoringConnectPolicy } from "./lib/monitoring-policy";
import { offlineShellRequest, offlineShellResponse } from "./lib/offline-shell";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

const securityHeaders: Record<string, string> = {
  "content-security-policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.supabase.co",
    "media-src 'self' blob: https://*.supabase.co",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.lovable.dev",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; "),
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(self), microphone=(self), geolocation=(), payment=(self)",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

function applySecurityHeaders(response: Response, pathname = "/", env?: unknown): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
  if (response.status >= 500) headers.set("cache-control", "no-store");
  const frame = frameHeaders(pathname);
  headers.set(
    "content-security-policy",
    extendMonitoringConnectPolicy(
      extendCameraConnectPolicy(
        securityHeaders["content-security-policy"]!.replace(
          "frame-ancestors 'none'",
          frame.frameAncestors,
        ),
        pathname,
        (env as Record<string, unknown> | undefined)?.["CRICLUME_CAMERA_CONNECT_ORIGINS"],
      ),
      (env as Record<string, unknown> | undefined)?.["CRICLUME_MONITORING_ORIGIN"],
    ),
  );
  headers.set("cross-origin-resource-policy", frame.resourcePolicy);
  if (frame.xFrameOptions) headers.set("x-frame-options", frame.xFrameOptions);
  else headers.delete("x-frame-options");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  // Do not attribute a previous request's exception to this request.
  console.error("CricLume SSR returned an unhandled HTTP error.");
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/api/stripe-webhook")
        return applySecurityHeaders(await handleStripeWebhook(request, env));
      // A League-plan club's own domain: serve its website, send everything else to criclume.com.
      if (!isPlatformHost(url.hostname)) {
        const slug = await resolveClubHost(url.hostname);
        const location = slug ? clubDomainRedirect(url, slug) : null;
        if (location) {
          return applySecurityHeaders(new Response(null, { status: 302, headers: { location } }));
        }
      }
      const handler = await getServerEntry();
      if (url.pathname.startsWith("/offline-shell/")) {
        const shell = offlineShellRequest(request);
        if (!shell || !isPlatformHost(url.hostname))
          return applySecurityHeaders(new Response("Not found", { status: 404 }));
        const response = await handler.fetch(shell.request, env, ctx);
        return applySecurityHeaders(
          offlineShellResponse(response, shell.route),
          "/" + shell.route,
          env,
        );
      }
      const response = await handler.fetch(request, env, ctx);
      return applySecurityHeaders(
        await normalizeCatastrophicSsrResponse(response),
        url.pathname,
        env,
      );
    } catch (error) {
      console.error(describeError(error));
      return applySecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
