"use client";

import { useState } from "react";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import type { UploadedImage } from "@/lib/admin";
import { GROUP_LABELS, PET_LABELS } from "@/lib/format";
import type { AdminCategory, AdminProduct, Group, PetType } from "@/lib/types";
import { ImageUpload } from "./image-upload";

const MONEY = /^\d{1,7}(\.\d{1,2})?$/;
const GROUPS: Group[] = ["food", "accessories", "hygiene"];
const PETS: PetType[] = ["all", "cat", "dog", "bird"];

type Errors = Partial<Record<"name" | "category" | "price" | "compare" | "stock" | "description", string>>;

const validMoney = (v: string) => MONEY.test(v) && Number(v) > 0 && Number(v) <= 1_000_000;

export function ProductForm({
  product,
  categories,
  onSaved,
  onClose,
}: {
  product: AdminProduct | null;
  categories: AdminCategory[];
  onSaved: (saved: AdminProduct) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(product?.category.id ?? "");
  const [pet, setPet] = useState<PetType>(product?.pet_type ?? "all");
  const [price, setPrice] = useState(product ? String(Number(product.price)) : "");
  const [compare, setCompare] = useState(product?.compare_at_price ? String(Number(product.compare_at_price)) : "");
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [description, setDescription] = useState(product?.description ?? "");
  const [image, setImage] = useState<UploadedImage | null>(
    product?.image_url && product.image_public_id ? { url: product.image_url, publicId: product.image_public_id } : null,
  );
  const [active, setActive] = useState(product?.is_active ?? true);
  const [featured, setFeatured] = useState(product?.is_featured ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function check(): Errors {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = "Enter the product name.";
    if (!categoryId) e.category = "Choose a category.";
    if (!validMoney(price)) e.price = "Enter a price like 650 or 649.50.";
    if (compare && !validMoney(compare)) e.compare = "Enter a price like 800, or leave it empty.";
    else if (compare && validMoney(price) && Number(compare) <= Number(price)) e.compare = "The old price must be higher than the current price.";
    const n = Number(stock);
    if (stock === "" || !Number.isInteger(n) || n < 0 || n > 100000) e.stock = "Enter a whole number, 0 or more.";
    if (description.length > 4000) e.description = "Keep the description under 4000 characters.";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setFormError(null);

    const values = {
      category_id: categoryId,
      name: name.trim(),
      description: description.trim(),
      pet_type: pet,
      price,
      compare_at_price: compare || null,
      stock: Number(stock),
      is_active: active,
      is_featured: featured,
    };
    try {
      let saved: AdminProduct;
      if (!product) {
        const body: Record<string, unknown> = { ...values };
        if (values.compare_at_price === null) delete body.compare_at_price;
        if (image) Object.assign(body, { image_url: image.url, image_public_id: image.publicId });
        saved = await api<AdminProduct>("/admin/products", { method: "POST", body });
      } else {
        // Only send what changed, so an old photo or price is never re-validated or overwritten by accident.
        const body: Record<string, unknown> = {};
        if (values.category_id !== product.category.id) body.category_id = values.category_id;
        if (values.name !== product.name) body.name = values.name;
        if (values.description !== product.description) body.description = values.description;
        if (values.pet_type !== product.pet_type) body.pet_type = values.pet_type;
        if (Number(values.price) !== Number(product.price)) body.price = values.price;
        const oldCompare = product.compare_at_price ? Number(product.compare_at_price) : null;
        const newCompare = values.compare_at_price ? Number(values.compare_at_price) : null;
        if (oldCompare !== newCompare) body.compare_at_price = values.compare_at_price;
        if (values.stock !== product.stock) body.stock = values.stock;
        if (values.is_active !== product.is_active) body.is_active = values.is_active;
        if (values.is_featured !== product.is_featured) body.is_featured = values.is_featured;
        if ((image?.publicId ?? null) !== product.image_public_id) {
          body.image_url = image?.url ?? null;
          body.image_public_id = image?.publicId ?? null;
        }
        if (Object.keys(body).length === 0) return onClose();
        saved = await api<AdminProduct>(`/admin/products/${product.id}`, { method: "PATCH", body });
      }
      onSaved(saved);
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorNote>{formError}</ErrorNote>

      <Field label="Product name" htmlFor="p-name" error={errors.name}>
        <input id="p-name" className="field" value={name} maxLength={120} aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="p-cat" error={errors.category}>
          <select id="p-cat" className="field" value={categoryId} aria-invalid={!!errors.category} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Choose…</option>
            {GROUPS.map((g) => {
              const list = categories.filter((c) => c.group === g);
              return list.length ? (
                <optgroup key={g} label={GROUP_LABELS[g]}>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.is_active ? "" : " (hidden)"}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </Field>
        <Field label="For" htmlFor="p-pet">
          <select id="p-pet" className="field" value={pet} onChange={(e) => setPet(e.target.value as PetType)}>
            {PETS.map((p) => (
              <option key={p} value={p}>{PET_LABELS[p]}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Price (৳)" htmlFor="p-price" error={errors.price}>
          <input id="p-price" className="field" inputMode="decimal" value={price} aria-invalid={!!errors.price} onChange={(e) => setPrice(e.target.value.trim())} />
        </Field>
        <Field label="Old price (৳)" htmlFor="p-compare" error={errors.compare} hint="Optional. Shows a discount.">
          <input id="p-compare" className="field" inputMode="decimal" value={compare} aria-invalid={!!errors.compare} onChange={(e) => setCompare(e.target.value.trim())} />
        </Field>
        <Field label="In stock" htmlFor="p-stock" error={errors.stock}>
          <input id="p-stock" className="field" inputMode="numeric" value={stock} aria-invalid={!!errors.stock} onChange={(e) => setStock(e.target.value.trim())} />
        </Field>
      </div>

      <Field label="Description" htmlFor="p-desc" error={errors.description}>
        <textarea id="p-desc" className="field min-h-28" value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <div className="space-y-1.5">
        <p className="text-sm font-bold text-aubergine-800">Photo</p>
        <ImageUpload value={image} onChange={setImage} disabled={busy} />
      </div>

      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <label className="flex items-center gap-3 font-bold text-aubergine-800">
          <input type="checkbox" className="size-5 accent-[var(--color-aubergine-800)]" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Shown in shop
        </label>
        <label className="flex items-center gap-3 font-bold text-aubergine-800">
          <input type="checkbox" className="size-5 accent-[var(--color-aubergine-800)]" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          Featured on home page
        </label>
      </div>

      <div className="flex justify-end gap-2 border-t border-cream-200 pt-4">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size={16} /> : null}
          {product ? "Save changes" : "Add product"}
        </button>
      </div>
    </form>
  );
}
