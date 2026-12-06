import type { Database } from "../integrations/supabase/types.ts";
import type {
  AppointmentRow,
  AvailabilityRow,
  MyUmpireData,
  UmpirePanelData,
  UmpireRow,
} from "./umpires-cloud.ts";
import {
  defaultPanelRules,
  dayIn,
  feeFor,
  gradeOrder,
  missingChecks,
  hasClash,
  positionLabels,
  type PanelRules,
} from "./umpires.ts";
import {
  assessmentCriteria,
  decisionKinds,
  overallPercent,
  readDecisions,
  type AssessmentScores,
} from "./umpire-reports.ts";
import { can } from "./platform.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";
import type { DemoRole } from "./demo-commerce.ts";

type Tables = Database["public"]["Tables"];
type Report = Tables["umpire_match_reports"]["Row"];
type Assessment = Tables["umpire_assessments"]["Row"];
export type DemoOfficials = UmpirePanelData & {
  clock: string;
  reports: Report[];
  assessments: Assessment[];
};
const epoch = "2026-12-06T09:00:00.000Z";
const live = new Set(["offered", "accepted"]);
const grades = new Set<string>(gradeOrder);
const basis = ["paid", "voluntary"];
const statuses = ["available", "maybe", "unavailable"];
const maximumMoney = 1_000_000;

export function canViewDemoOfficials(role: DemoRole) {
  return role !== "supplier" && (can(role, "umpires.manage") || can(role, "umpires.pay"));
}
function iso(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function date(value: unknown): value is string {
  return typeof value === "string" && iso(value + "T00:00:00.000Z");
}
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit;
}
function optionalText(value: unknown, limit: number): value is string | null {
  return value === null || text(value, limit);
}
function money(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximumMoney
  );
}
function distance(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 2000)
  );
}
function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function parse(raw: string): Record<string, unknown> | null {
  try {
    const row: unknown = JSON.parse(raw);
    return object(row) ? row : null;
  } catch {
    return null;
  }
}
function timezone(value: unknown): value is string {
  if (!text(value, 80)) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
function currency(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value);
}
function baseUmpire(organisationId: string, id: string): UmpireRow {
  return {
    id,
    organisation_id: organisationId,
    user_id: organisationId + ":user:" + id,
    display_name: "Practice official",
    email: null,
    phone: null,
    grade: "club",
    qualification: null,
    qualification_expires: null,
    safeguarding_expires: null,
    first_aid_expires: null,
    kit_ok: false,
    pay_basis: "paid",
    match_fee_minor: null,
    home_area: null,
    max_travel_km: null,
    status: "active",
    notes: null,
    created_at: epoch,
    updated_at: epoch,
    created_by: null,
  };
}
function baseAppointment(organisationId: string, id: string, umpireId: string): AppointmentRow {
  return {
    id,
    organisation_id: organisationId,
    umpire_id: umpireId,
    fixture_id: null,
    match_id: null,
    title: "Practice match",
    starts_at: epoch,
    timezone: "Europe/London",
    venue: null,
    position: "standing",
    status: "offered",
    pay_basis: "paid",
    fee_minor: 0,
    currency: "GBP",
    expenses_minor: 0,
    expenses_note: null,
    travel_km: null,
    payment_status: "not_due",
    payment_reference: null,
    paid_on: null,
    contact_name: null,
    contact_phone: null,
    meet_point: null,
    report_at: null,
    travel_notes: null,
    responded_at: null,
    response_note: null,
    created_at: epoch,
    updated_at: epoch,
    created_by: null,
  };
}
export function seedDemoOfficials(organisationId: string): DemoOfficials {
  const umpires = [
    {
      ...baseUmpire(organisationId, "official-1"),
      display_name: "Alex Practice",
      grade: "league",
      qualification: "Fictional qualification",
      safeguarding_expires: "2028-12-31",
      kit_ok: true,
    },
    {
      ...baseUmpire(organisationId, "official-2"),
      display_name: "Morgan Practice",
      pay_basis: "voluntary",
      safeguarding_expires: "2028-12-31",
    },
    {
      ...baseUmpire(organisationId, "official-3"),
      display_name: "Taylor Practice",
      grade: "trainee",
    },
  ];
  const first = baseAppointment(organisationId, "official-seed-offer", "official-1");
  return {
    clock: epoch,
    rules: { ...defaultPanelRules, default_fee_minor: 4500, travel_rate_minor: 45 },
    hasRules: true,
    umpires,
    appointments: [
      {
        ...first,
        title: "Fictional winter fixture",
        starts_at: "2026-12-08T13:00:00.000Z",
        venue: "Practice Oval",
        fee_minor: 4500,
      },
    ],
    availability: [],
    reports: [],
    assessments: [],
  };
}
export function demoOfficialWork(
  workspace: DemoWorkspace,
  officialId: string,
): MyUmpireData | null {
  const panel = workspace.officials;
  const umpire = panel.umpires.find((row) => row.id === officialId);
  if (!umpire?.user_id) return null;
  return {
    userId: umpire.user_id,
    panels: [
      {
        umpire,
        organisation: { id: workspace.id, name: workspace.name, kind: workspace.kind },
        rules: panel.rules,
        guidance: panel.rules.guidance ?? null,
      },
    ],
    appointments: panel.appointments.filter((row) => row.umpire_id === officialId),
    availability: panel.availability.filter((row) => row.user_id === umpire.user_id),
  };
}
function paymentStatus(row: AppointmentRow) {
  return row.fee_minor + row.expenses_minor > 0 ? "due" : "not_applicable";
}
function appointmentBlocked(
  data: DemoOfficials,
  umpire: UmpireRow,
  start: string,
  zone: string,
  ignore?: string,
) {
  const day = dayIn(start, zone);
  return (
    missingChecks(umpire, data.rules, day).length > 0 ||
    data.availability.some(
      (row) => row.user_id === umpire.user_id && row.day === day && row.status === "unavailable",
    ) ||
    hasClash(umpire.id, start, data.appointments, ignore)
  );
}
function validUmpire(row: UmpireRow): boolean {
  return (
    text(row.display_name, 120) &&
    Boolean(row.display_name.trim()) &&
    (row.email === null ||
      (text(row.email, 254) && /^[^@\s]+@[^@\s]+\.invalid$/i.test(row.email))) &&
    optionalText(row.phone, 40) &&
    grades.has(row.grade) &&
    optionalText(row.qualification, 160) &&
    [row.qualification_expires, row.safeguarding_expires, row.first_aid_expires].every(
      (value) => value === null || date(value),
    ) &&
    typeof row.kit_ok === "boolean" &&
    basis.includes(row.pay_basis) &&
    (row.match_fee_minor === null || money(row.match_fee_minor)) &&
    optionalText(row.home_area, 120) &&
    distance(row.max_travel_km) &&
    ["active", "paused", "left"].includes(row.status) &&
    optionalText(row.notes, 1000)
  );
}
function validLogistics(row: AppointmentRow) {
  return (
    (row.report_at === null || (iso(row.report_at) && row.report_at <= row.starts_at)) &&
    optionalText(row.venue, 200) &&
    optionalText(row.meet_point, 200) &&
    optionalText(row.contact_name, 120) &&
    optionalText(row.contact_phone, 40) &&
    optionalText(row.travel_notes, 1000)
  );
}

