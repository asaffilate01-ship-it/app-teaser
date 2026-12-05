import type { DriverRow, GuardianLink, RideBooking, RideOffer } from "./club-office-cloud.ts";
import { rideBlocker, seatsLeft, type BookingStatus } from "./club-office.ts";
import {
  linkedTravelGuardian,
  seatRequestAllowed,
  seatTransitionAllowed,
  validTravelOffer,
} from "./club-travel.ts";
import { demoFeePlayer } from "./demo-finance.ts";
import { demoLinkedPlayers, demoIsJunior, isFamilyPersona } from "./demo-family.ts";
import { can, platformRoles, roleLabels, type PlatformRole } from "./platform.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";

type Meeting = { point: string | null; at: string | null; notes: string | null };
export type DemoTravel = {
  meetings: Record<string, Meeting>;
  rides: RideOffer[];
  bookings: RideBooking[];
  drivers: DriverRow[];
  guardians: GuardianLink[];
};
const epoch = "2026-01-01T00:00:00.000Z";
const juniorId = "team-2-player-1";
const user = (role: PlatformRole) => "practice-" + role;

export const demoMembers = () =>
  platformRoles.map((role) => ({
    userId: user(role),
    role,
    status: "active",
    joinedAt: epoch,
    displayName: "Practice " + roleLabels[role],
  }));

export function seedDemoTravel(organisationId: string): DemoTravel {
  return {
    meetings: {},
    rides: ["fixture-1", "fixture-2"].map((eventId, index) => ({
      id: "practice-ride-" + (index + 1),
      organisation_id: organisationId,
      event_id: eventId,
      driver_user_id: user("team_manager"),
      seats: 3,
      direction: "both",
      meet_point: "Fictional pavilion entrance",
      departs_at: null,
      cancelled_at: null,
      created_at: epoch,
      note: null,
    })),
    bookings: [],
    drivers: [],
    guardians: [
      {
        id: "practice-guardian",
        organisation_id: organisationId,
        player_id: juniorId,
        user_id: user("viewer"),
        relationship: "parent",
        added_by: null,
        created_at: epoch,
      },
    ],
  };
}

function realDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function decode(raw: string, count: number): unknown[] | null {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) && value.length === count ? value : null;
  } catch {
    return null;
  }
}

function textOrNull(value: unknown, maximum: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= maximum);
}

function isoOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
}

export function approvedDemoDrivers(travel: DemoTravel, today: string): string[] {
  return travel.drivers
    .filter((driver) => !driver.revoked_at && (!driver.expires_on || driver.expires_on >= today))
    .map((driver) => driver.user_id);
}

export function demoSeatCounts(travel: DemoTravel): Record<string, number> {
  return Object.fromEntries(
    travel.rides.map((ride) => [
      ride.id,
      ride.cancelled_at
        ? 0
        : seatsLeft(
            ride.seats,
            travel.bookings
              .filter((booking) => booking.ride_id === ride.id)
              .map((booking) => ({ status: booking.status as BookingStatus })),
          ),
    ]),
  );
}

export function visibleDemoTravel(
  travel: DemoTravel,
  role: PlatformRole,
  eventIds: ReadonlySet<string>,
  today: string,
  linked: readonly string[] = demoFeePlayer(role) ? [demoFeePlayer(role)!] : [],
) {
  const manager = can(role, "travel.manage");
  const rides = travel.rides.filter((ride) => eventIds.has(ride.event_id));
  const rideIds = new Set(rides.map((ride) => ride.id));
  const mine = new Set(
    rides.filter((ride) => ride.driver_user_id === user(role)).map((ride) => ride.id),
  );
  const approved = new Set(approvedDemoDrivers(travel, today));
  return {
    rides,
    rideBookings: travel.bookings.filter(
      (booking) =>
        rideIds.has(booking.ride_id) &&
        (manager || mine.has(booking.ride_id) || linked.includes(booking.player_id)),
    ),
    drivers: can(role, "drivers.approve") ? travel.drivers : [],
    approvedDriverIds: [...approved],
    guardians: travel.guardians.filter((link) => can(role, "guardians.manage") || link.user_id === user(role)),
  };
}

