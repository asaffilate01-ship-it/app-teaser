import assert from "node:assert/strict";
import test from "node:test";
import { isScorerShellResponse, offlinePreparationChecks } from "../src/lib/offline-preparation.ts";

const origin = "https://criclume.com";
const shell = {
  ok: true,
  url: origin + "/offline-shell/app",
  contentType: "text/html; charset=utf-8",
  origin,
  marker: "app-v1",
  redirected: false,
};

test("offline preparation never treats an error, another route or cross-origin response as a shell", () => {
  assert.equal(isScorerShellResponse(shell), true);
  for (const input of [
    { ...shell, ok: false },
    { ...shell, url: origin + "/offline.html" },
    { ...shell, url: "https://other.example/offline-shell/app" },
    { ...shell, url: origin + "/app" },
    { ...shell, marker: null },
    { ...shell, marker: "demo-v1" },
    { ...shell, redirected: true },
    { ...shell, contentType: "application/json" },
    { ...shell, url: "" },
  ])
    assert.equal(isScorerShellResponse(input), false);
});

test("storage access, worker control and cache presence are independent evidence", () => {
  const checks = offlinePreparationChecks({
    workerControlled: false,
    shellCached: true,
    storageReadable: true,
    coordinatedWrites: false,
    persistence: null,
  });
  assert.equal(checks[0]?.available, false);
  assert.equal(checks[1]?.available, true);
  assert.match(checks[2]?.detail ?? "", /does not confirm/);
  assert.equal(checks[3]?.available, false);
  assert.equal(checks[4]?.available, false);
});
