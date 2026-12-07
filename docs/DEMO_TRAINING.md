# CricLume demo and training

## Access

Go to `/demo` on the public site or use the installed PWA Training shortcut.
Public practice code: **CRICLUME**. It is deliberately public, not a production credential.
No sign-in, payment or external provider is used by the practice workspace.

Five fictional organisations cover a single club, multi-team club, league, school and academy.
Switch between all ten production role labels plus a supplier-only practice persona. Club roles use existing client permission definitions
for practice actions, not real account impersonation. Each scenario has three sample teams,
two fixtures, eighteen fictional players, twelve suppliers, twenty-four catalogue offers,
two sample orders and guided exercises. An owner or
league administrator can create more organisations; authorised roles can add teams, suppliers
and fixtures. New fixtures are playable through the real cricket scoring engine.

## Actual versus practice functionality

| Area | Demo implementation | Production parity remaining |
| --- | --- | --- |
| Owner / league / club | Add organisation, team, player and ground; actual fixture builder, reviewed scores and practice points table | Real tenancy provisioning, membership and full competition rules |
| Scorer / player | Actual two-over scoring, extras, wickets, undo, innings, scorecard | Full production setup, scoring duties, live sync, camera, offline recovery and result publishing |
| Team manager / player / guardian | Actual availability planner, team selection, My Cricket schedule, local fixture responses | Production acceptance records, complete travel, kit and server-side integration parity |
| Treasurer / member fees | Scoped local charges, partial receipts, member claims and approval/rejection | Production ledger, real payment verification, reconciliation and Stripe |
| Safeguarding | Sample consent and media review prerequisites | Real guardian linking, restricted evidence, consent changes and audit |
| Coach | Practice session and deterministic score briefing | Full academy, annotated video and player-development tools |
| Supplier and procurement | Supplier-scoped catalogue, capacity, request, acceptance, fulfilment, receipt, simulated settlement | Real supplier identities, quotes, multiple order lines, timed bookings, tax, payment and reconciliation |
| Other operations | Ground request and confirmation, umpire allocation, kit loan, travel, announcement and audit exercises | Full production panels, integrations, record forms and permissions |

Practice actions are state transitions, not calls to production services. No real payments,
messages, streams, medical records, publication or model calls are performed. The demo does
not implement all production dashboards or promise feature parity. The supplier persona is demo-only; umpire allocation remains an existing club-role exercise. No
new production authentication role is created.

## Practical cross-role handovers

### Procurement

1. As a club admin or team manager, open Suppliers, find a catalogue item and request units.
2. Switch to Supplier (practice), select the matching supplier, accept and fulfil the order.
3. Switch to a club admin or team manager and record receipt.
4. Switch to treasurer and record fictional settlement. No payment gateway is invoked.

Supplier personas see their own offers and orders. Adding a supplier seeds two offers; acting
as that supplier allows adding and restocking more. A request reserves the quantity and captures
its price in integer pence. Cancelling or declining before fulfilment releases units. This is a
single-line order and unit-capacity model, not a real service calendar or invoicing system.

### Shared match-day office

Open Match-day office as a manager to use the actual production AvailabilityPlanner,
SelectionWorkspace and SquadCoverDesk. Choose a fixture, edit the eligible lineup, assign
batting positions and playing duties, review warnings, publish or unpublish the team sheet.
Switch to Player or Member / parent to use the actual My Cricket schedule, submit replies,
export the fictional calendar and view published selections. Fixture-specific acceptance,
decline and withdrawal are additional local training actions. A revised lineup requires
new responses. New practice scoring uses a published home lineup, if present; existing
scorecards remain unchanged. Dated fixtures use their saved start and ground in the shared planner.
The two seed fixtures have relative scenario dates; additional undated drafts stay in Matches
until a dated fixture is created. The legacy guided selection and fee buttons are retired from
the training UI but their journal entries remain replayable.

The shared screens have required mutation adapters: production uses its existing authenticated
cloud services, while training uses the scoped local journal only. No mock is installed over
the real network or service worker. The training projection contains no real club IDs,
members or credentials. Travel and equipment now use the shared screens and local records described below;
other unported operations are not practical training modules.

### Practice fees and claims

Open Fees as a player or parent and submit a fictional payment claim. Switch to treasurer to
review the claim, approve or reject it, add new charges to any practice roster player and record
partial manual receipts. Pending claims reserve the available balance without counting as paid.
Only the linked fictional member sees their own charges and receipts. No payment provider is used.
Old guided fee entries replay for compatibility but do not create ledger entries or training credit.

### Actual fixture-builder interface

