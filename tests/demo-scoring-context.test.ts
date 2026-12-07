import assert from "node:assert/strict";
import test from "node:test";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { currentInnings, nextBallIsFreeHit, summarizeInnings } from "../src/lib/cricket.ts";
import {
  canRecordPracticeBall,
  practiceScoringContext,
  practiceBall,
  practiceBallGroups,
} from "../src/lib/demo-scoring.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoState,
  type DemoCommand,
} from "../src/lib/demo-training.ts";

const fixture = "fixture-1";
const score = (state: DemoState, action: string, value = "") =>
  applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "scorer",
    action,
    target: fixture,
    value,
    other: "",
  });
const match = (state: DemoState) => state.workspaces[0]!.matches[fixture]!;
const totals = (state: DemoState) => summarizeInnings(currentInnings(match(state)), 6);

test("practice delivery options are unique and reject unknown or invented inputs", () => {
  const values = practiceBallGroups.flatMap((group) => group.balls.map((ball) => ball.value));
  assert.equal(new Set(values).size, values.length);
  assert.equal(practiceBall("bye-99"), undefined);
  assert.equal(practiceBall("wicket")?.dismissal, "bowled");
  const state = score(createDemoState(), "start");
  assert.equal(score(state, "ball", "bye-99"), state);
  assert.equal(score(state, "ball", "7"), state);
});

test("practice byes, leg byes and combined no-ball runs use the actual scoring engine", () => {
  let state = score(createDemoState(), "start");
  state = score(state, "ball", "bye-1");
  state = score(state, "ball", "leg-bye-4");
  state = score(state, "ball", "no-ball-4");
  assert.equal(totals(state).runs, 10);
  assert.equal(totals(state).legalBalls, 2);
  assert.equal(totals(state).extras.total, 6);
  assert.equal(totals(state).extras.bye, 1);
  assert.equal(totals(state).extras.legBye, 4);
  assert.equal(totals(state).extras.noBall, 1);
  assert.equal(nextBallIsFreeHit(match(state)), true);
  assert.equal(canRecordPracticeBall(match(state), "wicket"), false);
  assert.equal(score(state, "ball", "wicket"), state);
  state = score(state, "ball", "wide-2");
  assert.equal(totals(state).runs, 12);
  assert.equal(totals(state).legalBalls, 2);
  assert.equal(nextBallIsFreeHit(match(state)), true);
  assert.equal(canRecordPracticeBall(match(state), "run-out"), true);
  state = score(state, "ball", "run-out");
  assert.equal(totals(state).wickets, 1);
  assert.equal(totals(state).legalBalls, 3);
  assert.equal(nextBallIsFreeHit(match(state)), false);
  state = score(state, "undo");
  assert.equal(totals(state).wickets, 0);
  assert.equal(nextBallIsFreeHit(match(state)), true);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.deepEqual(totals(restored!), totals(state));
  const viewer: DemoCommand = {
    workspaceId: "demo-1",
    role: "viewer",
    action: "ball",
    target: fixture,
    value: "bye-4",
    other: "",
  };
  assert.equal(applyDemoCommand(state, viewer), state);
});

test("chase briefing follows legal balls, extras, innings handover and the real result", () => {
  let state = score(createDemoState(), "start");
  assert.equal(practiceScoringContext(match(state)).ballsRemaining, 12);
  assert.equal(practiceScoringContext(match(state)).target, null);
  state = score(state, "ball", "4");
  for (let i = 0; i < 11; i++) state = score(state, "ball", "0");
  assert.equal(practiceScoringContext(match(state)).nextAction, "Start next innings");
  state = score(state, "next");
  let brief = practiceScoringContext(match(state));
  assert.equal(brief.target, 5);
  assert.equal(brief.runsNeeded, 5);
  assert.equal(brief.requiredRate, 2.5);
  state = score(state, "ball", "wide");
  brief = practiceScoringContext(match(state));
  assert.equal(brief.runsNeeded, 4);
  assert.equal(brief.ballsRemaining, 12);
  assert.equal(brief.requiredRate, 2);
  state = score(state, "ball", "2");
  brief = practiceScoringContext(match(state));
  assert.equal(brief.runsNeeded, 2);
  assert.equal(brief.ballsRemaining, 11);
  assert.equal(brief.requiredRate, 12 / 11);
  state = score(state, "ball", "2");
  brief = practiceScoringContext(match(state));
  assert.equal(brief.nextAction, "Confirm match result");
  assert.equal(brief.requiredRate, null);
  assert.equal(canRecordPracticeBall(match(state), "1"), false);
  state = score(state, "next");
  assert.match(practiceScoringContext(match(state)).result ?? "", /won by/);
  assert.equal(practiceScoringContext(match(state)).nextAction, null);
});

test("extras training evidence requires recorded byes and leg byes and follows undo", () => {
  let state = score(createDemoState(), "start");
  const complete = () =>
    demoAssessments(state.workspaces[0]!, "scorer", state.journal, "2026-12-07").find(
      (row) => row.id === "score-extras",
    )?.complete;
  assert.equal(complete(), false);
  state = score(state, "ball", "bye-1");
  assert.equal(complete(), false);
  state = score(state, "ball", "leg-bye-1");
  assert.equal(complete(), true);
  state = score(state, "undo");
  assert.equal(complete(), false);
});
