type PanelScope = {
  umpire: { id: string; user_id: string | null; organisation_id: string };
  organisation: { id: string };
};

type AppointmentScope = {
  id: string;
  umpire_id: string;
  organisation_id: string;
  starts_at: string;
  status: string;
};

type AvailabilityScope = { user_id: string; day: string };

/** The authenticated account and panel must match every returned record. */
export function verifyOfficialWorkspace(
  accountId: string,
  panels: readonly PanelScope[],
  appointments: readonly AppointmentScope[],
  availability: readonly AvailabilityScope[],
): void {
  const fail = () => new Error("Official records could not be verified. Refresh the workspace.");
  if (!accountId) throw fail();
  const byPanel = new Map<string, string>();
  for (const { umpire, organisation } of panels) {
    if (
      !umpire?.id ||
      !organisation?.id ||
      umpire.user_id !== accountId ||
      umpire.organisation_id !== organisation.id ||
      byPanel.has(umpire.id)
    )
      throw fail();
    byPanel.set(umpire.id, organisation.id);
  }
  const ids = new Set<string>();
  for (const row of appointments) {
    if (
      !row.id ||
      !row.organisation_id ||
      byPanel.get(row.umpire_id) !== row.organisation_id ||
      ids.has(row.id) ||
      !Number.isFinite(Date.parse(row.starts_at))
    )
      throw fail();
    ids.add(row.id);
  }
  const days = new Set<string>();
  for (const row of availability) {
    if (row.user_id !== accountId || !/^\d{4}-\d{2}-\d{2}$/.test(row.day) || days.has(row.day))
      throw fail();
    days.add(row.day);
  }
}

/** The existing eight-hour start-time heuristic, across all personal panels. */
export function possiblePersonalClashes<
  T extends { id: string; starts_at: string; status: string },
>(rows: readonly T[], now: number): T[] {
  if (!Number.isFinite(now)) throw new Error("Appointment check time is unavailable.");
  const upcoming = rows
    .map((row) => ({ row, at: Date.parse(row.starts_at) }))
    .filter(({ row, at }) => at > now && (row.status === "offered" || row.status === "accepted"))
    .sort((a, b) => a.at - b.at || a.row.id.localeCompare(b.row.id));
  const flagged = new Set<string>();
  for (let index = 1; index < upcoming.length; index++) {
    const before = upcoming[index - 1]!;
    const after = upcoming[index]!;
    if (before.row.id !== after.row.id && after.at - before.at < 8 * 3600_000) {
      flagged.add(before.row.id);
      flagged.add(after.row.id);
    }
  }
  return upcoming.filter(({ row }) => flagged.has(row.id)).map(({ row }) => row);
}
