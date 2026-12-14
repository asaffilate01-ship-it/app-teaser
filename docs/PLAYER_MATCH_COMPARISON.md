# P10: private two-match player comparison

Competitive inspiration: NV Play's published [multi-match statistics workflow](https://support.nvplay.com/hc/en-gb/articles/49779539426585-Getting-started-with-NV-Play-Video-Analysis) and [Fulltrack AI's session comparison workflow](https://fulltrack.ai/) show the value of comparing recorded performance across sessions.

The Analysis room now has a read-only, user-triggered comparison for one existing club player across two different completed matches. The first release deliberately restricts the view to recorded conventional six-ball-over, one-innings-per-side matches without rain adjustments or tie-break innings. Legacy or incomplete evidence is excluded rather than guessed. The existing count-verified delivery/innings loader checks the selected organisation and exact score revision before and after each read, and confirms progress consistency. Existing database permissions remain authoritative. UI selections and account changes invalidate pending reads.

The comparison uses existing batting/bowling definitions and exposes sample denominators, unavailable rates and explicit limitations. It is an independently checked pair of snapshots, not a transaction spanning matches, proof of attendance, calibrated measurement, ranking or AI inference. It requests no media or provider calls and persists no result. The new controls use responsive selects, a touch-friendly comparison action and a labelled table. Actual authorised club workflows and device acceptance still require a field pilot.

Tests cover match eligibility, revision and organisation mismatch, extras, credited wickets, absent statistics and incomplete evidence. No new database migration, signing, external integration or paid execution is required by this source change.
