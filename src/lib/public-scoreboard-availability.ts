type PublicRecord = Record<string, unknown>;
function record(value: unknown): value is PublicRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function team(value: unknown): boolean {
  return (
    record(value) &&
    typeof value["id"] === "string" &&
    typeof value["name"] === "string" &&
    typeof value["shortName"] === "string"
  );
}

/** A fresh public RPC response is required. Never keep an old board on a failed check. */
export function publicScoreboardAvailability(
  value: unknown,
  requestFailed: boolean,
  online: boolean,
): "published" | "unavailable" | "offline" | "unverified" {
  if (!online) return "offline";
  if (requestFailed) return "unverified";
  if (value === null || value === undefined) return "unavailable";
  if (
    !record(value) ||
    typeof value["matchId"] !== "string" ||
    typeof value["status"] !== "string" ||
    typeof value["updatedAt"] !== "string" ||
    !Number.isFinite(Date.parse(value["updatedAt"])) ||
    !team(value["homeTeam"]) ||
    !team(value["awayTeam"]) ||
    !record(value["liveState"])
  )
    return "unverified";
  return "published";
}
