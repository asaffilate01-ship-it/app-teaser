import assert from "node:assert/strict";
import test from "node:test";
import {
  createMatch,
  currentInnings,
  recordDelivery,
  type CricketMatch,
  type RecordDeliveryInput,
} from "../src/lib/cricket.ts";
import { predictWin } from "../src/lib/win-predictor.ts";
import { currentPrediction, winTimeline } from "../src/lib/win-timeline.ts";

function makeMatch(): CricketMatch {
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
      weather: "Dry",
      startTime: "2026-11-29T12:00:00Z",
      rules: {},
    },
  });
}

function ball(match: CricketMatch, overrides: Partial<RecordDeliveryInput> = {}) {
  const innings = currentInnings(match);
  return recordDelivery(match, {
    strikerId: innings.strikerId,
    nonStrikerId: innings.nonStrikerId,
    bowlerId: innings.bowlerId,
    end: innings.end,
    deliveryStyle: "Medium",
    outcome: "hit-no-run",
    batterRuns: 0,
    ...overrides,
  });
}

test("an illegal delivery at an over boundary has a distinct timeline label", () => {
  let match = makeMatch();
  for (let i = 0; i < 6; i++) match = ball(match);
  match = ball(match, { extras: { wide: 1 }, outcome: "missed" });
  assert.deepEqual(
    winTimeline(match).map((point) => point.label),
    ["1st 0.0", "1st 1.0", "1st 1.0 · extra"],
  );
});

test("rain-adjusted matches do not invent a historical forecast using revised conditions", () => {
  const match = makeMatch();
  assert.ok(winTimeline(match).length > 0);
  assert.deepEqual(winTimeline({ ...match, rain: { method: "arr", revisedOvers: 10 } }), []);
  assert.deepEqual(
    winTimeline({ ...match, rain: { method: "dls", revisedOvers: 10, officialTarget: 80 } }),
    [],
  );
});

test("last-man-stands estimates respect the actual innings wicket limit", () => {
  let match = makeMatch();
  match = {
    ...match,
    settings: { ...match.settings, rules: { lastManStands: true } },
  };
  match = ball(match, { batterRuns: 4, outcome: "hit" });
  assert.deepEqual(
    currentPrediction(match),
    predictWin({
      oversPerInnings: 20,
      inningsPerSide: 1,
      ballsPerOver: 6,
      inningsNumber: 1,
      runs: 4,
      wickets: 0,
      legalBalls: 1,
      target: null,
      maxWickets: 3,
      battingIsHome: true,
    }),
  );
});

test("invalid or unsupported innings do not create win estimates", () => {
  const match = makeMatch();
  assert.equal(currentPrediction({ ...match, innings: [] }), null);
  assert.deepEqual(winTimeline({ ...match, settings: { ...match.settings, ballsPerOver: 0 } }), []);
});

test("current estimates pause when play is stopped", () => {
  const match = makeMatch();
  assert.ok(currentPrediction(match));
  assert.equal(
    currentPrediction({
      ...match,
      stoppage: { reason: "rain", since: "2026-11-29T12:00:00Z" },
    }),
    null,
  );
});
