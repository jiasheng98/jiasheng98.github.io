"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import type { Project } from "@/content/projects";

import { SceneTile } from "./SceneTile";

/** One project: a square that links to its case study, with a quiet caption underneath. */
export function Tile({ project, index }: { project: Project; index: number }) {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      href={project.href}
      aria-label={`${project.title}. ${project.tagline} Read the case study.`}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="block rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-8 focus-visible:ring-offset-[#0A0908]"
    >
      <div className="relative aspect-square overflow-hidden rounded-[14px] bg-[#121110]">
        {project.scene ? (
          <SceneTile
            rest={project.scene.rest}
            hover={project.scene.hover}
            hovered={hovered}
            poster={project.image.src}
            alt={project.image.alt}
          />
        ) : (
          <Image
            src={project.image.src}
            alt={project.image.alt}
            fill
            sizes="(min-width: 768px) 600px, 100vw"
            preload={index === 0}
            className="object-cover"
          />
        )}
        {/* Hairline edge over the image. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset"
        />
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-4 text-[14px]">
        <p className="min-w-0 truncate">
          <span className="font-medium text-white">{project.title}</span>
          <span className="ml-2 text-neutral-500">{project.tagline}</span>
        </p>
        <span className="shrink-0 font-mono text-[11px] tracking-[0.18em] text-neutral-500 tabular-nums">
          {String(index + 1).padStart(2, "0")} · {project.year}
        </span>
      </div>
    </Link>
  );
}
