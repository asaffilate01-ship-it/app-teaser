import assert from "node:assert/strict";
import test from "node:test";
import { mcpEvidenceCurrent, verifyMcpEvidence } from "../src/lib/mcp-evidence.ts";
import { handleCricketMcp } from "../supabase/functions/_shared/criclume-mcp.ts";

const scope = {
  organisationId: "f0000000-0000-4000-8000-000000000001",
  matchId: "f0000000-0000-4000-8000-000000000002",
  sourceRevision: "2026-12-09T12:00:00Z",
};
const observedAt = "2026-12-09T12:00:01.000Z";
const now = () => Date.parse(observedAt) + 1000;
const receipt = { receiptVersion: "criclume.mcp-evidence.v1", ...scope, observedAt };
const args = { organisationId: scope.organisationId, matchId: scope.matchId };
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const names = ["criclume_match_summary", "criclume_media_inventory"];
const summary = {
  ...receipt,
  evidence: {
    runs: 42,
    wickets: 2,
    overs: "8.3",
    target: null,
    recent: ["1", "W"],
    matchStatus: "live",
    evidencePolicy: "aggregates_only;no_children_or_biometrics;human_review_required",
    privateName: "must-not-return",
  },
};
const inventory = {
  ...receipt,
  sampledFiles: 3,
  images: 2,
  videos: 1,
  hasMore: false,
  externalMediaExecutionEnabled: false,
};

function transport(
  options: { invalidCatalog?: boolean; wrongId?: boolean; invalidMedia?: boolean } = {},
) {
  const requests: Record<string, unknown>[] = [];
  const invoke = async (request: Record<string, unknown>) => {
    requests.push(request);
    const result =
      request["method"] === "tools/list"
        ? {
            tools: names.map((name) => ({
              name,
              annotations: { ...annotations, destructiveHint: Boolean(options.invalidCatalog) },
            })),
          }
        : {
            isError: false,
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  (request["params"] as { name: string }).name === names[0]
                    ? summary
                    : {
                        ...inventory,
                        externalMediaExecutionEnabled: Boolean(options.invalidMedia),
                      },
                ),
              },
            ],
          };
    return { jsonrpc: "2.0", id: options.wrongId ? "wrong" : request["id"], result };
  };
  let next = 0;
  return { requests, invoke, id: () => "test-" + ++next };
}

test("MCP evidence uses only the fixed catalog and explicit match/organisation arguments", async () => {
  const { requests, invoke, id } = transport();
  const evidence = await verifyMcpEvidence(scope, invoke, id, now);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[1]?.["params"], { name: names[0], arguments: args });
  assert.deepEqual(requests[2]?.["params"], { name: names[1], arguments: args });
  assert.equal(evidence.summary.evidence.runs, 42);
  assert.equal(evidence.inventory.sampledFiles, 3);
  assert.doesNotMatch(JSON.stringify(evidence), /must-not-return|privateName/);
});

test("wrong response IDs, mutable catalogs and external media execution are rejected", async () => {
  for (const options of [{ invalidCatalog: true }, { wrongId: true }, { invalidMedia: true }]) {
    const { invoke, id } = transport(options);
    await assert.rejects(verifyMcpEvidence(scope, invoke, id, now));
  }
});

test("actual MCP handler and client agree on scoped revision receipts", async () => {
  let id = 0;
  const evidence = await verifyMcpEvidence(
    scope,
    (request) =>
      handleCricketMcp(request, async (tool, organisationId, matchId) => {
        assert.deepEqual({ organisationId, matchId }, args);
        return tool === names[0] ? summary : inventory;
      }),
    () => String(++id),
    now,
  );
  assert.equal(mcpEvidenceCurrent(evidence, scope, now()), true);
  assert.equal(mcpEvidenceCurrent(evidence, scope, now() + 120_000), false);
  assert.equal(
    mcpEvidenceCurrent(evidence, { ...scope, sourceRevision: observedAt }, now()),
    false,
  );
});

test("old connector versions, other tenants and mixed or stale revisions fail closed", async () => {
  for (const patch of [
    { receiptVersion: undefined },
    { organisationId: scope.matchId },
    { matchId: scope.organisationId },
    { sourceRevision: observedAt },
    { observedAt: "2026-12-09T11:50:00.000Z" },
    { observedAt: "2026-12-09T12:01:00.000Z" },
  ]) {
    let id = 0;
    await assert.rejects(
      verifyMcpEvidence(
        scope,
        (request) =>
          handleCricketMcp(request, async (tool) =>
            tool === names[0] ? summary : { ...inventory, ...patch },
          ),
        () => String(++id),
        now,
      ),
    );
  }
});
