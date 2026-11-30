import type { DomainStatus } from "./club-domain-records.ts";

export type StaffDomainFilter = "all" | "review" | DomainStatus;

export interface StaffDomainSummaryRow {
  id: string;
  hostname: string;
  organisation_name: string;
  kind: string;
  status: string;
  plan_allowed: boolean;
  site_published: boolean;
}

export function domainNeedsReview(row: StaffDomainSummaryRow): boolean {
  return (
    row.status === "requested" ||
    row.status === "setting_up" ||
    (row.status === "live" && (!row.plan_allowed || !row.site_published))
  );
}

export function staffDomainSummary(rows: readonly StaffDomainSummaryRow[]) {
  return {
    loaded: rows.length,
    review: rows.filter(domainNeedsReview).length,
    live: rows.filter((row) => row.status === "live").length,
    blocked: rows.filter((row) => !row.plan_allowed || !row.site_published).length,
  };
}

export function filterStaffDomains<T extends StaffDomainSummaryRow>(
  rows: readonly T[],
  search: string,
  status: StaffDomainFilter,
): T[] {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (status === "review" ? !domainNeedsReview(row) : status !== "all" && row.status !== status)
      return false;
    const label = `${row.hostname} ${row.organisation_name}`.toLowerCase();
    return terms.every((term) => label.includes(term));
  });
}

/** Staff still must independently verify hosting and DNS; this is only a local prerequisite. */
export function domainLiveProblem(row: StaffDomainSummaryRow): string | null {
  if (!row.plan_allowed) return "The organisation does not have an eligible recorded plan.";
  if (!row.site_published) return "Publish the club site before marking its address live.";
  return null;
}

export interface StaffDomainPatch {
  status: DomainStatus;
  aTarget: string;
  records: string;
  note: string;
}

export function domainPatchMatches(
  row: {
    id: string;
    status: string;
    dns_a_target: string | null;
    dns_txt_value: string | null;
    staff_note: string | null;
  },
  id: string,
  patch: StaffDomainPatch,
): boolean {
  const clean = (value: string | null) => (value ?? "").trim().replace(/\r\n/g, "\n");
  return (
    row.id === id &&
    row.status === patch.status &&
    clean(row.dns_a_target) === clean(patch.aTarget) &&
    clean(row.dns_txt_value) === clean(patch.records) &&
    clean(row.staff_note) === clean(patch.note)
  );
}

/** An unavailable, invalid or duplicate register must never become a confirmed empty register. */
export function verifyStaffDomainRows<T extends StaffDomainSummaryRow>(value: T[] | null): T[] {
  if (!Array.isArray(value)) throw new Error("Domain register unavailable.");
  const seen = new Set<string>();
  for (const row of value) {
    if (
      !row ||
      typeof row.id !== "string" ||
      !row.id.trim() ||
      seen.has(row.id) ||
      typeof row.hostname !== "string" ||
      !row.hostname.trim() ||
      typeof row.organisation_name !== "string" ||
      !["own", "criclume"].includes(row.kind) ||
      !["requested", "setting_up", "live", "paused", "declined"].includes(row.status) ||
      typeof row.plan_allowed !== "boolean" ||
      typeof row.site_published !== "boolean"
    )
      throw new Error("Domain register contains invalid or duplicate records.");
    seen.add(row.id);
  }
  return value;
}
