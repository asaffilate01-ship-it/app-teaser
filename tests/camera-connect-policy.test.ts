import assert from "node:assert/strict";
import test from "node:test";
import {
  cameraConnectOrigins,
  cameraPageConnectSources,
  extendCameraConnectPolicy,
  isCameraProviderUrl,
} from "../src/lib/camera-connect-policy.ts";

test("camera policy accepts exact secure origins and rejects the entire malformed list", () => {
  assert.deepEqual(cameraConnectOrigins("wss://camera.example, https://camera.example"), [
    "wss://camera.example",
    "https://camera.example",
  ]);
  for (const value of [
    "https://*.example",
    "http://camera.example",
    "https://user:pass@camera.example",
    "https://camera.example/path",
    "https://camera.example?x=1",
    "https://camera.example; script-src *",
    "wss://camera.example, invalid",
    "wss://camera.example,",
  ])
    assert.deepEqual(cameraConnectOrigins(value), []);
});

test("only camera and director pages gain the approved network destinations", () => {
  const value = "wss://camera.example";
  assert.deepEqual(cameraPageConnectSources("/camera/room-1", value), [value]);
  assert.deepEqual(cameraPageConnectSources("/director/room-1/", value), [value]);
  for (const path of ["/", "/platform", "/scoreboard/game", "/camera", "/camera/a/b"])
    assert.deepEqual(cameraPageConnectSources(path, value), []);
  const policy = "default-src 'self'; connect-src 'self'; frame-ancestors 'none'";
  assert.equal(extendCameraConnectPolicy(policy, "/platform", value), policy);
  assert.equal(
    extendCameraConnectPolicy(policy, "/camera/room", value),
    "default-src 'self'; connect-src 'self' wss://camera.example; frame-ancestors 'none'",
  );
});

test("token response only accepts a secure origin URL without userinfo or path", () => {
  assert.ok(isCameraProviderUrl("wss://camera.example"));
  assert.ok(isCameraProviderUrl("wss://camera.example/"));
  for (const value of [
    null,
    "ws://camera.example",
    "wss://user:pass@camera.example",
    "wss://camera.example/other",
    "wss://camera.example/?token=x",
    "wss://camera.example/#private",
  ])
    assert.equal(isCameraProviderUrl(value), false);
});
