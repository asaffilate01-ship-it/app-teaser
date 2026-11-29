/** A director connection belongs to exactly one attempt for one paired device. */
export function createDirectorConnections<T extends { close: () => void }>() {
  type Attempt = { session: T | null };
  const entries = new Map<string, Attempt>();
  const current = (id: string, attempt: Attempt) => entries.get(id) === attempt;
  const remove = (id: string) => {
    const attempt = entries.get(id);
    entries.delete(id);
    attempt?.session?.close();
  };
  return {
    begin(id: string): Attempt | null {
      if (entries.has(id)) return null;
      const attempt: Attempt = { session: null };
      entries.set(id, attempt);
      return attempt;
    },
    current,
    attach(id: string, attempt: Attempt, session: T): boolean {
      if (!current(id, attempt)) {
        session.close();
        return false;
      }
      attempt.session = session;
      return true;
    },
    get(id: string): T | undefined {
      return entries.get(id)?.session ?? undefined;
    },
    fail(id: string, attempt: Attempt): boolean {
      if (!current(id, attempt)) return false;
      remove(id);
      return true;
    },
    remove,
    retain(ids: readonly string[]) {
      const allowed = new Set(ids);
      for (const id of entries.keys()) if (!allowed.has(id)) remove(id);
    },
    clear() {
      for (const id of entries.keys()) remove(id);
    },
  };
}
