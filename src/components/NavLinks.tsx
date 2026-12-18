"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/store", label: "Store" },
  { href: "/categories", label: "Categories" },
  { href: "/deals", label: "Deals" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="nav-links" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === "/"
            ? pathname === "/"
            : item.href === "/categories"
              ? pathname.startsWith("/categories") || pathname.startsWith("/category/")
              : item.href === "/store"
                ? pathname.startsWith("/store") || pathname.startsWith("/product/")
                : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={active ? "is-active" : undefined}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
