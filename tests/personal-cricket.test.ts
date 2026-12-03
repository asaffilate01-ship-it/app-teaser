import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedPersonalReply,
  personalCareerRates,
  personalReplyOpen,
  readPersonalCareer,
} from "../src/lib/personal-cricket.ts";

const stats = {
  runs: 100,
  balls_faced: 80,
  fours: 10,
  sixes: 2,
  wickets: 4,
  balls_bowled: 72,
  runs_conceded: 60,
  catches: 3,
  stumpings: 0,
  run_outs: 1,
};

test("personal career rates use recorded runs and legitimate denominators", () => {
  const career = readPersonalCareer(stats)!;
  assert.deepEqual(personalCareerRates(career), {
    battingStrikeRate: 125,
    bowlingAverage: 15,
    bowlingStrikeRate: 18,
  });
  assert.equal(career.fours, 10);
  assert.equal(career.runOuts, 1);
});

test("missing and malformed career aggregates never become zero performance", () => {
  assert.equal(readPersonalCareer(undefined), null);
  assert.equal(readPersonalCareer({ ...stats, runs: null }), null);
  assert.equal(readPersonalCareer({ ...stats, balls_faced: -1 }), null);
  assert.equal(readPersonalCareer({ ...stats, wickets: 1.5 }), null);
  const career = readPersonalCareer({ ...stats, balls_faced: 0, wickets: 0 })!;
  assert.deepEqual(personalCareerRates(career), {
    battingStrikeRate: null,
    bowlingAverage: null,
    bowlingStrikeRate: null,
  });
});

const now = Date.parse("2027-01-01T10:00:00Z");
const event = {
  starts_at: "2027-01-02T10:00:00Z",
  cancelled_at: null,
  availability_open: true,
  reply_by: "2027-01-01T12:00:00Z",
};

test("quick replies respect cancellation, event start and the reply deadline", () => {
  assert.equal(personalReplyOpen(event, now), true);
  assert.equal(personalReplyOpen({ ...event, availability_open: false }, now), false);
  assert.equal(personalReplyOpen({ ...event, cancelled_at: event.starts_at }, now), false);
  assert.equal(personalReplyOpen({ ...event, reply_by: "invalid" }, now), false);
  assert.equal(personalReplyOpen({ ...event, reply_by: null }, Date.parse(event.starts_at)), false);
  assert.equal(personalReplyOpen(event, Date.parse(event.reply_by)), false);
});

test("reply confirmation accepts the server waiting list but rejects mismatched rows", () => {
  const request = {
    organisationId: "club",
    eventId: "match",
    playerId: "player",
    status: "available" as const,
  };
  const row = {
    organisation_id: "club",
    event_id: "match",
    player_id: "player",
    status: "waitlist",
  };
  assert.equal(confirmedPersonalReply(row, request), true);
  assert.equal(confirmedPersonalReply(null, request), false);
  assert.equal(confirmedPersonalReply({ ...row, player_id: "other" }, request), false);
  assert.equal(confirmedPersonalReply({ ...row, organisation_id: "other" }, request), false);
  assert.equal(confirmedPersonalReply({ ...row, status: "maybe" }, request), false);
});
