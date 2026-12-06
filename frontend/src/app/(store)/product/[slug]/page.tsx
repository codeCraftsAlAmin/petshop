import { BadgeCheck, MessageCircle, Truck, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/add-to-cart";
import { ProductGrid } from "@/components/product-card";
import { ProductImage } from "@/components/product-image";
import { Price } from "@/components/ui";
import { GROUP_LABELS, PET_LABELS } from "@/lib/format";
import { getProduct } from "@/lib/server-api";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.description.slice(0, 155) || `${product.name} at Petshop Sylhet`,
    openGraph: product.image_url ? { images: [product.image_url] } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  // JSON-LD helps search engines show price and stock. "<" is escaped so the data can never close the script tag.
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.image_url ?? undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "BDT",
      price: product.price,
      availability: product.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  }).replace(/</g, "\\u003c");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-soft">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/shop" className="hover:text-aubergine-800 hover:underline">
              Shop
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/shop?category=${product.category.slug}`} className="hover:text-aubergine-800 hover:underline">
              {product.category.name}
            </Link>
          </li>
        </ol>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 lg:gap-14">
        <div className="card relative aspect-square overflow-hidden">
          <ProductImage src={product.image_url} alt={product.name} pet={product.pet_type} sizes="(min-width:768px) 50vw, 100vw" priority />
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-cyan-700">
              {PET_LABELS[product.pet_type]} · {GROUP_LABELS[product.category.group]}
            </p>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-aubergine-900 sm:text-4xl">{product.name}</h1>
            <Price price={product.price} compareAt={product.compare_at_price} size="lg" />
          </div>

          <AddToCart product={product} />

          <ul className="grid gap-3 rounded-3xl bg-aubergine-100 p-5 text-sm font-semibold text-aubergine-800 sm:grid-cols-3">
            <li className="flex items-center gap-2">
              <Wallet size={18} aria-hidden /> Cash on Delivery
            </li>
            <li className="flex items-center gap-2">
              <MessageCircle size={18} aria-hidden /> Confirm on WhatsApp
            </li>
            <li className="flex items-center gap-2">
              <Truck size={18} aria-hidden /> Delivered in Sylhet
            </li>
          </ul>

          {product.description ? (
            <section aria-labelledby="about">
              <h2 id="about" className="mb-2 flex items-center gap-2 text-lg font-extrabold text-aubergine-900">
                <BadgeCheck size={20} className="text-cyan-700" aria-hidden /> About this product
              </h2>
              {/* Plain text only: React escapes it, and line breaks are kept. */}
              <p className="whitespace-pre-line leading-relaxed text-ink-soft">{product.description}</p>
            </section>
          ) : null}
        </div>
      </div>

      {product.related.length > 0 ? (
        <section className="mt-16" aria-labelledby="related">
          <h2 id="related" className="mb-6 text-2xl font-extrabold tracking-tight text-aubergine-900">
            You might also like
          </h2>
          <ProductGrid products={product.related.slice(0, 4)} revealFrom={0} />
        </section>
      ) : null}
    </div>
  );
}
