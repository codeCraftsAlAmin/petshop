import Link from "next/link";
import { PET_LABELS } from "@/lib/format";
import type { Product } from "@/lib/types";
import { QuickAdd } from "./add-to-cart";
import { ProductImage } from "./product-image";
import { Price } from "./ui";
import { Reveal } from "@/components/reveal";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  return (
    <article className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
      <Link href={`/product/${product.slug}`} className="relative block aspect-square overflow-hidden bg-cream-200" tabIndex={-1} aria-hidden>
        <ProductImage
          src={product.image_url}
          alt=""
          pet={product.pet_type}
          sizes="(min-width:1024px) 22vw, (min-width:640px) 30vw, 46vw"
          priority={priority}
          className="transition-transform duration-300 group-hover:scale-105"
        />
        {!product.in_stock ? <span className="badge absolute left-3 top-3 bg-aubergine-900 text-white">Sold out</span> : null}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-cyan-700">
          {PET_LABELS[product.pet_type]} · {product.category.name}
        </p>
        <h3 className="line-clamp-2 min-h-[2.8em] font-bold leading-snug text-aubergine-900">
          <Link href={`/product/${product.slug}`} className="after:absolute after:inset-0 after:content-none hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.in_stock ? (
          <p className={`mt-auto text-xs font-bold ${product.stock <= 5 ? "text-warn" : "text-ink-soft"}`}>
            {product.stock <= 5 ? `Only ${product.stock} left` : `${product.stock} in stock`}
          </p>
        ) : null}
        <div className={`flex items-end justify-between gap-2 ${product.in_stock ? "" : "mt-auto"}`}>
          <Price price={product.price} compareAt={product.compare_at_price} />
          <QuickAdd product={product} />
        </div>
      </div>
    </article>
  );
}

/** `revealFrom`: cards from this position on ease in as they scroll into view (keep the first row instant for fast loading). */
export function ProductGrid({ products, revealFrom = Number.POSITIVE_INFINITY }: { products: Product[]; revealFrom?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
      {products.map((p, i) =>
        i >= revealFrom ? (
          <Reveal key={p.id} as="li" delay={(i % 4) * 90} className="flex *:min-w-0 *:flex-1">
            <ProductCard product={p} priority={false} />
          </Reveal>
        ) : (
          <li key={p.id} className="contents">
            <ProductCard product={p} priority={i < 4} />
          </li>
        ),
      )}
    </ul>
  );
}
