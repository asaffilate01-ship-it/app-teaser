import assert from "node:assert/strict";
import test from "node:test";
import {
  assertInitialScorerRecovery,
  scorerRecoveryConflict,
  ScorerRecoveryError,
} from "../src/lib/cloud-scorer-recovery.ts";

const innings = {
  innings_number: 1,
  status: "live",
  runs: 0,
  wickets: 0,
  legal_balls: 0,
  target: null,
  batting_team_id: "home",
  bowling_team_id: "away",
};

const initial = {
  status: "live",
  home: "home",
  away: "away",
  innings: [innings],
  deliveryCount: 0,
  state: {},
};

test("pristine first innings can be reconstructed from verified initial rows", () => {
  assert.doesNotThrow(() => assertInitialScorerRecovery(initial));
  assert.doesNotThrow(() =>
    assertInitialScorerRecovery({
      ...initial,
      state: {
        runs: 0,
        wickets: 0,
        overs: "0.0",
        battingTeamId: "home",
        progress: [{ battingTeamId: "home", superOver: false, overs: [] }],
      },
    }),
  );
});

test("any delivery history, nonzero normalized score or later innings requires a snapshot", () => {
  for (const input of [
    { ...initial, deliveryCount: 1 },
    { ...initial, deliveryCount: -1 },
    { ...initial, innings: [{ ...innings, runs: 4 }] },
    { ...initial, innings: [{ ...innings, legal_balls: 1 }] },
    { ...initial, innings: [{ ...innings, wickets: 1 }] },
    { ...initial, innings: [{ ...innings, innings_number: 2 }] },
    { ...initial, innings: [innings, { ...innings, innings_number: 2 }] },
    { ...initial, innings: [{ ...innings, target: 120 }] },
    { ...initial, innings: [{ ...innings, bowling_team_id: "unknown" }] },
    { ...initial, status: "completed" },
    { ...initial, status: "abandoned" },
  ]) {
    assert.throws(() => assertInitialScorerRecovery(input), ScorerRecoveryError);
  }
});

test("published score evidence and non-delivery match states also require a snapshot", () => {
  for (const state of [
    null,
    [],
    { runs: -5 },
    { wickets: 1 },
    { overs: "0.1" },
    { recent: [{ label: "Wd" }] },
    { battingTeamId: "away" },
    { progress: [{ battingTeamId: "home", overs: [[0, 1]] }] },
    { progress: [{ battingTeamId: "away", overs: [] }] },
    { target: 30 },
    { stoppage: { reason: "rain" } },
    { days: { current: 2 } },
    { rain: { revisedOvers: 10 } },
    { superOver: true },
  ]) {
    assert.throws(() => assertInitialScorerRecovery({ ...initial, state }), ScorerRecoveryError);
  }
});

test("online recovery failures preserve the local score and enter the conflict workflow", () => {
  assert.equal(scorerRecoveryConflict(new Error("Unavailable"), true), "Unavailable");
  assert.equal(
    scorerRecoveryConflict({ message: "Unavailable" }, true),
    "The cloud scoring history could not be verified.",
  );
  assert.equal(scorerRecoveryConflict(new Error("Offline"), false), null);
  assert.match(
    scorerRecoveryConflict(new ScorerRecoveryError(), false) ?? "",
    /complete cloud scoring snapshot/,
  );
});
