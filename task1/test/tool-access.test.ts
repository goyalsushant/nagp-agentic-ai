import { describe, expect, it } from "vitest";
import {
  assertToolAllowed,
  filterToolsForSpecialist,
  SPECIALIST_MODEL_TOOLS,
  SPECIALIST_TOOL_ALLOWLIST,
} from "../src/mcp/tool-access.js";
import { requiresHumanApproval } from "../src/approval/policy.js";

const serverTools = Object.values(SPECIALIST_TOOL_ALLOWLIST)
  .flat()
  .map((name) => ({ name }));

describe("specialist tool isolation", () => {
  it("exposes only the Booking specialist's own tools", () => {
    const names = filterToolsForSpecialist("booking", serverTools).map((tool) => tool.name);
    expect(names).toEqual(SPECIALIST_TOOL_ALLOWLIST.booking);
    expect(names.some((name) => name.startsWith("kitchen_"))).toBe(false);
  });

  it("exposes only the Kitchen specialist's own tools", () => {
    const names = filterToolsForSpecialist("kitchen", serverTools).map((tool) => tool.name);
    expect(names).toEqual(SPECIALIST_TOOL_ALLOWLIST.kitchen);
    expect(names.some((name) => name.startsWith("booking_"))).toBe(false);
  });

  it("does not give commit tools to the model and rejects cross-specialist calls in code", () => {
    expect(SPECIALIST_MODEL_TOOLS.booking).not.toContain("booking_commit_action");
    expect(SPECIALIST_MODEL_TOOLS.kitchen).not.toContain("kitchen_commit_order");
    expect(() => assertToolAllowed("kitchen", "booking_get_my_booking")).toThrow(/cannot access/);
    expect(() => assertToolAllowed("booking", "kitchen_get_menu_and_status")).toThrow(
      /cannot access/,
    );
  });
});

describe("approval policy", () => {
  it("requires code-level approval for actions but not read-only tools", () => {
    expect(requiresHumanApproval("booking_get_my_booking")).toBe(false);
    expect(requiresHumanApproval("booking_request_action")).toBe(true);
    expect(requiresHumanApproval("kitchen_request_order")).toBe(true);
    expect(requiresHumanApproval("unregistered_tool")).toBe(false);
  });
});
