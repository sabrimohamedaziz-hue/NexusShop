import Link from "next/link";
import {
  Gamepad2,
  Gift,
  Headphones,
  Laptop,
  Monitor,
  PackageOpen,
  UserRound,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getCartSummary } from "@/lib/cart";
import { getSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { StoreSearch } from "@/components/StoreSearch";
import { CartButton } from "@/components/CartButton";
import { HeaderState } from "@/components/HeaderState";
import { NavLinks } from "@/components/NavLinks";
import { SnowToggle } from "@/components/SnowToggle";

export async function StoreHeader() {
  const [user, { count }, settings] = await Promise.all([
    getCurrentUser(),
    getCartSummary(),
    getSettings(),
  ]);
  const announcement = [settings.global_notification, settings.announcement]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      {announcement && (
        <div className="announcement">
          <div className="announcement-track">
            <span>{announcement}</span>
            <span aria-hidden="true">{announcement}</span>
          </div>
        </div>
      )}
      <HeaderState />
      <header className="site-header">
        <div className="container header-inner">
          <Logo src={settings.logo_url || "/brand/nexus-logo-transparent.png"} />
          <NavLinks />
          <StoreSearch variant="header" />
          <div className="header-actions">
            <Link href="/account" className="icon-link" aria-label="My account">
              <UserRound size={19} />
            </Link>
            <CartButton count={count} />
            {user ? (
              <Link href="/account" className="header-account">
                <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                <span>{user.name.split(" ")[0]}</span>
              </Link>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm" style={{ marginLeft: 4 }}>
                Login / Register
              </Link>
            )}
          </div>
        </div>
        <details className="mobile-nav container">
          <summary>Browse NEXUS SHOP</summary>
          <div className="mobile-links">
            <StoreSearch variant="mobile" />
            <Link href="/">Home</Link>
            <Link href="/store">Store</Link>
            <Link href="/categories">Categories</Link>
            <Link href="/deals">Deals</Link>
            <Link href="/account">My account</Link>
            <Link href="/contact">Support</Link>
            {!user && <Link href="/login">Login / Register</Link>}
          </div>
        </details>
      </header>
    </>
  );
}

export async function StoreFooter() {
  const settings = await getSettings();
  const socials = (
    [
      ["Instagram", settings.social_instagram],
      ["X", settings.social_x],
      ["TikTok", settings.social_tiktok],
      ["Discord", settings.social_discord],
    ] as [string, string][]
  ).filter(([, url]) => /^https?:\/\//i.test(url));
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-watermark" aria-hidden="true">NEXUS</div>
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Logo src={settings.logo_url || "/brand/nexus-logo-transparent.png"} />
            <p>
              Independent digital gaming retail. Subscriptions, gift cards and
              digital products with clear product information and support.
            </p>
            <div className="tagline">{settings.tagline || "LEVEL UP YOUR GAME."}</div>
            {socials.length > 0 && (
              <div className="social-row" aria-label="Social media">
                {socials.map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                  >
                    {label.slice(0, 2).toUpperCase()}
                  </a>
                ))}
              </div>
            )}
          </div>
          <div className="footer-column">
            <h3>Store</h3>
            <ul>
              <li><Link href="/store">All products</Link></li>
              <li><Link href="/categories">Categories</Link></li>
              <li><Link href="/deals">Special offers</Link></li>
              <li><Link href="/cart">Shopping cart</Link></li>
              <li><Link href="/account/orders">My orders</Link></li>
            </ul>
          </div>
          <div className="footer-column">
            <h3>Support</h3>
            <ul>
              <li><Link href="/contact">Contact us</Link></li>
              <li><Link href="/faq">FAQ</Link></li>
              <li><Link href="/account/support">Support tickets</Link></li>
              <li><Link href="/account">My account</Link></li>
            </ul>
          </div>
          <div className="footer-column">
            <h3>Legal</h3>
            <ul>
              <li><Link href="/terms">Terms &amp; conditions</Link></li>
              <li><Link href="/privacy">Privacy policy</Link></li>
              <li><Link href="/refund-policy">Refund policy</Link></li>
              <li><Link href="/about">About NEXUS SHOP</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <div>
            <div>
              © {year} NEXUS SHOP. All rights reserved. Independent retailer; not
              affiliated with game publishers unless stated.
            </div>
            <div className="footer-founders">
              Founded by <strong>Ahmed Jarray</strong> &amp; <strong>Mohamed Aziz Sabri</strong>.
            </div>
          </div>
          <div className="row wrap">
            {settings.contact_email && (
              <a href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>
            )}
            <span>Prices in {settings.currency || "TND"}</span>
            <SnowToggle />
          </div>
        </div>
      </div>
    </footer>
  );
}

export const categoryIcons = {
  gaming: Gamepad2,
  fortnite: PackageOpen,
  gift: Gift,
  playstation: Monitor,
  xbox: Gamepad2,
  pc: Laptop,
  digital: Headphones,
} as const;
