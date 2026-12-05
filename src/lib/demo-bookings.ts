import type { BookableGround, GroundBooking, OwnGround } from "./club-office-cloud.ts";
import { overlaps, validBookingWindow } from "./club-office.ts";
import { can } from "./platform.ts";
import type { DemoRole } from "./demo-commerce.ts";
import type { DemoCommand, DemoState, DemoWorkspace } from "./demo-training.ts";

type GroundSetting = { bookable: boolean; note: string | null };
export type DemoGroundBookings = {
  settings: Record<string, GroundSetting>;
  records: GroundBooking[];
};
const epoch = "2026-01-01T00:00:00.000Z";

export function canViewDemoBookings(role: DemoRole): boolean {
  return role !== "supplier" && (can(role, "bookings.manage") || can(role, "bookings.request"));
}

export function seedDemoBookings(): DemoGroundBookings {
  return {
    settings: {
      "ground-1": {
        bookable: true,
        note: "Fictional practice pavilion — available for club requests.",
      },
      "ground-2": { bookable: false, note: null },
    },
    records: [],
  };
}

/** Grounds share local identifiers across scenarios, but booking IDs must never alias. */
export function demoGroundKey(workspaceId: string, groundId: string): string {
  return workspaceId + ":" + groundId;
}

function groundSetting(workspace: DemoWorkspace, groundId: string): GroundSetting {
  return workspace.groundBookings.settings[groundId] ?? { bookable: false, note: null };
}

function findGround(workspaces: readonly DemoWorkspace[], key: string) {
  for (const workspace of workspaces) {
    const ground = workspace.grounds.find((item) => demoGroundKey(workspace.id, item.id) === key);
    if (ground) return { workspace, ground, setting: groundSetting(workspace, ground.id) };
  }
  return null;
}

