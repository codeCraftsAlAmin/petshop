import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/components/auth-provider";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

// One self-hosted variable font (SIL Open Font License): no third-party requests, no layout shift.
const body = localFont({
  src: "../fonts/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-body",
  weight: "200 800",
  display: "swap",
});

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "Petshop Sylhet — pet food & supplies",
    template: "%s · Petshop Sylhet",
  },
  description:
    "Cat, dog and bird food, accessories and hygiene supplies in Sylhet. Order online, confirm on WhatsApp, pay with Cash on Delivery.",
  openGraph: { type: "website", siteName: "Petshop Sylhet", locale: "en_BD" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#3a1742",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={body.variable}>
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-cyan-400 focus:px-4 focus:py-2 focus:font-bold focus:text-aubergine-950"
        >
          Skip to content
        </a>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
