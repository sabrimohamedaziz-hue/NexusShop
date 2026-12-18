import Link from "next/link";
import { saveCouponAction } from "@/lib/actions/admin-catalog";
import type { CategoryRow, ProductRow } from "@/lib/types";

type Coupon = {
  id: number;
  code: string;
  description: string | null;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_minor: number;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit: number | null;
  per_user_limit: number;
  is_active: number;
  applies_to_category_id: number | null;
};

function dateTimeInput(value: string | null) {
  if (!value) return "";
  return value.replace(" ", "T").slice(0, 16);
}

export function CouponForm({
  coupon,
  categories,
  products,
  selectedProductIds = [],
  symbol,
  exponent,
}: {
  coupon?: Coupon;
  categories: CategoryRow[];
  products: ProductRow[];
  selectedProductIds?: number[];
  symbol: string;
  exponent: number;
}) {
  const fixedValue = coupon && coupon.discount_type === "fixed" ? String(coupon.discount_value / 10 ** exponent) : "";
  const minOrder = coupon ? String(coupon.min_order_minor / 10 ** exponent) : "0";
  return (
    <form action={saveCouponAction} className="form">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <div className="panel">
        <div className="panel-head"><h2>Coupon details</h2><span className="badge neutral">Discounts in {symbol} or %</span></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="code">Coupon code</label>
              <input id="code" name="code" className="input" defaultValue={coupon?.code ?? ""} required maxLength={60} style={{ textTransform: "uppercase" }} />
            </div>
            <div className="field">
              <label htmlFor="discountType">Discount type</label>
              <select id="discountType" name="discountType" className="select" defaultValue={coupon?.discount_type ?? "percent"}>
                <option value="percent">Percentage</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="discountValue">Discount value</label>
              <input id="discountValue" name="discountValue" className="input" inputMode="decimal" defaultValue={coupon ? (coupon.discount_type === "fixed" ? fixedValue : coupon.discount_value) : ""} required />
              <small className="field-hint">Use 1–100 for a percentage, or an amount like 5 for {symbol} 5.</small>
            </div>
            <div className="field">
              <label htmlFor="minOrder">Minimum order ({symbol})</label>
              <input id="minOrder" name="minOrder" className="input" inputMode="decimal" defaultValue={minOrder} />
            </div>
            <div className="field">
              <label htmlFor="startsAt">Starts at</label>
              <input id="startsAt" name="startsAt" type="datetime-local" className="input" defaultValue={dateTimeInput(coupon?.starts_at ?? null)} />
            </div>
            <div className="field">
              <label htmlFor="expiresAt">Expires at</label>
              <input id="expiresAt" name="expiresAt" type="datetime-local" className="input" defaultValue={dateTimeInput(coupon?.expires_at ?? null)} />
            </div>
            <div className="field">
              <label htmlFor="usageLimit">Total usage limit</label>
              <input id="usageLimit" name="usageLimit" type="number" min={1} className="input" defaultValue={coupon?.usage_limit ?? ""} />
              <small className="field-hint">Leave empty for unlimited total uses.</small>
            </div>
            <div className="field">
              <label htmlFor="perUserLimit">Uses per customer</label>
              <input id="perUserLimit" name="perUserLimit" type="number" min={1} className="input" defaultValue={coupon?.per_user_limit ?? 1} />
            </div>
            <div className="field full">
              <label htmlFor="description">Description</label>
              <input id="description" name="description" className="input" defaultValue={coupon?.description ?? ""} maxLength={300} />
            </div>
            <label className="checkbox full">
              <input type="checkbox" name="isActive" defaultChecked={coupon ? Boolean(coupon.is_active) : true} />
              Coupon is active
            </label>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Eligibility</h2></div>
        <div className="panel-body">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="appliesToCategoryId">Limit to category</label>
              <select id="appliesToCategoryId" name="appliesToCategoryId" className="select" defaultValue={coupon?.applies_to_category_id ?? ""}>
                <option value="">Any category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}{category.is_active ? "" : " (Hidden)"}
                  </option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="productIds">Limit to specific products</label>
              <select id="productIds" name="productIds" className="select" multiple size={8} defaultValue={selectedProductIds.map(String)}>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
              <small className="field-hint">Hold Ctrl/Cmd to select multiple. If both a category and specific products are set, an item must match both.</small>
            </div>
          </div>
        </div>
      </div>
      <div className="form-actions">
        <button className="btn btn-primary" type="submit">SAVE COUPON</button>
        <Link href="/admin/coupons" className="btn btn-ghost">Cancel</Link>
      </div>
    </form>
  );
}
