import assert from "node:assert/strict";
import test from "node:test";
import { evaluateWinModel, evaluationVersion } from "../src/lib/win-model-evaluation.ts";
import { predictWin } from "../src/lib/win-predictor.ts";

const sample = [
  { matchKey: "a".repeat(32), runs: 80, wickets: 2, target: 150, battingWon: true },
  { matchKey: "b".repeat(32), runs: 50, wickets: 5, target: 160, battingWon: false },
];
const dataset = { schema: evaluationVersion, datasetKind: "synthetic", rows: sample };

test("fixed-checkpoint evaluation agrees with independent score arithmetic", () => {
  const report = evaluateWinModel(dataset);
  const probabilities = sample.map(
    (row) =>
      predictWin({
        oversPerInnings: 20,
        ballsPerOver: 6,
        inningsPerSide: 1,
        inningsNumber: 2,
        legalBalls: 60,
        maxWickets: 10,
        runs: row.runs,
        wickets: row.wickets,
        target: row.target,
      })!.battingWin / 100,
  );
  const [a, b] = probabilities;
  assert.equal(report.sample, 2);
  assert.equal(report.brierScore, ((1 - a!) ** 2 + b! ** 2) / 2);
  assert.equal(report.logLoss, (-Math.log(a!) - Math.log1p(-b!)) / 2);
  assert.equal(
    report.calibrationBins.reduce((sum, bin) => sum + bin.count, 0),
    2,
  );
  assert.equal(report.baselineBrierScore, 0.25);
  assert.equal(report.review, "illustration-only");
  assert.equal(report.certified, false);
});

test("private fields, duplicate matches and unsupported terminal states fail closed", () => {
  for (const rows of [
    [],
    [sample[0], sample[0]],
    [{ ...sample[0], wickets: 10 }],
    [{ ...sample[0], runs: 150 }],
    [{ ...sample[0], battingWon: "unknown" }],
    [{ ...sample[0], playerName: "Private fixture" }],
    [{ ...sample[0], matchKey: "unredacted-id" }],
    [{ ...sample[0], revisedTarget: true }],
  ]) {
    assert.throws(() => evaluateWinModel({ ...dataset, rows }));
  }
});

test("a larger reviewed sample cannot certify its own provenance or calibration", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({
    ...sample[i % 2]!,
    matchKey: i.toString(16).padStart(32, "0"),
  }));
  const report = evaluateWinModel({ ...dataset, datasetKind: "reviewed-aggregate", rows });
  assert.equal(report.review, "requires-independent-review");
  assert.equal(report.certified, false);
});
