# Officials workspace and lint compatibility – 14 December 2026

## Implemented

The personal umpire route now remounts by the authenticated account and explicit refresh revision. A failed read cannot leave the previous appointment list displayed. The existing loader checks the expected account before calling the existing profile-link RPC, rechecks after linking and loading, and validates panel ownership, organisation relationships, appointment IDs and availability scope. Empty arrays remain valid; an invalid panel response fails closed.

The workspace shows the last successful check and a manual refresh action. A single in-flight action locks the workspace until it refreshes. Account changes suppress obsolete action results; a failed or uncertain response directs the user to refresh before retrying. The UI does not claim an external notification or payment succeeded. Existing server policies remain authoritative.

The review panel flags future accepted/offered appointment starts less than eight hours apart across all the user's panels. This reuses the existing start-time heuristic; it is not a match-duration or travel-time overlap calculation. No appointment is automatically accepted, declined, published or reassigned.

## Verification

Actual local Node 22.16.0: four regression tests passed. TypeScript 5.8.3 strict standalone helper compilation passed. Exact locally tested and committed Git blob hashes matched:
- src/lib/official-workspace.ts: 383feff6e00204298628a81259af98fbd748c51b
- tests/official-workspace.test.ts: 105ca3f1ec3cf9fca6c94669706f392b754d3f9d

No full local application checkout: github.com DNS resolution unavailable. Full CI, real authenticated account switching, empty-panel RPC shape and role/RLS checks, action receipt/readback, and rendered mobile/tablet/desktop acceptance remain required. Read operations are not a transaction; an already issued write cannot be cancelled by component unmounting. Existing practice workspace is preserved. No hosted mutation was executed.

## Competitive references and further work

- [OfficialsHQ appointments](https://playcricket-support.zendesk.com/hc/en-us/articles/28289803011100-Accepting-or-Rejecting-an-Appointment), [dashboard](https://playcricket-support.zendesk.com/hc/en-us/articles/28289774085532-Managing-your-Dashboard) and [publication](https://playcricket-support.zendesk.com/hc/en-us/articles/28289965482140-Publish-Appointments): role-specific tasks, published offers and explicit replies. Next: organiser coverage and confirmation views without conflating draft and published allocations.
- [OR-Tools](https://github.com/google/or-tools) and [employee scheduling](https://developers.google.com/optimization/scheduling/employee_scheduling): constraint-based proposals for coverage, rest windows, availability and fair distribution. First use synthetic data; preserve qualification, consent, explicit publication and human review.
- [Cricket MCP](https://github.com/mavaali/cricket-mcp): coverage-aware historical research and evidence references. Keep licensed external statistics isolated from private club and official records.
- [MCP tools specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx) and [Agents SDK approval guidance](https://openai.github.io/openai-agents-js/guides/human-in-the-loop/): use server-authorised read-only tools, constrained inputs and outputs, explicit approval and replay-safe server-owned state for any future scheduling agent. No model decides or publishes appointments in this candidate.
- [React Hooks diagnostics](https://uk.react.dev/reference/eslint-plugin-react-hooks): remove render-time clock reads from the personal route and use asynchronous state publication. PR #230 still needs a fresh dependency upgrade on current main and a complete new diagnostics inventory. Do not suppress rules or change the working lockfile merely to merge it.

No new dependencies, copied external code, real AI calls, hosted changes or Lovable credits.
