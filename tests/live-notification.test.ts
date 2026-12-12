import assert from "node:assert/strict";
import test from "node:test";
import {
  browserAlertStatus,
  requestBrowserAlertPermission,
} from "../src/lib/live-notification.ts";

test("blocked browser permission cannot enable alerts, but saved intent can be removed", () => {
  for (const permission of ["denied", "unsupported", null] as const) {
    assert.equal(browserAlertStatus(permission, false).canChange, false);
    assert.equal(browserAlertStatus(permission, true).canChange, true);
  }
  assert.match(browserAlertStatus("denied", true).hint, /paused/);
  assert.match(browserAlertStatus("default", true).hint, /not active/);
});

test("permission requests only prompt for default permission", async () => {
  let calls = 0;
  const source = {
    permission: "denied" as NotificationPermission,
    requestPermission: async () => {
      calls += 1;
      return "granted" as const;
    },
  };
  assert.equal(await requestBrowserAlertPermission(null), "unsupported");
  assert.equal(await requestBrowserAlertPermission(source), "denied");
  source.permission = "granted";
  assert.equal(await requestBrowserAlertPermission(source), "granted");
  assert.equal(calls, 0);
});

test("a prompt response must agree with actual permission, and failures stay observable", async () => {
  const source = {
    permission: "default" as NotificationPermission,
    requestPermission: async () => "granted" as const,
  };
  assert.equal(await requestBrowserAlertPermission(source), "default");
  source.requestPermission = async () => {
    source.permission = "granted";
    return "granted";
  };
  assert.equal(await requestBrowserAlertPermission(source), "granted");
  source.permission = "default";
  source.requestPermission = async () => {
    throw new Error("Permission request unavailable");
  };
  await assert.rejects(() => requestBrowserAlertPermission(source), /unavailable/);
});
