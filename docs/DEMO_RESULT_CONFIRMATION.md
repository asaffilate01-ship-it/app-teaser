# Two-side practice result confirmation

Finish scoring a match, then use the league administrator to request both
confirmations in Matches. Switch to the fictional home club administrator and
away team manager to confirm or dispute the result. Both must confirm the current
round before a competition manager can approve it. A dispute must have a reason;
the competition manager can record a resolution and request a fresh round.

Reopening or modifying the score invalidates prior confirmations, including
after a scoring undo. Old response rounds cannot be reused. Requests, confirmations,
disputes, resets and approval decisions appear in the scoped result history and
CSV. The league table continues to include only reviewed matches. Training tasks
check actual current-round evidence and the organiser handover.

This workflow is opt-in per scored fixture to preserve existing simple review
exercises and journal compatibility. Once requested it cannot be bypassed through
the simple approval. These are separate fictional personas within one practice
organisation, not independently authenticated home and away clubs. A production
implementation requires verified club memberships, server-side revision checks,
database policies and audit persistence. No live records or providers are changed.
