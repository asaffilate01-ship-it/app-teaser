import assert from "node:assert/strict";
import test from "node:test";
import { csvCell, toCsv } from "../src/lib/stats-export.ts";

test("CSV neutralises formula-like text and preserves numeric scores", () => {
  for (const value of ["=1+1", "+1+1", "-1+1", "@SUM(A1)", "＝1", "＋1", "－1", "＠A1", "  =1"]) {
    assert.equal(csvCell(value), "'" + value);
  }
  for (const value of [42, -12, -0.25, "-12", "3.14"]) {
    assert.equal(csvCell(value), String(value));
  }
  assert.equal(csvCell(null), "");
  assert.equal(csvCell("North Club"), "North Club");
});

test("CSV quotes newlines, tabs, delimiters and embedded double quotes", () => {
  assert.equal(csvCell("\n=1"), '"\'\n=1"');
  assert.equal(csvCell("\t=1"), '"\'\t=1"');
  assert.equal(csvCell("\r=1"), '"\'\r=1"');
  assert.equal(csvCell("North;South"), '"North;South"');
  assert.equal(csvCell('North,"South"'), '"North,""South"""');
  assert.equal(
    toCsv([
      ["Team", "Points"],
      ["=1", 2],
    ]),
    "Team,Points\r\n'=1,2",
  );
});
