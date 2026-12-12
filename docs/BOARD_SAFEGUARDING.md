# Board safeguarding and operational acceptance

Issue #288 records the verified production RLS gap. This source change pauses new personal adverts in the web workspace, hides other users' personal adverts, allows existing owners to close their own posts, confirms club post and closure receipts and distinguishes an unavailable list from an empty one. It is not a server-side age verification or privacy enforcement change. Existing authenticated REST access may still expose personal ads until the database policy is corrected.

Club managers must use approved club contacts, not junior details. The board deliberately shows up to 100 recent results. A failed or ambiguous create retains the same draft ID in the mounted workspace; if a tab is closed during an unknown outcome, review the board before submitting again. No production records or policies were altered by this change.

Before re-enabling personal ads: approve an operator-controlled adult eligibility and revocation policy, narrow server-side access to personal contact fields, preserve immutable creator and club identity, review current records and complete negative RLS tests. See issue #288.
