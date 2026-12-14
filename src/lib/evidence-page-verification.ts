/** Verify a single inclusive page against the exact visible count, including its sentinel. */
export function verifyEvidencePage<T extends { id: string }>(
  rows: T[] | null,
  count: number | null,
  from: number,
  pageSize: number,
) {
  if (
    !Array.isArray(rows) ||
    count === null ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(from) ||
    from < 0 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    rows.length !== Math.max(0, Math.min(count - from, pageSize + 1))
  )
    throw new Error("Evidence page could not be verified. Refresh the library.");
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id.trim() || ids.has(row.id))
      throw new Error("Duplicate or invalid evidence record. Refresh the library.");
    ids.add(row.id);
  }
  const files = rows.slice(0, pageSize);
  return {
    files,
    total: count,
    first: files.length ? from + 1 : 0,
    last: files.length ? from + files.length : 0,
    hasMore: rows.length > pageSize,
  };
}
