import type { PlatformDashboardData } from "@/lib/platform-cloud";
import { regions } from "@/lib/pricing";

export const currencies = [...new Set(regions.map((region) => region.currency))];

export function nameOfPlayer(club: PlatformDashboardData, id: string | null | undefined): string {
  return club.players.find((player) => player.id === id)?.name ?? "Player";
}

export function nameOfMember(
  club: PlatformDashboardData,
  userId: string | null | undefined,
): string {
  return club.members.find((member) => member.userId === userId)?.displayName ?? "Club member";
}

export function when(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function day(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** datetime-local value → ISO string (local time), or null. */
export function fromLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function upcoming<T extends { starts_at: string; cancelled_at?: string | null }>(
  rows: T[],
  hoursBack = 6,
): T[] {
  const cutoff = Date.now() - hoursBack * 3_600_000;
  return rows.filter((row) => new Date(row.starts_at).getTime() >= cutoff && !row.cancelled_at);
}
