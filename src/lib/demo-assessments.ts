import { can, type Permission } from "./platform.ts";
import { practiceCupWinner } from "./demo-cup.ts";
import {
  practiceConfirmationSide,
  practiceConfirmationsComplete,
} from "./demo-result-confirmations.ts";
import { demoIsJunior, demoLinkedPlayers, isFamilyPersona } from "./demo-family.ts";
import { demoSeatCounts, approvedDemoDrivers } from "./demo-travel.ts";
import type { DemoRole } from "./demo-commerce.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";
import type { GroundBooking } from "./club-office-cloud.ts";
import { trainingSquad } from "./training-workspace.ts";

export type TrainingDestination =
  | "teams"
  | "matches"
  | "matchday"
  | "suppliers"
  | "fees"
  | "store"
  | "travel"
  | "bookings"
  | "coaching"
  | "safety"
  | "access"
  | "officials";
export type Assessment = {
  id: string;
  title: string;
  destination: TrainingDestination;
  instruction: string;
  complete: boolean;
};

/** Progress is evidence from current records and actual role actions, never legacy walkthrough flags. */
export function demoAssessments(
  workspace: DemoWorkspace,
  role: DemoRole,
  journal: readonly DemoCommand[],
  today: string,
  supplierId?: string,
  bookings: readonly GroundBooking[] = workspace.groundBookings.records,
): Assessment[] {
  const activity = journal.filter(
    (item) =>
      item.workspaceId === workspace.id &&
      !item.officialId &&
      item.role === role &&
      (role !== "supplier" || item.supplierId === supplierId),
  );
  const did = (action: string, target?: string, value?: string) =>
    activity.some(
      (item) =>
        item.action === action &&
        (target === undefined || item.target === target) &&
        (value === undefined || item.value === value),
    );
  const created = (action: string, prefix: string, id: string) =>
    journal.some(
      (item, index) =>
        item.workspaceId === workspace.id &&
        item.role === role &&
        item.action === action &&
        (role !== "supplier" || item.supplierId === supplierId) &&
        id === prefix + (index + 1),
    );
  const rows: Assessment[] = [];
  const add = (
    id: string,
    title: string,
    destination: TrainingDestination,
    instruction: string,
    complete: boolean,
  ) => rows.push({ id, title, destination, instruction, complete });
  const allowed = (permission: Permission) => role !== "supplier" && can(role, permission);
  const linked = demoLinkedPlayers(workspace, role);
  const member = isFamilyPersona(role);
  const staff = role !== "supplier";
  if (allowed("organisation.manage"))
    add(
      "new-organisation",
      "Create a practice organisation",
      "teams",
      "Add another fictional organisation from Clubs & teams, then open its dashboard.",
      journal.some(
        (item) =>
          item.workspaceId === workspace.id &&
          item.role === role &&
          !item.officialId &&
          item.action === "workspace",
      ),
    );
  if (allowed("team.manage"))
    add(
      "new-team",
      "Create a team",
      "teams",
      "Add another fictional team to this organisation.",
      workspace.teams.some((team) => created("team", "team-new-", team.id)),
    );
  if (allowed("player.manage"))
    add(
      "new-player",
      "Expand a squad",
      "teams",
      "Add a player to a team; use the roster in a new match.",
      workspace.teams.some((team) =>
        team.players.some((player) => created("player", "player-new-", player.id)),
      ),
    );
  if (allowed("fixtures.manage")) {
    add(
      "new-fixture",
      "Schedule a fixture",
      "matches",
      "Save a dated fixture using the production fixture builder.",
      workspace.fixtures.some(
        (item) => Boolean(item.startsAt) && created("fixture", "fixture-new-", item.id),
      ),
    );
    add(
      "approve-result",
      "Approve a scored result",
      "matches",
      "Switch to the scorer to finish a match, then approve its result and inspect the points table.",
      workspace.reviewedResults.some(
        (id) => workspace.matches[id]?.status === "completed" && did("result:review", id),
      ),
    );
    add(
      "correct-result",
      "Reopen and reapprove a result",
      "matches",
      "Reopen an approved result with a fictional reason, ask the scorer to check the result, then approve it again.",
      activity.some(
        (entry, index) =>
          entry.action === "result:reopen-reason" &&
          entry.value.trim().length >= 3 &&
          workspace.reviewedResults.includes(entry.target) &&
          activity
            .slice(index + 1)
            .some((later) => later.action === "result:review" && later.target === entry.target),
      ),
    );
  }
  const side = role === "supplier" ? null : practiceConfirmationSide(role);
  if (side)
    add(
      "confirm-side",
      "Confirm your fictional side's result",
      "matches",
      "Switch to your assigned fictional representative after a confirmation request and verify the result.",
      workspace.fixtures.some((fixture) => {
        const round = workspace.resultConfirmations[fixture.id];
        return (
          round?.[side]?.status === "confirmed" && did("result:confirm", fixture.id, round.round)
        );
      }),
    );
  if (allowed("competition.manage"))
    add(
      "dual-confirmation",
      "Complete a two-side result handover",
      "matches",
      "Request both confirmations, switch to the two fictional representatives, then approve the result.",
      workspace.reviewedResults.some(
        (id) =>
          practiceConfirmationsComplete(workspace.resultConfirmations[id]) &&
          did("result:request-confirmations", id) &&
          did("result:review", id),
      ),
    );
  if (allowed("competition.manage"))
    add(
      "knockout-cup",
      "Complete a practice knockout cup",
      "matches",
      "Create a three- or four-team cup, approve the semifinals, create and score the final, then review its winner.",
      Boolean(
        workspace.cup?.finalId &&
          workspace.cup.createdBy === role &&
          did("cup:final", workspace.cup.id) &&
          did("result:review", workspace.cup.finalId) &&
          practiceCupWinner(workspace, workspace.cup.finalId),
      ),
    );
  if (allowed("competition.manage"))
    add(
      "competition-policy",
      "Configure a practice competition policy",
      "matches",
      "Save a new points policy before starting any match or making a points deduction.",
      workspace.ruleHistory.some((entry) => entry.role === role && entry.version > 1),
    );
  if (allowed("competition.manage"))
    add(
      "competition-points",
      "Record and reverse a points deduction",
      "matches",
      "Apply a fictional non-match penalty to a team, inspect the standings, then reverse it with a reason.",
      workspace.pointAdjustments.some(
        (row) =>
          row.points < 0 &&
          row.role === role &&
          workspace.pointAdjustments.some(
            (entry) => entry.reverses === row.id && entry.role === role,
          ),
      ),
    );
  if (allowed("bookings.request")) {
    add(
      "ground-request",
      "Complete a cross-club ground request",
      "bookings",
      "Request another practice club’s ground, switch to the host club for approval, then check your approved request.",
      bookings.some(
        (booking) =>
          booking.status === "approved" &&
          booking.requester_organisation_id === workspace.id &&
          created("booking:request", "booking-", booking.id),
      ),
    );
  }
  if (allowed("bookings.manage")) {
    add(
      "ground-host",
      "Approve an incoming ground request",
      "bookings",
      "Switch to another club to submit a request, then approve it as an authorised host and inspect your calendar.",
      bookings.some(
        (booking) =>
          booking.organisation_id === workspace.id &&
          Boolean(booking.requester_organisation_id) &&
          booking.status === "approved" &&
          did("booking:decision", booking.id, "approved"),
      ),
    );
  }
  if (allowed("events.manage")) {
    add(
      "coaching-session",
      "Plan and register a coaching session",
      "coaching",
      "Create a past or started practice session with drills. Complete the register for every eligible player.",
      workspace.coaching.sessions.some(
        (session) =>
          !session.cancelled_at &&
          session.starts_at.slice(0, 10) <= today &&
          session.plan.length > 0 &&
          created("coaching:session", "coaching-session-", session.id) &&
          (() => {
            const squad = trainingSquad(
              workspace.teams.flatMap((team) => team.players),
              workspace.teams.map((team) => ({
                id: team.id,
                playerIds: team.players.map((player) => player.id),
              })),
              session.team_id,
            );
            return Boolean(
              squad?.length &&
              squad.every((player) =>
                workspace.coaching.attendance.some(
                  (mark) =>
                    mark.session_id === session.id &&
                    mark.player_id === player.id &&
                    activity.some(
                      (item) =>
                        item.action === "coaching:mark" &&
                        item.target === session.id &&
                        item.value === mark.player_id &&
                        item.other === mark.status,
                    ),
                ),
              ),
            );
          })(),
      ),
    );
  }
  if (allowed("events.manage") || member) {
    add(
      "development",
      "Record player development",
      "coaching",
      "Create a goal, record progress, and add feedback and a fictional fitness result for the same player.",
      workspace.coaching.goals.some(
        (goal) =>
          (!member || linked.includes(goal.player_id)) &&
          goal.progress > 0 &&
          created("coaching:goal", "coaching-goal-", goal.id) &&
          did("coaching:progress", goal.id, String(goal.progress)) &&
          workspace.coaching.feedback.some(
            (row) =>
              row.player_id === goal.player_id &&
              created("coaching:feedback", "coaching-feedback-", row.id),
          ) &&
          workspace.coaching.fitness.some(
            (row) =>
              row.player_id === goal.player_id &&
              created("coaching:fitness", "coaching-fitness-", row.id),
          ),
      ),
    );
  }
  if (allowed("safeguarding.manage")) {
    add(
      "consent-decision",
      "Review and revise consent",
      "safety",
      "Record a fictional consent decision for the junior, then withdraw recording consent. Verify biometrics remain denied.",
      workspace.consents.some(
        (row) =>
          demoIsJunior(workspace, row.playerId) &&
          row.validUntil === null &&
          row.recording === "withdrawn" &&
          row.biometricAnalysis === "denied" &&
          created("consent:record", "practice-consent-", row.id) &&
          workspace.consents.some(
            (prior) =>
              prior.playerId === row.playerId &&
              prior.validUntil !== null &&
              prior.recording === "granted" &&
              prior.biometricAnalysis === "denied",
          ),
      ),
    );
  }
  if (allowed("umpires.manage")) {
    add(
      "official-appointment",
      "Offer and sign off a match",
      "officials",
      "Create an eligible official, offer an appointment, accept as the official, advance the practice clock and sign off.",
      workspace.officials.appointments.some(
        (row) =>
          row.status === "completed" &&
          created("officials:appoint", "official-appointment-", row.id) &&
          did("officials:status", row.id) &&
          workspace.officials.umpires.some(
            (umpire) =>
              umpire.id === row.umpire_id && created("officials:add", "official-new-", umpire.id),
          ),
      ),
    );
    add(
      "official-assessment",
      "Assess a submitted official report",
      "officials",
      "Review a submitted match report and record a linked assessment.",
      workspace.officials.assessments.some(
        (row) =>
          created("officials:assess", "official-assessment-", row.id) &&
          workspace.officials.reports.some(
            (report) => report.appointment_id === row.appointment_id && report.submitted_at,
          ),
      ),
    );
  }
  if (allowed("umpires.pay")) {
    add(
      "official-settlement",
      "Approve and settle an official expense claim",
      "officials",
      "Review a completed match and travel claim, approve payment and record the fictional reference.",
      workspace.officials.appointments.some(
        (row) =>
          row.payment_status === "paid" && row.expenses_minor > 0 && did("officials:pay", row.id),
      ),
    );
  }
  if (allowed("match.score"))
    add(
      "score-match",
      "Complete and correct a practice match",
      "matches",
      "Record a wide or no-ball, undo a delivery, complete both innings and continue to the result.",
      workspace.fixtures.some(
        (fixture) =>
          workspace.matches[fixture.id]?.status === "completed" &&
          did("undo", fixture.id) &&
          (did("ball", fixture.id, "wide") || did("ball", fixture.id, "no-ball")),
      ),
    );
  if (allowed("match.score"))
    add(
      "score-extras",
      "Record byes and leg byes",
      "matches",
      "Record a bye and a leg bye, then check the extras in your practice scorecard.",
      workspace.fixtures.some(
        (fixture) =>
          (did("ball", fixture.id, "bye-1") || did("ball", fixture.id, "bye-4")) &&
          (did("ball", fixture.id, "leg-bye-1") || did("ball", fixture.id, "leg-bye-4")) &&
          Boolean(
            workspace.matches[fixture.id]?.innings.some(
              (innings) =>
                innings.deliveries.some((delivery) => delivery.extras.bye > 0) &&
                innings.deliveries.some((delivery) => delivery.extras.legBye > 0),
            ),
          ),
      ),
    );
  if (allowed("events.manage"))
    add(
      "publish",
      "Publish an edited team sheet",
      "matchday",
      "Review availability, edit the lineup or duties, publish it, then ask the linked member to respond.",
      Object.keys(workspace.matchday.published).some(
        (id) =>
          activity.some(
            (item) =>
              item.action === "matchday:publish" &&
              item.target === id &&
              item.other === workspace.matchday.published[id],
          ) &&
          ["matchday:slot", "matchday:role", "matchday:order"].some((action) => did(action, id)) &&
          workspace.matchday.picks.some(
            (pick) =>
              pick.event_id === id &&
              workspace.matchday.responses[id + ":" + pick.player_id] === "accepted",
          ),
      ),
    );
  if (member) {
    add(
      "reply",
      "Respond to a fixture",
      "matchday",
      "Set your linked player's availability in My Cricket.",
      activity.some(
        (item) =>
          item.action === "matchday:reply" &&
          linked.includes(item.value) &&
          workspace.matchday.availability.some(
            (reply) =>
              reply.event_id === item.target &&
              reply.player_id === item.value &&
              reply.status === item.other,
          ),
      ),
    );
    add(
      "accept",
      "Respond to a published lineup",
      "matchday",
      "Review the published team sheet and accept the selection for your linked player.",
      Object.keys(workspace.matchday.published).some((id) =>
        linked.some(
          (playerId) =>
            workspace.matchday.responses[id + ":" + playerId] === "accepted" &&
            did("matchday:response", id, playerId),
        ),
      ),
    );
  }
  if (allowed("guardians.manage")) {
    add(
      "family-access",
      "Link another dependant",
      "access",
      "Add a fictional junior in Clubs & teams, then link their existing Parent persona in Family access. Switch to the parent and inspect the linked records.",
      workspace.travel.guardians.some(
        (link) =>
          link.user_id === "practice-viewer" &&
          demoIsJunior(workspace, link.player_id) &&
          created("family:link", "family-link-", link.id),
      ),
    );
  }
  if (allowed("drivers.approve"))
    add(
      "approve-driver",
      "Approve a fictional driver",
      "travel",
      "Record sample checks and approve the practice team manager. Do not enter real documents.",
      workspace.travel.drivers.some(
        (driver) =>
          driver.approved_by === "practice-" + role &&
          approvedDemoDrivers(workspace.travel, today).includes(driver.user_id) &&
          did("travel:approve", driver.user_id),
      ),
    );
  if (staff && (!member || linked.length > 0))
    add(
      "offer-lift",
      "Offer a practice lift",
      "travel",
      "Choose a fixture, enter a public fictional meeting point and offer a lift.",
      did("travel:offer") &&
        workspace.travel.rides.some(
          (ride) =>
            ride.id.startsWith("ride-new-") &&
            ride.driver_user_id === "practice-" + role &&
            !ride.cancelled_at,
        ),
    );
  if (allowed("travel.manage") || role === "viewer")
    add(
      "safe-seat",
      "Complete a junior travel handover",
      "travel",
      "Safeguarding approves a driver; a parent consents and requests a seat; an authorised driver or manager confirms it.",
      workspace.travel.bookings.some(
        (booking) =>
          demoIsJunior(workspace, booking.player_id) &&
          booking.guardian_consent &&
          booking.status === "confirmed" &&
          workspace.travel.rides.some(
            (ride) =>
              ride.id === booking.ride_id &&
              !ride.cancelled_at &&
              approvedDemoDrivers(workspace.travel, today).includes(ride.driver_user_id) &&
              (demoSeatCounts(workspace.travel)[ride.id] ?? -1) >= 0,
          ) &&
          (role === "viewer"
            ? linked.includes(booking.player_id) &&
              booking.booked_by === "practice-viewer" &&
              did("travel:request", booking.ride_id, booking.player_id)
            : did("travel:seat", booking.id, "confirmed")),
      ),
    );
  if (staff)
    add(
      "shop",
      "Complete a club kit order",
      "store",
      allowed("store.manage")
        ? "Ask a member to order kit; approve, record practice payment, mark ready and collected."
        : "Order a kit item; switch to a club manager to complete its collection.",
      workspace.store.orders.some(
        (order) =>
          order.status === "collected" &&
          (allowed("store.manage")
            ? did("store:order-status", order.id, "collected")
            : order.ordered_by === "practice-" + role),
      ),
    );
  if (allowed("store.manage")) {
    add(
      "new-kit",
      "Add club stock",
      "store",
      "Add a new merchandise or loanable equipment item in the actual club shop.",
      workspace.store.items.some((item) => created("store:add", "kit-new-", item.id)),
    );
    add(
      "loan",
      "Issue and return equipment",
      "store",
      "Lend equipment to a player, then record a return with a condition note.",
      workspace.store.loans.some(
        (loan) =>
          loan.id.startsWith("kit-loan-") &&
          loan.issued_by === "practice-" + role &&
          Boolean(loan.returned_at && loan.condition_note) &&
          did("store:return", loan.id),
      ),
    );
  }
  if (allowed("fees.manage") || member)
    add(
      "fee-claim",
      "Reconcile a practice fee claim",
      "fees",
      member
        ? "Submit a claim against your linked player's fee, then ask a treasurer to approve it."
        : "Switch to a member to submit a fee claim, then review it and verify the receipt.",
      workspace.finance.claims.some(
        (claim) =>
          claim.status === "approved" &&
          (member
            ? claim.submittedBy === role &&
              workspace.finance.fees.some(
                (fee) => fee.id === claim.feeId && linked.includes(fee.playerId),
              )
            : did("finance:review", claim.id, "approve")) &&
          workspace.finance.receipts.some((receipt) => receipt.claimId === claim.id),
      ),
    );
  if (role === "supplier")
    add(
      "catalogue",
      "Add a supplier offering",
      "suppliers",
      "Add a new fictional product or service to your selected supplier's catalogue.",
      workspace.commerce.offers.some(
        (offer) =>
          offer.supplierId === supplierId && created("commerce:offer", "offer-new-", offer.id),
      ),
    );
  if (role === "supplier" || allowed("store.manage") || allowed("fees.manage"))
    add(
      "procurement",
      "Complete supplier procurement",
      "suppliers",
      "Create a new order, accept and fulfil as its supplier, record club receipt and treasurer settlement.",
      workspace.commerce.orders.some(
        (order) =>
          order.id.startsWith("order-new-") &&
          order.status === "settled" &&
          (role === "supplier"
            ? order.supplierId === supplierId && did("commerce:transition", order.id, "fulfil")
            : order.requestedBy === role ||
              did("commerce:transition", order.id, "receive") ||
              did("commerce:transition", order.id, "settle")),
      ),
    );
  return rows;
}

