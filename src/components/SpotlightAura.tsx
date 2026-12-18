"use client";

import { useEffect } from "react";

const SELECTOR =
  ".product-card, .category-card, .trust-card, .stat-card, .shelf-tile, .promo";

export function SpotlightAura() {
  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    let frame = 0;
    let lastX = 0;
    let lastY = 0;
    let activeTarget: HTMLElement | null = null;

    const update = () => {
      frame = 0;
      const target = activeTarget;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty("--mx", `${(lastX - rect.left).toFixed(1)}px`);
      target.style.setProperty("--my", `${(lastY - rect.top).toFixed(1)}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const el =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(SELECTOR)
          : null;
      if (!el) {
        if (activeTarget) {
          activeTarget.classList.remove("is-spotlight");
          activeTarget = null;
        }
        return;
      }
      if (activeTarget && activeTarget !== el) {
        activeTarget.classList.remove("is-spotlight");
      }
      activeTarget = el;
      el.classList.add("is-spotlight");
      lastX = event.clientX;
      lastY = event.clientY;
      if (!frame) frame = requestAnimationFrame(update);
    };

    const onPointerLeave = () => {
      if (activeTarget) {
        activeTarget.classList.remove("is-spotlight");
        activeTarget = null;
      }
    };

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
      activeTarget?.classList.remove("is-spotlight");
    };
  }, []);

  return null;
}
