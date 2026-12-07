import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { applyBookingAction, requestBookingAction } from "../domain/booking.js";
import { applyOrder, getOpenMealPeriods, proposeOrder } from "../domain/kitchen.js";
import type {
  Booking,
  GuestContext,
  KitchenHours,
  MenuItem,
  OrderRequest,
} from "../domain/types.js";

const guestsPath = fileURLToPath(new URL("../../data/guests.json", import.meta.url));
const menuPath = fileURLToPath(new URL("../../data/menu.json", import.meta.url));
const hoursPath = fileURLToPath(new URL("../../data/kitchen-hours.json", import.meta.url));

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function hostelDate(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function hostelTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
}

function textResult(value: unknown, isError = false) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }], isError };
}

export function createHostelMcpServer(
  context: GuestContext,
  initialBookings: Booking[] = readJson<Booking[]>(guestsPath),
  initialMenu: MenuItem[] = readJson<MenuItem[]>(menuPath),
  hours: KitchenHours = readJson<KitchenHours>(hoursPath),
  clock: () => Date = () =>
    process.env.SIMULATED_NOW ? new Date(process.env.SIMULATED_NOW) : new Date(),
): McpServer {
  const server = new McpServer({ name: "sunrise-hostel-tools", version: "1.0.0" });
  let bookings = initialBookings.map((booking) => ({ ...booking }));
  let menu = initialMenu.map((item) => ({ ...item, allergens: [...item.allergens] }));
  const pendingBookingActions = new Map<
    string,
    { action: "check-in" | "check-out"; guestId: string; requestedFor?: string }
  >();
  const scheduledCheckouts = new Map<string, string>();
  const pendingOrders = new Map<string, OrderRequest[]>();
  const timeZone = process.env.HOSTEL_TIMEZONE ?? hours.timezone;

  function applyDueScheduledCheckouts(): void {
    const now = clock().getTime();
    for (const [scheduledGuestId, requestedFor] of scheduledCheckouts) {
      if (Date.parse(requestedFor) > now) continue;
      bookings = bookings.map((booking) =>
        booking.guestId === scheduledGuestId && booking.status === "checked-in"
          ? { ...booking, status: "checked-out" }
          : booking,
      );
      scheduledCheckouts.delete(scheduledGuestId);
    }
  }

  server.registerTool(
    "booking_get_my_booking",
    {
      description: "Read the authenticated guest's own room, dates, and booking status.",
      inputSchema: z.object({}),
    },
    async () => {
      applyDueScheduledCheckouts();
      const booking = bookings.find(
        (candidate) => candidate.guestId === context.guestId && candidate.room === context.room,
      );
      return booking
        ? textResult({
            booking,
            scheduledCheckOutAt: scheduledCheckouts.get(context.guestId) ?? null,
          })
        : textResult({ error: "Booking not found for the authenticated guest." }, true);
    },
  );

  server.registerTool(
    "booking_request_action",
    {
      description:
        "Validate and propose check-in or checkout for the authenticated guest; this does not change booking status.",
      inputSchema: z.object({
        action: z.enum(["check-in", "check-out"]),
        requestedFor: z.iso.datetime().optional(),
      }),
    },
    async ({ action, requestedFor }) => {
      applyDueScheduledCheckouts();
      const result = requestBookingAction(bookings, context, action, hostelDate(clock(), timeZone));
      if (!result.allowed) return textResult({ error: result.reason }, true);
      const proposalId = randomUUID();
      pendingBookingActions.set(proposalId, {
        action,
        guestId: context.guestId,
        ...(requestedFor ? { requestedFor } : {}),
      });
      const futureScheduledCheckout =
        action === "check-out" && requestedFor && Date.parse(requestedFor) > clock().getTime();
      return textResult({
        approvalRequired: true,
        proposalId,
        action,
        guestName: result.booking.name,
        room: result.booking.room,
        currentStatus: result.booking.status,
        proposedStatus: futureScheduledCheckout
          ? "checked-in until the scheduled checkout"
          : action === "check-in"
            ? "checked-in"
            : "checked-out",
        requestedFor: requestedFor ?? null,
      });
    },
  );

  server.registerTool(
    "booking_commit_action",
    {
      description:
        "Commit a pending booking action after the application has received explicit guest approval.",
      inputSchema: z.object({ proposalId: z.string().uuid(), approved: z.boolean() }),
    },
    async ({ proposalId, approved }) => {
      applyDueScheduledCheckouts();
      const pending = pendingBookingActions.get(proposalId);
      if (!pending || pending.guestId !== context.guestId)
        return textResult({ error: "Approval proposal is invalid or expired." }, true);
      pendingBookingActions.delete(proposalId);
      if (!approved)
        return textResult({ status: "rejected", message: "No booking change was made." });

      const result = requestBookingAction(
        bookings,
        context,
        pending.action,
        hostelDate(clock(), timeZone),
      );
      if (!result.allowed)
        return textResult(
          { error: `Booking changed while awaiting approval: ${result.reason}` },
          true,
        );
      if (
        pending.action === "check-out" &&
        pending.requestedFor &&
        Date.parse(pending.requestedFor) > clock().getTime()
      ) {
        scheduledCheckouts.set(context.guestId, pending.requestedFor);
        return textResult({
          status: "scheduled",
          scheduledFor: pending.requestedFor,
          booking: result.booking,
        });
      }
      const updated = applyBookingAction(result.booking, pending.action);
      bookings = bookings.map((booking) =>
        booking.guestId === context.guestId ? updated : booking,
      );
      return textResult({ status: "confirmed", booking: updated });
    },
  );

  server.registerTool(
    "kitchen_get_menu_and_status",
    {
      description:
        "Read menu items, prices, allergens, stock, and whether the kitchen is open now.",
      inputSchema: z.object({}),
    },
    async () => {
      const now = clock();
      return textResult({
        openMeals: getOpenMealPeriods(hours, hostelTime(now, timeZone)),
        hours: hours.periods,
        menu,
      });
    },
  );

  server.registerTool(
    "kitchen_request_order",
    {
      description:
        "Validate and propose menu items and quantities for the authenticated guest's room; this does not place the order.",
      inputSchema: z.object({
        items: z
          .array(z.object({ itemId: z.string(), quantity: z.number().int().positive() }))
          .min(1),
      }),
    },
    async ({ items }) => {
      const result = proposeOrder(menu, items, hours, hostelTime(clock(), timeZone));
      if (!result.allowed) return textResult({ error: result.reason }, true);
      const proposalId = randomUUID();
      pendingOrders.set(proposalId, items);
      return textResult({
        approvalRequired: true,
        proposalId,
        room: context.room,
        lines: result.lines,
        total: result.total,
      });
    },
  );

  server.registerTool(
    "kitchen_commit_order",
    {
      description:
        "Place a pending order after the application has received explicit guest approval.",
      inputSchema: z.object({ proposalId: z.string().uuid(), approved: z.boolean() }),
    },
    async ({ proposalId, approved }) => {
      const requests = pendingOrders.get(proposalId);
      if (!requests) return textResult({ error: "Order proposal is invalid or expired." }, true);
      pendingOrders.delete(proposalId);
      if (!approved) return textResult({ status: "rejected", message: "No order was placed." });

      const result = proposeOrder(menu, requests, hours, hostelTime(clock(), timeZone));
      if (!result.allowed)
        return textResult(
          { error: `Order changed while awaiting approval: ${result.reason}` },
          true,
        );
      menu = applyOrder(menu, requests);
      return textResult({
        status: "confirmed",
        room: context.room,
        lines: result.lines,
        total: result.total,
      });
    },
  );

  return server;
}

const guestId = process.env.GUEST_ID;
const room = process.env.GUEST_ROOM;
if (guestId && room) {
  void serveStdio(() => createHostelMcpServer({ guestId, room }));
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  throw new Error("MCP server requires trusted GUEST_ID and GUEST_ROOM environment values.");
}
