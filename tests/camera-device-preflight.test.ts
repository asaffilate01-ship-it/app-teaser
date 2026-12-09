import assert from "node:assert/strict";
import test from "node:test";
import {
  cameraDeviceChecks,
  recordingMimeTypes,
  supportedRecordingMime,
} from "../src/lib/camera-device-preflight.ts";

test("preflight selects exactly the same first supported format as recording", () => {
  assert.equal(supportedRecordingMime(undefined), null);
  assert.equal(
    supportedRecordingMime(() => false),
    null,
  );
  assert.equal(
    supportedRecordingMime(() => true),
    recordingMimeTypes[0],
  );
  assert.equal(
    supportedRecordingMime((mime) => mime === "video/mp4"),
    "video/mp4",
  );
  assert.equal(
    supportedRecordingMime((mime) => {
      if (mime.includes("vp9")) throw new Error("unsupported");
      return mime === "video/webm";
    }),
    "video/webm",
  );
});

test("insecure pages never report camera, recording or private live view available", () => {
  const checks = cameraDeviceChecks({
    secure: false,
    preview: true,
    recordingMime: "video/mp4",
    peerConnection: true,
    wakeLock: false,
    online: true,
  });
  for (const label of ["Secure page", "Camera preview", "Local recording", "Private live view"])
    assert.equal(checks.find((check) => check.label === label)?.available, false);
});

test("an online browser is not evidence of provider or recording acceptance", () => {
  const checks = cameraDeviceChecks({
    secure: true,
    preview: true,
    recordingMime: null,
    peerConnection: true,
    wakeLock: true,
    online: true,
  });
  assert.equal(checks.find((check) => check.label === "Local recording")?.available, false);
  assert.match(checks.find((check) => check.label === "Network")?.detail ?? "", /not verified/);
});
