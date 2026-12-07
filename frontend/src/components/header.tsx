import { Menu, Search } from "lucide-react";
import Link from "next/link";
import { AccountMenu, CartLink } from "./header-client";

const NAV = [
  { href: "/shop?pet_type=cat", label: "Cats" },
  { href: "/shop?pet_type=dog", label: "Dogs" },
  { href: "/shop?pet_type=bird", label: "Birds" },
  { href: "/shop?group=food", label: "Food" },
  { href: "/shop?group=accessories", label: "Accessories" },
  { href: "/shop?group=hygiene", label: "Hygiene" },
];

export function Logo({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  return (
    <Link href="/" className="inline-flex items-center" aria-label={`${name} — home`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.webp"
        alt={name}
        width={640}
        height={171}
        className={size === "lg" ? "h-14 w-auto" : "h-10 w-auto"}
        decoding="async"
      />
    </Link>
  );
}

export function Header({ shopName }: { shopName: string }) {
  return (
    <header className="sticky top-0 z-40 bg-aubergine-800 text-white shadow-[0_1px_0_rgb(255_255_255/0.08)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <details className="group relative lg:hidden">
          <summary className="btn btn-ghost btn-icon list-none text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden" aria-label="Menu">
            <Menu size={22} />
          </summary>
          <nav className="absolute left-0 top-12 w-60 rounded-2xl bg-aubergine-900 p-2 shadow-lift" aria-label="Shop menu">
            <Link href="/shop" className="block rounded-xl px-4 py-2.5 font-bold hover:bg-white/10">
              All products
            </Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="block rounded-xl px-4 py-2.5 font-semibold text-aubergine-200 hover:bg-white/10 hover:text-white">
                {n.label}
              </Link>
            ))}
          </nav>
        </details>

        <Logo name={shopName} />

        <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Shop">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3 py-2 text-sm font-semibold text-aubergine-200 transition-colors hover:bg-white/10 hover:text-white">
              {n.label}
            </Link>
          ))}
        </nav>

        <form action="/shop" method="get" role="search" className="ml-auto hidden max-w-xs flex-1 md:block">
          <label htmlFor="site-search" className="sr-only">
            Search products
          </label>
          <div className="relative">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-aubergine-500" aria-hidden />
            <input
              id="site-search"
              name="q"
              type="search"
              maxLength={80}
              placeholder="Search food, toys, litter…"
              className="h-10 w-full rounded-full border-0 bg-white pl-10 pr-4 text-sm text-ink placeholder:text-[#9a8a9e] focus-visible:outline-cyan-400"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link href="/shop" className="btn btn-ghost btn-icon text-white hover:bg-white/10 md:hidden" aria-label="Search products">
            <Search size={20} />
          </Link>
          <CartLink />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
