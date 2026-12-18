import { NextResponse } from "next/server";
import { getCartSnapshot } from "@/lib/cart";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getCartSnapshot();
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}
