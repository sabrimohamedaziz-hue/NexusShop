"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  CART_EVENTS,
  dispatchCartBump,
  prefersReducedMotion,
  type CartFlyDetail,
  type ToastDetail,
} from "@/components/cart-events";

type Toast = ToastDetail & { id: number; leaving: boolean };

export function CartFeedback() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const layerRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    const timers = new Set<number>();
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastDetail>).detail;
      if (!detail) return;
      const id = ++nextId.current;
      setToasts((list) => [...list.slice(-2), { ...detail, id, leaving: false }]);
      const hide = window.setTimeout(() => {
        setToasts((list) => list.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
        timers.delete(hide);
      }, 2600);
      timers.add(hide);
      const remove = window.setTimeout(() => {
        setToasts((list) => list.filter((toast) => toast.id !== id));
        timers.delete(remove);
      }, 2850);
      timers.add(remove);
    };
    window.addEventListener(CART_EVENTS.toast, onToast);
    return () => {
      window.removeEventListener(CART_EVENTS.toast, onToast);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const onFly = (event: Event) => {
      const detail = (event as CustomEvent<CartFlyDetail>).detail;
      const layer = layerRef.current;
      const cartButton = document.querySelector<HTMLElement>(".cart-button");
      if (!detail || !layer || !cartButton || prefersReducedMotion()) {
        window.setTimeout(() => dispatchCartBump(), 60);
        return;
      }
      const end = cartButton.getBoundingClientRect();
      const endX = end.left + end.width / 2;
      const endY = end.top + end.height / 2;
      const dx = endX - detail.x;
      const dy = endY - detail.y;

      const orb = document.createElement("span");
      orb.className = "cart-fly";
      orb.style.left = `${detail.x}px`;
      orb.style.top = `${detail.y}px`;
      if (detail.image) {
        const safe =
          detail.image.startsWith("/") && !detail.image.startsWith("//") && !detail.image.includes("\\")
            ? detail.image
            : /^https?:\/\//i.test(detail.image)
              ? detail.image
              : "";
        if (safe) {
          orb.style.backgroundImage = `url("${safe.replaceAll('"', "%22")}")`;
        }
      }
      layer.appendChild(orb);

      const animation = orb.animate(
        [
          { transform: "translate(-50%, -50%) scale(1)", opacity: 1, offset: 0 },
          {
            transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55 - 80}px)) scale(0.8)`,
            opacity: 1,
            offset: 0.55,
          },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.25)`,
            opacity: 0.5,
            offset: 1,
          },
        ],
        { duration: 640, easing: "cubic-bezier(0.32, 0, 0.24, 1)", fill: "forwards" },
      );
      const finish = () => {
        orb.remove();
        dispatchCartBump();
      };
      animation.addEventListener("finish", finish, { once: true });
      animation.addEventListener("cancel", finish, { once: true });
    };
    window.addEventListener(CART_EVENTS.fly, onFly);
    return () => window.removeEventListener(CART_EVENTS.fly, onFly);
  }, []);

  return (
    <>
      <div ref={layerRef} className="cart-fly-layer" aria-hidden="true" />
      <div className="toast-region" role="region" aria-live="polite" aria-label="Notifications">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast${toast.leaving ? " is-leaving" : ""}`}>
            <span className="toast-icon"><Check size={13} /></span>
            <span className="toast-copy">
              <strong>{toast.title}</strong>
              {toast.message && <span>{toast.message}</span>}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
