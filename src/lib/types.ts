export type SessionUser = {
  id: number;
  email: string;
  name: string;
  email_verified: number;
  account_status: "active" | "suspended";
  created_at: string;
  last_login_at: string | null;
  roles: string[];
  permissions: string[];
};

export type ProductRow = {
  id: number;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  price_minor: number;
  compare_at_price_minor: number | null;
  currency: string;
  product_type: string;
  platform: string | null;
  region: string | null;
  eligibility: string | null;
  delivery_time: string | null;
  refund_policy: string | null;
  subscription_duration: string | null;
  billing_terms: string | null;
  activation_process: string | null;
  delivery_type: "manual" | "automatic";
  stock_quantity: number | null;
  availability: string;
  image_url: string | null;
  is_featured: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

export type CategoryRow = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  accent_color: string | null;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
  product_count?: number;
};

export type CartItemRow = {
  id: number;
  product_id: number;
  quantity: number;
  name: string;
  slug: string;
  price_minor: number;
  compare_at_price_minor: number | null;
  currency: string;
  image_url: string | null;
  availability: string;
  is_archived: number;
  product_type: string;
  delivery_type: string;
  category_id: number | null;
};

export type OrderRow = {
  id: number;
  order_number: string;
  user_id: number;
  customer_name: string;
  customer_email: string;
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  currency: string;
  coupon_id: number | null;
  coupon_code: string | null;
  payment_method: string;
  payment_status: string;
  fulfillment_status: string;
  customer_note: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminRole = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  is_system: number;
};
