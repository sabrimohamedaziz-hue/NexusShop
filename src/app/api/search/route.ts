import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

type SearchRow = {
  id: number;
  name: string;
  slug: string;
  price_minor: number;
  currency: string;
  image_url: string | null;
  category_name: string | null;
};

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await queryAll<SearchRow>(
    `SELECT p.id, p.name, p.slug, p.price_minor, p.currency, p.image_url, c.name AS category_name
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_archived = 0 AND p.availability != 'unavailable'
       AND (p.name ILIKE ? ESCAPE '\\' OR p.short_description ILIKE ? ESCAPE '\\' OR COALESCE(p.platform, '') ILIKE ? ESCAPE '\\' OR COALESCE(c.name, '') ILIKE ? ESCAPE '\\')
     ORDER BY p.is_featured DESC, p.created_at DESC
     LIMIT 6`,
    [pattern, pattern, pattern, pattern],
  );
  return NextResponse.json(
    {
      results: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        image: row.image_url,
        category: row.category_name || "Digital product",
        price: formatMoney(row.price_minor, row.currency, symbol, exponent),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
