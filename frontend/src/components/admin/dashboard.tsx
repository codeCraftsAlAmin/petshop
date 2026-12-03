"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageTitle } from "@/components/ui";
import { useFetch } from "@/lib/admin";
import { formatDateTime, money, STATUS_LABELS } from "@/lib/format";
import type { Dashboard, OrderStatus } from "@/lib/types";
import { DailyChart } from "./daily-chart";
import { ListSkeleton, LoadError } from "./load-state";
import { StatusBadge } from "./status-badge";

function Stat({ label, value, hint, href, highlight = false }: { label: string; value: string | number; hint?: string; href?: string; highlight?: boolean }) {
  const body = (
    <div className={`card h-full p-5 transition-shadow ${href ? "hover:shadow-lift" : ""} ${highlight ? "ring-2 ring-cyan-400" : ""}`}>
      <p className="text-sm font-bold text-ink-soft">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-aubergine-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-[22px]">
      {body}
    </Link>
  ) : (
    body
  );
}

export function DashboardView() {
  const { data, error, loading, reload } = useFetch<Dashboard>("/admin/dashboard");

  return (
    <>
      <PageTitle title="Dashboard" subtitle="What needs your attention today." />
      {error && !data ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !data ? <ListSkeleton rows={4} /> : null}
      {data ? <Body data={data} /> : null}
    </>
  );
}

function Body({ data }: { data: Dashboard }) {
  const open = (["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"] as OrderStatus[]).map((s) => data.by_status[s] ?? 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="New orders" value={data.by_status.PENDING ?? 0} hint="Waiting for you to confirm" href="/admin/orders" highlight={(data.by_status.PENDING ?? 0) > 0} />
        <Stat label="In progress" value={open[1]! + open[2]!} hint="Confirmed or out for delivery" href="/admin/orders" />
        <Stat label="Sales, last 30 days" value={money(data.revenue_30d)} hint="Delivered orders only" />
        <Stat label="Products on sale" value={data.product_count} href="/admin/products" />
      </div>

      <section className="card p-5 sm:p-6" aria-labelledby="daily-title">
        <h2 id="daily-title" className="text-lg font-extrabold text-aubergine-900">
          Last {data.daily.length} days
        </h2>
        <p className="mb-3 text-sm text-ink-soft">Cancelled orders aren’t counted.</p>
        <DailyChart daily={data.daily} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6" aria-labelledby="latest-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="latest-title" className="text-lg font-extrabold text-aubergine-900">Latest orders</h2>
            <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-bold text-cyan-700">
              All orders <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
          {data.latest_orders.length === 0 ? (
            <p className="py-6 text-center text-ink-soft">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-cream-200">
              {data.latest_orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 rounded-xl py-3 hover:bg-cream-100">
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{o.customer_name}</span>
                      <span className="block text-xs text-ink-soft">
                        {o.order_number} · {formatDateTime(o.created_at)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-extrabold">{money(o.subtotal)}</span>
                      <StatusBadge status={o.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6" aria-labelledby="low-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="low-title" className="flex items-center gap-2 text-lg font-extrabold text-aubergine-900">
              <AlertTriangle size={18} className="text-warn" aria-hidden /> Running low
            </h2>
            <Link href="/admin/products?low=1" className="inline-flex items-center gap-1 text-sm font-bold text-cyan-700">
              Manage stock <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
          {data.low_stock.length === 0 ? (
            <EmptyState title="Stock looks healthy" text="Products with 5 or fewer left will show up here." />
          ) : (
            <ul className="divide-y divide-cream-200">
              {data.low_stock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{p.name}</span>
                    <span className="block text-xs text-ink-soft">{p.category.name}</span>
                  </span>
                  <span className={`badge shrink-0 ${p.stock === 0 ? "bg-red-100 text-danger" : "bg-amber-100 text-warn"}`}>
                    {p.stock === 0 ? "Out of stock" : `${p.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-xs text-ink-soft">
        Order totals: {(["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as OrderStatus[])
          .map((s) => `${STATUS_LABELS[s]} ${data.by_status[s] ?? 0}`)
          .join(" · ")}
      </p>
    </div>
  );
}
