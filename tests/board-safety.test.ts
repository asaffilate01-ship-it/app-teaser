import assert from "node:assert/strict";
import test from "node:test";
import {
  boardCanClose,
  boardDraftInput,
  boardDraftReceiptMatches,
  boardReceiptMatches,
} from "../src/lib/board-safety.ts";

const form = {
  kind: "match_wanted",
  title: " Sunday friendly ",
  detail: "",
  country: "gb",
  region: "",
  town: "",
  date: "2027-05-02",
  format: "T20",
  contact: "",
};

test("club posting requires manager permission and valid bounded data", () => {
  const input = boardDraftInput(form, "club", "Club", "user", true, "post");
  assert.ok(input);
  assert.equal(input.title, "Sunday friendly");
  assert.equal(input.country_code, "GB");
  assert.equal(input.created_by, "user");
  assert.equal(boardDraftInput(form, "club", "Club", "user", false, "post"), null);
  for (const change of [
    { kind: "player_available" },
    { title: "x" },
    { country: "GBR" },
    { date: "2027-02-30" },
    { contact: "x".repeat(201) },
  ]) {
    assert.equal(
      boardDraftInput({ ...form, ...change }, "club", "Club", "user", true, "post"),
      null,
    );
  }
});

test("post closure and receipt verification cannot confuse different owners or clubs", () => {
  const row = boardDraftInput(form, "club", "Club", "user", true, "post");
  assert.ok(row);
  assert.equal(boardCanClose(row, "other-club", "other-user", true), false);
  assert.equal(boardCanClose(row, "club", "other-user", false), false);
  assert.equal(boardCanClose(row, "club", "other-user", true), true);
  assert.equal(boardCanClose({ ...row, organisation_id: null }, "club", "user", false), true);
  assert.equal(boardReceiptMatches({ ...row, status: "closed" }, row, "closed"), true);
  assert.equal(boardReceiptMatches(row, row, "closed"), false);
  assert.equal(boardReceiptMatches({ ...row, created_by: "other" }, row, "open"), false);
  assert.equal(boardReceiptMatches({ ...row, organisation_id: "other" }, row, "open"), false);
  assert.equal(boardReceiptMatches(null, row, "open"), false);
});

test("a recovered post must match every original draft field", () => {
  const row = boardDraftInput(form, "club", "Club", "user", true, "post");
  assert.ok(row);
  assert.equal(boardDraftReceiptMatches(row, row), true);
  assert.equal(boardDraftReceiptMatches({ ...row, title: "Changed" }, row), false);
  assert.equal(boardDraftReceiptMatches({ ...row, contact: "Other contact" }, row), false);
  assert.equal(boardDraftReceiptMatches({ ...row, status: "closed" }, row), false);
});
