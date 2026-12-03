import {
  collectVerifiedDashboardPages,
  dashboardIdBatchSize,
  dashboardMaxPages,
  dashboardPageSize,
} from "./dashboard-load.ts";

type ScopedRow = { id: string; organisation_id: string };
type Page<T> = {
  data: T[] | null;
  error: { message: string } | null;
  count: number | null;
};
type PageLoader<T> = (from: number, to: number) => PromiseLike<Page<T>>;

/** Never treat a missing or truncated response as a complete match-day roster. */
export async function verifiedOfficeRows<T extends ScopedRow>(
  organisationId: string,
  load: PageLoader<T>,
): Promise<T[]> {
  const rows = await collectVerifiedDashboardPages(load);
  if (rows.some((row) => row.organisation_id !== organisationId))
    throw new Error("Club office records do not match the current workspace.");
  return rows;
}

/** Limit REST filters and verify that related rows belong to the requested parents. */
export async function verifiedOfficeRelatedRows<T extends ScopedRow>(
  organisationId: string,
  parentIds: readonly string[],
  parentOf: (row: T) => string,
  load: (ids: string[], from: number, to: number) => PromiseLike<Page<T>>,
): Promise<T[]> {
  const ids = [...new Set(parentIds.filter(Boolean))];
  const seen = new Set<string>();
  const result: T[] = [];
  const maxRows = dashboardMaxPages * dashboardPageSize;
  for (let offset = 0; offset < ids.length; offset += dashboardIdBatchSize) {
    const batch = ids.slice(offset, offset + dashboardIdBatchSize);
    const parents = new Set(batch);
    const rows = await verifiedOfficeRows(organisationId, (from, to) => load(batch, from, to));
    for (const row of rows) {
      if (!parents.has(parentOf(row)) || seen.has(row.id))
        throw new Error("Related club office records could not be verified.");
      seen.add(row.id);
      result.push(row);
    }
    if (result.length > maxRows)
      throw new Error("Match-day records exceed the safety limit. Request a scoped review.");
  }
  return result;
}
