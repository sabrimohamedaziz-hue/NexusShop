export function formatMoney(
  minor: number,
  _currency = "TND",
  symbol = "DT",
  exponent = 3,
): string {
  const safeExponent = Number.isInteger(exponent) ? Math.max(0, Math.min(4, exponent)) : 3;
  const value = minor / 10 ** safeExponent;
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: safeExponent,
  })} ${symbol}`;
}

export function parseMoneyToMinor(value: string, exponent = 3): number | null {
  const safeExponent = Number.isInteger(exponent) ? Math.max(0, Math.min(4, exponent)) : 3;
  const normalized = value.trim().replace(",", ".");
  const pattern =
    safeExponent === 0
      ? /^\d+$/
      : new RegExp(`^\\d+(\\.\\d{1,${safeExponent}})?$`);
  if (!pattern.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const padded = fraction.padEnd(safeExponent, "0").slice(0, safeExponent);
  const result = Number(whole) * 10 ** safeExponent + (safeExponent > 0 ? Number(padded) : 0);
  return Number.isSafeInteger(result) ? result : null;
}

function parseUtcDate(value: string): Date {
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    return new Date(value);
  }
  return new Date(value.includes("T") ? `${value}Z` : `${value.replace(" ", "T")}Z`);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatUptime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${total % 60}s`;
  return `${total}s`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function orderStatusLabel(
  paymentStatus: string,
  fulfillmentStatus: string,
): string {
  if (paymentStatus === "refunded" || fulfillmentStatus === "cancelled")
    return paymentStatus === "refunded" ? "Refunded" : "Cancelled";
  if (paymentStatus === "pending") return "Pending Payment";
  if (paymentStatus === "verification") return "Payment Verification";
  if (paymentStatus === "failed" || paymentStatus === "cancelled") return "Cancelled";
  if (fulfillmentStatus === "completed") return "Completed";
  if (fulfillmentStatus === "ready") return "Ready for Delivery";
  if (fulfillmentStatus === "processing") return "Processing";
  if (paymentStatus === "paid") return "Paid";
  return "Pending Payment";
}

export function orderStatusTone(paymentStatus: string, fulfillmentStatus: string): string {
  if (paymentStatus === "refunded" || paymentStatus === "failed" || paymentStatus === "cancelled" || fulfillmentStatus === "cancelled") {
    return "danger";
  }
  if (paymentStatus === "pending" || paymentStatus === "verification") {
    return "warning";
  }
  if (fulfillmentStatus === "completed" || paymentStatus === "paid") {
    return fulfillmentStatus === "processing" || fulfillmentStatus === "ready" ? "warning" : "success";
  }
  return "neutral";
}

export function statusTone(status: string): string {
  const normalized = status.toLowerCase().replaceAll(" ", "_");
  if (["paid", "completed", "delivered", "resolved", "active", "in_stock"].includes(normalized))
    return "success";
  if (["verification", "processing", "ready", "in_progress", "pending", "waiting_customer", "high", "preorder"].includes(normalized))
    return "warning";
  if (["failed", "cancelled", "refunded", "suspended", "closed", "out_of_stock", "unavailable", "urgent"].includes(normalized))
    return "danger";
  if (["low", "normal", "open"].includes(normalized))
    return "neutral";
  return "neutral";
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function truncate(value: string, length = 120): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

export function discountPercent(price: number, compareAt: number | null): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function orderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  return `NX-${date}-${random}`;
}

export function ticketNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
  return `NS-${date}-${random}`;
}
