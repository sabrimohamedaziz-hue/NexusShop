import Link from "next/link";
import { Banknote, CircleDollarSign, CreditCard, ReceiptText, Undo2, Wallet } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { BarChart, DonutChart } from "@/components/Charts";

export const metadata = { title: "Financial Overview" };

export default async function FinancialPage() {
  await requireSuperAdmin();
  const [
    settings,
    paid,
    refunded,
    pending,
    discountsRow,
    taxRow,
    enabledProvidersRow,
    monthlyDesc,
    paymentStatus,
    recent,
  ] = await Promise.all([
    getSettings(),
    queryOne<{ total: number; count: number }>("SELECT COALESCE(SUM(total_minor),0) AS total, COUNT(*) AS count FROM orders WHERE payment_status='paid'"),
    queryOne<{ total: number; count: number }>("SELECT COALESCE(SUM(total_minor),0) AS total, COUNT(*) AS count FROM orders WHERE payment_status='refunded'"),
    queryOne<{ total: number; count: number }>("SELECT COALESCE(SUM(amount_minor),0) AS total, COUNT(*) AS count FROM payments WHERE status IN ('pending','verification')"),
    queryOne<{ total: number }>("SELECT COALESCE(SUM(discount_minor),0) AS total FROM orders WHERE payment_status='paid'"),
    queryOne<{ total: number }>("SELECT COALESCE(SUM(tax_minor),0) AS total FROM orders WHERE payment_status='paid'"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM payment_providers WHERE is_enabled=1"),
    queryAll<{ month: string; total: number }>(
      "SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, SUM(total_minor) AS total FROM orders WHERE payment_status='paid' GROUP BY month ORDER BY month DESC LIMIT 12",
    ),
    queryAll<{ label: string; value: number }>("SELECT status AS label, COUNT(*) AS value FROM payments GROUP BY status ORDER BY value DESC"),
    queryAll<{ id: number; order_number: string; customer_name: string; total_minor: number; currency: string; payment_status: string; created_at: string }>(
      "SELECT id, order_number, customer_name, total_minor, currency, payment_status, created_at FROM orders ORDER BY total_minor DESC, created_at DESC LIMIT 10",
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const money = (minor: number) => formatMoney(minor, settings.currency, symbol, exponent);
  const discounts = discountsRow?.total ?? 0;
  const tax = taxRow?.total ?? 0;
  const enabledProviders = enabledProvidersRow?.count ?? 0;
  const average = paid?.count ? Math.round((paid.total ?? 0) / paid.count) : 0;
  const net = (paid?.total ?? 0) - (refunded?.total ?? 0);
  const monthly = monthlyDesc.reverse();

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">MONEY DESK</span>
          <h1>Financial overview</h1>
          <p>Revenue and payment records from the database. Refund figures are recorded refunds, not external settlement confirmations.</p>
        </div>
        <div className="page-head-actions"><Link href="/admin/reports" className="btn btn-secondary btn-sm">Detailed reports</Link><Link href="/admin/payments" className="btn btn-primary btn-sm">Payment queue</Link></div>
      </div>

      <div className="stat-grid">
        <div className="stat-card" style={{ "--stat-color": "var(--success)" } as React.CSSProperties}><div className="stat-label"><Wallet size={12} /> Gross paid</div><div className="stat-value">{money(paid?.total ?? 0)}</div><div className="stat-note">{paid?.count ?? 0} paid orders</div></div>
        <div className="stat-card" style={{ "--stat-color": "var(--danger)" } as React.CSSProperties}><div className="stat-label"><Undo2 size={12} /> Refunded</div><div className="stat-value">{money(refunded?.total ?? 0)}</div><div className="stat-note">{refunded?.count ?? 0} recorded refunds</div></div>
        <div className="stat-card" style={{ "--stat-color": "var(--blue)" } as React.CSSProperties}><div className="stat-label"><CircleDollarSign size={12} /> Net recorded</div><div className="stat-value">{money(net)}</div><div className="stat-note">Paid minus refunded</div></div>
        <div className="stat-card" style={{ "--stat-color": "var(--warning)" } as React.CSSProperties}><div className="stat-label"><CreditCard size={12} /> Awaiting payment</div><div className="stat-value">{money(pending?.total ?? 0)}</div><div className="stat-note">{pending?.count ?? 0} payment records</div></div>
        <div className="stat-card"><div className="stat-label"><ReceiptText size={12} /> Average order</div><div className="stat-value">{money(average)}</div><div className="stat-note">Paid orders</div></div>
        <div className="stat-card"><div className="stat-label"><Banknote size={12} /> Discounts</div><div className="stat-value">{money(discounts)}</div><div className="stat-note">Coupon savings</div></div>
        <div className="stat-card"><div className="stat-label">Tax collected</div><div className="stat-value">{money(tax)}</div><div className="stat-note">Configured tax</div></div>
        <div className="stat-card"><div className="stat-label">Payment methods</div><div className="stat-value">{enabledProviders}</div><div className="stat-note">Enabled providers</div></div>
      </div>

      <div className="chart-grid">
        <div className="chart-card wide">
          <div className="chart-head"><div><h3>Monthly paid revenue</h3><p>Last 12 months with activity</p></div></div>
          <BarChart data={monthly.map((row) => ({ label: row.month.slice(2), value: row.total }))} valueLabel={money} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Payment statuses</h3><p>All payment records</p></div></div>
          <DonutChart data={paymentStatus} centerLabel="PAYMENTS" centerValue={String(paymentStatus.reduce((sum, row) => sum + row.value, 0))} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Finance notes</h3><p>Read before reconciling</p></div></div>
          <ul className="stack muted" style={{ gap: 10, fontSize: 11 }}>
            <li>• Paid revenue comes from order totals, not external provider settlement files.</li>
            <li>• Recording a refund in NEXUS SHOP does not move money. Complete the actual refund in your payment provider.</li>
            <li>• No card numbers or CVVs are stored in this system.</li>
            <li>• Outstanding manual payments require an administrator to verify the reference.</li>
          </ul>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Largest orders</h2><span className="badge neutral">{recent.length}</span></div>
        <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
          <table className="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Payment</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {recent.map((order) => (
                <tr key={order.id}>
                  <td className="primary-cell">{order.order_number}</td>
                  <td>{order.customer_name}</td>
                  <td>{formatDateTime(order.created_at)}</td>
                  <td><span className="badge neutral">{order.payment_status}</span></td>
                  <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                  <td><Link href={`/admin/orders/${order.id}`} className="btn btn-ghost btn-sm">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
