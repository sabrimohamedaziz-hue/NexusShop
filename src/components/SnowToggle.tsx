"use client";

import { useEffect, useState } from "react";
import { Snowflake } from "lucide-react";

const STORAGE_KEY = "nexus:snow";

export function SnowToggle() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "off") {
        setEnabled(false);
        document.documentElement.dataset.snow = "off";
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  function toggle() {
    const next = !enabled;
    setEnabled(next);
    if (next) {
      delete document.documentElement.dataset.snow;
    } else {
      document.documentElement.dataset.snow = "off";
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <button
      type="button"
      className={`snow-toggle${enabled ? " is-on" : ""}`}
      onClick={toggle}
      aria-pressed={enabled}
      title={enabled ? "Pause snowfall effect" : "Enable snowfall effect"}
    >
      <Snowflake size={12} />
      <span>Snow {enabled ? "On" : "Off"}</span>
    </button>
  );
}
