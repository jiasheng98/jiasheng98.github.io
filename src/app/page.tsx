import { About } from "@/components/home/About";
import { Gallery } from "@/components/home/Gallery";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="top" className="flex-1 bg-[#0A0908] text-[#F4F4F0]">
        <Gallery />
        <About />
      </main>
      <SiteFooter />
    </>
  );
}
