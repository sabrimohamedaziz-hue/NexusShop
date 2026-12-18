import Link from "next/link";
import { Tag, ArrowRight } from "lucide-react";
import { queryAll } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/format";
import { ProductCard } from "@/components/ProductCard";
import { ShelfTile, shelfFill } from "@/components/ShelfTile";
import type { ProductRow } from "@/lib/types";

export const metadata = { title: "Special Offers" };

type Promotion = {
  id: number;
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string;
  cta_href: string;
  ends_at: string | null;
};

export default async function DealsPage() {
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const [discounted, promotions] = await Promise.all([
    queryAll<ProductRow>(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_archived = 0 AND p.availability != 'unavailable'
         AND p.compare_at_price_minor IS NOT NULL
         AND p.compare_at_price_minor > p.price_minor
       ORDER BY p.is_featured DESC, p.updated_at DESC`,
    ),
    queryAll<Promotion>(
      `SELECT * FROM promotions
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY sort_order, id DESC`,
    ),
  ]);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>Deals</span></div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18 }}>LIMITED-TIME OFFERS</span>
          <h1>Special offers</h1>
          <p>Only real configured discounts appear here. No fake countdowns, inflated prices or invented savings.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container stack" style={{ gap: 32 }}>
          {promotions.map((promo) => (
            <div className="promo promo-deals" key={promo.id} data-reveal>
              <div className="promo-aurora" aria-hidden="true" />
              <span className="promo-ribbon" aria-hidden="true">LIMITED OFFER</span>
              <div className="promo-copy">
                <span className="eyebrow purple">{promo.eyebrow || "FEATURED"}</span>
                <h2>{promo.title}</h2>
                {promo.subtitle && <p>{promo.subtitle}</p>}
                {promo.ends_at && <p className="tiny">Ends {formatDate(promo.ends_at)}.</p>}
                <Link href={promo.cta_href} className="btn btn-primary" style={{ marginTop: 22 }}>
                  {promo.cta_label} <ArrowRight size={14} />
                </Link>
              </div>
              <div className="promo-media">
                {promo.image_url && <img src={promo.image_url} alt="" />}
              </div>
            </div>
          ))}

          <div>
            <div className="section-head" data-reveal>
              <div>
                <span className="eyebrow">PRICE DROPS</span>
                <h2>Discounted products</h2>
              </div>
            </div>
            {discounted.length > 0 ? (
              <div className="product-grid">
                {discounted.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    symbol={symbol}
                    exponent={exponent}
                    revealDelay={index * 70}
                  />
                ))}
                {Array.from({ length: shelfFill(discounted.length) }).map((_, index) => (
                  <ShelfTile
                    key={`shelf-${index}`}
                    lead={index === 0}
                    revealDelay={(discounted.length + index) * 70}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="icon"><Tag size={22} /></span>
                <h3>No discounted products right now</h3>
                <p>When an administrator sets a genuine promotional price, the product will appear here.</p>
                <Link href="/store" className="btn btn-secondary">Browse the store</Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
