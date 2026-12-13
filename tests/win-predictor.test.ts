import assert from "node:assert/strict";
import test from "node:test";
import { defaultConditions, predictWin } from "../src/lib/win-predictor.ts";

const t20 = { oversPerInnings: 20, inningsPerSide: 1, ballsPerOver: 6 };

test("an even match with no balls bowled is 50-50", () => {
  assert.equal(
    predictWin({ ...t20, inningsNumber: 1, runs: 0, wickets: 0, legalBalls: 0 })?.battingWin,
    50,
  );
});

test("chances add up to 100", () => {
  const p = predictWin({
    ...t20,
    inningsNumber: 2,
    runs: 80,
    wickets: 3,
    legalBalls: 70,
    target: 150,
  })!;
  assert.equal(p.battingWin + p.bowlingWin, 100);
});

test("losing wickets lowers the batting side's chance", () => {
  const few = predictWin({ ...t20, inningsNumber: 1, runs: 60, wickets: 1, legalBalls: 60 })!;
  const many = predictWin({ ...t20, inningsNumber: 1, runs: 60, wickets: 6, legalBalls: 60 })!;
  assert.ok(many.battingWin < few.battingWin);
});

test("a chase that is won or lost reads 100 or 0", () => {
  assert.equal(
    predictWin({ ...t20, inningsNumber: 2, runs: 150, wickets: 4, legalBalls: 100, target: 150 })
      ?.battingWin,
    100,
  );
  assert.equal(
    predictWin({ ...t20, inningsNumber: 2, runs: 120, wickets: 10, legalBalls: 100, target: 150 })
      ?.battingWin,
    0,
  );
  assert.equal(
    predictWin({ ...t20, inningsNumber: 2, runs: 140, wickets: 4, legalBalls: 120, target: 150 })
      ?.battingWin,
    0,
  );
});

test("an open match never shows 0% or 100%", () => {
  const p = predictWin({
    ...t20,
    inningsNumber: 2,
    runs: 10,
    wickets: 8,
    legalBalls: 110,
    target: 200,
  })!;
  assert.equal(p.battingWin, 1);
});

test("a bowler-friendly pitch with dew favours the side batting second", () => {
  const p = predictWin({
    ...t20,
    inningsNumber: 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    conditions: { ...defaultConditions, pitch: "bowling", dew: true },
  })!;
  assert.ok(p.battingWin < 50);
});

test("the stronger side on paper starts ahead", () => {
  const p = predictWin({
    ...t20,
    inningsNumber: 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    battingIsHome: true,
    conditions: { ...defaultConditions, edge: 1 },
  })!;
  assert.ok(p.battingWin > 50);
});

test("not offered for unlimited-overs or two-innings matches", () => {
  assert.equal(
    predictWin({
      ...t20,
      oversPerInnings: null,
      inningsNumber: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
    }),
    null,
  );
  assert.equal(
    predictWin({ ...t20, inningsPerSide: 2, inningsNumber: 1, runs: 0, wickets: 0, legalBalls: 0 }),
    null,
  );
});

test("a chase without a valid target does not report a false win", () => {
  for (const target of [null, 0, -1, Number.NaN, Infinity]) {
    assert.equal(
      predictWin({ ...t20, inningsNumber: 2, runs: 80, wickets: 3, legalBalls: 70, target }),
      null,
    );
  }
});

test("an exhausted chase with scores level is not a bowling-side win", () => {
  assert.equal(
    predictWin({ ...t20, inningsNumber: 2, runs: 149, wickets: 4, legalBalls: 120, target: 150 }),
    null,
  );
});

test("invalid delivery counters cannot produce misleading probabilities", () => {
  for (const legalBalls of [Number.NaN, Infinity, -1, 1.5]) {
    assert.equal(predictWin({ ...t20, inningsNumber: 1, runs: 20, wickets: 1, legalBalls }), null);
  }
});

test("invalid run totals, wicket limits and targets never produce win estimates", () => {
  const score = { ...t20, inningsNumber: 1, runs: 20, wickets: 1, legalBalls: 12 };
  for (const runs of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(predictWin({ ...score, runs }), null);
  }
  for (const maxWickets of [0, 1.5, 11, NaN, Infinity]) {
    assert.equal(predictWin({ ...score, maxWickets }), null);
  }
  for (const target of [0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(predictWin({ ...score, inningsNumber: 2, target }), null);
  }
  assert.equal(predictWin({ ...score, oversPerInnings: Number.MAX_VALUE }), null);
});

test("impossible resource counters and a first-innings target are rejected", () => {
  const state = { ...t20, inningsNumber: 1, runs: 20, wickets: 1, legalBalls: 12 };
  for (const change of [
    { legalBalls: 121 },
    { wickets: 11 },
    { wickets: 3, maxWickets: 2 },
    { target: 150 },
    { runs: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.equal(predictWin({ ...state, ...change }), null);
  }
});
