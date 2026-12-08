import {
  createMatch,
  currentInnings,
  findTeam,
  matchResult,
  recordDelivery,
  startNextInnings,
  summarizeInnings,
  undoLastDelivery,
  type CricketMatch,
} from "./cricket.ts";
import { canRecordPracticeBall, practiceBall } from "./demo-scoring.ts";
import {
  calculateCompetitionTable,
  can,
  type CompletedFixture,
  type Permission,
  type PlatformRole,
  type PointAdjustment,
} from "./platform.ts";
import {
  applyDemoCommerce,
  demoRoles,
  seedDemoCommerce,
  supplierOffers,
  type DemoCommerce,
  type DemoRole,
} from "./demo-commerce.ts";
import { applyDemoFinance, seedDemoFinance, type DemoFinance } from "./demo-finance.ts";
import {
  applyDemoMatchday,
  demoSelectedHomePlayers,
  seedDemoMatchday,
  type DemoMatchday,
} from "./demo-matchday.ts";
import { applyDemoStore, seedDemoStore, type DemoStore } from "./demo-store.ts";
import { applyDemoTravel, seedDemoTravel, type DemoTravel } from "./demo-travel.ts";
import { applyDemoBooking, seedDemoBookings, type DemoGroundBookings } from "./demo-bookings.ts";
import { applyDemoCoaching, seedDemoCoaching, type DemoCoaching } from "./demo-coaching.ts";
import { applyDemoConsent, type DemoConsent } from "./demo-consent.ts";
import { applyDemoFamily, demoLinkedPlayers } from "./demo-family.ts";
import { applyDemoOfficials, seedDemoOfficials, type DemoOfficials } from "./demo-officials.ts";
import type { ProposedFixture } from "./fixture-builder.ts";
import { createPracticeCup, practiceCupFinalists, type PracticeCup } from "./demo-cup.ts";
import {
  practiceConfirmationSide,
  practiceConfirmationsComplete,
  type PracticeConfirmationRound,
} from "./demo-result-confirmations.ts";
import {
  currentPracticeRules,
  initialPracticeRules,
  parsePracticePoints,
  practiceRulesLocked,
  type PracticeRuleVersion,
} from "./demo-competition-rules.ts";
import {
  demoCompetitionId,
  demoFixtureMetadata,
  demoFixtureLimit,
  validateDemoFixture,
  type DemoFixture,
  type DemoGround,
} from "./demo-fixtures.ts";
export type { DemoFixture } from "./demo-fixtures.ts";

export const demoCode = "CRICLUME";
export const demoStorageKey = "criclume.training.v1";
export const demoCommandLimit = 1000;
export const demoKinds = ["club", "multi-team club", "league", "school", "academy"] as const;
export const supplierCategories = [
  "Equipment",
  "Grounds",
  "Coaching",
  "Media",
  "Transport",
  "Catering",
] as const;

type DemoKind = (typeof demoKinds)[number];
type SupplierCategory = (typeof supplierCategories)[number];
export type DemoPlayer = { id: string; name: string; isJunior?: boolean };
export type DemoTeam = { id: string; name: string; players: DemoPlayer[] };
export type DemoSupplier = { id: string; name: string; category: SupplierCategory };
export type DemoReply = "unanswered" | "available" | "maybe" | "unavailable";
export type DemoSelectionResponse = "pending" | "accepted" | "declined" | "withdrawn";

type TrainingStep = {
  id: string;
  title: string;
  description: string;
  action: string;
  before: string;
  after: string;
  permission: Permission;
  prerequisite?: string;
};

