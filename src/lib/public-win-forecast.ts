import { predictWin, type MatchConditions, type Prediction } from "./win-predictor.ts";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Cricket notation is completed overs and legal balls, not a decimal number. */
export function recordedLegalBalls(overs: unknown, ballsPerOver: unknown): number | null {
  if (
    typeof overs !== "string" ||
    typeof ballsPerOver !== "number" ||
    !Number.isSafeInteger(ballsPerOver) ||
    ballsPerOver < 1 ||
    ballsPerOver > 10
  )
    return null;
  const parts = /^(\d{1,4})\.(\d)$/.exec(overs);
  if (!parts) return null;
  const completed = Number(parts[1]);
  const remainder = Number(parts[2]);
  if (remainder >= ballsPerOver) return null;
  return completed * ballsPerOver + remainder;
}

function matchConditions(value: unknown): MatchConditions | undefined | null {
  if (value == null) return undefined;
  const row = record(value);
  const pitch = row["pitch"];
  const outfield = row["outfield"];
  const weather = row["weather"];
  const dew = row["dew"];
  const edge = row["edge"];
  if (
    (pitch !== "batting" && pitch !== "balanced" && pitch !== "bowling") ||
    (outfield !== "fast" && outfield !== "average" && outfield !== "slow") ||
    (weather !== "clear" && weather !== "overcast") ||
    typeof dew !== "boolean" ||
    typeof edge !== "number" ||
    !Number.isFinite(edge) ||
    edge < -2 ||
    edge > 2
  )
    return null;
  return { pitch, outfield, weather, dew, edge };
}

export type PublicForecast = { prediction: Prediction | null; reason: string };

/** Never reconstruct an audience forecast from defaulted or unsupported match metadata. */
export function publicWinForecast(
  value: unknown,
  status: string,
  homeId: string,
  awayId: string,
): PublicForecast {
  const state = record(value);
  const unavailable = (reason: string): PublicForecast => ({ prediction: null, reason });
  if (status !== "live" || state["result"] || record(state["days"])["atStumps"] === true)
    return unavailable("Win estimates are only available during an open live innings.");
  if (state["stoppage"])
    return unavailable("Play is stopped. Wait for an updated live score.");
  if (state["winModelEligible"] !== true || state["superOver"] === true)
    return unavailable(
      "The published format is unsupported or its forecast eligibility is unverified.",
    );
  const settings = record(state["settings"]);
  const ballsPerOver = settings["ballsPerOver"];
  const inningsNumber = state["inningsNumber"];
  const maxWickets = state["maxWickets"];
  const runs = state["runs"];
  const wickets = state["wickets"];
  const legalBalls = recordedLegalBalls(state["overs"], ballsPerOver);
  const oversLimit = state["oversLimit"];
  const battingTeam = state["battingTeamId"];
  const conditions = matchConditions(state["conditions"]);
  const target = state["target"];
  if (
    !homeId ||
    !awayId ||
    homeId === awayId ||
    (battingTeam !== homeId && battingTeam !== awayId) ||
    typeof runs !== "number" ||
    !Number.isSafeInteger(runs) ||
    runs < 0 ||
    typeof wickets !== "number" ||
    !Number.isSafeInteger(wickets) ||
    wickets < 0 ||
    typeof maxWickets !== "number" ||
    !Number.isSafeInteger(maxWickets) ||
    maxWickets < 1 ||
    maxWickets > 10 ||
    wickets > maxWickets ||
    typeof ballsPerOver !== "number" ||
    legalBalls === null ||
    settings["inningsPerSide"] !== 1 ||
    (inningsNumber !== 1 && inningsNumber !== 2) ||
    typeof oversLimit !== "number" ||
    !Number.isFinite(oversLimit) ||
    oversLimit <= 0 ||
    !Number.isSafeInteger(oversLimit * ballsPerOver) ||
    legalBalls > oversLimit * ballsPerOver ||
    conditions === null ||
    (inningsNumber === 2 &&
      (typeof target !== "number" || !Number.isSafeInteger(target) || target <= 0)) ||
    (inningsNumber === 1 && target != null)
  )
    return unavailable("Recorded score or match rules are incomplete or inconsistent.");
  const prediction = predictWin({
    oversPerInnings: oversLimit,
    inningsPerSide: 1,
    ballsPerOver,
    inningsNumber,
    runs,
    wickets,
    legalBalls,
    target: typeof target === "number" ? target : null,
    maxWickets,
    battingIsHome: battingTeam === homeId,
    conditions,
  });
  return prediction
    ? { prediction, reason: "" }
    : unavailable("The conventional win model cannot represent this match state.");
}