/** Exercise the production travel rules using only local fictional identities. */
export function applyDemoTravel(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoTravel | null {
  if (command.role === "supplier") return null;
  const { action, target, value, other, role } = command;
  const travel = workspace.travel;
  const manager = can(role, "travel.manage");
  const linked = demoLinkedPlayers(workspace, role);
  const actor = user(role);

  if (action === "travel:approve") {
    if (
      !can(role, "drivers.approve") ||
      !realDay(other) ||
      !demoMembers().some((member) => member.userId === target)
    )
      return null;
    const input = decode(value, 2);
    if (!input) return null;
    const [expires, checks] = input;
    if (
      (expires !== null && (!realDay(expires) || expires < other)) ||
      typeof checks !== "string" ||
      !checks.trim() ||
      checks.length > 300
    )
      return null;
    const previous = travel.drivers.find((driver) => driver.user_id === target);
    const driver: DriverRow = {
      id: previous?.id ?? "driver-new-" + sequence,
      organisation_id: workspace.id,
      user_id: target,
      approved_by: actor,
      approved_at: other + "T12:00:00Z",
      checks_note: checks.trim(),
      expires_on: expires,
      revoked_at: null,
    };
    return {
      ...travel,
      drivers: [...travel.drivers.filter((item) => item.id !== previous?.id), driver],
    };
  }
  if (action === "travel:revoke") {
    if (!can(role, "drivers.approve") || !realDay(other)) return null;
    const driver = travel.drivers.find((item) => item.id === target && !item.revoked_at);
    if (!driver) return null;
    const rides = new Set(
      travel.rides.filter((ride) => ride.driver_user_id === driver.user_id).map((ride) => ride.id),
    );
    return {
      ...travel,
      drivers: travel.drivers.map((item) =>
        item.id === target ? { ...item, revoked_at: other + "T12:00:00Z" } : item,
      ),
      bookings: travel.bookings.map((item) =>
        rides.has(item.ride_id) &&
        demoIsJunior(workspace, item.player_id) &&
        ["requested", "confirmed"].includes(item.status)
          ? { ...item, status: "cancelled" }
          : item,
      ),
    };
  }
  if (action === "travel:plan" || action === "travel:offer") {
    const fixture = workspace.fixtures.find((item) => item.id === target);
    const team = workspace.teams.find((item) => item.id === fixture?.home);
    if (!fixture || !team) return null;
    if (isFamilyPersona(role) && !team.players.some((player) => linked.includes(player.id))) return null;
    if (action === "travel:plan") {
      if (!manager) return null;
      const input = decode(value, 3);
      if (!input) return null;
      const [point, at, notes] = input;
      if (!textOrNull(point, 200) || !isoOrNull(at) || !textOrNull(notes, 600)) return null;
      return { ...travel, meetings: { ...travel.meetings, [target]: { point, at, notes } } };
    }
    const input = decode(value, 4);
    if (!input || travel.rides.length >= 100) return null;
    const [seats, direction, point, departs] = input;
    if (
      typeof seats !== "number" ||
      typeof direction !== "string" ||
      typeof point !== "string" ||
      !isoOrNull(departs)
    )
      return null;
    if (!validTravelOffer({ seats, direction, meet_point: point, departs_at: departs }))
      return null;
    return {
      ...travel,
      rides: [
        ...travel.rides,
        {
          id: "ride-new-" + sequence,
          organisation_id: workspace.id,
          event_id: target,
          driver_user_id: actor,
          seats,
          direction,
          meet_point: point.trim(),
          departs_at: departs,
          cancelled_at: null,
          created_at: epoch,
          note: null,
        },
      ],
    };
  }
  if (!realDay(other) && action !== "travel:request") return null;
  if (action === "travel:cancel" || action === "travel:request") {
    const ride = travel.rides.find((item) => item.id === target && !item.cancelled_at);
    if (!ride) return null;
    if (action === "travel:cancel") {
      if (!manager && ride.driver_user_id !== actor) return null;
      return {
        ...travel,
        rides: travel.rides.map((item) =>
          item.id === target ? { ...item, cancelled_at: other + "T12:00:00Z" } : item,
        ),
        bookings: travel.bookings.map((item) =>
          item.ride_id === target && ["requested", "confirmed"].includes(item.status)
            ? { ...item, status: "cancelled" }
            : item,
        ),
      };
    }
    const request = decode(other, 2);
    const fixture = workspace.fixtures.find((item) => item.id === ride.event_id);
    const eligible = workspace.teams.find((team) => team.id === fixture?.home)?.players;
    if (
      !request ||
      !linked.includes(value) ||
      ride.driver_user_id === actor ||
      !eligible?.some((player) => player.id === value)
    )
      return null;
    const [consent, today] = request;
    if (typeof consent !== "boolean" || !realDay(today)) return null;
    const junior = demoIsJunior(workspace, value);
    const guardian = linkedTravelGuardian(travel.guardians, workspace.id, value, actor);
    if (consent && !guardian) return null;
    const previous = travel.bookings.find(
      (booking) => booking.ride_id === target && booking.player_id === value,
    );
    if (!seatRequestAllowed(previous ?? null) || (!previous && travel.bookings.length >= 200))
      return null;
    if (
      rideBlocker({
        isJunior: junior,
        driverApproved: approvedDemoDrivers(travel, today).includes(ride.driver_user_id),
        guardianConsent: guardian && consent,
        seatsLeft: demoSeatCounts(travel)[target] ?? 0,
        rideCancelled: false,
      })
    )
      return null;
    const booking: RideBooking = {
      id: previous?.id ?? "seat-new-" + sequence,
      organisation_id: workspace.id,
      ride_id: target,
      player_id: value,
      booked_by: actor,
      guardian_consent: consent,
      status: "requested",
      created_at: previous?.created_at ?? epoch,
      updated_at: today + "T12:00:00Z",
    };
    return {
      ...travel,
      bookings: [...travel.bookings.filter((item) => item.id !== previous?.id), booking],
    };
  }
  if (action === "travel:seat") {
    const booking = travel.bookings.find((item) => item.id === target);
    const ride = travel.rides.find((item) => item.id === booking?.ride_id && !item.cancelled_at);
    if (
      !booking ||
      !ride ||
      (value !== "confirmed" && value !== "declined" && value !== "cancelled")
    )
      return null;
    if (!seatTransitionAllowed(booking.status, value)) return null;
    if (value === "cancelled") {
      if (!linked.includes(booking.player_id)) return null;
    } else if (!manager && ride.driver_user_id !== actor) return null;
    if (
      value === "confirmed" &&
      demoIsJunior(workspace, booking.player_id) &&
      (!booking.guardian_consent || !booking.booked_by || !linkedTravelGuardian(travel.guardians, workspace.id, booking.player_id, booking.booked_by) ||
        !approvedDemoDrivers(travel, other).includes(ride.driver_user_id))
    )
      return null;
    return {
      ...travel,
      bookings: travel.bookings.map((item) =>
        item.id === target ? { ...item, status: value, updated_at: other + "T12:00:00Z" } : item,
      ),
    };
  }
  return null;
}
