import assert from "node:assert/strict";
import test from "node:test";
import {
  battingCard,
  bowlingCard,
  createMatch,
  currentInnings,
  recordDelivery,
  summarizeInnings,
  type CricketMatch,
  type RecordDeliveryInput,
} from "../src/lib/cricket.ts";
import { inningsCoachingEvidence } from "../src/lib/innings-coaching-evidence.ts";
import { insightsFromMatch, manhattan, overProgression, worm } from "../src/lib/match-insights.ts";
import { overAnalysisRows } from "../src/lib/over-analysis.ts";
import { bowlingTypeSplits, phaseSplits } from "../src/lib/phase-splits.ts";
import { ballByBallCsv, scorecardCsv } from "../src/lib/stats-export.ts";
import { currentPrediction, winTimeline } from "../src/lib/win-timeline.ts";

function pairsMatch() {
  return createMatch({
    homeTeamName: "Home",
    awayTeamName: "Away",
    homePlayers: ["Home One", "Home Two", "Home Three", "Home Four"],
    awayPlayers: ["Away One", "Away Two", "Away Three", "Away Four"],
    battingFirst: "home",
    settings: {
      format: "Indoor",
      oversPerInnings: 8,
      inningsPerSide: 1,
      ballsPerOver: 6,
      ground: "Test Ground",
      weather: "Indoor",
      startTime: "2026-11-29T12:00:00Z",
      rules: { pairs: { oversPerPair: 4, runsPerWicket: 5 } },
    },
  });
}

function ball(match: CricketMatch, patch: Partial<RecordDeliveryInput> = {}) {
  const innings = currentInnings(match);
  return recordDelivery(match, {
    strikerId: innings.strikerId,
    nonStrikerId: innings.nonStrikerId,
    bowlerId: innings.bowlerId,
    end: innings.end,
    deliveryStyle: "Medium",
    outcome: "hit-no-run",
    batterRuns: 0,
    ...patch,
  });
}

test("pairs reports reconcile gross runs and wicket deductions with the scoring engine", () => {
  let match = pairsMatch();
  const striker = currentInnings(match).strikerId;
  match = ball(match, { batterRuns: 4, outcome: "hit" });
  match = ball(match, { outcome: "wicket", dismissal: { type: "bowled", batterId: striker } });
  const innings = currentInnings(match);
  const summary = summarizeInnings(innings, 6);
  assert.equal(summary.runs, -1);
  const balls = insightsFromMatch(match)[0]!.balls;
  assert.equal(balls[1]?.wicketPenalty, 5);
  assert.equal(overProgression(balls)[0]?.totalRuns, summary.runs);
  assert.equal(worm(balls).at(-1)?.total, -1);
  assert.equal(manhattan([balls])[0]?.innings[0]?.runs, -1);
  assert.equal(overAnalysisRows(balls)[0]?.totalRuns, -1);
  const phases = phaseSplits(match, innings);
  assert.equal(
    phases.reduce((sum, row) => sum + row.runs, 0),
    -1,
  );
  assert.equal(
    phases.reduce((sum, row) => sum + row.grossRuns, 0),
    4,
  );
  assert.equal(
    phases.reduce((sum, row) => sum + row.wicketDeductions, 0),
    5,
  );
  assert.equal(bowlingTypeSplits(innings.deliveries).find((row) => row.label === "Pace")?.runs, -1);
  assert.equal(battingCard(match, innings).find((row) => row.playerId === striker)?.runs, 4);
  assert.equal(bowlingCard(match, innings)[0]?.runs, 4);
  assert.equal(inningsCoachingEvidence(balls).fourSixPercent, 100);
});

test("ball-by-ball export retains existing fields and exposes signed net team runs", () => {
  let match = pairsMatch();
  match = ball(match, {
    outcome: "wicket",
    dismissal: { type: "bowled", batterId: currentInnings(match).strikerId },
  });
  const [header, delivery] = ballByBallCsv(match).split("\r\n");
  assert.ok(header?.endsWith("Gross team runs,Wicket deduction,Net team runs"));
  assert.ok(delivery?.endsWith(",0,5,-5"));
  assert.ok(scorecardCsv(match).includes("-5/1"));
});

test("conventional win forecasts are unavailable for pairs cricket even before deductions", () => {
  const match = pairsMatch();
  assert.equal(currentPrediction(match), null);
  assert.deepEqual(winTimeline(match), []);
});
