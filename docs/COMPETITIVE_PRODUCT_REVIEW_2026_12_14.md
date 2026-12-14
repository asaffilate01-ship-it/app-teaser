# Competitive product review — 14 December 2026

Sources are public product documentation, not copied code or proof of CricLume's live acceptance.

| Product / reference | Observed pattern | CricLume implementation direction |
| --- | --- | --- |
| [CricHeroes October 2026 update](https://blog.cricheroes.com/cricheroes-10-years-new-app-update/) | Frequently used actions and context-local filters | Keep score, fixtures and camera actions easy to find; preserve existing role boundaries |
| [NV Play scoring and analysis](https://www.nvplay.com/solutions/cricket-software-scorers-analysts) | End-of-over reconciliation, clip-based analysis, review uncertain automatic coding | Non-blocking score review and source-labelled coaching; no automated official decisions |
| [Pitchero team app](https://blog.pitchero.com/teams-website-design-update-a-better-experience-for-every-club) | Availability, selection and match administration on mobile | Consolidate existing match-day tasks by role, not duplicate dashboards |
| [Fulltrack AI](https://fulltrack.ai/) | Evidence filters, comparisons over sessions, motion measurements | Calibrated measurements with uncertainty and human approval; no unvalidated DRS claims |
| [Cricsheet downloads](https://cricsheet.org/downloads/) | Structured cricket data | Review licence and provenance before using a held-out aggregate evaluation dataset |
| [MCP Apps](https://apps.extensions.modelcontextprotocol.io/api/documents/Overview.html) | Optional sandboxed interactive tool UI | Keep fixed read-only evidence tools; a future review interface must respect authenticated scope and consent |

Inspected portfolio repositories: app-teaser (source scorer, platform, analysis, MCP); seamless-comms-suite (dedicated cricket worker and OpenAI/Anthropic/Gemini adapters, aggregate-only approved reservations); EventPlanr UK (reviewed local planning receiver PR #92); native-build-studio (actual static web export or genuine native project required).

P4 next: consistent scoped and revision-bound MCP receipts and expiry, separate paid agent admission and independent model evidence. P1/P2 next: score review at over boundaries, concise touch-friendly actions. P3/P10 next: cross-session comparison of reviewed evidence and measured calibration. P5/P7 next: real club tasks, approved integration receiving contracts, explicit data revocation. P9/P12 next: native signing, operational acceptance and real two-device testing. No competitor assets/code reused, no model provider activated.
