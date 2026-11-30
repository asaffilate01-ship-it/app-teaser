import type { ClubPlanRow } from "./promo-desk-cloud";

export type StaffPlanFilter = "all" | ClubPlanRow["plan"];
export type StaffKindFilter = "all" | string;

export function filterStaffOrganisations(
  rows: readonly ClubPlanRow[],
  search: string,
  plan: StaffPlanFilter,
  kind: StaffKindFilter,
): ClubPlanRow[] {
  const query = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (plan === "all" || row.plan === plan) &&
      (kind === "all" || row.kind === kind) &&
      (!query || row.organisation_name.toLowerCase().includes(query)),
  );
}

/** These are recorded plan allocations, not verified paid subscriptions. */
export function staffPlanOverview(rows: readonly ClubPlanRow[]) {
  return {
    organisations: rows.length,
    starter: rows.filter((row) => row.plan === "starter").length,
    club: rows.filter((row) => row.plan === "club").length,
    league: rows.filter((row) => row.plan === "league").length,
    video: rows.filter((row) => row.plan !== "starter" && row.video_addon).length,
  };
}

export function staffPlanChange(
  plan: ClubPlanRow["plan"],
  video: boolean,
): { plan: ClubPlanRow["plan"]; video: boolean } {
  return { plan, video: plan !== "starter" && video };
}

/** A malformed or missing RPC response is not evidence of an empty register. */
export function readStaffPlanRows(value: unknown): ClubPlanRow[] {
  if (!Array.isArray(value)) throw new Error("Organisation plan register unavailable.");
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid organisation plan record.");
    const row = item as Record<string, unknown>;
    const id = row["organisation_id"];
    const name = row["organisation_name"];
    const kind = row["kind"];
    const plan = row["plan"];
    const status = row["status"];
    const video = row["video_addon"];
    if (
      typeof id !== "string" ||
      !id.trim() ||
      ids.has(id) ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof kind !== "string" ||
      !kind.trim() ||
      (plan !== "starter" && plan !== "club" && plan !== "league") ||
      typeof status !== "string" ||
      !status.trim() ||
      typeof video !== "boolean"
    )
      throw new Error("Invalid or duplicate organisation plan record.");
    ids.add(id);
    return {
      organisation_id: id,
      organisation_name: name,
      kind,
      plan,
      status,
      video_addon: video,
    };
  });
}

export function confirmedStaffPlan(
  rows: readonly ClubPlanRow[],
  organisationId: string,
  expected: { plan: ClubPlanRow["plan"]; video: boolean },
): boolean {
  const row = rows.find((item) => item.organisation_id === organisationId);
  return Boolean(row && row.plan === expected.plan && row.video_addon === expected.video);
}
