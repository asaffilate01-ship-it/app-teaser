import assert from "node:assert/strict";
import test from "node:test";
import {
  cameraUploadFingerprint,
  cameraReviewScopeMatches,
  filterReplayCues,
  cameraRecordingBacklogBytes,
  cameraRecordingBacklogClips,
  cameraRecordingBacklogFull,
  currentReplaySource,
  matchingCameraUploadMetadata,
  estimateDeliveryCues,
  isReviewableClip,
  privateReplayDeadline,
  privateReplaySelectionCurrent,
  privateReplaySelectionDeadline,
  replaySeekPosition,
  requestedReplayUrlSeconds,
  sameReplaySource,
  storageVideoMimeType,
  type CameraClip,
  type CameraDelivery,
  sameReviewAccount,
  reviewAccountChanged,
} from "../src/lib/camera-review.ts";

const clip: CameraClip = {
  id: "clip-a",
  device_id: "device-1",
  started_at: "2026-11-21T10:00:00.000Z",
  ended_at: "2026-11-21T10:01:00.000Z",
  storage_path: "club/room/asset/source.webm",
  status: "uploaded",
  recording_consent: "granted",
  retention_expires_at: "2026-12-31T00:00:00.000Z",
  blur_mode: "none",
};
const delivery: CameraDelivery = {
  id: "ball-1",
  sequence: 8,
  over_number: 1,
  ball_in_over: 2,
  occurred_at: "2026-11-21T10:00:10.000Z",
  total_runs: 4,
  wicket: false,
};

test("codec-qualified browser MediaRecorder MIME is stored in an allowed bucket format", () => {
  assert.equal(storageVideoMimeType("video/webm;codecs=vp9,opus"), "video/webm");
  assert.equal(storageVideoMimeType(" video/mp4; codecs=avc1.42E01E,mp4a.40.2"), "video/mp4");
  assert.throws(() => storageVideoMimeType("video/quicktime"));
  assert.throws(() => storageVideoMimeType("image/png"));
});

test("only unexpired consented uploaded clips with private storage can be reviewed", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  assert.equal(isReviewableClip(clip, now), true);
  for (const blocked of [
    { status: "uploading" },
    { status: "quarantined" },
    { status: "deleted" },
    { recording_consent: "withdrawn" },
    { retention_expires_at: "2026-11-20T00:00:00Z" },
    { storage_path: null },
    { started_at: "invalid" },
  ]) {
    assert.equal(isReviewableClip({ ...clip, ...blocked }, now), false);
  }
});

test("delivery review cues seek just before the event and remain unverified estimates", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const cues = estimateDeliveryCues([clip], [delivery], now);
  assert.equal(cues.length, 1);
  assert.deepEqual(cues[0], {
    clipId: "clip-a",
    deviceId: "device-1",
    deliveryId: "ball-1",
    deliverySequence: 8,
    label: "Over 2 · Ball 2 · 4 runs",
    seekSeconds: 7,
    alignment: "device-clock-estimate",
  });
});

test("delivery cues are excluded for invalid, out-of-range or expired timestamps", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const later = { ...delivery, occurred_at: clip.ended_at! };
  const earlier = { ...delivery, occurred_at: "2026-11-21T09:59:59Z" };
  assert.equal(estimateDeliveryCues([clip], [later, earlier], now).length, 0);
  assert.equal(estimateDeliveryCues([{ ...clip, ended_at: null }], [delivery], now).length, 0);
  assert.equal(estimateDeliveryCues([{ ...clip, status: "failed" }], [delivery], now).length, 0);
  assert.equal(estimateDeliveryCues([clip], [{ ...delivery, occurred_at: "bad" }], now).length, 0);
});

test("overlapping camera angles retain separate cues in canonical ball order", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const second = { ...delivery, id: "ball-2", sequence: 9, wicket: true, total_runs: 0 };
  const result = estimateDeliveryCues(
    [clip, { ...clip, id: "clip-b", device_id: "device-2" }],
    [second, delivery],
    now,
  );
  assert.equal(result.length, 4);
  assert.deepEqual(
    result.map((cue) => cue.deliverySequence),
    [8, 8, 9, 9],
  );
  assert.match(result[3]!.label, /WICKET/);
});

