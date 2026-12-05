# Squad cover review and CI maintenance

## Implemented

- Staff can review eligible available reserves, unselected players, ambiguous replies and fixture
  commitments using the existing authorized match-day records.
- The advisory desk never edits a selection; it focuses the existing roster by player ID.
- A known earlier fixture finish is sufficient to classify overlap or separation. Missing
  or invalid timing stays unresolved; no default match duration or inferred availability is used.
- A reserve or 12th-player selection for another fixture is also a commitment to review.
- Selection and availability remain distinct from acceptance. No automated player ranking by
  talent, age, health or private data; staff decide after review.
- Lint and formatting run immediately after the frozen install so formatting errors surface
  before the more expensive database/scoring/build steps. No test or security gate removed.

## References and next steps

- [Pitchero selection](https://help.pitchero.com/knowledge/mgr-app-team-selection) and
  [Teamo selection](https://sites.teamo.chat/teamo/selection): distinguish invitation response
  from availability, draft from published selections and role-aware match-day review.
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk): future read-only
  aggregate fixture readiness contract. Derive server-side scope from the session; no junior
  identities, arbitrary SQL, public endpoint or automatic writes. Keep Omniqora admission
  and worker/provider verification intact. The squad-cover desk is deterministic, not an LLM.
- [PR #5](https://github.com/asaffilate01-ship-it/app-teaser/pull/5): the old grouped dependency
  update failed installation and is not a safe merge. Rebuild each compatible upgrade on main,
  regenerate the Bun lockfile with the actual package resolver, and run all checks. Do not
  downgrade already-patched TanStack/Zod dependencies or overwrite current overrides.

Separate selection acceptance and atomic publication require authorized schema/RLS work and
transaction tests. No schema, external model, connector or new dependency is introduced here.
Production and physical-device acceptance remain separate.
