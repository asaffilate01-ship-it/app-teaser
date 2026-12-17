import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSetupChecklist,
  buildOrganisationSetupChecklist,
  setupProgress,
} from "../src/lib/setup-checklist.ts";

test("a brand-new club has only the club step done", () => {
  const steps = buildSetupChecklist({ teams: 0, players: 0, members: 1, matches: 0 });
  assert.deepEqual(setupProgress(steps), { done: 1, total: 5, percent: 20 });
});

test("the teams step needs two teams", () => {
  assert.equal(
    buildSetupChecklist({ teams: 1, players: 0, members: 1, matches: 0 })[1]?.done,
    false,
  );
  assert.equal(
    buildSetupChecklist({ teams: 2, players: 0, members: 1, matches: 0 })[1]?.done,
    true,
  );
});

test("the players step needs four players (two per team)", () => {
  assert.equal(
    buildSetupChecklist({ teams: 2, players: 3, members: 1, matches: 0 })[2]?.done,
    false,
  );
  assert.equal(
    buildSetupChecklist({ teams: 2, players: 4, members: 1, matches: 0 })[2]?.done,
    true,
  );
});

test("the checklist is complete with a second member and a first match", () => {
  const steps = buildSetupChecklist({ teams: 2, players: 4, members: 2, matches: 1 });
  assert.equal(setupProgress(steps).percent, 100);
});

test("club readiness requires actual roster evidence and active members, not counts", () => {
  const evidence = {
    kind: "club" as const,
    teams: [
      { id: "a", playerIds: ["1", "2", "3", "4"] },
      { id: "b", playerIds: [] },
      { id: "external", external: true, playerIds: ["3", "4"] },
    ],
    players: ["1", "2", "3", "4"].map((id) => ({ id })),
    members: [
      { role: "owner", status: "active" },
      { role: "coach", status: "invited" },
    ],
    competitions: [],
    fixtures: [],
    matches: [],
  };
  const steps = buildOrganisationSetupChecklist(evidence);
  assert.equal(steps.find((step) => step.id === "players")?.done, false);
  assert.equal(steps.find((step) => step.id === "team")?.done, false);
  const accepted = buildOrganisationSetupChecklist({
    ...evidence,
    teams: [
      { id: "a", playerIds: ["1", "2"] },
      { id: "b", playerIds: ["3", "4"] },
    ],
    members: [
      { role: "owner", status: "active" },
      { role: "coach", status: "active" },
    ],
    matches: [{ id: "match" }],
  });
  assert.equal(setupProgress(accepted).percent, 100);
});

test("league setup relies on competition and fixture evidence; schools use training squads", () => {
  const common = {
    teams: [
      { id: "a", playerIds: ["player"] },
      { id: "b", external: true, playerIds: [] },
    ],
    players: [{ id: "player" }],
    members: [
      { role: "owner", status: "active" },
      { role: "coach", status: "active" },
    ],
    competitions: [{ id: "cup" }],
    matches: [],
  };
  const league = buildOrganisationSetupChecklist({
    ...common,
    kind: "league",
    fixtures: [{ competitionId: "other" }],
  });
  assert.equal(league.find((step) => step.id === "match")?.done, false);
  assert.equal(
    setupProgress(
      buildOrganisationSetupChecklist({
        ...common,
        kind: "league",
        fixtures: [{ competitionId: "cup" }],
      }),
    ).percent,
    100,
  );
  for (const kind of ["academy", "school"] as const) {
    const steps = buildOrganisationSetupChecklist({ ...common, kind, fixtures: [] });
    assert.equal(steps.length, 4);
    assert.equal(setupProgress(steps).percent, 100);
    assert.ok(!steps.some((step) => step.id === "match"));
  }
});
