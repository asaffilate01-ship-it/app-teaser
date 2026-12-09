import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { brandedEmailRedirect } from "./invite-redirect";
import { deviceAccountMatches } from "./device-limit";
import {
  collectScoringPatches,
  isScoringDuty,
  patchEventTypes,
  readPatchEvent,
  type ScoringDuty,
  type ScoringPatch,
  type ScoringTeamMember,
} from "./scoring-duties";
import { supabase as generatedSupabase } from "@/integrations/supabase/client";
import * as tus from "tus-js-client";
import { cameraUploadFingerprint, matchingCameraUploadMetadata } from "./camera-review";
import type { CricketMatch, Innings, MatchFormat, Team } from "@/lib/cricket";
import { assertInitialScorerRecovery, ScorerRecoveryError } from "@/lib/cloud-scorer-recovery";
import { collectVerifiedDashboardPages, requireDashboardCount } from "@/lib/dashboard-load";
import type { PlatformRole } from "@/lib/platform";
import {
  createOrderedQueueDrainer,
  parsePendingScorerQueue,
  verifyScoringAcknowledgement,
  type PendingScorerQueueEvent,
} from "@/lib/offline-queue";
import { readScorerSnapshot, recoverLatestScorerSnapshot } from "@/lib/scorer-storage";

export interface CloudConfiguration {
  url: string;
  publishableKey: string;
  projectRef: string;
}

export interface OrganisationMembership {
  organisationId: string;
  organisationName: string;
  organisationKind: "club" | "league" | "school" | "academy";
  role: PlatformRole;
}

export interface MatchEventEnvelope {
  id: string;
  matchId: string;
  sequence: number;
  clientEventId: string;
  deviceId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt: string;
  recordedAt: string;
  recordedBy: string;
}

export interface CameraPresence {
  deviceId: string;
  label: string;
  angle: string;
  batteryPercent?: number;
  signal?: "good" | "fair" | "poor";
  recording: boolean;
  clockOffsetMs: number;
  lastSeenAt: string;
}

function matchEventEnvelope(row: Record<string, unknown>): MatchEventEnvelope {
  return {
    id: String(row["id"]),
    matchId: String(row["match_id"] ?? row["matchId"]),
    sequence: Number(row["sequence"]),
    clientEventId: String(row["client_event_id"] ?? row["clientEventId"]),
    deviceId: String(row["device_id"] ?? row["deviceId"]),
    eventType: String(row["event_type"] ?? row["eventType"]),
    payload: (row["payload"] ?? {}) as Record<string, unknown>,
    occurredAt: String(row["occurred_at"] ?? row["occurredAt"]),
    recordedAt: String(row["recorded_at"] ?? row["recordedAt"]),
    recordedBy: String(row["recorded_by"] ?? row["recordedBy"]),
  };
}

const cloudUrl = import.meta.env["VITE_SUPABASE_URL"]?.trim() ?? "";
const cloudKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim() ?? "";
let browserClient: SupabaseClient | undefined;

export function cloudConfiguration(): CloudConfiguration | null {
  if (!cloudUrl || !cloudKey) return null;
  try {
    const host = new URL(cloudUrl).hostname;
    return {
      url: cloudUrl,
      publishableKey: cloudKey,
      projectRef: host.split(".")[0] ?? host,
    };
  } catch {
    return null;
  }
}

export function isCloudConfigured(): boolean {
  return cloudConfiguration() !== null;
}

export function getCloudClient(): SupabaseClient {
  const configuration = cloudConfiguration();
  if (!configuration) {
    throw new Error("CricLume Cloud is briefly unavailable. Please refresh in a moment.");
  }
  // Share the generated Lovable Cloud client so Google sign-in, email links and
  // every data call use one session and the publishable-key request shim.
  if (!browserClient) browserClient = generatedSupabase as unknown as SupabaseClient;
  return browserClient;
}

