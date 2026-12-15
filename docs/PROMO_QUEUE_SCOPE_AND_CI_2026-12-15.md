# Sponsor queue scope and CI warning recovery — 15 December 2026

Quality run 49485862170 on PR #312 passed all steps, with 29 warnings: 28 fast-refresh export warnings and one Hooks unnecessary-dependency warning in use-promos.ts. That dependency deliberately resets the local play queue when scope changes; removing it would risk reattribution of old plays.

Capture the exact scope in an explicit queue object instead. Bound the queue to twenty distinct creative IDs per flush, matching the existing first-twenty deduplication semantics. A wrong-scope drain discards the obsolete batch. Existing account verification, server-side attribution, visibility checks, and no-replay failure policy are preserved.

Six local regression tests (four existing and two new) passed with Node 24.24.0. The new tests cover insertion order, duplicates, capacity, scope changes and discarded batches. Full lint and downstream protected CI are required before merge; actual sponsor attribution and finance reconciliation need real controlled acceptance.

The 28 fast-refresh warnings are separate dev ergonomics issues: split shared exports deliberately, update consumers and verify HMR and production builds; do not globally suppress the rule. PR #230's 9 December quality run 48250837468 reported 171 errors and 30 warnings under Hooks 7.1.1. Investigate render purity, ref access, effect-state synchronization and mutation before rebasing on current main. Newly opened dependency PRs #313–#316 passed on their individual older bases but all edit package.json and bun.lock; rebase/validate sequentially rather than merging incompatible lockfiles.

No dependency, provider activation, finance mutation, hosted setting or Lovable credit is introduced.
