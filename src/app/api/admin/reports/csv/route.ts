import { getCurrentUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { csvCell } from "@/lib/validation";

export const dynamic = "force-dynamic";

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function nextDayUtc(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.permissions.includes(PERMISSIONS.reportsView)) {
    return new Response("Forbidden", { status: 403 });
  }

  const sp = new URL(request.url).searchParams;
  const fromRaw = sp.get("from")?.trim() ?? "";
  const toRaw = sp.get("to")?.trim() ?? "";
  const from = isIsoDate(fromRaw) ? fromRaw : null;
  const to = isIsoDate(toRaw) ? toRaw : null;
  const settings = await getSettings();
  const exponent = Math.max(0, Math.min(4, Number(settings.currency_exponent ?? 3)));
  const fmt = (minor: number) => (minor / 10 ** exponent).toFixed(exponent);

  const where: string[] = ["1=1"];
  const params: string[] = [];
  if (from) {
    where.push("created_at >= ?");
    params.push(`${from}T00:00:00Z`);
  }
  if (to) {
    where.push("created_at < ?");
    params.push(`${nextDayUtc(to)}T00:00:00Z`);
  }

  const rows = await queryAll<{
    order_number: string;
    created_at: string;
    customer_name: string;
    customer_email: string;
    payment_method: string;
    payment_status: string;
    fulfillment_status: string;
    coupon_code: string | null;
    subtotal_minor: number;
    discount_minor: number;
    tax_minor: number;
    total_minor: number;
    currency: string;
  }>(
    `SELECT order_number, created_at, customer_name, customer_email, payment_method,
            payment_status, fulfillment_status, coupon_code, subtotal_minor, discount_minor,
            tax_minor, total_minor, currency
     FROM orders
     WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC, id DESC
     LIMIT 10000`,
    params,
  );

  const header = [
    "Order Number",
    "Created At (UTC)",
    "Customer Name",
    "Customer Email",
    "Payment Method",
    "Payment Status",
    "Fulfillment Status",
    "Coupon Code",
    "Subtotal",
    "Discount",
    "Tax",
    "Total",
    "Currency",
  ];
  const lines = [
    header.map(csvCell).join(","),
    ...rows.map((row) =>
      [
        row.order_number,
        row.created_at,
        row.customer_name,
        row.customer_email,
        row.payment_method,
        row.payment_status,
        row.fulfillment_status,
        row.coupon_code ?? "",
        fmt(row.subtotal_minor),
        fmt(row.discount_minor),
        fmt(row.tax_minor),
        fmt(row.total_minor),
        row.currency,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];

  const fileName = `nexus-orders-${from ?? "all"}-to-${to ?? "all"}.csv`;
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
