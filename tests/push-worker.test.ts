import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/sw-extras.js", import.meta.url), "utf8");
const origin = "https://criclume.com";

function worker() {
  const handlers = new Map<string, (event: unknown) => void>();
  const notifications: unknown[] = [];
  const opened: string[] = [];
  const self = {
    location: { origin },
    addEventListener: (name: string, handler: (event: unknown) => void) =>
      handlers.set(name, handler),
    registration: {
      showNotification: async (_title: string, options: unknown) => {
        notifications.push(options);
      },
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
  };
  runInNewContext(source, { self, URL });
  const fire = async (name: string, payload: object) => {
    let pending: Promise<unknown> = Promise.resolve();
    handlers.get(name)?.({ ...payload, waitUntil: (value: Promise<unknown>) => (pending = value) });
    await pending;
  };
  return { fire, notifications, opened };
}

test("push and notification clicks reject cross-origin, private and query-bearing destinations", async () => {
  const { fire, notifications, opened } = worker();
  for (const url of [
    "//other.example/scoreboard/final",
    "/\\other.example/scoreboard/final",
    "/platform",
    "/scoreboard/final?token=private",
    "/scoreboard/final#fragment",
    "https://other.example/",
    "/scoreboard/final",
  ]) {
    await fire("push", { data: { json: () => ({ url }) } });
    await fire("notificationclick", {
      notification: { close: () => undefined, data: { url } },
    });
    const expected = url === "/scoreboard/final" ? url : "/";
    const last = notifications.at(-1) as { data: { url: string } };
    assert.equal(last.data.url, expected);
    assert.equal(opened.at(-1), origin + expected);
  }
});

test("a null push payload does not crash the worker", async () => {
  const { fire, notifications } = worker();
  await fire("push", { data: { json: () => null } });
  const item = notifications[0] as { data: { url: string } };
  assert.equal(item.data.url, "/");
});
