import { ArrowRight, BadgeCheck, Bird, Cat, Dog, MessageCircle, ShoppingBasket, Truck, Wallet } from "lucide-react";
import Link from "next/link";
import { ProductGrid } from "@/components/product-card";
import { Typewriter } from "@/components/typewriter";
import { Reveal } from "@/components/reveal";
import { GROUP_LABELS } from "@/lib/format";
import { getCategories, getProducts } from "@/lib/server-api";
import type { Group } from "@/lib/types";

// Rebuilt in the background at most once a minute: visitors get a static page from the CDN.
export const revalidate = 60;

const PETS = [
  { href: "/shop?pet_type=cat", label: "Cats", Icon: Cat, text: "Food, litter & toys" },
  { href: "/shop?pet_type=dog", label: "Dogs", Icon: Dog, text: "Meals, leashes & beds" },
  { href: "/shop?pet_type=bird", label: "Birds", Icon: Bird, text: "Seeds, cages & care" },
];

const STEPS = [
  { Icon: ShoppingBasket, title: "Add to cart", text: "Browse and pick what your pet needs." },
  { Icon: MessageCircle, title: "Send on WhatsApp", text: "Your order opens in WhatsApp, ready to send." },
  { Icon: BadgeCheck, title: "We confirm", text: "We check stock and confirm your delivery details." },
  { Icon: Wallet, title: "Pay on delivery", text: "Pay cash when your order arrives at your door." },
];

export default async function HomePage() {
  const [categories, featured] = await Promise.all([getCategories(), getProducts({ featured: "true", page_size: 8 })]);
  const groups = (["food", "accessories", "hygiene"] as Group[]).map((g) => ({
    group: g,
    items: (categories ?? []).filter((c) => c.group === g && c.product_count > 0),
  }));

  return (
    <>
      <section className="relative overflow-hidden bg-aubergine-800 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-aubergine-700/70 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 size-80 rounded-full bg-cyan-400/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <p className="badge bg-cyan-400 text-aubergine-950">Delivering across Sylhet</p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              <Typewriter text="Everything your pet needs, at your door." />
            </h1>
            <p className="mt-5 max-w-xl text-lg text-aubergine-200">
              Quality food, toys and care supplies for cats, dogs and birds. Order in a minute, confirm on WhatsApp and pay when it arrives.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop" className="btn btn-accent">
                Shop now <ArrowRight size={18} aria-hidden />
              </Link>
              <Link href="/shop?group=food" className="btn border-white/40 text-white hover:bg-white/10">
                Pet food
              </Link>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-aubergine-200">
              <li className="flex items-center gap-2">
                <Wallet size={16} className="text-cyan-400" aria-hidden /> Cash on Delivery
              </li>
              <li className="flex items-center gap-2">
                <MessageCircle size={16} className="text-cyan-400" aria-hidden /> Confirm on WhatsApp
              </li>
              <li className="flex items-center gap-2">
                <Truck size={16} className="text-cyan-400" aria-hidden /> Local delivery
              </li>
            </ul>
          </div>
          <ul className="grid grid-cols-3 gap-3 md:grid-cols-1" aria-label="Shop by pet">
            {PETS.map(({ href, label, Icon, text }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex flex-col items-center gap-2 rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 transition hover:bg-white/15 md:flex-row md:gap-4 md:p-5 md:text-left"
                >
                  <span className="grid size-14 place-items-center rounded-2xl bg-cyan-400 text-aubergine-950 transition-transform group-hover:-rotate-6">
                    <Icon size={30} strokeWidth={1.8} aria-hidden />
                  </span>
                  <span>
                    <span className="block text-lg font-extrabold">{label}</span>
                    <span className="hidden text-sm text-aubergine-200 sm:block">{text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <Reveal className="mb-6 flex items-end justify-between gap-4">
          <h2 className="text-2xl font-extrabold tracking-tight text-aubergine-900 sm:text-3xl">Popular right now</h2>
          <Link href="/shop" className="text-sm font-bold text-cyan-700 underline-offset-4 hover:underline">
            See everything
          </Link>
        </Reveal>
        {featured && featured.items.length > 0 ? (
          <ProductGrid products={featured.items} revealFrom={4} />
        ) : (
          <div className="card px-6 py-12 text-center text-ink-soft">
            {featured === null ? "The shop is waking up. Please refresh in a few seconds." : "New products are on their way."}
          </div>
        )}
      </section>

      {groups.some((g) => g.items.length > 0) ? (
        <section className="bg-cream-200/60 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <Reveal>
              <h2 className="mb-8 text-2xl font-extrabold tracking-tight text-aubergine-900 sm:text-3xl">Shop by category</h2>
            </Reveal>
            <div className="grid gap-5 md:grid-cols-3">
              {groups
                .filter((g) => g.items.length > 0)
                .map(({ group, items }, i) => (
                  <Reveal key={group} delay={i * 110} className="card p-6">
                    <h3 className="text-lg font-extrabold text-aubergine-800">{GROUP_LABELS[group]}</h3>
                    <ul className="mt-4 space-y-1">
                      {items.map((c) => (
                        <li key={c.id}>
                          <Link
                            href={`/shop?category=${c.slug}`}
                            className="flex items-center justify-between rounded-xl px-3 py-2 font-semibold transition-colors hover:bg-aubergine-100"
                          >
                            <span>{c.name}</span>
                            <span className="text-xs font-bold text-ink-soft">{c.product_count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Reveal>
                ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <Reveal>
          <h2 className="text-center text-2xl font-extrabold tracking-tight text-aubergine-900 sm:text-3xl">How ordering works</h2>
        </Reveal>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ Icon, title, text }, i) => (
            <Reveal as="li" key={title} delay={i * 110} className="card relative p-6 pt-8">
              <span className="absolute -top-4 left-6 grid size-9 place-items-center rounded-full bg-aubergine-800 text-sm font-extrabold text-white">
                {i + 1}
              </span>
              <Icon size={28} className="text-cyan-700" aria-hidden />
              <h3 className="mt-3 font-extrabold text-aubergine-900">{title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{text}</p>
            </Reveal>
          ))}
        </ol>
      </section>
    </>
  );
}
