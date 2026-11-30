import { platformSections } from "./navigation.ts";
import type { PlatformRole } from "./platform.ts";
import type { NavigationGroup } from "./workspace-navigation.ts";

export type WorkspaceSection = (typeof platformSections)[number];
type WorkspaceKind = "club" | "league" | "school" | "academy";

const rolePriorities: Record<PlatformRole, readonly WorkspaceSection[]> = {
  owner: ["overview", "office", "competitions", "operations"],
  league_admin: ["overview", "league", "competitions", "leaguedesk"],
  club_admin: ["overview", "office", "players", "competitions"],
  safeguarding_officer: ["overview", "safety", "players", "operations"],
  treasurer: ["overview", "office", "operations", "messages"],
  team_manager: ["overview", "office", "players", "training"],
  scorer: ["overview", "league", "capture", "analysis"],
  coach: ["overview", "training", "players", "analysis"],
  player: ["overview", "training", "office", "messages"],
  viewer: ["overview", "league", "office", "messages"],
};

/** Personalise entry points without granting or withholding any underlying permission. */
export function workspacePriority(
  role: PlatformRole,
  kind: WorkspaceKind,
): readonly WorkspaceSection[] {
  if (role === "owner" || role === "club_admin") {
    if (kind === "league") return rolePriorities.league_admin;
    if (kind === "academy" || kind === "school")
      return ["overview", "academy", "training", "players"];
  }
  return rolePriorities[role] ?? ["overview"];
}

/** Keep every existing destination discoverable and place frequent actions first. */
export function orderWorkspaceItems<T extends readonly [WorkspaceSection, ...unknown[]]>(
  items: readonly T[],
  priority: readonly WorkspaceSection[],
): T[] {
  const order = new Map(priority.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) => (order.get(a[0]) ?? priority.length) - (order.get(b[0]) ?? priority.length),
  );
}

export const workspaceGroups: readonly NavigationGroup<WorkspaceSection>[] = [
  { label: "Match day", sections: ["league", "competitions", "capture"] },
  {
    label: "People & coaching",
    sections: ["academy", "training", "players", "analysis", "intelligence"],
  },
  { label: "Club operations", sections: ["office", "leaguedesk", "messages", "board", "website"] },
  { label: "Governance", sections: ["safety", "operations", "overview"] },
];
