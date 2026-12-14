import type { Metadata } from "next";

import { CaseStudy } from "@/components/case-study/CaseStudy";
import { ExplodedView } from "@/components/exploded/ExplodedView";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "GPTChart.ai",
  description:
    "Case study: GPTChart.ai, an AI chart analyst for crypto, forex and stocks. Designed and built by Jia Sheng Yeap.",
};

export default function GptChartPage() {
  return (
    <>
      <SiteHeader external={{ label: "GPTChart.ai", href: "https://gptchart.ai" }} />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        {/* The whole first view — desk, push-in, showcase, teardown — is one scroll scene. */}
        <ExplodedView />
        {/* The same story written out flat: skimmable, linkable, easy to present from. */}
        <CaseStudy />
      </main>
      <SiteFooter />
    </>
  );
}
