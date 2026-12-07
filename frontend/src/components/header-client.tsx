"use client";

import { LogOut, Package, ShoppingBasket, User as UserIcon, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { useCartCount } from "@/lib/cart-store";
import { useAuth } from "./auth-provider";

export function CartLink() {
  const count = useCartCount();
  return (
    <Link href="/cart" className="btn btn-ghost btn-icon relative text-white hover:bg-white/10" aria-label={`Cart${count ? `, ${count} items` : ""}`}>
      <ShoppingBasket size={22} />
      {count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-cyan-400 px-1 text-[11px] font-extrabold leading-5 text-aubergine-950">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export function AccountMenu() {
  const { user, ready, logout } = useAuth();
  if (!ready) return <span className="skeleton ml-1 h-10 w-24 opacity-30" aria-hidden />;
  if (!user) {
    return (
      <Link href="/login" className="btn btn-accent btn-sm ml-1">
        Sign in
      </Link>
    );
  }
  const first = user.full_name.split(" ")[0];
  return (
    <details className="relative ml-1">
      <summary className="btn btn-ghost btn-sm list-none gap-2 text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden">
        <UserIcon size={18} aria-hidden />
        <span className="hidden max-w-24 truncate sm:inline">{first}</span>
      </summary>
      <div className="absolute right-0 top-12 w-56 rounded-2xl bg-aubergine-900 p-2 text-sm font-semibold shadow-lift">
        {user.role === "ADMIN" ? (
          <Link href="/admin" target="_blank" rel="noopener" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-cyan-300 hover:bg-white/10">
            <LayoutDashboard size={17} aria-hidden /> Admin panel
          </Link>
        ) : null}
        <Link href="/orders" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-white/10">
          <Package size={17} aria-hidden /> My orders
        </Link>
        <Link href="/account" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-white/10">
          <UserIcon size={17} aria-hidden /> Account
        </Link>
        <button type="button" onClick={() => void logout()} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-white/10">
          <LogOut size={17} aria-hidden /> Sign out
        </button>
      </div>
    </details>
  );
}
