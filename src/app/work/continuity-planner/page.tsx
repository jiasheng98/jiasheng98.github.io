import type { Metadata } from "next";

import { WorkCaseStudy } from "@/components/case-study/WorkCaseStudy";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { continuity } from "@/content/work";

export const metadata: Metadata = {
  title: "AI Continuity Planner",
  description:
    "Case study: an AI-assisted business-continuity planner for a Japanese life insurer's small-business customers, designed and built by Jia Sheng Yeap at EPAM Systems.",
};

/** EPAM client work under NDA: no client names, no link out. */
export default function ContinuityPlannerPage() {
  return (
    <>
      <SiteHeader />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        <WorkCaseStudy study={continuity} />
      </main>
      <SiteFooter />
    </>
  );
}
