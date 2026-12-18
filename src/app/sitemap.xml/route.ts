import { queryAll } from "@/lib/db";

export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function GET(request: Request) {
  const origin = (process.env.APP_URL || new URL(request.url).origin).replace(/\/$/, "");
  const [products, categories] = await Promise.all([
    queryAll<{ slug: string; updated_at: string }>(
      "SELECT slug, updated_at FROM products WHERE is_archived = 0 AND availability != 'unavailable' ORDER BY updated_at DESC",
    ),
    queryAll<{ slug: string; updated_at: string }>(
      "SELECT slug, updated_at FROM categories WHERE is_active = 1 ORDER BY sort_order",
    ),
  ]);
  const staticPaths = ["/", "/store", "/categories", "/deals", "/about", "/contact", "/faq", "/terms", "/privacy", "/refund-policy"];
  const urls = [
    ...staticPaths.map((path) => ({ loc: `${origin}${path}`, lastmod: null })),
    ...categories.map((category) => ({ loc: `${origin}/category/${category.slug}`, lastmod: category.updated_at })),
    ...products.map((product) => ({ loc: `${origin}/product/${product.slug}`, lastmod: product.updated_at })),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url><loc>${escapeXml(entry.loc)}</loc>${entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod.slice(0, 10))}</lastmod>` : ""}</url>`,
  )
  .join("\n")}
</urlset>`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
