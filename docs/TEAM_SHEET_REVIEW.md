# Team-sheet review and member navigation

This phase extends the existing club-office workflow, with no new database schema or provider.

- Managers review the current lineup and selection warnings. Duplicate picks, invalid roles,
  invalid positions, ineligible players and oversized sides block publication.
- Immediately before publishing, the client fetches the scoped lineup and availability records
  with verified pagination; a changed roster or changed selected-player reply requires review.
- The event write compares the previously loaded event version and publication state and checks the
  returned row. Existing database permissions remain authoritative.
- These are separate read and write requests, not an atomic roster/publication transaction.
  A future server-side RPC must lock the event and roster and enforce the same checks atomically.
- Personal action links and schedule cards select the matching published fixture. An unpublished
  or missing target never silently switches to a different match.
- Published lineups use responsive batting-position rows and explicit role labels.
- Selection does not mean attendance acceptance. Do not reuse availability as acceptance.

## Future phase: explicit selection responses

[Pitchero](https://help.pitchero.com/knowledge/mgr-app-team-selection) and
[Teamo](https://sites.teamo.chat/teamo/selection) distinguish selection confirmation from
availability. CricLume should support versioned accept/decline/withdraw records for eligible linked
players and guardians. Require active membership, a current published revision, exact player scope,
revocation handling, idempotency, audit events and server-side transaction tests. Do not add a
client-only confirmation or expose junior information to generic agents.

The [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) is a candidate for
future tenant-scoped read-only tools; [Cricsheet](https://cricsheet.org/matches/) can help validate
cricket scoring and analytics. Neither is installed or connected by this change. Omniqora paid
execution remains gated by existing consent, budget, worker and provider verification.

Verify production RLS and the deployed release separately. Test real browser and phone layouts,
long names, stale refreshes, unpublishing while open, missing fixtures and concurrent edits.
