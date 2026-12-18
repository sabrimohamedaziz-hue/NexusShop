import { queryOne } from "@/lib/db";

export async function GET() {
  try {
    const result = await queryOne<{ ok: number }>("SELECT 1 AS ok");
    return Response.json({
      status: result?.ok === 1 ? "ok" : "degraded",
      database: result?.ok === 1 ? "ok" : "degraded",
      service: "nexus-shop",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return Response.json(
      { status: "error", database: "unavailable", service: "nexus-shop", timestamp: new Date().toISOString() },
      { status: 503 },
    );
  }
}
