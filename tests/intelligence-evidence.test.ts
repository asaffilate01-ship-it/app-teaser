import assert from "node:assert/strict";
import test from "node:test";
import {
  advisoryCurrent,
  readIntelligenceConnection,
  readIntelligenceHistory,
  readIntelligenceRequest,
} from "../src/lib/intelligence-evidence.ts";
import { handleCricketMcp } from "../supabase/functions/_shared/criclume-mcp.ts";
import { safeRunView } from "../supabase/functions/_shared/omniqora-contract.ts";

const id = "11111111-1111-4111-8111-111111111111";
const match = "22222222-2222-4222-8222-222222222222";
const revision = "2026-12-01T08:00:00Z";
const report = {
  requestId: id,
  task: "match_insights",
  status: "completed",
  sourceRevision: revision,
  humanReviewRequired: true,
  summary: "Review recorded score.",
  recommendations: ["Coach review."],
};

test("validated advisory is current only at its exact source revision", () => {
  const parsed = readIntelligenceRequest({ ...report, toolActions: ["write_score"] });
  assert.equal(parsed.summary, report.summary);
  assert.equal(advisoryCurrent(parsed, revision), true);
  assert.equal(advisoryCurrent(parsed, "2026-12-01T08:01:00Z"), false);
  assert.equal(advisoryCurrent(parsed, undefined), false);
  assert.doesNotMatch(JSON.stringify(parsed), /write_score/);
  assert.equal(
    readIntelligenceRequest({ ...report, sourceRevision: undefined }).summary,
    undefined,
  );
  assert.equal(readIntelligenceRequest({ ...report, status: "running" }).summary, undefined);
});

test("malformed receipts and mismatched requests fail closed", () => {
  for (const value of [
    null,
    { ...report, requestId: "wrong" },
    { ...report, status: "unknown" },
    { ...report, humanReviewRequired: false },
    { ...report, task: "change_scores" },
    { ...report, sourceRevision: "invalid" },
    { ...report, recommendations: [42] },
    { ...report, reservedMinor: 0, currency: "GBP" },
    { ...report, reservedMinor: 100, currency: "PKR" },
  ]) {
    assert.throws(() => readIntelligenceRequest(value));
  }
  assert.throws(() => readIntelligenceRequest(report, { requestId: match }));
  assert.throws(() => readIntelligenceRequest(report, { task: "bowling_coach" }));
});

test("history needs a completeness declaration and rejects duplicate request IDs", () => {
  assert.equal(readIntelligenceHistory({ requests: [] }).complete, false);
  assert.equal(readIntelligenceHistory({ requests: [], hasMore: true }).complete, false);
  assert.deepEqual(
    readIntelligenceHistory({ requests: [], hasMore: false, sourceRevision: revision }),
    { requests: [], complete: true, sourceRevision: revision },
  );
  assert.throws(() => readIntelligenceHistory({ requests: [report, report] }));
  assert.throws(() => readIntelligenceHistory(null));
});

test("connection proof requires strict booleans and the scoped budget contract", () => {
  const connection = {
    connection: "verified",
    entitlementActive: true,
    modelExecutionReady: false,
    budgetedAdmissionRequired: true,
  };
  assert.deepEqual(readIntelligenceConnection(connection), connection);
  assert.throws(() => readIntelligenceConnection({ ...connection, modelExecutionReady: "true" }));
  assert.throws(() => readIntelligenceConnection({ ...connection, entitlementActive: false }));
  assert.throws(() => readIntelligenceConnection(null));
});

test("invalid upstream state is not interpreted as queued or completed advice", () => {
  assert.throws(() => safeRunView({}));
  assert.throws(() => safeRunView({ run: { status: "unexpected" } }));
  const running = safeRunView({ run: { status: "running", result: { summary: "Draft" } } });
  assert.equal(running.summary, null);
  assert.deepEqual(running.recommendations, []);
});

test("MCP accepts scoped read calls only with a valid request ID and arguments", async () => {
  let reads = 0;
  const read = async () => {
    reads += 1;
    return { runs: 12 };
  };
  const request = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "criclume_match_summary", arguments: { organisationId: id, matchId: match } },
  };
  assert.equal(await handleCricketMcp({ ...request, id: undefined }, read), null);
  for (const value of [
    [],
    { ...request, id: {} },
    { ...request, params: { ...request.params, name: "write_score" } },
    { ...request, params: { ...request.params, arguments: [] } },
    {
      ...request,
      params: {
        ...request.params,
        arguments: { organisationId: id, matchId: match, tool: "write" },
      },
    },
  ]) {
    const result = await handleCricketMcp(value, read);
    assert.ok(result && "error" in result);
  }
  assert.equal(reads, 0);
  const allowed = await handleCricketMcp(request, read);
  assert.ok(allowed && "result" in allowed);
  assert.equal(reads, 1);
});
