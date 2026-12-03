"use client";

import { useSyncExternalStore } from "react";
import type { PetType } from "./types";

/**
 * The cart lives in the browser (localStorage). It only remembers what to show; the server re-checks prices and
 * stock for every cart view and again at checkout, so nothing stored here is ever trusted.
 */
export interface CartItem {
  id: string;
  slug: string;
  name: string;
  price: string;
  image: string | null;
  pet: PetType;
  stock: number;
  qty: number;
}

const KEY = "petshop.cart.v1";
const MAX_QTY = 99;
const EMPTY: CartItem[] = [];
let items: CartItem[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

export function clampQty(qty: number, stock: number): number {
  return Math.max(1, Math.min(MAX_QTY, Math.floor(qty) || 1, Math.max(1, stock)));
}

export function parseStored(raw: string | null): CartItem[] {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return EMPTY;
    const seen = new Set<string>();
    const out: CartItem[] = [];
    for (const row of data.slice(0, 50)) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      if (typeof r.id !== "string" || seen.has(r.id) || typeof r.name !== "string" || typeof r.slug !== "string") continue;
      const qty = Number(r.qty);
      if (!Number.isInteger(qty) || qty < 1) continue;
      seen.add(r.id);
      out.push({
        id: r.id,
        slug: r.slug,
        name: r.name.slice(0, 120),
        price: String(r.price ?? "0"),
        image: typeof r.image === "string" ? r.image : null,
        pet: (["cat", "dog", "bird", "all"].includes(String(r.pet)) ? r.pet : "all") as PetType,
        stock: Math.max(0, Number(r.stock) || 0),
        qty: Math.min(MAX_QTY, qty),
      });
    }
    return out;
  } catch {
    return EMPTY;
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    items = parseStored(window.localStorage.getItem(KEY));
  } catch {
    items = EMPTY;
  }
}

function commit(next: CartItem[]) {
  items = next.length ? next : EMPTY;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* private mode: the cart still works until the tab closes */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      items = parseStored(e.newValue);
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getSnapshot = () => {
  load();
  return items;
};
const getServerSnapshot = () => EMPTY;

export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useCartCount(): number {
  return useCart().reduce((sum, item) => sum + item.qty, 0);
}

export const cart = {
  add(item: Omit<CartItem, "qty">, qty = 1) {
    load();
    const existing = items.find((i) => i.id === item.id);
    if (existing) {
      commit(items.map((i) => (i.id === item.id ? { ...i, ...item, qty: clampQty(i.qty + qty, item.stock) } : i)));
    } else {
      commit([...items, { ...item, qty: clampQty(qty, item.stock) }]);
    }
  },
  setQty(id: string, qty: number) {
    load();
    commit(items.map((i) => (i.id === id ? { ...i, qty: clampQty(qty, i.stock) } : i)));
  },
  /** Applies what the server says is really available (price, stock, quantity). */
  sync(updates: { id: string; price: string; stock: number; qty: number }[], removeIds: string[]) {
    load();
    const byId = new Map(updates.map((u) => [u.id, u]));
    commit(
      items
        .filter((i) => !removeIds.includes(i.id))
        .map((i) => {
          const u = byId.get(i.id);
          return u ? { ...i, price: u.price, stock: u.stock, qty: Math.max(1, u.qty) } : i;
        }),
    );
  },
  remove(id: string) {
    load();
    commit(items.filter((i) => i.id !== id));
  },
  clear() {
    commit([]);
  },
};
