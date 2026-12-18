"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff } from "lucide-react";

export function DeliveryReveal({ content }: { content: string }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyContent() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setRevealed(true);
    }
  }

  return (
    <div>
      <div
        className="mono"
        style={{
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          color: "var(--ice)",
          fontSize: 12,
          padding: "10px 12px",
          borderRadius: 8,
          background: "rgba(10, 14, 26, 0.45)",
          border: "1px solid var(--line)",
          userSelect: revealed ? "text" : "none",
          filter: revealed ? "none" : "blur(6px)",
          transition: "filter 160ms ease",
        }}
        aria-label={revealed ? "Delivered digital content" : "Hidden digital content"}
      >
        {content}
      </div>
      <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setRevealed((prev) => !prev)}
        >
          {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
          {revealed ? "Hide" : "Reveal"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={copyContent}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
