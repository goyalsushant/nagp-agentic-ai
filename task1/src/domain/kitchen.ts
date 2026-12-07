import type { KitchenHours, MenuItem, OrderRequest, ProposedOrderLine } from "./types.js";

export type OrderProposalResult =
  | { allowed: true; lines: ProposedOrderLine[]; total: number }
  | {
      allowed: false;
      reason: "kitchen-closed" | "unknown-item" | "out-of-stock" | "invalid-quantity";
    };

function isValidClockTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function getOpenMealPeriods(hours: KitchenHours, localTime: string): string[] {
  if (!isValidClockTime(localTime)) return [];
  return hours.periods
    .filter((period) => {
      if (!isValidClockTime(period.opens) || !isValidClockTime(period.closes)) return false;
      return period.opens <= period.closes
        ? localTime >= period.opens && localTime < period.closes
        : localTime >= period.opens || localTime < period.closes;
    })
    .map((period) => period.meal);
}

export function proposeOrder(
  menu: MenuItem[],
  requests: OrderRequest[],
  hours: KitchenHours,
  localTime: string,
): OrderProposalResult {
  if (getOpenMealPeriods(hours, localTime).length === 0) {
    return { allowed: false, reason: "kitchen-closed" };
  }
  if (requests.length === 0) return { allowed: false, reason: "invalid-quantity" };

  const lines: ProposedOrderLine[] = [];
  for (const request of requests) {
    if (!Number.isInteger(request.quantity) || request.quantity <= 0) {
      return { allowed: false, reason: "invalid-quantity" };
    }
    const item = menu.find((candidate) => candidate.id === request.itemId);
    if (!item) return { allowed: false, reason: "unknown-item" };
    if (item.stock < request.quantity) return { allowed: false, reason: "out-of-stock" };
    lines.push({
      itemId: item.id,
      name: item.name,
      quantity: request.quantity,
      unitPrice: item.price,
      allergens: item.allergens,
      lineTotal: Number((item.price * request.quantity).toFixed(2)),
    });
  }

  const total = Number(lines.reduce((sum, line) => sum + line.lineTotal, 0).toFixed(2));
  return { allowed: true, lines, total };
}

export function applyOrder(menu: MenuItem[], requests: OrderRequest[]): MenuItem[] {
  const updated = menu.map((item) => ({ ...item }));
  for (const request of requests) {
    const item = updated.find((candidate) => candidate.id === request.itemId);
    if (
      !item ||
      !Number.isInteger(request.quantity) ||
      request.quantity <= 0 ||
      item.stock < request.quantity
    ) {
      throw new Error("Order can no longer be fulfilled from current stock.");
    }
    item.stock -= request.quantity;
  }
  return updated;
}
