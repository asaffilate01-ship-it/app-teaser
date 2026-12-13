import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { offlineShellRequest, offlineShellResponse } from "../src/lib/offline-shell.ts";

const origin = "https://criclume.com";
const scope = origin + "/";
const cacheName = "criclume-precache-v2-" + scope;
const source = readFileSync(new URL("../public/sw-extras.js", import.meta.url), "utf8");

test("offline shell rendering strips all credentials, query and request headers", () => {
  const shell = offlineShellRequest(
    new Request(origin + "/offline-shell/app?__WB_REVISION__=v1", {
      headers: {
        cookie: "private-fixture-cookie",
        authorization: "Bearer fixture-only",
        "x-tenant": "fixture-tenant",
      },
    }),
  );
  assert.equal(shell?.route, "app");
  assert.equal(shell?.request.url, origin + "/app");
  assert.deepEqual([...shell!.request.headers], [["accept", "text/html"]]);
  assert.equal(shell?.request.credentials, "omit");
  assert.equal(offlineShellRequest(new Request(origin + "/offline-shell/demo"))?.route, "demo");
  for (const url of [
    "/app",
    "/offline-shell/platform",
    "/offline-shell/app?cloudMatch=private",
    "/offline-shell/app?__WB_REVISION__=a&__WB_REVISION__=b",
  ])
    assert.equal(offlineShellRequest(new Request(origin + url)), null);
});

test("only successful HTML without cookie/redirect is marked for offline use", () => {
  const html = { "content-type": "text/html; charset=utf-8" };
  const response = offlineShellResponse(new Response("fixture", { headers: html }), "app");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-criclume-offline-shell"), "app-v1");
  assert.equal(response.headers.get("cache-control"), "no-store");
  for (const unsafe of [
    new Response("error", { status: 500, headers: html }),
    new Response("redirect", { status: 302, headers: { ...html, location: "/platform" } }),
    new Response("cookie", { headers: { ...html, "set-cookie": "fixture=1" } }),
    new Response("json", { headers: { "content-type": "application/json" } }),
  ])
    assert.equal(offlineShellResponse(unsafe, "app").status, 503);
});

function worker(
  options: { duplicate?: boolean; marker?: string; scope?: string; wrongCache?: boolean } = {},
) {
  const shellUrl = origin + "/offline-shell/app";
  const keys = [{ url: shellUrl + "?__WB_REVISION__=v1" }];
  if (options.duplicate) keys.push({ url: shellUrl + "?__WB_REVISION__=v2" });
  const matches: string[] = [];
  const self: {
    location: { origin: string };
    registration: { scope: string };
    addEventListener: () => void;
    criclumeOfflineFallback?: (request: Request) => Promise<Response>;
  } = {
    location: { origin },
    registration: { scope: options.scope ?? scope },
    addEventListener: () => {},
  };
  runInNewContext(source, {
    self,
    URL,
    Response,
    caches: {
      keys: async () => [options.wrongCache ? "other-precache-v2-" + scope : cacheName],
      open: async (name: string) => {
        assert.equal(name, cacheName);
        return {
          keys: async () => keys,
          match: async (key: string | { url: string }) => {
            const path = typeof key === "string" ? key : key.url;
            matches.push(path);
            if (path === "/offline.html") return new Response("offline-help");
            return {
              status: 200,
              redirected: false,
              url: shellUrl,
              headers: new Headers({
                "content-type": "text/html",
                "x-criclume-offline-shell": options.marker ?? "app-v1",
              }),
            };
          },
        };
      },
    },
  });
  return {
    run: (url: string) => self.criclumeOfflineFallback!(new Request(url)),
    matches,
  };
}

test("only the canonical versioned shell is used for a valid offline scorer navigation", async () => {
  const fixture = worker();
  const response = await fixture.run(
    origin + "/app?cloudMatch=11111111-1111-4111-8111-111111111111",
  );
  assert.equal(response.headers.get("x-criclume-offline-shell"), "app-v1");
  assert.deepEqual(fixture.matches, [origin + "/offline-shell/app?__WB_REVISION__=v1"]);
});

test("private or malformed navigation never returns the scorer shell", async () => {
  for (const path of [
    "/platform",
    "/app?token=private",
    "/app?cloudMatch=malformed",
    "/app?source=installed&source=shortcut",
    "/camera/example",
  ]) {
    const fixture = worker();
    assert.equal(await (await fixture.run(origin + path)).text(), "offline-help");
    assert.deepEqual(fixture.matches, ["/offline.html"]);
  }
  for (const url of [
    origin + "/app?sw=off",
    origin + "/api/private",
    "https://other.invalid/app",
  ]) {
    const fixture = worker();
    assert.equal((await fixture.run(url)).type, "error");
    assert.equal(fixture.matches.length, 0);
  }
});

test("an ambiguous revision, wrong marker, scope or cache cannot establish offline readiness", async () => {
  for (const options of [{ duplicate: true }, { marker: "wrong" }]) {
    assert.equal(await (await worker(options).run(origin + "/app")).text(), "offline-help");
  }
  for (const options of [{ scope: origin + "/other/" }, { wrongCache: true }]) {
    assert.equal((await worker(options).run(origin + "/app")).type, "error");
  }
});
