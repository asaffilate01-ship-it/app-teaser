export type SetupStepId = "club" | "teams" | "players" | "team" | "match";

export interface SetupStep {
  id: SetupStepId;
  title: string;
  detail: string;
  done: boolean;
  section: "overview" | "players" | "operations" | "competitions";
}

export interface SetupCounts {
  teams: number;
  players: number;
  members: number;
  matches: number;
}

/**
 * First-run checklist for a new club or league. A match needs two teams with
 * at least two registered players each, so "teams" needs 2 and "players" 4.
 */
export function buildSetupChecklist(counts: SetupCounts): SetupStep[] {
  return [
    {
      id: "club",
      title: "Create your club",
      detail: "Done — you are the owner.",
      done: true,
      section: "overview",
    },
    {
      id: "teams",
      title: "Add two teams",
      detail: "Your XI and the opposition, so a match can be set up.",
      done: counts.teams >= 2,
      section: "players",
    },
    {
      id: "players",
      title: "Register players",
      detail: "At least two players in each team.",
      done: counts.players >= 4,
      section: "players",
    },
    {
      id: "team",
      title: "Invite a scorer or coach",
      detail: "Share the work on match day.",
      done: counts.members >= 2,
      section: "operations",
    },
    {
      id: "match",
      title: "Start your first match",
      detail: "Pick the teams and format, then score ball by ball.",
      done: counts.matches >= 1,
      section: "overview",
    },
  ];
}

export function setupProgress(steps: SetupStep[]): {
  done: number;
  total: number;
  percent: number;
} {
  const done = steps.filter((step) => step.done).length;
  return { done, total: steps.length, percent: Math.round((done / steps.length) * 100) };
}

export type OrganisationSetupKind = "club" | "league" | "school" | "academy";
type SetupTeam = { id: string; external?: boolean; playerIds: readonly string[] };
type SetupMember = { role: string; status: string };
export type OrganisationSetupEvidence = {
  kind: OrganisationSetupKind;
  teams: readonly SetupTeam[];
  players: readonly { id: string }[];
  members: readonly SetupMember[];
  competitions: readonly { id: string }[];
  fixtures: readonly { competitionId: string }[];
  matches: readonly { id: string }[];
};

/** Setup guidance only: count actual loaded registrations and active members, not
 * aggregate player totals, invitations, external club squads or provider readiness. */
export function buildOrganisationSetupChecklist(evidence: OrganisationSetupEvidence): SetupStep[] {
  const registered = new Set(evidence.players.map((player) => player.id));
  const ownTeams = evidence.teams.filter((team) => !team.external);
  const rosterCount = (team: SetupTeam) =>
    new Set(team.playerIds.filter((id) => registered.has(id))).size;
  const activeMembers = evidence.members.filter((member) => member.status === "active");
  const base: SetupStep = {
    id: "club",
    title: "Organisation created",
    detail: "Your organisation workspace is available.",
    done: true,
    section: "overview",
  };
  const member: SetupStep = {
    id: "team",
    title: "Invite your team",
    detail: "At least two active members, so responsibility can be shared.",
    done: activeMembers.length >= 2,
    section: "operations",
  };
  if (evidence.kind === "league") {
    const competitions = new Set(evidence.competitions.map((competition) => competition.id));
    return [
      base,
      {
        id: "teams",
        title: "Add competition teams",
        detail: "At least two available teams for a competition.",
        done: new Set(evidence.teams.map((team) => team.id)).size >= 2,
        section: "players",
      },
      {
        id: "players",
        title: "Create a competition",
        detail: "Define a season and competition rules.",
        done: competitions.size > 0,
        section: "competitions",
      },
      member,
      {
        id: "match",
        title: "Prepare a fixture",
        detail: "Review the schedule for an existing competition.",
        done: evidence.fixtures.some((fixture) => competitions.has(fixture.competitionId)),
        section: "competitions",
      },
    ];
  }
  if (evidence.kind === "academy" || evidence.kind === "school") {
    return [
      base,
      {
        id: "teams",
        title: "Add a training squad",
        detail: "Create a squad for your school or academy.",
        done: ownTeams.length > 0,
        section: "players",
      },
      {
        id: "players",
        title: "Register a squad player",
        detail: "Add a player to the squad with appropriate permissions.",
        done: ownTeams.some((team) => rosterCount(team) > 0),
        section: "players",
      },
      {
        ...member,
        title: "Invite a coach or administrator",
        detail: "An active coach or club administrator must be present.",
        done: activeMembers.some((entry) => entry.role === "coach" || entry.role === "club_admin"),
      },
    ];
  }
  return [
    base,
    {
      id: "teams",
      title: "Add two teams",
      detail: "Your XI and the opposition for a local club match.",
      done: ownTeams.length >= 2,
      section: "players",
    },
    {
      id: "players",
      title: "Prepare both squads",
      detail: "At least two registered players in each of two teams.",
      done: ownTeams.filter((team) => rosterCount(team) >= 2).length >= 2,
      section: "players",
    },
    member,
    {
      id: "match",
      title: "Create a first match",
      detail: "Select the teams and rules. Review the score before publication.",
      done: evidence.matches.length > 0,
      section: "overview",
    },
  ];
}
