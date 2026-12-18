import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  Gamepad2,
  Gift,
  Headphones,
  Laptop,
  LockKeyhole,
  Monitor,
  PackageCheck,
  ShieldCheck,
  Snowflake,
  Sparkles,
} from "lucide-react";
import { queryAll } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { discountPercent, formatMoney, formatDate } from "@/lib/format";
import { safeHexColor } from "@/lib/validation";
import type { CategoryRow, ProductRow } from "@/lib/types";
import { ProductCard } from "@/components/ProductCard";
import { ShelfTile, shelfFill } from "@/components/ShelfTile";
import { HeroShowcaseCard } from "@/components/HeroShowcaseCard";

type PromotionRow = {
  id: number;
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string;
  cta_href: string;
  starts_at: string | null;
  ends_at: string | null;
};

const categoryIconMap: Record<string, React.ComponentType<{ size?: number }>> = {
  "gaming-subscriptions": Gamepad2,
  fortnite: Sparkles,
  "gift-cards": Gift,
  playstation: Monitor,
  xbox: Gamepad2,
  "pc-gaming": Laptop,
  "digital-products": Headphones,
};

export default async function HomePage() {
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);

  const [categories, products, promotions] = await Promise.all([
    queryAll<CategoryRow>(
      `SELECT c.*,
         (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_archived = 0 AND p.availability != 'unavailable') AS product_count
       FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.name`,
    ),
    queryAll<ProductRow>(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_archived = 0 AND p.availability != 'unavailable'
       ORDER BY p.is_featured DESC, p.created_at DESC LIMIT 8`,
    ),
    queryAll<PromotionRow>(
      `SELECT * FROM promotions
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY sort_order, id DESC LIMIT 1`,
    ),
  ]);
  const promo = promotions[0];
  const heroProduct = products[0] ?? null;
  const heroDiscount = heroProduct
    ? discountPercent(heroProduct.price_minor, heroProduct.compare_at_price_minor)
    : null;
  const availabilityLabels: Record<string, string> = {
    in_stock: "Available",
    preorder: "Pre-order",
    out_of_stock: "Out of stock",
    unavailable: "Unavailable",
  };
  const marqueeItems = [
    { icon: ShieldCheck, label: "Server-verified checkout" },
    { icon: PackageCheck, label: "Digital delivery" },
    { icon: LockKeyhole, label: "AES-256-GCM encrypted" },
    { icon: Headphones, label: "Support tickets" },
    { icon: Sparkles, label: "Clear product details" },
  ];
  const trustPillars = [
    {
      num: "01",
      icon: ShieldCheck,
      accent: "#7c90ff",
      title: "Secure checkout",
      body: "Passwords are hashed, sessions are server-side, and prices are recalculated in the database at checkout.",
    },
    {
      num: "02",
      icon: Headphones,
      accent: "#a985ff",
      title: "Customer support",
      body: "Open a ticket from your account or contact page. Our team can track it from first reply to resolution.",
    },
    {
      num: "03",
      icon: PackageCheck,
      accent: "#31d0aa",
      title: "Clear delivery",
      body: "Each product explains whether delivery is manual or automatic, what is required, and what to expect.",
    },
    {
      num: "04",
      icon: FileText,
      accent: "#a9d8ff",
      title: "Transparent details",
      body: "Eligibility, platform, region and billing conditions are shown before you buy. No fake reviews or sales counters.",
    },
  ];

  return (
    <>
      <section className={`hero${heroProduct ? " hero--split" : ""}`}>
        <div className="hero-media" aria-hidden="true">
          <img src="/brand/nexus-hero-bg.jpg" alt="" className="hero-bg-img" />
          <div className="hero-aurora" />
          <div className="hero-vignette" />
        </div>
        <div className="hero-flakes" aria-hidden="true">
          <Snowflake className="hero-flake f1" size={72} strokeWidth={0.9} />
          <Snowflake className="hero-flake f2" size={40} strokeWidth={1} />
          <Snowflake className="hero-flake f3" size={96} strokeWidth={0.8} />
          <Snowflake className="hero-flake f4" size={34} strokeWidth={1} />
          <Snowflake className="hero-flake f5" size={54} strokeWidth={0.9} />
          <Snowflake className="hero-flake f6" size={44} strokeWidth={1} />
        </div>
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow">
              <Snowflake size={12} aria-hidden="true" />
              {settings.hero_eyebrow || "DIGITAL GAMING RETAILER"}
            </span>
            <h1>{settings.hero_title || "LEVEL UP YOUR GAME."}</h1>
            <p className="hero-subtitle">
              {settings.hero_subtitle ||
                "Your destination for gaming subscriptions and digital products."}
            </p>
            <div className="hero-actions">
              <Link href={settings.hero_primary_href || "/store"} className="btn btn-primary btn-lg">
                {settings.hero_primary_label || "EXPLORE STORE"}
                <ArrowRight size={16} />
              </Link>
              <Link href={settings.hero_secondary_href || "/deals"} className="btn btn-secondary btn-lg">
                {settings.hero_secondary_label || "VIEW SPECIAL OFFERS"}
              </Link>
            </div>
            <div className="hero-meta">
              <span className="chip"><ShieldCheck size={13} /> Server-verified checkout</span>
              <span className="chip"><PackageCheck size={13} /> Digital delivery</span>
              <span className="chip"><Headphones size={13} /> Support tickets</span>
            </div>
          </div>

          {heroProduct && (
            <HeroShowcaseCard
              slug={heroProduct.slug}
              name={heroProduct.name}
              category={heroProduct.category_name ?? "Digital product"}
              imageUrl={heroProduct.image_url}
              priceLabel={formatMoney(heroProduct.price_minor, heroProduct.currency, symbol, exponent)}
              compareAtLabel={
                heroProduct.compare_at_price_minor !== null &&
                heroProduct.compare_at_price_minor > heroProduct.price_minor
                  ? formatMoney(heroProduct.compare_at_price_minor, heroProduct.currency, symbol, exponent)
                  : null
              }
              discount={heroDiscount}
              platform={heroProduct.platform}
              deliveryType={heroProduct.delivery_type}
              availabilityLabel={availabilityLabels[heroProduct.availability] ?? heroProduct.availability}
              isAvailable={["in_stock", "preorder"].includes(heroProduct.availability)}
            />
          )}
        </div>
        <svg className="hero-drift" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="nexus-drift-back" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(124, 176, 255, 0.2)" />
              <stop offset="50%" stopColor="rgba(169, 216, 255, 0.14)" />
              <stop offset="100%" stopColor="rgba(137, 91, 255, 0.2)" />
            </linearGradient>
            <linearGradient id="nexus-drift-front" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1c2a48" />
              <stop offset="100%" stopColor="#111a2e" />
            </linearGradient>
          </defs>
          <path
            d="M0,92 C170,148 320,58 520,84 C720,110 820,22 1020,56 C1200,86 1320,42 1440,76 L1440,160 L0,160 Z"
            fill="url(#nexus-drift-back)"
          />
          <path
            d="M0,124 C200,152 360,106 580,124 C800,142 960,88 1140,108 C1280,124 1380,110 1440,120 L1440,160 L0,160 Z"
            fill="url(#nexus-drift-front)"
          />
        </svg>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[0, 1].map((copy) => (
            <div className="marquee-group" key={copy}>
              {marqueeItems.map(({ icon: Icon, label }) => (
                <span className="marquee-item" key={label}>
                  <Icon size={13} />
                  {label}
                  <i className="marquee-dot" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <section className="section">
        <div className="container">
          <div className="section-head" data-reveal>
            <div>
              <span className="eyebrow">CHOOSE YOUR WORLD</span>
              <h2>Featured categories</h2>
              <p>Find your next game, subscription or digital upgrade.</p>
            </div>
            <Link href="/categories" className="btn btn-ghost btn-sm">
              All categories <ArrowRight size={14} />
            </Link>
          </div>
          <div className="category-grid">
            {categories.map((category, index) => {
              const Icon = categoryIconMap[category.slug] ?? Gamepad2;
              return (
                <Link
                  key={category.id}
                  href={`/category/${category.slug}`}
                  className="category-card"
                  data-reveal
                  style={{
                    "--accent": safeHexColor(category.accent_color),
                    "--reveal-delay": `${Math.min(index, 8) * 55}ms`,
                  } as React.CSSProperties}
                >
                  <div className="category-card-head">
                    <span className="icon"><Icon size={18} /></span>
                    <span className="category-card-index">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="category-card-body">
                    <span className="category-card-title">{category.name}</span>
                    <small>{category.product_count ?? 0} product{category.product_count === 1 ? "" : "s"}</small>
                  </div>
                  <ArrowUpRight size={14} className="category-card-arrow" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section-sm section-frost">
        <div className="container">
          <div className="section-head" data-reveal>
            <div>
              <span className="eyebrow">FRESH IN THE SHOP</span>
              <h2>Featured products</h2>
              <p>Real products, real prices, clear availability. No invented ratings.</p>
            </div>
            <Link href="/store" className="btn btn-ghost btn-sm">
              Browse the store <ArrowRight size={14} />
            </Link>
          </div>
          {products.length > 0 ? (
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
          ) : (
            <div className="empty-state">
              <span className="icon"><Gamepad2 size={22} /></span>
              <h3>The shelves are being stocked</h3>
              <p>New digital products will appear here as soon as they are published.</p>
            </div>
          )}
        </div>
      </section>

      {promo && (
        <section className="section-sm">
          <div className="container">
            <div className="promo" data-reveal>
              <div className="promo-copy">
                <span className="eyebrow purple">{promo.eyebrow || "SPECIAL OFFER"}</span>
                <h2>{promo.title}</h2>
                {promo.subtitle && <p>{promo.subtitle}</p>}
                {promo.ends_at && (
                  <p className="tiny" style={{ marginTop: 12 }}>
                    Offer ends {formatDate(promo.ends_at)}.
                  </p>
                )}
                <Link href={promo.cta_href} className="btn btn-primary btn-lg" style={{ marginTop: 24 }}>
                  {promo.cta_label} <ArrowRight size={15} />
                </Link>
              </div>
              <div className="promo-media">
                {promo.image_url && <img src={promo.image_url} alt="" />}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section section-frost">
        <div className="container">
          <div className="section-head" data-reveal>
            <div>
              <span className="eyebrow">BUILT ON THE BASICS</span>
              <h2>Why shop at NEXUS?</h2>
              <p>No inflated claims. Just the things that matter when you buy digital goods.</p>
            </div>
          </div>
          <div className="trust-grid">
            {trustPillars.map(({ num, icon: Icon, accent, title, body }, index) => (
              <div
                className="trust-card"
                key={num}
                data-reveal
                style={
                  {
                    "--trust-accent": accent,
                    "--reveal-delay": `${index * 70}ms`,
                  } as React.CSSProperties
                }
              >
                <div className="trust-card-top">
                  <span className="icon"><Icon size={18} /></span>
                  <span className="trust-num">{num}</span>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
