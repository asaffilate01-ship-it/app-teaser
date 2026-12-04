# CricLume product, UX and integration review — 2026-12-04

## Evidence and boundaries

Repository-level review; not certification of deployed criclume.com, production RLS,
live scoring devices, camera transport, payments or AI execution. Use the existing
CricLume Supabase project, never a replacement or another product's project.
No Lovable credits, paid model calls or new external integrations were used.

## Product opportunities

| Reference | Opportunity for CricLume | Current source / next action |
| --- | --- | --- |
| [Pitchero mobile team selection](https://help.pitchero.com/knowledge/mgr-app-team-selection) | Availability and selection acceptance are distinct. Contextual roster filters. | Availability, published team sheets and batting order exist. PR #199 adds planning/filter/navigation. Add versioned acceptance and withdrawal records next. |
| [Pitchero club app](https://help.pitchero.com/knowledge/mgr-app) | Same app for members and administrators, with role-aware actions. | Keep My Cricket and club office in a single authenticated shell; avoid duplicated admin-only mobile apps. |
| [Cricsheet](https://cricsheet.org/matches/) | A reproducible external reference for cricket data validation. | Use licensed, attributed JSON fixtures in an offline validation harness; do not import third-party player identities or assume professional stats represent club players. |

## Open-source engineering references

- [TanStack Virtual](https://github.com/TanStack/virtual): consider measured,
  accessible virtualization for large rosters, fixture lists and audit tables
  after profiling. Maintain keyboard access and search across the entire dataset.
- [shadcn responsive drawer guidance](https://ui.shadcn.com/docs/components/radix/drawer):
  use the already installed accessible dialog/drawer primitives; design CricLume's
  own information hierarchy, spacing and cricket-specific surfaces rather than
  copying a template. Avoid a new UI dependency until justified.
- [Vercel AI SDK](https://github.com/vercel/ai): already present in package.json.
  Use schema-validated model outputs and explicit tool approval; do not bypass
  Omniqora admission or add another independent billing path.
- [OpenAI Agents SDK](https://github.com/openai/openai-agents-js): reference for
  bounded delegation, guardrails, human approval, tracing and evaluation.
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk):
  evaluate the currently supported SDK and transport before integration. Expose
  explicit read-only tenant-scoped resources and tool schemas, not generic SQL,
  shell, arbitrary network access or unrestricted connectors. No MCP runtime
  is installed or exposed by this review.

## Implemented in this branch: personal action brief

Deterministic, local suggestions from the current club's loaded eligible linked
players, next 14 days of fixtures, published team sheets, pending lifts and
overdue equipment. The brief does not send notifications, mutate selections,
assume selection acceptance, diagnose injuries or contact an external LLM.
Actions link to existing authorised club tools. Data freshness is explicit.

## Responsive design acceptance

| Viewport | Acceptance criteria |
| --- | --- |
| 360 x 800 and 390 x 844 | Touch-friendly primary actions, readable labels, safe-area-aware navigation, no horizontal page overflow, no lost form input on rotation or reconnect. |
| 768 x 1024 and 1024 x 768 | Useful two-column layouts where space permits; accessible filters, roster actions and modal focus. |
| 1440 x 900 and 1920 x 1080 | Clear primary/secondary work areas, efficient keyboard navigation, concise tables, no giant blank panels. |

Test keyboard navigation, screen readers, zoom to 200%, long club/player names,
reduced motion, loading/error/stale/empty states, revoked memberships, multiple
linked children, switching clubs, offline scoring and duplicate submissions.
Capture actual screenshots and browser tests before declaring responsive QA passed.

## AI / agentic execution and MCP release gates

The existing `docs/OMNIQORA_INTELLIGENCE.md` and issues #7/#44 are authoritative
for activation. Inspect the worker, service credentials, tenant scope, match
revision, reviewed tariffs, atomic reservation and settlement, actual provider
receipts, cancellation, retry/idempotency and retention. Keep paid execution
disabled until those gates have evidence. Use aggregate-only inputs initially;
no junior-identifiable, medical or video data in general-purpose agents. A
human must review decisions about selections, communications, payments,
publication and safeguarding. Never treat model output as the authoritative
score or permission decision.

### Proposed first tool contracts (design only; not implemented MCP endpoints)

- `read_match_evidence`: authorised match identifier and expected revision;
  return aggregate evidence with revision and timestamp.
- `read_club_readiness`: bounded date range and organisation from verified
  server session; return aggregate availability counts, never private notes.
- `draft_coaching_brief`: structured evidence references, confidence/limitations,
  coach-review status; no mutation or publication.

Fail closed on stale evidence, wrong tenant, missing entitlements, missing
consent, unverified budget or malformed output. Audit tool invocations without
storing unnecessary personal data. Credentials and model configuration stay
server-side.

## Next build sequence

1. Complete validation and merge pending availability/navigation changes.
2. Versioned selection acceptance/withdrawal; transactional replacement workflow.
3. Structured catering requests and volunteer duties; private allergy handling
   only after an appropriate safeguarding and data-protection design.
4. Injury/readiness workflow with restricted access and minimum disclosed facts,
   never automated medical or return-to-play decisions.
5. Season-based personal stats with verified dismissals and runs conceded.
6. League and tournament organiser workflows; fixture and result integration.
7. Production acceptance of existing AI bridge, bounded read-only worker and
   consent-safe tool contracts; no duplicate provider/billing architecture.
8. Device QA, deployment/migration reconciliation, backup restore and live pilot.

No new package, external API, model, worker, MCP endpoint, database migration,
production setting or native app binary is added by this branch.
