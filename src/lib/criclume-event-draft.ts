/** Versioned, local-only planning file. No identity, contact, venue, notes or payment data. */
export type CricLumeEventDraft = {
  schema: "criclume.event-planning-draft.v1";
  target: "eventplanr-uk";
  eventKind: "tournament" | "social";
  startsAt: string;
  endsAt: string | null;
};

const keys = ["endsAt", "eventKind", "schema", "startsAt", "target"];

function canonicalInstant(value: unknown): value is string {
  if (typeof value !== "string" || value.length !== 24) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

export function parseCricLumeEventDraft(raw: string): CricLumeEventDraft | null {
  if (!raw || raw.length > 1024) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (JSON.stringify(Object.keys(value).sort()) !== JSON.stringify(keys)) return null;
  const { schema, target, eventKind, startsAt, endsAt } = value as Record<string, unknown>;
  if (
    schema !== "criclume.event-planning-draft.v1" ||
    target !== "eventplanr-uk" ||
    (eventKind !== "tournament" && eventKind !== "social") ||
    !canonicalInstant(startsAt) ||
    (endsAt !== null &&
      (!canonicalInstant(endsAt) || Date.parse(endsAt) <= Date.parse(startsAt)))
  )
    return null;
  return { schema, target, eventKind, startsAt, endsAt };
}

export function draftEventTitle(kind: CricLumeEventDraft["eventKind"]): string {
  return kind === "tournament" ? "Cricket tournament" : "Cricket club social";
}

type SourceEvent = {
  organisation_id: string;
  kind: string;
  starts_at: string;
  ends_at: string | null;
  cancelled_at: string | null;
};

function normaliseInstant(value: string): string | null {
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

export function buildCricLumeEventDraft(
  event: SourceEvent,
  organisationId: string,
  canManage: boolean,
): CricLumeEventDraft | null {
  if (
    !canManage ||
    !organisationId ||
    event.organisation_id !== organisationId ||
    event.cancelled_at ||
    (event.kind !== "tournament" && event.kind !== "social")
  )
    return null;
  const startsAt = normaliseInstant(event.starts_at);
  const endsAt = event.ends_at === null ? null : normaliseInstant(event.ends_at);
  if (!startsAt || (event.ends_at !== null && !endsAt)) return null;
  return parseCricLumeEventDraft(
    JSON.stringify({
      schema: "criclume.event-planning-draft.v1",
      target: "eventplanr-uk",
      eventKind: event.kind,
      startsAt,
      endsAt,
    }),
  );
}