export async function currentCloudSession(): Promise<Session | null> {
  if (!isCloudConfigured()) return null;
  const { data, error } = await getCloudClient().auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function requestSignInLink(email: string, redirectTo: string): Promise<void> {
  const { error } = await getCloudClient().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: brandedEmailRedirect(redirectTo), shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function signOutCloud(): Promise<void> {
  const { error } = await getCloudClient().auth.signOut();
  if (error) throw error;
}

export async function listOrganisationMemberships(
  expectedUserId?: string,
): Promise<OrganisationMembership[]> {
  const client = getCloudClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (expectedUserId && !deviceAccountMatches(expectedUserId, auth.user?.id))
    throw new Error("The signed-in account changed. Retry organisation access.");
  if (!auth.user) return [];
  // Members can see their club-mates' rows, so only take the signed-in person's own memberships.
  const { data, error } = await client
    .from("organisation_members")
    .select("organisation_id, role, organisations!inner(name, kind)")
    .eq("user_id", auth.user.id)
    .eq("status", "active");
  if (error) throw error;
  return (data ?? []).map((row) => {
    const organisation = row.organisations as unknown as {
      name: string;
      kind: OrganisationMembership["organisationKind"];
    };
    return {
      organisationId: row.organisation_id as string,
      organisationName: organisation.name,
      organisationKind: organisation.kind,
      role: row.role as PlatformRole,
    };
  });
}

function cloudMatchStatus(value: unknown): CricketMatch["status"] {
  if (value === "completed") return "completed";
  if (value === "innings_break") return "innings-break";
  return "live";
}

function positiveInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function formatForSettings(overs: number | null, inningsPerSide: number): MatchFormat {
  if (inningsPerSide === 2) return "Multi-day";
  if (overs === 10) return "T10";
  if (overs === 20) return "T20";
  if (overs === 50) return "ODI";
  return "Club";
}

/** This browser's stable scorer ID; every queued change carries it. */
export function scoringDeviceId(): string {
  const key = "criclume:scoring-device-id";
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
  } catch {
    // Some mobile browsers block persistent storage: scoring still works in memory.
  }
  const next = crypto.randomUUID();
  try {
    localStorage.setItem(key, next);
  } catch {
    // Do not crash the scorer if browser storage is unavailable.
  }
  return next;
}

/** Which device sent the newest change the cloud accepted for this match (null when none yet). */
export async function latestCloudEventDevice(matchId: string): Promise<string | null> {
  const { data, error } = await getCloudClient()
    .from("match_events")
    .select("device_id")
    .eq("match_id", matchId)
    .order("sequence", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = (data ?? [])[0] as { device_id?: unknown } | undefined;
  return typeof row?.device_id === "string" ? row.device_id : null;
}

export async function loadCloudMatchSnapshot(matchId: string): Promise<CricketMatch> {
  const client = getCloudClient();
  const snapshot = await recoverLatestScorerSnapshot(matchId, async (before, limit) => {
    let query = client.from("match_events").select("sequence,payload").eq("match_id", matchId);
    if (before !== null) query = query.lt("sequence", before);
    const { data, error } = await query.order("sequence", { ascending: false }).limit(limit);
    if (error) throw error;
    return (data ?? []) as { sequence: number; payload: unknown }[];
  });
  if (snapshot) return snapshot;

  const { data: match, error: matchError } = await client
    .from("matches")
    .select(
      "id,status,created_at,updated_at,scheduled_at,started_at,weather,live_state,home_team_id,away_team_id,ground_id,rule_version_id",
    )
    .eq("id", matchId)
    .single();
  if (matchError) throw matchError;

  const teamIds = [match.home_team_id as string, match.away_team_id as string];
  const [teamsResult, squadRows, inningsRows, deliveriesResult, groundResult, ruleResult] =
    await Promise.all([
      client.from("teams").select("id,name").in("id", teamIds),
      collectVerifiedDashboardPages(async (from, to) => {
        const result = await client
          .from("match_squads")
          .select("team_id,player_id,batting_position", { count: "exact" })
          .eq("match_id", matchId)
          .order("team_id")
          .order("player_id")
          .range(from, to);
        return {
          ...result,
          data:
            result.data?.map((row) => ({
              ...row,
              id: JSON.stringify([row.team_id, row.player_id]),
            })) ?? null,
        };
      }),
      collectVerifiedDashboardPages((from, to) =>
        client
          .from("innings")
          .select(
            "id,innings_number,batting_team_id,bowling_team_id,status,runs,wickets,legal_balls,target",
            { count: "exact" },
          )
          .eq("match_id", matchId)
          .order("innings_number")
          .order("id")
          .range(from, to),
      ),
      // Even a voided delivery is evidence that this is no longer a pristine setup.
      client
        .from("deliveries")
        .select("id", { count: "exact", head: true })
        .eq("match_id", matchId),
      match.ground_id
        ? client.from("grounds").select("name").eq("id", match.ground_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      match.rule_version_id
        ? client
            .from("competition_rule_versions")
            .select("rules,rain_method")
            .eq("id", match.rule_version_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

  for (const result of [teamsResult, groundResult, ruleResult]) {
    if (result.error) throw result.error;
  }
  assertInitialScorerRecovery({
    status: match.status,
    home: teamIds[0]!,
    away: teamIds[1]!,
    innings: inningsRows,
    deliveryCount: requireDashboardCount(deliveriesResult),
    state: match.live_state,
  });
  if (
    teamsResult.data?.length !== 2 ||
    !teamIds.every((id) => teamsResult.data?.some((team) => team.id === id)) ||
    squadRows.some((row) => !teamIds.includes(row.team_id) || !row.player_id) ||
    new Set(squadRows.map((row) => row.player_id)).size !== squadRows.length ||
    (match.rule_version_id && !ruleResult.data)
  )
    throw new ScorerRecoveryError("The initial cloud match setup could not be verified.");

  const playerIds = squadRows.map((row) => row.player_id as string);
  const { data: playerRows, error: playerError } = playerIds.length
    ? await client.from("players").select("id,display_name").in("id", playerIds)
    : { data: [], error: null };
  if (playerError) throw playerError;
  const playerNames = new Map(
    (playerRows ?? []).map((row) => [row.id as string, row.display_name as string]),
  );

  const teamsById = new Map((teamsResult.data ?? []).map((row) => [row.id as string, row]));
  const teams = teamIds.map<Team>((teamId) => {
    const team = teamsById.get(teamId);
    const players = squadRows
      .filter((row) => row.team_id === teamId)
      .sort(
        (left, right) =>
          Number(left.batting_position ?? 999) - Number(right.batting_position ?? 999),
      )
      .map((row) => ({
        id: row.player_id as string,
        name: playerNames.get(row.player_id as string) ?? "Registered player",
      }));
    return { id: teamId, name: (team?.name as string | undefined) ?? "Team", players };
  }) as [Team, Team];
  if (teams.some((team) => team.players.length < 2)) {
    throw new Error("Both cloud squads need at least two registered players before scoring.");
  }

  const liveState = (match.live_state ?? {}) as Record<string, unknown>;
  const liveSettings = (liveState["settings"] ?? {}) as Record<string, unknown>;
  const ruleSettings = {
    ...((ruleResult.data?.rules ?? {}) as Record<string, unknown>),
    rain_method: ruleResult.data?.rain_method ?? null,
  } as Record<string, unknown>;
  const rawOvers = liveSettings["oversPerInnings"] ?? ruleSettings["oversPerInnings"];
  const oversPerInnings = rawOvers == null ? null : positiveInteger(rawOvers, 20);
  const inningsPerSide =
    positiveInteger(liveSettings["inningsPerSide"] ?? ruleSettings["inningsPerSide"], 1) === 2
      ? 2
      : 1;
  const ballsPerOver = positiveInteger(
    liveSettings["ballsPerOver"] ?? ruleSettings["ballsPerOver"],
    6,
  );
  const innings = inningsRows.map<Innings>((row) => {
    const battingTeam = teams.find((team) => team.id === row.batting_team_id)!;
    const bowlingTeam = teams.find((team) => team.id === row.bowling_team_id)!;
    return {
      id: row.id as string,
      number: Number(row.innings_number),
      battingTeamId: row.batting_team_id as string,
      bowlingTeamId: row.bowling_team_id as string,
      strikerId: battingTeam.players[0]!.id,
      nonStrikerId: battingTeam.players[1]!.id,
      bowlerId: bowlingTeam.players[0]!.id,
      end: "Pavilion",
      status: "live",
      deliveries: [],
    };
  });
  if (innings.length === 0) throw new Error("The cloud match has no innings workspace.");

  const weather = (match.weather ?? {}) as Record<string, unknown>;
  const reconstructed: CricketMatch = {
    id: matchId,
    createdAt: match.created_at as string,
    updatedAt: match.updated_at as string,
    status: cloudMatchStatus(match.status),
    settings: {
      format: formatForSettings(oversPerInnings, inningsPerSide),
      oversPerInnings,
      inningsPerSide,
      ballsPerOver,
      ground: (groundResult.data?.name as string | undefined) ?? "Ground not selected",
      weather: (weather["summary"] as string | undefined) ?? "Not recorded",
      startTime:
        (match.started_at as string | null) ??
        (match.scheduled_at as string | null) ??
        (match.created_at as string),
      rules: cloudRules(liveSettings, ruleSettings),
    },
    teams,
    innings,
    ...(cloudRain(liveState["rain"]) ? { rain: cloudRain(liveState["rain"])! } : {}),
    ...(cloudDays(liveState["days"]) ? { days: cloudDays(liveState["days"])! } : {}),
  };
  const { data: latest, error: latestError } = await client
    .from("matches")
    .select("id,updated_at,status,home_team_id,away_team_id,live_state,rule_version_id")
    .eq("id", matchId)
    .single();
  if (latestError) throw latestError;
  if (
    !latest ||
    latest.id !== matchId ||
    latest.updated_at !== match.updated_at ||
    latest.status !== match.status ||
    latest.home_team_id !== match.home_team_id ||
    latest.away_team_id !== match.away_team_id ||
    latest.rule_version_id !== match.rule_version_id ||
    JSON.stringify(latest.live_state) !== JSON.stringify(match.live_state)
  )
    throw new ScorerRecoveryError(
      "The match changed during setup recovery. Reopen the cloud match.",
    );
  const finalCount = requireDashboardCount(
    await client
      .from("deliveries")
      .select("id", { count: "exact", head: true })
      .eq("match_id", matchId),
  );
  if (finalCount !== 0) throw new ScorerRecoveryError();
  const validated = readScorerSnapshot(reconstructed, matchId);
  if (!validated) throw new Error("The cloud match contains incomplete scoring data.");
  return validated;
}

function storageQueueKey(matchId: string): string {
  return `criclume:cloud-queue:${matchId}`;
}

export type PendingMatchEvent = PendingScorerQueueEvent;

export async function recordCanonicalDelivery(input: {
  matchId: string;
  inningsId: string;
  clientEventId: string;
  deviceId: string;
  delivery: Record<string, unknown>;
  matchSnapshot: Record<string, unknown>;
  liveState: Record<string, unknown>;
  occurredAt: string;
}): Promise<MatchEventEnvelope> {
  const { data, error } = await getCloudClient().rpc("record_delivery_v2", {
    p_match_id: input.matchId,
    p_innings_id: input.inningsId,
    p_client_event_id: input.clientEventId,
    p_device_id: input.deviceId,
    p_delivery: input.delivery,
    p_match_snapshot: input.matchSnapshot,
    p_live_state: input.liveState,
    p_occurred_at: input.occurredAt,
  });
  if (error) throw error;
  return matchEventEnvelope(data as Record<string, unknown>);
}

export async function voidLastCanonicalDelivery(input: {
  matchId: string;
  inningsId: string;
  clientEventId: string;
  deviceId: string;
  matchSnapshot: Record<string, unknown>;
  liveState: Record<string, unknown>;
  occurredAt: string;
}): Promise<MatchEventEnvelope> {
  const { data, error } = await getCloudClient().rpc("void_last_delivery_v1", {
    p_match_id: input.matchId,
    p_innings_id: input.inningsId,
    p_client_event_id: input.clientEventId,
    p_device_id: input.deviceId,
    p_match_snapshot: input.matchSnapshot,
    p_live_state: input.liveState,
    p_occurred_at: input.occurredAt,
  });
  if (error) throw error;
  return matchEventEnvelope(data as Record<string, unknown>);
}

export function readPendingEvents(matchId: string): PendingMatchEvent[] {
  if (typeof window === "undefined") return [];
  return parsePendingScorerQueue(localStorage.getItem(storageQueueKey(matchId)), matchId);
}

/** Recovery-only: never parse, clear or upload potentially damaged local scoring data. */
export function readRawPendingEventQueue(matchId: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(storageQueueKey(matchId));
}

export function queuePendingEvent(event: PendingMatchEvent): void {
  if (typeof window === "undefined") return;
  const pending = readPendingEvents(event.matchId);
  if (!pending.some((item) => item.clientEventId === event.clientEventId)) pending.push(event);
  localStorage.setItem(storageQueueKey(event.matchId), JSON.stringify(pending));
}

function persistPendingEvents(matchId: string, events: PendingMatchEvent[]): void {
  if (typeof window === "undefined") return;
  if (events.length === 0) localStorage.removeItem(storageQueueKey(matchId));
  else localStorage.setItem(storageQueueKey(matchId), JSON.stringify(events));
}

export async function appendMatchEvent(event: PendingMatchEvent): Promise<MatchEventEnvelope> {
  try {
    if (event.eventType === "delivery.recorded") {
      const inningsId = event.payload["inningsId"];
      const delivery = event.payload["delivery"];
      const matchSnapshot = event.payload["matchSnapshot"];
      const liveState = event.payload["liveState"];
      if (
        typeof inningsId !== "string" ||
        !delivery ||
        typeof delivery !== "object" ||
        !matchSnapshot ||
        typeof matchSnapshot !== "object" ||
        !liveState ||
        typeof liveState !== "object"
      ) {
        throw new Error("Canonical delivery event is incomplete.");
      }
      return await recordCanonicalDelivery({
        matchId: event.matchId,
        inningsId,
        clientEventId: event.clientEventId,
        deviceId: event.deviceId,
        delivery: delivery as Record<string, unknown>,
        matchSnapshot: matchSnapshot as Record<string, unknown>,
        liveState: liveState as Record<string, unknown>,
        occurredAt: event.occurredAt,
      });
    }
    if (event.eventType === "delivery.voided") {
      const inningsId = event.payload["inningsId"];
      const matchSnapshot = event.payload["matchSnapshot"];
      const liveState = event.payload["liveState"];
      if (
        typeof inningsId !== "string" ||
        !matchSnapshot ||
        typeof matchSnapshot !== "object" ||
        !liveState ||
        typeof liveState !== "object"
      ) {
        throw new Error("Delivery correction event is incomplete.");
      }
      return await voidLastCanonicalDelivery({
        matchId: event.matchId,
        inningsId,
        clientEventId: event.clientEventId,
        deviceId: event.deviceId,
        matchSnapshot: matchSnapshot as Record<string, unknown>,
        liveState: liveState as Record<string, unknown>,
        occurredAt: event.occurredAt,
      });
    }
    if (event.eventType === "delivery.corrected") {
      // A change to an earlier ball: the server checks the scorer's duty and the squad, then updates the totals.
      const delivery = event.payload["delivery"] as Record<string, unknown> | undefined;
      if (
        !delivery ||
        typeof event.payload["inningsId"] !== "string" ||
        typeof delivery["id"] !== "string"
      ) {
        throw new Error("Ball correction event is incomplete.");
      }
      const { data, error } = await getCloudClient().rpc("correct_delivery_v1", {
        p_match_id: event.matchId,
        p_innings_id: String(event.payload["inningsId"]),
        p_delivery_id: String(delivery["id"]),
        p_client_event_id: event.clientEventId,
        p_device_id: event.deviceId,
        p_delivery: delivery as never,
        p_renumber: (event.payload["renumber"] ?? []) as never,
        p_match_snapshot: event.payload["matchSnapshot"] as never,
        p_live_state: event.payload["liveState"] as never,
        p_occurred_at: event.occurredAt,
      });
      if (error) throw error;
      return matchEventEnvelope(data as Record<string, unknown>);
    }
    if (event.eventType === "delivery.tagged") {
      // Bowling & fielding scorer: the server checks the duty, the ball and the fielder.
      const { data, error } = await getCloudClient().rpc("tag_delivery_v1", {
        p_match_id: event.matchId,
        p_innings_id: String(event.payload["inningsId"]),
        p_delivery_id: String(event.payload["deliveryId"]),
        p_client_event_id: event.clientEventId,
        p_device_id: event.deviceId,
        p_tag: (event.payload["tag"] ?? {}) as never,
        p_occurred_at: event.occurredAt,
      });
      if (error) throw error;
      return matchEventEnvelope(data as Record<string, unknown>);
    }
    const inningsStart = event.payload["inningsStart"] as Record<string, unknown> | undefined;
    if (event.eventType === "innings.started" && inningsStart && typeof inningsStart === "object") {
      // Started on the phone (possibly offline): the server creates the innings with the phone's ID,
      // so later balls in the queue already point at the right innings.
      const { data, error } = await getCloudClient().rpc("start_match_innings_v2", {
        p_match_id: event.matchId,
        p_innings_id: String(inningsStart["inningsId"]),
        p_innings_number: Number(inningsStart["inningsNumber"]),
        p_batting_team_id: String(inningsStart["battingTeamId"]),
        p_bowling_team_id: String(inningsStart["bowlingTeamId"]),
        p_client_event_id: event.clientEventId,
        p_device_id: event.deviceId,
        p_match_snapshot: event.payload["matchSnapshot"] as never,
        p_live_state: event.payload["liveState"] as never,
        p_occurred_at: event.occurredAt,
      });
      if (error) throw error;
      return matchEventEnvelope(data as Record<string, unknown>);
    }
    const { data, error } = await getCloudClient().rpc("append_match_event", {
      p_match_id: event.matchId,
      p_client_event_id: event.clientEventId,
      p_device_id: event.deviceId,
      p_event_type: event.eventType,
      p_payload: event.payload,
      p_occurred_at: event.occurredAt,
    });
    if (error) throw error;
    return matchEventEnvelope(data as Record<string, unknown>);
  } catch (error) {
    queuePendingEvent(event);
    throw error;
  }
}

// All scorer publishes enqueue first; reconnect and publish share this drain.
const drainInThisTab = createOrderedQueueDrainer<PendingMatchEvent>({
  read: readPendingEvents,
  write: persistPendingEvents,
  send: async (event) => {
    const receipt = await appendMatchEvent(event);
    verifyScoringAcknowledgement(event, receipt);
    return receipt;
  },
});

/** One sender per match across every open tab of this browser, so saved changes go up strictly in order. */
export async function flushPendingEvents(
  matchId: string,
): Promise<Awaited<ReturnType<typeof drainInThisTab>>> {
  const locks =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { locks?: LockManager }).locks
      : undefined;
  if (!locks?.request) return await drainInThisTab(matchId);
  // Await the Web Locks callback's promise so the public return type remains
  // the settled receipt, not Promise<Promise<QueueDrainResult>>.
  return await locks.request(`criclume-sync:${matchId}`, () => drainInThisTab(matchId));
}

export function subscribeToMatchEvents(
  matchId: string,
  onEvent: (event: MatchEventEnvelope) => void,
  onStatus?: (status: string) => void,
): () => void {
  const client = getCloudClient();
  const channel = client
    .channel(`match:${matchId}:events`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "match_events",
        filter: `match_id=eq.${matchId}`,
      },
      (message) => onEvent(matchEventEnvelope(message.new as Record<string, unknown>)),
    )
    .subscribe((status) => onStatus?.(status));
  return () => {
    void client.removeChannel(channel);
  };
}

export async function joinCameraPresence(
  roomId: string,
  presence: CameraPresence,
  onPresence: (devices: CameraPresence[]) => void,
  onCommand: (command: Record<string, unknown>) => void,
): Promise<{ leave: () => void; update: (next: CameraPresence) => Promise<void> }> {
  const client = getCloudClient();
  await client.realtime.setAuth();
  const channel = client.channel(`camera:${roomId}`, {
    config: { private: true, presence: { key: presence.deviceId } },
  });

  channel
    .on("presence", { event: "sync" }, () => {
      const states = Object.values(channel.presenceState()).flat() as unknown as CameraPresence[];
      onPresence(states);
    })
    .on("broadcast", { event: "director-command" }, ({ payload }) => onCommand(payload))
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED") await channel.track(presence);
    });

  return {
    leave: () => {
      void client.removeChannel(channel);
    },
    update: async (next) => {
      await channel.track(next);
    },
  };
}

export async function uploadVideoResumably(input: {
  roomId: string;
  organisationId: string;
  assetId: string;
  file: File | Blob;
  contentType: string;
  onProgress?: (uploaded: number, total: number) => void;
}): Promise<string> {
  const configuration = cloudConfiguration();
  if (!configuration)
    throw new Error("CricLume Cloud is briefly unavailable. Please refresh in a moment.");
  const { data } = await getCloudClient().auth.getSession();
  if (!data.session) throw new Error("Sign in before uploading video.");
  const session = data.session;
  const extension = input.contentType.includes("mp4") ? "mp4" : "webm";
  const objectName = `${input.organisationId}/${input.roomId}/${input.assetId}/source.${extension}`;

  const fingerprint = cameraUploadFingerprint({
    projectRef: configuration.projectRef,
    userId: session.user.id,
    objectName,
    size: input.file.size,
    contentType: input.contentType,
  });

  return await new Promise((resolve, reject) => {
    const upload = new tus.Upload(input.file, {
      fingerprint: async () => fingerprint,
      endpoint: `https://${configuration.projectRef}.storage.supabase.co/storage/v1/upload/resumable`,
      retryDelays: [0, 3_000, 5_000, 10_000, 20_000],
      headers: { authorization: `Bearer ${session.access_token}` },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: "match-video",
        objectName,
        contentType: input.contentType,
        cacheControl: "3600",
      },
      onError: reject,
      onProgress: (uploaded, total) => input.onProgress?.(uploaded, total),
      onSuccess: () => resolve(objectName),
    });
    void upload
      .findPreviousUploads()
      .then((previous) => {
        const matching = previous.find((entry) =>
          matchingCameraUploadMetadata(entry.metadata, objectName, input.contentType),
        );
        if (previous.length > 0 && !matching)
          throw new Error("Saved upload destination could not be verified.");
        if (matching) upload.resumeFromPreviousUpload(matching);
        upload.start();
      })
      .catch(reject);
  });
}

export async function invokePlatformFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await getCloudClient().functions.invoke(name, { body });
  if (error) throw error;
  return data as T;
}

