"use client";

import { MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmDialog } from "@/components/admin/modal";
import { useToast } from "@/components/toast";
import { ErrorNote } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, money } from "@/lib/format";
import type { Order, PublicSettings } from "@/lib/types";
import { whatsappUrl } from "@/lib/whatsapp";

export function OrderDetailView({ id }: { id: string }) {
  const { show } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    api<Order>(`/orders/${id}`, { signal: ctl.signal })
      .then(setOrder)
      .catch((e) => e instanceof DOMException || setError(errorMessage(e)));
    api<PublicSettings>("/settings/public", { signal: ctl.signal }).then(setSettings).catch(() => undefined);
    return () => ctl.abort();
  }, [id]);

  async function cancel() {
    setBusy(true);
    try {
      setOrder(await api<Order>(`/orders/${id}/cancel`, { method: "POST" }));
      show("Your order was cancelled.");
    } catch (e) {
      show(errorMessage(e), "error");
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!order) return <div className="skeleton h-72" aria-busy="true" />;

  let wa: string | null = null;
  try {
    wa = sessionStorage.getItem(`ps.wa.${order.id}`);
  } catch {
    /* ignore */
  }
  if (!wa && settings) wa = whatsappUrl(order, settings.whatsapp_number, settings.shop_name);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <section className="card p-5 sm:p-6" aria-label="Items">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-aubergine-900">{order.order_number}</h2>
          <StatusBadge status={order.status} />
        </div>
        <ul className="divide-y divide-cream-200">
          {order.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 py-3">
              <span>
                {i.product_name} <span className="text-ink-soft">× {i.quantity}</span>
              </span>
              <span className="font-bold">{money(Number(i.unit_price) * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-baseline justify-between border-t border-cream-200 pt-4">
          <span className="font-bold">Total (Cash on Delivery)</span>
          <span className="text-2xl font-extrabold text-aubergine-900">{money(order.subtotal)}</span>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="card space-y-1 p-5 text-sm">
          <h3 className="mb-2 font-extrabold text-aubergine-900">Delivery</h3>
          <p className="font-bold">{order.customer_name}</p>
          <p>{order.phone}</p>
          <p className="text-ink-soft">
            {order.address}, {order.area}
          </p>
          {order.note ? <p className="pt-2 text-ink-soft">Note: {order.note}</p> : null}
          <p className="pt-2 text-xs text-ink-soft">Placed {formatDateTime(order.created_at)}</p>
        </div>
        {order.status === "PENDING" ? (
          <div className="space-y-3">
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-accent w-full">
                <MessageCircle size={18} aria-hidden /> Send on WhatsApp
              </a>
            ) : null}
            <button type="button" className="btn btn-danger w-full" onClick={() => setConfirm(true)}>
              Cancel order
            </button>
          </div>
        ) : null}
      </aside>

      <ConfirmDialog
        open={confirm}
        title="Cancel this order?"
        text="We'll put the items back in stock. You can place a new order any time."
        confirmLabel="Cancel order"
        busy={busy}
        onConfirm={cancel}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}
