"use client";

import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";

/** Closes the panel on a tap outside it or on Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

const ICON_BTN = "btn btn-icon text-white active:bg-white/10";

export function MobileMenu({ links }: { links: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(ref, open, close);
  return (
    <div ref={ref} className="relative lg:hidden">
      <button type="button" className={ICON_BTN} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      {open ? (
        <nav className="absolute left-0 top-12 z-50 w-60 rounded-2xl bg-aubergine-900 p-2 shadow-lift" aria-label="Shop menu">
          <Link href="/shop" onClick={close} className="block rounded-xl px-4 py-2.5 font-bold active:bg-white/10">
            All products
          </Link>
          {links.map((n) => (
            <Link key={n.href} href={n.href} onClick={close} className="block rounded-xl px-4 py-2.5 font-semibold text-aubergine-200 active:bg-white/10">
              {n.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

/** Phone/tablet search: the icon opens a search bar under the header instead of jumping to the product list. */
export function MobileSearch() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const close = () => setOpen(false);
  useDismiss(ref, open, close);
  return (
    <div ref={ref} className="contents md:hidden">
      <button type="button" className={ICON_BTN} aria-label={open ? "Close search" : "Search products"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? <X size={20} /> : <Search size={20} />}
      </button>
      {open ? (
        <form
          role="search"
          className="absolute inset-x-0 top-full z-50 bg-aubergine-900 px-4 py-3 shadow-lift"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            close();
            router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
          }}
        >
          <label htmlFor="m-search" className="sr-only">
            Search products
          </label>
          <div className="relative">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-aubergine-500" aria-hidden />
            <input
              id="m-search"
              name="q"
              type="search"
              maxLength={80}
              autoFocus
              enterKeyHint="search"
              placeholder="Search food, toys, litter…"
              className="h-11 w-full rounded-full border-0 bg-white pl-10 pr-4 text-base text-ink placeholder:text-[#9a8a9e] focus-visible:outline-cyan-400"
            />
          </div>
        </form>
      ) : null}
    </div>
  );
}
