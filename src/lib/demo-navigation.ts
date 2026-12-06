import type { PlatformRole } from "./platform.ts";
type DemoSection =
  | "overview"
  | "teams"
  | "matches"
  | "matchday"
  | "training"
  | "academy"
  | "coaching"
  | "safety"
  | "access"
  | "suppliers"
  | "store"
  | "travel"
  | "bookings"
  | "fees"
  | "officials";
const priorities: Record<PlatformRole, readonly DemoSection[]> = {
  owner: ["overview", "teams", "matches", "training"],
  league_admin: ["overview", "matches", "officials", "training"],
  club_admin: ["overview", "matchday", "teams", "training"],
  safeguarding_officer: ["overview", "safety", "access", "training"],
  treasurer: ["overview", "fees", "officials", "training"],
  team_manager: ["overview", "matchday", "travel", "training"],
  scorer: ["overview", "matches", "training", "teams"],
  coach: ["overview", "coaching", "academy", "training"],
  player: ["overview", "matchday", "coaching", "training"],
  viewer: ["overview", "matchday", "fees", "training"],
};
export function demoMobilePriority(role: PlatformRole) {
  return priorities[role];
}
