import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/require-auth";
import { OrdersView } from "@/components/shop/orders-view";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "My orders", robots: { index: false } };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const n = Math.min(Math.max(Number.parseInt(page ?? "1", 10) || 1, 1), 1000);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <PageTitle title="My orders" />
      <RequireAuth>
        <OrdersView page={n} />
      </RequireAuth>
    </div>
  );
}
