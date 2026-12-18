import { FolderPlus, Pencil } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import type { CategoryRow } from "@/lib/types";
import { saveCategoryAction } from "@/lib/actions/admin-catalog";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Categories" };

function CategoryFields({ category }: { category?: CategoryRow }) {
  return (
    <>
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="form-grid">
        <div className="field">
          <label>Name</label>
          <input name="name" aria-label="Name" className="input" defaultValue={category?.name ?? ""} required maxLength={120} />
        </div>
        <div className="field">
          <label>Slug</label>
          <input name="slug" aria-label="Slug" className="input" defaultValue={category?.slug ?? ""} maxLength={120} placeholder="auto from name" />
        </div>
        <div className="field">
          <label>Accent color</label>
          <input name="accentColor" aria-label="Accent color" type="color" className="input" defaultValue={category?.accent_color ?? "#536DFE"} style={{ padding: 5 }} />
        </div>
        <div className="field">
          <label>Sort order</label>
          <input name="sortOrder" aria-label="Sort order" type="number" className="input" defaultValue={category?.sort_order ?? 0} />
        </div>
        <div className="field full">
          <label>Description</label>
          <textarea name="description" aria-label="Description" className="textarea" rows={2} defaultValue={category?.description ?? ""} maxLength={1000} />
        </div>
        <label className="checkbox full">
          <input type="checkbox" name="isActive" defaultChecked={category ? Boolean(category.is_active) : true} />
          Visible on the storefront
        </label>
      </div>
    </>
  );
}

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.categoriesManage);
  const params = await searchParams;
  const categories = await queryAll<CategoryRow>(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_archived = 0) AS product_count
     FROM categories c ORDER BY c.sort_order, c.name`,
  );
  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CATALOG</span>
          <h1>Categories</h1>
          <p>Categories organize the storefront. Deactivate a category instead of deleting it so existing products keep their context.</p>
        </div>
      </div>
      <Notice searchParams={params} />

      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-head"><h2><FolderPlus size={15} /> New category</h2></div>
        <div className="panel-body">
          <form action={saveCategoryAction} className="form">
            <CategoryFields />
            <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>CREATE CATEGORY</button>
          </form>
        </div>
      </div>

      <div className="grid-2">
        {categories.map((category) => (
          <details className="detail-section" key={category.id}>
            <summary>
              <span className="row" style={{ gap: 9 }}>
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: category.accent_color || "var(--blue)" }} />
                {category.name}
                <span className="badge neutral">{category.product_count ?? 0} products</span>
                {!category.is_active && <span className="badge danger">Hidden</span>}
              </span>
            </summary>
            <div className="detail-body">
              <form action={saveCategoryAction} className="form">
                <CategoryFields category={category} />
                <button className="btn btn-secondary btn-sm" type="submit" style={{ alignSelf: "flex-start" }}><Pencil size={13} /> SAVE CHANGES</button>
              </form>
            </div>
          </details>
        ))}
        {categories.length === 0 && <p className="muted tiny">No categories yet.</p>}
      </div>
    </>
  );
}
