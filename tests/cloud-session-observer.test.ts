import assert from "node:assert/strict";
import test from "node:test";
import { createCloudSessionObserver } from "../src/lib/cloud-session-observer.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function setup() {
  const state: { session: string | null; error: string | null; loading: boolean } = {
    session: null,
    error: null,
    loading: true,
  };
  const observer = createCloudSessionObserver<string>({
    session: (value) => (state.session = value),
    error: (message) => (state.error = message),
    loading: (value) => (state.loading = value),
  });
  return { observer, state };
}

test("a late initial read cannot restore a signed-out session", async () => {
  const { observer, state } = setup();
  const initial = deferred<string | null>();
  const load = observer.initialize(() => initial.promise);
  observer.authEvent(null);
  initial.resolve("old-user");
  await load;
  assert.deepEqual(state, { session: null, error: null, loading: false });
});

test("a successful auth event supersedes an initial read failure", async () => {
  const { observer, state } = setup();
  const initial = deferred<string | null>();
  const load = observer.initialize(() => initial.promise);
  observer.authEvent("new-user");
  initial.reject(new Error("Stale network failure"));
  await load;
  assert.deepEqual(state, { session: "new-user", error: null, loading: false });
});

test("sign-out completion cannot clear a session that arrived after sign-out began", async () => {
  const { observer, state } = setup();
  observer.authEvent("old-user");
  const write = deferred<void>();
  const signingOut = observer.signOut(() => write.promise);
  observer.authEvent(null);
  observer.authEvent("new-user");
  write.resolve();
  await signingOut;
  assert.equal(state.session, "new-user");
});

test("sign-out without an event clears the current session and failures preserve it", async () => {
  const { observer, state } = setup();
  observer.authEvent("user");
  await assert.rejects(
    observer.signOut(async () => {
      throw new Error("Network unavailable");
    }),
  );
  assert.equal(state.session, "user");
  assert.equal(state.error, "Network unavailable");
  await observer.signOut(async () => {});
  assert.deepEqual(state, { session: null, error: null, loading: false });
});

test("disposed observers ignore pending reads and subsequent events", async () => {
  const { observer, state } = setup();
  const initial = deferred<string | null>();
  const load = observer.initialize(() => initial.promise);
  observer.dispose();
  initial.resolve("old-user");
  observer.authEvent("late-user");
  await load;
  assert.deepEqual(state, { session: null, error: null, loading: true });
});

test("a failed sign-in link request cannot overwrite a newer auth event", async () => {
  const { observer, state } = setup();
  const write = deferred<void>();
  const request = observer.requestLink(() => write.promise);
  observer.authEvent("new-user");
  write.reject(new Error("Expired request"));
  await assert.rejects(request);
  assert.deepEqual(state, { session: "new-user", error: null, loading: false });
});
