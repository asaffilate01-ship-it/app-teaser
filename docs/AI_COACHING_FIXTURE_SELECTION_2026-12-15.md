# AI coaching match selection and refresh evidence — 15 December 2026

## Source changes

- The existing authorised Intelligence workspace uses team names, UTC fixture date and match status instead of short internal IDs alone. Unknown teams or times are labelled explicitly; identical fixtures include a short reference. The match/task controls precede previews and MCP checks, and the selected label wraps below the native select on small screens.
- Failed run refreshes or history reads invalidate the previous verification state. The old receipt reference can still be used for review; the prior summary, recommendations, model and budget details are withheld until a successful refresh. History rows are shown only after a successful history read, with status preserved even for prior score revisions. No empty-history assurance is shown for incomplete or revision-mismatched reads.
- Existing role, score-revision, server admission and paid-provider switches remain unchanged. The free deterministic preview still works without an LLM. No new MCP tool, provider, payment, cross-product transport or hosted change is introduced.

## Verification

Four focused tests passed locally with Node 24.24.0 (experimental TypeScript stripping): names/UTC, missing and invalid data, distinct references, and rejection of timezone-free timestamps. Full lint, migration inventory, database isolation, typecheck, scoring, build and browser device CI must pass before merge. The new UI still needs authenticated real-device review; unit tests do not establish live success, actual worker settlement or a valid hosted role.

## Product and engineering references

- [CricHeroes scoring FAQ](https://cricheroes.com/faq): users select teams and resume a named match. Preserve CricLume role and device boundaries.
- [NV Play scoring and analysis](https://www.nvplay.com/solutions/cricket-software-scorers-analysts): reviewed per-ball evidence and multi-match coaching comparisons; distinguish measured results from advice.
- [OfficialsHQ appointments](https://playcricket-support.zendesk.com/hc/en-us/articles/28289803011100-Accepting-or-Rejecting-an-Appointment) and [Google OR-Tools scheduling](https://developers.google.com/optimization/scheduling): propose fair coverage with real duration, qualifications and travel constraints before an operator publishes any allocation.
- [MCP tool schema](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2026-07-28/schema.ts): tool annotations are hints, not authorisation. Maintain server scope checks, fixed read-only tool allowlists, exact source revisions and consent.
- [OpenAI Agents SDK](https://github.com/openai/openai-agents-js) and [guardrails and human review](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals): independent verification, bounded inputs and outputs, explicit review for decisions and redacted traces. Compare OpenAI, Anthropic and Gemini on synthetic cricket evaluations through the existing Omniqora model routing; do not select a winner or activate chargeable execution without evidence.

## Release gates retained

The authoritative P0–P12 roadmap remains open. The 14 December backup monitor run 49354462377 failed because one or both required GitHub secrets were absent. Configure the existing project ref and a scoped backups_read credential securely; rerun the monitor and perform a separate database/private-media restore drill. Issue #288 still needs hosted safeguarding policy verification and genuine adult eligibility acceptance. Issues #8, #63, #44 and #45 need physical device, camera, AI worker and operational pilot evidence respectively. PR #230 remains incompatible with the existing Hooks lint rules; no lint suppression or dependency lockfile replacement is included.

No competitor code or assets copied, no Lovable credits.
