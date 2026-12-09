import assert from "node:assert/strict";
import test from "node:test";
import { createMatchdayClock } from "../src/lib/matchday-clock.ts";

test("match-day clock is SSR-safe, shared by subscribers and stops when unused", () => {
  let now = 10;
  let starts = 0;
  let stops = 0;
  let update = () => {};
  const clock = createMatchdayClock({
    read: () => now,
    start: (callback) => {
      starts++;
      update = callback;
      return () => {
        stops++;
      };
    },
  });
  assert.equal(clock.getSnapshot(), null);
  let first = 0;
  let second = 0;
  const a = clock.subscribe(() => first++);
  const b = clock.subscribe(() => second++);
  assert.equal(clock.getSnapshot(), 10);
  assert.equal(starts, 1);
  now = 40;
  update();
  update();
  assert.equal(clock.getSnapshot(), 40);
  assert.equal(first, 2);
  assert.equal(second, 1);
  a();
  assert.equal(stops, 0);
  b();
  assert.equal(stops, 1);
  assert.equal(clock.getSnapshot(), null);
  now = 100;
  const c = clock.subscribe(() => {});
  assert.equal(clock.getSnapshot(), 100);
  c();
  assert.equal(stops, 2);
});
