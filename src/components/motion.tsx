"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Scroll reveals. Elements marked data-reveal rise in once, the first time they are scrolled to.
 * Only content below the first screen is ever hidden, and only once this script is running,
 * so nothing stays invisible without JavaScript or for people who prefer reduced motion.
 */
export function Motion() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.reveal = "in"; seen.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    const marked = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal="in"])')];
    for (const el of marked) if (el.getBoundingClientRect().top > innerHeight) { el.dataset.reveal = "wait"; seen.observe(el); }
    return () => { seen.disconnect(); for (const el of marked) if (el.dataset.reveal === "wait") el.dataset.reveal = ""; };
  }, [path]);
  useEffect(() => {
    const mark = () => { document.documentElement.toggleAttribute("data-scrolled", scrollY > 8); };
    mark(); addEventListener("scroll", mark, { passive: true });
    return () => removeEventListener("scroll", mark);
  }, []);
  return null;
}
