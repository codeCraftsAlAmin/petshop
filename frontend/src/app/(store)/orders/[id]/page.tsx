import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { OrderDetailView } from "@/components/shop/order-detail-view";

export const metadata: Metadata = { title: "Order", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <RequireAuth>
        <OrderDetailView id={id} />
      </RequireAuth>
    </div>
  );
}
