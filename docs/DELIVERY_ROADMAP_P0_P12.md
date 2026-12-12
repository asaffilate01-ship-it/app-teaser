# CricLume delivery roadmap P0–P12

Baseline: 12 December 2026, main `0310f91b`. This is the execution backlog, not a launch certificate. The existing P0–P3 protected release workflow remains authoritative; the product roadmap uses different phase labels. Do not recreate the CricLume database, spend Lovable credits or enable paid providers by default.

| Phase | Delivery and acceptance |
| --- | --- |
| P0 | Correct Supabase project, migration parity, CI, backup and private-media restore, cross-tenant RLS. Issues #7 and PR #230. |
| P1 | Role-specific navigation and accessible responsive phone, tablet, desktop and PWA flows; verify loading, offline, failure and empty states. |
| P2 | Two scorers, real phones, offline conflicts, full innings and result sign-off; issue #8. |
| P3 | LiveKit, consent-gated multi-angle private recording, archive, replay and retention; issue #63. |
| P4 | Omniqora scoped binding, read-only MCP, six approved agents, budget admission, receipt settlement and human review; issue #44. |
| P5 | Club, academy and league onboarding, rosters, fixtures, selection, eligibility, officials and results; issue #45. |
| P6 | Provider-neutral payment handover, Stripe/Adyen acceptance, fees, tickets, sponsor payments and reconciliation; no live charges without approval. |
| P7 | Approve receiving service contracts, scope, identity, idempotency, revocation and dead-letter reconciliation before connecting other products. |
| P8 | Two-organisation field pilot, privacy and safeguarding acceptance, operational alarms, database and private media recovery exercise. |
| P9 | Native capture, signed iOS and Android builds, TestFlight and Play closed testing, account deletion and store privacy. |
| P10 | Reproducible cricket data tests and independently calibrated ball tracking and motion analysis; advisory only until validated. |
| P11 | Local rules, licensed rain calculation, translations, accessible public club domains, currency and tenant settings. |
| P12 | Approved commercial plans, support, real onboarding, usage metering, performance/load and incident acceptance. |

## Integration boundaries

CricLume owns the canonical match, score revision, competition, membership and consent records. Omniqora owns its reviewed model tariffs and usage receipts. Candidate Zoryn Pay, Native Build Studio, EventPlanr, Dishbee/MealDeck, Voxentri, Fanzeno and education/accounting products require separate receiving-repository and operator approval before connection. No cross-product service may query a tenant database directly.

Start with disabled-by-default service contracts for explicit, minimal event payloads and durable idempotent delivery; verify both sides before enabling any transport. Never export junior-identifiable data, private evidence, raw video, unrestricted credentials or financial identifiers by default.

## Current blockers

- Hooks 7.1.1 diagnostic run 48976342557 reported 113 errors across 57 files. Keep the current required lint configuration intact until the candidate passes all checks.
- Backup schedule is failing. Verify the existing project ref and fine-grained backups_read token in GitHub Actions secrets; use real provider evidence and independent restore rehearsal. Never change a failure to success to unblock a release.
- Native signing, provider credentials, real camera devices, consent, commercial terms, and live field tests need operator evidence; a green source build is not approval.

The Integration readiness panel shows the 13 delivery phases against configuration evidence only; it cannot approve release or switch on a service.
