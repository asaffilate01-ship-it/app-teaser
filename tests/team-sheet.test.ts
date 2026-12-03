import assert from "node:assert/strict";
import test from "node:test";
import {
  battingOrderIssues,
  confirmedTeamPick,
  freeBattingPositions,
  orderTeamSheet,
  teamPickSlotFields,
  validBattingPosition,
  type TeamPick,
} from "../src/lib/team-sheet.ts";

const player: TeamPick = {
  id: "pick-a",
  organisation_id: "club",
  event_id: "match",
  player_id: "a",
  slot: "playing",
  batting_order: 2,
  captain: true,
  wicketkeeper: false,
};

test("demotion clears batting order and playing duties; promotion starts unassigned", () => {
  const reserve = teamPickSlotFields("reserve", player);
  assert.deepEqual(reserve, {
    slot: "reserve",
    batting_order: null,
    captain: false,
    wicketkeeper: false,
  });
  assert.deepEqual(teamPickSlotFields("playing", reserve), {
    slot: "playing",
    batting_order: null,
    captain: false,
    wicketkeeper: false,
  });
  assert.deepEqual(teamPickSlotFields("playing", player), {
    slot: "playing",
    batting_order: 2,
    captain: true,
    wicketkeeper: false,
  });
});

test("selection receipts reject missing, changed or wrongly scoped records", () => {
  assert.equal(confirmedTeamPick(player, player, player, player.id), true);
  assert.equal(confirmedTeamPick(null, player, player), false);
  assert.equal(confirmedTeamPick({ ...player, organisation_id: "other" }, player, player), false);
  assert.equal(confirmedTeamPick({ ...player, batting_order: 3 }, player, player), false);
  assert.equal(confirmedTeamPick({ ...player, captain: false }, player, player), false);
  assert.equal(confirmedTeamPick(player, player, player, "other"), false);
});

test("batting order rejects invalid positions and duplicates but allows unassigned players", () => {
  assert.equal(validBattingPosition(0, 11), false);
  assert.equal(validBattingPosition(12, 11), false);
  assert.equal(validBattingPosition(null, 11), true);
  assert.equal(validBattingPosition(1, 100), false);
  const second = { ...player, player_id: "b" };
  assert.deepEqual(battingOrderIssues([player, second], 11), [
    "Batting position 2 is assigned twice.",
  ]);
  assert.deepEqual(battingOrderIssues([{ ...player, slot: "reserve" }], 11), [
    "Clear or correct invalid batting positions.",
  ]);
  assert.deepEqual(battingOrderIssues([{ ...player, batting_order: null }], 11), []);
});

test("position options exclude occupied places and published order sorts unassigned players last", () => {
  const second = { ...player, player_id: "b", batting_order: 1 };
  const third = { ...player, player_id: "c", batting_order: null };
  assert.deepEqual(freeBattingPositions([player, second], "a", 4), [2, 3, 4]);
  assert.deepEqual(orderTeamSheet([third, player, second]), [second, player, third]);
});
