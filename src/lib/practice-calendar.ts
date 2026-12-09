/** Undated seed fixtures share one deterministic morning anchor for the current practice day. */
export function practiceCalendarAnchor(now: number): number {
  if (!Number.isFinite(now)) throw new Error("Practice calendar needs a valid date.");
  const date = new Date(now);
  date.setUTCHours(10, 0, 0, 0);
  return date.getTime();
}

/** A stale command must match both the active journal object and the latest role generation. */
export function practiceScopeCurrent(
  current: unknown,
  rendered: unknown,
  latestGeneration: number,
  renderedGeneration: number,
): boolean {
  return current === rendered && latestGeneration === renderedGeneration;
}
