"use client";

import { useEffect, useRef, useState } from "react";
import { discountPercent, formatMoney } from "@/lib/format";
import { QTY_EVENT } from "@/components/cart-events";

function useAnimatedMinor(value: number) {
  const [shown, setShown] = useState(value);
  const [rolling, setRolling] = useState(false);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    if (from === value) return;
    previous.current = value;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const duration = 380;
    setRolling(true);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setRolling(false);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setRolling(false);
    };
  }, [value]);

  return { shown, rolling };
}

export function AnimatedMoney({
  value,
  currency = "TND",
  symbol = "DT",
  exponent = 3,
  className = "",
}: {
  value: number;
  currency?: string;
  symbol?: string;
  exponent?: number;
  className?: string;
}) {
  const { shown, rolling } = useAnimatedMinor(value);
  return (
    <span className={`${className}${rolling ? " is-rolling" : ""}`.trim()}>
      {formatMoney(shown, currency, symbol, exponent)}
    </span>
  );
}

export function ProductPrice({
  priceMinor,
  compareAtMinor,
  currency,
  symbol,
  exponent,
}: {
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  symbol: string;
  exponent: number;
}) {
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const onQty = (event: Event) => {
      const next = Number((event as CustomEvent<number>).detail);
      if (Number.isFinite(next) && next >= 1) setQuantity(Math.min(10, Math.round(next)));
    };
    window.addEventListener(QTY_EVENT, onQty);
    return () => window.removeEventListener(QTY_EVENT, onQty);
  }, []);

  const discount = discountPercent(priceMinor, compareAtMinor);

  return (
    <div className="product-price-row">
      <span className="price">
        <AnimatedMoney
          value={priceMinor * quantity}
          currency={currency}
          symbol={symbol}
          exponent={exponent}
        />
      </span>
      {compareAtMinor !== null && compareAtMinor > priceMinor && (
        <span className="price-old">
          <AnimatedMoney
            value={compareAtMinor * quantity}
            currency={currency}
            symbol={symbol}
            exponent={exponent}
          />
        </span>
      )}
      {discount !== null && <span className="badge danger">-{discount}%</span>}
      {quantity > 1 && <span className="price-qty-note">for {quantity}</span>}
    </div>
  );
}
