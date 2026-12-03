"use client";

import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { NEXT_STATUS, STATUS_ACTION, useFetch, whatsappLink } from "@/lib/admin";
import { formatDateTime, money, mulMoney, STATUS_LABELS } from "@/lib/format";
import type { AdminOrder, OrderStatus } from "@/lib/types";
import { ListSkeleton, LoadError } from "./load-state";
import { ConfirmDialog } from "./modal";
import { StatusBadge } from "./status-badge";

export function OrderDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useFetch<AdminOrder>(`/admin/orders/${id}`);
  const [updated, setUpdated] = useState<AdminOrder | null>(null);
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { show } = useToast();
  const order = updated ?? data;

  async function move(next: OrderStatus) {
    setBusy(next);
    try {
      setUpdated(await api<AdminOrder>(`/admin/orders/${id}/status`, { method: "PATCH", body: { status: next } }));
      show(`Order marked ${STATUS_LABELS[next].toLowerCase()}`);
      setConfirmCancel(false);
    } catch (e) {
      show(errorMessage(e), "error");
      reload(); // somebody else may have changed it; show what's true now
      setUpdated(null);
      setConfirmCancel(false);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Link href="/admin/orders" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-cyan-700">
        <ArrowLeft size={16} aria-hidden /> All orders
      </Link>
      {error && !order ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !order ? <ListSkeleton rows={3} /> : null}
      {order ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-aubergine-900">{order.order_number}</h1>
              <p className="text-ink-soft">Placed {formatDateTime(order.created_at)}</p>
            </div>
            <StatusBadge status={order.status} />
          </div>

          <section className="card p-5 sm:p-6" aria-labelledby="move-title">
            <h2 id="move-title" className="mb-3 text-lg font-extrabold text-aubergine-900">Next step</h2>
            {NEXT_STATUS[order.status].length === 0 ? (
              <p className="text-ink-soft">This order is {STATUS_LABELS[order.status].toLowerCase()}, so there’s nothing more to do.</p>
            ) : (
              <div className="flex flex-wrap gap-2" aria-live="polite">
                {NEXT_STATUS[order.status].map((next) =>
                  next === "CANCELLED" ? (
                    <button key={next} type="button" className="btn btn-danger" disabled={busy !== null} onClick={() => setConfirmCancel(true)}>
                      {STATUS_ACTION[next]}
                    </button>
                  ) : (
                    <button key={next} type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void move(next)}>
                      {busy === next ? <Spinner size={16} /> : null}
                      {STATUS_ACTION[next]}
                    </button>
                  ),
                )}
              </div>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <section className="card p-5 sm:p-6" aria-labelledby="items-title">
              <h2 id="items-title" className="mb-3 text-lg font-extrabold text-aubergine-900">Items</h2>
              <ul className="divide-y divide-cream-200">
                {order.items.map((item, i) => (
                  <li key={`${item.product_id ?? "gone"}-${i}`} className="flex items-start justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-bold">{item.product_name}</span>
                      <span className="block text-sm text-ink-soft">{money(item.unit_price)} × {item.quantity}</span>
                    </span>
                    <span className="shrink-0 font-extrabold">{money(mulMoney(item.unit_price, item.quantity))}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-center justify-between border-t border-cream-200 pt-3 text-lg">
                <span className="font-bold">Total (Cash on Delivery)</span>
                <span className="font-extrabold text-aubergine-900">{money(order.subtotal)}</span>
              </p>
            </section>

            <section className="card space-y-3 p-5 sm:p-6" aria-labelledby="cust-title">
              <h2 id="cust-title" className="text-lg font-extrabold text-aubergine-900">Customer</h2>
              <p className="font-bold">{order.customer_name}</p>
              <p className="text-sm text-ink-soft">{order.customer_email}</p>
              <p className="text-sm">
                {order.address}, {order.area}
              </p>
              {order.note ? (
                <p className="rounded-2xl bg-cream-100 px-4 py-3 text-sm">
                  <span className="font-bold">Note: </span>
                  {order.note}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  className="btn btn-accent btn-sm"
                  href={whatsappLink(order.phone, `Hello ${order.customer_name}, about your order ${order.order_number}: `)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={16} aria-hidden /> WhatsApp {order.phone}
                </a>
                <a className="btn btn-outline btn-sm" href={`tel:${order.phone}`}>
                  <Phone size={16} aria-hidden /> Call
                </a>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this order?"
        text="The items go back into stock and the customer’s order is closed. This can’t be undone."
        confirmLabel="Cancel order"
        busy={busy === "CANCELLED"}
        onConfirm={() => void move("CANCELLED")}
        onCancel={() => setConfirmCancel(false)}
      />
    </>
  );
}
