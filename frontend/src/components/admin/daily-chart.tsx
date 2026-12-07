"use client";

import { useState } from "react";
import { money } from "@/lib/format";
import type { Dashboard } from "@/lib/types";

type Day = Dashboard["daily"][number];
type Metric = "orders" | "revenue";

const W = 600;
const H = 160;
const PAD = { top: 12, right: 8, bottom: 28, left: 44 };

function dayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Bar chart with a table alternative. Bar heights are only geometry; every number shown comes from the API's strings. */
export function DailyChart({ daily }: { daily: Day[] }) {
  const [metric, setMetric] = useState<Metric>("orders");
  const [view, setView] = useState<"chart" | "table">("chart");

  const values = daily.map((d) => (metric === "orders" ? d.orders : Number(d.revenue)));
  const max = Math.max(1, ...values);
  const niceMax = metric === "orders" ? Math.max(4, Math.ceil(max / 2) * 2) : Math.ceil(max / 500) * 500 || 500;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, daily.length);
  const total = values.reduce((a, b) => a + b, 0);
  const fmt = (n: number) => (metric === "orders" ? String(n) : money(n));

  const toggle = (active: boolean) =>
    `btn btn-sm ${active ? "btn-primary" : "btn-ghost"}`;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Measure">
          <button type="button" className={toggle(metric === "orders")} aria-pressed={metric === "orders"} onClick={() => setMetric("orders")}>
            Orders
          </button>
          <button type="button" className={toggle(metric === "revenue")} aria-pressed={metric === "revenue"} onClick={() => setMetric("revenue")}>
            Sales
          </button>
        </div>
        <div className="flex gap-1" role="group" aria-label="View">
          <button type="button" className={toggle(view === "chart")} aria-pressed={view === "chart"} onClick={() => setView("chart")}>
            Chart
          </button>
          <button type="button" className={toggle(view === "table")} aria-pressed={view === "table"} onClick={() => setView("table")}>
            Table
          </button>
        </div>
      </div>

      {view === "chart" ? (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto h-auto w-full max-w-2xl"
          role="img"
          aria-label={`${metric === "orders" ? "Orders" : "Sales"} per day for the last ${daily.length} days: ${fmt(total)} in total. Switch to the table for each day.`}
        >
          {[0, 0.5, 1].map((t) => {
            const y = PAD.top + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--color-cream-200)" strokeWidth="1" />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-soft)">
                  {fmt(Math.round(niceMax * t))}
                </text>
              </g>
            );
          })}
          {daily.map((d, i) => {
            const v = values[i]!;
            const h = (v / niceMax) * plotH;
            const x = PAD.left + i * slot + slot * 0.18;
            const w = slot * 0.64;
            return (
              <g key={d.date}>
                <title>{`${dayLabel(d.date)}: ${d.orders} orders, ${money(d.revenue)}`}</title>
                <rect x={x} y={PAD.top + plotH - h} width={w} height={Math.max(h, v > 0 ? 2 : 0)} rx="4" fill="var(--color-aubergine-700)" />
                {i % 2 === (daily.length - 1) % 2 ? (
                  <text x={x + w / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--color-ink-soft)">
                    {dayLabel(d.date)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      ) : (
        <div className="max-h-72 overflow-auto rounded-2xl border border-cream-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Orders and sales per day</caption>
            <thead className="sticky top-0 bg-cream-100 text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-2">Day</th>
                <th scope="col" className="px-4 py-2 text-right">Orders</th>
                <th scope="col" className="px-4 py-2 text-right">Sales</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.date} className="border-t border-cream-200">
                  <th scope="row" className="px-4 py-2 font-semibold">{dayLabel(d.date)}</th>
                  <td className="px-4 py-2 text-right">{d.orders}</td>
                  <td className="px-4 py-2 text-right">{money(d.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
