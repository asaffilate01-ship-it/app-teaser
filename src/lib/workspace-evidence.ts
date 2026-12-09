import { can, type PlatformRole } from "./platform.ts";
import type { WorkspaceSection } from "./workspace-priority.ts";

export function workspaceConnectionStatus(input: {
  online: boolean | null;
  hasData: boolean;
  loading: boolean;
  refreshing: boolean;
  error: boolean;
}): { label: string; detail: string | null } {
  if (input.online === false)
    return {
      label: "Device offline",
      detail: input.hasData
        ? "Showing the last loaded records. Changes from other devices may not be visible."
        : "Reconnect to load this workspace.",
    };
  if (input.error)
    return {
      label: input.hasData ? "Last loaded records" : "Connection unavailable",
      detail: "The last request did not succeed. Retry before relying on current records.",
    };
  if (input.refreshing || input.loading)
    return { label: input.hasData ? "Refreshing records" : "Loading records", detail: null };
  if (input.hasData) return { label: "Records loaded", detail: null };
  return { label: "Awaiting records", detail: null };
}

interface WorkspaceEvidence {
  matches: readonly {
    status: string;
    cameraRooms: readonly { status: string; devices: readonly unknown[] }[];
  }[];
  fixtures: readonly unknown[];
  players: readonly unknown[];
  aiCounts: { reviewRequired: number };
  videoCounts: { retentionDue: number };
}

/** Summaries are scoped to the loaded records and existing permissions, not new queries. */
export function workspaceTaskEvidence(
  role: PlatformRole,
  section: WorkspaceSection,
  data: WorkspaceEvidence,
): string | null {
  if (section === "league" && can(role, "match.view_private")) {
    const live = data.matches.filter(
      (match) => match.status === "live" || match.status === "innings_break",
    ).length;
    const scheduled = data.matches.filter((match) => match.status === "scheduled").length;
    return `${live} in progress · ${scheduled} scheduled`;
  }
  if (section === "competitions" && can(role, "fixtures.manage"))
    return `${data.fixtures.length} loaded fixtures`;
  if (section === "capture" && can(role, "video.capture")) {
    const rooms = data.matches
      .flatMap((match) => match.cameraRooms)
      .filter((room) => room.status === "open");
    return `${rooms.length} open rooms · ${rooms.reduce((n, room) => n + room.devices.length, 0)} registered devices`;
  }
  if (section === "players" && can(role, "player.manage"))
    return `${data.players.length} visible player records`;
  if (section === "analysis" && can(role, "video.review"))
    return `${data.aiCounts.reviewRequired} jobs marked for review`;
  if (section === "safety" && can(role, "safeguarding.manage"))
    return `${data.videoCounts.retentionDue} media records with retention due within 7 days or overdue`;
  return null;
}
