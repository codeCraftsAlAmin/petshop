import { SlidersHorizontal, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductGrid } from "@/components/product-card";
import { SortSelect } from "@/components/sort-select";
import { EmptyState, Pagination } from "@/components/ui";
import { GROUP_LABELS, PET_LABELS } from "@/lib/format";
import { getCategories, getProducts, qs } from "@/lib/server-api";
import type { Group } from "@/lib/types";

type Search = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const SORTS = ["newest", "price_asc", "price_desc", "name"];
const PETS = ["cat", "dog", "bird"] as const;
const GROUPS: Group[] = ["food", "accessories", "hygiene"];

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const sp = await searchParams;
  const q = one(sp.q);
  return { title: q ? `Results for “${q.slice(0, 40)}”` : "Shop", robots: q ? { index: false } : undefined };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  // Only known filters are passed on, and the API validates every value again.
  const q = one(sp.q)?.trim().slice(0, 80) || "";
  const pet = PETS.find((p) => p === one(sp.pet_type)) ?? "";
  const group = GROUPS.find((g) => g === one(sp.group)) ?? "";
  const category = (one(sp.category) || "").slice(0, 100);
  const sort = SORTS.includes(one(sp.sort) ?? "") ? one(sp.sort)! : "newest";
  const inStock = one(sp.in_stock) === "true" ? "true" : "";
  const num = (v: string | undefined) => (v && /^\d{1,7}(\.\d{1,2})?$/.test(v) ? v : "");
  const minPrice = num(one(sp.min_price));
  const maxPrice = num(one(sp.max_price));
  const page = Math.max(1, Math.min(1000, Number(one(sp.page)) || 1));

  const params: Record<string, string> = {};
  if (q) params.q = q;
  if (pet) params.pet_type = pet;
  if (group) params.group = group;
  if (category) params.category = category;
  if (inStock) params.in_stock = inStock;
  if (minPrice) params.min_price = minPrice;
  if (maxPrice) params.max_price = maxPrice;
  if (sort !== "newest") params.sort = sort;

  const [result, categories] = await Promise.all([
    getProducts({ ...params, sort, page: String(page), page_size: 12 }),
    getCategories(),
  ]);

  const href = (override: Record<string, string | undefined>) => {
    const next = { ...params, ...override };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    return `/shop${qs(next)}`;
  };
  const active = categories?.find((c) => c.slug === category);
  const heading = q
    ? `Results for “${q}”`
    : active
      ? active.name
      : pet
        ? `${PET_LABELS[pet]} supplies`
        : group
          ? GROUP_LABELS[group]
          : "All products";
  const hasFilters = Boolean(q || pet || group || category || inStock || minPrice || maxPrice);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-aubergine-900 sm:text-4xl">{heading}</h1>
          <p className="mt-1 text-ink-soft" aria-live="polite">
            {result ? `${result.total} ${result.total === 1 ? "product" : "products"}` : "—"}
          </p>
        </div>
        <SortSelect value={sort} params={params} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <aside aria-label="Filters">
          <details className="card group lg:!block lg:open:block" open>
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-extrabold text-aubergine-900 lg:pointer-events-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <SlidersHorizontal size={18} aria-hidden /> Filters
              </span>
              {hasFilters ? (
                <Link href="/shop" className="pointer-events-auto flex items-center gap-1 text-sm font-bold text-cyan-700">
                  <X size={14} aria-hidden /> Clear
                </Link>
              ) : null}
            </summary>
            <div className="space-y-6 border-t border-cream-200 px-5 py-5">
              <div>
                <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">Pet</h2>
                <div className="flex flex-wrap gap-2">
                  {PETS.map((p) => (
                    <Link
                      key={p}
                      href={href({ pet_type: pet === p ? undefined : p, page: undefined })}
                      aria-current={pet === p ? "true" : undefined}
                      className={`btn btn-sm ${pet === p ? "btn-primary" : "btn-outline"}`}
                    >
                      {PET_LABELS[p]}
                    </Link>
                  ))}
                </div>
              </div>

              {GROUPS.map((g) => {
                const items = (categories ?? []).filter((c) => c.group === g && c.product_count > 0);
                if (!items.length) return null;
                return (
                  <div key={g}>
                    <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">
                      <Link href={href({ group: group === g ? undefined : g, category: undefined, page: undefined })} className="hover:text-aubergine-800">
                        {GROUP_LABELS[g]}
                      </Link>
                    </h2>
                    <ul className="space-y-0.5">
                      {items.map((c) => (
                        <li key={c.id}>
                          <Link
                            href={href({ category: category === c.slug ? undefined : c.slug, group: undefined, page: undefined })}
                            aria-current={category === c.slug ? "true" : undefined}
                            className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-sm font-semibold ${
                              category === c.slug ? "bg-aubergine-800 text-white" : "hover:bg-aubergine-100"
                            }`}
                          >
                            {c.name}
                            <span className={`text-xs ${category === c.slug ? "text-aubergine-200" : "text-ink-soft"}`}>{c.product_count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}

              <form action="/shop" method="get" className="space-y-3">
                {Object.entries(params)
                  .filter(([k]) => !["min_price", "max_price", "in_stock", "q"].includes(k))
                  .map(([k, v]) => (
                    <input key={k} type="hidden" name={k} value={v} />
                  ))}
                {q ? <input type="hidden" name="q" value={q} /> : null}
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">Price (৳)</h2>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor="min_price">
                    Minimum price
                  </label>
                  <input id="min_price" name="min_price" inputMode="numeric" pattern="\d*(\.\d{1,2})?" placeholder="Min" defaultValue={minPrice} className="field !min-h-10" />
                  <span aria-hidden>–</span>
                  <label className="sr-only" htmlFor="max_price">
                    Maximum price
                  </label>
                  <input id="max_price" name="max_price" inputMode="numeric" pattern="\d*(\.\d{1,2})?" placeholder="Max" defaultValue={maxPrice} className="field !min-h-10" />
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" name="in_stock" value="true" defaultChecked={Boolean(inStock)} className="size-4 accent-aubergine-800" />
                  In stock only
                </label>
                <button type="submit" className="btn btn-primary btn-sm w-full">
                  Apply
                </button>
              </form>
            </div>
          </details>
        </aside>

        <section aria-label="Products">
          {result === null ? (
            <EmptyState
              title="The shop is waking up"
              text="Our server takes a few seconds to start after a quiet period. Please try again in a moment."
              action={
                <Link className="btn btn-primary" href={href({})}>
                  Try again
                </Link>
              }
            />
          ) : result.items.length === 0 ? (
            <EmptyState
              title="No products found"
              text="Try removing a filter or searching for something else."
              action={
                <Link className="btn btn-primary" href="/shop">
                  See all products
                </Link>
              }
            />
          ) : (
            <>
              <ProductGrid products={result.items} revealFrom={8} />
              <Pagination page={result.page} pages={result.pages} href={(n) => href({ page: n > 1 ? String(n) : undefined })} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
