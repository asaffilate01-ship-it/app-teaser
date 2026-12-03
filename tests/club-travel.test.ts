import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedTravelSeat,
  linkedTravelGuardian,
  seatRequestAllowed,
  seatTransitionAllowed,
  validTravelOffer,
  type TravelSeat,
} from "../src/lib/club-travel.ts";

const seat: TravelSeat = {
  id: "seat",
  organisation_id: "club",
  ride_id: "ride",
  player_id: "player",
  status: "confirmed",
  guardian_consent: true,
  updated_at: "2026-12-03T10:00:00Z",
};

test("junior consent requires a matching club, guardian and player link", () => {
  const link = { organisation_id: "club", player_id: "player", user_id: "guardian" };
  assert.equal(linkedTravelGuardian([link], "club", "player", "guardian"), true);
  assert.equal(linkedTravelGuardian([link], "club", "player", "player"), false);
  assert.equal(linkedTravelGuardian([link], "other", "player", "guardian"), false);
  assert.equal(linkedTravelGuardian([link], "club", "other", "guardian"), false);
});

test("request retries cannot overwrite existing requested, confirmed or declined seats", () => {
  assert.equal(seatRequestAllowed(null), true);
  for (const status of ["requested", "confirmed", "declined"]) {
    assert.equal(seatRequestAllowed({ ...seat, status }), false);
  }
  assert.equal(seatRequestAllowed({ ...seat, status: "cancelled" }), true);
});

test("travel actions only permit defined status transitions", () => {
  assert.equal(seatTransitionAllowed("requested", "confirmed"), true);
  assert.equal(seatTransitionAllowed("requested", "declined"), true);
  assert.equal(seatTransitionAllowed("confirmed", "cancelled"), true);
  assert.equal(seatTransitionAllowed("cancelled", "confirmed"), false);
  assert.equal(seatTransitionAllowed("confirmed", "declined"), false);
  assert.equal(seatTransitionAllowed("declined", "cancelled"), false);
});

test("booking receipts reject missing, stale and mismatched responses", () => {
  assert.equal(confirmedTravelSeat(seat, seat, "confirmed", true, seat.id), true);
  assert.equal(confirmedTravelSeat(null, seat, "confirmed", true), false);
  assert.equal(confirmedTravelSeat(seat, seat, "requested", true), false);
  assert.equal(confirmedTravelSeat(seat, seat, "confirmed", false), false);
  assert.equal(confirmedTravelSeat(seat, { ...seat, ride_id: "other" }, "confirmed", true), false);
});

test("offer validation rejects blank points, bad capacity and unknown directions", () => {
  const offer = { seats: 3, direction: "both", meet_point: "Club car park" };
  assert.equal(validTravelOffer(offer), true);
  assert.equal(validTravelOffer({ ...offer, seats: 2.5 }), false);
  assert.equal(validTravelOffer({ ...offer, seats: 9 }), false);
  assert.equal(validTravelOffer({ ...offer, meet_point: " " }), false);
  assert.equal(validTravelOffer({ ...offer, direction: "unknown" }), false);
  assert.equal(validTravelOffer({ ...offer, departs_at: "invalid" }), false);
});