export const demoSteps: readonly TrainingStep[] = [
  {
    id: "roster",
    title: "Review club roster",
    description: "Check the fictional squad before managing a fixture.",
    action: "Record roster review",
    before: "Review due",
    after: "Reviewed",
    permission: "player.manage",
  },
  {
    id: "league",
    title: "Review competition fixtures",
    description: "Check the practice competition schedule.",
    action: "Mark schedule reviewed",
    before: "Draft",
    after: "Reviewed",
    permission: "competition.manage",
  },
  {
    id: "selection",
    title: "Publish sample team sheet",
    description: "Publish the seeded practice lineup for the member exercise.",
    action: "Publish practice selection",
    before: "Draft",
    after: "Published",
    permission: "events.manage",
  },
  {
    id: "fee",
    title: "Record practice match fee",
    description: "Mark a fictional £12 match fee as received. No payment is taken.",
    action: "Record £12 practice receipt",
    before: "£12 due",
    after: "£12 recorded",
    permission: "fees.manage",
  },
  {
    id: "consent",
    title: "Review sample guardian consent",
    description: "Review the fictional consent record before the media exercise.",
    action: "Approve fictional consent",
    before: "Review required",
    after: "Practice consent reviewed",
    permission: "safeguarding.manage",
  },
  {
    id: "coaching",
    title: "Log a coaching session",
    description: "Record the completion of a fictional nets session.",
    action: "Record session",
    before: "Scheduled",
    after: "Completed",
    permission: "video.review",
  },
  {
    id: "booking",
    title: "Request practice ground",
    description: "Request a sample training facility.",
    action: "Request ground",
    before: "Available",
    after: "Requested",
    permission: "bookings.request",
  },
  {
    id: "booking-review",
    title: "Confirm practice ground",
    description: "Review the requested ground before confirming it.",
    action: "Confirm booking",
    before: "Pending",
    after: "Confirmed",
    permission: "bookings.manage",
    prerequisite: "booking",
  },
  {
    id: "kit",
    title: "Record equipment loan",
    description: "Record one fictional kit bag issued to the sample team.",
    action: "Issue kit bag",
    before: "In stock",
    after: "On loan",
    permission: "store.manage",
  },
  {
    id: "supplier",
    title: "Review supplier request",
    description: "Approve the fictional equipment request for training only.",
    action: "Approve practice request",
    before: "Requested",
    after: "Reviewed",
    permission: "store.manage",
  },
  {
    id: "umpire",
    title: "Allocate match official",
    description: "Assign the fictional practice umpire to the sample fixture.",
    action: "Allocate official",
    before: "Unassigned",
    after: "Assigned",
    permission: "umpires.manage",
  },
  {
    id: "travel",
    title: "Review travel plan",
    description: "Review the fictional match travel arrangements.",
    action: "Record travel review",
    before: "Pending",
    after: "Reviewed",
    permission: "travel.manage",
  },
  {
    id: "media",
    title: "Review media release",
    description:
      "Review a fictional media record after the safeguarding exercise. No video is streamed.",
    action: "Record release review",
    before: "Held",
    after: "Practice review complete",
    permission: "video.publish",
    prerequisite: "consent",
  },
  {
    id: "audit",
    title: "Review activity log",
    description: "Review the local training activity before handing over.",
    action: "Record audit review",
    before: "Pending",
    after: "Reviewed",
    permission: "audit.review",
  },
  {
    id: "website",
    title: "Prepare club announcement",
    description: "Record a fictional announcement draft. It is not published or sent.",
    action: "Save practice draft",
    before: "Not prepared",
    after: "Draft recorded",
    permission: "members.manage",
  },
];

export type DemoPointAdjustment = PointAdjustment & {
  id: string;
  role: PlatformRole;
  reverses?: string;
};

export type DemoWorkspace = {
  id: string;
  name: string;
  kind: DemoKind;
  teams: DemoTeam[];
  suppliers: DemoSupplier[];
  commerce: DemoCommerce;
  finance: DemoFinance;
  matchday: DemoMatchday;
  store: DemoStore;
  travel: DemoTravel;
  fixtures: DemoFixture[];
  cup: PracticeCup | null;
  grounds: DemoGround[];
  groundBookings: DemoGroundBookings;
  coaching: DemoCoaching;
  consents: DemoConsent[];
  officials: DemoOfficials;
  matches: Record<string, CricketMatch>;
  reviewedResults: string[];
  resultConfirmations: Record<string, PracticeConfirmationRound>;
  pointAdjustments: DemoPointAdjustment[];
  ruleHistory: PracticeRuleVersion[];
  steps: string[];
  replies: Record<"player" | "viewer", DemoReply>;
  responses: Record<"player" | "viewer", DemoSelectionResponse>;
};

export type DemoCommand = {
  workspaceId: string;
  role: DemoRole;
  supplierId?: string;
  officialId?: string;
  action: string;
  target: string;
  value: string;
  other: string;
};
export type DemoState = { workspaces: DemoWorkspace[]; journal: DemoCommand[] };

function seedTeam(id: string, name: string): DemoTeam {
  return {
    id,
    name,
    players: Array.from({ length: 6 }, (_, index) => ({
      id: id + "-player-" + (index + 1),
      name: "Practice player " + (index + 1),
      isJunior: id === "team-2" && index === 0,
    })),
  };
}

