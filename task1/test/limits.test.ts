import { describe, expect, it } from "vitest";
import { RequestLimits } from "../src/limits.js";

describe("per-request model and tool budgets", () => {
  it("caps model calls per agent and each tool independently", () => {
    const limits = new RequestLimits(2, 1, 1);
    expect(limits.hasModelCapacity("orchestrator")).toBe(true);
    limits.consumeModelCall("orchestrator");
    limits.consumeModelCall("orchestrator");
    expect(limits.hasModelCapacity("orchestrator")).toBe(false);
    expect(() => limits.consumeModelCall("orchestrator")).toThrow(/Model-call limit reached/);
    limits.consumeToolCall("booking_get_my_booking");
    expect(() => limits.consumeToolCall("booking_get_my_booking")).toThrow(
      /Tool-call limit reached/,
    );
  });

  it("caps specialist invocations separately", () => {
    const limits = new RequestLimits();
    limits.consumeSpecialistCall("booking");
    expect(() => limits.consumeSpecialistCall("booking")).toThrow(/Specialist-call limit reached/);
    expect(() => limits.consumeSpecialistCall("kitchen")).not.toThrow();
  });
});
