# CricLume production setup

The repository now contains the production data model, access policies, realtime/offline scoring
client, multi-phone camera page, public scoreboard, operational dashboard and server-side adapters.
External services stay disabled until their credentials and policies are supplied.

Set `PUBLIC_APP_ORIGINS` to the comma-separated production web origins allowed to call browser-facing
Edge Functions. Do not use `*`; Stripe signature and scheduled-job secret headers are deliberately
excluded from browser CORS and remain server-to-server only.

## 1. Verify the existing Lovable-connected Supabase environment

**CricLume already has a Supabase connection in Lovable.** The repository's
`supabase/config.toml` references `eivwnjbykohrlxavvpcr`. Verify that this
matches the active Lovable project, and inspect actual deployment/migration state
before doing anything. Do not create another CricLume production database or
apply CricLume migrations to Dishbee or an unrelated tenant.

The hosted environment uses the existing custom Drizzle migration history. Do not use
`supabase db push` or replay the parallel Supabase migration history on this database.
The latter is maintained for local SQL/Edge acceptance, not a second hosted ledger.

Use the authorised existing Drizzle migration route after reviewing the migration plan and
confirming current recoverability. Independently collect the ledger using
`verification/drizzle-ledger-evidence.sql`, verify the actual project and release SHA,
and supply the fresh JSON (including `projectRef` and `releaseSha`) in the protected
`CRICLUME_DRIZZLE_LEDGER_JSON` secret. The source verifier hashes the exact committed
SQL bytes, checks every ordered timestamp/hash and rejects missing, changed or extra history.
A matching but incomplete prefix lists pending source tags and blocks release.
The snapshot expires after 24 hours and is not a live connection.

The manual **Deploy production backend** GitHub Action deploys Edge Functions only.
It requires green CI on the exact main SHA, a complete reviewed ledger snapshot,
current recovery/schema approval in `CRICLUME_RELEASE_EVIDENCE_JSON`, and the existing
project ref and approved function deployment token in the protected production environment.
It never applies migrations. After deployment, complete the separate release-acceptance
workflow with actual live function, role, tenant and provider evidence. No green source
build or manually entered snapshot alone certifies production readiness.

Copy `.env.example` to `.env.local` for local development. Only the Supabase URL and publishable key
and non-secret Stripe Price ID belong in the browser. Store all secret values with
`supabase secrets set`.

For the scheduled managed-backup monitor, add `SUPABASE_PROJECT_REF` and a fine-grained
`SUPABASE_ACCESS_TOKEN` with only `backups_read` permission as GitHub repository secrets. The workflow
checks PITR or the age of the latest completed provider backup and never exports database contents to
GitHub Actions.

Enable a production SMTP provider in Supabase Auth, customize invite/recovery templates and add the
production and staging redirect URLs. The built-in SMTP service is not a production mail service.

### Omniqora Intelligence

CricLume's `/platform` AI Intelligence tab uses the **same Lovable-connected
Supabase** to authenticate the club and call a server-side Edge Function.
See `docs/OMNIQORA_INTELLIGENCE.md` for the exact tenant mapping, server-only
service credential, rate limits, budget/worker gates and junior-data protections.
The existing `analyze-delivery` endpoint remains a separate, consent-gated
video/AI review path.

## 2. Provision organisations and matches

The first authenticated user can insert an organisation; an owner membership is created
automatically. Owners, league administrators and club administrators can then invite people through
the `invite-member` function. RLS is authoritative for every API request. The UI permission matrix is
only a convenience and never grants access.

Create teams, a season, a competition, a versioned rule pack and fixtures. Each match pins its rule
version so later rule edits cannot alter a historical result. Open the scorer with
`/app?cloudMatch=MATCH_UUID` to append encrypted, idempotent events and synchronize authorized phones.

## 3. Public scoreboards

Create a `public_scoreboards` row, choose a unique slug, set the match visibility to `public` and
enable the board. Only the safe `get_public_scoreboard` RPC is callable anonymously. The public route
is `/scoreboard/SLUG`; direct anonymous access to match, delivery and player tables remains blocked.

## 4. Multi-phone capture and video

Create a room with `create_camera_room(match_id)`. Its short-lived pairing token can connect signed-in
phones at `/camera/ROOM_UUID`. Recording is blocked in the UI until consent is confirmed. Each phone
publishes presence/health, records its own angle and uses TUS resumable uploads to the private
`match-video` bucket.

Configure a transcoding provider behind `VIDEO_TRANSCODE_ENDPOINT`. The adapter requests proxy,
thumbnail and optional blurred variants. Use a provider that supports signed input URLs, verified
callbacks, regional processing and deletion. Do not make the bucket public.

Schedule `cleanup-media` daily using a high-entropy `x-cron-secret` header. It permanently removes expired objects unless a
legal hold is present. Source video should also be copied to an independent backup store if the club's
retention policy requires recoverability; Supabase database backups do not include Storage objects.

