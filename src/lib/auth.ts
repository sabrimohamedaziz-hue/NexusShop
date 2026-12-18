import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne } from "@/lib/db";
import { hashToken, randomToken } from "@/lib/tokens";
import { PERMISSIONS, SUPER_ADMIN_ROLE } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import type { SessionUser } from "@/lib/types";

export const SESSION_COOKIE = "nexus_session";

export function useSecureCookies(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  const url = process.env.APP_URL || "";
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url)) {
    return false;
  }
  return true;
}

const ADMIN_LANDING_ROUTES: { permission: string; href: string }[] = [
  { permission: PERMISSIONS.dashboardView, href: "/admin" },
  { permission: PERMISSIONS.ordersManage, href: "/admin/orders" },
  { permission: PERMISSIONS.paymentsVerify, href: "/admin/payments" },
  { permission: PERMISSIONS.customersManage, href: "/admin/customers" },
  { permission: PERMISSIONS.supportManage, href: "/admin/support" },
  { permission: PERMISSIONS.productsManage, href: "/admin/products" },
  { permission: PERMISSIONS.categoriesManage, href: "/admin/categories" },
  { permission: PERMISSIONS.couponsManage, href: "/admin/coupons" },
  { permission: PERMISSIONS.reportsView, href: "/admin/reports" },
  { permission: PERMISSIONS.settingsManage, href: "/admin/settings" },
];

export function defaultAdminPath(user: SessionUser): string | null {
  for (const route of ADMIN_LANDING_ROUTES) {
    if (user.permissions.includes(route.permission)) return route.href;
  }
  if (user.roles.includes(SUPER_ADMIN_ROLE)) return "/superadmin";
  return null;
}

type SessionRow = {
  id: number;
  user_id: number;
  expires_at: string;
  last_seen_at: string;
  email: string;
  name: string;
  email_verified: number;
  account_status: "active" | "suspended";
  created_at: string;
  last_login_at: string | null;
};

async function buildUser(row: SessionRow): Promise<SessionUser> {
  const roles = (
    await queryAll<{ slug: string }>(
      `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY r.name`,
      [row.user_id],
    )
  ).map((item) => item.slug);
  const permissions = roles.includes(SUPER_ADMIN_ROLE)
    ? (await queryAll<{ slug: string }>("SELECT slug FROM permissions")).map(
        (item) => item.slug,
      )
    : (
        await queryAll<{ slug: string }>(
          `SELECT DISTINCT p.slug
           FROM user_roles ur
           JOIN role_permissions rp ON rp.role_id = ur.role_id
           JOIN permissions p ON p.id = rp.permission_id
           WHERE ur.user_id = ?`,
          [row.user_id],
        )
      ).map((item) => item.slug);

  return {
    id: row.user_id,
    email: row.email,
    name: row.name,
    email_verified: row.email_verified,
    account_status: row.account_status,
    created_at: row.created_at,
    last_login_at: row.last_login_at,
    roles,
    permissions,
  };
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = await queryOne<SessionRow>(
    `SELECT s.id, s.user_id, s.expires_at, s.last_seen_at, u.email, u.name, u.email_verified,
            u.account_status, u.created_at, u.last_login_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.account_status = 'active'`,
    [hashToken(token)],
  );
  if (!row) return null;

  // Throttled last_seen_at touch (only if stale by >= 5 minutes)
  const lastSeenMs = Date.parse(
    row.last_seen_at.includes("T") ? row.last_seen_at : `${row.last_seen_at.replace(" ", "T")}Z`,
  );
  if (Number.isNaN(lastSeenMs) || Date.now() - lastSeenMs > 5 * 60 * 1000) {
    await execute("UPDATE sessions SET last_seen_at = NOW() WHERE id = ?", [row.id]);
  }
  return await buildUser(row);
});

export async function getCurrentSessionTokenHash(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function createSession(userId: number) {
  const token = randomToken(32);
  const rawHours = Number(await getSetting("session_hours", "168"));
  const hours = Number.isFinite(rawHours) ? Math.max(1, Math.min(720, Math.trunc(rawHours))) : 168;
  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip") ||
    null;
  const userAgent = headerStore.get("user-agent")?.slice(0, 500) ?? null;

  await execute(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES (?, ?, NOW() + (?)::interval, ?, ?)`,
    [userId, hashToken(token), `${hours} hours`, ip, userAgent],
  );
  await execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [userId]);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecureCookies(),
    path: "/",
    maxAge: hours * 60 * 60,
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await execute(
      "UPDATE sessions SET revoked_at = NOW() WHERE token_hash = ?",
      [hashToken(token)],
    );
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getClientMeta() {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  return {
    ip: forwarded?.split(",")[0]?.trim() || headerStore.get("x-real-ip") || null,
    userAgent: headerStore.get("user-agent")?.slice(0, 500) ?? null,
  };
}

export async function requireUser(returnTo = "/account"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || user.roles.length === 0) {
    redirect("/admin/login");
  }
  return user;
}

export async function requirePermission(permission: string): Promise<SessionUser> {
  const user = await requireAdmin();
  if (!user.permissions.includes(permission)) {
    const fallback = defaultAdminPath(user);
    if (!fallback || fallback === "/admin" && permission === PERMISSIONS.dashboardView) {
      redirect("/admin/login?error=You%20do%20not%20have%20permission%20to%20access%20that%20page.");
    }
    redirect(`${fallback}?error=You%20do%20not%20have%20permission%20for%20that%20action.`);
  }
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || !user.roles.includes(SUPER_ADMIN_ROLE)) {
    redirect("/superadmin/login");
  }
  return user;
}

export function isSuperAdmin(user: SessionUser | null): boolean {
  return Boolean(user?.roles.includes(SUPER_ADMIN_ROLE));
}
