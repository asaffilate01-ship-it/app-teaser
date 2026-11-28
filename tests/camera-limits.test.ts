import test from "node:test";
import assert from "node:assert/strict";
import {
  cameraLimitChoices,
  DEFAULT_CAMERA_PHONES,
  directorGridClass,
  directorVisibleDevices,
  MAX_CAMERA_PHONES,
} from "../src/lib/camera-limits.ts";

test("a match camera room allows up to 16 phones", () => {
  assert.equal(MAX_CAMERA_PHONES, 16);
  const choices = cameraLimitChoices();
  assert.equal(choices.length, 16);
  assert.equal(choices[0], 1);
  assert.equal(choices[15], 16);
});

test("new camera rooms start at 4 phones", () => {
  assert.equal(DEFAULT_CAMERA_PHONES, 4);
});

test("director grid uses four columns on wide screens for more than 9 phones", () => {
  assert.match(directorGridClass(16), /xl:grid-cols-4/);
  assert.doesNotMatch(directorGridClass(4), /grid-cols-3/);
});

test("director focus and comparison follow the chosen angles", () => {
  const devices = ["a", "b", "c", "d"].map((id) => ({ id }));
  assert.deepEqual(directorVisibleDevices(devices, "one", "d", null), [devices[3]]);
  assert.deepEqual(directorVisibleDevices(devices, "two", "d", "b"), [devices[3], devices[1]]);
  assert.deepEqual(directorVisibleDevices(devices, "four", "d", "b"), devices);
});

test("removed or duplicate camera choices safely fall back to available angles", () => {
  const devices = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(directorVisibleDevices(devices, "two", "removed", "a"), devices);
  assert.deepEqual(directorVisibleDevices(devices, "one", "removed", null), [devices[0]]);
  assert.deepEqual(directorVisibleDevices([devices[0]!], "two", "a", "b"), [devices[0]]);
  assert.deepEqual(directorVisibleDevices([], "one", "a", null), []);
  assert.deepEqual(directorVisibleDevices([...devices, devices[0]!], "four", null, null), devices);
});
