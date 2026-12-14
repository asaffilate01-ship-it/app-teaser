/** Reject an ambiguous list rather than choosing the first duplicate record. */
export function uniqueComparisonOptions<T extends { id: string }>(
  items: readonly T[],
): readonly T[] | null {
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item.id !== "string" || !item.id.trim() || seen.has(item.id)) return null;
    seen.add(item.id);
  }
  return items;
}

/** Match-length context, not the number of overs actually played. */
export function comparisonOversLabel(state: Record<string, unknown>): string {
  const settings = state["settings"];
  const overs =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, unknown>)["oversPerInnings"]
      : undefined;
  return typeof overs === "number" && Number.isSafeInteger(overs) && overs > 0
    ? `${overs} scheduled overs per innings`
    : "Scheduled overs unavailable";
}
