import assert from "node:assert/strict";
import test from "node:test";
import { publicWinForecast, recordedLegalBalls } from "../src/lib/public-win-forecast.ts";
import { createMatch } from "../src/lib/cricket.ts";
import { publicLiveState } from "../src/lib/public-match-state.ts";

const state = {
  winModelEligible: true,
  battingTeamId: "home",
  inningsNumber: 1,
  maxWickets: 10,
  runs: 45,
  wickets: 2,
  overs: "6.3",
  oversLimit: 20,
  settings: { ballsPerOver: 6, inningsPerSide: 1 },
  target: null,
};

test("public forecast requires explicitly supported match rules and recorded score", () => {
  const forecast = publicWinForecast(state, "live", "home", "away");
  assert.ok(forecast.prediction);
  assert.equal(forecast.prediction.battingWin + forecast.prediction.bowlingWin, 100);
  for (const patch of [
    { winModelEligible: undefined },
    { winModelEligible: false },
    { superOver: true },
    { runs: undefined },
    { maxWickets: undefined },
    { wickets: 11 },
    { overs: "6.6" },
    { overs: "21.0" },
    { oversLimit: undefined },
    { battingTeamId: "unknown" },
    { conditions: { edge: Infinity } },
    { stoppage: { reason: "rain" } },
  ]) {
    assert.equal(
      publicWinForecast({ ...state, ...patch }, "live", "home", "away").prediction,
      null,
    );
  }
  assert.equal(publicWinForecast(state, "completed", "home", "away").prediction, null);
});

test("public chase estimates require a positive integer target and valid ball notation", () => {
  const chase = { ...state, inningsNumber: 2, target: 120 };
  assert.ok(publicWinForecast(chase, "live", "home", "away").prediction);
  assert.equal(
    publicWinForecast({ ...chase, target: null }, "live", "home", "away").prediction,
    null,
  );
  assert.equal(recordedLegalBalls("6.3", 6), 39);
  assert.equal(recordedLegalBalls("6.3", 5), 33);
  assert.equal(recordedLegalBalls("6.5", 5), null);
  assert.equal(recordedLegalBalls("6.3", undefined), null);
  assert.equal(recordedLegalBalls("6.03", 6), null);
});

function fixture() {
  return createMatch({
    homeTeamName: "Home",
    awayTeamName: "Away",
    homePlayers: ["Home One", "Home Two", "Home Three"],
    awayPlayers: ["Away One", "Away Two", "Away Three"],
    battingFirst: "home",
    settings: {
      format: "T20",
      oversPerInnings: 20,
      inningsPerSide: 1,
      ballsPerOver: 6,
      ground: "Test Ground",
      weather: "Clear",
      startTime: "2026-12-01T12:00:00Z",
    },
  });
}

test("scorer publication excludes unsupported pairs matches and uses actual wicket resources", () => {
  const match = fixture();
  const state = publicLiveState(match);
  assert.equal(state["winModelEligible"], true);
  assert.equal(state["maxWickets"], 2);
  const lms = { ...match, settings: { ...match.settings, rules: { lastManStands: true } } };
  assert.equal(publicLiveState(lms)["maxWickets"], 3);
  const pairs = {
    ...match,
    settings: { ...match.settings, rules: { pairs: { oversPerPair: 4, runsPerWicket: 5 } } },
  };
  assert.equal(publicLiveState(pairs)["winModelEligible"], false);
  assert.equal(
    publicWinForecast(publicLiveState(pairs), "live", match.teams[0].id, match.teams[1].id)
      .prediction,
    null,
  );
});
