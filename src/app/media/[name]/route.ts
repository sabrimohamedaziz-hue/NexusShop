import path from "node:path";
import { getPublicStorageUrl } from "@/lib/uploads";

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const safeName = path.posix.basename(name);
  if (!safeName || safeName !== name || safeName.startsWith(".") || name.includes("\\")) {
    return new Response("Not found", { status: 404 });
  }
  const ext = path.posix.extname(safeName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return new Response("Not found", { status: 404 });
  }

  const publicUrl = getPublicStorageUrl(safeName);
  if (!publicUrl) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: publicUrl,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
