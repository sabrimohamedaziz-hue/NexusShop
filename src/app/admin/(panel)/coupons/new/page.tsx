import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import type { CategoryRow, ProductRow } from "@/lib/types";
import { CouponForm } from "@/components/CouponForm";
import { Notice } from "@/components/Notice";

export const metadata = { title: "New Coupon" };

export default async function NewCouponPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.couponsManage);
  const params = await searchParams;
  const [settings, categories, products] = await Promise.all([
    getSettings(),
    queryAll<CategoryRow>("SELECT * FROM categories ORDER BY sort_order, name"),
    queryAll<ProductRow>("SELECT * FROM products WHERE is_archived = 0 ORDER BY name"),
  ]);
  return (
    <>
      <div className="page-head">
        <div><span className="eyebrow">MARKETING / NEW</span><h1>Create coupon</h1><p>Set clear limits and eligibility rules.</p></div>
        <div className="page-head-actions"><Link href="/admin/coupons" className="btn btn-ghost btn-sm">← Coupons</Link></div>
      </div>
      <Notice searchParams={params} />
      <CouponForm categories={categories} products={products} symbol={settings.currency_symbol || "DT"} exponent={Number(settings.currency_exponent || 3)} />
    </>
  );
}
