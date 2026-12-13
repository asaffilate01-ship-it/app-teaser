import { predictWin } from "./win-predictor.ts";

export const evaluationVersion = "criclume.t20-chase-halfway.v1";
export const minimumEvaluationSample = 200;

type Row = {
  matchKey: string;
  runs: number;
  wickets: number;
  target: number;
  battingWon: boolean;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid evaluation object.");
  return value as Record<string, unknown>;
}

function exactKeys(row: Record<string, unknown>, keys: string[]) {
  if (Object.keys(row).sort().join(",") !== [...keys].sort().join(","))
    throw new Error("Unexpected evaluation fields.");
}

function bounded(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

/** A fixed checkpoint prevents counting one long match as many independent examples.
 * The source reviewer must establish provenance, eligibility and separation from training data.
 */
export function evaluateWinModel(value: unknown) {
  const input = object(value);
  exactKeys(input, ["schema", "datasetKind", "rows"]);
  if (
    input["schema"] !== evaluationVersion ||
    (input["datasetKind"] !== "synthetic" && input["datasetKind"] !== "reviewed-aggregate") ||
    !Array.isArray(input["rows"]) ||
    input["rows"].length < 1 ||
    input["rows"].length > 50000
  )
    throw new Error("Invalid evaluation dataset.");

  const seen = new Set<string>();
  const bins = Array.from({ length: 10 }, (_, index) => ({
    lowerPercent: index * 10,
    upperPercent: (index + 1) * 10,
    count: 0,
    probabilitySum: 0,
    wins: 0,
  }));
  let brier = 0;
  let logLoss = 0;
  let wins = 0;
  for (const item of input["rows"]) {
    const record = object(item);
    exactKeys(record, ["matchKey", "runs", "wickets", "target", "battingWon"]);
    if (
      typeof record["matchKey"] !== "string" ||
      !/^[a-f0-9]{32}$/.test(record["matchKey"]) ||
      seen.has(record["matchKey"]) ||
      !bounded(record["runs"], 0, 500) ||
      !bounded(record["wickets"], 0, 9) ||
      !bounded(record["target"], 1, 501) ||
      record["runs"] >= record["target"] ||
      typeof record["battingWon"] !== "boolean"
    )
      throw new Error("Invalid, duplicate or already-decided match row.");
    const row = record as Row;
    seen.add(row.matchKey);
    const prediction = predictWin({
      oversPerInnings: 20,
      inningsPerSide: 1,
      ballsPerOver: 6,
      inningsNumber: 2,
      legalBalls: 60,
      maxWickets: 10,
      runs: row.runs,
      wickets: row.wickets,
      target: row.target,
    });
    if (!prediction || prediction.battingWin <= 0 || prediction.battingWin >= 100)
      throw new Error("Unsupported prediction at the fixed checkpoint.");

    const p = prediction.battingWin / 100;
    const actual = row.battingWon ? 1 : 0;
    brier += (p - actual) ** 2;
    logLoss -= actual ? Math.log(p) : Math.log1p(-p);
    wins += actual;
    const bin = bins[Math.min(9, Math.floor(p * 10))]!;
    bin.count += 1;
    bin.probabilitySum += p;
    bin.wins += actual;
  }
  const sample = seen.size;
  return {
    schema: evaluationVersion,
    datasetKind: input["datasetKind"],
    checkpoint: "T20 chase after 60 legal balls; 10-wicket conventional innings",
    sample,
    battingWins: wins,
    brierScore: brier / sample,
    baselineBrierScore: 0.25,
    logLoss: logLoss / sample,
    baselineLogLoss: Math.log(2),
    calibrationBins: bins.map(({ probabilitySum, wins, ...bin }) => ({
      ...bin,
      meanEstimate: bin.count ? probabilitySum / bin.count : null,
      observedWinRate: bin.count ? wins / bin.count : null,
    })),
    review:
      input["datasetKind"] === "synthetic" || sample < minimumEvaluationSample
        ? "illustration-only"
        : "requires-independent-review",
    certified: false,
  };
}
