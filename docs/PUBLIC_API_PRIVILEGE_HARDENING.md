# Public API role privilege hardening

Read-only inspection of the existing CricLume hosted project found 125 public tables owned by postgres, with 76 retaining table-level TRUNCATE, REFERENCES and TRIGGER grants for API roles. All public tables having RLS does not make those management privileges necessary or safe. This is a defence-in-depth improvement: Supabase's normal REST data API does not directly provide TRUNCATE and API roles cannot sign in directly. Do not describe the grants alone as a confirmed remote exploit.

Migration `0049_public_api_privilege_hardening.sql` removes only these unnecessary grants for PUBLIC, anon and authenticated on postgres-owned public tables and corresponding future table defaults. It does not alter data, regular SELECT/INSERT/UPDATE/DELETE grants, existing RLS policies, function privileges or service_role grants. It refuses to certify success if unexpected inherited table grants remain. The migration follows 0048 in the existing custom Drizzle history and does not change old entries.

## Authorised deployment gate

Use the existing CricLume Lovable-linked project, not a new Supabase project. Before applying, verify the current migration ledger, backup/recovery evidence and exact source release. Use the existing approved Drizzle migration process as postgres, with the existing migrations in their canonical order. Do not manually advance the ledger, apply raw production DDL outside the approved process, or reset any database. The previously inspected ledger contained 48 migrations through 0047, so both 0048 and 0049 require deployment and read-back.

Run the read-only SQL in `verification/hosted-privilege-audit.sql` after deployment. The expected state is zero API table-management grants, 50 recorded Drizzle migrations through 0049, anonymous board SELECT false, API board creator UPDATE false, and API board status UPDATE true. Separately test the policy behaviour with approved synthetic accounts; aggregate grants alone do not prove tenant isolation or adult eligibility.

The isolated PGlite test is included in the required quality workflow and proves that scoped revocation preserves data, ordinary permissions, service role, future-table defaults and unrelated schemas. This is not evidence of a hosted migration or restore rehearsal.
