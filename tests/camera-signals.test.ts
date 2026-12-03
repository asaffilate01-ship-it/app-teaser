import assert from "node:assert/strict";
import test from "node:test";
import {
  cameraSignalMatchesPeer,
  createLiveShareGate,
  isCameraSignal,
} from "../src/lib/camera-signals.ts";

test("only bounded and addressed live camera messages are accepted", () => {
  assert.equal(isCameraSignal({ kind: "ready", from: "camera-device-1" }), true);
  assert.equal(isCameraSignal({ kind: "watch", from: "director-1", to: "camera-device-1" }), true);
  assert.equal(isCameraSignal({ kind: "leave", from: "camera-device-1", to: "director-1" }), true);
  for (const value of [
    null,
    [],
    {},
    { kind: "unknown", from: "operator" },
    { kind: "ready", from: "" },
    { kind: "ready", from: "x".repeat(121) },
    { kind: "watch", from: "director", to: "" },
    { kind: "watch", from: "director", to: "x".repeat(121) },
  ]) {
    assert.equal(isCameraSignal(value), false);
  }
});

test("live-video SDP and ICE candidates must be bounded, typed and non-empty", () => {
  assert.equal(
    isCameraSignal({
      kind: "offer",
      from: "camera",
      to: "director",
      description: { type: "offer", sdp: "v=0" },
    }),
    true,
  );
  assert.equal(
    isCameraSignal({
      kind: "answer",
      from: "director",
      to: "camera",
      description: { type: "answer", sdp: "v=0" },
    }),
    true,
  );
  assert.equal(
    isCameraSignal({
      kind: "ice",
      from: "camera",
      to: "director",
      candidate: { candidate: "candidate:sample", sdpMLineIndex: 0 },
    }),
    true,
  );
  for (const value of [
    { kind: "offer", from: "camera" },
    { kind: "offer", from: "camera", description: { type: "answer", sdp: "v=0" } },
    { kind: "offer", from: "camera", description: { type: "offer", sdp: "x".repeat(65_537) } },
    { kind: "answer", from: "camera", description: { type: "answer", sdp: "" } },
    { kind: "ice", from: "camera" },
    { kind: "ice", from: "camera", candidate: { candidate: "x".repeat(4097) } },
  ]) {
    assert.equal(isCameraSignal(value), false);
  }
});

test("directors accept signals only from their selected camera", () => {
  assert.equal(
    cameraSignalMatchesPeer({ kind: "ready", from: "camera" }, "director", "camera", "director"),
    true,
  );
  assert.equal(
    cameraSignalMatchesPeer({ kind: "ready", from: "other" }, "director", "camera", "director"),
    false,
  );
  const offer = { kind: "offer", from: "camera", to: "director" } as const;
  assert.equal(cameraSignalMatchesPeer(offer, "director", "camera", "director"), true);
  assert.equal(
    cameraSignalMatchesPeer({ ...offer, from: "other" }, "director", "camera", "director"),
    false,
  );
  assert.equal(
    cameraSignalMatchesPeer({ ...offer, to: "other" }, "director", "camera", "director"),
    false,
  );
  assert.equal(
    cameraSignalMatchesPeer({ kind: "offer", from: "camera" }, "director", "camera", "director"),
    false,
  );
});

test("camera operators accept only directed camera-side signalling", () => {
  const watch = { kind: "watch", from: "director", to: "camera" } as const;
  assert.equal(cameraSignalMatchesPeer(watch, "camera", "camera", "camera"), true);
  assert.equal(
    cameraSignalMatchesPeer({ ...watch, to: "other" }, "camera", "camera", "camera"),
    false,
  );
  assert.equal(
    cameraSignalMatchesPeer({ kind: "watch", from: "director" }, "camera", "camera", "camera"),
    false,
  );
  assert.equal(
    cameraSignalMatchesPeer({ ...watch, from: "camera" }, "camera", "camera", "camera"),
    false,
  );
  assert.equal(
    cameraSignalMatchesPeer({ ...watch, kind: "offer" }, "camera", "camera", "camera"),
    false,
  );
  assert.equal(isCameraSignal({ kind: "ready", from: " " }), false);
});

test("private sharing cancellation aborts only the current connection request", () => {
  const gate = createLiveShareGate();
  const first = gate.begin()!;
  assert.equal(gate.begin(), null);
  assert.equal(gate.current(first), true);
  gate.cancel();
  assert.equal(first.signal.aborted, true);
  const next = gate.begin()!;
  assert.equal(gate.release(first), false);
  assert.equal(gate.current(next), true);
  assert.equal(gate.release(next), true);
  assert.equal(next.signal.aborted, true);
});
