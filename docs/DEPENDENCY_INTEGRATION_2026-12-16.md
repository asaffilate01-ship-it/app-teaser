# Dependency integration — 16 December 2026

Reconciles the exact manifest and Bun lockfile changes from independently green Dependabot PRs #313 (Radix UI), #314 (TanStack and Vite config), #315 (AI SDK) and #316 (Three.js). They were based on 23db233a; current main 13c5a4d has the identical original package and lock blobs.

Used Git three-way merge for both files. The only overlapping textual conflict was adjacent TanStack and AI dependency declarations; the two groups change different keys, so both changes are preserved. Independently compared the complete parsed manifest and lockfile against a structural three-way union of all four original candidates, and verified that every workspace dependency section matches the manifest. The merged lockfile has hash 1676291f033d1249f1f70ae3fe859b719ab32d97; the manifest has hash 89e2d781f5d9590f28cda07ad01743f5a81935e2.

No package overrides, security workflow, install command or provider configuration changed. Bun is not installed in the local review environment, so frozen-lockfile installation, dependency audit, lint, database tests, typecheck, application tests, build and browser regression checks on the combined candidate remain required before merge. The Hooks 7.1.1 upgrade (#230) remains a separate migration; do not bypass its lint failures or treat this PR as approval to activate paid AI or hosted services.
