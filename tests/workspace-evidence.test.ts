import assert from "node:assert/strict";
import test from "node:test";
import { workspaceConnectionStatus, workspaceTaskEvidence } from "../src/lib/workspace-evidence.ts";

const loaded = { online: true, hasData: true, loading: false, refreshing: false, error: false };

test("workspace status distinguishes loaded records, offline, refreshing and failed requests", () => {
  assert.equal(workspaceConnectionStatus(loaded).label, "Records loaded");
  assert.equal(workspaceConnectionStatus({ ...loaded, online: false }).label, "Device offline");
  assert.match(workspaceConnectionStatus({ ...loaded, online: false }).detail ?? "", /last loaded/);
  assert.equal(workspaceConnectionStatus({ ...loaded, error: true }).label, "Last loaded records");
  assert.equal(
    workspaceConnectionStatus({ ...loaded, refreshing: true }).label,
    "Refreshing records",
  );
  assert.equal(
    workspaceConnectionStatus({ ...loaded, online: null, hasData: false }).label,
    "Awaiting records",
  );
});

const data = {
  matches: [
    { status: "live", cameraRooms: [{ status: "open", devices: [{}, {}] }] },
    { status: "innings_break", cameraRooms: [] },
    { status: "scheduled", cameraRooms: [{ status: "closed", devices: [{}] }] },
  ],
  fixtures: [{}, {}],
  players: [{}, {}, {}],
  aiCounts: { reviewRequired: 2 },
  videoCounts: { retentionDue: 1 },
};

test("task summaries use actual counts and respect role permissions", () => {
  assert.equal(
    workspaceTaskEvidence("scorer", "capture", data),
    "1 open rooms · 2 registered devices",
  );
  assert.equal(workspaceTaskEvidence("viewer", "capture", data), null);
  assert.equal(workspaceTaskEvidence("viewer", "league", data), "2 in progress · 1 scheduled");
  assert.equal(workspaceTaskEvidence("coach", "players", data), "3 visible player records");
  assert.equal(workspaceTaskEvidence("viewer", "players", data), null);
  assert.equal(workspaceTaskEvidence("owner", "competitions", data), "2 loaded fixtures");
  assert.equal(workspaceTaskEvidence("scorer", "analysis", data), null);
  assert.equal(workspaceTaskEvidence("coach", "analysis", data), "2 jobs marked for review");
  assert.equal(workspaceTaskEvidence("player", "safety", data), null);
  assert.match(workspaceTaskEvidence("safeguarding_officer", "safety", data) ?? "", /1 media/);
});
