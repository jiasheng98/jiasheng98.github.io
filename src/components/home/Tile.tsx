"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import type { Project } from "@/content/projects";

import { SceneTile } from "./SceneTile";

/** One project: a square that links to its case study, titled in the corner. */
export function Tile({
  project,
  index,
  live = true,
  onProgress,
  onReady,
}: {
  project: Project;
  index: number;
  /** Whether this tile's 3D scene may run now (see Gallery). */
  live?: boolean;
  /** Load progress and readiness of the tile's live scene, for the page's loading screen. */
  onProgress?: (percent: number) => void;
  onReady?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      href={project.href}
      aria-label={`${project.title}. ${project.tagline} Read the case study.`}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="block outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset"
    >
      <div className="relative aspect-square overflow-hidden bg-[#0A0908]">
        {project.scene ? (
          <SceneTile
            kind={project.scene.kind}
            enabled={live}
            rest={project.scene.rest}
            hover={project.scene.hover}
            hovered={hovered}
            poster={project.image.src}
            alt={project.image.alt}
            onProgress={onProgress}
            onReady={onReady}
          />
        ) : (
          <Image
            src={project.image.src}
            alt={project.image.alt}
            fill
            sizes="(min-width: 768px) 34vw, 100vw"
            preload={index === 0}
            className="object-cover"
          />
        )}
        {/* Soft shade at the foot of the frame, so the title reads over the scene. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/60 to-transparent"
        />
        <h2 className="pointer-events-none absolute bottom-6 left-6 font-[family-name:var(--font-faculty)] text-[clamp(28px,2.6vw,44px)] leading-none tracking-[-0.02em] text-white md:bottom-8 md:left-8">
          {project.title}
        </h2>
      </div>
    </Link>
  );
}
