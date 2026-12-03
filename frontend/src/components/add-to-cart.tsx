"use client";

import { Check, Minus, Plus, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cart, clampQty, useCart } from "@/lib/cart-store";
import type { Product } from "@/lib/types";
import { useToast } from "./toast";

function toItem(p: Product) {
  return { id: p.id, slug: p.slug, name: p.name, price: p.price, image: p.image_url, pet: p.pet_type, stock: p.stock };
}

/** Compact button for product cards. */
export function QuickAdd({ product }: { product: Product }) {
  const { show } = useToast();
  const [done, setDone] = useState(false);
  if (!product.in_stock) {
    return (
      <span className="badge bg-aubergine-100 text-aubergine-700" aria-label="Out of stock">
        Out of stock
      </span>
    );
  }
  return (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={() => {
        cart.add(toItem(product), 1);
        show(`${product.name} added to your cart`);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      aria-label={`Add ${product.name} to cart`}
    >
      {done ? <Check size={16} aria-hidden /> : <ShoppingBasket size={16} aria-hidden />}
      {done ? "Added" : "Add"}
    </button>
  );
}

/** Quantity picker and add button for the product page. */
export function AddToCart({ product }: { product: Product }) {
  const { show } = useToast();
  const items = useCart();
  const inCart = items.find((i) => i.id === product.id)?.qty ?? 0;
  const [qty, setQty] = useState(1);
  const room = Math.max(0, product.stock - inCart);

  if (!product.in_stock) {
    return <p className="badge bg-aubergine-100 px-4 py-2 text-sm text-aubergine-700">Currently out of stock</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-full border-[1.5px] border-aubergine-800 bg-white" role="group" aria-label="Quantity">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setQty((q) => clampQty(q - 1, product.stock))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
          >
            <Minus size={16} />
          </button>
          <output className="w-10 text-center font-extrabold" aria-live="polite">
            {qty}
          </output>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setQty((q) => clampQty(q + 1, Math.max(1, room)))}
            disabled={qty >= room}
            aria-label="Increase quantity"
          >
            <Plus size={16} />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={room === 0}
          onClick={() => {
            cart.add(toItem(product), qty);
            show(`${qty} × ${product.name} added to your cart`);
            setQty(1);
          }}
        >
          <ShoppingBasket size={18} aria-hidden />
          Add to cart
        </button>
      </div>
      {inCart > 0 ? (
        <p className="text-sm text-ink-soft">
          {inCart} in your cart.{" "}
          <Link className="font-bold text-cyan-700 underline underline-offset-2" href="/cart">
            View cart
          </Link>
        </p>
      ) : null}
      {product.stock <= 5 ? <p className="text-sm font-bold text-warn">Only {product.stock} left</p> : null}
    </div>
  );
}
