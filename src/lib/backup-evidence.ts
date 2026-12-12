/** Provider-reported evidence only; never certifies a restoration or Storage backup. */
const maxAgeMs = 36 * 60 * 60_000;

type BackupEvidence =
  | { ok: true; kind: "pitr" | "completed"; latestAt: string }
  | { ok: false; reason: "malformed" | "no-recent-recovery-point" };

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function unixMillis(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value * 1000
    : NaN;
}

export function evaluateManagedBackup(value: unknown, nowMs: number): BackupEvidence {
  if (!record(value) || !Number.isFinite(nowMs) || nowMs <= 0)
    return { ok: false, reason: "malformed" };

  if (typeof value.pitr_enabled !== "boolean" || !Array.isArray(value.backups))
    return { ok: false, reason: "malformed" };

  const recent = (timestamp: number) =>
    Number.isFinite(timestamp) && timestamp <= nowMs && nowMs - timestamp <= maxAgeMs;

  if (value.pitr_enabled && record(value.physical_backup_data)) {
    const earliest = unixMillis(value.physical_backup_data.earliest_physical_backup_date_unix);
    const latest = unixMillis(value.physical_backup_data.latest_physical_backup_date_unix);
    if (Number.isFinite(earliest) && earliest <= latest && recent(latest))
      return { ok: true, kind: "pitr", latestAt: new Date(latest).toISOString() };
  }

  let latest = -Infinity;
  for (const backup of value.backups) {
    if (!record(backup) || backup.status !== "COMPLETED") continue;
    if (typeof backup.inserted_at !== "string") continue;
    // Require an explicit timezone; runner-local parsing must not affect evidence.
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(backup.inserted_at)) continue;
    const timestamp = Date.parse(backup.inserted_at);
    if (recent(timestamp)) latest = Math.max(latest, timestamp);
  }

  if (recent(latest))
    return { ok: true, kind: "completed", latestAt: new Date(latest).toISOString() };
  return { ok: false, reason: "no-recent-recovery-point" };
}
