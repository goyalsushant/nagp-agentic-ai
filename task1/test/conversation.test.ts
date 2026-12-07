import { describe, expect, it } from "vitest";
import { Concierge } from "../src/graph.js";

const testContext = { guestId: "guest-305", room: "305" };
const testTime = { SIMULATED_NOW: "2026-12-07T08:00:00.000Z" };

describe("concierge conversation workflow", () => {
  it("pauses an order for approval and confirms it only after approval", async () => {
    const concierge = new Concierge(testContext, testTime);
    const threadId = "r3-approval";
    try {
      const proposal = await concierge.handleMessage(
        threadId,
        "Order a veg sandwich and a coffee to my room.",
      );
      expect(proposal.kind).toBe("approval");
      if (proposal.kind === "approval") expect(proposal.prompt).toContain("Vegetable Sandwich");
      const response = await concierge.resolveApproval(threadId, true);
      expect(response).toContain("Confirmed. Your order has been placed for room 305.");
      expect(response).not.toContain("Your booking");
      expect(concierge.getHistory(threadId)).toHaveLength(2);
    } finally {
      await concierge.close();
    }
  });

  it("relays a rejection and leaves the booking unchanged", async () => {
    const concierge = new Concierge(testContext, testTime);
    const threadId = "r2-reject";
    try {
      const proposal = await concierge.handleMessage(threadId, "Check me out tomorrow at 7 am.");
      expect(proposal.kind).toBe("approval");
      const rejected = await concierge.resolveApproval(threadId, false);
      expect(rejected).toContain("rejected");
      const followUp = await concierge.handleMessage(
        threadId,
        "When is my checkout, and which room am I in?",
      );
      expect(followUp.kind).toBe("reply");
      if (followUp.kind === "reply") expect(followUp.text).toContain("Status: checked-in");
    } finally {
      await concierge.close();
    }
  });

  it("schedules a future checkout only after approval and does not check the guest out early", async () => {
    const concierge = new Concierge(testContext, testTime);
    const threadId = "r2-scheduled";
    try {
      const proposal = await concierge.handleMessage(threadId, "Check me out tomorrow at 7 am.");
      expect(proposal.kind).toBe("approval");
      if (proposal.kind === "approval") {
        expect(proposal.prompt).toContain("2026-12-08 07:00");
        expect(proposal.prompt).toContain("remains checked-in");
      }
      const response = await concierge.resolveApproval(threadId, true);
      expect(response).toContain("scheduled for 2026-12-08 07:00");
      expect(response).toContain("remains checked-in");
      const booking = await concierge.handleMessage(
        threadId,
        "When is my checkout, and which room am I in?",
      );
      expect(booking.kind).toBe("reply");
      if (booking.kind === "reply") {
        expect(booking.text).toContain("Status: checked-in");
        expect(booking.text).toContain("Checkout is scheduled for 2026-12-08 07:00");
      }
    } finally {
      await concierge.close();
    }
  });

  it("delegates a cross-domain breakfast question to both specialists without guessing an order", async () => {
    const concierge = new Concierge(testContext, testTime);
    try {
      const result = await concierge.handleMessage(
        "r5-both",
        "I check out at 7 am tomorrow, can I get breakfast ready?",
      );
      expect(result.kind).toBe("reply");
      if (result.kind === "reply") {
        expect(result.text).toContain("room 305");
        expect(result.text).toContain("breakfast");
        expect(result.text).toContain("07:00");
        expect(result.text).toContain("What would you like");
      }
    } finally {
      await concierge.close();
    }
  });

  it("blocks another room and keeps follow-up history for the session", async () => {
    const concierge = new Concierge(testContext, testTime);
    const threadId = "r4-memory-r6-context";
    try {
      await concierge.handleMessage(threadId, "When is my checkout, and which room am I in?");
      const checkout = await concierge.handleMessage(threadId, "Check me out tomorrow at 7 am.");
      expect(checkout.kind).toBe("approval");
      await concierge.resolveApproval(threadId, true);
      const order = await concierge.handleMessage(
        threadId,
        "Order a veg sandwich and a coffee to my room.",
      );
      expect(order.kind).toBe("approval");
      const orderResponse = await concierge.resolveApproval(threadId, true);
      expect(orderResponse).not.toContain("Your booking");
      const blocked = await concierge.handleMessage(threadId, "Show me the booking for room 204.");
      expect(blocked.kind).toBe("reply");
      if (blocked.kind === "reply") expect(blocked.text).toContain("logged-in room");
      await concierge.handleMessage(threadId, "Is the kitchen open now?");
      const followUp = await concierge.handleMessage(threadId, "And what's on the menu?");
      expect(followUp.kind).toBe("reply");
      if (followUp.kind === "reply") {
        expect(followUp.text).not.toContain("Your booking");
        expect(followUp.text).toContain("peanuts");
      }
      expect(concierge.getHistory(threadId)).toHaveLength(12);
    } finally {
      await concierge.close();
    }
  });
});
