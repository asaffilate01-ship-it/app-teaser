export type TrainingSessionFilter = "all" | "upcoming" | "past" | "cancelled";

interface SessionSummary {
  id: string;
  team_id: string | null;
  title: string;
  starts_at: string;
  location: string | null;
  focus: string | null;
  cancelled_at: string | null;
}

export function trainingSessionStatus(session: SessionSummary, now: number) {
  if (session.cancelled_at) return "cancelled";
  const start = Date.parse(session.starts_at);
  if (!Number.isFinite(start) || !Number.isFinite(now)) return "unknown";
  return start >= now ? "upcoming" : "past";
}

/** Do not count an unknown browser clock or invalid dates as past/upcoming. */
export function trainingScheduleCounts(sessions: readonly SessionSummary[], now: number | null) {
  const counts = { upcoming: 0, past: 0, cancelled: 0, unknown: 0 };
  for (const session of sessions) {
    counts[trainingSessionStatus(session, now ?? NaN)] += 1;
  }
  return counts;
}

export function filterTrainingSessions<T extends SessionSummary>(
  sessions: readonly T[],
  teams: readonly { id: string; name: string }[],
  search: string,
  teamId: string,
  status: TrainingSessionFilter,
  now: number,
): T[] {
  const names = new Map(teams.map((team) => [team.id, team.name]));
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return sessions
    .filter((session) => {
      if (teamId === "whole-club" && session.team_id !== null) return false;
      if (teamId !== "all" && teamId !== "whole-club" && session.team_id !== teamId) return false;
      if (status !== "all" && trainingSessionStatus(session, now) !== status) return false;
      const label = [
        session.title,
        session.location,
        session.focus,
        session.team_id ? names.get(session.team_id) : "Whole club",
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => label.includes(term));
    })
    .sort((a, b) => {
      const aUpcoming = trainingSessionStatus(a, now) === "upcoming";
      const bUpcoming = trainingSessionStatus(b, now) === "upcoming";
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      const left = Date.parse(a.starts_at);
      const right = Date.parse(b.starts_at);
      if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : a.id.localeCompare(b.id);
      if (!Number.isFinite(right)) return -1;
      return (aUpcoming ? left - right : right - left) || a.id.localeCompare(b.id);
    });
}

/** A missing team is not equivalent to a whole-club session. */
export function trainingSquad<P extends { id: string }>(
  players: readonly P[],
  teams: readonly { id: string; playerIds: string[]; external?: boolean }[],
  teamId: string | null,
): P[] | null {
  if (teamId === null) return [...players];
  const team = teams.find((item) => item.id === teamId && !item.external);
  if (!team) return null;
  const ids = new Set(team.playerIds);
  return players.filter((player) => ids.has(player.id));
}

export function recordedAttendance(
  rows: readonly { session_id: string; status: string }[],
  sessions: readonly { id: string; cancelled_at: string | null; starts_at: string }[],
  now: number,
): string[] {
  const eligible = new Set(
    sessions
      .filter((session) => {
        const start = Date.parse(session.starts_at);
        return !session.cancelled_at && Number.isFinite(start) && start <= now;
      })
      .map((session) => session.id),
  );
  return rows
    .filter(
      (row) =>
        eligible.has(row.session_id) &&
        ["present", "late", "absent", "excused"].includes(row.status),
    )
    .map((row) => row.status);
}
