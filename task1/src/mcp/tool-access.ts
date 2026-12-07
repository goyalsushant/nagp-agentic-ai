export type Specialist = "booking" | "kitchen";

export const SPECIALIST_TOOL_ALLOWLIST: Record<Specialist, readonly string[]> = {
  booking: ["booking_get_my_booking", "booking_request_action", "booking_commit_action"],
  kitchen: ["kitchen_get_menu_and_status", "kitchen_request_order", "kitchen_commit_order"],
};

export const SPECIALIST_MODEL_TOOLS: Record<Specialist, readonly string[]> = {
  booking: ["booking_get_my_booking", "booking_request_action"],
  kitchen: ["kitchen_get_menu_and_status", "kitchen_request_order"],
};

export function assertToolAllowed(specialist: Specialist, toolName: string): void {
  if (!SPECIALIST_TOOL_ALLOWLIST[specialist].includes(toolName)) {
    throw new Error(`${specialist} specialist cannot access tool: ${toolName}`);
  }
}

export function filterToolsForSpecialist<T extends { name: string }>(
  specialist: Specialist,
  tools: T[],
): T[] {
  const allowed = new Set(SPECIALIST_TOOL_ALLOWLIST[specialist]);
  return tools.filter((candidate) => allowed.has(candidate.name));
}
