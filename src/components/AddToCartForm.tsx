"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, ShoppingCart } from "lucide-react";
import { addToCartReturnAction } from "@/lib/actions/cart";
import {
  QTY_EVENT,
  dispatchCartFly,
  dispatchCartOpen,
  dispatchToast,
  prefersReducedMotion,
} from "@/components/cart-events";

type Props = {
  productId: number;
  variant?: "card" | "detail" | "compact";
  disabled?: boolean;
  ariaLabel?: string;
  productName?: string;
  productImage?: string | null;
};

export function AddToCartForm({
  productId,
  variant = "card",
  disabled = false,
  ariaLabel,
  productName,
  productImage,
}: Props) {
  const router = useRouter();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pending, startTransition] = useTransition();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncedQuantity, setSyncedQuantity] = useState(1);
  const addedTimer = useRef<number | undefined>(undefined);

  // The compact (mobile buy bar) form mirrors the quantity picked in the detail form.
  useEffect(() => {
    if (variant !== "compact") return;
    const onQty = (event: Event) => {
      const value = Number((event as CustomEvent<number>).detail);
      if (Number.isInteger(value) && value >= 1 && value <= 10) setSyncedQuantity(value);
    };
    window.addEventListener(QTY_EVENT, onQty);
    return () => window.removeEventListener(QTY_EVENT, onQty);
  }, [variant]);

  useEffect(() => () => window.clearTimeout(addedTimer.current), []);

  function submit(formData: FormData) {
    formData.set("productId", String(productId));
    const rect = buttonRef.current?.getBoundingClientRect();
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof addToCartReturnAction>>;
      try {
        result = await addToCartReturnAction(formData);
      } catch {
        setError("Could not reach the server. Please try again.");
        return;
      }
      if (!result.ok || !result.snapshot) {
        setError(result.error || "Could not add this item.");
        return;
      }
      setError(null);
      setAdded(true);
      window.clearTimeout(addedTimer.current);
      addedTimer.current = window.setTimeout(() => setAdded(false), 1600);
      router.refresh();
      dispatchToast({
        title: "Added to cart",
        message: productName,
      });
      if (prefersReducedMotion() || !rect) {
        dispatchCartOpen(result.snapshot);
      } else {
        dispatchCartOpen(result.snapshot, { silent: true });
        dispatchCartFly({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          image: productImage ?? null,
        });
      }
    });
  }

  if (variant === "detail") {
    return (
      <form action={submit} className="stack" style={{ gap: 10 }}>
        <div className="row">
          <label htmlFor="quantity" className="field-label" style={{ flex: "none" }}>Quantity</label>
          <select
            id="quantity"
            name="quantity"
            className="select"
            defaultValue="1"
            style={{ width: 90 }}
            onChange={(event) => {
              window.dispatchEvent(
                new CustomEvent(QTY_EVENT, { detail: Number(event.target.value) }),
              );
            }}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((quantity) => (
              <option key={quantity} value={quantity}>{quantity}</option>
            ))}
          </select>
        </div>
        <button
          ref={buttonRef}
          type="submit"
          className={`btn btn-primary btn-lg btn-block${added ? " is-added" : ""}`}
          disabled={disabled || pending}
          aria-busy={pending}
        >
          {pending ? <Loader2 size={16} className="spin-icon" /> : added ? <Check size={16} /> : <ShoppingCart size={16} />}
          {disabled ? "CURRENTLY UNAVAILABLE" : pending ? "ADDING…" : added ? "ADDED TO CART" : "ADD TO CART"}
        </button>
        {error && <span className="cart-add-error" role="alert">{error}</span>}
      </form>
    );
  }

  if (variant === "compact") {
    return (
      <form action={submit} className="mobile-buybar-form">
        <input type="hidden" name="quantity" value={syncedQuantity} />
        <button
          ref={buttonRef}
          type="submit"
          className={`btn btn-primary${added ? " is-added" : ""}`}
          disabled={disabled || pending}
          aria-busy={pending}
        >
          {pending ? <Loader2 size={14} className="spin-icon" /> : added ? <Check size={14} /> : <ShoppingCart size={14} />}
          {disabled ? "UNAVAILABLE" : pending ? "ADDING…" : added ? "ADDED" : "ADD TO CART"}
        </button>
        {error && <span className="cart-add-error" role="alert">{error}</span>}
      </form>
    );
  }

  return (
    <form action={submit} className="card-add-form">
      <input type="hidden" name="quantity" value="1" />
      <button
        ref={buttonRef}
        type="submit"
        className={`btn btn-primary btn-sm${added ? " is-added" : ""}`}
        disabled={disabled || pending}
        aria-label={ariaLabel}
        aria-busy={pending}
      >
        {pending ? <Loader2 size={13} className="spin-icon" /> : added ? <Check size={13} /> : <ShoppingCart size={13} />}
        {added ? "Added" : pending ? "Adding…" : "Add"}
      </button>
      {error && <span className="cart-add-error" role="alert">{error}</span>}
    </form>
  );
}
