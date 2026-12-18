"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Bell,
  Boxes,
  CreditCard,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Package,
  Percent,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Users,
  Wallet,
  X,
  KeyRound,
  ScrollText,
  ServerCog,
  UserCog,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "@/components/Logo";
import { SpotlightAura } from "@/components/SpotlightAura";

type ChromeUser = { name: string; email: string; roles: string[] };

type NavItem = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; permission?: string };

const adminGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Operations",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, permission: "dashboard.view" },
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag, permission: "orders.manage" },
      { href: "/admin/payments", label: "Payments", icon: CreditCard, permission: "payments.verify" },
      { href: "/admin/customers", label: "Customers", icon: Users, permission: "customers.manage" },
      { href: "/admin/support", label: "Support", icon: LifeBuoy, permission: "support.manage" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { href: "/admin/products", label: "Products", icon: Package, permission: "products.manage" },
      { href: "/admin/categories", label: "Categories", icon: Boxes, permission: "categories.manage" },
      { href: "/admin/coupons", label: "Coupons", icon: Percent, permission: "coupons.manage" },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/admin/reports", label: "Reports", icon: BarChart3, permission: "reports.view" },
    ],
  },
  {
    label: "Configuration",
    items: [
      { href: "/admin/settings", label: "Store settings", icon: Settings, permission: "settings.manage" },
    ],
  },
];

const superGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Command",
    items: [
      { href: "/superadmin", label: "Overview", icon: Gauge },
      { href: "/superadmin/financial", label: "Financial overview", icon: Wallet },
      { href: "/superadmin/audit", label: "Audit logs", icon: ScrollText },
      { href: "/superadmin/system", label: "System monitoring", icon: ServerCog },
    ],
  },
  {
    label: "People & access",
    items: [
      { href: "/superadmin/administrators", label: "Administrators", icon: UserCog },
      { href: "/superadmin/roles", label: "Roles & permissions", icon: KeyRound },
    ],
  },
  {
    label: "Global configuration",
    items: [
      { href: "/superadmin/settings", label: "Global settings", icon: Settings },
      { href: "/superadmin/security", label: "Security", icon: ShieldCheck },
    ],
  },
];

const pageTitles: Record<string, string> = {
  "/admin": "Overview",
  "/admin/orders": "Orders",
  "/admin/payments": "Payments",
  "/admin/customers": "Customers",
  "/admin/support": "Support",
  "/admin/products": "Products",
  "/admin/categories": "Categories",
  "/admin/coupons": "Coupons",
  "/admin/reports": "Reports",
  "/admin/settings": "Store settings",
  "/superadmin": "Overview",
  "/superadmin/financial": "Financial overview",
  "/superadmin/audit": "Audit logs",
  "/superadmin/system": "System monitoring",
  "/superadmin/administrators": "Administrators",
  "/superadmin/roles": "Roles & permissions",
  "/superadmin/settings": "Global settings",
  "/superadmin/security": "Security",
};

export function DashboardChrome({
  children,
  variant,
  user,
  permissions = [],
}: {
  children: React.ReactNode;
  variant: "admin" | "superadmin";
  user: ChromeUser;
  permissions?: string[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isSuper = variant === "superadmin";
  const groups = isSuper
    ? superGroups
    : adminGroups.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !item.permission || permissions.includes(item.permission),
        ),
      })).filter((group) => group.items.length > 0);
  const activeTitle =
    Object.entries(pageTitles)
      .filter(([path]) => pathname === path || (path !== "/admin" && path !== "/superadmin" && pathname.startsWith(path)))
      .sort((a, b) => b[0].length - a[0].length)[0]?.[1] || (isSuper ? "Super Admin" : "Administration");

  const isActive = (href: string) =>
    href === "/admin" || href === "/superadmin" ? pathname === href : pathname.startsWith(href);

  return (
    <div className={`dashboard-shell ${isSuper ? "superadmin-shell" : ""}`}>
      <SpotlightAura />
      <aside className={`dashboard-sidebar ${open ? "open" : ""}`} aria-label={isSuper ? "Super Admin navigation" : "Admin navigation"}>
        <div className="sidebar-brand">
          <Logo compact href={isSuper ? "/superadmin" : "/admin"} />
          <div>
            <strong>NEXUS</strong>
            <span>{isSuper ? "SUPER ADMIN" : "ADMIN CONSOLE"}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-icon sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu" style={{ marginLeft: "auto", display: "none" }}>
            <X size={16} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {groups.map((group) => (
            <div className="sidebar-group" key={group.label}>
              <span className="sidebar-label">{group.label}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`sidebar-link ${isActive(item.href) ? "active" : ""}`}
                    onClick={() => setOpen(false)}
                  >
                    <Icon size={15} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name}</strong>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.roles[0]?.replaceAll("_", " ") ?? "Staff"}</span>
            </div>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="sidebar-link" style={{ width: "100%", background: "none", border: 0 }}>
              <LogOut size={15} /> Sign out
            </button>
          </form>
        </div>
      </aside>
      {open && (
        <button type="button" className="mobile-sidebar-backdrop" onClick={() => setOpen(false)} aria-label="Close menu" />
      )}
      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="btn btn-ghost btn-sm sidebar-toggle" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu size={16} />
            </button>
            <span className="topbar-title">{activeTitle}</span>
            {isSuper && <span className="super-badge"><ShieldCheck size={9} /> Super Admin</span>}
          </div>
          <div className="topbar-actions">
            <Link href="/" className="btn btn-ghost btn-sm"><Store size={14} /> Storefront</Link>
            <Link href="/account/notifications" className="icon-link" aria-label="Notifications"><Bell size={17} /></Link>
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          </div>
        </header>
        <div className="dashboard-content">{children}</div>
      </div>
    </div>
  );
}