As an owner, league admin or club admin, open Matches. Add another fictional ground or
team, then use the same fixture-builder component as the live club platform: select teams,
single or double round robin, start date, time, interval and grounds. Preview the schedule
and save the whole batch. The local adapter validates the same exact-start conflict rules,
rejects unknown teams and grounds, and commits all fixtures or none. Generated fixtures
appear in the practice match selector and retain their date, ground and round. This component
has no default cloud write: the live wrapper supplies the production persistence function;
the demo supplies a local journal adapter. Up to 50 fixtures per practice organisation.

### Scoring to standings

Add a fictional player to a team and start a new fixture. The scorer uses the team's recorded
roster at match creation. Finish both innings and continue to the completed result. Switch to an
organiser to approve the result in Matches. Only approved local results count in the practice
points table. Reopening removes the result from the table and allows corrections. Practice rules
are fixed to win 2, tie/no result 1, loss 0; no NRR is displayed.

## Storage and release

The journal is limited to 500 commands and validated on replay. Only the separate
`criclume.training.v1` sessionStorage key is used. Reset and end-session clear practice
state without deleting actual scorer data. The public demo shell is included in the PWA
offline bundle; verify install, offline reload and device/browser behaviour in deployment.
No production data is seeded, no permissions are modified and no external API is called.
Do not enter real personal information.

## Competitor and next phases

