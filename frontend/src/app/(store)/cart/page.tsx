import type { Metadata } from "next";
import { CartView } from "@/components/shop/cart-view";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <PageTitle title="Your cart" subtitle="Prices and stock are checked again when you order." />
      <CartView />
    </div>
  );
}
