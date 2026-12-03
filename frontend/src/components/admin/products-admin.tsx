"use client";

import { Check, ExternalLink, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ProductImage } from "@/components/product-image";
import { useToast } from "@/components/toast";
import { EmptyState, PageTitle, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useFetch } from "@/lib/admin";
import { money, PET_LABELS } from "@/lib/format";
import type { AdminCategory, AdminProduct, Paged } from "@/lib/types";
import { ListSkeleton, LoadError, PageNav } from "./load-state";
import { ConfirmDialog, Modal } from "./modal";
import { ProductForm } from "./product-form";

const MONEY = /^\d{1,7}(\.\d{1,2})?$/;

function Switch({ checked, onChange, label, busy }: { checked: boolean; onChange: (next: boolean) => void; label: string; busy: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-aubergine-700" : "bg-cream-300"}`}
    >
      <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** Shows a value; click to change it in place. Saves with Enter, cancels with Esc. */
function InlineEdit({
  label,
  shown,
  initial,
  inputMode,
  validate,
  onSave,
}: {
  label: string;
  shown: React.ReactNode;
  initial: string;
  inputMode: "decimal" | "numeric";
  validate: (value: string) => string | null;
  onSave: (value: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <button
        type="button"
        className="group inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 font-extrabold hover:bg-aubergine-100"
        aria-label={`Change ${label}`}
        onClick={() => {
          setValue(initial);
          setProblem(null);
          setEditing(true);
        }}
      >
        {shown}
        <Pencil size={13} className="text-aubergine-500 opacity-60 group-hover:opacity-100" aria-hidden />
      </button>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const bad = validate(value);
    if (bad) return setProblem(bad);
    setBusy(true);
    const ok = await onSave(value);
    setBusy(false);
    if (ok) setEditing(false);
  }

  return (
    <form onSubmit={save} className="inline-flex flex-col gap-1" onKeyDown={(e) => e.key === "Escape" && setEditing(false)}>
      <span className="inline-flex items-center gap-1">
        <input
          className="field !min-h-9 !w-24 !rounded-xl !px-2.5 !py-1 text-sm"
          value={value}
          inputMode={inputMode}
          aria-label={label}
          aria-invalid={!!problem}
          autoFocus
          onChange={(e) => setValue(e.target.value.trim())}
        />
        <button type="submit" className="btn btn-accent btn-icon !size-9 !min-h-9" disabled={busy} aria-label="Save">
          {busy ? <Spinner size={15} /> : <Check size={16} />}
        </button>
        <button type="button" className="btn btn-ghost btn-icon !size-9 !min-h-9" onClick={() => setEditing(false)} disabled={busy} aria-label="Cancel">
          <X size={16} />
        </button>
      </span>
      {problem ? <span role="alert" className="text-xs font-semibold text-danger">{problem}</span> : null}
    </form>
  );
}

export function ProductsAdmin() {
  const params = useSearchParams();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<"" | "true" | "false">("");
  const [low, setLow] = useState(params.get("low") === "1");
  const [page, setPage] = useState(1);
  const [patched, setPatched] = useState<Record<string, AdminProduct>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminProduct | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const { show } = useToast();

  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set("q", q);
  if (active) query.set("active", active);
  if (low) query.set("low_stock", "true");
  const { data, error, loading, reload } = useFetch<Paged<AdminProduct>>(`/admin/products?${query}`);
  const cats = useFetch<AdminCategory[]>("/admin/categories");

  const items = data?.items.map((p) => patched[p.id] ?? p) ?? [];

  async function patch(p: AdminProduct, body: Record<string, unknown>): Promise<boolean> {
    setBusyId(p.id);
    try {
      const saved = await api<AdminProduct>(`/admin/products/${p.id}`, { method: "PATCH", body });
      setPatched((prev) => ({ ...prev, [p.id]: saved }));
      return true;
    } catch (e) {
      show(errorMessage(e), "error");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove() {
    if (!deleting || !data) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/products/${deleting.id}`, { method: "DELETE" });
      show(`“${deleting.name}” deleted`);
      setPatched({});
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (e) {
      show(errorMessage(e), "error");
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
    }
  }

  const priceEdit = (p: AdminProduct) => (
    <InlineEdit
      label={`price of ${p.name}`}
      shown={money(p.price)}
      initial={String(Number(p.price))}
      inputMode="decimal"
      validate={(v) => (MONEY.test(v) && Number(v) > 0 ? null : "Enter a price like 650 or 649.50")}
      onSave={(v) => patch(p, { price: v })}
    />
  );
  const stockEdit = (p: AdminProduct) => (
    <InlineEdit
      label={`stock of ${p.name}`}
      shown={
        <span className={p.stock === 0 ? "text-danger" : p.stock <= 5 ? "text-warn" : ""}>
          {p.stock === 0 ? "Out" : p.stock}
        </span>
      }
      initial={String(p.stock)}
      inputMode="numeric"
      validate={(v) => (/^\d{1,6}$/.test(v) && Number(v) <= 100000 ? null : "Whole number, 0 or more")}
      onSave={(v) => patch(p, { stock: Number(v) })}
    />
  );
  const switches = (p: AdminProduct) => (
    <>
      <label className="flex items-center gap-2 text-xs font-bold text-ink-soft">
        <Switch checked={p.is_active} busy={busyId === p.id} label={`${p.name} shown in shop`} onChange={(v) => void patch(p, { is_active: v })} />
        Shown
      </label>
      <label className="flex items-center gap-2 text-xs font-bold text-ink-soft">
        <Switch checked={p.is_featured} busy={busyId === p.id} label={`${p.name} featured`} onChange={(v) => void patch(p, { is_featured: v })} />
        Featured
      </label>
    </>
  );
  const actions = (p: AdminProduct) => (
    <div className="flex shrink-0 gap-1">
      <Link href={`/product/${p.slug}`} target="_blank" className="btn btn-ghost btn-icon" aria-label={`View ${p.name} in the shop (opens in a new tab)`}>
        <ExternalLink size={17} />
      </Link>
      <button type="button" className="btn btn-ghost btn-icon" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
        <Pencil size={17} />
      </button>
      <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`}>
        <Trash2 size={17} />
      </button>
    </div>
  );

  return (
    <>
      <PageTitle
        title="Products"
        subtitle="Prices and stock can be changed right here: click a value to edit it."
        action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")} disabled={!cats.data}>
            <Plus size={18} aria-hidden /> Add product
          </button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <form
          role="search"
          className="relative w-full lg:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(text.trim());
            setPage(1);
          }}
        >
          <label htmlFor="prod-search" className="sr-only">Search products</label>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-aubergine-500" aria-hidden />
          <input id="prod-search" type="search" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name…" className="field pl-10" />
        </form>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="prod-active" className="sr-only">Visibility</label>
          <select
            id="prod-active"
            className="field !w-auto"
            value={active}
            onChange={(e) => {
              setActive(e.target.value as "" | "true" | "false");
              setPage(1);
            }}
          >
            <option value="">All products</option>
            <option value="true">Shown in shop</option>
            <option value="false">Hidden</option>
          </select>
          <label className="flex items-center gap-2 text-sm font-bold text-aubergine-800">
            <input
              type="checkbox"
              className="size-5 accent-[var(--color-aubergine-800)]"
              checked={low}
              onChange={(e) => {
                setLow(e.target.checked);
                setPage(1);
              }}
            />
            Low stock only
          </label>
        </div>
      </div>

      {error && !data ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !data ? <ListSkeleton /> : null}
      {data && items.length === 0 ? (
        <EmptyState
          title="No products found"
          text={q || active || low ? "Try changing the search or filters." : "Add your first product to start selling."}
          action={
            !q && !active && !low ? (
              <button type="button" className="btn btn-primary" onClick={() => setEditing("new")} disabled={!cats.data}>
                <Plus size={18} aria-hidden /> Add product
              </button>
            ) : undefined
          }
        />
      ) : null}

      {data && items.length > 0 ? (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">Products</caption>
              <thead className="bg-cream-100 text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th scope="col" className="px-5 py-3">Product</th>
                  <th scope="col" className="px-3 py-3">Price</th>
                  <th scope="col" className="px-3 py-3">Stock</th>
                  <th scope="col" className="px-3 py-3">Visibility</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="border-t border-cream-200 align-middle">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-xl border border-cream-200 bg-white">
                          <ProductImage src={p.image_url} alt="" pet={p.pet_type} sizes="56px" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold">{p.name}</p>
                          <p className="truncate text-xs text-ink-soft">{p.category.name} · {PET_LABELS[p.pet_type]}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">{priceEdit(p)}</td>
                    <td className="px-3 py-3">{stockEdit(p)}</td>
                    <td className="px-3 py-3"><div className="flex flex-col gap-2">{switches(p)}</div></td>
                    <td className="px-5 py-3">{actions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {items.map((p) => (
              <li key={p.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-cream-200 bg-white">
                    <ProductImage src={p.image_url} alt="" pet={p.pet_type} sizes="64px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-snug">{p.name}</p>
                    <p className="text-xs text-ink-soft">{p.category.name} · {PET_LABELS[p.pet_type]}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4">
                      <span className="inline-flex items-center text-sm text-ink-soft">Price {priceEdit(p)}</span>
                      <span className="inline-flex items-center text-sm text-ink-soft">Stock {stockEdit(p)}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-3">
                  <div className="flex gap-4">{switches(p)}</div>
                  {actions(p)}
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-center text-sm text-ink-soft">{data.total} product{data.total === 1 ? "" : "s"}</p>
          <PageNav page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      ) : null}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add product" : "Edit product"} wide>
        <ProductForm
          product={editing === "new" || editing === null ? null : editing}
          categories={cats.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            show(editing === "new" ? `“${saved.name}” added` : "Product saved");
            setEditing(null);
            setPatched({});
            reload();
          }}
        />
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.name ?? ""}”?`}
        text="It disappears from the shop and its photo is removed. Past orders keep their own record of what was bought. To just stop selling it for now, switch it to hidden instead."
        confirmLabel="Delete product"
        busy={deleteBusy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
