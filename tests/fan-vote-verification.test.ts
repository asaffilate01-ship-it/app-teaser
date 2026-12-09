import assert from "node:assert/strict";
import test from "node:test";
import { createFanVoter, fanVoterId, verifyFanVote } from "../src/lib/fan-vote.ts";

const ref = "0123456789abcdef";
const names = { [ref]: "Practice batter" };
const tally = { enabled: true, open: true, votes: { [ref]: 2 }, total: 2 };

test("only verified public names and consistent vote counts are shown", () => {
  assert.deepEqual(verifyFanVote(names, tally), {
    open: true,
    names,
    votes: tally.votes,
    total: 2,
  });
  assert.equal(verifyFanVote(names, { enabled: false }), null);
  assert.equal(verifyFanVote({}, tally), null);
  assert.throws(() => verifyFanVote(names, { ...tally, total: 3 }));
  assert.throws(() => verifyFanVote(names, { ...tally, votes: { private: 2 } }));
  assert.throws(() => verifyFanVote(names, { ...tally, votes: { [ref]: -1 } }));
});

test("blocked storage does not generate another anonymous voter on each click", () => {
  let calls = 0;
  const voter = createFanVoter(
    () => {
      throw new Error("blocked");
    },
    () => "anonymous-practice-" + ++calls,
  );
  assert.equal(voter(), voter());
  assert.equal(calls, 1);
  assert.equal(
    fanVoterId(
      {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {},
      },
      () => "anonymous-test-id",
    ),
    "anonymous-test-id",
  );
});
