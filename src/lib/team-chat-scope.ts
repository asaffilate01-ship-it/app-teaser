export const teamMessageLimit = 100;

export function messageChannelMatches(message: { team_id: string | null }, channel: string) {
  return message.team_id === (channel === "club" ? null : channel);
}

export function visibleMessageReads<T extends { message_id: string; user_id: string }>(
  rows: readonly T[],
  messageIds: readonly string[],
): T[] {
  const allowed = new Set(messageIds);
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = JSON.stringify([row.message_id, row.user_id]);
    if (!allowed.has(row.message_id) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function unreadMessageIds(
  messages: readonly { id: string; author_id: string }[],
  reads: readonly { message_id: string; user_id: string }[],
  userId: string,
): string[] {
  if (!userId) return [];
  const read = new Set(
    reads.filter((row) => row.user_id === userId).map((row) => row.message_id),
  );
  return messages
    .filter((message) => message.author_id !== userId && !read.has(message.id))
    .map((message) => message.id);
}
