import type {
  AvailabilityRow,
  ClubEvent,
  ClubOfficeData,
  SelectionRow,
} from "./club-office-cloud.ts";
import type { PlatformDashboardData } from "./platform-cloud.ts";
import { can, type PlatformRole } from "./platform.ts";
import {
  freeBattingPositions,
  orderTeamSheet,
  teamPickSlotFields,
  teamSheetPublicationIssues,
  validBattingPosition,
} from "./team-sheet.ts";
import { demoLinkedPlayers, isFamilyPersona } from "./demo-family.ts";
import { demoConsentFor } from "./demo-consent.ts";
import { demoFixtureBuilderData } from "./demo-fixtures.ts";
import { visibleDemoStore } from "./demo-store.ts";
import { demoMembers, visibleDemoTravel } from "./demo-travel.ts";
import { localPaymentDay } from "./club-office.ts";
import type { DemoCommand, DemoFixture, DemoTeam, DemoWorkspace } from "./demo-training.ts";

type Response = "accepted" | "declined" | "withdrawn";
export type DemoMatchday = {
  picks: SelectionRow[];
  availability: AvailabilityRow[];
  published: Record<string, string>;
  responses: Record<string, Response>;
};

const epoch = "2026-01-01T00:00:00.000Z";
const responseKey = (eventId: string, playerId: string) => eventId + ":" + playerId;

export function demoSelectionResponse(data: DemoMatchday, eventId: string, playerId: string) {
  return data.responses[responseKey(eventId, playerId)] ?? "pending";
}

export function demoMatchdayEnabled(role: PlatformRole) {
  return can(role, "events.manage") || isFamilyPersona(role);
}

export function seedDemoMatchday(
  organisationId: string,
  teams: readonly DemoTeam[],
  fixtures: readonly DemoFixture[],
): DemoMatchday {
  const picks: SelectionRow[] = [];
  const availability: AvailabilityRow[] = [];
  for (const fixture of fixtures) {
    const team = teams.find((item) => item.id === fixture.home);
    if (!team) continue;
    team.players.forEach((player, index) => {
      if (index < 5) {
        picks.push({
          id: fixture.id + "-pick-" + player.id,
          organisation_id: organisationId,
          event_id: fixture.id,
          player_id: player.id,
          created_at: epoch,
          selected_by: null,
          slot: index < 4 ? "playing" : "reserve",
          batting_order: index < 4 ? index + 1 : null,
          captain: index === 0,
          wicketkeeper: index === 1,
        });
      }
      if (index > 0) {
        availability.push({
          id: fixture.id + "-reply-" + player.id,
          organisation_id: organisationId,
          event_id: fixture.id,
          player_id: player.id,
          status: index === 2 ? "unavailable" : index === 3 ? "maybe" : "available",
          note: null,
          responded_by: null,
          waitlisted_at: null,
          updated_at: epoch,
        });
      }
    });
  }
  return { picks, availability, published: {}, responses: {} };
}

export function demoSelectedHomePlayers(workspace: DemoWorkspace, fixture: DemoFixture) {
  const team = workspace.teams.find((item) => item.id === fixture.home);
  if (!team) return [];
  if (!workspace.matchday.published[fixture.id]) return team.players;
  const picks = orderTeamSheet(
    workspace.matchday.picks.filter(
      (pick) => pick.event_id === fixture.id && pick.slot === "playing",
    ),
  );
  return picks.flatMap((pick) => {
    const player = team.players.find((item) => item.id === pick.player_id);
    return player ? [player] : [];
  });
}

