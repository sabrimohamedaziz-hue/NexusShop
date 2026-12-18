import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-shop-test-"));
process.env.DATABASE_PATH = path.join(tempDir, "test.db");
process.env.UPLOAD_DIR = path.join(tempDir, "uploads");
process.env.APP_SECRET = "test-only-secret-that-is-long-enough-for-encryption";

test.after(async () => {
  const g = globalThis as unknown as { nexusDb?: { close: () => void }; nexusDbInitialized?: boolean };
  g.nexusDb?.close();
  g.nexusDb = undefined;
  g.nexusDbInitialized = false;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("password hashing verifies correctly and rejects wrong passwords", async () => {
  const { hashPassword, verifyPassword } = await import("../src/lib/password");
  const hash = hashPassword("A-Strong-Password-123");
  assert.notEqual(hash, "A-Strong-Password-123");
  assert.equal(verifyPassword("A-Strong-Password-123", hash), true);
  assert.equal(verifyPassword("wrong-password", hash), false);

  const spaced = hashPassword(" pass with spaces 1 ");
  assert.equal(verifyPassword(" pass with spaces 1 ", spaced), true);
  assert.equal(verifyPassword("pass with spaces 1", spaced), false);
});

test("money parsing and formatting preserve minor units across exponents", async () => {
  const { formatMoney, parseMoneyToMinor, formatUptime } = await import("../src/lib/format");
  assert.equal(parseMoneyToMinor("20", 3), 20000);
  assert.equal(parseMoneyToMinor("19.5", 3), 19500);
  assert.equal(parseMoneyToMinor("1,250", 3), 1250);
  assert.equal(parseMoneyToMinor("19.9999", 3), null);
  assert.equal(parseMoneyToMinor("12.50", 2), 1250);
  assert.equal(parseMoneyToMinor("12.505", 2), null);
  assert.equal(parseMoneyToMinor("500", 0), 500);
  assert.equal(parseMoneyToMinor("500.5", 0), null);
  assert.equal(parseMoneyToMinor("bad", 3), null);
  assert.equal(formatMoney(20000, "TND", "DT", 3), "20 DT");
  assert.equal(formatMoney(19500, "TND", "DT", 3), "19.5 DT");
  assert.equal(formatMoney(500, "JPY", "¥", 0), "500 ¥");
  assert.equal(formatUptime(90061), "1d 1h 1m");
});

test("safe redirects, URLs, colors, LIKE escaping, query appending, and CSV cells", async () => {
  const {
    safeRedirectPath,
    isSafeInternalPath,
    safeHttpUrl,
    safeHexColor,
    parsePositiveInt,
    parseNonNegativeInt,
    escapeLike,
    appendQueryParam,
    csvCell,
  } = await import("../src/lib/validation");
  const { safeImageUrl } = await import("../src/lib/uploads");

  assert.equal(safeRedirectPath("/account/orders"), "/account/orders");
  assert.equal(safeRedirectPath("https://evil.example"), "/account");
  assert.equal(safeRedirectPath("//evil.example"), "/account");
  assert.equal(safeRedirectPath("\\\\evil.example"), "/account");
  assert.equal(safeRedirectPath("/ok\r\ninjected"), "/account");
  assert.equal(isSafeInternalPath("/store"), true);
  assert.equal(isSafeInternalPath("/store\\evil"), false);

  assert.equal(safeHttpUrl("https://example.com/profile"), "https://example.com/profile");
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeImageUrl("/products/a.png"), "/products/a.png");
  assert.equal(safeImageUrl("/products\\a.png"), null);
  assert.equal(safeImageUrl("javascript:alert(1)"), null);

  assert.equal(safeHexColor("#536DFE"), "#536DFE");
  assert.equal(safeHexColor("red; background:url(x)"), "#536DFE");

  assert.equal(parsePositiveInt("42"), 42);
  assert.equal(parsePositiveInt("0"), null);
  assert.equal(parsePositiveInt("-5"), null);
  assert.equal(parsePositiveInt("1.5"), null);
  assert.equal(parsePositiveInt("abc"), null);
  assert.equal(parseNonNegativeInt("0"), 0);
  assert.equal(parseNonNegativeInt("abc"), null);
  assert.equal(parseNonNegativeInt("-1"), null);

  assert.equal(escapeLike("100%_test\\x"), "100\\%\\_test\\\\x");
  assert.equal(appendQueryParam("/account", "welcome", "1"), "/account?welcome=1");
  assert.equal(appendQueryParam("/store?q=crew", "welcome", "1"), "/store?q=crew&welcome=1");
  assert.equal(csvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  assert.equal(csvCell('hello "world"'), `"hello ""world"""`);
});

test("status tones reflect priority, waiting states, and cancelled paid orders", async () => {
  const { orderStatusTone, statusTone } = await import("../src/lib/format");
  assert.equal(orderStatusTone("paid", "cancelled"), "danger");
  assert.equal(orderStatusTone("paid", "completed"), "success");
  assert.equal(orderStatusTone("paid", "processing"), "warning");
  assert.equal(orderStatusTone("pending", "pending"), "warning");
  assert.equal(orderStatusTone("refunded", "cancelled"), "danger");
  assert.equal(statusTone("urgent"), "danger");
  assert.equal(statusTone("high"), "warning");
  assert.equal(statusTone("waiting_customer"), "warning");
  assert.equal(statusTone("preorder"), "warning");
  assert.equal(statusTone("low"), "neutral");
});

test("coupon validation enforces eligibility, intersection, minimums, limits, expiry, and cancelled redemptions", async () => {
  const { getDb, execute } = await import("../src/lib/db");
  const { validateCoupon } = await import("../src/lib/coupons");
  getDb();
  execute(
    `INSERT INTO coupons (code, discount_type, discount_value, min_order_minor, usage_limit, per_user_limit, is_active)
     VALUES ('TEST10', 'percent', 10, 15000, 5, 1, 1)`,
  );
  const items = [{ product_id: 1, price_minor: 20000, quantity: 1, category_id: 1 }];
  const valid = validateCoupon("test10", items, null);
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.discountMinor, 2000);

  const belowMinimum = validateCoupon("TEST10", [{ ...items[0], price_minor: 10000 }], null);
  assert.equal(belowMinimum.ok, false);

  execute(
    `INSERT INTO coupons (code, discount_type, discount_value, is_active, expires_at)
     VALUES ('EXPIRED', 'fixed', 500, 1, datetime('now','-1 day'))`,
  );
  const expired = validateCoupon("EXPIRED", items, null);
  assert.equal(expired.ok, false);
  assert.match(!expired.ok ? expired.message : "", /expired/i);

  // Intersection: both category and product specified must both match
  const catCoupon = execute(
    `INSERT INTO coupons (code, discount_type, discount_value, is_active, applies_to_category_id)
     VALUES ('COMBO', 'fixed', 1000, 1, 1)`,
  );
  execute("INSERT INTO coupon_products (coupon_id, product_id) VALUES (?, 1)", [catCoupon.lastInsertRowid]);
  assert.equal(validateCoupon("COMBO", [{ product_id: 1, price_minor: 20000, quantity: 1, category_id: 1 }], null).ok, true);
  assert.equal(validateCoupon("COMBO", [{ product_id: 2, price_minor: 20000, quantity: 1, category_id: 1 }], null).ok, false);
  assert.equal(validateCoupon("COMBO", [{ product_id: 1, price_minor: 20000, quantity: 1, category_id: 2 }], null).ok, false);

  // Cancelled order redemptions do not block per-user reuse
  const user = execute(
    "INSERT INTO users (email, password_hash, name) VALUES ('coupon-user@test.local', 'scrypt$1$1$1$a$b', 'Coupon User')",
  );
  const order = execute(
    `INSERT INTO orders (order_number, user_id, customer_name, customer_email, subtotal_minor, total_minor, payment_method, payment_status, fulfillment_status)
     VALUES ('NX-TEST-CANCEL', ?, 'Coupon User', 'coupon-user@test.local', 20000, 18000, 'manual_bank_transfer', 'cancelled', 'cancelled')`,
    [user.lastInsertRowid],
  );
  execute(
    "INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_minor) VALUES (?, ?, ?, 2000)",
    [catCoupon.lastInsertRowid, user.lastInsertRowid, order.lastInsertRowid],
  );
  assert.equal(validateCoupon("COMBO", items, user.lastInsertRowid).ok, true);
});

test("audit logs are persisted and append-only at the database level", async () => {
  const { execute, queryOne } = await import("../src/lib/db");
  const { recordAudit } = await import("../src/lib/audit");
  recordAudit({ action: "test.audit", entityType: "test", entityId: 1 });
  const row = queryOne<{ action: string; entity_id: string }>(
    "SELECT action, entity_id FROM audit_logs WHERE action = 'test.audit'",
  );
  assert.equal(row?.action, "test.audit");
  assert.equal(row?.entity_id, "1");
  assert.throws(() => execute("UPDATE audit_logs SET action = 'tampered' WHERE action = 'test.audit'"));
  assert.throws(() => execute("DELETE FROM audit_logs WHERE action = 'test.audit'"));
});

test("sensitive delivery payloads are encrypted at rest", async () => {
  const { encryptSensitive, decryptSensitive } = await import("../src/lib/password");
  const plain = "DELIVERY-CODE-123";
  const encrypted = encryptSensitive(plain);
  assert.notEqual(encrypted, plain);
  assert.equal(encrypted.includes(plain), false);
  assert.equal(decryptSensitive(encrypted), plain);
});
