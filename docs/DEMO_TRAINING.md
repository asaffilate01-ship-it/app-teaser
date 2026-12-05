# CricLume demo and training

## Access

Go to `/demo` on the public site or use the installed PWA Training shortcut.
Public practice code: **CRICLUME**. It is deliberately public, not a production credential.
No sign-in, payment or external provider is used by the practice workspace.

Five fictional organisations cover a single club, multi-team club, league, school and academy.
Switch between all ten production role labels. Roles use existing client permission definitions
for practice actions, not real account impersonation. Each scenario has three sample teams,
two fixtures, twelve fictional suppliers in six categories and guided exercises. An owner or
league administrator can create more organisations; authorised roles can add teams, suppliers
and fixtures. New fixtures are playable through the real cricket scoring engine.

## Actual versus practice functionality

| Area | Demo implementation | Production parity remaining |
| --- | --- | --- |
| Owner / league / club | Add organisation, team, fixture; competition and member exercises | Real tenancy provisioning, membership, competition generator, league tables |
| Scorer / player | Actual two-over scoring, extras, wickets, undo, innings, scorecard | Full production setup, scoring duties, live sync, camera, offline recovery and result publishing |
| Team manager / player / guardian | Practice availability, publish, accept, decline, withdraw and role handover | Real roster editing and versioned server-side selection responses |
| Treasurer | Fictional receipt and equipment review | Full ledger, fee claims, reconciliation, Stripe |
| Safeguarding | Sample consent and media review prerequisites | Real guardian linking, restricted evidence, consent changes and audit |
| Coach | Practice session and deterministic score briefing | Full academy, annotated video and player-development tools |
| Supplier directory | Add/filter local fictional suppliers | Real supplier access, catalogue, quotes, purchasing and fulfilment |
| Other operations | Ground request and confirmation, umpire allocation, kit loan, travel, announcement and audit exercises | Full production panels, integrations, record forms and permissions |

Practice actions are state transitions, not calls to production services. No real payments,
messages, streams, medical records, publication or model calls are performed. The demo does
not implement all production dashboards or promise feature parity. Supplier and umpire exercises
are part of existing roles, not new production authentication roles.

## Storage and release

The journal is limited to 500 commands and validated on replay. Only the separate
`criclume.training.v1` sessionStorage key is used. Reset and end-session clear practice
state without deleting actual scorer data. The public demo shell is included in the PWA
offline bundle; verify install, offline reload and device/browser behaviour in deployment.
No production data is seeded, no permissions are modified and no external API is called.
Do not enter real personal information.

## Competitor and next phases

[CricHeroes](https://cricheroes.com/faq) and [Pitchero](https://help.pitchero.com/knowledge/mgr-app)
demonstrate the value of real scoring and role-aware match operations in one mobile experience.
Use their task-oriented patterns, not their visual assets.

The [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) can support
future read-only training evidence resources. Keep any demo GenAI model or agent in a
synthetic, budget-limited environment; no live credentials, unrestricted tools or junior data.
The current briefing is calculated from the scoring engine, not a model.

Next: a backend-isolated synthetic tenant with per-session test fixtures, reusable adapters for
the actual production screens, mocked external services, training assessments and authenticated
end-to-end tests. Production Supabase tenant provisioning or external integration activation
requires separate verified deployment work. Do not use production clubs as training data.
