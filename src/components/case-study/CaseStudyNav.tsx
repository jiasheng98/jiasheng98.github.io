"use client";

import { useEffect, useRef, useState } from "react";

type Item = { id: string; label: string };

/**
 * Sticky section bar under the site header. Highlights the section being read, and on narrow
 * screens keeps the active chip scrolled into view.
 */
export function CaseStudyNav({ items }: { items: Item[] }) {
  const [active, setActive] = useState(items[0]?.id);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => el !== null);
    // A section counts as "being read" once it crosses a line ~30% down the viewport.
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting);
        if (hit.length) setActive(hit[0].target.id);
      },
      { rootMargin: "-30% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  useEffect(() => {
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (!list || !chip) return;
    // Scroll the bar only — never the page.
    list.scrollTo({ left: chip.offsetLeft - 24, behavior: "smooth" });
  }, [active]);

  return (
    // The ::before strip fills the space behind the site header once the bar sticks, so the page
    // doesn't scroll visibly under the header's transparent fade.
    <nav
      aria-label="Case study sections"
      className="sticky top-16 z-40 -mx-6 border-y border-white/10 bg-[#0A0908]/85 backdrop-blur-md before:absolute before:inset-x-0 before:bottom-full before:h-16 before:bg-[#0A0908] md:-mx-12"
    >
      <div className="mx-auto flex max-w-[1180px] items-center gap-6 md:px-12 xl:px-0">
        <ol
          ref={listRef}
          className="flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto px-6 py-2.5 md:px-0"
        >
          {items.map((item, i) => {
            const on = item.id === active;
            return (
              <li key={item.id} data-id={item.id} className="shrink-0">
                <a
                  href={`#${item.id}`}
                  aria-current={on ? "location" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] transition ${
                    on ? "bg-white/10 text-white" : "text-neutral-500 hover:text-neutral-200"
                  }`}
                >
                  <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {item.label}
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
