import assert from "node:assert/strict";
import test from "node:test";
import { createDirectorConnections } from "../src/lib/director-connections.ts";

function session() {
  let closes = 0;
  return { close: () => (closes += 1), closed: () => closes };
}

test("duplicate connection attempts are prevented and failed attempts can retry", () => {
  const registry = createDirectorConnections<ReturnType<typeof session>>();
  const first = registry.begin("camera")!;
  assert.equal(registry.begin("camera"), null);
  const connection = session();
  assert.equal(registry.attach("camera", first, connection), true);
  assert.equal(registry.get("camera"), connection);
  assert.equal(registry.fail("camera", first), true);
  assert.equal(connection.closed(), 1);
  assert.ok(registry.begin("camera"));
});

test("a stale connection cannot replace a newer attempt", () => {
  const registry = createDirectorConnections<ReturnType<typeof session>>();
  const first = registry.begin("camera")!;
  registry.remove("camera");
  const second = registry.begin("camera")!;
  const late = session();
  assert.equal(registry.attach("camera", first, late), false);
  assert.equal(late.closed(), 1);
  assert.equal(registry.fail("camera", first), false);
  const current = session();
  assert.equal(registry.attach("camera", second, current), true);
  assert.equal(registry.get("camera"), current);
});

test("removing cameras and clearing a room invalidate pending callbacks", () => {
  const registry = createDirectorConnections<ReturnType<typeof session>>();
  const first = registry.begin("a")!;
  const second = registry.begin("b")!;
  const connection = session();
  registry.attach("a", first, connection);
  registry.retain(["b"]);
  assert.equal(connection.closed(), 1);
  assert.equal(registry.current("a", first), false);
  assert.equal(registry.current("b", second), true);
  registry.clear();
  const late = session();
  assert.equal(registry.attach("b", second, late), false);
  assert.equal(late.closed(), 1);
});

test("closing a session invalidates its attempt before invoking connection cleanup", () => {
  const registry = createDirectorConnections<{ close: () => void }>();
  const attempt = registry.begin("camera")!;
  registry.attach("camera", attempt, {
    close: () => assert.equal(registry.current("camera", attempt), false),
  });
  registry.clear();
});
