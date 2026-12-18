import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { parsePositiveInt } from "@/lib/validation";
import type { CategoryRow, ProductRow } from "@/lib/types";
import { CouponForm } from "@/components/CouponForm";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Edit Coupon" };

type Coupon = {
  id: number; code: string; description: string | null; discount_type: "percent" | "fixed";
  discount_value: number; min_order_minor: number; starts_at: string | null; expires_at: string | null;
  usage_limit: number | null; per_user_limit: number; is_active: number; applies_to_category_id: number | null;
  used_count: number;
};

export default async function EditCouponPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.couponsManage);
  const { id } = await params;
  const query = await searchParams;
  const couponId = parsePositiveInt(id);
  if (!couponId) notFound();
  const coupon = await queryOne<Coupon>(
    `SELECT id, code, description, discount_type, discount_value, min_order_minor,
            starts_at, expires_at, usage_limit, per_user_limit, is_active,
            applies_to_category_id, used_count
     FROM coupons WHERE id = ?`,
    [couponId],
  );
  if (!coupon) notFound();
  const [settings, categories, products, selectedRows] = await Promise.all([
    getSettings(),
    queryAll<CategoryRow>("SELECT * FROM categories ORDER BY sort_order, name"),
    queryAll<ProductRow>("SELECT * FROM products WHERE is_archived = 0 ORDER BY name"),
    queryAll<{ product_id: number }>("SELECT product_id FROM coupon_products WHERE coupon_id = ?", [coupon.id]),
  ]);
  const selected = selectedRows.map((row) => row.product_id);

  return (
    <>
      <div className="page-head">
        <div><span className="eyebrow">MARKETING / EDIT</span><h1>{coupon.code}</h1><p>Used {coupon.used_count} time{coupon.used_count === 1 ? "" : "s"} · changes apply immediately.</p></div>
        <div className="page-head-actions"><Link href="/admin/coupons" className="btn btn-ghost btn-sm">← Coupons</Link></div>
      </div>
      <Notice searchParams={query} />
      <CouponForm
        coupon={coupon}
        categories={categories}
        products={products}
        selectedProductIds={selected}
        symbol={settings.currency_symbol || "DT"}
        exponent={Number(settings.currency_exponent ?? 3)}
      />
    </>
  );
}
