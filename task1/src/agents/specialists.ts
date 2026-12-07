import type { Client } from "@modelcontextprotocol/client";
import * as z from "zod/v4";
import { callSpecialistTool, connectSpecialistClient } from "../mcp/clients.js";
import type { Specialist } from "../mcp/tool-access.js";
import type { GuestContext } from "../domain/types.js";
import type { RequestLimits } from "../limits.js";
import { hasConfiguredModel, invokeStructured } from "./model.js";

const bookingDecisionSchema = z.object({
  intent: z.enum(["lookup", "action", "clarify"]),
  action: z.enum(["check-in", "check-out"]).nullable(),
  clarification: z.string(),
});

const kitchenDecisionSchema = z.object({
  intent: z.enum(["menu_status", "order", "clarify"]),
  items: z.array(z.object({ itemId: z.string(), quantity: z.number().int().positive() })),
  clarification: z.string(),
});

export interface SpecialistResult {
  text: string;
  proposal?: {
    specialist: Specialist;
    proposalId: string;
    toolName: "booking_commit_action" | "kitchen_commit_order";
    detail: string;
  };
}

function parseToolResult(
  result: Awaited<ReturnType<typeof callSpecialistTool>>,
): Record<string, unknown> {
  const textBlock = result.content.find((block) => block.type === "text");
  if (!textBlock) throw new Error("MCP tool returned no text result.");
  const parsed = JSON.parse(textBlock.text) as Record<string, unknown>;
  if (result.isError || parsed.error) throw new Error(String(parsed.error ?? "MCP tool failed."));
  return parsed;
}

