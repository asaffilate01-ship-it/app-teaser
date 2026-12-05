# CricLume design direction — Stadium Edition

CricLume is a cricket match-day operating environment, not a generic admin template. Preserve the
existing brand and club-specific identities. The app must remain usable in bright daylight, at night,
on a shared tablet, and during a match with unreliable connectivity.

## Colour and typography

- Dark surfaces: midnight navy/charcoal; light surfaces: cool porcelain and navy ink.
- Crimson is the main brand/action colour; gold is a restrained highlight, particularly in dark mode.
- Use semantic theme tokens (`background`, `card`, `foreground`, `muted-foreground`, `border`,
  `primary`, `primary-foreground`, `ring`) rather than fixed light-on-dark utility colours.
- Navigation uses the existing theme-aware shell tokens. Selected destinations also have a visual
  treatment and accessible current-state semantics; do not rely on hue alone.
- Use green for confirmed success/live signals, amber for caution, red for destructive/error states.
  Never imply that a stale or unverified score is live.
- Retain the sports display typeface and body typeface; use tabular numerals for scores, overs,
  run rates and other changing statistics.
- Do not recolour tenant crests, club sites or broadcast overlays indiscriminately.

## Responsive interaction

- Phones: familiar bottom destinations, a visible workspace search, large touch targets and
  reachable backups. Keep the score action first and do not conceal it in a More menu.
- Tablets: compact match tabs, full touch targets, grouped workspace selection; avoid forcing
  desktop-width panes into portrait layouts.
- Desktops: searchable sticky section rail, clear grouped destinations and generous data space.
- Search operates only on the destinations supplied by the role-aware navigation. It is not an
  authorization mechanism, a global data query or an AI agent.
- Use accessible dialogs, keyboard navigation, visible focus and reduced-motion preferences.
- Keep forms, status indicators and errors actionable; distinguish unconfigured services from
  temporary failures. Preserve the existing scorer recovery and safeguarding controls.

## Acceptance checklist for visual release

- Check 320, 390, 768, 1024 and 1440 CSS-pixel widths, portrait and landscape where relevant.
- Check both themes, long section names, large text, keyboard-only selection and touch interaction.
- Verify the launcher lists only the supplied destinations, opens the real section, and closes
  without changing sections on Escape.
- Verify match backup export in each mobile scorer destination and scorer navigation on tablets.
- Verify no horizontal clipping, overlap with sticky controls, loss of focus, or contrast regressions.
- Verify live production integrations separately; a passed source build is not provider readiness.

## Next product work

Prioritize actual match-day tasks: squad availability and selection, fixture readiness, scoring and
reconciliation, consent-aware replay and reports. Omniqora model execution and any MCP tools must
remain server-authorized, budgeted, tenant-scoped, read-only by default and grounded in approved
cricket data. See the existing production and intelligence setup documentation for activation gates.
