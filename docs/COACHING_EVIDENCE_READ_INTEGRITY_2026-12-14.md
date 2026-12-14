# Coaching evidence read integrity – 14 December 2026

## Scope
The existing coaching workspace now checks the signed-in account and the selected match owner and revision before loading evidence, then rechecks the revision and account before returning the result. The delivery and coaching-note queries reuse the existing exact-count bounded pagination helper. Delivery IDs, match ownership and strictly increasing sequence numbers are checked; gaps from superseded or voided deliveries are allowed. An unverified note list is unavailable, not a verified empty list. Role changes remount the match workspace.

These safeguards are not a transactional read of all coaching data. Notes or media may change without updating the match revision. Media-link and evidence-file pagination are separate existing paths and require further review. Existing server-side RLS remains authoritative. No hosted schema or policy was changed.

## Competitive and technical references
- [NV Play Video Analysis](https://www.nvplay.com/products/cricket-analysis-software): multi-match analysis, recorded delivery metadata and video-based coaching feedback.
- [CricketLogic](https://github.com/cricketlogic/cricketlogic): reproducible ball-by-ball aggregation, duplicate detection and context-aware filtering.
- [cricket-mcp](https://github.com/mavaali/cricket-mcp): natural-language queries over a separate cricket statistics dataset, a candidate for a separately authorised and attributed research connector.
- [OpenAI tool guardrails](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals): validate tool inputs and outputs and seek approval before consequential actions. Keep coaching suggestions separate from official score mutations and media publication.

No external code, dataset, SDK or provider was installed. Before adding a model or external statistical connector, verify licensing, provenance, tenant isolation, source revision, user consent, spend controls and explicit approval for side effects.

## Verification
Local Node 22.16.0: two focused regression tests passed; TypeScript 5.8.3 strict standalone check of the helper passed. Exact committed helper and test blobs match the locally tested files. Full application quality, browser, security, edge function and media-worker workflows are still required. Real authenticated RLS, hosted read-back and physical-device acceptance are not yet verified.