function seedWorkspace(id: string, name: string, kind: DemoKind): DemoWorkspace {
  const suppliers = supplierCategories.flatMap((category, index) =>
    ["North", "South"].map((region, number) => ({
      id: "supplier-" + (index * 2 + number + 1),
      name: "Demo " + region + " " + category + " Partner",
      category,
    })),
  );
  const teams = ["First XI", "Second XI", "Development XI"].map((label, index) =>
    seedTeam("team-" + (index + 1), name + " " + label),
  );
  const fixtures = [
    { id: "fixture-1", home: "team-1", away: "team-2" },
    { id: "fixture-2", home: "team-2", away: "team-3" },
  ];
  return {
    id,
    name,
    kind,
    teams,
    suppliers,
    commerce: seedDemoCommerce(suppliers),
    finance: seedDemoFinance(),
    grounds: [
      { id: "ground-1", name: "Practice Pavilion" },
      { id: "ground-2", name: "Practice Oval" },
    ],
    fixtures,
    cup: null,
    matchday: seedDemoMatchday(id, teams, fixtures),
    store: seedDemoStore(id),
    travel: seedDemoTravel(id),
    groundBookings: seedDemoBookings(),
    coaching: seedDemoCoaching(),
    consents: [],
    officials: seedDemoOfficials(id),
    matches: {},
    reviewedResults: [],
    resultConfirmations: {},
    pointAdjustments: [],
    ruleHistory: initialPracticeRules(),
    steps: [],
    replies: { player: "unanswered", viewer: "unanswered" },
    responses: { player: "pending", viewer: "pending" },
  };
}

export function createDemoState(): DemoState {
  const names = [
    "Willowbank CC",
    "Harbour Cricket Club",
    "Riverside League",
    "Oakfield School",
    "Boundary Academy",
  ];
  return {
    workspaces: demoKinds.map((kind, index) =>
      seedWorkspace("demo-" + (index + 1), names[index]!, kind),
    ),
    journal: [],
  };
}

export function validDemoCode(value: string) {
  return value.trim().toUpperCase() === demoCode;
}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 80);
}

