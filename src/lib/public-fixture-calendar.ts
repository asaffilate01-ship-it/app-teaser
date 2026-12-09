import { fixtureCalendarIcs, fixtureStartUtc } from "./fixture-calendar.ts";
import { publicScoreboardShareUrl } from "./public-scoreboard-sharing.ts";

export interface PublicFixtureCalendar {
  slug: string;
  status: string;
  startsAt: string | null;
  homeTeam: string;
  awayTeam: string;
  ground: string | null;
}

export function publicFixtureCalendarAvailable(fixture: PublicFixtureCalendar): boolean {
  return (
    fixture.status === "scheduled" &&
    fixtureStartUtc(fixture.startsAt) !== null &&
    publicScoreboardShareUrl("https://criclume.com", fixture.slug) !== null
  );
}

/** This export contains only the published fixture's fields, never a private match UUID. */
export function publicFixtureCalendarIcs(fixture: PublicFixtureCalendar, generatedAt: Date) {
  if (!publicFixtureCalendarAvailable(fixture)) return null;
  const result = fixtureCalendarIcs({
    competitionId: "public",
    competitionName: "CricLume fixtures",
    seasonName: "",
    fixtures: [
      {
        id: fixture.slug,
        startsAt: fixture.startsAt,
        homeTeam: fixture.homeTeam,
        awayTeam: fixture.awayTeam,
        ground: fixture.ground,
        round: null,
        status: "scheduled",
      },
    ],
    generatedAt,
  });
  return result.included === 1 ? result.contents : null;
}
