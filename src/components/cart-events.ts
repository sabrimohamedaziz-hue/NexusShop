import type { CartSnapshot } from "@/lib/cart";

export type SearchResult = {
  id: number;
  name: string;
  slug: string;
  image: string | null;
  category: string;
  price: string;
};

export type CartFlyDetail = {
  x: number;
  y: number;
  image?: string | null;
};

export type ToastDetail = {
  title: string;
  message?: string;
};

export const CART_EVENTS = {
  open: "nexus:cart:open",
  bump: "nexus:cart:bump",
  fly: "nexus:cart:fly",
  toast: "nexus:toast",
} as const;

export const QTY_EVENT = "nexus:qty";

export function dispatchCartOpen(snapshot: CartSnapshot, options?: { silent?: boolean }) {
  window.dispatchEvent(
    new CustomEvent<CartSnapshot>(CART_EVENTS.open, { detail: snapshot }),
  );
  if (!options?.silent) dispatchCartBump();
}

export function dispatchCartBump() {
  window.dispatchEvent(new Event(CART_EVENTS.bump));
}

export function dispatchCartFly(detail: CartFlyDetail) {
  window.dispatchEvent(new CustomEvent<CartFlyDetail>(CART_EVENTS.fly, { detail }));
}

export function dispatchToast(detail: ToastDetail) {
  window.dispatchEvent(new CustomEvent<ToastDetail>(CART_EVENTS.toast, { detail }));
}

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
