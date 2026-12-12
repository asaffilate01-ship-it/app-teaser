# CricLume to EventPlanr UK — reviewed local planning draft

The optional handover is a local JSON file, not an authenticated API connection. CricLume club event managers may prepare a draft for an active tournament or social event in their current club. It exports only the generic category and canonical UTC start/end instants. No club identity, event identifier, title, notes, venue, player, contact, guardian, financial data or credentials are included.

The EventPlanr UK event wizard can inspect a file locally, reject malformed or extended contracts, and only prefill a blank draft after an explicit user action. The user chooses the appropriate event category, UK postcode, budget, supplier requirements and final details. The ordinary authenticated EventPlanr save flow is unchanged. No automatic upload, event creation, supplier contact, booking, invoice, charge or external model call occurs. The handover is not a synchronisation channel or proof of identity.

Contract: `criclume.event-planning-draft.v1`, target `eventplanr-uk`, exact keys `schema`, `target`, `eventKind`, `startsAt`, `endsAt`; maximum 1024 characters; category tournament/social; canonical UTC instants, end strictly after start or null. Never append additional fields to v1.

Verify both PRs and the two-user workflow before advertising this as available. Later authenticated transport needs tenant binding, reviewed consent, source revision, idempotency, revocation and independent receiver-side authorisation.
