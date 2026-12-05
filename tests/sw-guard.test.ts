import assert from "node:assert/strict";
import test from "node:test";
import {
  appServiceWorkerAction,
  isCricLumeWorkerScript,
  serviceWorkerAllowed,
} from "../src/lib/sw-guard.ts";

const at = (hostname: string, extra: Partial<Parameters<typeof serviceWorkerAllowed>[0]> = {}) =>
  serviceWorkerAllowed({ prod: true, hostname, inIframe: false, search: "", ...extra });

test("alerts and offline helper run on the live site only", () => {
  assert.equal(at("criclume.com"), true);
  assert.equal(at("www.criclume.com"), true);
  assert.equal(at("app-teaser.lovable.app"), true);
  assert.equal(at("id-preview--4fdd88f7-86ce-40f6-8f36-03dbb58cdac2.lovable.app"), false);
  assert.equal(at("preview--app-teaser.lovable.app"), false);
  assert.equal(at("x.lovableproject.com"), false);
  assert.equal(at("criclume.com", { inIframe: true }), false);
  assert.equal(at("criclume.com", { prod: false }), false);
  assert.equal(at("criclume.com", { search: "?sw=off" }), false);
});

test("client navigation into the scorer or workspace requests the offline bundle", () => {
  assert.equal(appServiceWorkerAction(true, "/"), "none");
  assert.equal(appServiceWorkerAction(true, "/live"), "none");
  assert.equal(appServiceWorkerAction(true, "/app"), "register");
  assert.equal(appServiceWorkerAction(true, "/platform"), "register");
  assert.equal(appServiceWorkerAction(true, "/demo"), "register");
  assert.equal(appServiceWorkerAction(true, "/app/match"), "register");
  assert.equal(appServiceWorkerAction(true, "/application"), "none");
  assert.equal(appServiceWorkerAction(false, "/app"), "unregister");
  assert.equal(appServiceWorkerAction(false, "/"), "unregister");
});

test("worker cleanup is limited to CricLume's same-origin worker", () => {
  const origin = "https://criclume.com";
  assert.equal(isCricLumeWorkerScript(origin + "/sw.js", origin), true);
  assert.equal(isCricLumeWorkerScript(origin + "/sw.js?v=2", origin), true);
  assert.equal(isCricLumeWorkerScript(origin + "/another/sw.js", origin), false);
  assert.equal(isCricLumeWorkerScript("https://other.example/sw.js", origin), false);
});
