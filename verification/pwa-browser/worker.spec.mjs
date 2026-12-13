import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";

const root = resolve(".output/public");
const types = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
let server;
let origin;

test.beforeAll(async () => {
  // Fail before starting the fixture if CI did not build a real worker.
  await readFile(resolve(root, "sw.js"));
  await readFile(resolve(root, "sw-extras.js"));
  await readFile(resolve(root, "offline.html"));
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      const path = url.pathname;
      const shell = /^\/offline-shell\/(app|demo)$/.exec(path)?.[1];
      if (shell) {
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-criclume-offline-shell": shell + "-v1",
        });
        response.end("<!doctype html><title>Fixture</title><h1>Offline " + shell + "</h1>");
        return;
      }
      if (["/", "/app", "/demo", "/platform"].includes(path)) {
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
        });
        response.end("<!doctype html><title>Fixture</title><h1>Network fixture</h1>");
        return;
      }
      const file = resolve(root, "." + decodeURIComponent(path));
      if (!file.startsWith(root + sep)) {
        response.writeHead(404).end();
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, {
        "content-type": types[extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store",
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  origin = "http://127.0.0.1:" + server.address().port;
});

test.afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});

test("generated worker keeps private navigation out of cache and uses marked offline shells", async ({
  page,
  context,
}) => {
  await page.goto(origin + "/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  // Online query-bearing navigation must use network rather than a cached shell.
  await page.goto(origin + "/app?token=fictional-fixture");
  await expect(page.getByRole("heading", { name: "Network fixture" })).toBeVisible();
  const stored = await page.evaluate(async () => {
    const entries = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        entries.push({ name, path: url.pathname, query: url.search });
      }
    }
    return entries;
  });
  expect(stored.some((item) => item.path.startsWith("/assets/") && item.path.endsWith(".js"))).toBe(
    true,
  );
  expect(stored.some((item) => item.path === "/offline.html")).toBe(true);
  expect(stored.some((item) => item.path === "/offline-shell/app")).toBe(true);
  expect(stored.some((item) => item.path === "/offline-shell/demo")).toBe(true);
  expect(stored.some((item) => item.path === "/app" || item.path === "/platform")).toBe(false);
  expect(stored.some((item) => item.query.includes("fictional-fixture"))).toBe(false);

  await context.setOffline(true);
  try {
    const match = "/app?cloudMatch=11111111-1111-4111-8111-111111111111";
    await page.goto(origin + match);
    await expect(page.getByRole("heading", { name: "Offline app" })).toBeVisible();
    expect(page.url()).toBe(origin + match);
    await page.goto(origin + "/demo");
    await expect(page.getByRole("heading", { name: "Offline demo" })).toBeVisible();
    for (const path of ["/app?token=fictional-fixture", "/platform"]) {
      await page.goto(origin + path);
      await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    }
  } finally {
    await context.setOffline(false);
  }
});
