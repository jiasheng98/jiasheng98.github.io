import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LAYERS, PLANE_H, PLANE_W } from "@/components/exploded/layers";

/**
 * Renders one layer plane at its native size, alone, so `npm run render:layers` can capture it
 * as a texture for the 3D scene. Not linked from anywhere and not indexed.
 */

export const dynamicParams = false;
export const metadata: Metadata = { robots: { index: false, follow: false } };

export function generateStaticParams() {
  return LAYERS.map((layer) => ({ id: layer.id }));
}

export default async function PlanePage({ params }: PageProps<"/lab/planes/[id]">) {
  const { id } = await params;
  const layer = LAYERS.find((l) => l.id === id);
  if (!layer) notFound();
  const { Plane } = layer;

  return (
    <div
      id="plane"
      className="relative overflow-hidden"
      style={{ width: PLANE_W, height: PLANE_H }}
    >
      <Plane />
    </div>
  );
}
