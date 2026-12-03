import { supabase } from "@/integrations/supabase/client";
import { verifiedOfficeRelatedRows, verifiedOfficeRows } from "./club-office-load";
import type { Database } from "@/integrations/supabase/types";
import {
  confirmedFeePayment,
  confirmedFeeWaiver,
  type FeePaymentRequest,
} from "./fee-payment-receipt";
import { confirmedPersonalReply, type PersonalAvailability } from "./personal-cricket";
import {
  confirmedTeamPick,
  sameTeamPickScope,
  teamPickSlotFields,
  validBattingPosition,
  type TeamPickKey,
  type TeamPickSlot,
} from "./team-sheet";
import {
  confirmedTravelSeat,
  seatRequestAllowed,
  seatTransitionAllowed,
  validTravelOffer,
} from "./club-travel";

type Tables = Database["public"]["Tables"];
export type ClubEvent = Tables["club_events"]["Row"];
export type AvailabilityRow = Tables["event_availability"]["Row"];
export type SelectionRow = Tables["event_selections"]["Row"];
export type RideOffer = Tables["ride_offers"]["Row"];
export type RideBooking = Tables["ride_bookings"]["Row"];
export type DriverRow = Tables["travel_drivers"]["Row"];
export type FeeSchedule = Tables["fee_schedules"]["Row"];
export type FeeCharge = Tables["fee_charges"]["Row"];
export type FeePayment = Tables["fee_payments"]["Row"];
export type GroundBooking = Tables["ground_bookings"]["Row"];
export type ClubItem = Tables["club_items"]["Row"];
export type ItemOrder = Tables["item_orders"]["Row"];
export type EquipmentLoan = Tables["equipment_loans"]["Row"];
export type GuardianLink = Tables["player_guardians"]["Row"];
export type PaymentAccount = Tables["club_payment_accounts"]["Row"];
export type PaymentClaim = Tables["fee_payment_claims"]["Row"];
export interface BookableGround {
  ground_id: string;
  ground_name: string;
  organisation_id: string;
  organisation_name: string;
  booking_note: string | null;
  timezone: string;
}
export interface OwnGround {
  id: string;
  name: string;
  bookable: boolean;
  booking_note: string | null;
}

export interface ClubOfficeData {
  userId: string;
  myPlayerIds: string[];
  events: ClubEvent[];
  availability: AvailabilityRow[];
  selections: SelectionRow[];
  rides: RideOffer[];
  rideBookings: RideBooking[];
  drivers: DriverRow[];
  approvedDriverIds: string[];
  schedules: FeeSchedule[];
  charges: FeeCharge[];
  payments: FeePayment[];
  paymentAccounts: PaymentAccount[];
  claims: PaymentClaim[];
  grounds: OwnGround[];
  bookings: GroundBooking[];
  bookableGrounds: BookableGround[];
  items: ClubItem[];
  orders: ItemOrder[];
  loans: EquipmentLoan[];
  guardians: GuardianLink[];
}

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T;
}

