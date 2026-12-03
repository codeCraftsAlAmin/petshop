"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { EmptyState, ErrorNote, Field, PageTitle, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useFetch } from "@/lib/admin";
import { GROUP_LABELS } from "@/lib/format";
import type { AdminCategory, Group } from "@/lib/types";
import { ListSkeleton, LoadError } from "./load-state";
import { ConfirmDialog, Modal } from "./modal";

const GROUPS: Group[] = ["food", "accessories", "hygiene"];

function CategoryForm({
  category,
  onSaved,
  onClose,
}: {
  category: AdminCategory | null;
  onSaved: (saved: AdminCategory) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [group, setGroup] = useState<Group>(category?.group ?? "food");
  const [description, setDescription] = useState(category?.description ?? "");
  const [sortOrder, setSortOrder] = useState(String(category?.sort_order ?? 0));
  const [active, setActive] = useState(category?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const order = Number(sortOrder);
    if (name.trim().length < 2) return setError("Give the category a name (at least 2 letters).");
    if (!Number.isInteger(order) || order < 0 || order > 1000) return setError("Order must be a whole number from 0 to 1000.");
    setBusy(true);
    setError(null);
    const body = { name: name.trim(), group, description: description.trim() || null, sort_order: order, is_active: active };
    try {
      const saved = category
        ? await api<AdminCategory>(`/admin/categories/${category.id}`, { method: "PATCH", body })
        : await api<AdminCategory>("/admin/categories", { method: "POST", body });
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorNote>{error}</ErrorNote>
      <Field label="Name" htmlFor="cat-name">
        <input id="cat-name" className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required autoFocus />
      </Field>
      <Field label="Section" htmlFor="cat-group" hint="Where it appears in the shop menu.">
        <select id="cat-group" className="field" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
          {GROUPS.map((g) => (
            <option key={g} value={g}>{GROUP_LABELS[g]}</option>
          ))}
        </select>
      </Field>
      <Field label="Description (optional)" htmlFor="cat-desc">
        <textarea id="cat-desc" className="field" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 items-end gap-4">
        <Field label="Order" htmlFor="cat-order" hint="Smaller numbers come first.">
          <input id="cat-order" className="field" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </Field>
        <label className="flex min-h-[2.9rem] items-center gap-3 font-bold text-aubergine-800">
          <input type="checkbox" className="size-5 accent-[var(--color-aubergine-800)]" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Shown in shop
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size={16} /> : null}
          {category ? "Save changes" : "Add category"}
        </button>
      </div>
    </form>
  );
}

export function CategoriesAdmin() {
  const { data, error, loading, reload } = useFetch<AdminCategory[]>("/admin/categories");
  const { show } = useToast();
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/admin/categories/${deleting.id}`, { method: "DELETE" });
      show(`“${deleting.name}” deleted`);
      reload();
    } catch (e) {
      show(errorMessage(e), "error");
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  }

  return (
    <>
      <PageTitle
        title="Categories"
        subtitle="How your products are grouped in the shop."
        action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            <Plus size={18} aria-hidden /> Add category
          </button>
        }
      />
      {error && !data ? <LoadError message={error} onRetry={reload} /> : null}
      {loading && !data ? <ListSkeleton /> : null}
      {data && data.length === 0 ? (
        <EmptyState title="No categories yet" text="Add one so you can start adding products." />
      ) : null}
      {data && data.length > 0 ? (
        <div className="space-y-6">
          {GROUPS.map((g) => {
            const list = data.filter((c) => c.group === g);
            if (list.length === 0) return null;
            return (
              <section key={g} aria-labelledby={`g-${g}`}>
                <h2 id={`g-${g}`} className="mb-2 text-sm font-extrabold uppercase tracking-wide text-ink-soft">{GROUP_LABELS[g]}</h2>
                <ul className="card divide-y divide-cream-200 overflow-hidden">
                  {list.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-bold">
                          <span className="truncate">{c.name}</span>
                          {!c.is_active ? <span className="badge bg-aubergine-100 text-aubergine-700">Hidden</span> : null}
                        </p>
                        <p className="text-sm text-ink-soft">
                          {c.product_count} product{c.product_count === 1 ? "" : "s"} · order {c.sort_order}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" className="btn btn-ghost btn-icon" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                          <Pencil size={18} />
                        </button>
                        <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : null}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add category" : "Edit category"}>
        <CategoryForm
          category={editing === "new" || editing === null ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            show(editing === "new" ? `“${saved.name}” added` : "Category saved");
            setEditing(null);
            reload();
          }}
        />
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.name ?? ""}”?`}
        text="This can’t be undone. A category that still has products can’t be deleted, so move or delete those first."
        confirmLabel="Delete category"
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
