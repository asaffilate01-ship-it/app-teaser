import { z } from "zod";

const tools = ["criclume_match_summary", "criclume_media_inventory"] as const;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const count = (max: number) => z.number().int().min(0).max(max);
const toolSchema = z.object({
  name: z.enum(tools),
  annotations: z.object({
    readOnlyHint: z.literal(true),
    destructiveHint: z.literal(false),
    idempotentHint: z.literal(true),
    openWorldHint: z.literal(false),
  }),
});
const catalogSchema = z.object({ tools: z.array(toolSchema).length(2) });
const revision = z
  .string()
  .max(50)
  .refine((value) => Number.isFinite(Date.parse(value)));
const receiptSchema = z.object({
  receiptVersion: z.literal("criclume.mcp-evidence.v1"),
  organisationId: z.string().regex(uuid),
  matchId: z.string().regex(uuid),
  sourceRevision: revision,
  observedAt: z.string().refine((value) => {
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString() === value;
  }),
});
export const mcpEvidenceLifetimeMs = 2 * 60_000;
const summarySchema = receiptSchema.extend({
  evidence: z.object({
    runs: count(2000).nullable(),
    wickets: count(10).nullable(),
    overs: z
      .string()
      .regex(/^\d{1,3}\.\d$/)
      .nullable(),
    target: count(3000).nullable(),
    recent: z.array(z.enum(["0", "1", "2", "3", "4", "5", "6", "W", "Wd", "Nb", "·", "?"])).max(6),
    matchStatus: z.enum(["live", "completed", "innings_break", "draft", "scheduled", "unknown"]),
    evidencePolicy: z.literal("aggregates_only;no_children_or_biometrics;human_review_required"),
  }),
});
const inventorySchema = receiptSchema
  .extend({
    sampledFiles: count(100),
    images: count(100),
    videos: count(100),
    hasMore: z.boolean(),
    externalMediaExecutionEnabled: z.literal(false),
  })
  .refine((value) => value.images + value.videos <= value.sampledFiles);

const envelope = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.string(),
  result: z.unknown(),
  error: z.never().optional(),
});
const toolResult = z.object({
  isError: z.literal(false),
  content: z.array(z.object({ type: z.literal("text"), text: z.string().max(4096) })).length(1),
});

function readResult(value: unknown, requestId: string): unknown {
  const response = envelope.parse(value);
  if (response.id !== requestId) throw new Error("Unexpected MCP response identity.");
  return response.result;
}

function readTool(value: unknown, requestId: string): unknown {
  const result = toolResult.parse(readResult(value, requestId));
  return JSON.parse(result.content[0]!.text) as unknown;
}

export type McpEvidence = {
  summary: z.infer<typeof summarySchema>;
  inventory: z.infer<typeof inventorySchema>;
};

/** Only fixed read-only operations; reconstruct safe aggregate results, never return raw tool output. */
export async function verifyMcpEvidence(
  scope: { organisationId: string; matchId: string; sourceRevision: string },
  invoke: (request: Record<string, unknown>) => Promise<unknown>,
  requestId: () => string,
  now: () => number = Date.now,
): Promise<McpEvidence> {
  if (
    !uuid.test(scope.organisationId) ||
    !uuid.test(scope.matchId) ||
    !revision.safeParse(scope.sourceRevision).success
  )
    throw new Error("A valid club and match are required.");
  const catalogId = requestId();
  const catalog = catalogSchema.parse(
    readResult(await invoke({ jsonrpc: "2.0", id: catalogId, method: "tools/list" }), catalogId),
  );
  if (new Set(catalog.tools.map((tool) => tool.name)).size !== tools.length)
    throw new Error("MCP tools are incomplete.");
  const read = async (name: (typeof tools)[number]) => {
    const id = requestId();
    return readTool(
      await invoke({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name,
          arguments: { organisationId: scope.organisationId, matchId: scope.matchId },
        },
      }),
      id,
    );
  };
  const summary = summarySchema.parse(await read("criclume_match_summary"));
  const inventory = inventorySchema.parse(await read("criclume_media_inventory"));
  const evidence = { summary, inventory };
  if (!mcpEvidenceCurrent(evidence, scope, now()))
    throw new Error("MCP evidence scope, revision or freshness could not be verified.");
  return evidence;
}

export function mcpEvidenceCurrent(
  evidence: McpEvidence,
  scope: { organisationId: string; matchId: string; sourceRevision: string },
  now: number,
): boolean {
  if (!Number.isFinite(now)) return false;
  const valid = (receipt: z.infer<typeof receiptSchema>) => {
    const observed = Date.parse(receipt.observedAt);
    return (
      receipt.organisationId === scope.organisationId &&
      receipt.matchId === scope.matchId &&
      receipt.sourceRevision === scope.sourceRevision &&
      Number.isFinite(observed) &&
      observed <= now + 10_000 &&
      now - observed < mcpEvidenceLifetimeMs
    );
  };
  return valid(evidence.summary) && valid(evidence.inventory);
}
