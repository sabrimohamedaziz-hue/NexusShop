"use client";

import { useEffect, useState } from "react";
import { ShoppingCart } from "lucide-react";
import { CART_EVENTS, dispatchCartOpen } from "@/components/cart-events";

export function CartButton({ count }: { count: number }) {
  const [bumpKey, setBumpKey] = useState(0);
  const [bumping, setBumping] = useState(false);

  useEffect(() => {
    let timer = 0;
    const onBump = () => {
      setBumpKey((value) => value + 1);
      setBumping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBumping(false), 700);
    };
    window.addEventListener(CART_EVENTS.bump, onBump);
    return () => {
      window.removeEventListener(CART_EVENTS.bump, onBump);
      window.clearTimeout(timer);
    };
  }, []);

  async function openDrawer() {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (!res.ok) throw new Error("cart fetch failed");
      const snapshot = await res.json();
      dispatchCartOpen(snapshot);
    } catch {
      window.location.href = "/cart";
    }
  }

  return (
    <button
      type="button"
      className={`icon-link cart-button${bumping ? " is-bumping" : ""}`}
      aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}
      onClick={openDrawer}
    >
      <span className="cart-bump-wrap" key={bumpKey}>
        <ShoppingCart size={19} />
        {count > 0 && <span className="cart-count">{count > 99 ? "99+" : count}</span>}
      </span>
    </button>
  );
}
