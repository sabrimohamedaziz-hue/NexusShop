import type { Metadata, Viewport } from "next";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/orbitron/latin-500.css";
import "@fontsource/orbitron/latin-600.css";
import "./globals.css";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const storeName = await getSetting("store_name", "NEXUS SHOP");
  const tagline = await getSetting("tagline", "LEVEL UP YOUR GAME.");
  const description = await getSetting(
    "meta_description",
    "Digital gaming subscriptions, gift cards and digital products.",
  );
  const rawBase = process.env.APP_URL || "http://localhost:3000";
  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(rawBase);
  } catch {
    metadataBase = undefined;
  }
  return {
    metadataBase,
    title: {
      default: `${storeName} — ${tagline}`,
      template: `%s | ${storeName}`,
    },
    description,
    applicationName: storeName,
    openGraph: {
      type: "website",
      siteName: storeName,
      title: `${storeName} — ${tagline}`,
      description,
      images: [{ url: "/brand/nexus-logo.jpg", width: 512, height: 512, alt: storeName }],
    },
    twitter: {
      card: "summary",
      title: `${storeName} — ${tagline}`,
      description,
    },
    icons: {
      icon: [{ url: "/brand/nexus-logo-transparent.png", type: "image/png", sizes: "1024x1024" }],
      apple: [{ url: "/brand/nexus-logo.jpg", type: "image/jpeg", sizes: "512x512" }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#101522",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