function validIso(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

function parseArray(value: string, length: number): unknown[] | null {
  if (value.length > 1600) return null;
  try {
    const result: unknown = JSON.parse(value);
    return Array.isArray(result) && result.length === length ? result : null;
  } catch {
    return null;
  }
}

function bookedIntervals(host: DemoWorkspace, groundId: string) {
  return host.groundBookings.records
    .filter(
      (row) =>
        row.organisation_id === host.id && row.ground_id === groundId && row.status === "approved",
    )
    .map((row) => ({ starts_at: row.starts_at, ends_at: row.ends_at }));
}

function hasClash(host: DemoWorkspace, groundId: string, start: string, end: string) {
  return bookedIntervals(host, groundId).some((slot) =>
    overlaps({ startsAt: start, endsAt: end }, { startsAt: slot.starts_at, endsAt: slot.ends_at }),
  );
}

/** A directory lookup exposes busy intervals only, not other clubs' participants or booking titles. */
export function demoBusySlots(
  workspaces: readonly DemoWorkspace[],
  requesterId: string,
  role: DemoRole,
  key: string,
  from: string,
  to: string,
) {
  const target = findGround(workspaces, key);
  if (
    !canViewDemoBookings(role) ||
    !workspaces.some((item) => item.id === requesterId) ||
    !target ||
    (target.workspace.id !== requesterId && !target.setting.bookable) ||
    !validBookingWindow(from, to)
  )
    return null;
  return bookedIntervals(target.workspace, key).filter((slot) =>
    overlaps({ startsAt: from, endsAt: to }, { startsAt: slot.starts_at, endsAt: slot.ends_at }),
  );
}

export function projectDemoBookings(
  workspaces: readonly DemoWorkspace[],
  workspace: DemoWorkspace,
  role: DemoRole,
) {
  const manager = role !== "supplier" && can(role, "bookings.manage");
  const userId = "practice-" + role;
  const grounds: OwnGround[] = workspace.grounds.map((ground) => {
    const setting = groundSetting(workspace, ground.id);
    return {
      id: demoGroundKey(workspace.id, ground.id),
      name: ground.name,
      bookable: setting.bookable,
      booking_note: setting.note,
    };
  });
  const bookableGrounds: BookableGround[] = canViewDemoBookings(role)
    ? workspaces
        .filter((host) => host.id !== workspace.id)
        .flatMap((host) =>
          host.grounds
            .filter((ground) => groundSetting(host, ground.id).bookable)
            .map((ground) => ({
              ground_id: demoGroundKey(host.id, ground.id),
              ground_name: ground.name,
              organisation_id: host.id,
              organisation_name: host.name,
              booking_note: groundSetting(host, ground.id).note,
              timezone: "Europe/London",
            })),
        )
    : [];
  const bookings = canViewDemoBookings(role)
    ? workspaces.flatMap((host) =>
        host.groundBookings.records
          .filter((row) => {
            const own = row.organisation_id === workspace.id;
            const sent = row.requester_organisation_id === workspace.id;
            // Hosts can see their approved calendar; private notes and identities are not needed for
            // capacity. Managers and the requester see their full record.
            return (
              (own &&
                (manager ||
                  row.status === "approved" ||
                  (!row.requester_organisation_id && row.requested_by === userId))) ||
              (sent && (manager || row.requested_by === userId))
            );
          })
          .map((row) => {
            if (
              manager ||
              ((row.requester_organisation_id ?? row.organisation_id) === workspace.id &&
                row.requested_by === userId)
            )
              return row;
            return {
              ...row,
              title: "Reserved ground time",
              note: null,
              requested_by: null,
              requester_organisation_id: null,
              decided_by: null,
              decision_note: null,
            };
          }),
      )
    : [];
  const groundLabels = Object.fromEntries(
    bookings.flatMap((row) => {
      const target = findGround(workspaces, row.ground_id);
      return target ? [[row.ground_id, target.ground.name + " — " + target.workspace.name]] : [];
    }),
  );
  return { grounds, bookableGrounds, bookings, groundLabels };
}

/** Cross-club requests belong to the host calendar; actor and journal stay with the requesting club.
 * Every operation returns a single replacement of the host workspace, or no change. */
export function applyDemoBooking(
  state: DemoState,
  command: DemoCommand,
  sequence: string,
): DemoWorkspace[] | null {
  const { role, workspaceId, action, target, value, other } = command;
  if (role === "supplier" || !canViewDemoBookings(role)) return null;
  const actor = state.workspaces.find((item) => item.id === workspaceId);
  if (!actor) return null;
  const manager = can(role, "bookings.manage");
  const userId = "practice-" + role;
  const update = (host: DemoWorkspace, next: DemoGroundBookings) =>
    state.workspaces.map((item) =>
      item.id === host.id ? { ...item, groundBookings: next } : item,
    );

  if (action === "booking:directory") {
    const found = findGround(state.workspaces, target);
    const parsed = parseArray(value, 2);
    if (!manager || !found || found.workspace.id !== workspaceId || !parsed) return null;
    const [bookable, note] = parsed;
    if (
      typeof bookable !== "boolean" ||
      (note !== null && (typeof note !== "string" || note.length > 300))
    )
      return null;
    if (found.setting.bookable === bookable && found.setting.note === note) return null;
    return update(actor, {
      ...actor.groundBookings,
      settings: { ...actor.groundBookings.settings, [found.ground.id]: { bookable, note } },
    });
  }

  if (action === "booking:request") {
    const found = findGround(state.workspaces, target);
    const parsed = parseArray(value, 5);
    if (!can(role, "bookings.request") || !found || !parsed) return null;
    const host = found.workspace;
    const own = host.id === actor.id;
    if (
      other !== (own ? "own" : "external") ||
      (!own && !found.setting.bookable) ||
      host.groundBookings.records.length >= 200
    )
      return null;
    const [title, purpose, start, end, note] = parsed;
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 120 ||
      typeof purpose !== "string" ||
      !["match", "nets", "training", "event", "other"].includes(purpose) ||
      !validIso(start) ||
      !validIso(end) ||
      !validBookingWindow(start, end) ||
      (note !== null && (typeof note !== "string" || note.length > 500)) ||
      hasClash(host, target, start, end)
    )
      return null;
    if (
      host.groundBookings.records.some(
        (row) =>
          row.ground_id === target &&
          row.requester_organisation_id === (own ? null : actor.id) &&
          row.requested_by === userId &&
          row.title === title.trim() &&
          row.starts_at === start &&
          row.ends_at === end &&
          ["requested", "approved"].includes(row.status),
      )
    )
      return null;
    const status = own && manager ? "approved" : "requested";
    const booking: GroundBooking = {
      id: "booking-" + sequence,
      organisation_id: host.id,
      requester_organisation_id: own ? null : actor.id,
      ground_id: target,
      title: title.trim(),
      purpose,
      starts_at: start,
      ends_at: end,
      status,
      note,
      requested_by: userId,
      created_at: epoch,
      updated_at: epoch,
      decided_at: status === "approved" ? epoch : null,
      decided_by: status === "approved" ? userId : null,
      decision_note: null,
    };
    return update(host, {
      ...host.groundBookings,
      records: [...host.groundBookings.records, booking],
    });
  }

  if (action !== "booking:decision" && action !== "booking:cancel") return null;
  const host = state.workspaces.find((item) =>
    item.groundBookings.records.some((row) => row.id === target),
  );
  const booking = host?.groundBookings.records.find((row) => row.id === target);
  if (!host || !booking) return null;
  const isHost = booking.organisation_id === actor.id && host.id === actor.id;
  const isRequester = (booking.requester_organisation_id ?? booking.organisation_id) === actor.id;
  let next: GroundBooking;
  if (action === "booking:decision") {
    if (
      !isHost ||
      !manager ||
      booking.status !== "requested" ||
      (value !== "approved" && value !== "declined")
    )
      return null;
    if (
      value === "approved" &&
      hasClash(host, booking.ground_id, booking.starts_at, booking.ends_at)
    )
      return null;
    next = { ...booking, status: value, decided_by: userId, decided_at: epoch };
  } else {
    if (
      !["requested", "approved"].includes(booking.status) ||
      !((isHost && manager) || (isRequester && (manager || booking.requested_by === userId)))
    )
      return null;
    next = { ...booking, status: "cancelled" };
  }
  return update(host, {
    ...host.groundBookings,
    records: host.groundBookings.records.map((row) => (row.id === target ? next : row)),
  });
}
