import { createPublicKey, verify } from "node:crypto";
import { sanitizeDiscordText } from "@/lib/discord";

const API_BASE = "https://discord.com/api/v10";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export const DISCORD_PERMS = {
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MANAGE_THREADS: 1n << 34n,
  SEND_MESSAGES_IN_THREADS: 1n << 38n,
};

export const TICKET_CATEGORIES = {
  order: { label: "Order & Payment Help", color: 0x31d0aa },
  product: { label: "Product Question", color: 0x536dfe },
  general: { label: "Other Support", color: 0x895bff },
} as const;

export type TicketCategoryKey = keyof typeof TICKET_CATEGORIES;

export function isTicketCategoryKey(value: string): value is TicketCategoryKey {
  return value === "order" || value === "product" || value === "general";
}

export function verifyDiscordSignature(input: {
  publicKeyHex: string | undefined;
  signatureHex: string | null;
  timestamp: string | null;
  rawBody: string;
}): boolean {
  const { publicKeyHex, signatureHex, timestamp, rawBody } = input;
  if (!publicKeyHex || !signatureHex || !timestamp) return false;
  if (!/^[0-9a-fA-F]{64}$/.test(publicKeyHex.trim())) return false;
  if (!/^[0-9a-fA-F]{128}$/.test(signatureHex.trim())) return false;
  if (!/^\d{9,12}$/.test(timestamp.trim())) return false;

  try {
    const publicKeyDer = Buffer.concat([
      ED25519_SPKI_PREFIX,
      Buffer.from(publicKeyHex.trim(), "hex"),
    ]);
    const keyObject = createPublicKey({
      key: publicKeyDer,
      format: "der",
      type: "spki",
    });
    const message = Buffer.from(timestamp.trim() + rawBody, "utf8");
    const signature = Buffer.from(signatureHex.trim(), "hex");
    return verify(null, message, keyObject, signature);
  } catch {
    return false;
  }
}

export function hasStaffPermission(permissions: string | undefined): boolean {
  if (!permissions || !/^\d+$/.test(permissions)) return false;
  try {
    const bits = BigInt(permissions);
    return (
      (bits & DISCORD_PERMS.ADMINISTRATOR) !== 0n ||
      (bits & DISCORD_PERMS.MANAGE_MESSAGES) !== 0n ||
      (bits & DISCORD_PERMS.MANAGE_CHANNELS) !== 0n
    );
  } catch {
    return false;
  }
}

export function extractTicketOwnerId(topic: string | null | undefined): string | null {
  if (!topic) return null;
  const match = topic.match(/\bnexus-ticket-owner:(\d{15,25})\b/);
  return match ? match[1] : null;
}

export function safeTicketChannelSlug(username: string, suffix: string): string {
  const cleanUser =
    username
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 20) || "member";
  const cleanSuffix =
    suffix
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(-4) || "0001";
  return `ticket-${cleanUser}-${cleanSuffix}`;
}

export function buildTicketPanelPayload(storeUrl: string) {
  const base = storeUrl.replace(/\/$/, "");
  return {
    allowed_mentions: { parse: [] as string[] },
    embeds: [
      {
        title: "NEXUS SHOP — Support Tickets",
        description:
          "Need help with an order, payment verification, or product details?\n" +
          "Click a button below to open a **private 1-on-1 ticket** with our team.\n\n" +
          `Prefer the website? Open a tracked ticket at ${base}/account/support\n\n` +
          "**Privacy reminder:** Never share passwords or bank PINs in any ticket.",
        color: 0x536dfe,
        footer: { text: "NEXUS SHOP Support • Private encrypted Discord channels" },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 3,
            custom_id: "ticket:open:order",
            label: "Order & Payment Help",
          },
          {
            type: 2,
            style: 1,
            custom_id: "ticket:open:product",
            label: "Product Question",
          },
          {
            type: 2,
            style: 2,
            custom_id: "ticket:open:general",
            label: "Other Support",
          },
        ],
      },
    ],
  };
}

export function buildTicketModalPayload(category: TicketCategoryKey) {
  const meta = TICKET_CATEGORIES[category];
  return {
    custom_id: `ticket:submit:${category}`,
    title: sanitizeDiscordText(meta.label, 45),
    components: [
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: "subject",
            label: "Subject",
            style: 1,
            min_length: 3,
            max_length: 100,
            required: true,
            placeholder: "e.g. Payment verification for Fortnite Crew",
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: "order_number",
            label: "Order number (optional)",
            style: 1,
            max_length: 40,
            required: false,
            placeholder: "e.g. NX-20261219-XXXXXX",
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: "details",
            label: "How can we help?",
            style: 2,
            min_length: 8,
            max_length: 900,
            required: true,
            placeholder: "Describe your issue. Do NOT enter passwords or bank PINs.",
          },
        ],
      },
    ],
  };
}

export async function discordBotRequest<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T | null> {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) return null;

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return null;
    if (response.status === 204) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function editOriginalInteraction(
  applicationId: string,
  interactionToken: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    await fetch(`${API_BASE}/webhooks/${applicationId}/${interactionToken}/messages/@original`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4500),
    });
  } catch {
    // Best-effort follow-up; never throw inside after().
  }
}
