import Link from "next/link";
import { notFound } from "next/navigation";
import { Gamepad2 } from "lucide-react";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { safeHexColor } from "@/lib/validation";
import { ProductCard } from "@/components/ProductCard";
import { ShelfTile, shelfFill } from "@/components/ShelfTile";
import type { CategoryRow, ProductRow } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = await queryOne<{ name: string; description: string | null }>(
    "SELECT name, description FROM categories WHERE slug = ? AND is_active = 1",
    [slug],
  );
  return category
    ? { title: category.name, description: category.description || `Browse ${category.name} products.` }
    : { title: "Category not found" };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = await queryOne<CategoryRow>(
    "SELECT * FROM categories WHERE slug = ? AND is_active = 1",
    [slug],
  );
  if (!category) notFound();
  const settings = await getSettings();
  const products = await queryAll<ProductRow>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.category_id = ? AND p.is_archived = 0 AND p.availability != 'unavailable'
     ORDER BY p.is_featured DESC, p.created_at DESC`,
    [category.id],
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/categories">Categories</Link><span className="sep">/</span>
            <span>{category.name}</span>
          </div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18, color: safeHexColor(category.accent_color, "#7C90FF") }}>
            NEXUS CATEGORY
          </span>
          <h1>{category.name}</h1>
          <p>{category.description || "Digital products in this category."}</p>
        </div>
      </section>
      <section className="section-sm">
        <div className="container">
          {products.length > 0 ? (
            <div className="product-grid">
              {products.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  symbol={settings.currency_symbol || "DT"}
                  exponent={Number(settings.currency_exponent || 3)}
                  revealDelay={index * 70}
                />
              ))}
              {Array.from({ length: shelfFill(products.length) }).map((_, index) => (
                <ShelfTile
                  key={`shelf-${index}`}
                  lead={index === 0}
                  revealDelay={(products.length + index) * 70}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="icon"><Gamepad2 size={22} /></span>
              <h3>Nothing here yet</h3>
              <p>This category has no published products right now.</p>
              <Link href="/store" className="btn btn-secondary">Browse all products</Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
