import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyBookingAction, getOwnBooking, requestBookingAction } from "../src/domain/booking.js";
import { applyOrder, getOpenMealPeriods, proposeOrder } from "../src/domain/kitchen.js";
import type { Booking, KitchenHours, MenuItem } from "../src/domain/types.js";

const guests = JSON.parse(readFileSync(resolve("task1/data/guests.json"), "utf8")) as Booking[];
const menu = JSON.parse(readFileSync(resolve("task1/data/menu.json"), "utf8")) as MenuItem[];
const hours = JSON.parse(
  readFileSync(resolve("task1/data/kitchen-hours.json"), "utf8"),
) as KitchenHours;
const guest305 = { guestId: "guest-305", room: "305" };

describe("booking rules", () => {
  it("returns only the booking matching trusted guest and room context", () => {
    expect(getOwnBooking(guests, guest305)?.room).toBe("305");
    expect(getOwnBooking(guests, { ...guest305, room: "204" })).toBeUndefined();
  });

  it("refuses check-in before the booked arrival date", () => {
    expect(
      requestBookingAction(guests, { guestId: "guest-204", room: "204" }, "check-in", "2026-12-07"),
    ).toEqual({ allowed: false, reason: "not-arrived" });
  });

  it("proposes valid checkout without mutating until approved", () => {
    const proposal = requestBookingAction(guests, guest305, "check-out", "2026-12-07");
    expect(proposal.allowed).toBe(true);
    expect(guests[0]?.status).toBe("checked-in");
    if (proposal.allowed)
      expect(applyBookingAction(proposal.booking, proposal.action).status).toBe("checked-out");
  });
});

describe("kitchen rules", () => {
  it("reports meal availability from injected local time", () => {
    expect(getOpenMealPeriods(hours, "08:00")).toEqual(["breakfast"]);
    expect(getOpenMealPeriods(hours, "11:00")).toEqual([]);
  });

  it("blocks closed kitchens and out-of-stock items", () => {
    expect(proposeOrder(menu, [{ itemId: "coffee", quantity: 1 }], hours, "11:00")).toEqual({
      allowed: false,
      reason: "kitchen-closed",
    });
    expect(proposeOrder(menu, [{ itemId: "vegan-wrap", quantity: 1 }], hours, "08:00")).toEqual({
      allowed: false,
      reason: "out-of-stock",
    });
  });

  it("returns allergens and totals, then applies stock only after approval", () => {
    const requests = [
      { itemId: "veg-sandwich", quantity: 1 },
      { itemId: "coffee", quantity: 2 },
    ];
    const proposal = proposeOrder(menu, requests, hours, "08:00");
    expect(proposal.allowed).toBe(true);
    if (proposal.allowed) {
      expect(proposal.total).toBe(15);
      expect(proposal.lines[0]?.allergens).toContain("gluten");
    }
    const updated = applyOrder(menu, requests);
    expect(updated.find((item) => item.id === "coffee")?.stock).toBe(18);
    expect(menu.find((item) => item.id === "coffee")?.stock).toBe(20);
  });
});
