# Linked media evidence integrity – 14 December 2026

## Implemented scope

The existing analysis workspace now reads delivery/media associations in stable composite-key order with exact per-page counts. It verifies each delivery belongs to the requested batch, verifies offsets and rejects duplicate associations via the existing verified pagination helper. The combined match limit is 10,000 links; larger sets must be reviewed within a narrower scope rather than reported as complete.

The linked clip action independently rechecks the authenticated actor, selected match owner and revision, active delivery, exact delivery/asset association and offsets, recording organisation and room match before requesting the existing consent-, blur- and retention-gated signed URL. The scope is checked again before returning the URL. The UI clears the previous preview and labels timing as estimated.

These are application-level safeguards, not replacement database permissions or atomic media snapshots. The current signed URL still authorises a whole permitted recording; the time fragment is not a server-enforced cut. An already-issued URL cannot be revoked by the client. Hosted RLS and authorised physical-device acceptance remain required. No production migrations or provider activation.

## Verification

Actual local Node 22.16.0: four focused regression tests passed. TypeScript 5.8.3 strict standalone checking of the helper passed. Exact local and committed Git blob hashes matched:
- src/lib/analysis-media-link.ts: c45a700443904635953234b605d0372cbdf04617
- tests/analysis-media-link.test.ts: 6f804f2117e336883eb2c67ac7354066a409abae

The execution environment could not resolve github.com for a full checkout. Full React build, browser, Edge, security and media-worker CI must pass on the candidate before merge. No hosted test query or authenticated live media test was performed.

## Competitive and integration references

- [NV Play Video Analysis](https://support.nvplay.com/hc/en-gb/articles/49779539426585-Getting-started-with-NV-Play-Video-Analysis): multi-camera capture, delivery-level metadata, custom highlight packages and multi-match comparison. Next: reviewed cross-match clip collections, not unreviewed public publishing.
- [CricHeroes](https://apps.apple.com/gb/app/cricheroes-cricket-scoring-app/id1222844050): mobile-first ball-by-ball scoring, live match centres, player profiles and automatic highlights. Next: fewer match-day taps, explicit scoring and media readiness, accessible player journeys.
- [cricket-mcp](https://github.com/mavaali/cricket-mcp): historical statistical querying over a separate DuckDB/Cricsheet corpus. Next: independently licensed, attributed, coverage-aware research tools with no private club data mixing.
- [MCP tools specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx) and [OpenAI guardrails and approvals](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals): user-visible tool calls, scoped read-only data, validated outputs and explicit approval before any consequential operation. Next: provider-neutral coaching drafts grounded in revision-bound evidence. AI must not edit scores or publish junior footage.
- [Supabase range](https://supabase.com/docs/reference/javascript/range) and [select](https://supabase.com/docs/reference/javascript/select): inclusive stable-order ranges and exact counts used by the existing verified pager.

No outside code, model, dataset, paid service or Lovable credits used.
