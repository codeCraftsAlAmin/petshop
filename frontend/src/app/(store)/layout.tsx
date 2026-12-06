import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SmoothScroll } from "@/components/smooth-scroll";
import { getSettings } from "@/lib/server-api";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <SmoothScroll>
      <Header shopName={settings?.shop_name || "Petshop Sylhet"} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer shopName={settings?.shop_name || "Petshop Sylhet"} whatsapp={settings?.whatsapp_number || ""} />
    </SmoothScroll>
  );
}
