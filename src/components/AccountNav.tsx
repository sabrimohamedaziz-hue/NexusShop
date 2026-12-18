"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Package,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";

type NavUser = {
  name: string;
  email: string;
  roles: string[];
};

export function AccountNav({ user }: { user: NavUser }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/account" ? pathname === href : pathname.startsWith(href);
  const links = [
    { href: "/account", label: "Overview", icon: LayoutDashboard },
    { href: "/account/orders", label: "My orders", icon: Package },
    { href: "/account/profile", label: "My profile", icon: UserRound },
    { href: "/account/password", label: "Change password", icon: KeyRound },
    { href: "/account/support", label: "Support tickets", icon: LifeBuoy },
    { href: "/account/notifications", label: "Notifications", icon: Bell },
  ];

  return (
    <aside className="account-nav">
      <div className="account-user">
        <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
        <div>
          <strong>{user.name}</strong>
          <span>{user.email}</span>
        </div>
      </div>
      <nav aria-label="Account navigation">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <Link key={link.href} href={link.href} className={isActive(link.href) ? "active" : ""}>
              <Icon size={14} /> {link.label}
            </Link>
          );
        })}
        {user.roles.length > 0 && (
          <Link href="/admin">
            <ShieldCheck size={14} /> Admin dashboard
          </Link>
        )}
        {user.roles.includes("super_admin") && (
          <Link href="/superadmin">
            <ShieldCheck size={14} /> Super Admin
          </Link>
        )}
        <form action={logoutAction}>
          <button type="submit" className="text-button" style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 10px", width: "100%", fontSize: 12 }}>
            <LogOut size={14} /> Sign out
          </button>
        </form>
      </nav>
    </aside>
  );
}
