"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function RevealController() {
  const pathname = usePathname();

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canAnimate = typeof IntersectionObserver !== "undefined" && typeof Element.prototype.animate === "function";

    if (reduce) return;

    if (!canAnimate) {
      document.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    const revealed = new WeakSet<Element>();
    const reveal = (el: HTMLElement, instant = false) => {
      if (revealed.has(el)) return;
      revealed.add(el);
      observer.unobserve(el);
      el.classList.add("is-revealed");
      if (instant) return;
      const delay = Number.parseFloat(getComputedStyle(el).getPropertyValue("--reveal-delay")) || 0;
      el.animate(
        [
          { opacity: 0.01, translate: "0 20px", scale: "0.99" },
          { opacity: 1, translate: "0 0", scale: "1" },
        ],
        { duration: 520, delay: Math.min(delay, 260), easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" },
      );
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) reveal(entry.target as HTMLElement);
        }
      },
      { rootMargin: "40px 0px 40px 0px", threshold: 0.01 },
    );

    const scan = () => {
      const vh = window.innerHeight || 900;
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        if (revealed.has(el)) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < vh * 1.15 && rect.bottom > -100) {
          reveal(el);
        } else {
          observer.observe(el);
        }
      });
    };

    scan();
    const safetyTimer = window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        if (!revealed.has(el)) reveal(el, true);
      });
    }, 650);
    const mutations = new MutationObserver(scan);
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(safetyTimer);
      observer.disconnect();
      mutations.disconnect();
    };
  }, [pathname]);

  return null;
}