/** Practice official is a separate scoped actor, not the Parent's club permissions. */
export function officialAssessments(
  workspace: DemoWorkspace,
  officialId: string,
  journal: readonly DemoCommand[],
): Assessment[] {
  const actor = journal.filter(
    (row) =>
      row.workspaceId === workspace.id && row.officialId === officialId && row.role === "viewer",
  );
  const did = (action: string, target?: string) =>
    actor.some((row) => row.action === action && (target === undefined || row.target === target));
  const data = workspace.officials;
  const umpire = data.umpires.find((row) => row.id === officialId);
  const own = data.appointments.filter((row) => row.umpire_id === officialId);
  return [
    {
      id: "official-availability",
      title: "Set availability",
      destination: "officials",
      instruction: "Use the real availability calendar to record a day.",
      complete:
        did("officials:days") && data.availability.some((row) => row.user_id === umpire?.user_id),
    },
    {
      id: "official-reply",
      title: "Accept a match",
      destination: "officials",
      instruction: "Accept an eligible future offer and view its logistics.",
      complete: own.some(
        (row) => ["accepted", "completed"].includes(row.status) && did("officials:reply", row.id),
      ),
    },
    {
      id: "official-report",
      title: "Submit match report",
      destination: "officials",
      instruction: "After the match, log decisions and submit a report.",
      complete: data.reports.some(
        (row) =>
          row.umpire_id === officialId &&
          Boolean(row.submitted_at) &&
          Array.isArray(row.decisions) &&
          row.decisions.length > 0 &&
          did("officials:report", row.appointment_id),
      ),
    },
    {
      id: "official-claim",
      title: "Claim travel and check settlement",
      destination: "officials",
      instruction:
        "Record fictional travel expenses and switch to the treasurer to approve and settle.",
      complete: own.some(
        (row) =>
          row.payment_status === "paid" && row.expenses_minor > 0 && did("officials:claim", row.id),
      ),
    },
  ];
}
