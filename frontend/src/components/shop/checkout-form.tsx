"use client";

import { CheckCircle2, MessageCircle, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Field, ErrorNote, Spinner, EmptyState } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/api";
import { cart, useCart } from "@/lib/cart-store";
import { cleanPhone, money } from "@/lib/format";
import type { CheckoutResult } from "@/lib/types";
import { useCartCheck } from "./cart-view";

const AREAS = ["Zindabazar", "Amberkhana", "Subid Bazar", "Upashahar", "Shahjalal Upashahar", "Mirabazar", "Tilagor", "Dargah Gate", "Akhalia", "Kumarpara", "Bondor Bazar", "Shibganj", "Ambarkhana", "Lakkatura"];

export function CheckoutForm() {
  const { user } = useAuth();
  const items = useCart();
  const { subtotal } = useCartCheck();
  const [form, setForm] = useState({ customer_name: user?.full_name ?? "", phone: user?.phone ?? "", address: "", area: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckoutResult | null>(null);
  // One key per attempt: a double click or a retry gets the same order back instead of a second one.
  const idem = useRef<string>("");
  useEffect(() => {
    idem.current = crypto.randomUUID();
  }, []);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (result) return <Placed result={result} />;

  if (items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        action={
          <Link href="/shop" className="btn btn-primary">
            <ShoppingBasket size={18} aria-hidden /> Browse products
          </Link>
        }
      />
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const phone = cleanPhone(form.phone);
    if (!phone) return setError("Enter a Bangladesh mobile number like 01712345678.");
    setBusy(true);
    setError("");
    try {
      const placed = await api<CheckoutResult>("/orders", {
        method: "POST",
        headers: { "Idempotency-Key": idem.current || crypto.randomUUID() },
        body: {
          items: items.map((i) => ({ product_id: i.id, quantity: i.qty })),
          customer_name: form.customer_name,
          phone,
          address: form.address,
          area: form.area,
          note: form.note || null,
        },
      });
      try {
        if (placed.whatsapp_url) sessionStorage.setItem(`ps.wa.${placed.order.id}`, placed.whatsapp_url);
      } catch {
        /* optional */
      }
      cart.clear();
      setResult(placed);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(
        err instanceof ApiError && (err.status === 409 || err.status === 422) && /stock|available|left/i.test(err.message)
          ? `${err.message} Please review your cart.`
          : errorMessage(err),
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start" noValidate>
      <div className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-xl font-extrabold text-aubergine-900">Delivery details</h2>
        <ErrorNote>{error}</ErrorNote>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="customer_name">
            <input id="customer_name" className="field" autoComplete="name" required minLength={2} maxLength={100} value={form.customer_name} onChange={set("customer_name")} />
          </Field>
          <Field label="Mobile number" htmlFor="phone" hint="We'll call or WhatsApp this number.">
            <input id="phone" className="field" type="tel" autoComplete="tel" inputMode="tel" required placeholder="01712345678" value={form.phone} onChange={set("phone")} />
          </Field>
        </div>
        <Field label="Area" htmlFor="area">
          <input id="area" className="field" list="areas" autoComplete="address-level2" required minLength={2} maxLength={80} placeholder="e.g. Zindabazar" value={form.area} onChange={set("area")} />
          <datalist id="areas">
            {AREAS.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <Field label="Full address" htmlFor="address" hint="House, road, landmark.">
          <textarea id="address" className="field" autoComplete="street-address" required minLength={5} maxLength={300} value={form.address} onChange={set("address")} />
        </Field>
        <Field label="Note (optional)" htmlFor="note">
          <textarea id="note" className="field" maxLength={300} placeholder="Delivery time, brand preference…" value={form.note} onChange={set("note")} />
        </Field>
      </div>

      <aside className="card space-y-4 p-5 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-xl font-extrabold text-aubergine-900">Your order</h2>
        <ul className="space-y-2 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                {i.qty} × {i.name}
              </span>
              <span className="shrink-0 font-bold">{money(Number(i.price) * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-baseline justify-between border-t border-cream-200 pt-4">
          <span className="font-bold">Total</span>
          <span className="text-2xl font-extrabold text-aubergine-900">{money(subtotal)}</span>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !form.customer_name || !form.phone || !form.address || !form.area}>
          {busy ? <Spinner /> : <MessageCircle size={18} aria-hidden />} Place order
        </button>
        <p className="text-xs text-ink-soft">
          Next you&apos;ll open WhatsApp with your order ready to send. We confirm the delivery details there. You pay in cash when it arrives.
        </p>
      </aside>
    </form>
  );
}

function Placed({ result }: { result: CheckoutResult }) {
  const { order, whatsapp_url } = result;
  return (
    <div className="card mx-auto max-w-xl space-y-5 p-6 text-center sm:p-10" role="status">
      <CheckCircle2 size={52} className="mx-auto text-success" aria-hidden />
      <div>
        <h2 className="text-2xl font-extrabold text-aubergine-900">Order placed</h2>
        <p className="mt-1 text-ink-soft">
          Your order number is <strong className="text-aubergine-900">{order.order_number}</strong> · {money(order.subtotal)} · Cash on Delivery
        </p>
      </div>
      {whatsapp_url ? (
        <>
          <p className="rounded-2xl bg-aubergine-100 p-4 text-sm text-aubergine-800">
            <strong>One last step:</strong> send your order to us on WhatsApp so we can confirm it and arrange delivery.
          </p>
          <a href={whatsapp_url} target="_blank" rel="noopener noreferrer" className="btn btn-accent w-full">
            <MessageCircle size={18} aria-hidden /> Send order on WhatsApp
          </a>
        </>
      ) : (
        <p className="rounded-2xl bg-aubergine-100 p-4 text-sm text-aubergine-800">We&apos;ll contact you on {order.phone} to confirm your order.</p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/orders/${order.id}`} className="btn btn-outline btn-sm">
          View order
        </Link>
        <Link href="/shop" className="btn btn-ghost btn-sm">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