/** Local command boundary using the same production team-sheet rules. Never calls a provider. */
export function applyDemoMatchday(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoMatchday | null {
  const { action, target, value, other, role } = command;
  if (role === "supplier") return null;
  const fixture = workspace.fixtures.find((item) => item.id === target);
  const team = workspace.teams.find((item) => item.id === fixture?.home);
  if (!fixture || !team) return null;
  const data = workspace.matchday;
  const eligible = team.players.map((player) => player.id);
  const scopedPicks = data.picks.filter((pick) => pick.event_id === target);
  const published = data.published[target];
  const manager = can(role, "events.manage");
  const linked = demoLinkedPlayers(workspace, role);
  if (action === "matchday:reply") {
    if (!linked.includes(value) || !eligible.includes(value)) return null;
    if (!["available", "maybe", "unavailable"].includes(other)) return null;
    const previous = data.availability.find(
      (reply) => reply.event_id === target && reply.player_id === value,
    );
    if (previous?.status === other) return null;
    const reply: AvailabilityRow = {
      id: previous?.id ?? "reply-new-" + sequence,
      organisation_id: workspace.id,
      event_id: target,
      player_id: value,
      status: other,
      note: null,
      responded_by: null,
      waitlisted_at: null,
      updated_at: epoch,
    };
    return {
      ...data,
      availability: [...data.availability.filter((item) => item.id !== previous?.id), reply],
    };
  }
  if (action === "matchday:response") {
    if (!linked.includes(value) || !published || !eligible.includes(value)) return null;
    if (!scopedPicks.some((pick) => pick.player_id === value)) return null;
    if (other !== "accepted" && other !== "declined" && other !== "withdrawn") return null;
    const key = responseKey(target, value);
    const previous = data.responses[key];
    if (previous === other || (other === "withdrawn" && previous !== "accepted")) return null;
    return { ...data, responses: { ...data.responses, [key]: other } };
  }
  if (!manager) return null;
  if (action === "matchday:publish") {
    if (published || !/^\d{1,2}$/.test(value)) return null;
    const sideSize = Number(value);
    if (teamSheetPublicationIssues(scopedPicks, eligible, sideSize).length) return null;
    if (!Number.isFinite(Date.parse(other))) return null;
    return { ...data, published: { ...data.published, [target]: other } };
  }
  if (action === "matchday:unpublish") {
    if (!published) return null;
    const revisions = { ...data.published };
    delete revisions[target];
    const responses = Object.fromEntries(
      Object.entries(data.responses).filter(([key]) => !key.startsWith(target + ":")),
    );
    return { ...data, published: revisions, responses };
  }
  if (published || !eligible.includes(value)) return null;
  const previous = scopedPicks.find((pick) => pick.player_id === value);
  if (action === "matchday:slot") {
    if (other === "remove") {
      if (!previous) return null;
      return { ...data, picks: data.picks.filter((pick) => pick.id !== previous.id) };
    }
    if (other !== "playing" && other !== "reserve" && other !== "twelfth") return null;
    if (previous?.slot === other) return null;
    const pick: SelectionRow = {
      id: previous?.id ?? "pick-new-" + sequence,
      organisation_id: workspace.id,
      event_id: target,
      player_id: value,
      created_at: previous?.created_at ?? epoch,
      selected_by: null,
      ...teamPickSlotFields(other, previous ?? null),
    };
    return {
      ...data,
      picks: [...data.picks.filter((item) => item.id !== previous?.id), pick],
    };
  }
  if (!previous) return null;
  if (action === "matchday:order") {
    const [positionText, sideText, ...rest] = other.split(":");
    if (rest.length || !sideText || !/^\d{1,2}$/.test(sideText)) return null;
    const position = positionText === "none" ? null : Number(positionText);
    const sideSize = Number(sideText);
    if (!validBattingPosition(position, sideSize) || previous.batting_order === position)
      return null;
    if (
      position !== null &&
      (previous.slot !== "playing" ||
        !freeBattingPositions(scopedPicks, value, sideSize).includes(position))
    )
      return null;
    return {
      ...data,
      picks: data.picks.map((pick) =>
        pick.id === previous.id ? { ...pick, batting_order: position } : pick,
      ),
    };
  }
  if (action === "matchday:role") {
    if (previous.slot !== "playing" || (other !== "captain" && other !== "wicketkeeper"))
      return null;
    const next = !previous[other];
    return {
      ...data,
      picks: data.picks.map((pick) =>
        pick.event_id === target ? { ...pick, [other]: pick.id === previous.id && next } : pick,
      ),
    };
  }
  return null;
}

/** Complete typed projections for the shared screens, with empty unrelated modules. */
export function projectDemoOffice(
  workspace: DemoWorkspace,
  role: PlatformRole,
  now: number,
  travelView = false,
) {
  const linked = demoLinkedPlayers(workspace, role);
  const manager = can(role, "events.manage");
  const teams = workspace.teams.map((team) => ({
    id: team.id,
    name: team.name,
    shortName: team.name,
    ageGroup: team.id === "team-2" ? "Mixed youth" : "Open",
    playerIds: team.players.map((player) => player.id),
  }));
  const events: ClubEvent[] = workspace.fixtures.flatMap((fixture, index) => {
    const home = teams.find((team) => team.id === fixture.home);
    const away = teams.find((team) => team.id === fixture.away);
    if (
      !home ||
      !away ||
      (!manager &&
        !(travelView && !isFamilyPersona(role)) &&
        !home.playerIds.some((id) => linked.includes(id)))
    )
      return [];
    if (!fixture.startsAt && !["fixture-1", "fixture-2"].includes(fixture.id)) return [];
    const starts = fixture.startsAt ? Date.parse(fixture.startsAt) : now + (index + 2) * 86_400_000;
    return [
      {
        id: fixture.id,
        organisation_id: workspace.id,
        title: home.name + " v " + away.name,
        kind: "match",
        team_id: home.id,
        match_id: null,
        location: workspace.grounds.find((ground) => ground.id === fixture.groundId)?.name ?? null,
        starts_at: new Date(starts).toISOString(),
        ends_at: new Date(starts + 3 * 3_600_000).toISOString(),
        reply_by: new Date(starts - 86_400_000).toISOString(),
        availability_open: true,
        squad_cap: null,
        cancelled_at: null,
        selection_published_at: workspace.matchday.published[fixture.id] ?? null,
        travel_meet_at: workspace.travel.meetings[fixture.id]?.at ?? null,
        travel_meet_point: workspace.travel.meetings[fixture.id]?.point ?? null,
        travel_notes: workspace.travel.meetings[fixture.id]?.notes ?? null,
        notes: null,
        created_by: null,
        created_at: epoch,
        updated_at: epoch,
      },
    ];
  });
  const visibleIds = new Set(events.map((event) => event.id));
  const fixtureData = demoFixtureBuilderData(workspace);
  const club: PlatformDashboardData = {
    organisationId: workspace.id,
    teams,
    players: workspace.teams.flatMap((team) =>
      team.players.map((player) => ({
        id: player.id,
        name: player.name,
        isJunior: player.isJunior === true,
        publicProfile: false,
        teamIds: [team.id],
        career: {
          runs: 0,
          ballsFaced: 0,
          wickets: 0,
          ballsBowled: 0,
          catches: 0,
          stumpings: 0,
          runOuts: 0,
        },
        consent:
          !isFamilyPersona(role) || linked.includes(player.id)
            ? demoConsentFor(workspace, player.id)
            : null,
      })),
    ),
    grounds: workspace.grounds.map((ground) => ({ ...ground, timezone: "Europe/London" })),
    competitions: fixtureData.competitions,
    fixtures: fixtureData.fixtures,
    matches: [],
    members: demoMembers(),
    videoCounts: { total: 0, processing: 0, ready: 0, retentionDue: 0 },
    aiCounts: { queued: 0, reviewRequired: 0, completed: 0 },
    subscription: null,
    unreadNotifications: 0,
    audit: [],
    loadedAt: new Date(now).toISOString(),
  };
  const store = visibleDemoStore(workspace.store, role, workspace.id, linked);
  const travel = visibleDemoTravel(
    workspace.travel,
    role,
    visibleIds,
    localPaymentDay(new Date(now)),
    linked,
  );
  const data: ClubOfficeData = {
    userId: "practice-" + role,
    myPlayerIds: linked,
    events,
    availability: workspace.matchday.availability.filter(
      (reply) => visibleIds.has(reply.event_id) && (manager || linked.includes(reply.player_id)),
    ),
    selections: workspace.matchday.picks.filter(
      (pick) =>
        visibleIds.has(pick.event_id) &&
        (manager || Boolean(workspace.matchday.published[pick.event_id])),
    ),
    ...travel,
    schedules: [],
    charges: [],
    payments: [],
    paymentAccounts: [],
    claims: [],
    grounds: [],
    bookings: [],
    bookableGrounds: [],
    items: store.items,
    orders: store.orders,
    loans: store.loans,
  };
  return { club, data };
}
