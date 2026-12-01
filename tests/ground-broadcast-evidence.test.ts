import assert from "node:assert/strict";
import test from "node:test";
import {
  availablePages,
  buildGroundBoard,
  readGroundProgress,
  wormLine,
} from "../src/lib/ground-board.ts";
import { buildGroundFeed } from "../src/lib/ground-feed.ts";
import { scoreChartRange } from "../src/lib/score-chart-range.ts";

const board = {
  status: "live",
  homeTeam: { id: "home", name: "Home" },
  awayTeam: { id: "away", name: "Away" },
  liveState: {
    battingTeamId: "home",
    runs: 30,
    wickets: 1,
    overs: "3.2",
    target: 80,
    oversLimit: 10,
    inningsNumber: 2,
    maxWickets: 10,
    winModelEligible: true,
    settings: { ballsPerOver: 5, inningsPerSide: 1 },
    progress: [
      {
        battingTeamId: "home",
        overs: [
          [-5, 1],
          [35, 0],
        ],
      },
    ],
  },
};

test("stadium progress preserves deductions and the signed chart domain", () => {
  const view = buildGroundBoard(board);
  assert.deepEqual(view.progress[0]?.overs, [
    [-5, 1],
    [35, 0],
  ]);
  assert.deepEqual(wormLine(view.progress[0]!.overs), [0, -5, 30]);
  const range = scoreChartRange([-5, 35]);
  assert.ok(range.lower <= -5 && range.upper >= 35);
  assert.ok(range.ticks.includes(0));
  assert.ok(availablePages(view).includes("manhattan"));
});

test("invalid and unattributed progress cannot become a plausible zero-filled chart", () => {
  const { homeTeam, awayTeam } = board;
  for (const progress of [
    [{ battingTeamId: "unknown", overs: [[3, 0]] }],
    [{ battingTeamId: "home", overs: [[null, 0]] }],
    [{ battingTeamId: "home", overs: [[4, -1]] }],
    [{ battingTeamId: "home", overs: [[3, 0], [4]] }],
    [{ battingTeamId: "home", overs: [[4, 10000]] }],
    [{ battingTeamId: "home", overs: Array.from({ length: 2001 }, () => [0, 0]) }],
  ]) {
    assert.deepEqual(readGroundProgress(progress, homeTeam, awayTeam), []);
  }
  const view = buildGroundBoard({
    ...board,
    liveState: {
      ...board.liveState,
      progress: [{ battingTeamId: "home", superOver: true, overs: [[4, 0]] }],
    },
  });
  assert.ok(!availablePages(view).includes("manhattan"));
  assert.ok(!availablePages(view).includes("worm"));
});

test("ground chase and audience forecast use recorded five-ball sets and format eligibility", () => {
  const view = buildGroundBoard(board);
  assert.equal(view.feed.ballsLeft, 33);
  assert.equal(view.feed.runsNeeded, 50);
  assert.equal(view.feed.runRate, 8.82);
  assert.equal(view.feed.requiredRate, 7.58);
  assert.ok(view.forecast.prediction);
  const unsupported = buildGroundBoard({
    ...board,
    liveState: { ...board.liveState, winModelEligible: false },
  });
  assert.equal(unsupported.forecast.prediction, null);
});

test("missing or invalid match notation never invents chase figures or a run rate", () => {
  for (const patch of [
    { settings: {} },
    { overs: "3.5" },
    { runs: null },
    { battingTeamId: "unknown" },
  ]) {
    const view = buildGroundBoard({ ...board, liveState: { ...board.liveState, ...patch } });
    assert.equal(view.feed.runRate, null);
    assert.equal(view.feed.runsNeeded, null);
    assert.equal(view.feed.requiredRate, null);
    assert.ok(!availablePages(view).includes("chase"));
  }
  const finished = buildGroundFeed({ ...board, status: "completed" });
  assert.equal(finished.runsNeeded, null);
  const shortened = buildGroundFeed({
    ...board,
    liveState: { ...board.liveState, oversLimit: 10.4 },
  });
  assert.equal(shortened.ballsLeft, 35);
});
