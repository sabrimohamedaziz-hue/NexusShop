"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ShoppingBag, Snowflake, Trash2, X } from "lucide-react";
import type { CartSnapshot } from "@/lib/cart";
import { removeCartItemReturnAction } from "@/lib/actions/cart";
import { CART_EVENTS } from "@/components/cart-events";
import { AnimatedMoney } from "@/components/AnimatedPrice";

export function CartExperience() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<CartSnapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const closeRef = useRef<HTMLButtonElement>(null);

  function removeItem(itemId: number) {
    startTransition(async () => {
      try {
        const result = await removeCartItemReturnAction(itemId);
        setSnapshot(result.snapshot);
        router.refresh();
      } catch {
        router.push("/cart");
      }
    });
  }

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<CartSnapshot>).detail;
      if (detail) setSnapshot(detail);
      setOpen(true);
    };
    window.addEventListener(CART_EVENTS.open, onOpen);
    return () => window.removeEventListener(CART_EVENTS.open, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  const items = snapshot?.items ?? [];
  const count = snapshot?.count ?? 0;

  return (
    <div className={`cart-drawer-root${open ? " is-open" : ""}`} aria-hidden={!open} inert={!open}>
      <div className="cart-drawer-overlay" onClick={close} aria-hidden="true" />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping cart">
        <header className="cd-head">
          <div>
            <span className="eyebrow">YOUR CART</span>
            <h2>{count} item{count === 1 ? "" : "s"}</h2>
          </div>
          <button ref={closeRef} type="button" className="cd-close" onClick={close} aria-label="Close cart">
            <X size={18} />
          </button>
        </header>

        <div className="cd-body">
          {items.length === 0 ? (
            <div className="cd-empty">
              <span className="cd-empty-icon"><Snowflake size={26} /></span>
              <h3>Your cart is feeling frosty</h3>
              <p>Add a subscription, gift card or digital product to get started.</p>
              <Link href="/store" className="btn btn-primary" onClick={close}>
                Explore the store <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <ul className="cd-list">
              {items.map((item, index) => (
                <li className="cd-item" key={item.id} style={{ animationDelay: `${index * 55}ms` }}>
                  <Link href={`/product/${item.slug}`} className="cd-thumb" onClick={close}>
                    {item.image ? (
                      <img src={item.image} alt="" loading="lazy" />
                    ) : (
                      <ShoppingBag size={18} />
                    )}
                  </Link>
                  <div className="cd-info">
                    <Link href={`/product/${item.slug}`} className="cd-name" onClick={close}>
                      {item.name}
                    </Link>
                    <span className="cd-meta">Qty {item.quantity} × {item.price}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                    <span className="cd-line-total">{item.lineTotal}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "2px 6px", minHeight: 0, fontSize: 11 }}
                      disabled={pending}
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <footer className="cd-foot">
            <div className="cd-subtotal">
              <span>Subtotal</span>
              <strong>
                {snapshot && (
                  <AnimatedMoney
                    value={snapshot.subtotalMinor}
                    currency={snapshot.currency}
                    symbol={snapshot.symbol}
                    exponent={snapshot.exponent}
                  />
                )}
              </strong>
            </div>
            <div className="cd-actions">
              <Link href="/cart" className="btn btn-secondary btn-block" onClick={close}>
                View cart
              </Link>
              <Link href="/checkout" className="btn btn-primary btn-block" onClick={close}>
                Checkout <ArrowRight size={15} />
              </Link>
            </div>
          </footer>
        )}
      </aside>
    </div>
  );
}
