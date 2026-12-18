"use client";

import { useRef, useState } from "react";
import { ViewTransition } from "react";

type GalleryImage = { id: number; url: string; alt_text: string | null };

export function ProductGallery({
  productId,
  name,
  images,
}: {
  productId: number;
  name: string;
  images: GalleryImage[];
}) {
  const [active, setActive] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (index: number) => {
    const next = (index + images.length) % images.length;
    setActive(next);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--ry", `${(px * 6).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-py * 6).toFixed(2)}deg`);
  };

  const onPointerLeave = () => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  };

  const onThumbKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = (active + (event.key === "ArrowRight" ? 1 : -1) + images.length) % images.length;
    select(next);
    thumbRefs.current[next]?.focus();
  };

  return (
    <div className="product-gallery">
      <ViewTransition name={`product-image-${productId}`} share="morph" default="none">
        <div
          ref={stageRef}
          className="product-main-image"
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
        >
          <div className="product-main-stage">
            {images.length > 0 ? (
              images.map((image, index) => (
                <img
                  key={image.id}
                  src={image.url}
                  alt={index === active ? image.alt_text || name : ""}
                  aria-hidden={index !== active}
                  draggable={false}
                  className={`gallery-img${index === active ? " is-active" : ""}`}
                />
              ))
            ) : (
              <div className="empty-state" style={{ minHeight: "100%", border: 0 }}>
                <span className="icon">N</span>
                <h3>NEXUS SHOP</h3>
              </div>
            )}
          </div>
          {images.length > 1 && (
            <span className="gallery-count" aria-hidden="true">
              {active + 1} / {images.length}
            </span>
          )}
        </div>
      </ViewTransition>
      {images.length > 1 && (
        <div
          className="product-thumbs"
          role="tablist"
          aria-label="Product images"
          onKeyDown={onThumbKey}
        >
          {images.map((image, index) => (
            <button
              key={image.id}
              ref={(el) => {
                thumbRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-label={`Show image ${index + 1} of ${images.length}`}
              className={`product-thumb${index === active ? " is-active" : ""}`}
              onClick={() => select(index)}
            >
              <img src={image.url} alt="" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
