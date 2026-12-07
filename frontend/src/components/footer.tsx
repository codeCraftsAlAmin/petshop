import { MessageCircle, Truck, Wallet } from "lucide-react";
import Link from "next/link";
import { Logo } from "./header";

export function Footer({ shopName, whatsapp }: { shopName: string; whatsapp: string }) {
  const number = whatsapp.replace(/\D/g, "");
  return (
    <footer className="mt-20 bg-aubergine-900 text-aubergine-200">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo name={shopName} size="lg" />
          <p className="max-w-sm text-sm leading-relaxed">
            Pet food, accessories and care supplies for cats, dogs and birds, delivered across Sylhet. Order here, confirm on WhatsApp, pay when it arrives.
          </p>
          {number ? (
            <a
              href={`https://wa.me/${number}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-accent btn-sm"
            >
              <MessageCircle size={16} aria-hidden /> Chat on WhatsApp
            </a>
          ) : null}
        </div>
        <nav aria-label="Shop links" className="space-y-2 text-sm">
          <p className="mb-3 font-extrabold uppercase tracking-wider text-white">Shop</p>
          {[
            ["/shop?pet_type=cat", "Cat supplies"],
            ["/shop?pet_type=dog", "Dog supplies"],
            ["/shop?pet_type=bird", "Bird supplies"],
            ["/shop?group=hygiene", "Hygiene & healthcare"],
          ].map(([href, label]) => (
            <Link key={href} href={href!} className="block hover:text-cyan-300">
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Account links" className="space-y-2 text-sm">
          <p className="mb-3 font-extrabold uppercase tracking-wider text-white">Your account</p>
          <Link href="/orders" className="block hover:text-cyan-300">
            My orders
          </Link>
          <Link href="/account" className="block hover:text-cyan-300">
            Profile & password
          </Link>
          <Link href="/cart" className="block hover:text-cyan-300">
            Cart
          </Link>
          <p className="flex items-center gap-2 pt-3 text-aubergine-200/80">
            <Wallet size={16} aria-hidden /> Cash on Delivery
          </p>
          <p className="flex items-center gap-2 text-aubergine-200/80">
            <Truck size={16} aria-hidden /> Delivery in Sylhet
          </p>
        </nav>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-aubergine-200/70">
        © {new Date().getFullYear()} {shopName}. All rights reserved.
      </div>
    </footer>
  );
}
