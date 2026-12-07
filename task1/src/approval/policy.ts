export const APPROVAL_POLICY = {
  booking_get_my_booking: false,
  booking_request_action: true,
  booking_commit_action: true,
  kitchen_get_menu_and_status: false,
  kitchen_request_order: true,
  kitchen_commit_order: true,
} as const;

export type ApprovalToolName = keyof typeof APPROVAL_POLICY;

export function requiresHumanApproval(toolName: string): boolean {
  return toolName in APPROVAL_POLICY ? APPROVAL_POLICY[toolName as ApprovalToolName] : false;
}
