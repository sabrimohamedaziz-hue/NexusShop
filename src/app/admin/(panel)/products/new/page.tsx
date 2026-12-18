import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import type { CategoryRow } from "@/lib/types";
import { ProductForm } from "@/components/ProductForm";
import { Notice } from "@/components/Notice";

export const metadata = { title: "New Product" };

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.productsManage);
  const params = await searchParams;
  const [settings, categories] = await Promise.all([
    getSettings(),
    queryAll<CategoryRow>("SELECT * FROM categories ORDER BY sort_order, name"),
  ]);
  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CATALOG / NEW</span>
          <h1>Add product</h1>
          <p>Publish a new digital product with accurate eligibility and delivery information.</p>
        </div>
        <div className="page-head-actions"><Link href="/admin/products" className="btn btn-ghost btn-sm">← Back to products</Link></div>
      </div>
      <Notice searchParams={params} />
      <ProductForm
        categories={categories}
        symbol={settings.currency_symbol || "DT"}
        exponent={Number(settings.currency_exponent || 3)}
      />
    </>
  );
}
