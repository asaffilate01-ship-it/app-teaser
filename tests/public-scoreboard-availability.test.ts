import assert from "node:assert/strict";
import test from "node:test";
import { publicScoreboardAvailability } from "../src/lib/public-scoreboard-availability.ts";

const board = {
  matchId: "example-match",
  status: "live",
  updatedAt: "2026-12-09T12:00:00Z",
  homeTeam: { id: "home", name: "Home", shortName: "H" },
  awayTeam: { id: "away", name: "Away", shortName: "A" },
  liveState: { runs: 42 },
};

test("only a fresh, usable public response allows the scoreboard to display", () => {
  assert.equal(publicScoreboardAvailability(board, false, true), "published");
  assert.equal(publicScoreboardAvailability(null, false, true), "unavailable");
  assert.equal(publicScoreboardAvailability(board, true, true), "unverified");
  assert.equal(publicScoreboardAvailability(board, false, false), "offline");
  for (const value of [
    {},
    { ...board, liveState: null },
    { ...board, homeTeam: {} },
    { ...board, updatedAt: "invalid" },
  ])
    assert.equal(publicScoreboardAvailability(value, false, true), "unverified");
});
