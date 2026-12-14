import { handleCricketMcp } from "../_shared/criclume-mcp.ts";
import { requireUser, requireOrganisationRole } from "../_shared/supabase.ts";
import {
  requirePost,
  requireTrustedOrigin,
  handleOptions,
  corsHeaders,
  json,
} from "../_shared/http.ts";
import { privacySafeMatchContext, sameScoreRevision } from "../_shared/omniqora-contract.ts";

function privateJson(data: unknown, status: number, request: Request): Response {
  const response = json(data, status, request);
  response.headers.set("cache-control", "no-store");
  return response;
}
Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;
  try {
    requirePost(request);
    requireTrustedOrigin(request);
    if (Deno.env.get("CRICLUME_MCP_ENABLED") !== "true")
      return privateJson({ error: "MCP evidence connector is disabled." }, 503, request);
    const { client, user } = await requireUser(request);
    const raw = await request.text();
    if (raw.length > 4096) return privateJson({ error: "Request too large" }, 413, request);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return privateJson(
        { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
        400,
        request,
      );
    }
    const result = await handleCricketMcp(parsed, async (tool, org, matchId) => {
      await requireOrganisationRole(client, user.id, org, [
        "owner",
        "league_admin",
        "club_admin",
        "coach",
        "safeguarding_officer",
      ]);
      const { data: m, error } = await client
        .from("matches")
        .select("id,status,live_state,updated_at")
        .eq("id", matchId)
        .eq("owner_organisation_id", org)
        .single();
      if (error || !m) throw new Error("Unavailable");
      const receipt = {
        receiptVersion: "criclume.mcp-evidence.v1",
        organisationId: org,
        matchId,
        sourceRevision: m.updated_at,
        observedAt: new Date().toISOString(),
      };
      if (tool === "criclume_match_summary")
        return {
          ...receipt,
          evidence: privacySafeMatchContext(m.live_state, m.status),
        };
      const r = await client
        .from("criclume_analysis_files")
        .select("kind")
        .eq("organisation_id", org)
        .eq("match_id", matchId)
        .gt("retention_expires_at", new Date().toISOString())
        .order("id")
        .limit(101);
      if (r.error) throw r.error;
      // Recheck current membership and revision after the media read. No mixed
      // score revisions may be presented as one coherent evidence packet.
      await requireOrganisationRole(client, user.id, org, [
        "owner",
        "league_admin",
        "club_admin",
        "coach",
        "safeguarding_officer",
      ]);
      const current = await client
        .from("matches")
        .select("updated_at")
        .eq("id", matchId)
        .eq("owner_organisation_id", org)
        .single();
      if (current.error || !sameScoreRevision(m.updated_at, current.data?.updated_at))
        throw new Error("Evidence revision changed");
      return {
        ...receipt,
        sampledFiles: Math.min(r.data.length, 100),
        hasMore: r.data.length > 100,
        images: r.data.slice(0, 100).filter((f) => f.kind === "image").length,
        videos: r.data.slice(0, 100).filter((f) => f.kind === "video").length,
        externalMediaExecutionEnabled: false,
      };
    });
    return result === null
      ? new Response(null, { status: 202, headers: corsHeaders(request) })
      : privateJson(result, 200, request);
  } catch {
    return privateJson({ error: "Authenticated scoped MCP request required." }, 403, request);
  }
});
