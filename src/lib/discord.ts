import { appUrl } from "@/lib/email";

const WEBHOOK_PATTERN = /^https:\/\/(?:ptb\.|canary\.)?(?:discord|discordapp)\.com\/api\/webhooks\/\d{15,25}\/[A-Za-z0-9_-]{20,}$/;

export function isValidDiscordWebhookUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const trimmed = raw.trim();
    if (!WEBHOOK_PATTERN.test(trimmed)) return false;
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

export function sanitizeDiscordText(value: string, maxLength = 160): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/@/g, "@\u200b")
    .trim()
    .slice(0, maxLength);
}

type DiscordEmbed = {
  title: string;
  description?: string;
  url?: string;
  color: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  timestamp?: string;
};

async function sendDiscordWebhook(embed: DiscordEmbed): Promise<boolean> {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!isValidDiscordWebhookUrl(url)) return false;

  try {
    const response = await fetch(url.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "NEXUS SHOP Alerts",
        allowed_mentions: { parse: [] },
        embeds: [{ ...embed, timestamp: new Date().toISOString() }],
      }),
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function notifyNewOrder(input: {
  orderId: number;
  orderNumber: string;
  totalLabel: string;
  itemCount: number;
  paymentMethod: string;
}): Promise<void> {
  await sendDiscordWebhook({
    title: `New Order: ${sanitizeDiscordText(input.orderNumber, 64)}`,
    url: appUrl(`/admin/orders/${input.orderId}`),
    color: 0x31d0aa,
    fields: [
      { name: "Total", value: sanitizeDiscordText(input.totalLabel, 40), inline: true },
      { name: "Items", value: String(input.itemCount), inline: true },
      {
        name: "Method",
        value: sanitizeDiscordText(input.paymentMethod.replaceAll("_", " "), 60),
        inline: true,
      },
    ],
    footer: { text: "Open the admin panel to review payment." },
  });
}

export async function notifyPaymentReference(input: {
  orderId: number;
  orderNumber: string;
}): Promise<void> {
  await sendDiscordWebhook({
    title: `Payment Reference Submitted: ${sanitizeDiscordText(input.orderNumber, 64)}`,
    description: "A customer submitted a payment reference waiting for manual verification.",
    url: appUrl(`/admin/orders/${input.orderId}`),
    color: 0xf4b860,
    footer: { text: "Verify inside /admin/payments (reference omitted for privacy)." },
  });
}

export async function notifySupportTicket(input: {
  ticketId: number;
  ticketNumber: string;
  subject: string;
  hasLinkedOrder: boolean;
}): Promise<void> {
  await sendDiscordWebhook({
    title: `Support Ticket: ${sanitizeDiscordText(input.ticketNumber, 64)}`,
    description: sanitizeDiscordText(input.subject, 180),
    url: appUrl(`/admin/support/${input.ticketId}`),
    color: 0x536dfe,
    fields: [
      { name: "Linked order", value: input.hasLinkedOrder ? "Yes" : "No", inline: true },
    ],
    footer: { text: "Reply securely inside /admin/support." },
  });
}
