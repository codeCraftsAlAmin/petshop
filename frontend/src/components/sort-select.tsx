"use client";

import { useRouter } from "next/navigation";

/** The only client-side piece of the shop page: changing the sort order reloads with the new URL. */
export function SortSelect({ value, params }: { value: string; params: Record<string, string> }) {
  const router = useRouter();
  return (
    <>
      <label htmlFor="sort" className="sr-only">
        Sort by
      </label>
      <select
        id="sort"
        className="field !min-h-10 !w-auto !py-1 text-sm font-semibold"
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          next.set("sort", e.target.value);
          next.delete("page");
          router.push(`/shop?${next.toString()}`);
        }}
      >
        <option value="newest">Newest</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
        <option value="name">Name A–Z</option>
      </select>
    </>
  );
}
