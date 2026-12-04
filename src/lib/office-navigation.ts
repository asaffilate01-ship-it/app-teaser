import type { PlatformRole } from "./platform.ts";
import { groupWorkspaceNavigation } from "./workspace-navigation.ts";

export type OfficeSection =
  | "myday"
  | "planning"
  | "events"
  | "selection"
  | "fees"
  | "bookings"
  | "travel"
  | "store"
  | "tickets"
  | "volunteers"
  | "umpires"
  | "reminders"
  | "people"
  | "ads"
  | "access"
  | "activity";

const groups = [
  { label: "Match day", sections: ["myday", "planning", "events", "selection", "travel"] },
  { label: "Club operations", sections: ["bookings", "store", "volunteers", "umpires", "tickets"] },
  { label: "Finance", sections: ["fees", "ads"] },
  { label: "People and governance", sections: ["people", "access", "activity", "reminders"] },
] as const;

const priorities: Partial<Record<PlatformRole, readonly OfficeSection[]>> = {
  player: ["myday", "events", "selection", "travel"],
  viewer: ["myday", "events", "selection", "travel"],
  coach: ["planning", "events", "selection", "travel"],
  team_manager: ["planning", "selection", "events", "travel"],
  treasurer: ["fees", "ads", "store", "events"],
  safeguarding_officer: ["access", "travel", "events", "activity"],
  scorer: ["events", "selection", "travel", "umpires"],
};

export function officeNavigation<T extends readonly [OfficeSection, ...unknown[]]>(
  items: readonly T[],
  role: PlatformRole,
) {
  const preferred = priorities[role] ?? ["planning", "events", "selection", "fees"];
  return groupWorkspaceNavigation<OfficeSection, T>(items, groups, [
    ...preferred,
    ...items.map(([id]) => id),
  ]);
}
