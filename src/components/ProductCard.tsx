import Link from "next/link";
import { ViewTransition } from "react";
import { discountPercent, formatMoney } from "@/lib/format";
import type { ProductRow } from "@/lib/types";
import { AvailabilityBadge } from "@/components/StatusBadge";
import { AddToCartForm } from "@/components/AddToCartForm";

export function ProductCard({
  product,
  symbol = "DT",
  exponent = 3,
  revealDelay = 0,
}: {
  product: ProductRow;
  symbol?: string;
  exponent?: number;
  revealDelay?: number;
}) {
  const discount = discountPercent(
    product.price_minor,
    product.compare_at_price_minor,
  );

  return (
    <article
      className="product-card"
      data-reveal
      style={{ "--reveal-delay": `${revealDelay}ms` } as React.CSSProperties}
    >
      <div className="product-media">
        <Link href={`/product/${product.slug}`} aria-label={product.name}>
          <ViewTransition name={`product-image-${product.id}`} share="morph" default="none">
            {product.image_url ? (
              <img src={product.image_url} alt={product.name} loading="lazy" />
            ) : (
              <div className="empty-state" style={{ minHeight: "100%", border: 0 }}>
                <span className="icon">N</span>
              </div>
            )}
          </ViewTransition>
        </Link>
        {discount !== null && <span className="discount">-{discount}%</span>}
        <span className="availability">
          <AvailabilityBadge availability={product.availability} />
        </span>
      </div>
      <div className="product-body">
        <span className="product-cat">{product.category_name ?? "Digital product"}</span>
        <h3 className="product-title">
          <Link href={`/product/${product.slug}`}>{product.name}</Link>
        </h3>
        <p className="product-desc">{product.short_description}</p>
        <div className="product-specs">
          {product.platform && <span className="product-spec">{product.platform}</span>}
          <span className="product-spec">{product.delivery_type === "automatic" ? "Auto stock" : "Manual"}</span>
        </div>
        <div className="product-bottom">
          <div className="price">
            {formatMoney(product.price_minor, product.currency, symbol, exponent)}
            {product.compare_at_price_minor !== null && product.compare_at_price_minor > product.price_minor && (
              <span className="price-old">
                {formatMoney(
                  product.compare_at_price_minor,
                  product.currency,
                  symbol,
                  exponent,
                )}
              </span>
            )}
          </div>
        </div>
        <div className="product-actions">
          <Link href={`/product/${product.slug}`} className="btn btn-secondary btn-sm">
            Details
          </Link>
          <AddToCartForm
            productId={product.id}
            variant="card"
            productName={product.name}
            productImage={product.image_url}
            disabled={
              product.is_archived === 1 ||
              !["in_stock", "preorder"].includes(product.availability)
            }
            ariaLabel={`Add ${product.name} to cart`}
          />
        </div>
      </div>
    </article>
  );
}
