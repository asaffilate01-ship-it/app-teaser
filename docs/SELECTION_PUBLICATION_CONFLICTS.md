# P5/P1: cross-fixture selection review

Pitchero's [published and draft team selection visibility](https://updates.pitchero.com/pitchero-club-app-8-10-0-more-admin-improvements-based-on-your-feedback-346833) and [separate availability and attendance confirmation](https://help.pitchero.com/knowledge/mgr-app-team-selection) show why another recorded selection should not be treated as a confirmed attendance commitment.

CricLume's staff-only cover desk now distinguishes published overlaps, draft overlaps and records whose publication or timing cannot be verified. A published overlapping pick stays in the conservative unavailable/clash category, while a draft or unverified overlap must be reviewed rather than silently cleared. Explicit unavailable replies still take precedence. Playing selections show the other recorded fixture title, time and publication context. Duplicate fixture identities are treated as uncertain, not resolved by trusting the last row. No automatic selection, attendance confirmation, message or publication is performed.

The changes reuse the existing organisation-scoped club records and manager role boundary. Tests cover publication, timing, duplicate fixtures and current playing selections. The published indicator is not acceptance; a complete actual attendance-response workflow remains separate.
