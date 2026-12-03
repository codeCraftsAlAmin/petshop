"use client";

import { ClipboardList, History, LayoutDashboard, Package, PawPrint, Store, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth-provider";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories", icon: Tags },
  { href: "/admin/activity", label: "Activity", icon: History },
];

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center bg-cream-100 px-6">{children}</div>;
}

/** Client-side gate for a friendlier experience. The API checks the ADMIN role on every request regardless. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, pathname, router]);

  if (!ready || !user) {
    return (
      <Frame>
        <div className="w-full max-w-md space-y-3" aria-busy="true" aria-label="Loading">
          <div className="skeleton h-10 w-48" />
          <div className="skeleton h-32 w-full" />
        </div>
      </Frame>
    );
  }
  if (user.role !== "ADMIN") {
    return (
      <Frame>
        <div className="card max-w-md space-y-3 p-8 text-center">
          <h1 className="text-2xl font-extrabold text-aubergine-900">This area is for shop staff</h1>
          <p className="text-ink-soft">Your account doesn’t have access to the admin panel.</p>
          <Link href="/" className="btn btn-primary">
            Back to the shop
          </Link>
        </div>
      </Frame>
    );
  }

  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  return (
    <div className="min-h-dvh bg-cream-100 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="bg-aubergine-900 text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:flex-col lg:items-start lg:gap-6 lg:px-5 lg:py-6">
          <Link href="/admin" className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
            <span className="grid size-9 place-items-center rounded-2xl bg-cyan-400 text-aubergine-950">
              <PawPrint size={20} strokeWidth={2.4} aria-hidden />
            </span>
            Admin
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-aubergine-200 hover:bg-white/10 hover:text-white lg:-ml-3"
          >
            <Store size={16} aria-hidden /> View shop
          </Link>
        </div>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-6">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-bold transition-colors lg:rounded-2xl ${
                isActive(href) ? "bg-cyan-400 text-aubergine-950" : "text-aubergine-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon size={18} aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <p className="hidden px-5 pb-6 text-xs text-aubergine-200/70 lg:block">Signed in as {user.email}</p>
      </aside>
      <main id="main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
