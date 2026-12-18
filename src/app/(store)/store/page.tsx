import Link from "next/link";
import { Gamepad2, Search } from "lucide-react";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { escapeLike } from "@/lib/validation";
import { ProductCard } from "@/components/ProductCard";
import { ShelfTile, shelfFill } from "@/components/ShelfTile";
import { Notice } from "@/components/Notice";
import type { CategoryRow, ProductRow } from "@/lib/types";

export const metadata = { title: "All Products" };

const PAGE_SIZE = 12;

export default async function StorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const category = typeof params.category === "string" ? params.category : "";
  const sort = typeof params.sort === "string" ? params.sort : "featured";
  const rawPage = Number(params.page);
  const requestedPage = Number.isFinite(rawPage) ? Math.max(1, Math.trunc(rawPage)) : 1;

  const where = ["p.is_archived = 0", "p.availability != 'unavailable'"];
  const values: (string | number)[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(p.name ILIKE ? ESCAPE '\\' OR p.short_description ILIKE ? ESCAPE '\\' OR p.description ILIKE ? ESCAPE '\\' OR COALESCE(p.platform, '') ILIKE ? ESCAPE '\\' OR COALESCE(c.name, '') ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (category) {
    where.push("c.slug = ?");
    values.push(category);
  }
  const orderBy =
    sort === "price_asc"
      ? "p.price_minor ASC, p.id DESC"
      : sort === "price_desc"
        ? "p.price_minor DESC, p.id DESC"
        : sort === "newest"
          ? "p.created_at DESC, p.id DESC"
          : "p.is_featured DESC, p.created_at DESC, p.id DESC";

  const total =
    (
      await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM products p LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${where.join(" AND ")}`,
        values,
      )
    )?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const [products, categories] = await Promise.all([
    queryAll<ProductRow>(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(" AND ")}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...values, PAGE_SIZE, (page - 1) * PAGE_SIZE],
    ),
    queryAll<CategoryRow>(
      "SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order, name",
    ),
  ]);
  const linkFor = (nextPage: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (category) sp.set("category", category);
    if (sort) sp.set("sort", sort);
    sp.set("page", String(nextPage));
    return `/store?${sp.toString()}`;
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>Store</span></div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18 }}>THE FULL ARMORY</span>
          <h1>All products</h1>
          <p>Subscriptions, gift cards and digital gaming goods. Every listing shows its real price and availability.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container">
          <Notice searchParams={params} />
          <form className="filter-bar" method="get" action="/store">
            <div className="search-form">
              <Search size={16} />
              <input
                className="input"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search the store…"
                aria-label="Search products"
              />
            </div>
            <select className="select" name="category" defaultValue={category} aria-label="Category">
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item.id} value={item.slug}>{item.name}</option>
              ))}
            </select>
            <select className="select" name="sort" defaultValue={sort} aria-label="Sort">
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
            <button className="btn btn-primary" type="submit">Filter</button>
            {(q || category || sort !== "featured") && (
              <Link href="/store" className="btn btn-ghost">Reset</Link>
            )}
          </form>

          <div className="results-enter" key={`${q}|${category}|${sort}|${page}`}>
            <div className="row-between" style={{ marginBottom: 16 }}>
              <p className="muted tiny">
                <strong className="count-pop">{total}</strong> product{total === 1 ? "" : "s"}
                {q ? ` for “${q}”` : ""}
              </p>
              <span className="badge neutral">Prices in {settings.currency || "TND"}</span>
            </div>

            {products.length > 0 ? (
              <>
                <div className="product-grid">
                  {products.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      symbol={symbol}
                      exponent={exponent}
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
                {pages > 1 && (
                  <nav className="pagination" aria-label="Pagination">
                    {page > 1 && <Link href={linkFor(page - 1)}>← Prev</Link>}
                    {Array.from({ length: pages }, (_, index) => index + 1)
                      .filter((number) => number === 1 || number === pages || Math.abs(number - page) <= 1)
                      .map((number, index, list) => (
                        <span key={number} style={{ display: "contents" }}>
                          {index > 0 && number - list[index - 1] > 1 && <span>…</span>}
                          <Link href={linkFor(number)} className={number === page ? "active" : ""}>{number}</Link>
                        </span>
                      ))}
                    {page < pages && <Link href={linkFor(page + 1)}>Next →</Link>}
                  </nav>
                )}
              </>
            ) : (
              <div className="empty-state">
                <span className="icon"><Gamepad2 size={22} /></span>
                <h3>No products matched</h3>
                <p>Try a different search or category. New products are added from the admin panel.</p>
                <Link href="/store" className="btn btn-secondary">Clear filters</Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
