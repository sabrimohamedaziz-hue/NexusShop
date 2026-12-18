export const PERMISSIONS = {
  dashboardView: "dashboard.view",
  productsManage: "products.manage",
  categoriesManage: "categories.manage",
  ordersManage: "orders.manage",
  paymentsVerify: "payments.verify",
  customersManage: "customers.manage",
  couponsManage: "coupons.manage",
  supportManage: "support.manage",
  settingsManage: "settings.manage",
  reportsView: "reports.view",
  adminsManage: "admins.manage",
  rolesManage: "roles.manage",
  auditView: "audit.view",
  securityManage: "security.manage",
  financeView: "finance.view",
  systemManage: "system.manage",
} as const;

export type PermissionSlug = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const SUPER_ADMIN_ROLE = "super_admin";

export const ADMIN_ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  store_admin: "Store Admin",
  order_manager: "Order Manager",
  product_manager: "Product Manager",
  support_agent: "Support Agent",
};
