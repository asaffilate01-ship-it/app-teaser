// Extra code loaded into the generated offline worker (sw.js) with importScripts.

// A new version starts with a clean scorer page cache, so an old saved page can never point at
// files from an older version. Also removes the cache of the previous hand-written worker.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("criclume-scorer-") || key.startsWith("criclume-static-"),
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
});

// Only use our root-scoped Workbox precache, never an arbitrary cache or a runtime page.
self.criclumeOfflineFallback = async (request) => {
  try {
    const url = new URL(request.url);
    if (
      request.method !== "GET" ||
      url.origin !== self.location.origin ||
      self.registration.scope !== new URL("/", self.location.origin).href ||
      url.searchParams.get("sw") === "off" ||
      url.pathname.startsWith("/~oauth") ||
      url.pathname.startsWith("/api/")
    )
      return Response.error();

    const name = "criclume-precache-v2-" + self.registration.scope;
    if (!(await caches.keys()).includes(name)) return Response.error();
    const cache = await caches.open(name);
    const route = url.pathname === "/app" ? "app" : url.pathname === "/demo" ? "demo" : null;
    const keys = [...url.searchParams.keys()];
    const safeQuery =
      new Set(keys).size === keys.length &&
      keys.every((key) =>
        key === "source"
          ? ["installed", "shortcut"].includes(url.searchParams.get(key))
          : route === "app" &&
            key === "cloudMatch" &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
              url.searchParams.get(key) || "",
            ),
      );
    if (route && safeQuery) {
      const shellPath = "/offline-shell/" + route;
      const matches = (await cache.keys()).filter((key) => {
        const candidate = new URL(key.url);
        return (
          candidate.origin === url.origin &&
          candidate.pathname === shellPath &&
          [...candidate.searchParams.keys()].length === 1 &&
          /^[a-z0-9]+$/.test(candidate.searchParams.get("__WB_REVISION__") || "")
        );
      });
      // During an upgrade, multiple cached revisions are not proof of a usable shell.
      if (matches.length === 1) {
        const response = await cache.match(matches[0]);
        if (
          response &&
          response.status === 200 &&
          !response.redirected &&
          response.headers.get("x-criclume-offline-shell") === route + "-v1" &&
          (response.headers.get("content-type") || "").toLowerCase().includes("text/html")
        ) {
          const source = new URL(response.url);
          if (source.origin === url.origin && source.pathname === shellPath) return response;
        }
      }
    }
    return (await cache.match("/offline.html", { ignoreSearch: true })) ?? Response.error();
  } catch {
    return Response.error();
  }
};

// Notification navigation may only open a public match or the CricLume home page.
function safeNotificationPath(value) {
  if (typeof value !== "string" || value.length > 300 || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, self.location.origin);
    if (
      url.origin !== self.location.origin ||
      url.search ||
      url.hash ||
      !/^\/(?:scoreboard\/[a-z0-9]+(?:-[a-z0-9]+)*\/?|live\/?|)$/.test(url.pathname)
    )
      return "/";
    return url.pathname;
  } catch {
    return "/";
  }
}

// Match alerts for fans who turned them on from a public scoreboard. Text is name-free.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "CricLume", body: event.data ? event.data.text() : "" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) data = {};
  const url = safeNotificationPath(data.url);
  event.waitUntil(
    self.registration.showNotification(
      String(data.title || "CricLume match update").slice(0, 120),
      {
        body: String(data.body || "").slice(0, 200),
        icon: "/icon-192.png",
        badge: "/icon-maskable-192.png",
        data: { url },
      },
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    safeNotificationPath(event.notification.data && event.notification.data.url),
    self.location.origin,
  ).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url === url);
      if (open) return open.focus();
      return self.clients.openWindow(url);
    }),
  );
});
