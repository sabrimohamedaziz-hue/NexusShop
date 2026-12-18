import Link from "next/link";
import { CreditCard } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Payments" };

type Payment = {
  id: number; order_id: number; order_number: string; customer_name: string; provider: string;
  status: string; amount_minor: number; currency: string; reference: string | null;
  reviewed_at: string | null; created_at: string;
};

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission(PERMISSIONS.paymentsVerify);
  const canOrders = actor.permissions.includes(PERMISSIONS.ordersManage);
  const params = await searchParams;
  const status = typeof params.status === "string" ? params.status : "";
  const [settings, payments, verifiedTotalRow, awaiting, enabledProvidersRow] = await Promise.all([
    getSettings(),
    queryAll<Payment>(
      `SELECT p.id, p.order_id, o.order_number, o.customer_name, p.provider, p.status,
              p.amount_minor, p.currency, p.reference, p.reviewed_at, p.created_at
       FROM payments p JOIN orders o ON o.id = p.order_id
       ${status ? "WHERE p.status = ?" : ""}
       ORDER BY CASE WHEN p.status IN ('pending','verification') THEN 0 ELSE 1 END, p.created_at DESC, p.id DESC LIMIT 200`,
      status ? [status] : [],
    ),
    queryOne<{ total: number }>("SELECT COALESCE(SUM(amount_minor),0) AS total FROM payments WHERE status = 'paid'"),
    queryOne<{ total: number; count: number }>("SELECT COALESCE(SUM(amount_minor),0) AS total, COUNT(*) AS count FROM payments WHERE status IN ('pending','verification')"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM payment_providers WHERE is_enabled = 1"),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const verifiedTotal = verifiedTotalRow?.total ?? 0;
  const enabledProviders = enabledProvidersRow?.count ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">FINANCE OPS</span>
          <h1>Payments</h1>
          <p>Verify manual payments and follow every transaction. No card data is stored by NEXUS SHOP.</p>
        </div>
      </div>
      <Notice searchParams={params} />

      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))" }}>
        <div className="stat-card"><div className="stat-label">Verified payments</div><div className="stat-value">{formatMoney(verifiedTotal, settings.currency, symbol, exponent)}</div><div className="stat-note">Sum of paid payment records</div></div>
        <div className="stat-card"><div className="stat-label">Awaiting review</div><div className="stat-value">{awaiting?.count ?? 0}</div><div className="stat-note">{formatMoney(awaiting?.total ?? 0, settings.currency, symbol, exponent)} pending</div></div>
        <div className="stat-card"><div className="stat-label">Payment providers</div><div className="stat-value">{enabledProviders}</div><div className="stat-note">Enabled methods</div></div>
      </div>

      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/admin/payments">
            <select name="status" className="select" defaultValue={status} aria-label="Payment status" style={{ width: 170 }}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="verification">Verification</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/admin/payments" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
          <span className="muted tiny">{payments.length} records</span>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><CreditCard size={22} /></span>
            <h3>No payments</h3>
            <p>Payments are created when customers place orders.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Provider</th><th>Reference</th><th>Status</th><th>Amount</th><th>Created</th><th></th></tr></thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="primary-cell">{payment.order_number}</td>
                  <td>{payment.customer_name}</td>
                  <td>{payment.provider.replaceAll("_", " ")}</td>
                  <td>{payment.reference || <span className="muted">none</span>}</td>
                  <td><StatusBadge status={payment.status} /></td>
                  <td>{formatMoney(payment.amount_minor, payment.currency, symbol, exponent)}</td>
                  <td>{formatDateTime(payment.created_at)}<span className="sub">{payment.reviewed_at ? `reviewed ${formatDateTime(payment.reviewed_at)}` : "not reviewed"}</span></td>
                  <td>{canOrders && <Link href={`/admin/orders/${payment.order_id}`} className="btn btn-secondary btn-sm">Review</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
