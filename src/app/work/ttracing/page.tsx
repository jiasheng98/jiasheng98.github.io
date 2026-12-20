import type { Metadata } from "next";

import { WorkCaseStudy } from "@/components/case-study/WorkCaseStudy";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ttracing } from "@/content/work";

export const metadata: Metadata = {
  title: "TTRacing",
  description:
    "Case study: TTRacing, a gaming-chair brand's Shopify store, campaigns and creative direction, by Jia Sheng Yeap.",
};

export default function TTRacingPage() {
  return (
    <>
      <SiteHeader external={{ label: "TTRacing", href: "https://ttracing.my/" }} />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        <WorkCaseStudy study={ttracing} />
      </main>
      <SiteFooter />
    </>
  );
}
