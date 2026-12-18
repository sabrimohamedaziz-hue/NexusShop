import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Layers, Save } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { parsePositiveInt } from "@/lib/validation";
import type { CategoryRow, ProductRow } from "@/lib/types";
import { ProductForm } from "@/components/ProductForm";
import { Notice } from "@/components/Notice";
import { addDigitalStockAction, archiveProductAction } from "@/lib/actions/admin-catalog";

export const metadata = { title: "Edit Product" };

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.productsManage);
  const { id } = await params;
  const query = await searchParams;
  const productId = parsePositiveInt(id);
  if (!productId) notFound();
  const product = await queryOne<ProductRow>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    [productId],
  );
  if (!product) notFound();
  const [settings, categories, stock] = await Promise.all([
    getSettings(),
    queryAll<CategoryRow>("SELECT * FROM categories ORDER BY sort_order, name"),
    queryOne<{ available: number; assigned: number }>(
      `SELECT
         SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available,
         SUM(CASE WHEN status = 'assigned' THEN 1 ELSE 0 END) AS assigned
       FROM digital_stock WHERE product_id = ?`,
      [product.id],
    ),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CATALOG / EDIT</span>
          <h1>{product.name}</h1>
          <p>Product ID {product.id} · /{product.slug}</p>
        </div>
        <div className="page-head-actions">
          {!product.is_archived && (
            <Link href={`/product/${product.slug}`} className="btn btn-secondary btn-sm">View storefront</Link>
          )}
          <Link href="/admin/products" className="btn btn-ghost btn-sm">← Products</Link>
        </div>
      </div>
      <Notice searchParams={query} />

      {product.is_archived === 1 && (
        <div className="notice warning" style={{ marginBottom: 18 }}>
          This product is archived and hidden from the storefront. Existing orders keep their historical product details.
        </div>
      )}

      <div className="grid-2" style={{ gridTemplateColumns: "minmax(0, 1.4fr) minmax(280px, .6fr)", alignItems: "start", marginBottom: 18 }}>
        <div className="panel panel-pad">
          <h2 style={{ fontSize: 16 }}><Layers size={16} style={{ display: "inline", marginRight: 7 }} /> Digital stock</h2>
          <p className="muted tiny" style={{ marginTop: 6 }}>
            Available: <strong>{stock?.available ?? 0}</strong> · Assigned: <strong>{stock?.assigned ?? 0}</strong>
          </p>
          <form action={addDigitalStockAction} className="form" style={{ marginTop: 16 }}>
            <input type="hidden" name="productId" value={product.id} />
            <div className="field">
              <label htmlFor="codes">Add stock entries (one per line)</label>
              <textarea id="codes" name="codes" className="textarea" rows={4} required maxLength={50000} placeholder="Code or delivery instructions…" />
              <small className="field-hint">Entries are encrypted at rest and never shown in the catalog. Automatic delivery uses them when the product is configured for automatic fulfilment.</small>
            </div>
            <button className="btn btn-secondary btn-sm" type="submit" style={{ alignSelf: "flex-start" }}><Save size={13} /> Add encrypted stock</button>
          </form>
        </div>
        <div className="panel panel-pad">
          <h2 style={{ fontSize: 16 }}>Product lifecycle</h2>
          <p className="muted tiny" style={{ marginTop: 6 }}>
            Archiving hides the product without deleting order history. Restore it whenever you are ready.
          </p>
          <form action={archiveProductAction} style={{ marginTop: 16 }}>
            <input type="hidden" name="id" value={product.id} />
            <input type="hidden" name="archive" value={product.is_archived ? 0 : 1} />
            <button className={`btn btn-sm ${product.is_archived ? "btn-success" : "btn-danger"}`} type="submit">
              {product.is_archived ? <><ArchiveRestore size={13} /> Restore product</> : <><Archive size={13} /> Archive product</>}
            </button>
          </form>
        </div>
      </div>

      <ProductForm
        product={product}
        categories={categories}
        symbol={settings.currency_symbol || "DT"}
        exponent={Number(settings.currency_exponent || 3)}
      />
    </>
  );
}
