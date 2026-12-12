import assert from "node:assert/strict";
import test from "node:test";
import { evaluateManagedBackup } from "../src/lib/backup-evidence.ts";

const now = Date.parse("2026-12-12T12:00:00Z");
const backup = (hours: number, status = "COMPLETED") => ({
  status,
  inserted_at: new Date(now - hours * 60 * 60_000).toISOString(),
});

test("selects the latest recent completed backup, not pending or future rows", () => {
  const report = evaluateManagedBackup(
    { pitr_enabled: false, backups: [backup(20), backup(-1), backup(1, "PENDING"), backup(3)] },
    now,
  );
  assert.deepEqual(report, {
    ok: true,
    kind: "completed",
    latestAt: backup(3).inserted_at,
  });
});

test("PITR requires a recent, ordered recoverable range, not just an enabled flag", () => {
  const latest = now / 1000 - 60;
  const data = {
    earliest_physical_backup_date_unix: latest - 3600,
    latest_physical_backup_date_unix: latest,
  };
  assert.equal(
    evaluateManagedBackup({ pitr_enabled: true, backups: [], physical_backup_data: data }, now).ok,
    true,
  );
  for (const physical_backup_data of [
    {},
    { ...data, latest_physical_backup_date_unix: latest + 120 },
    { ...data, latest_physical_backup_date_unix: latest - 48 * 3600 },
    { ...data, earliest_physical_backup_date_unix: latest + 1 },
  ]) {
    assert.equal(
      evaluateManagedBackup({ pitr_enabled: true, backups: [], physical_backup_data }, now).ok,
      false,
    );
  }
  assert.equal(evaluateManagedBackup({ pitr_enabled: true, backups: [backup(1)] }, now).ok, true);
});

test("fails closed on invalid provider data, clocks and stale or timezone-free dates", () => {
  for (const value of [
    null,
    {},
    { pitr_enabled: "true", backups: [] },
    { pitr_enabled: false, backups: [backup(37)] },
    { pitr_enabled: false, backups: [backup(-1)] },
    { pitr_enabled: false, backups: [{ status: "COMPLETED", inserted_at: "2026-12-12T11:00:00" }] },
  ]) {
    assert.equal(evaluateManagedBackup(value, now).ok, false);
  }
  assert.equal(evaluateManagedBackup({ pitr_enabled: false, backups: [backup(36)] }, now).ok, true);
  assert.equal(evaluateManagedBackup({ pitr_enabled: false, backups: [backup(1)] }, NaN).ok, false);
});
