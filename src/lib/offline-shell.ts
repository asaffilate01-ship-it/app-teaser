export type OfflineShellRoute = "app" | "demo";

/** Render the shared offline document without cookies, authorisation or user-selected query. */
export function offlineShellRequest(request: Request): {
  route: OfflineShellRoute;
  request: Request;
} | null {
  const url = new URL(request.url);
  const route =
    url.pathname === "/offline-shell/app"
      ? "app"
      : url.pathname === "/offline-shell/demo"
        ? "demo"
        : null;
  if (!route || request.method !== "GET") return null;
  const keys = [...url.searchParams.keys()];
  if (
    keys.length > 1 ||
    (keys.length === 1 &&
      (keys[0] !== "__WB_REVISION__" ||
        !/^[a-z0-9]+$/.test(url.searchParams.get("__WB_REVISION__") ?? "")))
  )
    return null;
  const isolated = new URL("/" + route, url.origin);
  return {
    route,
    request: new Request(isolated, {
      method: "GET",
      headers: { accept: "text/html" },
      redirect: "error",
      credentials: "omit",
    }),
  };
}

/** A failed/redirected shell or any response that sets a cookie must never be precached. */
export function offlineShellResponse(response: Response, route: OfflineShellRoute): Response {
  const headers = new Headers(response.headers);
  if (
    response.status !== 200 ||
    response.redirected ||
    headers.has("set-cookie") ||
    headers.has("location") ||
    !headers.get("content-type")?.toLowerCase().includes("text/html")
  )
    return new Response("Offline shell unavailable.", {
      status: 503,
      headers: { "cache-control": "no-store" },
    });
  headers.set("x-criclume-offline-shell", route + "-v1");
  // Cache API precaching is explicit. Ordinary browser/proxy caches must not retain SSR.
  headers.set("cache-control", "no-store");
  return new Response(response.body, { status: 200, headers });
}
