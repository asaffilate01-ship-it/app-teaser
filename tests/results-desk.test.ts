import assert from "node:assert/strict";
import test from "node:test";
import {
  deskState,
  filterResultFixtures,
  resultProblem,
  parseResultRuns,
  parseResultOvers,
  parseResultBonus,
  resultEntryProblem,
  resultsAgree,
  sortForAction,
  suggestedResult,
  type InboxFixture,
} from "../src/lib/results-desk.ts";

const now = Date.parse("2026-11-23T12:00:00Z");
const win = {
  winnerTeamId: "home",
  homeRuns: 150,
  awayRuns: 120,
  homeLegalBalls: 120,
  awayLegalBalls: 120,
};
const fixture = (patch: Partial<InboxFixture>): InboxFixture => ({
  fixtureId: "f",
  competitionId: "c",
  competition: "League",
  round: null,
  startsAt: "2026-11-22T10:00:00Z",
  status: "scheduled",
  homeTeamId: "home",
  awayTeamId: "away",
  home: "Riverside",
  away: "Hilltop",
  signedOffAt: null,
  officialResult: null,
  isLeagueAdmin: true,
  myTeamIds: [],
  reports: [],
  suggested: null,
  ...patch,
});
const report = (teamId: string, result: object) => ({
  teamId,
  result,
  note: "",
  submittedAt: "2026-11-22T18:00:00Z",
});

test("both teams matching is ready to sign off; different scores are a dispute", () => {
  assert.equal(
    deskState(fixture({ reports: [report("home", win), report("away", { ...win })] }), now),
    "ready",
  );
  assert.equal(
    deskState(
      fixture({ reports: [report("home", win), report("away", { ...win, awayRuns: 121 })] }),
      now,
    ),
    "disputed",
  );
});

test("a fixture with no report is overdue 48 hours after the start, waiting before that", () => {
  assert.equal(deskState(fixture({ startsAt: "2026-11-21T11:59:00Z" }), now), "overdue");
  assert.equal(deskState(fixture({ startsAt: "2026-11-21T12:01:00Z" }), now), "awaiting-both");
  assert.equal(deskState(fixture({ reports: [report("home", win)] }), now), "awaiting-one");
  assert.equal(deskState(fixture({ signedOffAt: "2026-11-23T09:00:00Z" }), now), "signed-off");
});

test("needs-action list puts disputes first, then overdue, then ready", () => {
  const list = sortForAction(
    [
      fixture({ fixtureId: "ready", reports: [report("home", win), report("away", win)] }),
      fixture({ fixtureId: "overdue", startsAt: "2026-11-01T10:00:00Z" }),
      fixture({
        fixtureId: "disputed",
        reports: [report("home", win), report("away", { ...win, winnerTeamId: "away" })],
      }),
    ],
    now,
  );
  assert.deepEqual(
    list.map((f) => f.fixtureId),
    ["disputed", "overdue", "ready"],
  );
});

test("result checks match the league rules", () => {
  assert.equal(resultProblem(win, "home", "away"), null);
  assert.equal(resultProblem({ noResult: true }, "home", "away"), null);
  assert.match(
    resultProblem({ ...win, tied: true }, "home", "away") ?? "",
    /winner, a tie or no result/,
  );
  assert.match(
    resultProblem({ ...win, homeLegalBalls: 0 }, "home", "away") ?? "",
    /at least one ball/,
  );
  assert.match(resultProblem({ ...win, winnerTeamId: "away" }, "home", "away") ?? "", /fewer runs/);
});

test("suggested result comes from the completed scored match", () => {
  const suggested = {
    matchId: "m",
    homeRuns: 140,
    homeLegalBalls: 120,
    awayRuns: 141,
    awayLegalBalls: 110,
    status: "completed",
    resultText: null,
  };
  assert.equal(suggestedResult(fixture({ suggested }))?.winnerTeamId, "away");
  assert.equal(suggestedResult(fixture({ suggested: { ...suggested, status: "live" } })), null);
  assert.equal(resultsAgree({ ...win, tied: false }, win), true);
});

test("results search preserves priority and does not index private IDs or team notes", () => {
  const items = [
    fixture({
      fixtureId: "secret-id",
      competition: "Winter League",
      home: "North",
      reports: [report("home", win)],
    }),
    fixture({
      fixtureId: "second",
      competition: "Winter League",
      home: "South",
      signedOffAt: "2026-11-23T09:00:00Z",
    }),
  ];
  assert.deepEqual(filterResultFixtures(items, "WINTER north", "all", now), [items[0]]);
  assert.deepEqual(filterResultFixtures(items, "secret-id", "all", now), []);
  assert.deepEqual(filterResultFixtures(items, "winter", "signed-off", now), [items[1]]);
  assert.deepEqual(filterResultFixtures(items, "", "all", now), items);
});

test("result entry parses exact cricket overs without silently truncating input", () => {
  assert.equal(parseResultOvers("19.4"), 118);
  assert.equal(parseResultOvers("20"), 120);
  assert.equal(parseResultOvers("0.1"), 1);
  assert.equal(parseResultOvers("0"), 0);
  for (const value of [
    "",
    "19.6",
    "19.40",
    "19.4.2",
    "-1",
    "1e3",
    "19.",
    ".4",
    "999999999999999999",
  ]) {
    assert.equal(parseResultOvers(value), undefined, value);
  }
});

test("runs and bonus inputs preserve zeros and reject malformed values", () => {
  assert.equal(parseResultRuns("0"), 0);
  assert.equal(parseResultRuns("150"), 150);
  for (const value of ["", "1.2", "-12", "1e3", "150x", "9007199254740992"]) {
    assert.equal(parseResultRuns(value), undefined, value);
  }
  assert.equal(parseResultBonus("0"), 0);
  assert.equal(parseResultBonus(".5"), 0.5);
  assert.equal(parseResultBonus("12.5"), 12.5);
  for (const value of [" ", "2.3.4", "1e3", "-1"]) {
    assert.ok(Number.isNaN(parseResultBonus(value)), value);
  }
});

test("malformed score entry blocks sign-off but does not block no-result or walkover for hidden scores", () => {
  const numbers = {
    homeRuns: "100",
    awayRuns: "90",
    homeOvers: "19.4",
    awayOvers: "18",
    homeBonus: "",
    awayBonus: "",
  };
  assert.equal(resultEntryProblem(numbers, true), null);
  assert.match(resultEntryProblem({ ...numbers, homeRuns: "1e3" }, true) ?? "", /whole/);
  assert.match(resultEntryProblem({ ...numbers, homeOvers: "1.2.3" }, true) ?? "", /0–5/);
  assert.equal(resultEntryProblem({ ...numbers, homeOvers: "1.2.3" }, false), null);
  assert.match(resultEntryProblem({ ...numbers, homeBonus: "1.2.3" }, false) ?? "", /bonus/i);
  assert.match(
    resultProblem({ ...win, homeRuns: Number.MAX_SAFE_INTEGER + 1 }, "home", "away") ?? "",
    /whole numbers/,
  );
});
