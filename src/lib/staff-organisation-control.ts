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
