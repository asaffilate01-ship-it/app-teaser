import {
  groundPageIds,
  maxPageSeconds,
  minPageSeconds,
  type GroundScreenSettings,
  type GroundPageId,
} from "./ground-board.ts";

export interface RecordedGroundControl extends GroundScreenSettings {
  replayDeliveryId: string | null;
  replayRequestedAt: string | null;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Ground screen record is invalid.");
  return value as Record<string, unknown>;
}

function page(value: unknown): value is GroundPageId {
  return groundPageIds.some((id) => id === value);
}

/** Unlike the public display's defaults, an operator's receipt must be exact. */
export function readRecordedGroundControl(value: unknown): RecordedGroundControl {
  const row = object(value);
  const mode = row["mode"];
  const pages = row["pages"];
  const seconds = row["interval_seconds"];
  const manualPage = row["manual_page"];
  const replays = row["replays"];
  const showNames = row["show_names"];
  const replayDeliveryId = row["replay_delivery_id"];
  const replayRequestedAt = row["replay_requested_at"];
  if (
    (mode !== "auto" && mode !== "manual") ||
    !Array.isArray(pages) ||
    pages.length === 0 ||
    !pages.every(page) ||
    new Set(pages).size !== pages.length ||
    typeof seconds !== "number" ||
    !Number.isSafeInteger(seconds) ||
    seconds < minPageSeconds ||
    seconds > maxPageSeconds ||
    !page(manualPage) ||
    (replays !== "off" && replays !== "manual" && replays !== "auto") ||
    typeof showNames !== "boolean" ||
    (replayDeliveryId !== null && typeof replayDeliveryId !== "string") ||
    (replayRequestedAt !== null &&
      (typeof replayRequestedAt !== "string" || !Number.isFinite(Date.parse(replayRequestedAt))))
  )
    throw new Error("Ground screen settings could not be verified.");
  return {
    mode,
    pages: groundPageIds.filter((id) => pages.includes(id)),
    intervalSeconds: seconds,
    manualPage,
    replays,
    showNames,
    replayDeliveryId,
    replayRequestedAt,
  };
}

export function groundSettingsMatch(
  actual: GroundScreenSettings | null,
  expected: GroundScreenSettings,
): boolean {
  return Boolean(
    actual &&
      actual.mode === expected.mode &&
      actual.intervalSeconds === expected.intervalSeconds &&
      actual.manualPage === expected.manualPage &&
      actual.replays === expected.replays &&
      actual.showNames === expected.showNames &&
      actual.pages.length === expected.pages.length &&
      expected.pages.every((id) => actual.pages.includes(id)),
  );
}

/** A replay request is recorded, not proof that the remote screen played the video. */
export function groundReplayConfirmed(
  before: RecordedGroundControl | null,
  after: RecordedGroundControl | null,
  deliveryId: string,
): boolean {
  return Boolean(
    after &&
      after.replays !== "off" &&
      after.replayDeliveryId === deliveryId &&
      after.replayRequestedAt &&
      (!before?.replayRequestedAt ||
        Date.parse(after.replayRequestedAt) > Date.parse(before.replayRequestedAt)),
  );
}

export interface ReplayCandidateRecord {
  id: string;
  sequence: number;
  over_number: number;
  ball_in_over: number;
  occurred_at: string;
  wicket: boolean;
  batter_runs: number;
}

export function readReplayCandidates(value: unknown): ReplayCandidateRecord[] {
  if (!Array.isArray(value)) throw new Error("Replay candidate register unavailable.");
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    const row = object(item);
    const id = row["id"];
    const sequence = row["sequence"];
    const over = row["over_number"];
    const ball = row["ball_in_over"];
    const at = row["occurred_at"];
    const wicket = row["wicket"];
    const runs = row["batter_runs"];
    if (
      typeof id !== "string" ||
      !id.trim() ||
      ids.has(id) ||
      typeof sequence !== "number" ||
      !Number.isSafeInteger(sequence) ||
      sequence < 0 ||
      typeof over !== "number" ||
      !Number.isSafeInteger(over) ||
      over < 0 ||
      typeof ball !== "number" ||
      !Number.isSafeInteger(ball) ||
      ball < 0 ||
      typeof at !== "string" ||
      !Number.isFinite(Date.parse(at)) ||
      typeof wicket !== "boolean" ||
      typeof runs !== "number" ||
      !Number.isSafeInteger(runs) ||
      runs < 0 ||
      (!wicket && runs !== 4 && runs !== 6)
    )
      throw new Error("Replay candidate record is invalid or duplicated.");
    ids.add(id);
    return {
      id,
      sequence,
      over_number: over,
      ball_in_over: ball,
      occurred_at: at,
      wicket,
      batter_runs: runs,
    };
  });
}
