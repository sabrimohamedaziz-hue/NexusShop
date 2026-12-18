"use client";

import { useEffect } from "react";

export function HeaderState() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      header.classList.toggle("is-scrolled", y > 12);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      header.style.setProperty("--scroll-progress", Math.min(1, Math.max(0, y / max)).toFixed(4));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      header.classList.remove("is-scrolled");
      header.style.removeProperty("--scroll-progress");
    };
  }, []);

  return null;
}