function sameName(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function demoStepAllowed(role: PlatformRole, step: TrainingStep) {
  // A player has video review access but is not a coach recording attendance.
  if (step.id === "coaching") return role === "coach" || role === "owner" || role === "club_admin";
  return can(role, step.permission);
}

function isMember(role: PlatformRole): role is "player" | "viewer" {
  return role === "player" || role === "viewer";
}

function practiceMatch(workspace: DemoWorkspace, fixture: DemoFixture) {
  const home = workspace.teams.find((team) => team.id === fixture.home);
  const away = workspace.teams.find((team) => team.id === fixture.away);
  if (!home || !away || home.id === away.id) return null;
  const homePlayers = demoSelectedHomePlayers(workspace, fixture);
  if (homePlayers.length < 2 || away.players.length < 2) return null;
  return createMatch({
    homeTeamName: home.name,
    awayTeamName: away.name,
    homePlayers: homePlayers.map((player) => player.name),
    awayPlayers: away.players.map((player) => player.name),
    battingFirst: "home",
    settings: {
      format: "Custom",
      oversPerInnings: 2,
      inningsPerSide: 1,
      ballsPerOver: 6,
      ground:
        workspace.grounds.find((ground) => ground.id === fixture.groundId)?.name ??
        "Practice ground",
      weather: "Dry",
      startTime: fixture.startsAt ?? new Date().toISOString(),
      rules: { freeHit: true, ...(fixture.cupStage ? { superOver: true } : {}) },
    },
  });
}

function scoreBall(match: CricketMatch, value: string) {
  const ball = practiceBall(value);
  if (!ball || !canRecordPracticeBall(match, value)) return match;
  const innings = currentInnings(match);
  const summary = summarizeInnings(innings, match.settings.ballsPerOver);
  const bowlers = findTeam(match, innings.bowlingTeamId).players;
  const bowler = bowlers[Math.floor(summary.legalBalls / 6) % bowlers.length];
  if (!bowler) return match;
  return recordDelivery(match, {
    strikerId: innings.strikerId,
    nonStrikerId: innings.nonStrikerId,
    bowlerId: bowler.id,
    end: Math.floor(summary.legalBalls / 6) % 2 === 0 ? "Pavilion" : "Far",
    deliveryStyle: "Medium",
    outcome: ball.dismissal ? "wicket" : ball.runs > 0 ? "hit" : "hit-no-run",
    batterRuns: ball.runs,
    extras: ball.extras ?? {},
    ...(ball.dismissal ? { dismissal: { type: ball.dismissal, batterId: innings.strikerId } } : {}),
  });
}

export function applyDemoCommand(state: DemoState, command: DemoCommand): DemoState {
  if (
    state.journal.length >= demoCommandLimit ||
    !demoRoles.includes(command.role) ||
    !parseCommand(command) ||
    JSON.stringify([...state.journal, command]).length > 2_000_000
  )
    return state;
  const workspace = state.workspaces.find((item) => item.id === command.workspaceId);
  if (!workspace) return state;
  const role = command.role;
  const value = cleanName(command.value);
  const commit = (next: DemoWorkspace) => ({
    workspaces: state.workspaces.map((item) => (item.id === next.id ? next : item)),
    journal: [...state.journal, command],
  });
  const id = String(state.journal.length + 1);
  if (command.action.startsWith("officials:")) {
    const officials = applyDemoOfficials(workspace, command, id);
    return officials ? commit({ ...workspace, officials }) : state;
  }
  if (command.officialId !== undefined) return state;
  if (command.action.startsWith("commerce:")) {
    const commerce = applyDemoCommerce(workspace.commerce, workspace.suppliers, command, id);
    return commerce ? commit({ ...workspace, commerce }) : state;
  }
  if (command.action.startsWith("finance:")) {
    const finance = applyDemoFinance(
      workspace.finance,
      workspace.teams,
      command,
      id,
      demoLinkedPlayers(workspace, role),
    );
    return finance ? commit({ ...workspace, finance }) : state;
  }
  if (command.action.startsWith("matchday:")) {
    const matchday = applyDemoMatchday(workspace, command, id);
    return matchday ? commit({ ...workspace, matchday }) : state;
  }
  if (command.action.startsWith("store:")) {
    const store = applyDemoStore(workspace, command, id);
    return store ? commit({ ...workspace, store }) : state;
  }
  if (command.action.startsWith("travel:")) {
    const travel = applyDemoTravel(workspace, command, id);
    return travel ? commit({ ...workspace, travel }) : state;
  }
  if (command.action.startsWith("booking:")) {
    const workspaces = applyDemoBooking(state, command, id);
    return workspaces ? { workspaces, journal: [...state.journal, command] } : state;
  }
  if (command.action.startsWith("coaching:")) {
    const coaching = applyDemoCoaching(workspace, command, id);
    return coaching ? commit({ ...workspace, coaching }) : state;
  }
  if (command.action.startsWith("consent:")) {
    const consents = applyDemoConsent(workspace, command, id);
    return consents ? commit({ ...workspace, consents }) : state;
  }
  if (command.action.startsWith("family:")) {
    const travel = applyDemoFamily(workspace, command, id);
    return travel ? commit({ ...workspace, travel }) : state;
  }
  if (role === "supplier") return state;
  switch (command.action) {
    case "workspace": {
      const kind = demoKinds.find((item) => item === command.other);
      if (!can(role, "organisation.manage") || !kind || !value || state.workspaces.length >= 20)
        return state;
      if (state.workspaces.some((item) => sameName(item.name, value))) return state;
      return {
        workspaces: [...state.workspaces, seedWorkspace("custom-" + id, value, kind)],
        journal: [...state.journal, command],
      };
    }
    case "team":
      if (!can(role, "team.manage") || !value || workspace.teams.length >= 30) return state;
      if (workspace.teams.some((item) => sameName(item.name, value))) return state;
      return commit({
        ...workspace,
        teams: [...workspace.teams, seedTeam("team-new-" + id, value)],
      });
    case "player": {
      const team = workspace.teams.find((item) => item.id === command.target);
      if (
        !can(role, "player.manage") ||
        !team ||
        !value ||
        team.players.length >= 30 ||
        !["", "junior"].includes(command.other)
      )
        return state;
      if (team.players.some((item) => sameName(item.name, value))) return state;
      return commit({
        ...workspace,
        teams: workspace.teams.map((item) =>
          item.id === team.id
            ? {
                ...item,
                players: [
                  ...item.players,
                  { id: "player-new-" + id, name: value, isJunior: command.other === "junior" },
                ],
              }
            : item,
        ),
      });
    }
    case "supplier": {
      const category = supplierCategories.find((item) => item === command.other);
      if (!can(role, "store.manage") || !value || !category || workspace.suppliers.length >= 50)
        return state;
      if (
        workspace.suppliers.some((item) => sameName(item.name, value) && item.category === category)
      )
        return state;
      const supplier = { id: "supplier-new-" + id, name: value, category };
      return commit({
        ...workspace,
        suppliers: [...workspace.suppliers, supplier],
        commerce: {
          ...workspace.commerce,
          offers: [...workspace.commerce.offers, ...supplierOffers(supplier)],
        },
      });
    }
    case "ground":
      if (!can(role, "bookings.manage") || !value || workspace.grounds.length >= 20) return state;
      if (workspace.grounds.some((ground) => sameName(ground.name, value))) return state;
      return commit({
        ...workspace,
        grounds: [...workspace.grounds, { id: "ground-new-" + id, name: value }],
      });
    case "fixture": {
      if (!can(role, "fixtures.manage")) return state;
      const fixture = validateDemoFixture(
        workspace,
        command.target,
        command.other,
        command.value,
        "fixture-new-" + id,
      );
      if (!fixture) return state;
      return commit({ ...workspace, fixtures: [...workspace.fixtures, fixture] });
    }
    case "step": {
      const step = demoSteps.find((item) => item.id === command.target);
      if (!step || !demoStepAllowed(role, step) || workspace.steps.includes(step.id)) return state;
      if (step.prerequisite && !workspace.steps.includes(step.prerequisite)) return state;
      return commit({ ...workspace, steps: [...workspace.steps, step.id] });
    }
    case "reply": {
      if (
        !isMember(role) ||
        (value !== "available" && value !== "maybe" && value !== "unavailable")
      )
        return state;
      if (workspace.replies[role] === value) return state;
      return commit({ ...workspace, replies: { ...workspace.replies, [role]: value } });
    }
    case "accept":
    case "decline":
    case "withdraw": {
      if (!isMember(role) || !workspace.steps.includes("selection")) return state;
      if (command.action === "withdraw" && workspace.responses[role] !== "accepted") return state;
      const response =
        command.action === "accept"
          ? "accepted"
          : command.action === "decline"
            ? "declined"
            : "withdrawn";
      if (workspace.responses[role] === response) return state;
      return commit({ ...workspace, responses: { ...workspace.responses, [role]: response } });
    }
    case "cup:create": {
      if (!can(role, "competition.manage") || workspace.cup) return state;
      const created = createPracticeCup(workspace, command.value, "cup-" + id, role);
      if (!created || workspace.fixtures.length + created.fixtures.length + 1 > demoFixtureLimit)
        return state;
      return commit({
        ...workspace,
        cup: created.cup,
        fixtures: [...workspace.fixtures, ...created.fixtures],
      });
    }
    case "cup:final": {
      const cup = workspace.cup;
      if (
        !can(role, "competition.manage") ||
        !cup ||
        command.target !== cup.id ||
        cup.finalId ||
        workspace.fixtures.length >= demoFixtureLimit
      )
        return state;
      const finalists = practiceCupFinalists(workspace);
      if (!finalists) return state;
      const final: DemoFixture = {
        id: cup.id + "-final",
        home: finalists[0]!,
        away: finalists[1]!,
        cupStage: "final",
        roundName: "Cup final",
      };
      return commit({
        ...workspace,
        cup: { ...cup, finalId: final.id },
        fixtures: [...workspace.fixtures, final],
      });
    }
    case "competition:rules": {
      if (
        !can(role, "competition.manage") ||
        command.target !== demoCompetitionId(workspace.id) ||
        practiceRulesLocked(
          Object.keys(workspace.matches).length,
          workspace.pointAdjustments.length,
          workspace.ruleHistory.length,
        )
      )
        return state;
      const previous = currentPracticeRules(workspace.ruleHistory);
      const points = parsePracticePoints(command.value, previous.version);
      const reason = command.other.trim();
      if (!points || reason.length < 3 || reason.length > 160) return state;
      if (JSON.stringify(points) === JSON.stringify(previous.points)) return state;
      return commit({
        ...workspace,
        ruleHistory: [
          ...workspace.ruleHistory,
          { version: previous.version + 1, points, reason, role },
        ],
      });
    }
    case "competition:deduct":
    case "competition:reverse": {
      if (!can(role, "competition.manage") || workspace.pointAdjustments.length >= 100)
        return state;
      const reason = command.other.trim();
      if (reason.length < 3 || reason.length > 160) return state;
      const adjustmentId = "practice-points-" + id;
      let adjustment: DemoPointAdjustment;
      if (command.action === "competition:deduct") {
        // Reserve a reversal slot for every outstanding deduction.
        const outstanding = workspace.pointAdjustments.filter(
          (row) =>
            row.points < 0 &&
            !workspace.pointAdjustments.some((entry) => entry.reverses === row.id),
        ).length;
        if (workspace.pointAdjustments.length + outstanding + 2 > 100) return state;
        if (!workspace.teams.some((team) => team.id === command.target)) return state;
        if (!/^(?:[1-9]|1[0-9]|20)$/.test(command.value)) return state;
        adjustment = {
          id: adjustmentId,
          teamId: command.target,
          points: -Number(command.value),
          reason,
          role,
        };
      } else {
        const original = workspace.pointAdjustments.find((row) => row.id === command.target);
        if (
          !original ||
          original.reverses ||
          original.points >= 0 ||
          workspace.pointAdjustments.some((row) => row.reverses === original.id)
        )
          return state;
        adjustment = {
          id: adjustmentId,
          teamId: original.teamId,
          points: -original.points,
          reason,
          role,
          reverses: original.id,
        };
      }
      return commit({
        ...workspace,
        pointAdjustments: [...workspace.pointAdjustments, adjustment],
      });
    }
    case "result:request-confirmations":
    case "result:reset-confirmations":
    case "result:confirm":
    case "result:dispute": {
      const fixture = workspace.fixtures.find((item) => item.id === command.target);
      const match = fixture && workspace.matches[fixture.id];
      if (
        !fixture ||
        !match ||
        match.status !== "completed" ||
        !matchResult(match) ||
        workspace.reviewedResults.includes(fixture.id)
      )
        return state;
      const previous = workspace.resultConfirmations[fixture.id];
      let next: PracticeConfirmationRound;
      if (command.action === "result:request-confirmations") {
        if (!can(role, "competition.manage") || previous) return state;
        next = { round: id };
      } else if (command.action === "result:reset-confirmations") {
        if (
          !can(role, "competition.manage") ||
          !previous ||
          command.value !== previous.round ||
          (!previous.home && !previous.away) ||
          command.other.trim().length < 3
        )
          return state;
        next = { round: id };
      } else {
        const side = practiceConfirmationSide(role);
        if (!side || !previous || previous[side] || command.value !== previous.round) return state;
        const reason = command.other.trim();
        if (command.action === "result:dispute" ? reason.length < 3 : reason !== "") return state;
        next = {
          ...previous,
          [side]: {
            status: command.action === "result:confirm" ? "confirmed" : "disputed",
            reason,
          },
        };
      }
      return commit({
        ...workspace,
        resultConfirmations: { ...workspace.resultConfirmations, [fixture.id]: next },
      });
    }
    case "result:review":
    case "result:reopen":
    case "result:reopen-reason": {
      if (!can(role, "fixtures.manage")) return state;
      const fixture = workspace.fixtures.find((item) => item.id === command.target);
      const match = fixture && workspace.matches[fixture.id];
      if (!fixture || !match || match.status !== "completed" || !matchResult(match)) return state;
      const reviewed = workspace.reviewedResults.includes(fixture.id);
      const confirmation = workspace.resultConfirmations[fixture.id];
      if (command.action === "result:review" && !reviewed) {
        if (
          fixture.cupStage &&
          (!can(role, "competition.manage") || !matchResult(match)?.winnerTeamId)
        )
          return state;
        if (
          confirmation &&
          (!can(role, "competition.manage") || !practiceConfirmationsComplete(confirmation))
        )
          return state;
        return commit({
          ...workspace,
          reviewedResults: [...workspace.reviewedResults, fixture.id],
        });
      }
      if (
        command.action === "result:reopen-reason" &&
        (command.value.trim().length < 3 || command.value.length > 160)
      )
        return state;
      if (command.action !== "result:review" && reviewed) {
        if ((confirmation || fixture.cupStage) && !can(role, "competition.manage")) return state;
        if (fixture.cupStage === "semifinal" && workspace.cup?.finalId) return state;
        return commit({
          ...workspace,
          reviewedResults: workspace.reviewedResults.filter((id) => id !== fixture.id),
          resultConfirmations: confirmation
            ? { ...workspace.resultConfirmations, [fixture.id]: { round: id } }
            : workspace.resultConfirmations,
        });
      }
      return state;
    }
    case "start":
    case "ball":
    case "undo":
    case "next": {
      if (!can(role, "match.score")) return state;
      const fixture = workspace.fixtures.find((item) => item.id === command.target);
      if (!fixture || workspace.reviewedResults.includes(fixture.id)) return state;
      const previous = workspace.matches[fixture.id];
      if (command.action === "start" && previous) return state;
      if (command.action !== "start" && !previous) return state;
      const match = previous ?? practiceMatch(workspace, fixture);
      if (!match) return state;
      const updated =
        command.action === "ball"
          ? scoreBall(match, value)
          : command.action === "undo"
            ? undoLastDelivery(match)
            : command.action === "next"
              ? startNextInnings(match)
              : match;
      if (updated === previous) return state;
      return commit({
        ...workspace,
        matches: { ...workspace.matches, [fixture.id]: updated },
        resultConfirmations: workspace.resultConfirmations[fixture.id]
          ? { ...workspace.resultConfirmations, [fixture.id]: { round: id } }
          : workspace.resultConfirmations,
      });
    }
    default:
      return state;
  }
}

function parseCommand(value: unknown): DemoCommand | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const fields = ["workspaceId", "role", "action", "target", "value", "other"] as const;
  if (
    !fields.every((key) => {
      const field = row[key];
      const limit =
        typeof row["action"] === "string" &&
        row["action"].startsWith("officials:") &&
        key === "value"
          ? 24000
          : row["action"] === "coaching:feedback" && key === "value"
            ? 2000
            : row["action"] === "coaching:session" && key === "value"
              ? 1600
              : (row["action"] === "store:add" ||
                    [
                      "travel:plan",
                      "travel:offer",
                      "travel:approve",
                      "booking:request",
                      "booking:directory",
                    ].includes(String(row["action"]))) &&
                  key === "value"
                ? 1600
                : row["action"] === "store:return" && key === "value"
                  ? 1000
                  : 160;
      return typeof field === "string" && field.length <= limit;
    })
  )
    return null;
  if (!demoRoles.includes(row["role"] as DemoRole)) return null;
  const officialId = row["officialId"];
  if (
    officialId !== undefined &&
    (typeof officialId !== "string" ||
      !officialId ||
      officialId.length > 160 ||
      row["role"] !== "viewer" ||
      !String(row["action"]).startsWith("officials:"))
  )
    return null;
  const supplierId = row["supplierId"];
  if (supplierId !== undefined && (typeof supplierId !== "string" || supplierId.length > 160))
    return null;
  return {
    workspaceId: row["workspaceId"] as string,
    role: row["role"] as DemoRole,
    ...(typeof supplierId === "string" ? { supplierId } : {}),
    ...(typeof officialId === "string" ? { officialId } : {}),
    action: row["action"] as string,
    target: row["target"] as string,
    value: row["value"] as string,
    other: row["other"] as string,
  };
}

