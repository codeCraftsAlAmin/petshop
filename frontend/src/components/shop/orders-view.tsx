"use client";

import { Package } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import { EmptyState, ErrorNote, Pagination } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, money } from "@/lib/format";
import type { Order, Paged } from "@/lib/types";

export function OrdersView({ page }: { page: number }) {
  const [data, setData] = useState<Paged<Order> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctl = new AbortController();
    api<Paged<Order>>(`/orders?page=${page}`, { signal: ctl.signal })
      .then(setData)
      .catch((e) => e instanceof DOMException || setError(errorMessage(e)));
    return () => ctl.abort();
  }, [page]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-24" />)}</div>;
  if (data.items.length === 0) {
    return (
      <EmptyState
        title="No orders yet"
        text="When you place an order it will show up here."
        action={
          <Link href="/shop" className="btn btn-primary">
            Start shopping
          </Link>
        }
      />
    );
  }
  return (
    <>
      <ul className="space-y-3">
        {data.items.map((o) => (
          <li key={o.id}>
            <Link href={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 transition-shadow hover:shadow-lift sm:p-5">
              <div className="flex items-center gap-4">
                <span className="grid size-11 place-items-center rounded-2xl bg-aubergine-100 text-aubergine-700">
                  <Package size={22} aria-hidden />
                </span>
                <div>
                  <p className="font-extrabold text-aubergine-900">{o.order_number}</p>
                  <p className="text-sm text-ink-soft">
                    {formatDate(o.created_at)} · {o.items.reduce((n, i) => n + i.quantity, 0)} items
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <StatusBadge status={o.status} />
                <span className="text-lg font-extrabold text-aubergine-900">{money(o.subtotal)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={data.page} pages={data.pages} href={(p) => `/orders?page=${p}`} />
    </>
  );
}
