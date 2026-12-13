# Release checklist

## Web and PWA

- [ ] Production Supabase, Stripe, email, monitoring, video and AI environments configured.
- [ ] Custom domain, TLS, DNS email records and Auth redirect URLs verified.
- [ ] Full match pilot passed on current Safari/iOS and Chrome/Android, including offline replay.
- [ ] Public scoreboard load-tested and checked for accidental private-data exposure.
- [ ] Legal pages contain the registered entity name, address, contact and current policies.
- [ ] Privacy impact assessment, safeguarding review and processor agreements approved.
- [ ] Backup restore and incident-response exercises completed.

## Native app stores

- [ ] Apple Developer and Google Play Console organisations verified.
- [ ] Native camera implementation supports long recordings, screen lock, storage pressure and interruptions.
- [ ] Microphone/camera/photo permissions have precise purpose strings and just-in-time explanations.
- [ ] App Privacy Details, Data Safety form, age rating and encryption/export questions completed.
- [ ] Account deletion and subscription management are reachable inside the app.
- [ ] In-app purchases reviewed where store rules require them; external Stripe billing is not assumed valid.
- [ ] Junior/child-directed classification reviewed by safeguarding and legal specialists.
- [ ] Signed staging builds pass TestFlight and closed Play testing on the supported device matrix.
- [ ] Store screenshots, support URL, privacy URL, review notes and demo credentials prepared.

The current repository is an installable PWA and cloud-ready web platform. Native store binaries still
require a native capture wrapper, signing identities and store-account review; a remote WebView alone is
not treated as a finished camera product.

## Eight-phase acceptance evidence

The administrator integration-readiness report now separates the Omniqora connector switch, approved selected-organisation binding, MCP switch and paid-AI configuration. These are read-only presence checks and do not call a model or grant an entitlement. The eight-phase evidence panel is a checklist of remaining operational tests, not a release certificate. Keep paid AI, external recording and MCP disabled until separately approved and tested. Older deployed functions that omit new checks will be marked incomplete.

The scorer dashboard includes a read-only offline preparation check for worker control, cached shell, readable device storage, coordinated writes and persistence. This does not certify the current cache version or cloud match recovery; run the physical offline pilot before launch.

### Local browser recovery acceptance

The browser matrix exercises offline scoring on an already loaded scorer, an undo, reconnect/reload persistence, download of a fictional match backup, preview before import and restoration under a distinct local ID. Browser fixtures block external network requests and service workers; this does not certify installed-PWA offline cold starts, cloud queue reconciliation, physical two-device handovers or production backup restoration. Keep those separate acceptance gates.

### Installed PWA shell privacy

The generated service worker precaches only dedicated, credential-free scorer and training SSR
shells. Query-bearing navigations and other application pages are network-only; no account-specific
HTML is written to a runtime page cache. On a failed navigation, the worker selects only an
unambiguous marked shell in its own root-scoped precache for allowed scorer/training routes.
Unknown or sensitive query parameters, invalid cache entries and private workspaces cannot use
the scorer shell. Existing local score storage and unsent event queues are not cleared.

Unit tests exercise credential stripping, response admission, cache scope, revision ambiguity and
navigation fallback. These tests and a production build do not certify cold-start offline scoring
on a real installed phone or native background camera capture. Test the deployed worker upgrade,
airplane-mode cold restart, local queue recovery and both Android/iOS devices separately.

The browser workflow also installs the actual generated production worker in an isolated loopback
fixture, visits a synthetic query-specific page online, disables the network, and checks that only
approved precached shells can answer offline navigation. Fixture HTML is not the live SSR renderer;
the actual server-shell rendering path and physical phone recovery still need deployed acceptance.

The PWA generator runs once in Vite's post-application-build hook against Nitro's actual
`.output/public` assets. Missing offline files, JavaScript/CSS or precache warnings now fail the
build. The Chromium fixture serves this same production output directory; it no longer tests an
empty `dist/client` directory. Do not move generation back to a per-environment build hook.