function formatScheduledTime(value: string): string {
  return value.replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

function requestedCheckoutTime(instruction: string, now: Date): string | undefined {
  const match = instruction.match(
    /\b(today|tomorrow)\s+at\s+(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i,
  );
  if (!match) return undefined;
  const day = match[1]?.toLowerCase();
  const hour = Number(match[2]);
  const minute = Number(match[3] ?? "0");
  const meridiem = match[4]?.toLowerCase();
  if (!day || !meridiem || hour < 1 || hour > 12) return undefined;
  const scheduled = new Date(now);
  if (day === "tomorrow") scheduled.setUTCDate(scheduled.getUTCDate() + 1);
  const hour24 = (hour % 12) + (meridiem === "pm" ? 12 : 0);
  scheduled.setUTCHours(hour24, minute, 0, 0);
  return scheduled.toISOString();
}

function formatBooking(booking: Record<string, unknown>, scheduledCheckOutAt?: string): string {
  const scheduled = scheduledCheckOutAt
    ? ` Checkout is scheduled for ${formatScheduledTime(scheduledCheckOutAt)}.`
    : "";
  return `Your booking is in room ${booking.room}, from ${booking.checkInDate} to ${booking.checkOutDate}. Status: ${booking.status}.${scheduled}`;
}

function parseOrderItems(instruction: string): Array<{ itemId: string; quantity: number }> {
  const text = instruction.toLowerCase();
  const items: Array<{ itemId: string; quantity: number }> = [];
  const patterns = [
    { pattern: /\b(?:veg(?:etable)?\s+)?sandwich\b/, itemId: "veg-sandwich" },
    { pattern: /\bcoffee\b/, itemId: "coffee" },
    { pattern: /\bmasala\s+tea\b/, itemId: "masala-tea" },
    { pattern: /\bpeanut\s+noodles\b/, itemId: "peanut-noodles" },
    { pattern: /\bfruit\s+bowl\b/, itemId: "fruit-bowl" },
    { pattern: /\bvegan\s+wrap\b/, itemId: "vegan-wrap" },
    { pattern: /\bpancakes\b/, itemId: "pancakes" },
  ];
  for (const { pattern, itemId } of patterns) {
    if (pattern.test(text)) items.push({ itemId, quantity: 1 });
  }
  return items;
}

export class SpecialistTools {
  private readonly clients = new Map<Specialist, Client>();

  constructor(
    private readonly context: GuestContext,
    private readonly serverEnv: NodeJS.ProcessEnv = {},
  ) {}

  private async client(specialist: Specialist): Promise<Client> {
    let client = this.clients.get(specialist);
    if (!client) {
      client = await connectSpecialistClient(specialist, this.context, this.serverEnv);
      this.clients.set(specialist, client);
    }
    return client;
  }

  private async call(
    specialist: Specialist,
    toolName: string,
    args: Record<string, unknown>,
    limits: RequestLimits,
  ): Promise<Record<string, unknown>> {
    limits.consumeToolCall(toolName);
    const client = await this.client(specialist);
    return parseToolResult(await callSpecialistTool(client, specialist, toolName, args));
  }

  async booking(instruction: string, limits: RequestLimits): Promise<SpecialistResult> {
    limits.consumeSpecialistCall("booking");
    const requestedRoom = instruction.match(/\broom\s+(\d{3})\b/i)?.[1];
    if (requestedRoom && requestedRoom !== this.context.room) {
      return { text: "I can only access the booking attached to your logged-in session." };
    }

    const fallbackAction =
      /\bcheck\s+me\s+out\b|\bplease\s+check\s+out\b|\bI(?:'d| would| want to)\s+check\s+out\b/i.test(
        instruction,
      )
        ? "check-out"
        : /\bcheck\s+me\s+in\b|\bplease\s+check\s+in\b|\bI(?:'d| would| want to)\s+check\s+in\b/i.test(
              instruction,
            )
          ? "check-in"
          : undefined;
    const decision = hasConfiguredModel()
      ? await invokeStructured(
          bookingDecisionSchema,
          `You are the Booking specialist. You have no conversation history; use only the complete delegated instruction. The authenticated context is guest ${this.context.guestId} in room ${this.context.room}; never choose identity or room from text. Decide whether this is a booking lookup, an explicit action request, or needs clarification. Mentioning a checkout time is not itself a request to check the guest out. Never claim an action occurred; approval and commit are handled by the application.`,
          instruction,
          "booking",
          limits,
        )
      : {
          intent: fallbackAction ? ("action" as const) : ("lookup" as const),
          action: fallbackAction ?? null,
          clarification: "Would you like to check in or check out?",
        };
    if (decision.intent === "clarify") return { text: decision.clarification };
    if (decision.intent === "action" && decision.action) {
      const requestedFor =
        decision.action === "check-out"
          ? requestedCheckoutTime(
              instruction,
              this.serverEnv.SIMULATED_NOW ? new Date(this.serverEnv.SIMULATED_NOW) : new Date(),
            )
          : undefined;
      const proposal = await this.call(
        "booking",
        "booking_request_action",
        {
          action: decision.action,
          ...(requestedFor ? { requestedFor } : {}),
        },
        limits,
      );
      const bookingName = String(proposal.guestName ?? "the guest");
      const status = String(proposal.proposedStatus ?? "updated");
      const scheduleText =
        typeof proposal.requestedFor === "string"
          ? ` requested for ${formatScheduledTime(proposal.requestedFor)}`
          : "";
      const statusText =
        typeof proposal.requestedFor === "string" && decision.action === "check-out"
          ? "The booking remains checked-in until then."
          : `The status would become ${status}.`;
      return {
        text: `Proposed ${decision.action} for ${bookingName}, room ${proposal.room}${scheduleText}. ${statusText}`,
        proposal: {
          specialist: "booking",
          proposalId: String(proposal.proposalId),
          toolName: "booking_commit_action",
          detail: `Approve ${decision.action} for room ${proposal.room}${scheduleText}? ${statusText}`,
        },
      };
    }

    const result = await this.call("booking", "booking_get_my_booking", {}, limits);
    const booking = result.booking as Record<string, unknown> | undefined;
    if (!booking) return { text: "I couldn't find a booking for your logged-in session." };
    return {
      text: formatBooking(
        booking,
        typeof result.scheduledCheckOutAt === "string" ? result.scheduledCheckOutAt : undefined,
      ),
    };
  }

  async kitchen(instruction: string, limits: RequestLimits): Promise<SpecialistResult> {
    limits.consumeSpecialistCall("kitchen");
    const fallbackItems = parseOrderItems(instruction);
    const fallbackOrder =
      /\border\b|\bget me\b|\bbring me\b/i.test(instruction) && fallbackItems.length > 0;
    const decision = hasConfiguredModel()
      ? await invokeStructured(
          kitchenDecisionSchema,
          `You are the Kitchen specialist. You have no conversation history; use only the complete delegated instruction. The authenticated destination is room ${this.context.room}; never accept a room from text. Use only menu item IDs available through your MCP tools. A request to prepare breakfast without specific items is unclear: ask which items, do not guess. Menu/status questions should not create an order. Orders are only proposals; approval and commit are handled by the application.`,
          instruction,
          "kitchen",
          limits,
        )
      : {
          intent: fallbackOrder
            ? ("order" as const)
            : /\border\b/i.test(instruction)
              ? ("clarify" as const)
              : ("menu_status" as const),
          items: fallbackItems,
          clarification: "What would you like to order? Please specify menu items and quantities.",
        };
    if (decision.intent === "clarify") return { text: decision.clarification };
    const items = decision.items;
    const requestsOrder = decision.intent === "order" && items.length > 0;
    if (decision.intent === "order" && !items.length) {
      return {
        text:
          decision.clarification ||
          "What would you like to order? Please specify menu items and quantities.",
      };
    }
    if (requestsOrder) {
      const proposal = await this.call("kitchen", "kitchen_request_order", { items }, limits);
      const lines = Array.isArray(proposal.lines)
        ? (proposal.lines as Array<Record<string, unknown>>)
        : [];
      const detail = lines.map((line) => `${line.quantity} x ${line.name}`).join(", ");
      const allergens = [
        ...new Set(
          lines.flatMap((line) =>
            Array.isArray(line.allergens) ? (line.allergens as string[]) : [],
          ),
        ),
      ];
      const allergenText = allergens.length ? ` Allergen notice: ${allergens.join(", ")}.` : "";
      return {
        text: `Proposed order for room ${proposal.room}: ${detail}. Total: $${proposal.total}.${allergenText}`,
        proposal: {
          specialist: "kitchen",
          proposalId: String(proposal.proposalId),
          toolName: "kitchen_commit_order",
          detail: `Approve order for room ${proposal.room}: ${detail}, total $${proposal.total}?`,
        },
      };
    }

    const result = await this.call("kitchen", "kitchen_get_menu_and_status", {}, limits);
    const openMeals = Array.isArray(result.openMeals) ? (result.openMeals as string[]) : [];
    const periods = Array.isArray(result.hours)
      ? (result.hours as Array<Record<string, unknown>>)
      : [];
    const menu = Array.isArray(result.menu) ? (result.menu as Array<Record<string, unknown>>) : [];
    const menuText = menu
      .map((item) => {
        const allergens = Array.isArray(item.allergens) ? (item.allergens as string[]) : [];
        const allergenText = allergens.length
          ? `; allergens: ${allergens.join(", ")}`
          : "; no listed allergens";
        return `${item.name} ($${item.price}, stock ${item.stock}${allergenText})`;
      })
      .join("; ");
    const kitchenText = openMeals.length ? `Open for ${openMeals.join(", ")}` : "Closed now";
    const breakfastIntent = /\bbreakfast\b/i.test(instruction) && !items.length;
    const breakfastPeriod = periods.find((period) => period.meal === "breakfast");
    const breakfastText =
      breakfastIntent && breakfastPeriod
        ? ` Breakfast service starts at ${breakfastPeriod.opens}.`
        : "";
    return {
      text: `${kitchenText}.${breakfastText} Menu: ${menuText}.${breakfastIntent ? " What would you like to order? I haven't placed anything." : ""}`,
    };
  }

  async commit(
    proposal: SpecialistResult["proposal"],
    approved: boolean,
    limits: RequestLimits,
  ): Promise<string> {
    if (!proposal) return "No pending action.";
    limits.consumeToolCall(proposal.toolName);
    const client = await this.client(proposal.specialist);
    const result = await callSpecialistTool(client, proposal.specialist, proposal.toolName, {
      proposalId: proposal.proposalId,
      approved,
    });
    const payload = parseToolResult(result);
    if (payload.status === "rejected") return "Your request was rejected. No change was made.";
    if (payload.status === "scheduled") {
      return `Confirmed. Your checkout is scheduled for ${formatScheduledTime(String(payload.scheduledFor))}; your booking remains checked-in until then.`;
    }
    if (payload.status === "confirmed") {
      return proposal.specialist === "booking"
        ? `Confirmed. Your booking status is now ${(payload.booking as Record<string, unknown>).status}.`
        : `Confirmed. Your order has been placed for room ${payload.room}.`;
    }
    return String(payload.error ?? "The specialist did not confirm the action.");
  }

  async close(): Promise<void> {
    await Promise.all([...this.clients.values()].map((client) => client.close()));
    this.clients.clear();
  }
}
