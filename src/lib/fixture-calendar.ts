export type CricLumeCalendarFixture = {
  id: string;
  startsAt: string | null;
  homeTeam: string;
  awayTeam: string;
  ground: string | null;
  round: string | null;
  status: string;
};

function plain(value: string): string {
  return Array.from(value)
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .trim()
    .slice(0, 500);
}

function escapeCalendarText(value: string): string {
  return plain(value).replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,");
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = "";
  let bytes = 0;
  for (const character of Array.from(line)) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += character;
    bytes += length;
  }
  return folded;
}

export function fixtureStartUtc(value: string | null): string | null {
  if (!value) return null;
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.exec(
      value,
    );
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > (days[month - 1] ?? 0) ||
    Number(parts[4]) > 23 ||
    Number(parts[5]) > 59 ||
    Number(parts[6] ?? 0) > 59
  )
    return null;
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return null;
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/**
 * Creates an RFC 5545 iCalendar export from scheduled club fixtures only.
 * No unrecorded start times, match durations or ground locations are invented.
 * This is a local download, not an external calendar subscription or publish API.
 */
export function fixtureCalendarIcs(input: {
  competitionId: string;
  competitionName: string;
  seasonName: string;
  fixtures: CricLumeCalendarFixture[];
  generatedAt?: Date;
}) {
  const stamp = fixtureStartUtc((input.generatedAt ?? new Date()).toISOString());
  if (!stamp) throw new Error("A valid calendar generation date is required.");
  const items = input.fixtures.slice(0, 5000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CricLume//Fixtures//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeCalendarText(input.competitionName)}`,
  ];
  let included = 0;
  const seen = new Set<string>();
  for (const fixture of items) {
    const starts = fixtureStartUtc(fixture.startsAt);
    if (!starts) continue;
    const reference = plain(`${input.competitionId}-${fixture.id}`)
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(0, 180);
    if (seen.has(reference)) continue;
    seen.add(reference);
    const normalStatus = fixture.status.trim().toLowerCase();
    const calendarStatus =
      normalStatus === "cancelled" || normalStatus === "canceled"
        ? "CANCELLED"
        : ["scheduled", "confirmed", "live", "completed"].includes(normalStatus)
          ? "CONFIRMED"
          : "TENTATIVE";
    const description = [input.seasonName, fixture.round, fixture.status]
      .filter((value): value is string => Boolean(value))
      .join(" · ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:criclume-${reference}@criclume.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${starts}`,
      `STATUS:${calendarStatus}`,
      `SUMMARY:${escapeCalendarText(`${fixture.homeTeam} v ${fixture.awayTeam}`)}`,
      `DESCRIPTION:${escapeCalendarText(description)}`,
    );
    if (fixture.ground) lines.push(`LOCATION:${escapeCalendarText(fixture.ground)}`);
    lines.push("END:VEVENT");
    included += 1;
  }
  lines.push("END:VCALENDAR");
  return {
    contents: lines.map(foldLine).join("\r\n") + "\r\n",
    included,
    skipped: input.fixtures.length - included,
  };
}
