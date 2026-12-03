"use client";

import { Minus, Plus, ShoppingBasket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProductImage } from "@/components/product-image";
import { useToast } from "@/components/toast";
import { EmptyState, ErrorNote } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cart, useCart } from "@/lib/cart-store";
import { addMoney, mulMoney, money } from "@/lib/format";
import type { CartValidation } from "@/lib/types";

/** Asks the server what each line really costs and how many are left, then fixes the local cart to match. */
export function useCartCheck() {
  const items = useCart();
  const { show } = useToast();
  const [data, setData] = useState<CartValidation | null>(null);
  const [error, setError] = useState("");
  const signature = useMemo(() => items.map((i) => `${i.id}:${i.qty}`).join(","), [items]);
  const latest = useRef(0);

  useEffect(() => {
    if (!signature) return;
    const ticket = ++latest.current;
    const timer = setTimeout(async () => {
      try {
        const result = await api<CartValidation>("/cart/validate", {
          method: "POST",
          body: { items: items.map((i) => ({ product_id: i.id, quantity: i.qty })) },
        });
        if (ticket !== latest.current) return;
        setError("");
        setData(result);
        const gone = result.lines.filter((l) => l.status === "unavailable" || l.status === "out_of_stock");
        const changed = result.lines.filter((l) => {
          const mine = items.find((i) => i.id === l.product_id);
          return mine && l.status !== "unavailable" && l.status !== "out_of_stock" && (mine.price !== l.unit_price || mine.stock !== l.stock || mine.qty !== l.quantity);
        });
        if (gone.length || changed.length) {
          cart.sync(
            changed.map((l) => ({ id: l.product_id, price: l.unit_price, stock: l.stock, qty: l.quantity })),
            gone.map((l) => l.product_id),
          );
          if (gone.length) show(`No longer available: ${gone.map((l) => l.name).join(", ")}`, "error");
          else show("We updated your cart to match current prices and stock.");
        }
      } catch (err) {
        if (ticket === latest.current) setError(errorMessage(err));
      }
    }, 250);
    return () => clearTimeout(timer);
    // `items` is represented by `signature`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const subtotal = items.reduce((sum, i) => addMoney(sum, mulMoney(i.price, i.qty)), "0.00");
  return { items, data: items.length ? data : null, error, subtotal: data && data.ok && items.length ? data.subtotal : subtotal };
}

export function CartView() {
  const { items, error, subtotal } = useCartCheck();

  if (items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        text="Add some food, toys or care supplies and they'll show up here."
        action={
          <Link href="/shop" className="btn btn-primary">
            <ShoppingBasket size={18} aria-hidden /> Browse products
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
      <div className="space-y-4">
        <ErrorNote>{error}</ErrorNote>
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="card flex gap-4 p-3 sm:p-4">
              <Link href={`/product/${item.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-cream-100 sm:size-28">
                <ProductImage src={item.image} alt="" pet={item.pet} sizes="112px" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/product/${item.slug}`} className="line-clamp-2 font-extrabold text-aubergine-900 hover:underline">
                      {item.name}
                    </Link>
                    <p className="text-sm text-ink-soft">{money(item.price)} each</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-icon -mr-1 -mt-1 text-ink-soft" onClick={() => cart.remove(item.id)} aria-label={`Remove ${item.name}`}>
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center rounded-full border-[1.5px] border-aubergine-800 bg-white" role="group" aria-label={`Quantity of ${item.name}`}>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={() => (item.qty <= 1 ? cart.remove(item.id) : cart.setQty(item.id, item.qty - 1))} aria-label="Decrease quantity">
                      <Minus size={16} />
                    </button>
                    <output className="w-9 text-center font-extrabold" aria-live="polite">
                      {item.qty}
                    </output>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={() => cart.setQty(item.id, item.qty + 1)} disabled={item.qty >= item.stock} aria-label="Increase quantity">
                      <Plus size={16} />
                    </button>
                  </div>
                  <p className="text-lg font-extrabold text-aubergine-900">{money(mulMoney(item.price, item.qty))}</p>
                </div>
                {item.qty >= item.stock ? <p className="text-xs font-bold text-warn">That&apos;s all we have in stock.</p> : null}
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-ghost btn-sm text-ink-soft" onClick={() => cart.clear()}>
          Clear cart
        </button>
      </div>

      <aside className="card space-y-4 p-5 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-xl font-extrabold text-aubergine-900">Order summary</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Subtotal</dt>
            <dd className="font-bold">{money(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Delivery</dt>
            <dd className="font-bold">Confirmed on WhatsApp</dd>
          </div>
        </dl>
        <div className="flex items-baseline justify-between border-t border-cream-200 pt-4">
          <span className="font-bold">Total</span>
          <span className="text-2xl font-extrabold text-aubergine-900">{money(subtotal)}</span>
        </div>
        <Link href="/checkout" className="btn btn-primary w-full">
          Checkout
        </Link>
        <p className="text-xs text-ink-soft">Pay with Cash on Delivery. Prices and stock are checked again when you place the order.</p>
      </aside>
    </div>
  );
}
