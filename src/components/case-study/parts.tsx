import Image from "next/image";
import type { ReactNode } from "react";

/*
 * Building blocks shared by every case study: the section frame, screenshots, captions, labels.
 */

export type Section = {
  id: string;
  /** Short name for the section bar. */
  label: string;
  title: string;
  /** The one line a reader should take away from the section. */
  takeaway: string;
};

export type Shot = { src: string; alt: string; w: number; h: number };

/** "01", "02"… for a section's place in the page. */
export const sectionNumber = (sections: Section[], s: Section) =>
  String(sections.indexOf(s) + 1).padStart(2, "0");

/**
 * One section. Default: the takeaway in a sticky left column beside the content. `wide`: the
 * takeaway above, so pictures can use the full width.
 */
export function Block({
  s,
  n,
  wide,
  children,
}: {
  s: Section;
  /** The section's number, as shown in the section bar ("01"). */
  n: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const head = (
    <>
      <p className="flex items-center gap-3">
        <span className="font-mono text-[11px] text-neutral-500 tabular-nums">{n}</span>
        <span
          id={`${s.id}-title`}
          className="font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase"
        >
          {s.title}
        </span>
      </p>
      <p
        className={`mt-4 font-[family-name:var(--font-faculty)] leading-[1.22] font-normal tracking-[-0.02em] text-balance text-white ${
          wide ? "max-w-[30ch] text-[clamp(24px,2.6vw,34px)]" : "text-[clamp(22px,2.2vw,28px)]"
        }`}
      >
        {s.takeaway}
      </p>
    </>
  );
  return (
    <section
      id={s.id}
      aria-labelledby={`${s.id}-title`}
      className={`scroll-mt-36 py-14 md:py-20 lg:py-24 ${
        wide ? "" : "grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16"
      }`}
    >
      {wide ? (
        <div className="mb-10">{head}</div>
      ) : (
        <div className="lg:sticky lg:top-40 lg:self-start">{head}</div>
      )}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A screenshot in a hairline frame. */
export function Frame({
  shot,
  sizes,
  ratio,
  top,
  contain,
}: {
  shot: Shot;
  sizes: string;
  /** Force an aspect ratio; default keeps the image's own. */
  ratio?: string;
  /** When cropping, keep the top rather than the centre. */
  top?: boolean;
  /** Show the whole image, letterboxed, instead of cropping it. */
  contain?: boolean;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-lg border border-white/10 bg-[#111113]"
      style={{ aspectRatio: ratio ?? `${shot.w}/${shot.h}` }}
    >
      <Image
        src={shot.src}
        alt={shot.alt}
        fill
        sizes={sizes}
        className={contain ? "object-contain" : `object-cover ${top ? "object-top" : ""}`}
      />
    </div>
  );
}

export function Caption({ children }: { children: ReactNode }) {
  return (
    <figcaption className="mt-2.5 font-mono text-[10.5px] tracking-[0.12em] text-neutral-500 uppercase">
      {children}
    </figcaption>
  );
}

export function Label({
  children,
  as: Tag = "p",
  className = "",
}: {
  children: ReactNode;
  as?: "p" | "dt";
  className?: string;
}) {
  return (
    <Tag
      className={`font-mono text-[10px] tracking-[0.22em] text-neutral-500 uppercase ${className}`}
    >
      {children}
    </Tag>
  );
}
