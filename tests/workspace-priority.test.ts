import assert from "node:assert/strict";
import test from "node:test";
import { platformSections } from "../src/lib/navigation.ts";
import { platformRoles } from "../src/lib/platform.ts";
import { orderWorkspaceItems, workspacePriority } from "../src/lib/workspace-priority.ts";

test("every role receives four distinct, existing workspace shortcuts", () => {
  for (const role of platformRoles) {
    for (const kind of ["club", "league", "academy", "school"] as const) {
      const priority = workspacePriority(role, kind);
      assert.equal(priority.length, 4);
      assert.equal(new Set(priority).size, 4);
      assert.ok(priority.every((section) => platformSections.includes(section)));
      assert.equal(priority[0], "overview");
    }
  }
});

test("league and academy owners reach their own operational areas first", () => {
  assert.deepEqual(workspacePriority("owner", "league"), [
    "overview",
    "league",
    "competitions",
    "leaguedesk",
  ]);
  assert.deepEqual(workspacePriority("owner", "academy"), [
    "overview",
    "academy",
    "training",
    "players",
  ]);
  assert.deepEqual(workspacePriority("coach", "club"), [
    "overview",
    "training",
    "players",
    "analysis",
  ]);
});

test("role-aware navigation reorders existing items without changing access or mutating them", () => {
  const items = platformSections.map((id) => [id, id] as const);
  const priority = workspacePriority("scorer", "club");
  const ordered = orderWorkspaceItems(items, priority);
  assert.deepEqual(
    ordered.slice(0, 4).map(([id]) => id),
    priority,
  );
  assert.deepEqual(new Set(ordered.map(([id]) => id)), new Set(platformSections));
  assert.deepEqual(
    items.map(([id]) => id),
    platformSections,
  );
  const restricted = items.filter(([id]) => id === "overview" || id === "office");
  assert.deepEqual(orderWorkspaceItems(restricted, priority), restricted);
});
