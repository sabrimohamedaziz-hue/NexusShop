import fs from "node:fs";
import path from "node:path";

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const safeName = path.basename(name);
  if (!safeName || safeName !== name || safeName.startsWith(".")) {
    return new Response("Not found", { status: 404 });
  }
  const ext = path.extname(safeName).toLowerCase();
  const contentType = TYPES[ext];
  if (!contentType) {
    return new Response("Not found", { status: 404 });
  }
  const uploadDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR || "data/uploads");
  const filePath = path.resolve(/*turbopackIgnore: true*/ uploadDir, safeName);
  if (!filePath.startsWith(`${uploadDir}${path.sep}`)) {
    return new Response("Not found", { status: 404 });
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return new Response("Not found", { status: 404 });
  }
  const buffer = fs.readFileSync(filePath);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
