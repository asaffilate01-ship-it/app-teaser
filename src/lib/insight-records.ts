import { allFieldZones, type FieldZone } from "./field-positions.ts";
import type { DismissalType } from "./cricket.ts";
import { grossBallTotal, type InsightBall, type InsightInningsData } from "./match-insights.ts";
import { InsightProgressError } from "./insight-progress.ts";

const dismissals = new Set<string>([
  "bowled",
  "caught",
  "lbw",
  "stumped",
  "run-out",
  "hit-wicket",
  "obstructing-the-field",
]);

function invalid(): never {
  throw new InsightProgressError(
    "Stored match records are invalid or incomplete. Refresh the analysis.",
  );
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}

function identifier(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return invalid();
  return value;
}

function integer(value: unknown, minimum = 0, maximum = Number.MAX_SAFE_INTEGER): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  )
    return invalid();
  return value;
}

/** Existing scoring SQL accepts omitted extras and integer strings, but not arbitrary coercion. */
function extra(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "string" && /^\d+$/.test(value)) return integer(Number(value));
  return integer(value);
}

/** Normalized delivery rows contain gross runs; they do not prove a pairs wicket deduction. */
export function readInsightDelivery(value: unknown): {
  inningsId: string;
  sequence: number;
  ball: InsightBall;
} {
  const row = record(value);
  const extras = record(row["extras"]);
  const strikerId = identifier(row["striker_id"]);
  const nonStrikerId = identifier(row["non_striker_id"]);
  const bowlerId = identifier(row["bowler_id"]);
  const legal = row["legal_ball"];
  const wicket = row["wicket"];
  if (typeof legal !== "boolean" || typeof wicket !== "boolean") return invalid();
  const dismissal = row["dismissal"] == null ? null : record(row["dismissal"]);
  if (wicket !== Boolean(dismissal)) return invalid();
  const type = dismissal?.["type"];
  if (dismissal && (typeof type !== "string" || !dismissals.has(type))) return invalid();
  const dismissedId = dismissal ? identifier(dismissal["batterId"]) : undefined;
  if (dismissedId && dismissedId !== strikerId && dismissedId !== nonStrikerId) return invalid();
  const zone = row["fielding_zone"];
  const fieldZone =
    typeof zone === "string" && allFieldZones.includes(zone as FieldZone)
      ? (zone as FieldZone)
      : "Not recorded";
  const ball: InsightBall = {
    over: integer(row["over_number"], 0, 10_000),
    legal,
    batterRuns: integer(row["batter_runs"]),
    wide: extra(extras["wide"]),
    noBall: extra(extras["noBall"]),
    bye: extra(extras["bye"]),
    legBye: extra(extras["legBye"]),
    penalty: extra(extras["penalty"]),
    strikerId,
    nonStrikerId,
    bowlerId,
    dismissedId,
    fieldZone,
    dismissalType: dismissal ? (type as DismissalType) : null,
  };
  // Match the scoring engine: wides and no-balls never count as legal deliveries.
  if (ball.legal !== (ball.wide === 0 && ball.noBall === 0)) return invalid();
  if (grossBallTotal(ball) !== integer(row["total_runs"])) return invalid();
  return {
    inningsId: identifier(row["innings_id"]),
    sequence: integer(row["sequence"], 1),
    ball,
  };
}

/** Compare each normalized innings to the gross delivery ledger, never inventing a deduction. */
export function readInsightInnings(
  value: unknown,
  balls: InsightBall[],
  home: string,
  away: string,
): InsightInningsData {
  const row = record(value);
  const battingTeamId = identifier(row["batting_team_id"]);
  const bowlingTeamId = identifier(row["bowling_team_id"]);
  if (
    !home ||
    !away ||
    home === away ||
    battingTeamId === bowlingTeamId ||
    ![home, away].includes(battingTeamId) ||
    ![home, away].includes(bowlingTeamId)
  )
    return invalid();
  const gross = balls.reduce((sum, ball) => sum + grossBallTotal(ball), 0);
  const legal = balls.filter((ball) => ball.legal).length;
  const wickets = balls.filter((ball) => ball.dismissalType !== null).length;
  if (
    gross !== integer(row["runs"]) ||
    legal !== integer(row["legal_balls"]) ||
    wickets !== integer(row["wickets"])
  )
    return invalid();
  return {
    id: identifier(row["id"]),
    number: integer(row["innings_number"], 1),
    battingTeamId,
    bowlingTeamId,
    target: row["target"] == null ? null : integer(row["target"], -Number.MAX_SAFE_INTEGER),
    balls,
  };
}

export interface InsightMatchRevision {
  id: string;
  updatedAt: string;
  home: string;
  away: string;
  status: string;
  state: Record<string, unknown>;
}

export function readInsightMatchRevision(value: unknown, matchId: string): InsightMatchRevision {
  const row = record(value);
  const id = identifier(row["id"]);
  const updatedAt = identifier(row["updated_at"]);
  const home = identifier(row["home_team_id"]);
  const away = identifier(row["away_team_id"]);
  if (id !== matchId || home === away || !Number.isFinite(Date.parse(updatedAt))) return invalid();
  return {
    id,
    updatedAt,
    home,
    away,
    status: identifier(row["status"]),
    state: row["live_state"] == null ? {} : record(row["live_state"]),
  };
}

/** JSON object key order is not meaningful; array order remains significant. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const fields = value as Record<string, unknown>;
    return `{${Object.keys(fields)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(fields[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

/** A changed match revision during non-transactional reads requires a refresh. */
export function verifyInsightRevision(before: InsightMatchRevision, after: InsightMatchRevision) {
  if (
    before.id !== after.id ||
    before.updatedAt !== after.updatedAt ||
    before.home !== after.home ||
    before.away !== after.away ||
    before.status !== after.status ||
    canonicalJson(before.state) !== canonicalJson(after.state)
  )
    throw new InsightProgressError(
      "The match changed while analysis was loading. Refresh to retry.",
    );
}
