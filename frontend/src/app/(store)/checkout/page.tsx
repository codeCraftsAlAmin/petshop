import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/require-auth";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <PageTitle title="Checkout" subtitle="Cash on delivery. We confirm on WhatsApp." />
      <RequireAuth>
        <CheckoutForm />
      </RequireAuth>
    </div>
  );
}
