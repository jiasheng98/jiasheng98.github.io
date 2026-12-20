import type { Metadata } from "next";

import { WorkCaseStudy } from "@/components/case-study/WorkCaseStudy";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { steelcase } from "@/content/work";

export const metadata: Metadata = {
  title: "Steelcase",
  description:
    "Case study: Steelcase's Shopify store across five Asia Pacific markets, designed and coded by Jia Sheng Yeap.",
};

export default function SteelcasePage() {
  return (
    <>
      <SiteHeader external={{ label: "Steelcase store", href: "https://shop.steelcase.com/" }} />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        <WorkCaseStudy study={steelcase} />
      </main>
      <SiteFooter />
    </>
  );
}
