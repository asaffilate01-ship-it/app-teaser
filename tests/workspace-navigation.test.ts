import assert from "node:assert/strict";
import test from "node:test";
import { platformSections } from "../src/lib/navigation.ts";
import { platformRoles } from "../src/lib/platform.ts";
import { workspaceGroups, workspacePriority } from "../src/lib/workspace-priority.ts";
import {
  groupWorkspaceNavigation,
  workspaceSearchKeywords,
} from "../src/lib/workspace-navigation.ts";

test("grouped navigation preserves each supplied destination once across all roles", () => {
  const items = platformSections.map((id) => [id, id] as const);
  for (const role of platformRoles) {
    for (const kind of ["club", "league", "academy", "school"] as const) {
      const priority = workspacePriority(role, kind);
      const { primary, secondary } = groupWorkspaceNavigation(items, workspaceGroups, priority);
      assert.deepEqual(
        primary.map(([id]) => id),
        priority,
      );
      const ids = [...primary, ...secondary.flatMap((group) => group.items)].map(([id]) => id);
      assert.equal(ids.length, platformSections.length);
      assert.deepEqual(new Set(ids), new Set(platformSections));
      assert.ok(secondary.every((group) => group.items.length > 0));
    }
  }
});

test("navigation respects a restricted subset and never invents a missing shortcut", () => {
  const items = [
    ["office", "Office"],
    ["safety", "Safeguarding"],
    ["training", "Training"],
  ] as const;
  const { primary, secondary } = groupWorkspaceNavigation(
    items,
    workspaceGroups,
    workspacePriority("scorer", "club"),
  );
  assert.deepEqual(primary, []);
  assert.equal(secondary.flatMap((group) => group.items).length, items.length);
});

test("mobile shortcuts are capped and duplicate or unclassified destinations remain discoverable", () => {
  const items = ["a", "b", "c", "d", "e", "f", "a"].map((id) => [id, id] as const);
  const { primary, secondary } = groupWorkspaceNavigation(
    items,
    [{ label: "Group", sections: ["e", "e"] }],
    ["d", "b", "missing", "a", "c", "f"],
  );
  assert.deepEqual(
    primary.map(([id]) => id),
    ["d", "b", "a", "c"],
  );
  assert.deepEqual(secondary, [
    { label: "Group", items: [["e", "e"]] },
    { label: "Other sections", items: [["f", "f"]] },
  ]);
});

test("workspace search uses cricket vocabulary without changing available destinations", () => {
  assert.ok(workspaceSearchKeywords("office", "Club office", "Operations").includes("equipment"));
  assert.ok(workspaceSearchKeywords("capture", "Capture", "Match day").includes("camera"));
  assert.ok(workspaceSearchKeywords("intelligence", "Intelligence", "Coaching").includes("AI"));
  assert.deepEqual(workspaceSearchKeywords("unknown", "New section", "Other"), [
    "New section",
    "Other",
  ]);
  assert.deepEqual(workspaceSearchKeywords("constructor", "Example", "Other"), [
    "Example",
    "Other",
  ]);
  const supplied = [["training", "Training"]] as const;
  const { primary, secondary } = groupWorkspaceNavigation(supplied, workspaceGroups);
  assert.deepEqual(primary, supplied);
  assert.deepEqual(secondary, []);
});

test("club office search supports common match-day tasks", () => {
  assert.ok(
    workspaceSearchKeywords("planning", "Availability planner", "Match day").includes("fixtures"),
  );
  assert.ok(workspaceSearchKeywords("store", "Kit and shop", "Operations").includes("loans"));
  assert.ok(workspaceSearchKeywords("travel", "Travel", "Match day").includes("lifts"));
});
