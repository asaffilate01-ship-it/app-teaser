# Practice competition policy

The existing Matches desk now exposes one versioned points policy for the fictional
competition. Authorised league administrators and owners can save whole-number
win, tie, no-result and loss awards before any match begins or deduction is recorded.
Every revision has a reason and role. The fixture builder, league standings and CSV
read the same active policy; practical training records configuration evidence.
A stale expected version, malformed inputs, duplicate policy and unauthorised role
are rejected. The history is capped at 20 versions.

The policy freezes when a match starts or a points adjustment is made, including
after a reversal. Existing journals replay using the initial 2/1/1/0 policy.
This remains a fixed two-over, six-ball practice format. NRR is informational and
the ranking is points then wins. This does not change live competition rules or
introduce multiple divisions, rain-adjusted ranking, or independent club confirmation.
No external services, production writes or model calls are made.
