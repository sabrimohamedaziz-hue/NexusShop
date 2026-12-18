import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getCartSummary } from "@/lib/cart";
import { validateCoupon } from "@/lib/coupons";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";
import { queryAll } from "@/lib/db";
import { placeOrderAction } from "@/lib/actions/orders";
import { Notice } from "@/components/Notice";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Checkout" };

type Provider = {
  slug: string;
  name: string;
  description: string | null;
  is_manual: number;
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await requireUser("/checkout");
  const { items, subtotal, couponCode } = await getCartSummary();
  if (items.length === 0) redirect("/cart?error=Your%20cart%20is%20empty.");
  if (items.some((item) => item.is_archived || !["in_stock", "preorder"].includes(item.availability))) {
    redirect("/cart?error=Remove%20unavailable%20items%20before%20checkout.");
  }
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const rawTax = Number(settings.tax_rate || 0);
  const taxRate = Number.isFinite(rawTax) ? Math.max(0, Math.min(100, rawTax)) : 0;
  const couponResult = couponCode
    ? await validateCoupon(couponCode, items, user.id)
    : null;
  const discount = couponResult?.ok ? couponResult.discountMinor : 0;
  const tax = Math.round(((subtotal - discount) * taxRate) / 100);
  const total = Math.max(0, subtotal - discount + tax);
  const providers = await queryAll<Provider>(
    "SELECT slug, name, description, is_manual FROM payment_providers WHERE is_enabled = 1 ORDER BY is_manual DESC, name",
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/cart">Cart</Link><span className="sep">/</span><span>Checkout</span>
          </div>
          <h1 style={{ marginTop: 12 }}>Checkout</h1>
          <p>Digital delivery only. Your order and payment details are reviewed by our team.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <Notice searchParams={params} />
          {couponCode && !couponResult?.ok && (
            <div className="notice warning" style={{ marginBottom: 18 }}>
              Coupon <strong>{couponCode}</strong> is no longer valid ({couponResult?.message ?? "check your cart"}).{" "}
              <Link href="/cart" className="link">Update your cart</Link> before placing your order.
            </div>
          )}
          <form action={placeOrderAction} className="checkout-grid">
            <div>
              <div className="panel panel-pad checkout-section">
                <h2><span className="step-number">01</span> Customer details</h2>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="customerName">Full name</label>
                    <input id="customerName" name="customerName" className="input" defaultValue={user.name} required maxLength={120} />
                  </div>
                  <div className="field">
                    <label htmlFor="customerEmail">Email</label>
                    <input id="customerEmail" className="input" value={user.email} readOnly aria-describedby="email-hint" />
                    <small id="email-hint" className="field-hint">Delivery and order updates use your account email.</small>
                  </div>
                  <div className="field full">
                    <label htmlFor="customerNote">Order note <span className="muted">(optional)</span></label>
                    <textarea id="customerNote" name="customerNote" className="textarea" rows={3} maxLength={1000} placeholder="Anything our team should know about this order?" />
                  </div>
                </div>
              </div>

              <div className="panel panel-pad checkout-section">
                <h2><span className="step-number">02</span> Payment method</h2>
                {providers.length === 0 ? (
                  <div className="notice warning">
                    No payment method is enabled yet. Contact support or ask an administrator to configure one.
                  </div>
                ) : (
                  <div className="payment-options">
                    {providers.map((provider, index) => (
                      <label className="payment-option" key={provider.slug}>
                        <input type="radio" name="paymentMethod" value={provider.slug} defaultChecked={index === 0} required />
                        <span>
                          <strong>{provider.name}</strong>
                          <span>
                            {provider.description || (provider.is_manual ? "Manual payment reviewed by an administrator." : "External payment provider.")}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
                <div className="notice info" style={{ marginTop: 14 }}>
                  <div>
                    <strong>Manual payment instructions</strong>
                    <div style={{ marginTop: 5, whiteSpace: "pre-line" }}>
                      {settings.payment_instructions || "Payment instructions will be shown on your order."}
                      {settings.payment_bank_name && `\nBank: ${settings.payment_bank_name}`}
                      {settings.payment_account_name && `\nAccount name: ${settings.payment_account_name}`}
                      {settings.payment_account_number && `\nAccount number: ${settings.payment_account_number}`}
                      {settings.payment_iban && `\nIBAN: ${settings.payment_iban}`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="panel panel-pad checkout-section">
                <h2><span className="step-number">03</span> Review and place order</h2>
                <label className="checkbox">
                  <input type="checkbox" name="terms" required />
                  <span>
                    I agree to the <Link href="/terms" className="link">terms</Link>, <Link href="/refund-policy" className="link">refund policy</Link> and confirm that I checked platform, region and eligibility information for these products.
                  </span>
                </label>
                <div className="row muted tiny" style={{ marginTop: 14 }}>
                  <ShieldCheck size={14} /> Totals are recalculated on the server from the database.
                </div>
              </div>
            </div>

            <aside className="summary-card">
              <h2>Your order</h2>
              <div style={{ marginTop: 14 }}>
                {items.map((item) => (
                  <div className="order-item-mini" key={item.id}>
                    <div className="name">
                      <strong>{item.name}</strong>
                      Qty {item.quantity}
                    </div>
                    <span>{formatMoney(item.price_minor * item.quantity, item.currency, symbol, exponent)}</span>
                  </div>
                ))}
              </div>
              <div className="summary-lines" style={{ marginTop: 16 }}>
                <div className="summary-line"><span>Subtotal</span><span>{formatMoney(subtotal, settings.currency, symbol, exponent)}</span></div>
                {discount > 0 && <div className="summary-line" style={{ color: "var(--success)" }}><span>Coupon {couponCode}</span><span>−{formatMoney(discount, settings.currency, symbol, exponent)}</span></div>}
                {taxRate > 0 && <div className="summary-line"><span>Tax ({taxRate}%)</span><span>{formatMoney(tax, settings.currency, symbol, exponent)}</span></div>}
                <div className="summary-line total"><span>Total</span><strong>{formatMoney(total, settings.currency, symbol, exponent)}</strong></div>
              </div>
              <PendingButton
                className="btn btn-primary btn-block btn-lg"
                pendingLabel="PLACING ORDER…"
                disabled={providers.length === 0}
                icon={<LockKeyhole size={15} />}
              >
                PLACE ORDER
              </PendingButton>
              <p className="tiny muted" style={{ marginTop: 12, textAlign: "center" }}>
                Your order starts as pending payment. You can submit a payment reference from the order page.
              </p>
            </aside>
          </form>
        </div>
      </section>
    </>
  );
}