/** Everything the Club office shows. Row-level security decides what each person gets back. */
export async function loadClubOffice(organisationId: string): Promise<ClubOfficeData> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error("Your club office identity could not be verified.");
  const userId = auth.user?.id;
  if (!userId) throw new Error("Sign in again to open the club office.");
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const org = organisationId;
  const [
    events,
    myPlayers,
    guardians,
    schedules,
    charges,
    payments,
    grounds,
    bookings,
    bookable,
    items,
    orders,
    loans,
    drivers,
    approved,
    accounts,
    claims,
  ] = await Promise.all([
    verifiedOfficeRows<ClubEvent>(org, (from, to) =>
      supabase
        .from("club_events")
        .select("*", { count: "exact" })
        .eq("organisation_id", org)
        .gte("starts_at", since)
        .order("starts_at")
        .order("id")
        .range(from, to),
    ),
    verifiedOfficeRows(org, (from, to) =>
      supabase
        .from("players")
        .select("id,organisation_id", { count: "exact" })
        .eq("organisation_id", org)
        .eq("linked_user_id", userId)
        .order("id")
        .range(from, to),
    ),
    verifiedOfficeRows<GuardianLink>(org, (from, to) =>
      supabase
        .from("player_guardians")
        .select("*", { count: "exact" })
        .eq("organisation_id", org)
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("fee_schedules")
      .select("*")
      .eq("organisation_id", org)
      .order("created_at", { ascending: false }),
    supabase
      .from("fee_charges")
      .select("*")
      .eq("organisation_id", org)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("fee_payments")
      .select("*")
      .eq("organisation_id", org)
      .order("paid_on", { ascending: false })
      .limit(1000),
    supabase
      .from("grounds")
      .select("id,name,bookable,booking_note")
      .eq("organisation_id", org)
      .order("name"),
    supabase
      .from("ground_bookings")
      .select("*")
      .or(`organisation_id.eq.${org},requester_organisation_id.eq.${org}`)
      .gte("ends_at", since)
      .order("starts_at")
      .limit(300),
    supabase.rpc("list_bookable_grounds"),
    supabase.from("club_items").select("*").eq("organisation_id", org).order("name"),
    supabase
      .from("item_orders")
      .select("*")
      .eq("organisation_id", org)
      .order("created_at", { ascending: false })
      .limit(300),
    verifiedOfficeRows<EquipmentLoan>(org, (from, to) =>
      supabase
        .from("equipment_loans")
        .select("*", { count: "exact" })
        .eq("organisation_id", org)
        .order("issued_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    supabase.from("travel_drivers").select("*").eq("organisation_id", org),
    supabase.rpc("approved_driver_ids", { p_org: org }),
    supabase
      .from("club_payment_accounts")
      .select("*")
      .eq("organisation_id", org)
      .order("created_at"),
    supabase
      .from("fee_payment_claims")
      .select("*")
      .eq("organisation_id", org)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const eventRows = events;
  const eventIds = eventRows.map((event) => event.id);
  const [availability, selections, rideRows] = await Promise.all([
    verifiedOfficeRelatedRows<AvailabilityRow>(
      org,
      eventIds,
      (row) => row.event_id,
      (ids, from, to) =>
        supabase
          .from("event_availability")
          .select("*", { count: "exact" })
          .eq("organisation_id", org)
          .in("event_id", ids)
          .order("id")
          .range(from, to),
    ),
    verifiedOfficeRelatedRows<SelectionRow>(
      org,
      eventIds,
      (row) => row.event_id,
      (ids, from, to) =>
        supabase
          .from("event_selections")
          .select("*", { count: "exact" })
          .eq("organisation_id", org)
          .in("event_id", ids)
          .order("id")
          .range(from, to),
    ),
    verifiedOfficeRelatedRows<RideOffer>(
      org,
      eventIds,
      (row) => row.event_id,
      (ids, from, to) =>
        supabase
          .from("ride_offers")
          .select("*", { count: "exact" })
          .eq("organisation_id", org)
          .in("event_id", ids)
          .order("id")
          .range(from, to),
    ),
  ]);
  const rideBookings = await verifiedOfficeRelatedRows<RideBooking>(
    org,
    rideRows.map((ride) => ride.id),
    (row) => row.ride_id,
    (ids, from, to) =>
      supabase
        .from("ride_bookings")
        .select("*", { count: "exact" })
        .eq("organisation_id", org)
        .in("ride_id", ids)
        .order("id")
        .range(from, to),
  );
  const guardianRows = guardians;
  const { data: finalAuth, error: finalAuthError } = await supabase.auth.getUser();
  if (finalAuthError || finalAuth.user?.id !== userId)
    throw new Error("Your account changed while loading the club office. Refresh and try again.");
  const myPlayerIds = [
    ...new Set([
      ...myPlayers.map((row) => row.id),
      ...guardianRows.filter((row) => row.user_id === userId).map((row) => row.player_id),
    ]),
  ];
  return {
    userId,
    myPlayerIds,
    events: eventRows,
    availability,
    selections,
    rides: rideRows,
    rideBookings,
    drivers: must(drivers) as DriverRow[],
    approvedDriverIds: ((approved.data ?? []) as unknown as string[]).map(String),
    schedules: must(schedules) as FeeSchedule[],
    charges: must(charges) as FeeCharge[],
    payments: must(payments) as FeePayment[],
    paymentAccounts: must(accounts) as PaymentAccount[],
    claims: must(claims) as PaymentClaim[],
    grounds: must(grounds) as OwnGround[],
    bookings: must(bookings) as GroundBooking[],
    bookableGrounds: ((bookable.data ?? []) as BookableGround[]).filter(
      (ground) => ground.organisation_id !== org,
    ),
    items: must(items) as ClubItem[],
    orders: must(orders) as ItemOrder[],
    loans,
    guardians: guardianRows,
  };
}

function check(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(friendly(result.error.message));
}

/** Database refusals arrive as plain sentences already; trim the technical prefix if any. */
export function friendly(message: string): string {
  if (/row-level security/i.test(message)) return "Your role doesn't allow that.";
  if (/ground_bookings_no_double/i.test(message))
    return "That time clashes with another approved booking.";
  if (/fee_payment_claims_reference_once/i.test(message))
    return "That transaction reference has already been sent.";
  if (/duplicate key/i.test(message)) return "That's already been added.";
  return message.replace(/^.*?ERROR:\s*/i, "");
}

async function verifyTravelUser(userId: string): Promise<void> {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId)
    throw new Error("Your session has changed. Refresh before updating travel.");
}

export const office = {
  async createEvent(input: Tables["club_events"]["Insert"]) {
    check(await supabase.from("club_events").insert(input));
  },
  async updateEvent(id: string, patch: Tables["club_events"]["Update"]) {
    check(await supabase.from("club_events").update(patch).eq("id", id));
  },
  async answer(input: {
    organisationId: string;
    eventId: string;
    playerId: string;
    status: "available" | "unavailable" | "maybe";
    note?: string;
  }) {
    check(
      await supabase.from("event_availability").upsert(
        {
          organisation_id: input.organisationId,
          event_id: input.eventId,
          player_id: input.playerId,
          status: input.status,
          note: input.note ?? null,
        },
        { onConflict: "event_id,player_id" },
      ),
    );
  },
  /** Personal quick replies preserve existing notes and refuse stale record updates. */
  async answerPersonal(input: {
    userId: string;
    organisationId: string;
    eventId: string;
    playerId: string;
    status: PersonalAvailability;
    previous: Pick<AvailabilityRow, "id" | "updated_at"> | null;
  }) {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || auth.user?.id !== input.userId)
      throw new Error("Your session has changed. Refresh before replying.");
    const fields = "organisation_id,event_id,player_id,status";
    const result = input.previous
      ? await supabase
          .from("event_availability")
          .update({ status: input.status })
          .eq("id", input.previous.id)
          .eq("organisation_id", input.organisationId)
          .eq("event_id", input.eventId)
          .eq("player_id", input.playerId)
          .eq("updated_at", input.previous.updated_at)
          .select(fields)
          .maybeSingle()
      : await supabase
          .from("event_availability")
          .insert({
            organisation_id: input.organisationId,
            event_id: input.eventId,
            player_id: input.playerId,
            status: input.status,
          })
          .select(fields)
          .maybeSingle();
    if (result.error) throw new Error(friendly(result.error.message));
    if (!confirmedPersonalReply(result.data, input))
      throw new Error("Reply could not be confirmed. Refresh before trying again.");
  },
  /** A staff selection change is confirmed against the exact previously loaded row. */
  async changeTeamPick(input: {
    userId: string;
    key: TeamPickKey;
    previous: SelectionRow | null;
    slot: TeamPickSlot | null;
  }) {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || auth.user?.id !== input.userId)
      throw new Error("Your session has changed. Refresh before editing the team.");
    const { key, previous, slot } = input;
    if (previous && !sameTeamPickScope(previous, key))
      throw new Error("The team selection no longer matches this event.");
    if (slot === null && !previous) return;
    if (!previous && slot !== null) {
      const expected = teamPickSlotFields(slot, null);
      const result = await supabase
        .from("event_selections")
        .insert({ ...key, ...expected })
        .select("*")
        .maybeSingle();
      if (result.error) throw new Error(friendly(result.error.message));
      if (!confirmedTeamPick(result.data, key, expected))
        throw new Error("Selection could not be confirmed. Refresh the team sheet.");
      return;
    }
    if (!previous) return;
    const expected = slot === null ? previous : teamPickSlotFields(slot, previous);
    const base = supabase.from("event_selections");
    let query = (slot === null ? base.delete() : base.update(expected))
      .eq("id", previous.id)
      .eq("organisation_id", key.organisation_id)
      .eq("event_id", key.event_id)
      .eq("player_id", key.player_id)
      .eq("slot", previous.slot)
      .eq("captain", previous.captain)
      .eq("wicketkeeper", previous.wicketkeeper);
    query =
      previous.batting_order === null
        ? query.is("batting_order", null)
        : query.eq("batting_order", previous.batting_order);
    const result = await query.select("*").maybeSingle();
    if (result.error) throw new Error(friendly(result.error.message));
    if (!confirmedTeamPick(result.data, key, expected, previous.id))
      throw new Error("Selection changed or could not be confirmed. Refresh the team sheet.");
  },
  async setTeamBattingOrder(input: {
    userId: string;
    key: TeamPickKey;
    previous: SelectionRow;
    position: number | null;
    sideSize: number;
  }) {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || auth.user?.id !== input.userId)
      throw new Error("Your session has changed. Refresh before editing the team.");
    const { key, previous, position, sideSize } = input;
    if (
      !sameTeamPickScope(previous, key) ||
      (previous.slot !== "playing" && position !== null) ||
      !validBattingPosition(position, sideSize)
    )
      throw new Error("Choose a valid batting position for this team sheet.");
    let query = supabase
      .from("event_selections")
      .update({ batting_order: position })
      .eq("id", previous.id)
      .eq("organisation_id", key.organisation_id)
      .eq("event_id", key.event_id)
      .eq("player_id", key.player_id)
      .eq("slot", previous.slot)
      .eq("captain", previous.captain)
      .eq("wicketkeeper", previous.wicketkeeper);
    query =
      previous.batting_order === null
        ? query.is("batting_order", null)
        : query.eq("batting_order", previous.batting_order);
    const result = await query.select("*").maybeSingle();
    if (result.error) throw new Error(friendly(result.error.message));
    if (!confirmedTeamPick(result.data, key, { ...previous, batting_order: position }, previous.id))
      throw new Error("Batting order changed or could not be confirmed. Refresh the team sheet.");
  },
  async pick(input: Tables["event_selections"]["Insert"]) {
    check(
      await supabase.from("event_selections").upsert(input, { onConflict: "event_id,player_id" }),
    );
  },
  async unpick(eventId: string, playerId: string) {
    check(
      await supabase
        .from("event_selections")
        .delete()
        .eq("event_id", eventId)
        .eq("player_id", playerId),
    );
  },
  async setRole(eventId: string, playerId: string, field: "captain" | "wicketkeeper") {
    check(
      await supabase.rpc("set_selection_role", {
        p_event_id: eventId,
        p_player_id: playerId,
        p_field: field,
      }),
    );
  },
  async offerRide(input: {
    organisation_id: string;
    event_id: string;
    driver_user_id: string;
    seats: number;
    direction: string;
    meet_point: string;
    departs_at: string | null;
  }) {
    await verifyTravelUser(input.driver_user_id);
    if (!validTravelOffer(input)) throw new Error("Enter valid lift details.");
    const { data, error } = await supabase
      .from("ride_offers")
      .insert(input)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(friendly(error.message));
    if (
      !data ||
      data.organisation_id !== input.organisation_id ||
      data.event_id !== input.event_id ||
      data.driver_user_id !== input.driver_user_id ||
      data.seats !== input.seats ||
      data.direction !== input.direction ||
      data.meet_point !== input.meet_point ||
      data.cancelled_at !== null
    )
      throw new Error("Lift offer could not be confirmed. Refresh before retrying.");
  },
  async cancelRide(input: { userId: string; organisationId: string; ride: RideOffer }) {
    await verifyTravelUser(input.userId);
    const { ride, organisationId } = input;
    if (ride.organisation_id !== organisationId || ride.cancelled_at)
      throw new Error("This lift is no longer active in your club.");
    const { data, error } = await supabase
      .from("ride_offers")
      .update({ cancelled_at: new Date().toISOString() })
      .eq("id", ride.id)
      .eq("organisation_id", organisationId)
      .eq("event_id", ride.event_id)
      .is("cancelled_at", null)
      .select("id,organisation_id,event_id,cancelled_at")
      .maybeSingle();
    if (error) throw new Error(friendly(error.message));
    if (
      !data ||
      data.id !== ride.id ||
      data.organisation_id !== organisationId ||
      data.event_id !== ride.event_id ||
      !data.cancelled_at
    )
      throw new Error("Lift cancellation could not be confirmed. Refresh the travel plan.");
  },
  async requestSeat(input: {
    userId: string;
    organisationId: string;
    ride: RideOffer;
    playerId: string;
    guardianConsent: boolean;
    previous: RideBooking | null;
  }) {
    await verifyTravelUser(input.userId);
    const { ride, previous, organisationId, playerId, guardianConsent } = input;
    if (
      ride.organisation_id !== organisationId ||
      ride.cancelled_at ||
      !seatRequestAllowed(previous)
    )
      throw new Error("This seat is no longer available to request. Refresh the travel plan.");
    const key = {
      organisation_id: organisationId,
      ride_id: ride.id,
      player_id: playerId,
    };
    if (previous && !confirmedTravelSeat(previous, key, "cancelled", previous.guardian_consent))
      throw new Error("The previous booking does not match this seat.");
    const player = await supabase
      .from("players")
      .select("id,is_junior")
      .eq("organisation_id", organisationId)
      .eq("id", playerId)
      .maybeSingle();
    if (player.error || !player.data)
      throw new Error("The player's travel eligibility could not be verified.");
    if (player.data.is_junior || guardianConsent) {
      const guardian = await supabase
        .from("player_guardians")
        .select("id")
        .eq("organisation_id", organisationId)
        .eq("player_id", playerId)
        .eq("user_id", input.userId)
        .limit(1)
        .maybeSingle();
      if (guardian.error || !guardian.data || !guardianConsent)
        throw new Error("A linked parent or guardian must approve this lift.");
    }
    const activeRide = await supabase
      .from("ride_offers")
      .select("id")
      .eq("organisation_id", organisationId)
      .eq("event_id", ride.event_id)
      .eq("id", ride.id)
      .is("cancelled_at", null)
      .maybeSingle();
    if (activeRide.error || !activeRide.data)
      throw new Error("This lift is no longer available. Refresh the travel plan.");
    const fields = { guardian_consent: guardianConsent, status: "requested" };
    const result = previous
      ? await supabase
          .from("ride_bookings")
          .update(fields)
          .eq("id", previous.id)
          .eq("organisation_id", organisationId)
          .eq("ride_id", ride.id)
          .eq("player_id", playerId)
          .eq("status", "cancelled")
          .eq("updated_at", previous.updated_at)
          .select("*")
          .maybeSingle()
      : await supabase
          .from("ride_bookings")
          .insert({ ...key, ...fields })
          .select("*")
          .maybeSingle();
    if (result.error) throw new Error(friendly(result.error.message));
    if (!confirmedTravelSeat(result.data, key, "requested", guardianConsent, previous?.id))
      throw new Error("Seat request could not be confirmed. Refresh before retrying.");
  },
  async setSeat(input: {
    userId: string;
    organisationId: string;
    booking: RideBooking;
    status: "confirmed" | "declined" | "cancelled";
  }) {
    await verifyTravelUser(input.userId);
    const { booking, organisationId, status } = input;
    if (
      booking.organisation_id !== organisationId ||
      !seatTransitionAllowed(booking.status, status)
    )
      throw new Error("This seat status can no longer be changed.");
    const { data, error } = await supabase
      .from("ride_bookings")
      .update({ status })
      .eq("id", booking.id)
      .eq("organisation_id", organisationId)
      .eq("ride_id", booking.ride_id)
      .eq("player_id", booking.player_id)
      .eq("status", booking.status)
      .eq("updated_at", booking.updated_at)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(friendly(error.message));
    if (!confirmedTravelSeat(data, booking, status, booking.guardian_consent, booking.id))
      throw new Error("Seat status changed or could not be confirmed. Refresh the travel plan.");
  },
  async approveDriver(input: {
    organisationId: string;
    userId: string;
    expiresOn: string | null;
    checksNote: string;
  }) {
    check(
      await supabase.from("travel_drivers").upsert(
        {
          organisation_id: input.organisationId,
          user_id: input.userId,
          expires_on: input.expiresOn,
          checks_note: input.checksNote || null,
          revoked_at: null,
        },
        { onConflict: "organisation_id,user_id" },
      ),
    );
  },
  async revokeDriver(id: string) {
    check(
      await supabase
        .from("travel_drivers")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", id),
    );
  },
  async addSchedule(input: Tables["fee_schedules"]["Insert"]) {
    check(await supabase.from("fee_schedules").insert(input));
  },
  async chargePlayers(schedule: FeeSchedule, playerIds: string[]) {
    if (!playerIds.length) return;
    check(
      await supabase.rpc("charge_fee_schedule", {
        p_schedule_id: schedule.id,
        p_player_ids: playerIds,
      }),
    );
  },
  async recordPayment(input: FeePaymentRequest) {
    // Retrying the same request ID must never create a second payment.
    const fields = "id,organisation_id,charge_id,amount_minor,method,reference";
    const result = await supabase.from("fee_payments").insert(input).select(fields).maybeSingle();
    if (!result.error && confirmedFeePayment(result.data, input)) return;
    const existing = await supabase
      .from("fee_payments")
      .select(fields)
      .eq("id", input.id)
      .eq("organisation_id", input.organisation_id)
      .maybeSingle();
    if (!existing.error && confirmedFeePayment(existing.data, input)) return;
    throw new Error(
      "Payment could not be confirmed. Review the register before recording it again.",
    );
  },
  async addPaymentAccount(input: Tables["club_payment_accounts"]["Insert"]) {
    check(await supabase.from("club_payment_accounts").insert(input));
  },
  async setPaymentAccount(id: string, active: boolean) {
    check(await supabase.from("club_payment_accounts").update({ active }).eq("id", id));
  },
  async submitClaim(input: {
    organisationId: string;
    chargeId: string;
    userId: string;
    amountMinor: number;
    method: string;
    reference: string;
    paidOn: string;
    note: string;
  }) {
    check(
      await supabase.from("fee_payment_claims").insert({
        organisation_id: input.organisationId,
        charge_id: input.chargeId,
        submitted_by: input.userId,
        amount_minor: input.amountMinor,
        method: input.method,
        reference: input.reference,
        paid_on: input.paidOn,
        note: input.note || null,
      }),
    );
  },
  async decideClaim(id: string, confirm: boolean, note: string) {
    check(
      await supabase.rpc("decide_fee_claim", { p_claim_id: id, p_confirm: confirm, p_note: note }),
    );
  },
  async waive(charge: FeeCharge, reason: string) {
    const { data, error } = await supabase
      .from("fee_charges")
      .update({ status: "waived", waived_reason: reason })
      .eq("id", charge.id)
      .eq("organisation_id", charge.organisation_id)
      .eq("status", charge.status)
      .eq("amount_minor", charge.amount_minor)
      .eq("paid_minor", charge.paid_minor)
      .select("id,organisation_id,status,paid_minor,waived_reason")
      .maybeSingle();
    check({ error });
    if (!confirmedFeeWaiver(data, charge, reason))
      throw new Error("Waiver could not be confirmed. Refresh the charge before trying again.");
  },
  async setGroundBookable(id: string, bookable: boolean, note: string | null) {
    check(await supabase.from("grounds").update({ bookable, booking_note: note }).eq("id", id));
  },
  async bookOwnGround(input: Tables["ground_bookings"]["Insert"]) {
    check(await supabase.from("ground_bookings").insert(input));
  },
  async requestOtherGround(input: {
    groundId: string;
    requesterOrg: string;
    title: string;
    purpose: string;
    startsAt: string;
    endsAt: string;
    note: string;
  }) {
    check(
      await supabase.rpc("request_ground_booking", {
        p_ground_id: input.groundId,
        p_requester_org: input.requesterOrg,
        p_title: input.title,
        p_purpose: input.purpose,
        p_starts_at: input.startsAt,
        p_ends_at: input.endsAt,
        p_note: input.note,
      }),
    );
  },
  async decideBooking(id: string, status: "approved" | "declined") {
    check(await supabase.from("ground_bookings").update({ status }).eq("id", id));
  },
  async cancelBooking(id: string) {
    check(await supabase.rpc("cancel_ground_booking", { p_booking_id: id }));
  },
  async busySlots(groundId: string, from: string, to: string) {
    const result = await supabase.rpc("ground_busy_slots", {
      p_ground_id: groundId,
      p_from: from,
      p_to: to,
    });
    check(result);
    return (result.data ?? []) as { starts_at: string; ends_at: string }[];
  },
  async addItem(input: Tables["club_items"]["Insert"]) {
    check(await supabase.from("club_items").insert(input));
  },
  async updateItem(id: string, patch: Tables["club_items"]["Update"]) {
    check(await supabase.from("club_items").update(patch).eq("id", id));
  },
  async order(input: {
    organisationId: string;
    itemId: string;
    userId: string;
    playerId: string | null;
    quantity: number;
    size: string | null;
  }) {
    check(
      await supabase.from("item_orders").insert({
        organisation_id: input.organisationId,
        item_id: input.itemId,
        ordered_by: input.userId,
        player_id: input.playerId,
        quantity: input.quantity,
        size: input.size,
      }),
    );
  },
  async setOrder(id: string, status: ItemOrder["status"]) {
    check(await supabase.from("item_orders").update({ status }).eq("id", id));
  },
  async lend(input: Tables["equipment_loans"]["Insert"]) {
    check(await supabase.from("equipment_loans").insert(input));
  },
  async returned(id: string, note: string) {
    check(
      await supabase
        .from("equipment_loans")
        .update({ returned_at: new Date().toISOString(), condition_note: note || null })
        .eq("id", id),
    );
  },
  async linkGuardian(input: {
    organisationId: string;
    playerId: string;
    userId: string;
    relationship: string;
  }) {
    check(
      await supabase.from("player_guardians").insert({
        organisation_id: input.organisationId,
        player_id: input.playerId,
        user_id: input.userId,
        relationship: input.relationship,
      }),
    );
  },
  async unlinkGuardian(id: string) {
    check(await supabase.from("player_guardians").delete().eq("id", id));
  },
};
