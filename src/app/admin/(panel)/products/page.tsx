import Link from "next/link";
import { Plus, Search, Package } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { escapeLike } from "@/lib/validation";
import type { ProductRow } from "@/lib/types";
import { Notice } from "@/components/Notice";
import { AvailabilityBadge } from "@/components/StatusBadge";

export const metadata = { title: "Products" };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.productsManage);
  const params = await searchParams;
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const status = typeof params.status === "string" ? params.status : "active";
  const where = ["1=1"];
  const values: (string | number)[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(p.name ILIKE ? ESCAPE '\\' OR p.slug ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern);
  }
  if (status === "active") where.push("p.is_archived = 0");
  if (status === "archived") where.push("p.is_archived = 1");
  const [products, totalRow] = await Promise.all([
    queryAll<ProductRow & { digital_stock_available: number }>(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug,
              (SELECT COUNT(*) FROM digital_stock ds WHERE ds.product_id = p.id AND ds.status = 'available') AS digital_stock_available
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(" AND ")} ORDER BY p.updated_at DESC, p.id DESC LIMIT 100`,
      values,
    ),
    queryOne<{ count: number }>(`SELECT COUNT(*) AS count FROM products p WHERE ${where.join(" AND ")}`, values),
  ]);
  const total = totalRow?.count ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CATALOG</span>
          <h1>Products</h1>
          <p>Create, price, publish and archive digital products. Archived products remain attached to historical orders.</p>
        </div>
        <div className="page-head-actions">
          <Link href="/admin/products/new" className="btn btn-primary btn-sm"><Plus size={14} /> Add product</Link>
        </div>
      </div>
      <Notice searchParams={params} />

      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/admin/products">
            <div className="search-form">
              <Search size={14} />
              <input className="input" name="q" defaultValue={q} placeholder="Search products…" aria-label="Search products" />
            </div>
            <select name="status" className="select" defaultValue={status} aria-label="Status" style={{ width: 140 }}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/admin/products" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
          <span className="muted tiny">{products.length} shown · {total} matched</span>
        </div>
        {products.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><Package size={22} /></span>
            <h3>No products found</h3>
            <p>Create a product or change the filters.</p>
            <Link href="/admin/products/new" className="btn btn-primary btn-sm">Add product</Link>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Availability</th><th>Stock</th><th>Delivery</th><th>Updated</th><th></th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="table-product">
                      {product.image_url ? <img src={product.image_url} alt="" className="table-thumb" /> : <span className="table-thumb" />}
                      <div>
                        <span className="primary-cell">{product.name}</span>
                        <span className="sub">/{product.slug} {product.is_archived ? "· archived" : ""}</span>
                      </div>
                    </div>
                  </td>
                  <td>{product.category_name ?? "Uncategorized"}</td>
                  <td>{formatMoney(product.price_minor, product.currency, symbol, exponent)}</td>
                  <td><AvailabilityBadge availability={product.availability} /></td>
                  <td>{product.delivery_type === "automatic" ? `${product.digital_stock_available} keys` : product.stock_quantity !== null ? product.stock_quantity : "—"}</td>
                  <td>{product.delivery_type}</td>
                  <td>{formatDateTime(product.updated_at)}</td>
                  <td><Link href={`/admin/products/${product.id}`} className="btn btn-ghost btn-sm">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
