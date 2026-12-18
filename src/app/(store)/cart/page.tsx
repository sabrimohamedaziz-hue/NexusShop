import Link from "next/link";
import { ShoppingBag, Trash2, ArrowRight, Tag } from "lucide-react";
import { getCartSummary } from "@/lib/cart";
import { validateCoupon } from "@/lib/coupons";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";
import {
  applyCouponAction,
  removeCartItemAction,
  removeCouponAction,
  updateCartItemAction,
} from "@/lib/actions/cart";
import { Notice } from "@/components/Notice";
import { AvailabilityBadge } from "@/components/StatusBadge";
import { AnimatedMoney } from "@/components/AnimatedPrice";

export const metadata = { title: "Shopping Cart" };

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { items, subtotal, couponCode } = await getCartSummary();
  const settings = await getSettings();
  const user = await getCurrentUser();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const taxRate = Number(settings.tax_rate || 0);

  const couponResult =
    couponCode && items.length
      ? await validateCoupon(couponCode, items.map((item) => ({
          product_id: item.product_id,
          price_minor: item.price_minor,
          quantity: item.quantity,
          category_id: item.category_id,
        })), user?.id ?? null)
      : null;
  const discount = couponResult?.ok ? couponResult.discountMinor : 0;
  const tax = Math.round(((subtotal - discount) * taxRate) / 100);
  const total = Math.max(0, subtotal - discount + tax);
  const blocked = items.some((item) => item.is_archived || !["in_stock", "preorder"].includes(item.availability));

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>Cart</span></div>
          <h1 style={{ marginTop: 12 }}>Your cart</h1>
          <p>Review your digital goods before checkout.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <Notice searchParams={params} />
          {items.length === 0 ? (
            <div className="empty-state">
              <span className="icon"><ShoppingBag size={22} /></span>
              <h3>Your cart is empty</h3>
              <p>Add a subscription, gift card or digital product to get started.</p>
              <Link href="/store" className="btn btn-primary">Explore the store</Link>
            </div>
          ) : (
            <div className="cart-layout">
              <div className="cart-list">
                {items.map((item) => (
                  <div className="cart-item" key={item.id}>
                    <div className="cart-item-media">
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.name} />
                      ) : (
                        <div style={{ display: "grid", placeItems: "center", height: "100%", color: "var(--muted)" }}>N</div>
                      )}
                    </div>
                    <div>
                      <Link href={`/product/${item.slug}`} className="cart-item-title">{item.name}</Link>
                      <div className="cart-item-meta">
                        {formatMoney(item.price_minor, item.currency, symbol, exponent)} each
                        <span style={{ marginLeft: 8 }}><AvailabilityBadge availability={item.availability} /></span>
                      </div>
                      {(item.is_archived === 1 || !["in_stock", "preorder"].includes(item.availability)) && (
                        <div className="notice error" style={{ marginTop: 8, padding: "7px 9px" }}>
                          This item is no longer available. Remove it to continue.
                        </div>
                      )}
                      <div className="cart-item-controls">
                        <form action={updateCartItemAction} className="qty-form">
                          <input type="hidden" name="itemId" value={item.id} />
                          <label htmlFor={`qty-${item.id}`} className="sr-only">Quantity</label>
                          <input
                            id={`qty-${item.id}`}
                            className="qty-input"
                            type="number"
                            name="quantity"
                            min={1}
                            max={10}
                            defaultValue={item.quantity}
                          />
                          <button type="submit" className="btn btn-ghost btn-sm">Update</button>
                        </form>
                        <form action={removeCartItemAction}>
                          <input type="hidden" name="itemId" value={item.id} />
                          <button type="submit" className="btn btn-ghost btn-sm" aria-label={`Remove ${item.name}`}>
                            <Trash2 size={13} /> Remove
                          </button>
                        </form>
                      </div>
                    </div>
                    <div className="cart-item-price">
                      {formatMoney(item.price_minor * item.quantity, item.currency, symbol, exponent)}
                      <small>Qty {item.quantity}</small>
                    </div>
                  </div>
                ))}
                <Link href="/store" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }}>
                  ← Continue shopping
                </Link>
              </div>

              <aside className="summary-card">
                <h2>Order summary</h2>
                <div className="coupon-form" style={{ marginTop: 18 }}>
                  {couponCode && couponResult?.ok ? (
                    <div className="coupon-active">
                      <span className="row"><Tag size={13} /> {couponCode} applied</span>
                      <form action={removeCouponAction}>
                        <button className="text-button" type="submit" aria-label="Remove coupon">×</button>
                      </form>
                    </div>
                  ) : (
                    <form action={applyCouponAction} className="input-inline">
                      <label htmlFor="coupon" className="sr-only">Coupon code</label>
                      <input id="coupon" name="code" className="input" placeholder="Coupon code" defaultValue={couponCode ?? ""} />
                      <button type="submit" className="btn btn-secondary btn-sm">Apply</button>
                    </form>
                  )}
                  {couponCode && !couponResult?.ok && (
                    <span className="tiny" style={{ color: "var(--danger)" }}>{couponResult?.message ?? "Coupon could not be applied."}</span>
                  )}
                </div>
                <div className="summary-lines">
                  <div className="summary-line">
                    <span>Subtotal</span>
                    <span><AnimatedMoney value={subtotal} currency={settings.currency} symbol={symbol} exponent={exponent} /></span>
                  </div>
                  {discount > 0 && (
                    <div className="summary-line" style={{ color: "var(--success)" }}>
                      <span>Coupon discount</span>
                      <span>−<AnimatedMoney value={discount} currency={settings.currency} symbol={symbol} exponent={exponent} /></span>
                    </div>
                  )}
                  {taxRate > 0 && (
                    <div className="summary-line">
                      <span>Tax ({taxRate}%)</span>
                      <span><AnimatedMoney value={tax} currency={settings.currency} symbol={symbol} exponent={exponent} /></span>
                    </div>
                  )}
                  <div className="summary-line total">
                    <span>Total</span>
                    <strong><AnimatedMoney value={total} currency={settings.currency} symbol={symbol} exponent={exponent} /></strong>
                  </div>
                </div>
                {blocked ? (
                  <div className="notice error">Remove unavailable items before checkout.</div>
                ) : (
                  <Link href="/checkout" className="btn btn-primary btn-block btn-lg">
                    CHECKOUT <ArrowRight size={15} />
                  </Link>
                )}
                <p className="tiny muted" style={{ marginTop: 12, textAlign: "center" }}>
                  {user ? "Your cart is saved to your account." : "Sign in at checkout to keep your cart and order history."}
                </p>
              </aside>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