/** Replay bounded local commands rather than trust serialized match state. */
export function restoreDemo(raw: string | null): DemoState | null {
  if (!raw || raw.length > 2_000_000) return null;
  try {
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored) || stored.length > demoCommandLimit) return null;
    let state = createDemoState();
    for (const row of stored) {
      const command = parseCommand(row);
      if (!command) return null;
      const next = applyDemoCommand(state, command);
      if (next === state) return null;
      state = next;
    }
    return state;
  } catch {
    return null;
  }
}

export function demoActivity(state: DemoState, workspaceId: string) {
  return state.journal.filter((item) => item.workspaceId === workspaceId);
}

/** Practice points table: signed-off completed local matches only, no fabricated NRR. */
export type DemoResultReview = {
  sequence: number;
  fixtureId: string;
  role: PlatformRole;
  action: "approved" | "reopened" | "requested" | "confirmed" | "disputed" | "reset";
  side?: "home" | "away";
  reason: string | null;
};

/** Review evidence from the validated local journal, never a production audit record. */
export function demoResultReviewHistory(
  workspace: DemoWorkspace,
  journal: readonly DemoCommand[],
): DemoResultReview[] {
  const fixtureIds = new Set(workspace.fixtures.map((fixture) => fixture.id));
  const history: DemoResultReview[] = [];
  journal.forEach((entry, index) => {
    if (
      entry.workspaceId !== workspace.id ||
      entry.officialId ||
      entry.role === "supplier" ||
      !fixtureIds.has(entry.target)
    )
      return;
    let action: DemoResultReview["action"];
    let reason: string | null = null;
    let side: DemoResultReview["side"];
    switch (entry.action) {
      case "result:review":
      case "result:reopen":
      case "result:reopen-reason":
        if (!can(entry.role, "fixtures.manage")) return;
        action = entry.action === "result:review" ? "approved" : "reopened";
        reason = entry.action === "result:reopen-reason" ? entry.value.trim() : null;
        break;
      case "result:request-confirmations":
      case "result:reset-confirmations":
        if (!can(entry.role, "competition.manage")) return;
        action = entry.action === "result:request-confirmations" ? "requested" : "reset";
        reason = action === "reset" ? entry.other.trim() : null;
        break;
      case "result:confirm":
      case "result:dispute": {
        const representative = practiceConfirmationSide(entry.role);
        if (!representative) return;
        side = representative;
        action = entry.action === "result:confirm" ? "confirmed" : "disputed";
        reason = action === "disputed" ? entry.other.trim() : null;
        break;
      }
      default:
        return;
    }
    history.push({
      sequence: index + 1,
      fixtureId: entry.target,
      role: entry.role,
      action,
      reason,
      ...(side ? { side } : {}),
    });
  });
  return history;
}

