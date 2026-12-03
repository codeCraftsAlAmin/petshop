"use client";

import { useState } from "react";
import { EmptyState, PageTitle } from "@/components/ui";
import { useFetch } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import type { AuditEntry } from "@/lib/types";
import { ListSkeleton, LoadError } from "./load-state";

const ACTIONS: Record<string, string> = {
  "product.create": "Added a product",
  "product.update": "Changed a product",
  "product.delete": "Deleted a product",
  "category.create": "Added a category",
  "category.update": "Changed a category",
  "category.delete": "Deleted a category",
  "order.create": "Order placed",
  "order.status": "Order status changed",
  "order.cancel": "Order cancelled by customer",
  "upload.sign": "Started an image upload",
  "auth.password_change": "Password changed",
  "auth.password_reset": "Password reset",
};

/** Short, readable detail: only plain values, trimmed. React escapes all of it. */
function detail(entry: AuditEntry): string {
  const meta = entry.meta;
  if (!meta) return "";
  const parts = Object.entries(meta)
    .filter(([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean")
    .slice(0, 4)
    .map(([k, v]) => `${k.replaceAll("_", " ")}: ${String(v).slice(0, 60)}`);
  return parts.join(" · ");
}

export function ActivityLog() {
  const [limit, setLimit] = useState(30);
  const { data, error, loading, reload } = useFetch<AuditEntry[]>(`/admin/audit-logs?limit=${limit}`);

  return (
    <>
      <PageTitle title="Activity" subtitle="A record of what has been changed in the shop, newest first." />
      {error && !data ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !data ? <ListSkeleton /> : null}
      {data && data.length === 0 ? <EmptyState title="Nothing yet" text="Changes you make will be listed here." /> : null}
      {data && data.length > 0 ? (
        <>
          <ol className="card divide-y divide-cream-200 overflow-hidden">
            {data.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <p className="font-bold text-aubergine-900">{ACTIONS[entry.action] ?? entry.action}</p>
                  <p className="truncate text-sm text-ink-soft">
                    {entry.entity_type} {entry.entity_id.slice(0, 8)}
                    {detail(entry) ? ` · ${detail(entry)}` : ""}
                  </p>
                </div>
                <time dateTime={entry.created_at} className="shrink-0 text-sm text-ink-soft">
                  {formatDateTime(entry.created_at)}
                </time>
              </li>
            ))}
          </ol>
          {limit < 100 && data.length >= limit ? (
            <div className="mt-5 text-center">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setLimit(100)} disabled={loading}>
                Show more
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
