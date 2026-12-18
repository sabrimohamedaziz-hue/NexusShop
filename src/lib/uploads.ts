import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const UPLOAD_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "nexus-uploads";

function getStorageClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !secretKey) {
    return null;
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isStorageConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  );
}

export function getPublicStorageUrl(filename: string): string | null {
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(
    /\/$/,
    "",
  );
  if (!base) return null;
  return `${base}/storage/v1/object/public/${UPLOAD_BUCKET}/${encodeURIComponent(filename)}`;
}

export async function saveUploadedImage(file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image must be smaller than 5 MB.");
  }
  const extension = IMAGE_TYPES[file.type];
  if (!extension) {
    throw new Error("Use a PNG, JPG, WebP or GIF image.");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const signatureOk =
    (file.type === "image/png" &&
      buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ||
    (file.type === "image/jpeg" &&
      buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
    (file.type === "image/webp" &&
      buffer.subarray(0, 4).toString() === "RIFF" &&
      buffer.subarray(8, 12).toString() === "WEBP") ||
    (file.type === "image/gif" &&
      ["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString()));
  if (!signatureOk) {
    throw new Error("The uploaded file does not match a supported image format.");
  }

  const client = getStorageClient();
  if (!client) {
    throw new Error(
      "Image uploads require SUPABASE_URL and SUPABASE_SECRET_KEY (or paste an image URL instead).",
    );
  }

  const filename = `${randomUUID()}${extension}`;
  const { error } = await client.storage.from(UPLOAD_BUCKET).upload(filename, buffer, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    throw new Error("Failed to upload image to storage.");
  }

  const { data } = client.storage.from(UPLOAD_BUCKET).getPublicUrl(filename);
  return data.publicUrl;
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
