/** Bound scorecard requests and disclose coverage instead of silently truncating a season. */
export const leagueScorecardLimit = 120;
export const leagueScorecardBatchSize = 6;

type ScorecardSource = {
  id: string;
  status: string;
  updatedAt: string;
};

export function leagueScorecardPlan(matches: readonly ScorecardSource[]) {
  const eligible = matches.filter((match) =>
    ["live", "innings_break", "completed"].includes(match.status),
  );
  const ordered = [...eligible].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
  const seen = new Set<string>();
  const unique = ordered.filter((match) => {
    if (seen.has(match.id)) return false;
    seen.add(match.id);
    return true;
  });
  const selected = unique.slice(0, leagueScorecardLimit);
  return {
    total: unique.length,
    omitted: unique.length - selected.length,
    key: JSON.stringify(selected.map((match) => [match.id, match.updatedAt, match.status])),
  };
}

/** At most six requests in flight, with cancellation between batches. */
export async function loadLeagueScorecards<T>(
  ids: readonly string[],
  load: (id: string) => Promise<T>,
  active: () => boolean,
): Promise<{ loaded: T[]; failed: number }> {
  const loaded: T[] = [];
  let failed = 0;
  for (let offset = 0; offset < ids.length; offset += leagueScorecardBatchSize) {
    if (!active()) break;
    const results = await Promise.allSettled(
      ids.slice(offset, offset + leagueScorecardBatchSize).map((id) => load(id)),
    );
    if (!active()) break;
    for (const result of results) {
      if (result.status === "fulfilled") loaded.push(result.value);
      else failed += 1;
    }
  }
  return { loaded, failed };
}
