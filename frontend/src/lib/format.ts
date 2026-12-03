import type { Group, OrderStatus, PetType } from "./types";

/** "650.00" -> "৳650", "320.50" -> "৳320.50". Never uses floating point math for display of exact values. */
export function money(value: string | number): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "৳0";
  const whole = Number.isInteger(n);
  return "৳" + n.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}

/** Adds money values in paisa so 0.1 + 0.2 style errors can't appear on screen. */
export function addMoney(a: string, b: string): string {
  return ((Math.round(Number(a) * 100) + Math.round(Number(b) * 100)) / 100).toFixed(2);
}

export function mulMoney(price: string, qty: number): string {
  return ((Math.round(Number(price) * 100) * qty) / 100).toFixed(2);
}

export function discountPercent(price: string, compareAt: string | null): number | null {
  if (!compareAt) return null;
  const p = Number(price);
  const c = Number(compareAt);
  if (!(c > p) || p <= 0) return null;
  return Math.round(((c - p) / c) * 100);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export const GROUP_LABELS: Record<Group, string> = {
  food: "Pet Food",
  accessories: "Pet Accessories",
  hygiene: "Hygiene & Healthcare",
};

export const PET_LABELS: Record<PetType, string> = {
  cat: "Cats",
  dog: "Dogs",
  bird: "Birds",
  all: "All pets",
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** Only allow redirects back into this site, never to another origin ("//evil.com", "https://evil.com"). */
export function safeNext(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}

/** A Bangladesh mobile number in the format the API expects, or null while it is incomplete. */
export function cleanPhone(value: string): string | null {
  const m = value.replace(/[\s-]/g, "").match(/^(?:\+?88)?(01[3-9]\d{8})$/);
  return m ? m[1]! : null;
}
