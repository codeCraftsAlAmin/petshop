import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SmoothScroll } from "@/components/smooth-scroll";
import { getSettings } from "@/lib/server-api";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <SmoothScroll>
      <Header shopName={settings?.shop_name || "PetMart"} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer shopName={settings?.shop_name || "PetMart"} whatsapp={settings?.whatsapp_number || ""} />
    </SmoothScroll>
  );
}
