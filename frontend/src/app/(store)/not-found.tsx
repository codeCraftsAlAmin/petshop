import { PawPrint } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
      <PawPrint size={56} className="text-aubergine-500" aria-hidden />
      <h1 className="text-4xl font-extrabold text-aubergine-900">We couldn’t find that page</h1>
      <p className="text-ink-soft">It may have moved, or the product is no longer sold.</p>
      <Link href="/shop" className="btn btn-primary">
        Browse the shop
      </Link>
    </div>
  );
}
