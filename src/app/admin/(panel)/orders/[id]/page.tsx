import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, PackageCheck, Send, ShieldAlert, Undo2, UserRound } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney, orderStatusLabel, orderStatusTone } from "@/lib/format";
import { parsePositiveInt } from "@/lib/validation";
import {
  addOrderNoteAction,
  approvePaymentAction,
  fulfillDeliveryAction,
  recordRefundAction,
  rejectPaymentAction,
  updateFulfillmentAction,
} from "@/lib/actions/admin-orders";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Order Detail" };

type AdminOrder = {
  id: number; order_number: string; user_id: number; customer_name: string; customer_email: string;
  subtotal_minor: number; discount_minor: number; tax_minor: number; total_minor: number;
  currency: string; coupon_code: string | null; payment_method: string; payment_status: string;
  fulfillment_status: string; customer_note: string | null; internal_notes: string | null;
  created_at: string; updated_at: string;
};

export default async function AdminOrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const actor = await requirePermission(PERMISSIONS.ordersManage);
  const canVerify = actor.permissions.includes(PERMISSIONS.paymentsVerify);
  const canCustomers = actor.permissions.includes(PERMISSIONS.customersManage);
  const orderId = parsePositiveInt(id);
  if (!orderId) notFound();
  const order = await queryOne<AdminOrder>(
    `SELECT id, order_number, user_id, customer_name, customer_email, subtotal_minor, discount_minor,
            tax_minor, total_minor, currency, coupon_code, payment_method, payment_status,
            fulfillment_status, customer_note, internal_notes, created_at, updated_at
     FROM orders WHERE id = ?`,
    [orderId],
  );
  if (!order) notFound();
  const [settings, items, payment, deliveries, transactions, orderEvents] = await Promise.all([
    getSettings(),
    queryAll<{ id: number; product_id: number | null; product_name: string; unit_price_minor: number; quantity: number; line_total_minor: number; delivery_type: string }>(
      "SELECT id, product_id, product_name, unit_price_minor, quantity, line_total_minor, delivery_type FROM order_items WHERE order_id = ? ORDER BY id",
      [order.id],
    ),
    queryOne<{ id: number; provider: string; status: string; amount_minor: number; currency: string; reference: string | null; instructions: string | null; reviewed_at: string | null; notes: string | null; created_at: string }>(
      "SELECT id, provider, status, amount_minor, currency, reference, instructions, reviewed_at, notes, created_at FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [order.id],
    ),
    queryAll<{ id: number; order_item_id: number; product_name: string; status: string; delivery_type: string; notes: string | null; delivered_at: string | null; delivered_by_name: string | null }>(
      `SELECT d.id, d.order_item_id, oi.product_name, d.status, d.delivery_type, d.notes, d.delivered_at, u.name AS delivered_by_name
       FROM deliveries d JOIN order_items oi ON oi.id = d.order_item_id LEFT JOIN users u ON u.id = d.delivered_by
       WHERE d.order_id = ? ORDER BY d.id`,
      [order.id],
    ),
    queryAll<{ id: number; type: string; amount_minor: number | null; reference: string | null; actor_name: string | null; created_at: string }>(
      `SELECT pt.id, pt.type, pt.amount_minor, pt.reference, u.name AS actor_name, pt.created_at
       FROM payment_transactions pt LEFT JOIN users u ON u.id = pt.actor_id
       JOIN payments p ON p.id = pt.payment_id WHERE p.order_id = ? ORDER BY pt.created_at, pt.id`,
      [order.id],
    ),
    queryAll<{ id: number; event_type: string; message: string; actor_type: string; is_customer_visible: number; actor_name: string | null; created_at: string }>(
      `SELECT e.id, e.event_type, e.message, e.actor_type, e.is_customer_visible, u.name AS actor_name, e.created_at
       FROM order_events e LEFT JOIN users u ON u.id = e.actor_id
       WHERE e.order_id = ? ORDER BY e.created_at, e.id`,
      [order.id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/admin/orders" className="tiny muted row" style={{ gap: 5 }}><ArrowLeft size={12} /> All orders</Link>
          <h1 style={{ marginTop: 8 }}>{order.order_number}</h1>
          <p>{order.customer_name} · {order.customer_email} · placed {formatDateTime(order.created_at)}</p>
        </div>
        <div className="page-head-actions">
          <span className={`badge ${orderStatusTone(order.payment_status, order.fulfillment_status)}`}>{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span>
          <StatusBadge status={order.fulfillment_status} />
        </div>
      </div>
      <Notice searchParams={query} />

      <div className="detail-grid">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h2>Items</h2><span className="badge neutral">{items.length} lines</span></div>
            <div className="panel-body">
              {items.map((item) => (
                <div className="order-item-mini" key={item.id}>
                  <div className="name"><strong>{item.product_name}</strong>Qty {item.quantity} · {item.delivery_type} · unit {formatMoney(item.unit_price_minor, order.currency, symbol, exponent)}</div>
                  <span>{formatMoney(item.line_total_minor, order.currency, symbol, exponent)}</span>
                </div>
              ))}
              <div className="summary-lines" style={{ margin: "10px 0 0", paddingBottom: 0, borderBottom: 0 }}>
                <div className="summary-line"><span>Subtotal</span><span>{formatMoney(order.subtotal_minor, order.currency, symbol, exponent)}</span></div>
                {order.discount_minor > 0 && <div className="summary-line"><span>Discount {order.coupon_code}</span><span>−{formatMoney(order.discount_minor, order.currency, symbol, exponent)}</span></div>}
                {order.tax_minor > 0 && <div className="summary-line"><span>Tax</span><span>{formatMoney(order.tax_minor, order.currency, symbol, exponent)}</span></div>}
                <div className="summary-line total"><span>Total</span><strong>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</strong></div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2><CreditCard size={15} /> Payment</h2><StatusBadge status={payment?.status ?? order.payment_status} /></div>
            <div className="panel-body">
              {payment ? (
                <>
                  <div className="kv-list">
                    <div className="kv"><span>Provider</span><strong>{payment.provider.replaceAll("_", " ")}</strong></div>
                    <div className="kv"><span>Amount</span><strong>{formatMoney(payment.amount_minor, payment.currency, symbol, exponent)}</strong></div>
                    <div className="kv"><span>Reference</span><strong>{payment.reference || "Not submitted"}</strong></div>
                    <div className="kv"><span>Created</span><strong>{formatDateTime(payment.created_at)}</strong></div>
                    <div className="kv"><span>Reviewed</span><strong>{payment.reviewed_at ? formatDateTime(payment.reviewed_at) : "Not reviewed"}</strong></div>
                  </div>
                  {payment.instructions && <div className="notice info" style={{ marginTop: 12, whiteSpace: "pre-line" }}>{payment.instructions}</div>}
                  {canVerify && !["paid", "refunded", "cancelled"].includes(order.payment_status) && order.fulfillment_status !== "cancelled" && (
                    <div className="row wrap" style={{ marginTop: 14, alignItems: "flex-start" }}>
                      <form action={approvePaymentAction}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <PendingButton className="btn btn-success btn-sm" pendingLabel="Approving…" icon={<CheckCircle2 size={13} />}>
                          Approve payment
                        </PendingButton>
                      </form>
                      <form action={rejectPaymentAction} className="inline-form" style={{ flex: 1, minWidth: 240 }}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input className="input" name="reason" aria-label="Reason for rejection" placeholder="Reason for rejection" maxLength={500} style={{ flex: 1 }} required />
                        <PendingButton className="btn btn-danger btn-sm" pendingLabel="Rejecting…">
                          Reject
                        </PendingButton>
                      </form>
                    </div>
                  )}
                </>
              ) : <p className="muted tiny">No payment record.</p>}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2><PackageCheck size={15} /> Deliveries</h2></div>
            <div className="panel-body stack">
              {deliveries.map((delivery) => (
                <div key={delivery.id} className="panel panel-pad" style={{ background: "rgba(10,14,26,.25)" }}>
                  <div className="row-between wrap">
                    <div>
                      <strong style={{ fontSize: 13 }}>{delivery.product_name}</strong>
                      <div className="muted tiny">{delivery.delivery_type} · {delivery.status === "delivered" ? `delivered ${formatDateTime(delivery.delivered_at)} by ${delivery.delivered_by_name || "system"}` : "pending fulfilment"}</div>
                      {delivery.notes && <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{delivery.notes}</div>}
                    </div>
                    <StatusBadge status={delivery.status} />
                  </div>
                  {delivery.status !== "delivered" && order.payment_status === "paid" && order.fulfillment_status !== "cancelled" && (
                    <form action={fulfillDeliveryAction} className="form" style={{ marginTop: 12, gap: 8 }}>
                      <input type="hidden" name="deliveryId" value={delivery.id} />
                      <input type="hidden" name="orderId" value={order.id} />
                      <div className="field">
                        <label htmlFor={`delivery-payload-${delivery.id}`}>Delivery content (encrypted before storage)</label>
                        <textarea id={`delivery-payload-${delivery.id}`} name="payload" className="textarea" rows={3} required maxLength={10000} placeholder="Code, activation instructions or secure delivery note…" />
                      </div>
                      <PendingButton className="btn btn-secondary btn-sm" pendingLabel="Delivering…" icon={<Send size={12} />}>
                        Mark as delivered
                      </PendingButton>
                    </form>
                  )}
                </div>
              ))}
              {deliveries.length === 0 && <p className="muted tiny">No delivery records.</p>}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2>Payment history</h2></div>
            <div className="panel-body">
              <div className="timeline">
                {transactions.map((transaction) => (
                  <div className="timeline-item" key={transaction.id}>
                    <strong>{transaction.type.replaceAll("_", " ")}</strong>
                    <span>{formatDateTime(transaction.created_at)} · {transaction.actor_name || "system"}</span>
                    {transaction.reference && <p>Reference: {transaction.reference}</p>}
                    {transaction.amount_minor !== null && <p>{formatMoney(transaction.amount_minor, order.currency, symbol, exponent)}</p>}
                  </div>
                ))}
                {transactions.length === 0 && <p className="muted tiny">No payment transactions.</p>}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2>Order timeline</h2><span className="badge neutral">{orderEvents.length}</span></div>
            <div className="panel-body">
              <div className="timeline">
                {orderEvents.map((event) => (
                  <div className="timeline-item" key={event.id}>
                    <strong>{event.event_type.replaceAll("_", " ")} {event.is_customer_visible ? "" : "· internal"}</strong>
                    <span>{formatDateTime(event.created_at)} · {event.actor_name || event.actor_type}</span>
                    <p>{event.message}</p>
                  </div>
                ))}
                {orderEvents.length === 0 && <p className="muted tiny">No timeline events.</p>}
              </div>
            </div>
          </div>
        </div>

        <aside className="stack">
          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Order controls</h3>
            <form action={updateFulfillmentAction} className="form" style={{ marginTop: 12, gap: 9 }}>
              <input type="hidden" name="orderId" value={order.id} />
              <div className="field">
                <label htmlFor="fulfillment-status">Fulfilment status</label>
                <select id="fulfillment-status" name="status" className="select" defaultValue={order.fulfillment_status}>
                  <option value="processing">Processing</option>
                  <option value="ready">Ready for delivery</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <PendingButton className="btn btn-secondary btn-sm" pendingLabel="Updating…">
                Update status
              </PendingButton>
            </form>
            {order.payment_status === "paid" && canVerify && (
              <>
                <div className="divider" />
                <form action={recordRefundAction} className="form" style={{ gap: 8 }}>
                  <input type="hidden" name="orderId" value={order.id} />
                  <div className="field">
                    <label htmlFor="refund-reason"><Undo2 size={12} /> Record a refund</label>
                    <input id="refund-reason" name="reason" className="input" placeholder="Refund reason (required)" maxLength={500} required />
                  </div>
                  <PendingButton className="btn btn-danger btn-sm" pendingLabel="Recording…">
                    Record refund
                  </PendingButton>
                </form>
                <p className="field-hint" style={{ marginTop: 7 }}>This records the refund in NEXUS SHOP. Process the actual money return in your payment provider.</p>
              </>
            )}
          </div>

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}><UserRound size={14} /> Customer</h3>
            <div className="kv-list" style={{ marginTop: 10 }}>
              <div className="kv"><span>Name</span><strong>{order.customer_name}</strong></div>
              <div className="kv"><span>Email</span><strong>{order.customer_email}</strong></div>
              <div className="kv"><span>Payment method</span><strong>{order.payment_method.replaceAll("_", " ")}</strong></div>
              <div className="kv"><span>Last update</span><strong>{formatDateTime(order.updated_at)}</strong></div>
            </div>
            {canCustomers && (
              <Link href={`/admin/customers/${order.user_id}`} className="btn btn-ghost btn-sm" style={{ marginTop: 10 }}>Open customer profile</Link>
            )}
          </div>

          {order.customer_note && (
            <div className="panel panel-pad">
              <h3 style={{ fontSize: 15 }}>Customer note</h3>
              <p className="muted tiny" style={{ marginTop: 8, whiteSpace: "pre-line" }}>{order.customer_note}</p>
            </div>
          )}

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Internal notes</h3>
            <p className="muted" style={{ marginTop: 8, whiteSpace: "pre-line", fontSize: 11 }}>{order.internal_notes || "No internal notes yet."}</p>
            <form action={addOrderNoteAction} className="form" style={{ marginTop: 12, gap: 8 }}>
              <input type="hidden" name="orderId" value={order.id} />
              <label htmlFor="order-internal-note" className="sr-only">Internal note</label>
              <textarea id="order-internal-note" name="note" className="textarea" rows={3} placeholder="Add a private note for staff…" maxLength={2000} required />
              <PendingButton className="btn btn-secondary btn-sm" pendingLabel="Saving…">
                Add note
              </PendingButton>
            </form>
          </div>

          <div className="notice warning"><ShieldAlert size={15} /><span className="tiny">Never request a customer's gaming account password. Delivery content is encrypted at rest.</span></div>
        </aside>
      </div>
    </>
  );
}