const rainMethodIds = ["arr", "mpo", "dls", "manual"] as const;
type CloudRainMethod = (typeof rainMethodIds)[number];
const asRainMethod = (value: unknown): CloudRainMethod | undefined =>
  rainMethodIds.find((id) => id === value);
const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** Match rules from the latest live state, falling back to the competition's rules. */
function cloudRules(live: Record<string, unknown>, league: Record<string, unknown>) {
  const pick = (key: string) => (key in live ? live[key] : league[key]);
  const followOn = finiteOrNull(pick("followOnLead"));
  const rainMethod = asRainMethod(pick("rainMethod")) ?? asRainMethod(league["rain_method"]);
  const days = finiteOrNull(pick("days"));
  return {
    freeHit: Boolean(pick("freeHit")),
    superOver: Boolean(pick("superOver")),
    lastManStands: Boolean(pick("lastManStands")),
    ...(followOn !== null ? { followOnLead: followOn } : {}),
    ...(rainMethod ? { rainMethod } : {}),
    ...(days !== null && days >= 1 && days <= 5 ? { days: Math.round(days) } : {}),
  };
}

/** Multi-day state saved in live state, validated field by field. */
function cloudDays(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const current = finiteOrNull(raw["current"]);
  if (current === null || current < 1) return null;
  const closes = (Array.isArray(raw["closes"]) ? raw["closes"] : []).flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const close = item as Record<string, unknown>;
    const day = finiteOrNull(close["day"]);
    const runs = finiteOrNull(close["runs"]);
    const wickets = finiteOrNull(close["wickets"]);
    const inningsIndex = finiteOrNull(close["inningsIndex"]);
    if (day === null || runs === null || wickets === null || inningsIndex === null) return [];
    return [
      {
        day,
        runs,
        wickets,
        inningsIndex,
        battingTeamId: String(close["battingTeamId"] ?? ""),
        overs: String(close["overs"] ?? "0.0"),
        ...(typeof close["note"] === "string" ? { note: close["note"].slice(0, 120) } : {}),
        at: String(close["at"] ?? ""),
      },
    ];
  });
  return {
    current,
    atStumps: raw["atStumps"] === true,
    closes,
    ...(raw["timeUp"] === true ? { timeUp: true } : {}),
  };
}

