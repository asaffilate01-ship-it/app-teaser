import assert from "node:assert/strict";
import test from "node:test";
import {
  extendMonitoringConnectPolicy,
  monitoringEndpoint,
  monitoringEnvelope,
} from "../src/lib/monitoring-policy.ts";

const origin = "https://criclume.com";

test("monitoring accepts only a credential-free HTTPS destination without URL metadata", () => {
  assert.equal(monitoringEndpoint("/api/monitor", origin)?.href, origin + "/api/monitor");
  assert.equal(
    monitoringEndpoint("https://monitor.example/events", origin)?.href,
    "https://monitor.example/events",
  );
  for (const input of [
    "http://monitor.example/events",
    "https://monitor.example/events?token=private",
    "https://monitor.example/events#private",
    "https://user:password@monitor.example/events",
    "//other.example/events",
    "javascript:alert(1)",
    "",
  ])
    assert.equal(monitoringEndpoint(input, origin), null);
});

test("monitoring envelope omits private routes, raw messages and arbitrary context", () => {
  const event = {
    level: "error" as const,
    name: "TypeError",
    message: "private player name",
    context: { organisation: "private-id" },
  };
  const result = monitoringEnvelope(event, "/camera/private-room-id", "abcdef1", "2026-12-09");
  assert.equal(result.routeGroup, "camera");
  assert.equal(result.name, "TypeError");
  assert.doesNotMatch(JSON.stringify(result), /private|player name|organisation|userAgent/);
  assert.equal(
    monitoringEnvelope({ ...event, name: "private-name" }, "/unknown/private", "private", "").name,
    "ApplicationEvent",
  );
});

test("CSP can only gain the exact operator-approved HTTPS monitoring origin", () => {
  const policy = "default-src 'self'; connect-src 'self'; frame-ancestors 'none'";
  assert.equal(
    extendMonitoringConnectPolicy(policy, "https://monitor.example"),
    "default-src 'self'; connect-src 'self' https://monitor.example; frame-ancestors 'none'",
  );
  for (const source of [
    "https://*.example",
    "https://monitor.example/events",
    "http://monitor.example",
  ])
    assert.equal(extendMonitoringConnectPolicy(policy, source), policy);
});