test("private preview lifetime cannot outlast retention or its local playback window", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  assert.equal(privateReplayDeadline(clip, now), now + 240_000);
  const soon = { ...clip, retention_expires_at: new Date(now + 10_000).toISOString() };
  assert.equal(privateReplayDeadline(soon, now), now + 10_000);
  assert.equal(privateReplayDeadline(soon, now + 10_000), null);
  assert.equal(privateReplayDeadline({ ...clip, recording_consent: "withdrawn" }, now), null);
  assert.equal(privateReplayDeadline(clip, NaN), null);
});

test("a changed source or privacy policy invalidates an existing replay preview", () => {
  assert.equal(sameReplaySource(clip, { ...clip, status: "ready" }), true);
  for (const changed of [
    { ...clip, storage_path: "different/source.webm" },
    { ...clip, recording_consent: "withdrawn" },
    { ...clip, blur_mode: "faces" as const },
    { ...clip, retention_expires_at: "2026-11-22T00:00:00Z" },
    { ...clip, device_id: "device-2" },
  ]) {
    assert.equal(sameReplaySource(clip, changed), false);
  }
});

test("cue seeking clamps to playable duration and rejects invalid timestamps", () => {
  assert.equal(replaySeekPosition(7, 60), 7);
  assert.equal(replaySeekPosition(-3, 60), 0);
  assert.equal(replaySeekPosition(90, 60), 59.99);
  assert.equal(replaySeekPosition(7, 0), null);
  assert.equal(replaySeekPosition(7, Infinity), null);
  assert.equal(replaySeekPosition(NaN, 60), null);
});

test("two-angle playback expires at the earliest source retention deadline", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const second = {
    ...clip,
    id: "clip-b",
    device_id: "device-2",
    retention_expires_at: new Date(now + 30_000).toISOString(),
  };
  assert.equal(privateReplaySelectionDeadline([clip, second], now), now + 30_000);
  assert.equal(privateReplaySelectionDeadline([clip, second], now + 30_000), null);
  assert.equal(privateReplaySelectionDeadline([], now), null);
});

test("private replay requires the same eligible sources in the same order", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const deadline = now + 60_000;
  const second = { ...clip, id: "clip-b", device_id: "device-2" };
  const originals = [clip, second];
  assert.equal(privateReplaySelectionCurrent(originals, originals, deadline, now), true);
  assert.equal(privateReplaySelectionCurrent(originals, [second, clip], deadline, now), false);
  assert.equal(privateReplaySelectionCurrent(originals, [clip], deadline, now), false);
  assert.equal(privateReplaySelectionCurrent(originals, originals, deadline, deadline), false);
  for (const changed of [
    { ...second, recording_consent: "withdrawn" },
    { ...second, blur_mode: "faces" as const },
    { ...second, status: "quarantined" },
    { ...second, ended_at: null },
  ]) {
    assert.equal(privateReplaySelectionCurrent(originals, [clip, changed], deadline, now), false);
  }
});

test("fresh replay authorisation rejects removed or changed source records", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  assert.equal(currentReplaySource(clip, { ...clip, status: "ready" }, now), true);
  assert.equal(currentReplaySource(clip, null, now), false);
  for (const current of [
    { ...clip, recording_consent: "withdrawn" },
    { ...clip, blur_mode: "faces" as const },
    { ...clip, status: "quarantined" },
    { ...clip, storage_path: "replacement/source.webm" },
    { ...clip, ended_at: "2026-11-21T10:02:00Z" },
    { ...clip, retention_expires_at: "2026-12-01T00:00:00Z" },
  ]) {
    assert.equal(currentReplaySource(clip, current, now), false);
  }
});

test("requested signed URL lifetime is bounded by remaining retention", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const nearExpiry = { ...clip, retention_expires_at: new Date(now + 15_500).toISOString() };
  assert.equal(requestedReplayUrlSeconds(clip, now), 300);
  assert.equal(requestedReplayUrlSeconds(nearExpiry, now), 10);
  assert.equal(requestedReplayUrlSeconds(nearExpiry, now + 10_500), null);
  assert.equal(requestedReplayUrlSeconds(clip, NaN), null);
});

test("unknown blur policies and invalid clocks never authorise playback", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const invalid = { ...clip, blur_mode: "unknown" } as unknown as CameraClip;
  assert.equal(isReviewableClip(invalid, now), false);
  assert.equal(requestedReplayUrlSeconds(invalid, now), null);
  assert.equal(isReviewableClip(clip, -Infinity), false);
});

