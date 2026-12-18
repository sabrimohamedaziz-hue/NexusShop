import Link from "next/link";
import { Plus, Percent } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDate, formatMoney } from "@/lib/format";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Coupons" };

type CouponRow = {
  id: number;
  code: string;
  discount_type: string;
  discount_value: number;
  min_order_minor: number;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit: number | null;
  used_count: number;
  is_active: number;
};

export default async function CouponsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.couponsManage);
  const params = await searchParams;
  const [settings, coupons] = await Promise.all([
    getSettings(),
    queryAll<CouponRow>(
      `SELECT id, code, discount_type, discount_value, min_order_minor, starts_at,
              expires_at, usage_limit, used_count, is_active
       FROM coupons ORDER BY created_at DESC, id DESC`,
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const now = new Date();
  const parseTs = (value: string) =>
    new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value.replace(" ", "T")}Z`);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">MARKETING</span>
          <h1>Coupons</h1>
          <p>Create discounts with real conditions. All coupon rules are revalidated on the server at checkout.</p>
        </div>
        <div className="page-head-actions"><Link href="/admin/coupons/new" className="btn btn-primary btn-sm"><Plus size={14} /> New coupon</Link></div>
      </div>
      <Notice searchParams={params} />
      <div className="table-wrap">
        {coupons.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><Percent size={22} /></span>
            <h3>No coupons yet</h3>
            <p>Create a coupon to run a controlled promotion.</p>
            <Link href="/admin/coupons/new" className="btn btn-primary btn-sm">Create coupon</Link>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Code</th><th>Discount</th><th>Min. order</th><th>Window</th><th>Usage</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {coupons.map((coupon) => {
                const scheduled = coupon.starts_at ? parseTs(coupon.starts_at) > now : false;
                const expired = coupon.expires_at ? parseTs(coupon.expires_at) < now : false;
                const exhausted = coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit;
                return (
                  <tr key={coupon.id}>
                    <td className="primary-cell mono-cell">{coupon.code}</td>
                    <td>{coupon.discount_type === "percent" ? `${coupon.discount_value}%` : formatMoney(coupon.discount_value, settings.currency, symbol, exponent)}</td>
                    <td>{formatMoney(coupon.min_order_minor, settings.currency, symbol, exponent)}</td>
                    <td><span className="sub" style={{ margin: 0 }}>{coupon.starts_at ? formatDate(coupon.starts_at) : "Now"} → {coupon.expires_at ? formatDate(coupon.expires_at) : "No expiry"}</span></td>
                    <td>{coupon.used_count}{coupon.usage_limit != null ? ` / ${coupon.usage_limit}` : ""}</td>
                    <td>
                      {!coupon.is_active ? <span className="badge danger">Inactive</span> : exhausted ? <span className="badge warning">Exhausted</span> : expired ? <span className="badge warning">Expired</span> : scheduled ? <span className="badge neutral">Scheduled</span> : <span className="badge success">Active</span>}
                    </td>
                    <td><Link href={`/admin/coupons/${coupon.id}`} className="btn btn-ghost btn-sm">Edit</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