/** Rain interruption saved in live state, validated field by field. */
function cloudRain(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const method = asRainMethod(raw["method"]);
  if (!method) return null;
  return {
    method,
    revisedOvers: finiteOrNull(raw["revisedOvers"]),
    officialTarget: finiteOrNull(raw["officialTarget"]),
    officialPar: finiteOrNull(raw["officialPar"]),
    abandoned: raw["abandoned"] === true,
    minOversForResult: finiteOrNull(raw["minOversForResult"]),
  };
}

/* ---------- Scoring duties (who does what for one match) ---------- */

/** The signed-in person's duties for this match, as the server sees them. */
export async function fetchMyMatchDuties(matchId: string): Promise<ScoringDuty[]> {
  const { data, error } = await getCloudClient().rpc("my_match_duties", { p_match_id: matchId });
  if (error) throw error;
  if (!Array.isArray(data) || !data.every(isScoringDuty))
    throw new Error("Scoring duties could not be verified.");
  return data;
}

/** Scoring team for a match plus club members who could be added. Scoring team members only. */
export async function fetchScoringTeam(matchId: string): Promise<ScoringTeamMember[]> {
  const { data, error } = await getCloudClient().rpc("match_scoring_team", { p_match_id: matchId });
  if (error) throw error;
  return ((data as Record<string, unknown>[] | null) ?? []).map((row) => ({
    userId: String(row["user_id"]),
    name: String(row["display_name"] ?? "Club member"),
    clubRole: String(row["club_role"] ?? ""),
    duties: ((row["duties"] as unknown[] | null) ?? []).filter(isScoringDuty),
    alwaysFull: Boolean(row["always_full"]),
  }));
}

