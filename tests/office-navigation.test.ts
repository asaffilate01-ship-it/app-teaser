import assert from "node:assert/strict";
import test from "node:test";
import { officeNavigation } from "../src/lib/office-navigation.ts";

const items = [
  ["myday", "My cricket"],
  ["planning", "Planner"],
  ["events", "Events"],
  ["selection", "Team selection"],
  ["travel", "Travel"],
  ["fees", "Fees"],
  ["access", "Access"],
] as const;

test("player navigation prioritises personal tasks and keeps all supplied destinations", () => {
  const result = officeNavigation(items, "player");
  assert.deepEqual(
    result.primary.map(([id]) => id),
    ["myday", "events", "selection", "travel"],
  );
  const all = [...result.primary, ...result.secondary.flatMap((group) => group.items)];
  assert.equal(new Set(all.map(([id]) => id)).size, items.length);
});

test("manager navigation prioritises club planning but never creates unavailable tools", () => {
  const visible = items.filter(([id]) => id !== "myday");
  const result = officeNavigation(visible, "team_manager");
  assert.deepEqual(
    result.primary.map(([id]) => id),
    ["planning", "selection", "events", "travel"],
  );
  const limited = officeNavigation(
    items.filter(([id]) => id === "fees"),
    "team_manager",
  );
  assert.deepEqual(limited.primary, [["fees", "Fees"]]);
  assert.deepEqual(limited.secondary, []);
});
