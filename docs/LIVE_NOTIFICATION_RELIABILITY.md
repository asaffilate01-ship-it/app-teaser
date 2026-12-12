# Live match notification reliability

The public live-centre alert controls now distinguish saved preference from actual browser permission, recheck permission on focus, visibility and supported permission-change events, and preserve match and event selections when a browser permission request resolves. The user can remove a saved preference even when permission is denied. No push subscription, paid service, backend settings or notification recipient is changed by this patch.

Browser permission and foreground polling still require actual-device acceptance. In-page and background-tab notifications are distinct from service-worker phone alerts on an individual scoreboard.
