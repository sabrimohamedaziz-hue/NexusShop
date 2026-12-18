import Link from "next/link";
import { ArrowUpRight, Gamepad2, Gift, Headphones, Laptop, Monitor, Sparkles } from "lucide-react";
import { queryAll } from "@/lib/db";
import { safeHexColor } from "@/lib/validation";
import type { CategoryRow } from "@/lib/types";

export const metadata = { title: "Categories" };

const iconMap: Record<string, React.ComponentType<{ size?: number }>> = {
  "gaming-subscriptions": Gamepad2,
  fortnite: Sparkles,
  "gift-cards": Gift,
  playstation: Monitor,
  xbox: Gamepad2,
  "pc-gaming": Laptop,
  "digital-products": Headphones,
};

export default async function CategoriesPage() {
  const categories = await queryAll<CategoryRow>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_archived = 0 AND p.availability != 'unavailable') AS product_count
     FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.name`,
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>Categories</span></div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18 }}>PICK YOUR LANE</span>
          <h1>Shop by category</h1>
          <p>From game subscriptions to gift cards and PC digital goods.</p>
        </div>
      </section>
      <section className="section-sm">
        <div className="container">
          <div className="category-grid category-grid--auto">
            {categories.map((category, index) => {
              const Icon = iconMap[category.slug] ?? Gamepad2;
              return (
                <Link
                  key={category.id}
                  href={`/category/${category.slug}`}
                  className="category-card"
                  data-reveal
                  style={{
                    "--accent": safeHexColor(category.accent_color),
                    "--reveal-delay": `${Math.min(index, 10) * 55}ms`,
                  } as React.CSSProperties}
                >
                  <div className="category-card-head">
                    <span className="icon"><Icon size={18} /></span>
                    <span className="category-card-index">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="category-card-body">
                    <span className="category-card-title">{category.name}</span>
                    <small>{category.product_count ?? 0} product{(category.product_count ?? 0) === 1 ? "" : "s"}</small>
                  </div>
                  <ArrowUpRight size={14} className="category-card-arrow" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