/**
 * Informational NRR for the fixed two-over practice format.
 * A successful chase uses legal balls faced; otherwise use the entitled balls.
 * Do not infer rain-adjusted, super-over or zero-denominator NRR.
 */
function practiceNrrFacts(match: CricketMatch, winnerTeamId: string | null) {
  if (
    match.settings.inningsPerSide !== 1 ||
    match.settings.oversPerInnings !== 2 ||
    match.settings.ballsPerOver !== 6 ||
    match.settings.rules?.pairs ||
    match.rain ||
    match.innings.length !== 2
  )
    return null;
  const [first, second] = match.innings;
  if (
    !first ||
    !second ||
    first.kind === "super-over" ||
    second.kind === "super-over" ||
    first.status !== "completed" ||
    second.status !== "completed" ||
    first.battingTeamId === second.battingTeamId ||
    !match.teams.some((team) => team.id === first.battingTeamId) ||
    !match.teams.some((team) => team.id === second.battingTeamId)
  )
    return null;
  const a = summarizeInnings(first, 6);
  const b = summarizeInnings(second, 6);
  if (a.legalBalls < 1 || a.legalBalls > 12 || b.legalBalls > 12) return null;
  const chaseBalls = winnerTeamId === second.battingTeamId ? b.legalBalls : 12;
  if (chaseBalls < 1) return null;
  const firstFacts = { runs: a.runs, balls: 12 };
  const secondFacts = { runs: b.runs, balls: chaseBalls };
  const homeFirst = first.battingTeamId === match.teams[0].id;
  const home = homeFirst ? firstFacts : secondFacts;
  const away = homeFirst ? secondFacts : firstFacts;
  return {
    homeRuns: home.runs,
    homeLegalBalls: home.balls,
    awayRuns: away.runs,
    awayLegalBalls: away.balls,
  };
}