test("camera upload fingerprints isolate assets, tenants, users and recording formats", () => {
  const input = {
    projectRef: "project",
    userId: "operator",
    objectName: "club/room/asset/source.webm",
    size: 4096,
    contentType: "video/webm",
  };
  const fingerprint = cameraUploadFingerprint(input);
  assert.equal(cameraUploadFingerprint({ ...input }), fingerprint);
  for (const patch of [
    { projectRef: "other-project" },
    { userId: "other-operator" },
    { objectName: "club/room/other-asset/source.webm" },
    { objectName: "other-club/room/asset/source.webm" },
    { size: 4097 },
    { contentType: "video/mp4" },
  ]) {
    assert.notEqual(cameraUploadFingerprint({ ...input, ...patch }), fingerprint);
  }
});

test("resumable camera uploads require matching private storage metadata", () => {
  const metadata = {
    bucketName: "match-video",
    objectName: "club/room/asset/source.webm",
    contentType: "video/webm",
  };
  const matches = (value: Record<string, string> | undefined) =>
    matchingCameraUploadMetadata(value, metadata.objectName, metadata.contentType);
  assert.equal(matches(metadata), true);
  assert.equal(matches(undefined), false);
  assert.equal(matches({ ...metadata, bucketName: "other" }), false);
  assert.equal(matches({ ...metadata, objectName: "other/room/asset/source.webm" }), false);
  assert.equal(matches({ ...metadata, contentType: "video/mp4" }), false);
});

test("camera capture stops at the soft recording backlog budget without double counting", () => {
  const clip = { blob: { size: cameraRecordingBacklogBytes / 2 } };
  const other = { blob: { size: cameraRecordingBacklogBytes / 2 } };
  assert.equal(cameraRecordingBacklogFull([], []), false);
  assert.equal(cameraRecordingBacklogFull([clip], [clip]), false);
  assert.equal(cameraRecordingBacklogFull([clip], [other]), true);
  assert.equal(cameraRecordingBacklogFull([], [other]), false);
});

test("small recordings cannot accumulate indefinitely when uploads stall", () => {
  const clips = Array.from({ length: cameraRecordingBacklogClips }, () => ({
    blob: { size: 1 },
  }));
  assert.equal(cameraRecordingBacklogFull(clips.slice(1), []), false);
  assert.equal(cameraRecordingBacklogFull(clips, []), true);
});

test("camera review cannot combine a room and unrelated match", () => {
  const room = { id: "room", match_id: "match" };
  assert.equal(cameraReviewScopeMatches(room, "room", "match"), true);
  assert.equal(cameraReviewScopeMatches(room, "room", "another"), false);
  assert.equal(cameraReviewScopeMatches(room, "other", "match"), false);
  assert.equal(cameraReviewScopeMatches(null, "room", "match"), false);
});

test("delivery cue filters use recorded wickets and total runs, not inferred boundaries", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const wicket = { ...delivery, id: "wicket", sequence: 9, wicket: true, total_runs: 0 };
  const extraRuns = { ...delivery, id: "extras", sequence: 10, total_runs: 5 };
  const balls = [delivery, wicket, extraRuns];
  const cues = estimateDeliveryCues([clip], balls, now);
  assert.deepEqual(
    filterReplayCues(cues, balls, "wickets").map((cue) => cue.deliveryId),
    ["wicket"],
  );
  assert.deepEqual(
    filterReplayCues(cues, balls, "four-plus").map((cue) => cue.deliveryId),
    ["ball-1", "extras"],
  );
  assert.deepEqual(filterReplayCues(cues, [], "all"), []);
});

test("private review scope rejects absent or changed accounts", () => {
  assert.equal(sameReviewAccount("user-a", "user-a"), true);
  assert.equal(sameReviewAccount("user-a", "user-b"), false);
  assert.equal(sameReviewAccount("", ""), false);
  assert.equal(sameReviewAccount(null, null), false);
  assert.equal(reviewAccountChanged(undefined, "INITIAL_SESSION", "user-a"), false);
  assert.equal(reviewAccountChanged("user-a", "SIGNED_IN", "user-a"), false);
  assert.equal(reviewAccountChanged("user-a", "TOKEN_REFRESHED", "user-a"), false);
  assert.equal(reviewAccountChanged("user-a", "SIGNED_IN", "user-b"), true);
  assert.equal(reviewAccountChanged("user-a", "SIGNED_OUT", null), true);
  assert.equal(reviewAccountChanged("user-a", "USER_UPDATED", "user-a"), true);
});