/** Typed local service boundary. The practice official identity is never a production club role. */
export function applyDemoOfficials(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoOfficials | null {
  const data = workspace.officials;
  const { role, action, target, value, officialId } = command;
  if (role === "supplier") return null;
  const self = officialId !== undefined;
  if (self && (role !== "viewer" || command.supplierId !== undefined)) return null;
  const manager = !self && can(role, "umpires.manage");
  const payer = !self && can(role, "umpires.pay");
  const umpire = data.umpires.find((row) => row.id === officialId);
  if (self && (!umpire || !umpire.user_id)) return null;
  const clock = data.clock;
  const input = parse(value);
  const appointment = data.appointments.find((row) => row.id === target);
  const own = self && appointment?.umpire_id === officialId;
  const replaceAppointment = (row: AppointmentRow): DemoOfficials => ({
    ...data,
    appointments: data.appointments.map((item) => (item.id === row.id ? row : item)),
  });

  if (action === "officials:clock") {
    if (
      !manager ||
      !iso(value) ||
      value <= clock ||
      Date.parse(value) - Date.parse(clock) > 366 * 86_400_000
    )
      return null;
    return { ...data, clock: value };
  }
  if (action === "officials:rules") {
    if (!manager || !input) return null;
    const flags = [
      "requires_qualification",
      "requires_safeguarding",
      "requires_first_aid",
      "requires_kit",
    ] as const;
    if (
      flags.some((key) => typeof input[key] !== "boolean") ||
      !basis.includes(String(input["default_pay_basis"])) ||
      !money(input["default_fee_minor"]) ||
      !money(input["travel_rate_minor"]) ||
      !currency(input["currency"]) ||
      !optionalText(input["guidance"] ?? null, 2000)
    )
      return null;
    const rules: PanelRules = {
      requires_qualification: Boolean(input["requires_qualification"]),
      requires_safeguarding: Boolean(input["requires_safeguarding"]),
      requires_first_aid: Boolean(input["requires_first_aid"]),
      requires_kit: Boolean(input["requires_kit"]),
      default_pay_basis: input["default_pay_basis"] === "voluntary" ? "voluntary" : "paid",
      default_fee_minor: input["default_fee_minor"],
      travel_rate_minor: input["travel_rate_minor"],
      currency: input["currency"],
      guidance: (input["guidance"] as string | null | undefined) ?? null,
    };
    return { ...data, rules, hasRules: true };
  }
  if (action === "officials:add" || action === "officials:edit") {
    if (!manager || !input) return null;
    const previous = data.umpires.find((row) => row.id === target);
    const adding = action === "officials:add";
    if (adding ? data.umpires.length >= 80 : !previous) return null;
    const initial = adding ? baseUmpire(workspace.id, "official-new-" + sequence) : previous!;
    // Pick only the fields the production form edits. IDs, role and timestamps are not patchable.
    const fields = [
      "display_name",
      "email",
      "phone",
      "grade",
      "qualification",
      "qualification_expires",
      "safeguarding_expires",
      "first_aid_expires",
      "kit_ok",
      "pay_basis",
      "match_fee_minor",
      "home_area",
      "max_travel_km",
      "status",
      "notes",
    ] as const;
    const row = {
      ...initial,
      ...Object.fromEntries(
        fields.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]),
      ),
      updated_at: clock,
    };
    if (
      !validUmpire(row) ||
      data.umpires.some(
        (item) =>
          item.id !== row.id && row.email && item.email?.toLowerCase() === row.email.toLowerCase(),
      )
    )
      return null;
    return {
      ...data,
      umpires: adding
        ? [...data.umpires, row]
        : data.umpires.map((item) => (item.id === row.id ? row : item)),
    };
  }
  if (action === "officials:appoint") {
    if (!manager || !input || data.appointments.length >= 200) return null;
    const candidate = data.umpires.find((row) => row.id === input["umpire_id"]);
    const starts = input["starts_at"],
      zone = input["timezone"];
    const title = input["title"],
      position = input["position"];
    const fixtureId = input["fixture_id"] ?? null;
    if (
      !candidate ||
      !iso(starts) ||
      starts <= clock ||
      !timezone(zone) ||
      !text(title, 200) ||
      !title.trim() ||
      typeof position !== "string" ||
      !Object.hasOwn(positionLabels, position) ||
      (fixtureId !== null &&
        (typeof fixtureId !== "string" ||
          !workspace.fixtures.some(
            (fixture) =>
              fixture.id === fixtureId &&
              fixture.startsAt === starts &&
              !workspace.reviewedResults.includes(fixture.id),
          ))) ||
      appointmentBlocked(data, candidate, starts, zone)
    )
      return null;
    const row: AppointmentRow = {
      ...baseAppointment(workspace.id, "official-appointment-" + sequence, candidate.id),
      fixture_id: fixtureId as string | null,
      title: title.trim(),
      starts_at: starts,
      timezone: zone,
      position,
      pay_basis: candidate.pay_basis,
      fee_minor: feeFor(candidate, data.rules),
      currency: data.rules.currency,
      ...Object.fromEntries(
        ["venue", "meet_point", "report_at", "contact_name", "contact_phone", "travel_notes"].map(
          (key) => [key, input[key] ?? null],
        ),
      ),
      created_at: clock,
      updated_at: clock,
    };
    if (
      !validLogistics(row) ||
      data.appointments.some(
        (item) =>
          item.umpire_id === row.umpire_id &&
          live.has(item.status) &&
          (row.fixture_id
            ? item.fixture_id === row.fixture_id
            : !item.fixture_id && item.title === row.title && item.starts_at === row.starts_at),
      )
    )
      return null;
    return { ...data, appointments: [...data.appointments, row] };
  }
  if (action === "officials:logistics") {
    if (
      !manager ||
      !input ||
      !Array.isArray(input["ids"]) ||
      !input["ids"].length ||
      input["ids"].length > 50 ||
      !object(input["patch"])
    )
      return null;
    const ids = new Set(input["ids"]);
    const fields = [
      "report_at",
      "meet_point",
      "venue",
      "contact_name",
      "contact_phone",
      "travel_notes",
    ];
    const patch = Object.fromEntries(
      fields
        .filter((key) => Object.hasOwn(input["patch"] as object, key))
        .map((key) => [key, (input["patch"] as Record<string, unknown>)[key]]),
    );
    const rows = data.appointments.filter((row) => ids.has(row.id));
    if (
      rows.length !== ids.size ||
      rows.some((row) => !live.has(row.status) || !validLogistics({ ...row, ...patch }))
    )
      return null;
    return {
      ...data,
      appointments: data.appointments.map((row) =>
        ids.has(row.id) ? { ...row, ...patch, updated_at: clock } : row,
      ),
    };
  }
  if (action === "officials:status") {
    if (!manager || !appointment || appointment.status !== "accepted" || !input) return null;
    if (input["status"] === "completed") {
      if (appointment.starts_at > clock) return null;
      return replaceAppointment({
        ...appointment,
        status: "completed",
        payment_status: paymentStatus(appointment),
        updated_at: clock,
      });
    }
    if (input["status"] !== "withdrawn" || !optionalText(input["response_note"] ?? null, 500))
      return null;
    return replaceAppointment({
      ...appointment,
      status: "withdrawn",
      response_note: (input["response_note"] as string | undefined) ?? null,
      updated_at: clock,
    });
  }
  if (action === "officials:remove") {
    if (
      !manager ||
      !appointment ||
      !["offered", "declined", "withdrawn"].includes(appointment.status) ||
      data.reports.some((row) => row.appointment_id === target) ||
      data.assessments.some((row) => row.appointment_id === target)
    )
      return null;
    return { ...data, appointments: data.appointments.filter((row) => row.id !== target) };
  }
  if (action === "officials:reply") {
    if (
      !own ||
      !appointment ||
      !umpire ||
      !input ||
      typeof input["accept"] !== "boolean" ||
      !text(input["note"], 500) ||
      appointment.starts_at <= clock ||
      !live.has(appointment.status)
    )
      return null;
    if (
      input["accept"] &&
      (appointment.status !== "offered" ||
        appointmentBlocked(
          data,
          umpire,
          appointment.starts_at,
          appointment.timezone,
          appointment.id,
        ))
    )
      return null;
    const status = input["accept"]
      ? "accepted"
      : appointment.status === "accepted"
        ? "withdrawn"
        : "declined";
    return replaceAppointment({
      ...appointment,
      status,
      response_note: input["note"].trim() || null,
      responded_at: clock,
      updated_at: clock,
    });
  }
  if (action === "officials:days") {
    if (
      !self ||
      !umpire?.user_id ||
      !input ||
      !Array.isArray(input["days"]) ||
      !input["days"].length ||
      input["days"].length > 56 ||
      input["days"].some((day) => !date(day) || day < clock.slice(0, 10)) ||
      (input["status"] !== null && !statuses.includes(String(input["status"])))
    )
      return null;
    const days = new Set<string>(input["days"] as string[]);
    const rows: AvailabilityRow[] = data.availability.filter(
      (row) => row.user_id !== umpire.user_id || !days.has(row.day),
    );
    if (input["status"] !== null)
      for (const day of days)
        rows.push({
          user_id: umpire.user_id,
          day,
          status: String(input["status"]),
          note: null,
          updated_at: clock,
        });
    if (rows.length > 1500) return null;
    return { ...data, availability: rows };
  }
  if (action === "officials:details") {
    if (
      !self ||
      !umpire ||
      target !== umpire.id ||
      !input ||
      !text(input["phone"], 40) ||
      !text(input["area"], 120) ||
      !distance(input["km"])
    )
      return null;
    const row = {
      ...umpire,
      phone: input["phone"] || null,
      home_area: input["area"] || null,
      max_travel_km: input["km"],
      updated_at: clock,
    };
    return { ...data, umpires: data.umpires.map((item) => (item.id === umpire.id ? row : item)) };
  }
  if (action === "officials:claim") {
    if (
      !own ||
      !appointment ||
      !input ||
      !["accepted", "completed"].includes(appointment.status) ||
      appointment.starts_at > clock ||
      ["approved", "paid"].includes(appointment.payment_status) ||
      !distance(input["km"]) ||
      !money(input["amount"]) ||
      !text(input["note"], 1000)
    )
      return null;
    const row = {
      ...appointment,
      travel_km: input["km"],
      expenses_minor: input["amount"],
      expenses_note: input["note"].trim() || null,
      updated_at: clock,
    };
    return replaceAppointment({
      ...row,
      payment_status: row.status === "completed" ? paymentStatus(row) : "not_due",
    });
  }
  if (action === "officials:pay") {
    if (
      !payer ||
      !appointment ||
      !input ||
      appointment.status !== "completed" ||
      appointment.fee_minor + appointment.expenses_minor === 0
    )
      return null;
    if (input["status"] === "approved" && appointment.payment_status === "due")
      return replaceAppointment({ ...appointment, payment_status: "approved", updated_at: clock });
    if (
      input["status"] !== "paid" ||
      appointment.payment_status !== "approved" ||
      !text(input["reference"], 120) ||
      !input["reference"].trim()
    )
      return null;
    return replaceAppointment({
      ...appointment,
      payment_status: "paid",
      payment_reference: input["reference"].trim(),
      paid_on: clock.slice(0, 10),
      updated_at: clock,
    });
  }
  if (action === "officials:report") {
    if (
      !own ||
      !appointment ||
      !input ||
      !["accepted", "completed"].includes(appointment.status) ||
      Date.parse(appointment.starts_at) > Date.parse(clock) + 6 * 3_600_000 ||
      !Array.isArray(input["decisions"]) ||
      input["decisions"].length > 300 ||
      input["decisions"].some(
        (item) =>
          !object(item) ||
          !decisionKinds.some((kind) => kind === item["kind"]) ||
          typeof item["given"] !== "boolean" ||
          (item["over"] !== undefined && !text(item["over"], 10)) ||
          (item["note"] !== undefined && !text(item["note"], 200)),
      ) ||
      !optionalText(input["incidents"], 3000) ||
      !optionalText(input["pitch_comment"], 500) ||
      typeof input["conduct_concern"] !== "boolean" ||
      typeof input["submit"] !== "boolean"
    )
      return null;
    const previous = data.reports.find((row) => row.appointment_id === target);
    if (
      previous
        ? previous.id !== input["reportId"]
        : input["reportId"] !== null || data.reports.length >= 200
    )
      return null;
    if (previous?.submitted_at && !input["submit"]) return null;
    const row: Report = {
      id: previous?.id ?? "official-report-" + sequence,
      appointment_id: appointment.id,
      organisation_id: workspace.id,
      umpire_id: appointment.umpire_id,
      decisions: readDecisions(input["decisions"]) as unknown as Report["decisions"],
      incidents: input["incidents"],
      pitch_comment: input["pitch_comment"],
      conduct_concern: input["conduct_concern"],
      submitted_at: input["submit"] ? clock : null,
      created_at: previous?.created_at ?? clock,
      updated_at: clock,
    };
    return { ...data, reports: [...data.reports.filter((item) => item.id !== previous?.id), row] };
  }
  if (action === "officials:assess") {
    if (
      !manager ||
      !input ||
      data.assessments.length >= 200 ||
      !data.umpires.some((row) => row.id === target) ||
      !object(input["scores"]) ||
      !Object.keys(input["scores"]).length ||
      Object.entries(input["scores"]).some(
        ([key, value]) =>
          !assessmentCriteria.some(([id]) => id === key) ||
          !Number.isInteger(value) ||
          Number(value) < 1 ||
          Number(value) > 5,
      ) ||
      !optionalText(input["notes"], 3000) ||
      !optionalText(input["recommended_grade"], 120)
    )
      return null;
    const matchId = input["appointment_id"];
    if (
      matchId !== null &&
      (typeof matchId !== "string" ||
        !data.appointments.some(
          (row) =>
            row.id === matchId &&
            row.umpire_id === target &&
            ["accepted", "completed"].includes(row.status) &&
            row.starts_at <= clock,
        ))
    )
      return null;
    const scores = input["scores"] as AssessmentScores;
    const row: Assessment = {
      id: "official-assessment-" + sequence,
      organisation_id: workspace.id,
      umpire_id: target,
      appointment_id: matchId as string | null,
      assessor_id: "practice-" + role,
      assessed_on: clock.slice(0, 10),
      scores,
      overall: overallPercent(scores),
      recommended_grade: input["recommended_grade"],
      notes: input["notes"],
      created_at: clock,
    };
    return { ...data, assessments: [...data.assessments, row] };
  }
  return null;
}