[Pitchero shop](https://help.pitchero.com/knowledge/add-a-new-product) and
[Medusa](https://github.com/medusajs/medusa) are useful references for catalogue, order lifecycle,
inventory reservation and fulfilment boundaries. This implementation uses local state and adds
no commerce dependencies.

[CricHeroes](https://cricheroes.com/faq) and [Pitchero](https://help.pitchero.com/knowledge/mgr-app)
demonstrate the value of real scoring and role-aware match operations in one mobile experience.
Use their task-oriented patterns, not their visual assets.

The [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) can support
future read-only training evidence resources. Keep any demo GenAI model or agent in a
synthetic, budget-limited environment; no live credentials, unrestricted tools or junior data.
The current briefing is calculated from the scoring engine, not a model.

Next: a backend-isolated synthetic tenant with per-session test fixtures, reusable adapters for
the actual production screens, mocked external services, training assessments and authenticated
end-to-end tests. Production Supabase tenant provisioning or external integration activation
requires separate verified deployment work. Do not use production clubs as training data.

## Shared equipment and travel training

Open Club shop & kit. The actual production StoreWorkspace is shared by the live wrapper
and the training adapter. Add another item, change stock, order as a member, progress the
order through approved, practice payment, ready and collected, or cancel before payment.
The practice ledger reserves requested units, accounts for loans, and reduces physical stock
only on collection. Equipment issue and return reuse production validation; borrowed and
overdue kit appears in My Cricket. The live shop retains its existing database operations;
local reservation and simulated payment logic are not claims of production inventory parity.

Open Travel & lifts. The actual production TravelWorkspace is shared. As safeguarding
officer, approve the fictional team manager, then switch to parent and request a seat for
the sample junior on fixture 2 with consent. As team manager, confirm it, change the meeting
plan or offer another lift. Cancellation frees seats; revoking a practice approval cancels
active junior bookings attached to that driver. Only fictional checks and public meeting
points may be entered. Aggregate seat counts do not expose other members' bookings.

## Practical assessment evidence

The Training page derives role-specific task completion from actual journal actions and
current records. New teams/players, dated fixtures, reviewed results, published lineups,
member responses, settled supplier orders, approved fee claims, collected kit orders,
returned loans and consented confirmed junior travel are examples. Legacy walkthrough
buttons are removed from the visible interface; historical entries still replay but never
earn practical credit. Supplier progress is scoped to the selected fictional supplier.
Reset clears the evidence. This is a local practice record, not a qualification or live audit.

Teamo's kit guidance (https://teamo.chat/blog/helpCentre/kitAndMerch) is a useful reference
for size-level stock and collection workflows. The next inventory phase should support
per-size quantities and real provider reconciliation, not pretend that local simulated
settlement moves funds. The MCP TypeScript SDK (https://github.com/modelcontextprotocol/typescript-sdk)
provides a future tool/resource interface for read-only, synthetic assessment evidence;
no model calls or MCP service are enabled in this release.

Remaining: full academy, safeguarding evidence, fixture-to-booking reconciliation and recurring venue scheduling, competition
administration, umpire payment, media/broadcast, notifications, public-site editing,
production payment and AI provider integration. Verify the actual deployed browser/PWA
and physical device layouts independently. All operations remain in the local demo journal.

## Real ground-booking handover

Open Ground bookings as a team manager, coach or club administrator. All five initial
organisations have two fictional grounds, with their first pavilion open to other clubs.
Create another ground in Matches, then open it for requests in the same ground-booking screen
as the production platform. Request an external ground from one club, switch to the host club
and approve or decline as club administrator, then return to the requesting club to see the
record. A manager may book their own grounds directly. Pending requests do not reserve time;
approval checks the full current calendar. Adjacent reservations are allowed, overlapping
approved reservations are refused. Cancellation frees the booked interval; history preserves
the decision. Closed directory entries cannot accept new requests, but existing reservations
remain accessible to their parties. Availability responses expose only start/end times.

Booking records belong to the fictional host organisation and the journal records the acting
organisation, role and command. Namespaced ground keys prevent collision between the identically
named seed grounds. Asynchronous submissions reject writes when the session or actor changes.
All state transitions and practical assessments are replayable; no production account, venue,
provider or database is used. The fixture builder and ground booking register share the ground
directory, but fixtures are not yet automatically reserved on the ground calendar. No paid
venue-provider integrations or payment flows are enabled.

Practical assessments now include request-and-host approval, based on the same approved record
and the actual actor's successful request or decision. Cancelling the reservation removes its
current completion evidence. See [Pitchero's Bookteq facility booking](https://help.pitchero.com/knowledge/manage-facility-bookings-with-bookteq)
and [Skedda booking conditions](https://support.skedda.com/en/articles/112700-booking-conditions)
for useful venue-directory, calendar and policy patterns. Future booking work: recurring slots,
resource-specific capacity and opening-hour rules, fixtures-to-reservation reconciliation,
and separately verified payments. For Omniqora, expose only synthetic busy intervals and
assessment evidence through a permissioned MCP interface, rather than model-generated booking
or safety decisions. No MCP server or model call is activated in this phase.

## Shared academy, coaching and consent training

Open Academy as a player manager to use the actual academy dashboard, its cohort register,
aggregate CSV export and links to teams, fixtures, coaching and safeguarding. Coaching &
sessions uses the same production TrainingWorkspace. The live TrainingHub constructs the
existing authenticated cloud adapter; practice uses only its local command adapter.
Plan sessions with the actual drill library, mark eligible players present, late, absent
or excused, cancel or remove sessions, and use Players for goals, progress, feedback and
fictional fitness charts. Player and parent personas see only linked-player records.
The assessment requires a new past/started drill session with all eligible players marked,
or goal progress, feedback and a result for the same player. Cancellation invalidates
current session evidence. Unmarked attendance is not absence.

Safeguarding uses the same responsive consent register in production and practice. Each
fictional decision closes the prior effective record. Junior biometric grants are rejected
and withdrawal updates academy readiness. Practice decisions never authorise actual media
capture or AI. The existing production consent RPC is unchanged.

[Pitchero training administration](https://help.pitchero.com/knowledge/training) is a
benchmark for recurring sessions, availability, notifications and attendance. No live
invitations or reminders are sent. A future Omniqora tutor should read only synthetic
scoped evidence and consent readiness, not award credit or make safeguarding decisions.
Guardian administration, media, notifications and AI-provider parity remain outstanding.
The local journal limit is increased to 1,000 commands for longer practical training.

## Connected family access training

The Family access tab shares the production AccessWorkspace and guardian register. The live
wrapper preserves the authenticated guardian-link API; the demo adapter only updates its
fictional local journal. Club admins and safeguarding officers can link or remove the
existing Parent or Player persona. Add another fictional junior from Clubs & teams and link
that junior to the parent, or link both fictional member personas to the same dependant.
Other synthetic roles are staff personas, not additional family logins. No identity check,
real invitation or membership provisioning is performed by the practice code.

My Cricket, fixture replies and published selection responses, coaching records, fee
claims, equipment loans/orders and travel all derive family access from current links.
The Player persona keeps their own adult identity; the Parent persona has no default
child when the last link is removed. A removed link hides that dependant's personal
records and blocks subsequent writes; historical club records remain. Consent-backed
active lift bookings made by a removed guardian are cancelled in the local model and
confirmation checks the current guardian link. Other guardians retain their access.
All newly created juniors are subject to the same biometric denial and travel rules.
These are demo-specific local safety transitions, not new production database policies.

The assessment uses a saved new junior link, not a manual completion flag. The production
family register gains touch-friendly controls and responsive form layout. Pitchero's parent
role and Teamo's multiple-dependant/multiple-guardian workflows provide useful benchmarks:
https://help.pitchero.com/knowledge/manage-parents-and-children and
https://sites.teamo.chat/teamo/parentGuardianAccess. Further work includes real registration
and invitation lifecycles, multiple separately authenticated practice accounts, and verified
browser/device tests. No live account, database migration or provider call is introduced.

## Officials management and match-official practice

The same public practice code now opens ten production role personas, a supplier persona,
and a separate Match official mode. The latter selects one of the fictional officials on
this organisation's panel. It grants no production account privileges and cannot issue
other club mutations. Three fictional officials are seeded per initial organisation; one
has incomplete checks. Add further officials from the real Panel form. Use fictional
names, optional .invalid email addresses and invented checks only.

The live UmpiresPanel and /umpire use shared UmpiresWorkspace and UmpireSelfWorkspace
components with their authenticated production adapters. The training adapters instead
use local records: configure panel rules, create an official, offer a fixture or custom
match, review qualifications/availability/clashes, respond, update logistics, sign off,
claim expenses, approve and record a fictional payment reference. A shared practice clock
starts at 6 December 2026; advance it as an appointments officer after an accepted match.
This clock only affects officials, not the user's real system or other practice modules.
The actual decision-log/report and observer-assessment views also accept isolated records.
Drafts remain private to their official; submitted reports appear in the host's reports tab.
No real certificates, invitations, email, maps, telephone calls, transfer or payment provider
are invoked by the demo. Captains' marks and one real identity across multiple panels are
not populated by this scenario. Complete training requires record evidence and role handovers.

[OfficialsHQ allocation guidance](https://playcricket-support.zendesk.com/hc/en-us/articles/28289960364956-Manually-Appoint-an-Umpire-to-a-Match)
and [Assignr availability conflicts](https://support.assignr.com/en/articles/8526476-how-to-understand-officials-availability)
are benchmarks for eligibility, scheduling and response tracking. Next: cross-panel shared
identity, captain marks, actual fixture/scoring reconciliation, payment exports and bulk
appointment tools. [Playwright](https://github.com/microsoft/playwright) is a candidate
for browser-level role handovers and viewport acceptance testing, not installed here.
The new role-prioritised mobile shortcuts retain the existing grouped desktop rail and
Stadium Edition theme; physical-device acceptance and live providers remain unverified.

## Competition review and correction handover

In Matches, complete and approve a practice result as an organiser. Filter the result queue
and export standings. Reopen the result with a fictional reason, switch to the scorer to
check or correct it, then reapprove it. Organisers and audit-authorised roles can inspect
the last 12 review decisions with their role, fixture and journal sequence. Reopening removes
the result from standings immediately; only reapproval restores it. Training evidence
requires an actual reasoned reopening and a subsequent approval by the same organiser role.
Older local journals with unreasoned reopen actions remain replayable. This is not a
production audit or independent home/away club confirmation.

[Play-Cricket result locking and unlock requests](https://play-cricket.ecb.co.uk/hc/en-us/articles/115003501629-Add-Results-And-Scorecards)
informed the reasoned correction workflow. Independent club confirmations, production
audit persistence and versioned competition rules remain future work. A future read-only
MCP resource should expose only scoped, validated aggregates, not raw free-text reasons.

## Non-match points deductions

In Matches, the owner or league administrator can record a fictional non-match points
deduction of 1–20 points and a reason. The shared competition calculator immediately
updates the practice standings and CSV, even if no match has been played. To practise
an appeal outcome, reverse a deduction once with a separate reason. The original and
reversal remain in the local journal; the training exercise requires both decisions
by the same authorised role. Audit-authorised roles can see the decision history,
but cannot make adjustments without competition management permission.

Play-Cricket's non-match penalty guidance is a useful precedent:
https://play-cricket.ecb.co.uk/hc/en-us/articles/360002349398-Non-match-Penalty-Points.
No real league records, external data or model calls are changed. The current exercise
does not model an independent appeals authority or configure the live rules. The practice
ledger is capped at 100 entries, and the existing session reset clears it.

## Practice net run rate

The reviewed results desk and standings CSV now include informational NRR for the fixed
two-over, six-ball practice format. The existing points-and-wins ranking is unchanged.
An innings uses its allotted overs except for a successful chase, which uses legal balls
actually faced. A match with a zero legal-ball winning chase, no result, rain intervention,
super over or unsupported format does not contribute to NRR. A team without eligible
denominators has a blank CSV value and an unavailable indicator on screen. This is
not a licensed rain calculation or a production competition rule migration.

Reference: https://play-cricket.ecb.co.uk/hc/en-us/articles/115004270165-How-Is-Net-Run-Rate-Calculated-in-Play-Cricket
