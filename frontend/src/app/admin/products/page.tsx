import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductsAdmin } from "@/components/admin/products-admin";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-40 w-full" aria-busy="true" />}>
      <ProductsAdmin />
    </Suspense>
  );
}
