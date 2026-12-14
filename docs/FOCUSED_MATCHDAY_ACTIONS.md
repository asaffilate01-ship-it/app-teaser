# P1/P5: focused club-office actions

Inspired by CricHeroes' October 2026 action shortcuts and existing club-office task lists, availability and lift reminders now carry their exact fixture identifier to the existing Events and Travel workspaces. The destination filters the already organisation-scoped, time-bounded calendar to one unique record. A missing, cancelled, expired or duplicate target is shown as unavailable; it never silently opens another fixture. Users may deliberately clear the selection to browse the whole loaded calendar. General navigation clears previous focus.

The personal action list respects the destinations available to the current workspace. Duplicate reply rows are described as a review/reconciliation task, not an invitation to bypass the existing write lock. Existing reply, guardian, driver, role, consent and database checks remain unchanged. This is local navigation and record interpretation, not an automated message, travel booking or selection confirmation.

Unit tests cover exact target scope, missing/foreign/duplicate records, event-aware actions and duplicate reply warnings. The demo shares action cards but its existing mock travel/navigation handlers do not represent live integrations. Real club and physical-device acceptance remain separate.
