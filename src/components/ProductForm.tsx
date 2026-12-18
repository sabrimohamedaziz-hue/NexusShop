import Link from "next/link";
import { saveProductAction } from "@/lib/actions/admin-catalog";
import type { CategoryRow, ProductRow } from "@/lib/types";

function priceInput(minor: number | null | undefined, exponent: number) {
  if (minor === null || minor === undefined) return "";
  return String(minor / 10 ** exponent);
}

export function ProductForm({
  product,
  categories,
  symbol,
  exponent,
}: {
  product?: ProductRow;
  categories: CategoryRow[];
  symbol: string;
  exponent: number;
}) {
  return (
    <form action={saveProductAction} className="form" encType="multipart/form-data">
      <input type="hidden" name="id" value={product?.id ?? 0} />
      <div className="panel">
        <div className="panel-head"><h2>Product details</h2><span className="badge neutral">Prices in {symbol}</span></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="name">Product name</label>
              <input id="name" name="name" className="input" defaultValue={product?.name ?? ""} required maxLength={180} />
            </div>
            <div className="field">
              <label htmlFor="slug">Slug</label>
              <input id="slug" name="slug" className="input" defaultValue={product?.slug ?? ""} maxLength={180} placeholder="Generated from name if empty" />
            </div>
            <div className="field">
              <label htmlFor="categoryId">Category</label>
              <select id="categoryId" name="categoryId" className="select" defaultValue={product?.category_id ?? ""}>
                <option value="">Uncategorized</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="shortDescription">Short description</label>
              <input id="shortDescription" name="shortDescription" className="input" defaultValue={product?.short_description ?? ""} required maxLength={400} />
            </div>
            <div className="field full">
              <label htmlFor="description">Full description</label>
              <textarea id="description" name="description" className="textarea" rows={9} defaultValue={product?.description ?? ""} required maxLength={20000} />
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Pricing & availability</h2></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="price">Selling price ({symbol})</label>
              <input id="price" name="price" className="input" inputMode="decimal" defaultValue={priceInput(product?.price_minor, exponent)} required />
            </div>
            <div className="field">
              <label htmlFor="compareAtPrice">Compare-at price ({symbol})</label>
              <input id="compareAtPrice" name="compareAtPrice" className="input" inputMode="decimal" defaultValue={priceInput(product?.compare_at_price_minor, exponent)} />
              <small className="field-hint">Optional. Only set this for a real previous price. The discount is calculated from it.</small>
            </div>
            <div className="field">
              <label htmlFor="productType">Product type</label>
              <select id="productType" name="productType" className="select" defaultValue={product?.product_type ?? "subscription"}>
                <option value="subscription">Subscription</option>
                <option value="gift_card">Gift card</option>
                <option value="game">Game</option>
                <option value="digital_code">Digital code</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="availability">Availability</label>
              <select id="availability" name="availability" className="select" defaultValue={product?.availability ?? "in_stock"}>
                <option value="in_stock">In stock</option>
                <option value="out_of_stock">Out of stock</option>
                <option value="preorder">Pre-order</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="stockQuantity">Stock quantity</label>
              <input id="stockQuantity" name="stockQuantity" type="number" min={0} className="input" defaultValue={product?.stock_quantity ?? ""} />
              <small className="field-hint">Optional manual stock figure. Digital code inventory is managed separately.</small>
            </div>
            <div className="field">
              <label htmlFor="deliveryType">Delivery type</label>
              <select id="deliveryType" name="deliveryType" className="select" defaultValue={product?.delivery_type ?? "manual"}>
                <option value="manual">Manual fulfilment</option>
                <option value="automatic">Automatic from verified digital stock</option>
              </select>
            </div>
            <label className="checkbox full">
              <input type="checkbox" name="isFeatured" defaultChecked={Boolean(product?.is_featured)} />
              Feature this product on the homepage and storefront
            </label>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Product information</h2></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="platform">Platform</label>
              <input id="platform" name="platform" className="input" defaultValue={product?.platform ?? ""} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="region">Region</label>
              <input id="region" name="region" className="input" defaultValue={product?.region ?? ""} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="deliveryTime">Estimated delivery time</label>
              <input id="deliveryTime" name="deliveryTime" className="input" defaultValue={product?.delivery_time ?? ""} maxLength={300} />
            </div>
            <div className="field">
              <label htmlFor="subscriptionDuration">Subscription duration</label>
              <input id="subscriptionDuration" name="subscriptionDuration" className="input" defaultValue={product?.subscription_duration ?? ""} maxLength={200} />
            </div>
            <div className="field full">
              <label htmlFor="eligibility">Eligibility requirements</label>
              <textarea id="eligibility" name="eligibility" className="textarea" rows={3} defaultValue={product?.eligibility ?? ""} maxLength={5000} />
            </div>
            <div className="field full">
              <label htmlFor="billingTerms">Billing & renewal terms</label>
              <textarea id="billingTerms" name="billingTerms" className="textarea" rows={3} defaultValue={product?.billing_terms ?? ""} maxLength={5000} />
            </div>
            <div className="field full">
              <label htmlFor="activationProcess">Activation / delivery process</label>
              <textarea id="activationProcess" name="activationProcess" className="textarea" rows={3} defaultValue={product?.activation_process ?? ""} maxLength={5000} />
            </div>
            <div className="field full">
              <label htmlFor="refundPolicy">Product-specific refund conditions</label>
              <textarea id="refundPolicy" name="refundPolicy" className="textarea" rows={3} defaultValue={product?.refund_policy ?? ""} maxLength={5000} />
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Artwork</h2></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="imageUrl">Image URL</label>
              <input id="imageUrl" name="imageUrl" className="input" defaultValue={product?.image_url ?? ""} placeholder="/products/my-image.png or https://…" />
            </div>
            <div className="field">
              <label htmlFor="imageFile">Or upload an image</label>
              <input id="imageFile" name="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input" />
              <small className="field-hint">PNG, JPG, WebP or GIF. Max 5 MB. Uploaded images replace the URL above for this save.</small>
            </div>
            {product?.image_url && (
              <div className="field full">
                <span className="field-label">Current artwork</span>
                <img src={product.image_url} alt="" className="media-thumb" />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit">SAVE PRODUCT</button>
        <Link href="/admin/products" className="btn btn-ghost">Cancel</Link>
      </div>
    </form>
  );
}
