"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, PageTitle } from "@/components/ui";
import { STATUSES, useFetch } from "@/lib/admin";
import { formatDateTime, money, STATUS_LABELS } from "@/lib/format";
import type { AdminOrder, OrderStatus, Paged } from "@/lib/types";
import { ListSkeleton, LoadError, PageNav } from "./load-state";
import { StatusBadge } from "./status-badge";

export function OrdersList() {
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  const { data, error, loading, reload } = useFetch<Paged<AdminOrder>>(`/admin/orders?${params}`);

  const pick = (s: OrderStatus | "") => {
    setStatus(s);
    setPage(1);
  };

  return (
    <>
      <PageTitle title="Orders" subtitle="Confirm new orders on WhatsApp, then move them along as they go out." />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by status">
          {([["", "All"], ...STATUSES.map((s) => [s, STATUS_LABELS[s]] as const)] as const).map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              aria-pressed={status === value}
              onClick={() => pick(value as OrderStatus | "")}
              className={`btn btn-sm shrink-0 ${status === value ? "btn-primary" : "btn-outline"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          role="search"
          className="relative w-full lg:max-w-xs"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(text.trim());
            setPage(1);
          }}
        >
          <label htmlFor="order-search" className="sr-only">Search orders</label>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-aubergine-500" aria-hidden />
          <input
            id="order-search"
            type="search"
            maxLength={60}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Order no., name or phone"
            className="field pl-10"
          />
        </form>
      </div>

      {error && !data ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !data ? <ListSkeleton /> : null}
      {data && data.items.length === 0 ? (
        <EmptyState title="No orders found" text={status || q ? "Try a different filter or search." : "New orders will appear here."} />
      ) : null}

      {data && data.items.length > 0 ? (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Orders</caption>
              <thead className="bg-cream-100 text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th scope="col" className="px-5 py-3">Order</th>
                  <th scope="col" className="px-3 py-3">Customer</th>
                  <th scope="col" className="px-3 py-3">Area</th>
                  <th scope="col" className="px-3 py-3 text-right">Total</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-5 py-3">Placed</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.id} className="border-t border-cream-200 hover:bg-cream-100/60">
                    <td className="px-5 py-3">
                      <Link href={`/admin/orders/${o.id}`} className="font-extrabold text-aubergine-800 underline-offset-2 hover:underline">
                        {o.order_number}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block font-semibold">{o.customer_name}</span>
                      <span className="block text-xs text-ink-soft">{o.phone}</span>
                    </td>
                    <td className="px-3 py-3">{o.area}</td>
                    <td className="px-3 py-3 text-right font-extrabold">{money(o.subtotal)}</td>
                    <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-5 py-3 text-ink-soft">{formatDateTime(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.items.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="card block p-4">
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-extrabold text-aubergine-800">{o.order_number}</span>
                    <StatusBadge status={o.status} />
                  </span>
                  <span className="mt-1 block font-semibold">{o.customer_name} · {o.area}</span>
                  <span className="mt-1 flex items-center justify-between text-sm text-ink-soft">
                    <span>{formatDateTime(o.created_at)}</span>
                    <span className="font-extrabold text-ink">{money(o.subtotal)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-center text-sm text-ink-soft">{data.total} order{data.total === 1 ? "" : "s"}</p>
          <PageNav page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      ) : null}
    </>
  );
}
