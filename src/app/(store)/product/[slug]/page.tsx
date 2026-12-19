import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ShieldCheck, Truck, Undo2 } from "lucide-react";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";
import type { ProductRow } from "@/lib/types";
import { AvailabilityBadge } from "@/components/StatusBadge";
import { ProductCard } from "@/components/ProductCard";
import { AddToCartForm } from "@/components/AddToCartForm";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductPrice } from "@/components/AnimatedPrice";

type ProductImage = { id: number; url: string; alt_text: string | null };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await queryOne<{ name: string; short_description: string; image_url: string | null }>(
    "SELECT name, short_description, image_url FROM products WHERE slug = ? AND is_archived = 0",
    [slug],
  );
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.short_description,
    openGraph: {
      title: product.name,
      description: product.short_description,
      images: product.image_url ? [{ url: product.image_url, alt: product.name }] : undefined,
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await queryOne<ProductRow>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.slug = ? AND p.is_archived = 0`,
    [slug],
  );
  if (!product) notFound();

  const [settings, images, related] = await Promise.all([
    getSettings(),
    queryAll<ProductImage>(
      "SELECT id, url, alt_text FROM product_images WHERE product_id = ? ORDER BY sort_order",
      [product.id],
    ),
    queryAll<ProductRow>(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_archived = 0 AND p.id != ? AND p.availability != 'unavailable'
       ORDER BY CASE WHEN p.category_id = ? THEN 0 ELSE 1 END, p.is_featured DESC, p.created_at DESC LIMIT 4`,
      [product.id, product.category_id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const gallery = images.length
    ? images
    : product.image_url
      ? [{ id: 0, url: product.image_url, alt_text: product.name }]
      : [];
  const canBuy = ["in_stock", "preorder"].includes(product.availability);
  const origin = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.short_description,
    image: gallery.map((image) => image.url.startsWith("http") ? image.url : `${origin}${image.url}`),
    brand: { "@type": "Brand", name: settings.store_name || "NEXUS SHOP" },
    category: product.category_name || "Digital gaming",
    offers: {
      "@type": "Offer",
      price: (product.price_minor / 10 ** exponent).toFixed(exponent),
      priceCurrency: product.currency,
      availability: canBuy
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      url: `${origin}/product/${product.slug}`,
    },
  }).replaceAll("<", "\\u003c");

  const detailSections = [
    { title: "Product description", body: product.description },
    { title: "Eligibility requirements", body: product.eligibility || "No special eligibility information is configured. Contact support before ordering if you are unsure." },
    {
      title: "Subscription and billing",
      body:
        [product.subscription_duration && `Duration: ${product.subscription_duration}`,
          product.billing_terms,
          product.activation_process && `Activation / delivery: ${product.activation_process}`]
          .filter(Boolean)
          .join("\n\n") || "This is a one-time digital product. No recurring billing is managed by NEXUS SHOP.",
    },
    { title: "Delivery", body: `${product.delivery_time || "Delivery time is confirmed after payment."}\n\nDelivery type: ${product.delivery_type === "automatic" ? "Automatic when verified stock and integration are configured." : "Manual fulfilment by the NEXUS SHOP team."}` },
    { title: "Refund conditions", body: product.refund_policy || "See the store refund policy. Digital goods have specific refund limitations." },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData.replace(/</g, "\\u003c") }}
      />
      <div className="container" style={{ paddingTop: 26 }}>
        <div className="breadcrumbs">
          <Link href="/">Home</Link><span className="sep">/</span>
          <Link href="/store">Store</Link><span className="sep">/</span>
          {product.category_slug && (
            <>
              <Link href={`/category/${product.category_slug}`}>{product.category_name}</Link>
              <span className="sep">/</span>
            </>
          )}
          <span>{product.name}</span>
        </div>
      </div>

      <section className="section-sm">
        <div className="container">
          <div className="product-detail">
            <ProductGallery
              productId={product.id}
              name={product.name}
              images={gallery.map((image) => ({ id: image.id, url: image.url, alt_text: image.alt_text ?? null }))}
            />

            <div className="product-info" data-reveal>
              <div className="row wrap">
                <span className="badge purple">{product.category_name || "Digital"}</span>
                <AvailabilityBadge availability={product.availability} />
                <span className="badge neutral">{product.product_type.replaceAll("_", " ")}</span>
              </div>
              <h1>{product.name}</h1>
              <p className="short-desc">{product.short_description}</p>

              <ProductPrice
                priceMinor={product.price_minor}
                compareAtMinor={product.compare_at_price_minor}
                currency={product.currency}
                symbol={symbol}
                exponent={exponent}
              />

              <div className="product-buybox">
                <div className="product-facts">
                  <div className="fact"><span>Platform</span><strong>{product.platform || "See description"}</strong></div>
                  <div className="fact"><span>Region</span><strong>{product.region || "Check before purchase"}</strong></div>
                  <div className="fact"><span>Delivery</span><strong>{product.delivery_type === "automatic" ? "Automatic (when configured)" : "Manual fulfilment"}</strong></div>
                  <div className="fact"><span>Currency</span><strong>{product.currency}</strong></div>
                </div>

                <AddToCartForm
                  productId={product.id}
                  variant="detail"
                  disabled={!canBuy}
                  productName={product.name}
                  productImage={product.image_url}
                />

                <ul className="stack" style={{ gap: 9, marginTop: 18 }}>
                  <li className="row muted tiny"><ShieldCheck size={14} /> Secure checkout with server-side price verification</li>
                  <li className="row muted tiny"><Truck size={14} /> Delivery details are confirmed after payment</li>
                  <li className="row muted tiny"><Undo2 size={14} /> Refund conditions shown before purchase</li>
                </ul>
              </div>

              <div className="chip-row" style={{ marginTop: 16 }}>
                <span className="chip"><Check size={12} /> Clear product information</span>
                <span className="chip"><Check size={12} /> No gaming account sales</span>
              </div>
            </div>
          </div>

          <div className="detail-sections">
            {detailSections.map((section) => (
              <details key={section.title} className="detail-section" open={section.title === "Product description"}>
                <summary>{section.title}</summary>
                <div className="detail-body">{section.body}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section-sm">
          <div className="container">
            <div className="section-head" data-reveal>
              <div>
                <span className="eyebrow">KEEP EXPLORING</span>
                <h2>You may also like</h2>
              </div>
              <Link href="/store" className="btn btn-ghost btn-sm">Browse all</Link>
            </div>
            <div className="product-grid">
              {related.map((item, index) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  symbol={symbol}
                  exponent={exponent}
                  revealDelay={index * 70}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="mobile-buybar">
        <div className="mobile-buybar-inner">
          <div className="mobile-buybar-price">
            <span className="price">
              {formatMoney(product.price_minor, product.currency, symbol, exponent)}
            </span>
            {product.compare_at_price_minor !== null && product.compare_at_price_minor > product.price_minor && (
              <span className="price-old">
                {formatMoney(product.compare_at_price_minor, product.currency, symbol, exponent)}
              </span>
            )}
          </div>
          <AddToCartForm
            productId={product.id}
            variant="compact"
            disabled={!canBuy}
            productName={product.name}
            productImage={product.image_url}
          />
        </div>
      </div>
      <div className="mobile-buybar-spacer" aria-hidden="true" />
    </>
  );
}
