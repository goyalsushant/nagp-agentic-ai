import type { Booking, GuestContext } from "./types.js";

export type BookingAction = "check-in" | "check-out";

export type BookingActionResult =
  | { allowed: true; booking: Booking; action: BookingAction }
  | {
      allowed: false;
      reason: "booking-not-found" | "room-mismatch" | "invalid-status" | "not-arrived";
    };

export function getOwnBooking(bookings: Booking[], context: GuestContext): Booking | undefined {
  const booking = bookings.find((candidate) => candidate.guestId === context.guestId);
  if (!booking || booking.room !== context.room) return undefined;
  return booking;
}

export function requestBookingAction(
  bookings: Booking[],
  context: GuestContext,
  action: BookingAction,
  today: string,
): BookingActionResult {
  const byGuest = bookings.find((candidate) => candidate.guestId === context.guestId);
  if (!byGuest) return { allowed: false, reason: "booking-not-found" };
  if (byGuest.room !== context.room) return { allowed: false, reason: "room-mismatch" };

  if (action === "check-in") {
    if (byGuest.status !== "booked") return { allowed: false, reason: "invalid-status" };
    if (today < byGuest.checkInDate) return { allowed: false, reason: "not-arrived" };
    return { allowed: true, booking: byGuest, action };
  }

  if (byGuest.status !== "checked-in") return { allowed: false, reason: "invalid-status" };
  return { allowed: true, booking: byGuest, action };
}

export function applyBookingAction(booking: Booking, action: BookingAction): Booking {
  if (action === "check-in" && booking.status === "booked") {
    return { ...booking, status: "checked-in" };
  }
  if (action === "check-out" && booking.status === "checked-in") {
    return { ...booking, status: "checked-out" };
  }
  throw new Error(`Cannot ${action} a booking with status ${booking.status}.`);
}