export function demoLeagueTable(workspace: DemoWorkspace) {
  const fixtures: CompletedFixture[] = [];
  for (const fixture of workspace.fixtures) {
    if (fixture.cupStage || !workspace.reviewedResults.includes(fixture.id)) continue;
    const match = workspace.matches[fixture.id];
    if (!match || match.status !== "completed") continue;
    const result = matchResult(match);
    if (!result) continue;
    const winner =
      result.winnerTeamId === match.teams[0].id
        ? fixture.home
        : result.winnerTeamId === match.teams[1].id
          ? fixture.away
          : undefined;
    if (!winner && !result.tied && !result.noResult && !result.drawn) continue;
    const nrr =
      result.noResult || result.drawn || result.decidedBySuperOver
        ? null
        : practiceNrrFacts(match, result.winnerTeamId);
    fixtures.push({
      id: fixture.id,
      homeTeamId: fixture.home,
      awayTeamId: fixture.away,
      status: "completed",
      ...(winner ? { winnerTeamId: winner } : {}),
      tied: result.tied,
      noResult: result.noResult || result.drawn,
      ...(nrr ?? {}),
    });
  }
  const rules = currentPracticeRules(workspace.ruleHistory);
  return {
    counted: fixtures.length,
    nrrCounted: fixtures.filter((fixture) => fixture.homeLegalBalls !== undefined).length,
    rows: calculateCompetitionTable(
      workspace.teams.map((team) => team.id),
      fixtures,
      rules,
      workspace.pointAdjustments,
    ),
  };
}

/** Stage all fixtures in memory; the caller saves only a completely valid batch. */
export function applyDemoFixtureBatch(
  state: DemoState,
  workspaceId: string,
  role: DemoRole,
  competitionId: string,
  fixtures: readonly ProposedFixture[],
): DemoState | null {
  if (
    competitionId !== demoCompetitionId(workspaceId) ||
    !fixtures.length ||
    fixtures.length > demoFixtureLimit
  )
    return null;
  let next = state;
  for (const fixture of fixtures) {
    const updated = applyDemoCommand(next, {
      workspaceId,
      role,
      action: "fixture",
      target: fixture.homeTeamId,
      other: fixture.awayTeamId,
      value: demoFixtureMetadata(fixture),
    });
    if (updated === next) return null;
    next = updated;
  }
  return next;
}
