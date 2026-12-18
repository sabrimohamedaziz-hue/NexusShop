import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, CreditCard, Download, PackageCheck, ShieldAlert } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { formatDateTime, formatMoney, orderStatusLabel, orderStatusTone } from "@/lib/format";
import { parsePositiveInt } from "@/lib/validation";
import { getSettings } from "@/lib/settings";
import { decryptSensitive } from "@/lib/password";
import { submitPaymentReferenceAction } from "@/lib/actions/orders";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";
import { DeliveryReveal } from "@/components/DeliveryReveal";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Order Details" };

type Order = {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  currency: string;
  coupon_code: string | null;
  payment_method: string;
  payment_status: string;
  fulfillment_status: string;
  customer_note: string | null;
  created_at: string;
  updated_at: string;
};

type OrderItem = {
  id: number;
  product_name: string;
  product_slug: string;
  live_slug: string | null;
  unit_price_minor: number;
  quantity: number;
  line_total_minor: number;
  platform: string | null;
  region: string | null;
};

type Payment = {
  id: number;
  provider: string;
  status: string;
  amount_minor: number;
  currency: string;
  reference: string | null;
  instructions: string | null;
  reviewed_at: string | null;
  notes: string | null;
  created_at: string;
};

type Delivery = {
  id: number;
  order_item_id: number;
  product_name: string;
  status: string;
  delivery_type: string;
  encrypted_payload: string | null;
  payload_hint: string | null;
  delivered_at: string | null;
};

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser("/account/orders");
  const orderId = parsePositiveInt(id);
  if (!orderId) notFound();
  const order = await queryOne<Order>(
    `SELECT id, order_number, customer_name, customer_email, subtotal_minor, discount_minor,
            tax_minor, total_minor, currency, coupon_code, payment_method, payment_status,
            fulfillment_status, customer_note, created_at, updated_at
     FROM orders WHERE id = ? AND user_id = ?`,
    [orderId, user.id],
  );
  if (!order) notFound();

  const [settings, items, payment, deliveries, orderEvents] = await Promise.all([
    getSettings(),
    queryAll<OrderItem>(
      `SELECT oi.id, oi.product_name, oi.product_slug, p.slug AS live_slug, oi.unit_price_minor,
              oi.quantity, oi.line_total_minor, oi.platform, oi.region
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id AND p.is_archived = 0
       WHERE oi.order_id = ? ORDER BY oi.id`,
      [order.id],
    ),
    queryOne<Payment>(
      "SELECT id, provider, status, amount_minor, currency, reference, instructions, reviewed_at, notes, created_at FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [order.id],
    ),
    queryAll<Delivery>(
      `SELECT d.id, d.order_item_id, oi.product_name, d.status, d.delivery_type,
              d.encrypted_payload, d.payload_hint, d.delivered_at
       FROM deliveries d JOIN order_items oi ON oi.id = d.order_item_id
       WHERE d.order_id = ? ORDER BY d.id`,
      [order.id],
    ),
    queryAll<{ id: number; event_type: string; message: string; actor_type: string; created_at: string }>(
      `SELECT id, event_type, message, actor_type, created_at FROM order_events
       WHERE order_id = ? AND is_customer_visible = 1 ORDER BY created_at, id`,
      [order.id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);

  const delivered = deliveries
    .filter((delivery) => delivery.status === "delivered" && delivery.encrypted_payload)
    .map((delivery) => {
      let content = "";
      try {
        content = decryptSensitive(delivery.encrypted_payload || "");
      } catch {
        content = "Delivery content could not be decrypted. Contact support.";
      }
      return { ...delivery, content };
    });

  return (
    <>
      <Notice searchParams={query} />
      {query.placed === "1" && !query.success && (
        <div className="notice success" style={{ marginBottom: 18 }}>
          <CheckCircle2 size={16} />
          <div><strong>Order placed.</strong> Submit your payment reference below once payment is made. Fulfilment starts after verification.</div>
        </div>
      )}
      <div className="row-between" style={{ marginBottom: 16, alignItems: "flex-start" }}>
        <div>
          <Link href="/account/orders" className="tiny muted row" style={{ gap: 5 }}><ArrowLeft size={12} /> All orders</Link>
          <h1 style={{ fontSize: "clamp(25px,4vw,34px)", marginTop: 8 }}>{order.order_number}</h1>
          <p className="muted tiny">Placed {formatDateTime(order.created_at)} · {items.length} item{items.length === 1 ? "" : "s"}</p>
        </div>
        <div className="row wrap">
          <span className={`badge ${orderStatusTone(order.payment_status, order.fulfillment_status)}`}>{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span>
          <span className="badge neutral">Fulfilment: {order.fulfillment_status}</span>
        </div>
      </div>

      <div className="detail-grid">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h2>Items</h2></div>
            <div className="panel-body stack" style={{ gap: 12 }}>
              {items.map((item) => (
                <div className="order-item-mini" key={item.id}>
                  <div className="name">
                    <strong>
                      {item.live_slug ? (
                        <Link href={`/product/${item.live_slug}`}>{item.product_name}</Link>
                      ) : (
                        item.product_name
                      )}
                    </strong>
                    Qty {item.quantity}{item.platform ? ` · ${item.platform}` : ""}{item.region ? ` · ${item.region}` : ""}
                  </div>
                  <span>{formatMoney(item.line_total_minor, order.currency, symbol, exponent)}</span>
                </div>
              ))}
              <div className="summary-lines" style={{ margin: "4px 0 0", paddingBottom: 0, borderBottom: 0 }}>
                <div className="summary-line"><span>Subtotal</span><span>{formatMoney(order.subtotal_minor, order.currency, symbol, exponent)}</span></div>
                {order.discount_minor > 0 && <div className="summary-line" style={{ color: "var(--success)" }}><span>Discount {order.coupon_code ? `(${order.coupon_code})` : ""}</span><span>−{formatMoney(order.discount_minor, order.currency, symbol, exponent)}</span></div>}
                {order.tax_minor > 0 && <div className="summary-line"><span>Tax</span><span>{formatMoney(order.tax_minor, order.currency, symbol, exponent)}</span></div>}
                <div className="summary-line total"><span>Total</span><strong>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</strong></div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2><CreditCard size={16} /> Payment</h2><StatusBadge status={order.payment_status} /></div>
            <div className="panel-body">
              {payment ? (
                <>
                  <div className="kv-list">
                    <div className="kv"><span>Method</span><strong>{payment.provider.replaceAll("_", " ")}</strong></div>
                    <div className="kv"><span>Amount</span><strong>{formatMoney(payment.amount_minor, payment.currency, symbol, exponent)}</strong></div>
                    <div className="kv"><span>Reference</span><strong>{payment.reference || "Not submitted"}</strong></div>
                    <div className="kv"><span>Reviewed</span><strong>{payment.reviewed_at ? formatDateTime(payment.reviewed_at) : "Awaiting verification"}</strong></div>
                  </div>
                  {payment.instructions && (
                    <div className="notice info" style={{ marginTop: 14, whiteSpace: "pre-line" }}>
                      {payment.instructions}
                    </div>
                  )}
                  {["pending", "verification"].includes(order.payment_status) && order.fulfillment_status !== "cancelled" && (
                    <form action={submitPaymentReferenceAction} className="input-inline" style={{ marginTop: 14 }}>
                      <input type="hidden" name="orderId" value={order.id} />
                      <input className="input" name="reference" aria-label="Bank transfer or payment reference" placeholder="Bank transfer / payment reference" maxLength={200} required />
                      <PendingButton className="btn btn-secondary btn-sm" pendingLabel="Sending…">Submit</PendingButton>
                    </form>
                  )}
                  {order.payment_status === "verification" && (
                    <p className="tiny muted" style={{ marginTop: 10 }}><Clock3 size={12} style={{ display: "inline" }} /> Our team is verifying your payment. You will receive a notification when it changes.</p>
                  )}
                </>
              ) : (
                <p className="muted tiny">No payment record found.</p>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2><PackageCheck size={16} /> Digital delivery</h2></div>
            <div className="panel-body stack" style={{ gap: 12 }}>
              {deliveries.map((delivery) => (
                <div key={delivery.id} className="list-row">
                  <div className="main">
                    <strong>{delivery.product_name}</strong>
                    <span>{delivery.delivery_type === "automatic" ? "Automatic" : "Manual"} · {delivery.status === "delivered" ? `Delivered ${formatDateTime(delivery.delivered_at)}` : "Awaiting fulfilment"}</span>
                  </div>
                  <StatusBadge status={delivery.status} />
                </div>
              ))}
              {delivered.length > 0 && (
                <div className="stack" style={{ gap: 10 }}>
                  {delivered.map((delivery) => (
                    <div key={delivery.id} className="notice success" style={{ display: "block" }}>
                      <div className="row" style={{ marginBottom: 8 }}><Download size={14} /><strong>{delivery.product_name} delivery</strong></div>
                      <DeliveryReveal content={delivery.content} />
                      <p className="tiny" style={{ marginTop: 8, color: "var(--muted)" }}>Keep this private. Do not share codes or instructions with third parties.</p>
                    </div>
                  ))}
                </div>
              )}
              {deliveries.length === 0 && <p className="muted tiny">Delivery records will appear after your order is processed.</p>}
            </div>
          </div>
        </div>

        <aside className="stack">
          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Order summary</h3>
            <div className="kv-list" style={{ marginTop: 12 }}>
              <div className="kv"><span>Order</span><strong>{order.order_number}</strong></div>
              <div className="kv"><span>Customer</span><strong>{order.customer_name}</strong></div>
              <div className="kv"><span>Email</span><strong>{order.customer_email}</strong></div>
              <div className="kv"><span>Payment</span><strong>{order.payment_method.replaceAll("_", " ")}</strong></div>
              <div className="kv"><span>Fulfilment</span><strong>{order.fulfillment_status}</strong></div>
              <div className="kv"><span>Last update</span><strong>{formatDateTime(order.updated_at)}</strong></div>
            </div>
            {order.customer_note && <div className="admin-note" style={{ marginTop: 14 }}>Your note: {order.customer_note}</div>}
          </div>

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>History</h3>
            <div className="timeline" style={{ marginTop: 14 }}>
              {orderEvents.map((event) => (
                <div className="timeline-item" key={event.id}>
                  <strong>{event.event_type.replaceAll("_", " ")}</strong>
                  <span>{formatDateTime(event.created_at)} · {event.actor_type}</span>
                  <p>{event.message}</p>
                </div>
              ))}
              {orderEvents.length === 0 && (
                <div className="timeline-item">
                  <strong>Order created</strong>
                  <span>{formatDateTime(order.created_at)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Need help?</h3>
            <p className="muted tiny" style={{ marginTop: 6 }}>Open a ticket with this order number attached.</p>
            <Link href={`/contact?order=${encodeURIComponent(order.order_number)}`} className="btn btn-secondary btn-block btn-sm" style={{ marginTop: 12 }}>Contact support</Link>
          </div>

          <div className="notice warning">
            <ShieldAlert size={15} />
            <span className="tiny">NEXUS SHOP will never ask for your gaming account password.</span>
          </div>
        </aside>
      </div>
    </>
  );
}
