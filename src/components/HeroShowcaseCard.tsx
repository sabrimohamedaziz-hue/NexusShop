"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";

type Props = {
  slug: string;
  name: string;
  category: string;
  imageUrl: string | null;
  priceLabel: string;
  compareAtLabel: string | null;
  discount: number | null;
  platform: string | null;
  deliveryType: "manual" | "automatic";
  availabilityLabel: string;
  isAvailable: boolean;
};

export function HeroShowcaseCard({
  slug,
  name,
  category,
  imageUrl,
  priceLabel,
  compareAtLabel,
  discount,
  platform,
  deliveryType,
  availabilityLabel,
  isAvailable,
}: Props) {
  const cardRef = useRef<HTMLDivElement>(null);

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty("--rx", `${((0.5 - py) * 10).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((px - 0.5) * 12).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
  };

  const onPointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      className="hero-showcase-wrap"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="hero-showcase-glow" aria-hidden="true" />
      <div ref={cardRef} className="hero-showcase">
        <div className="hero-showcase-glare" aria-hidden="true" />
        <div className="hero-showcase-top">
          <span className="hero-showcase-tag">
            <Sparkles size={11} />
            FEATURED DROP
          </span>
          <span className={`hero-showcase-status${isAvailable ? " is-live" : ""}`}>
            <i aria-hidden="true" />
            {availabilityLabel}
          </span>
        </div>

        <Link href={`/product/${slug}`} className="hero-showcase-media" aria-label={name}>
          {imageUrl ? (
            <img src={imageUrl} alt={name} />
          ) : (
            <div className="hero-showcase-placeholder">N</div>
          )}
          {discount !== null && (
            <span className="hero-showcase-discount">-{discount}%</span>
          )}
        </Link>

        <div className="hero-showcase-body">
          <span className="hero-showcase-cat">{category}</span>
          <Link href={`/product/${slug}`} className="hero-showcase-title">
            {name}
          </Link>
          <div className="hero-showcase-specs">
            {platform && <span>{platform}</span>}
            <span>{deliveryType === "automatic" ? "Auto stock" : "Manual delivery"}</span>
          </div>
          <div className="hero-showcase-foot">
            <div className="hero-showcase-price">
              <strong>{priceLabel}</strong>
              {compareAtLabel && <span>{compareAtLabel}</span>}
            </div>
            <Link href={`/product/${slug}`} className="hero-showcase-cta">
              Inspect
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      </div>

      <div className="hero-showcase-meta" aria-hidden="true">
        <span className="hero-float-pill">
          <span className="dot" />
          Verified server totals
        </span>
        <span className="hero-float-pill">
          AES-256-GCM delivery
        </span>
      </div>
    </div>
  );
}
