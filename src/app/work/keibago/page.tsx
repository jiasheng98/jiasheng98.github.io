import type { Metadata } from "next";

import { KeibaGoCaseStudy } from "@/components/keibago/KeibaGoCaseStudy";
import { RaceView } from "@/components/keibago/RaceView";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "KeibaGo.ai",
  description:
    "Case study: KeibaGo.ai, an AI analyst for Japanese horse racing and the betting bots built on it. Designed and built by Jia Sheng Yeap.",
};

export default function KeibaGoPage() {
  return (
    <>
      <SiteHeader external={{ label: "KeibaGo.ai", href: "https://keibago.ai" }} />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        {/* The whole first view — a field of horses in a studio, and one race followed through — is one scroll scene. */}
        <RaceView />
        {/* The same story written out flat, with the analysis service and the bots drawn out. */}
        <KeibaGoCaseStudy />
      </main>
      <SiteFooter />
    </>
  );
}