export async function setScoringDuty(input: {
  matchId: string;
  userId: string;
  duty: ScoringDuty;
  enabled: boolean;
}): Promise<void> {
  const { error } = await getCloudClient().rpc("set_match_scoring_duty", {
    p_match_id: input.matchId,
    p_user_id: input.userId,
    p_duty: input.duty,
    p_enabled: input.enabled,
  });
  if (error) throw error;
}

/** Bowling & fielding notes the cloud accepted after a given point (used to catch up after a gap). */
export async function loadScoringPatches(
  matchId: string,
  afterSequence = 0,
): Promise<ScoringPatch[]> {
  return collectScoringPatches(afterSequence, async (after, limit) => {
    const { data, error } = await getCloudClient()
      .from("match_events")
      .select("sequence,event_type,payload,occurred_at")
      .eq("match_id", matchId)
      .in("event_type", [...patchEventTypes])
      .gt("sequence", after)
      .order("sequence", { ascending: true })
      .limit(limit);
    if (error) throw error;
    return ((data as Record<string, unknown>[] | null) ?? []).map((row) => {
      const patch = readPatchEvent({
        eventType: String(row["event_type"]),
        sequence: Number(row["sequence"]),
        occurredAt: String(row["occurred_at"]),
        payload: (row["payload"] ?? {}) as Record<string, unknown>,
      });
      if (!patch) throw new Error("Invalid accepted fielding event. Request scorer review.");
      return patch;
    });
  });
}

/** Adds a new player to a team's squad for this match (scorers only; their own club's teams). Returns the player id. */
export async function addCloudSquadPlayer(
  matchId: string,
  teamId: string,
  name: string,
): Promise<string> {
  const { data, error } = await getCloudClient().rpc("add_match_squad_player", {
    p_match_id: matchId,
    p_team_id: teamId,
    p_name: name,
  });
  if (error) throw new Error(error.message.replace(/^.*?ERROR:\s*/i, ""));
  return String(data);
}
