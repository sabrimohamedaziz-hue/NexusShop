"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type Phase = "idle" | "loading" | "done";

function ProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const activeRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const doneTimerRef = useRef<number | undefined>(undefined);

  const clearPending = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const finish = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearPending();
    window.clearTimeout(doneTimerRef.current);
    setProgress(100);
    setPhase("done");
    doneTimerRef.current = window.setTimeout(() => {
      setPhase("idle");
      setProgress(0);
    }, 380);
  }, [clearPending]);

  const start = useCallback(() => {
    window.clearTimeout(doneTimerRef.current);
    if (activeRef.current) return;
    activeRef.current = true;
    setPhase("loading");
    setProgress(14);
    ([[200, 34], [550, 54], [1000, 70], [1700, 84]] as const).forEach(([delay, value]) => {
      timersRef.current.push(
        window.setTimeout(() => setProgress((current) => (current < value ? value : current)), delay),
      );
    });
    timersRef.current.push(window.setTimeout(() => finish(), 9000));
  }, [finish]);

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    finish();
  }, [routeKey, finish]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      const targetAttr = anchor.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname + url.search === window.location.pathname + window.location.search) return;
      start();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", start);
      clearPending();
      window.clearTimeout(doneTimerRef.current);
    };
  }, [start, clearPending]);

  return (
    <div
      className={`route-progress${phase === "loading" ? " is-loading" : phase === "done" ? " is-done" : ""}`}
      aria-hidden="true"
    >
      <span className="route-progress-bar" style={{ transform: `scaleX(${progress / 100})` }} />
    </div>
  );
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <ProgressBar />
    </Suspense>
  );
}