Before enabling browser-to-LiveKit publishing, configure the **web server runtime**
`CRICLUME_CAMERA_CONNECT_ORIGINS` with the exact approved HTTPS and WSS provider origins.
Do not set a wildcard or include paths, credentials or query strings. This allowlist is
applied only to camera/director routes; an empty or malformed list preserves the original
CSP. The existing cloud capture enablement, consent, token and archive controls remain
independent. Test actual provider region routing, private video publication, reconnect,
recording and deletion before activation. Never add a broad CSP exception to make a
failed provider test pass.

## 5. Billing and email

Create Stripe Products and recurring Prices, set `VITE_STRIPE_PRICE_CLUB` to the public recurring
Price ID, then set `STRIPE_SECRET_KEY` in the server environment. Register
`https://YOUR_APP_DOMAIN/api/stripe-webhook` for Checkout and subscription lifecycle events and store
its signing secret alongside `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the web runtime. That server
route verifies the raw Stripe signature before it uses the Supabase secret key; there is no
JWT-disabled Edge Function.
Subscription state is reconciled from the current provider subscription; a signed Checkout event only identifies the subscription to retrieve. Exact configured price IDs determine the plan, not lookup labels. The optional league/video price IDs must be commercially approved. Conflicting subscriptions require manual review, and optimistic-write contention re-fetches provider state. The webhook journal and subscription write are separate: verify retry, duplicate, cancellation and out-of-order event acceptance in Stripe test mode before enabling plan locks. Never grant an entitlement from the Checkout
redirect alone. Both checkout and the billing portal require the active organisation owner, matching the application permission matrix. The Edge Functions verify the canonical organisation-specific return URLs and hosted Stripe session response before redirecting; no session or return link establishes a paid entitlement. Concurrent checkout initiation and provider retry/expiry still need real test-mode acceptance before commercial activation.

Auth invites use Supabase's admin API. Application notifications use a provider-neutral HTTPS adapter.
Set the provider endpoint and schedule `send-notifications` with the same high-entropy
`x-cron-secret` value stored as `CRON_SECRET`. Use the same check for `cleanup-media`. Their gateway
JWT check is deliberately disabled in `config.toml` so schedulers do not transmit a service-role key;
the functions accept only POST and compare the dedicated cron secret using a timing-safe digest.

## 6. Custom domain

In Lovable, open Project → Settings → Domains and copy the exact A and TXT records shown for both the
apex and `www` host. At the authoritative DNS provider, keep only Lovable's required web A record,
remove competing web A records and remove any AAAA record. Leave mail MX/SPF/DKIM records untouched.
Keep the Lovable ownership TXT record until the status is Live, then use Check status/Retry so the SSL
certificate is provisioned. Do not proxy the record unless the domain was connected using Lovable's
advanced proxy option.

## 7. Rain rules and AI

Rain calculation fails closed unless the competition rule version names a provider, method and
edition and a licensed provider endpoint is configured. Every request, result, provider reference and
response hash is stored. Do not describe an unlicensed approximation as DLS.

AI analysis is advisory. It cannot mutate a score. Jobs retain provider/model versions, the consent
snapshot, evidence timestamps, confidence and the human review decision. Junior biometric
identification is disabled even when general coaching analysis is permitted.

## 8. Release gates

- Complete the privacy impact assessment, junior safeguarding review and data-processing agreements.
- Run the migration/RLS test workflow and an independent penetration test.
- Enable daily managed backups or PITR, approve a separate logical/Storage backup destination, and rehearse restore.
- Configure monitoring, alerting, a status page and an on-call/incident process.
- Pilot complete matches on current iPhone and Android devices, including offline recovery and conflicts.
- Obtain the rain-rule licence, App Store/Play Console accounts and production payment/email accounts.
- Complete the app-store checklist in `docs/RELEASE_CHECKLIST.md` before submitting a native wrapper.

### Privacy-minimised monitoring

The optional `VITE_MONITORING_ENDPOINT` now receives only a bounded event category, broad route group, release SHA and timestamp. Raw exceptions, match/club identifiers, URL parameters, user agents and custom context are not transmitted by this reporter. Configure an approved HTTPS endpoint and its exact web-runtime `CRICLUME_MONITORING_ORIGIN`; leave both blank until the processor and retention policy are approved. The endpoint must support credential-free CORS POSTs. Test receipt, alert routing and recovery without real match data. No monitoring service is enabled by this source change.

### Redacted runtime error recovery

Published React error boundaries never forward original exceptions to Lovable editor hooks. Editor previews receive only a synthetic category and broad route group. The application server no longer patches global console.error or retains a last exception that could be reused across tenant requests. Its SSR fallback emits a bounded category, and 5xx responses use no-store. Third-party framework and hosting logs remain a separate processor/retention review; this is not a claim that all platform logging has been redacted. The optional configured monitoring endpoint remains independent and disabled until approved. No real monitoring provider or telemetry was invoked by the regression tests.
