# Board safeguarding database change

Issue #288: source migration `0048_board_safeguarding.sql` is an interim, conservative control, not a verified-adult eligibility service.

- New personal adverts cannot be inserted by authenticated clients.
- Existing personal adverts are readable and closable by the creator only. No rows are deleted.
- Club adverts require the existing event-manager authorisation and a bounded expiry.
- Authenticated updates can only close posts; identity, ownership, scope, content and expiry cannot be rewritten.
- The hosted grant audit also found broad default grants for anon and authenticated, including TRUNCATE. Explicitly remove these and grant only the needed authenticated privileges; preserve service-role access. The read-only production count was zero posts at inspection.
- Club contacts are still publicly visible to signed-in users for open club adverts. Operators must prohibit junior details in club content.

The existing Lovable-linked production database uses the Drizzle custom SQL history; its schema is intentionally blank. The manually prepared custom migration metadata extends the previous empty schema snapshot without editing old migrations. Verify the existing migration ledger and apply through the authorised CricLume release process only. Never apply to a different product or reset the database. The isolated PGlite fixture uses original board DDL and a scoped stand-in for the existing event-manager helper; it does not establish deployed policy parity or full adult eligibility.

After applying, verify live policy and privileges by read-only inspection, perform negative tests under approved synthetic accounts and review existing personal adverts under the safeguarding policy. A future migration may re-enable personal posting only after independently verified age eligibility, revocation and privacy controls are approved.
