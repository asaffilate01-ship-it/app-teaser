# Account-bound ticket wallet and React lint migration – 14 December 2026

## Implementation

The personal ticket route now remounts its wallet by signed-in user and refresh revision, so an obsolete asynchronous read cannot update a replacement wallet. The existing my_tickets RPC is still authoritative. Its client verifies the authenticated account before and after the request and rejects non-array, duplicate-ID, invalid-date and unknown-status responses instead of reporting them as an empty wallet. No backend policy or payment operation changed.

The wallet keeps the existing six-hour match-day window, separates active confirmed/pending orders from past, used, rejected and cancelled orders, sorts by match date and shows the last successful check with a refresh action. The shared ticket card hides invalid or used entry codes and hides all entry codes in the personal wallet history. The gate RPC, not the presence of a code, remains the admission authority.

## Local verification and limitations

Node 22.16.0: four focused tests passed. TypeScript 5.8.3 strict standalone check of the helper passed. Exact local and committed Git blobs matched:
- src/lib/ticket-wallet.ts: 4b8eb57b78aa1232beefc2817ad2ecc29a428671
- tests/ticket-wallet.test.ts: 2feb5039306f8982215586fee55d43d38e31d118

The full checkout was blocked by github.com DNS resolution. Full CI, actual authenticated RPC behaviour (including an empty wallet), account switching, gate checks and rendered device acceptance still require verification. The list checks are limited to wallet identity, dates and status, not payment settlement or complete server-side authorisation. No ticket, payment, refund or production data mutation was made.

## Dependency migration

Dependabot PR #230 is stale/conflicting; historical quality run 48250837468 reported 171 lint errors and 30 warnings with eslint-plugin-react-hooks 7.1.1. Do not merge the stale dependency or disable its diagnostics to obtain a green build. The new wallet removes direct render-time Date.now() and synchronous initial state updates from an effect, and scopes reads by the account key.

Next: rebuild the upgrade on the then-current main with its exact lockfile; group and fix purity, refs and effect-state diagnostics; test each affected dashboard and scoring flow; run the existing five workflows. The old error count is historical, not a fresh inventory of main.

## External research

- [Eventbrite attendee app](https://www.eventbrite.com/help/en-us/articles/783059/how-to-use-the-eventbrite-iphone-app/): a dedicated ticket wallet, clear event information and entry codes; later evaluate secure wallet passes and ticket transfer independently.
- [Play Cricket OfficialsHQ](https://playcricket-support.zendesk.com/hc/en-us/articles/28289803011100-Accepting-or-Rejecting-an-Appointment): explicit acceptance, appointment details and mobile-first operational actions.
- [CricHeroes tournament organiser portfolio](https://blog.cricheroes.com/cricket-tournament-organiser-portfolio/): organiser readiness and match official coverage as distinct evidence, rather than inferred quality scores.
- [React state reset](https://react.dev/learn/preserving-and-resetting-state) and [React Hooks lint rules](https://react.dev/reference/eslint-plugin-react-hooks): account-scoped component keys and staged correction of compiler diagnostics.
- [cricket-mcp](https://github.com/mavaali/cricket-mcp) and [MCP Apps](https://apps.extensions.modelcontextprotocol.io/api/documents/overview.html): future separate historical analytics and interactive, read-only reviewed score/fixture tools. Any agentic ticket workflow must never expose private entry codes or trigger purchase, cancellation or refund without explicit verified authority and approval.

No external code, SDK, model or dataset installed; no paid provider or Lovable credits used.
