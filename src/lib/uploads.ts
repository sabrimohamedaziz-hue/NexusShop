import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export async function saveUploadedImage(file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image must be smaller than 5 MB.");
  }
  const extension = IMAGE_TYPES[file.type];
  if (!extension) {
    throw new Error("Use a PNG, JPG, WebP or GIF image.");
  }
  const directory = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR || "data/uploads");
  fs.mkdirSync(directory, { recursive: true });
  const filename = `${randomUUID()}${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const signatureOk =
    (file.type === "image/png" && buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ||
    (file.type === "image/jpeg" && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
    (file.type === "image/webp" && buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP") ||
    (file.type === "image/gif" && ["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString()));
  if (!signatureOk) {
    throw new Error("The uploaded file does not match a supported image format.");
  }
  fs.writeFileSync(path.join(/*turbopackIgnore: true*/ directory, filename), buffer);
  return `/media/${filename}`;
}

export function safeImageUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\") &&
    !/[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return trimmed;
  } catch {
    return null;
  }
  return null;
}
