import assert from "node:assert/strict";
import test from "node:test";
import { platformSections } from "../src/lib/navigation.ts";
import { can, platformRoles } from "../src/lib/platform.ts";
import { workspaceTasks } from "../src/lib/workspace-tasks.ts";

test("every role has distinct useful shortcuts without creating new permissions", () => {
  for (const role of platformRoles) {
    for (const kind of ["club", "league", "academy", "school"] as const) {
      const tasks = workspaceTasks(role, kind, platformSections);
      assert.ok(tasks.length > 0);
      assert.equal(new Set(tasks.map((task) => task.section)).size, tasks.length);
      for (const task of tasks) {
        assert.ok(platformSections.includes(task.section));
        assert.ok(!task.permission || can(role, task.permission));
      }
    }
  }
});

test("administrative shortcuts adapt to the organisation and available sections", () => {
  assert.equal(workspaceTasks("owner", "league", platformSections)[0]?.section, "competitions");
  assert.equal(workspaceTasks("club_admin", "academy", platformSections)[0]?.section, "academy");
  assert.deepEqual(
    workspaceTasks("team_manager", "club", ["messages"]).map((task) => task.section),
    ["messages"],
  );
  assert.deepEqual(workspaceTasks("viewer", "club", []), []);
  assert.ok(
    !workspaceTasks("viewer", "club", platformSections).some((task) => task.section === "safety"),
  );
});
