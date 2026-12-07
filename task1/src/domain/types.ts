export type BookingStatus = "booked" | "checked-in" | "checked-out";

export interface Booking {
  guestId: string;
  name: string;
  room: string;
  checkInDate: string;
  checkOutDate: string;
  status: BookingStatus;
}

export interface GuestContext {
  guestId: string;
  room: string;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  allergens: string[];
  stock: number;
}

export interface MealPeriod {
  meal: string;
  opens: string;
  closes: string;
}

export interface KitchenHours {
  timezone: string;
  periods: MealPeriod[];
}

export interface OrderRequest {
  itemId: string;
  quantity: number;
}

export interface ProposedOrderLine {
  itemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  allergens: string[];
  lineTotal: number;
}
