import { can, type Permission, type PlatformRole } from "./platform.ts";
import type { WorkspaceSection } from "./workspace-priority.ts";

export type WorkspaceTask = {
  section: WorkspaceSection;
  title: string;
  detail: string;
  permission?: Permission;
};

const tasks: Record<PlatformRole, readonly WorkspaceTask[]> = {
  owner: [
    {
      section: "office",
      title: "Run the club",
      detail: "Membership, fees and match-day operations.",
    },
    {
      section: "competitions",
      title: "Plan the season",
      detail: "Competitions, fixtures and rule versions.",
      permission: "competition.manage",
    },
    {
      section: "operations",
      title: "Check operations",
      detail: "Billing, integrations and audit evidence.",
      permission: "organisation.manage",
    },
  ],
  league_admin: [
    {
      section: "competitions",
      title: "Manage competitions",
      detail: "Fixture schedules, results and competition rules.",
      permission: "competition.manage",
    },
    {
      section: "leaguedesk",
      title: "League registrations",
      detail: "Review entries, registrations and official administration.",
    },
    { section: "league", title: "League hub", detail: "Standings, match results and statistics." },
  ],
  club_admin: [
    { section: "office", title: "Club operations", detail: "Availability, fees and kit." },
    {
      section: "players",
      title: "Manage squads",
      detail: "Player records and team membership.",
      permission: "player.manage",
    },
    {
      section: "competitions",
      title: "Plan fixtures",
      detail: "Review the competition calendar and fixtures.",
      permission: "fixtures.manage",
    },
  ],
  safeguarding_officer: [
    {
      section: "safety",
      title: "Review safeguarding",
      detail: "Consent, privacy and media safeguards.",
      permission: "safeguarding.manage",
    },
    {
      section: "office",
      title: "Review club arrangements",
      detail: "Family links and travel arrangements.",
    },
    { section: "operations", title: "Review audit", detail: "Operational and audit information." },
  ],
  treasurer: [
    {
      section: "office",
      title: "Manage club fees",
      detail: "Charges, payment claims and receipts.",
    },
    {
      section: "operations",
      title: "Review operations",
      detail: "Available billing and club records.",
    },
    { section: "messages", title: "Club messages", detail: "Coordinate with the club committee." },
  ],
  team_manager: [
    {
      section: "office",
      title: "Prepare match day",
      detail: "Availability, team selection and travel.",
    },
    { section: "training", title: "Training schedule", detail: "Sessions and attendance." },
    { section: "messages", title: "Contact the team", detail: "Team updates and announcements." },
  ],
  scorer: [
    {
      section: "league",
      title: "Match results",
      detail: "View matches and competition standings.",
    },
    {
      section: "capture",
      title: "Camera workspace",
      detail: "Review camera rooms and match capture options.",
      permission: "video.capture",
    },
    {
      section: "analysis",
      title: "Match analysis",
      detail: "Review scoring and delivery evidence.",
    },
  ],
  coach: [
    {
      section: "training",
      title: "Plan training",
      detail: "Sessions, attendance and player development.",
    },
    {
      section: "players",
      title: "Review players",
      detail: "Squad records and player performance.",
      permission: "player.manage",
    },
    {
      section: "analysis",
      title: "Review performance",
      detail: "Scoring evidence and available video analysis.",
      permission: "video.review",
    },
  ],
  player: [
    { section: "office", title: "My cricket", detail: "Personal schedule and club arrangements." },
    { section: "training", title: "My training", detail: "Sessions and development activities." },
    {
      section: "league",
      title: "Scores and results",
      detail: "Matches, standings and statistics.",
    },
  ],
  viewer: [
    {
      section: "office",
      title: "My club",
      detail: "Your available schedule and family arrangements.",
    },
    { section: "league", title: "Follow cricket", detail: "Scores, fixtures and standings." },
    { section: "messages", title: "Club updates", detail: "Available messages and announcements." },
  ],
};

const academyTasks: readonly WorkspaceTask[] = [
  {
    section: "academy",
    title: "Academy workspace",
    detail: "Player development and programme oversight.",
  },
  { section: "training", title: "Plan sessions", detail: "Training activities and attendance." },
  {
    section: "players",
    title: "Review players",
    detail: "Manage available player and squad records.",
  },
];

/** Shortcuts only: downstream permission checks and plan gates remain authoritative. */
export function workspaceTasks(
  role: PlatformRole,
  kind: "club" | "league" | "academy" | "school",
  available: readonly WorkspaceSection[],
): WorkspaceTask[] {
  const administrative = role === "owner" || role === "club_admin";
  const selected =
    administrative && kind === "league"
      ? tasks.league_admin
      : administrative && (kind === "academy" || kind === "school")
        ? academyTasks
        : tasks[role];
  return (selected ?? []).filter(
    (task) => available.includes(task.section) && (!task.permission || can(role, task.permission)),
  );
}
