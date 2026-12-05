import type { GuardianLink } from "./club-office-cloud.ts";
import { guardianLinkIssue } from "./guardian-links.ts";
import { can } from "./platform.ts";
import type { DemoRole } from "./demo-commerce.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";
import type { DemoTravel } from "./demo-travel.ts";

export function demoIsJunior(workspace: DemoWorkspace, playerId: string): boolean {
  return workspace.teams.some((team) =>
    team.players.some((player) => player.id === playerId && player.isJunior === true),
  );
}

/** The adult player's own identity is fixed; family access is derived from current links. */
export function demoLinkedPlayers(workspace: DemoWorkspace, role: DemoRole): string[] {
  if (role !== "player" && role !== "viewer") return [];
  const candidates = new Set([
    ...(role === "player" ? ["team-1-player-1"] : []),
    ...workspace.travel.guardians
      .filter((row) => row.organisation_id === workspace.id && row.user_id === "practice-" + role)
      .map((row) => row.player_id),
  ]);
  return workspace.teams
    .flatMap((team) => team.players)
    .filter((player) => candidates.has(player.id))
    .map((player) => player.id);
}

export function isFamilyPersona(role: DemoRole) {
  return role === "viewer" || role === "player";
}

/** Practice family personas have existing active synthetic accounts; no identity verification is simulated as real. */
export function applyDemoFamily(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoTravel | null {
  const { role, action, target, value, other } = command;
  if (role === "supplier" || !can(role, "guardians.manage")) return null;
  const travel = workspace.travel;
  if (action === "family:link") {
    if (travel.guardians.length >= 100 || !["practice-player", "practice-viewer"].includes(value))
      return null;
    const issue = guardianLinkIssue({
      playerId: workspace.teams.some((team) => team.players.some((player) => player.id === target))
        ? target
        : "",
      memberId: value,
      memberStatus: "active",
      relationship: other,
      existing: travel.guardians.some(
        (row) =>
          row.organisation_id === workspace.id && row.player_id === target && row.user_id === value,
      ),
    });
    if (issue || (value === "practice-player" && target === "team-1-player-1")) return null;
    const row: GuardianLink = {
      id: "family-link-" + sequence,
      organisation_id: workspace.id,
      player_id: target,
      user_id: value,
      relationship: other,
      added_by: "practice-" + role,
      created_at: "2026-01-01T00:00:00.000Z",
    };
    return { ...travel, guardians: [...travel.guardians, row] };
  }
  if (action !== "family:unlink") return null;
  const row = travel.guardians.find(
    (item) => item.id === target && item.organisation_id === workspace.id,
  );
  if (!row) return null;
  return {
    ...travel,
    guardians: travel.guardians.filter((item) => item.id !== row.id),
    // A revoked guardian's active junior ride consent cannot continue authorising travel.
    bookings: travel.bookings.map((booking) =>
      booking.organisation_id === workspace.id &&
      booking.player_id === row.player_id &&
      booking.booked_by === row.user_id &&
      booking.guardian_consent &&
      ["requested", "confirmed"].includes(booking.status)
        ? { ...booking, status: "cancelled" }
        : booking,
    ),
  };
}
