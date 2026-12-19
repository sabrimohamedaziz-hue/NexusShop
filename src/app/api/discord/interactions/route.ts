import { after } from "next/server";
import { sanitizeDiscordText } from "@/lib/discord";
import {
  DISCORD_PERMS,
  TICKET_CATEGORIES,
  buildTicketModalPayload,
  buildTicketPanelPayload,
  discordBotRequest,
  editOriginalInteraction,
  extractTicketOwnerId,
  hasStaffPermission,
  isTicketCategoryKey,
  safeTicketChannelSlug,
  verifyDiscordSignature,
  type TicketCategoryKey,
} from "@/lib/discord-interactions";

export const runtime = "nodejs";

const MAX_OPEN_TICKETS_PER_USER = 2;

type DiscordChannel = {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
  topic?: string | null;
  permission_overwrites?: { id: string; type: number; allow: string; deny: string }[];
};

type DiscordRole = {
  id: string;
  name: string;
};

type ModalComponentRow = {
  components?: { custom_id?: string; value?: string }[];
};

type DiscordInteraction = {
  type: number;
  id: string;
  application_id: string;
  token: string;
  guild_id?: string;
  channel_id?: string;
  channel?: { id?: string; name?: string; topic?: string | null };
  member?: {
    permissions?: string;
    user?: { id: string; username?: string; global_name?: string | null };
  };
  user?: { id: string; username?: string; global_name?: string | null };
  data?: {
    name?: string;
    custom_id?: string;
    components?: ModalComponentRow[];
  };
};

function getModalField(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    for (const comp of row.components ?? []) {
      if (comp.custom_id === customId) return typeof comp.value === "string" ? comp.value : "";
    }
  }
  return "";
}

function ephemeral(content: string) {
  return Response.json({
    type: 4,
    data: {
      content,
      flags: 64,
      allowed_mentions: { parse: [] },
    },
  });
}

async function logToModChannel(guildId: string, title: string, description: string, color: number) {
  const channels = await discordBotRequest<DiscordChannel[]>("GET", `/guilds/${guildId}/channels`);
  const modLogs = channels?.find((c) => c.type === 0 && c.name === "mod-logs");
  if (!modLogs) return;
  await discordBotRequest("POST", `/channels/${modLogs.id}/messages`, {
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: sanitizeDiscordText(title, 80),
        description: sanitizeDiscordText(description, 400),
        color,
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

async function createTicketChannel(input: {
  interaction: DiscordInteraction;
  guildId: string;
  userId: string;
  username: string;
  category: TicketCategoryKey;
  subject: string;
  orderNumber: string;
  details: string;
}) {
  const { interaction, guildId, userId, username, category, subject, orderNumber, details } = input;
  const appId = interaction.application_id || process.env.DISCORD_APPLICATION_ID?.trim() || "";
  const token = interaction.token;

  const [channels, roles] = await Promise.all([
    discordBotRequest<DiscordChannel[]>("GET", `/guilds/${guildId}/channels`),
    discordBotRequest<DiscordRole[]>("GET", `/guilds/${guildId}/roles`),
  ]);

  if (!channels || !roles) {
    await editOriginalInteraction(appId, token, {
      content: "Could not reach Discord to create your ticket. Please try again or use /account/support.",
      allowed_mentions: { parse: [] },
    });
    return;
  }

  const openForUser = channels.filter(
    (c) =>
      c.type === 0 &&
      !c.name.startsWith("closed-") &&
      extractTicketOwnerId(c.topic) === userId,
  );
  if (openForUser.length >= MAX_OPEN_TICKETS_PER_USER) {
    await editOriginalInteraction(appId, token, {
      content: `You already have ${openForUser.length} open ticket(s). Please close an existing ticket first.`,
      allowed_mentions: { parse: [] },
    });
    return;
  }

  const supportCategory = channels.find(
    (c) => c.type === 4 && c.name.toLowerCase().includes("support"),
  );
  const foundersRole = roles.find((r) => r.name === "Founders");
  const staffRole = roles.find((r) => r.name === "Support Staff");
  const allowFull = (
    DISCORD_PERMS.VIEW_CHANNEL |
    DISCORD_PERMS.SEND_MESSAGES |
    DISCORD_PERMS.EMBED_LINKS |
    DISCORD_PERMS.ATTACH_FILES |
    DISCORD_PERMS.READ_MESSAGE_HISTORY |
    DISCORD_PERMS.MANAGE_THREADS |
    DISCORD_PERMS.SEND_MESSAGES_IN_THREADS
  ).toString();

  const overwrites: { id: string; type: number; allow: string; deny: string }[] = [
    { id: guildId, type: 0, allow: "0", deny: DISCORD_PERMS.VIEW_CHANNEL.toString() },
    { id: userId, type: 1, allow: allowFull, deny: "0" },
  ];
  if (appId && /^\d{15,25}$/.test(appId)) {
    overwrites.push({ id: appId, type: 1, allow: allowFull, deny: "0" });
  }
  if (foundersRole) {
    overwrites.push({ id: foundersRole.id, type: 0, allow: allowFull, deny: "0" });
  }
  if (staffRole) {
    overwrites.push({
      id: staffRole.id,
      type: 0,
      allow: (BigInt(allowFull) | DISCORD_PERMS.MANAGE_MESSAGES).toString(),
      deny: "0",
    });
  }

  const suffix = String(Date.now()).slice(-4);
  const channelName = safeTicketChannelSlug(username, suffix);
  const meta = TICKET_CATEGORIES[category];
  const created = await discordBotRequest<DiscordChannel>("POST", `/guilds/${guildId}/channels`, {
    name: channelName,
    type: 0,
    parent_id: supportCategory?.id,
    topic: `nexus-ticket-owner:${userId} | category:${category} | ${sanitizeDiscordText(subject, 80)}`,
    permission_overwrites: overwrites,
  });

  if (!created?.id) {
    await editOriginalInteraction(appId, token, {
      content: "Failed to create your ticket channel. Please ask staff or use the website support page.",
      allowed_mentions: { parse: [] },
    });
    return;
  }

  const fields = [
    { name: "Category", value: meta.label, inline: true },
    { name: "Opened by", value: `<@${userId}>`, inline: true },
  ];
  if (orderNumber) {
    fields.push({ name: "Order ref", value: sanitizeDiscordText(orderNumber, 40), inline: true });
  }

  await discordBotRequest("POST", `/channels/${created.id}/messages`, {
    content: `<@${userId}> welcome — our support team will reply here shortly.`,
    allowed_mentions: { users: [userId] },
    embeds: [
      {
        title: sanitizeDiscordText(subject, 100),
        description: sanitizeDiscordText(details, 900),
        color: meta.color,
        fields,
        footer: { text: "Do not post passwords or bank PINs here." },
        timestamp: new Date().toISOString(),
      },
    ],
    components: [
      {
        type: 1,
        components: [
          { type: 2, style: 1, custom_id: "ticket:claim", label: "Claim Ticket" },
          { type: 2, style: 4, custom_id: "ticket:close", label: "Close Ticket" },
        ],
      },
    ],
  });

  const modLogs = channels.find((c) => c.type === 0 && c.name === "mod-logs");
  if (modLogs) {
    await discordBotRequest("POST", `/channels/${modLogs.id}/messages`, {
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: "Ticket Opened",
          description: `Channel: <#${created.id}>\nCategory: ${meta.label}\nOpened by: <@${userId}>\nSubject: ${sanitizeDiscordText(subject, 100)}`,
          color: meta.color,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  }

  await editOriginalInteraction(appId, token, {
    content: `Ticket created: <#${created.id}>`,
    allowed_mentions: { parse: [] },
  });
}

export async function POST(request: Request) {
  const publicKeyHex = process.env.DISCORD_PUBLIC_KEY;
  if (!publicKeyHex) {
    return Response.json({ error: "Discord interactions are not configured." }, { status: 503 });
  }

  const signatureHex = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");
  const rawBody = await request.text();

  const valid = verifyDiscordSignature({ publicKeyHex, signatureHex, timestamp, rawBody });
  if (!valid) {
    return new Response("Invalid request signature", { status: 401 });
  }

  let interaction: DiscordInteraction;
  try {
    interaction = JSON.parse(rawBody) as DiscordInteraction;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  // PING handshake required by Discord Developer Portal.
  if (interaction.type === 1) {
    return Response.json({ type: 1 });
  }

  const configuredGuild = process.env.DISCORD_GUILD_ID?.trim();
  if (configuredGuild && interaction.guild_id && interaction.guild_id !== configuredGuild) {
    return ephemeral("This bot is only enabled for the official NEXUS SHOP server.");
  }

  const user = interaction.member?.user ?? interaction.user;
  const userId = user?.id ?? "";
  const username = user?.username || user?.global_name || "member";
  const isStaff = hasStaffPermission(interaction.member?.permissions);
  const storeUrl = process.env.APP_URL || "https://nexusshop-teal.vercel.app";

  // Slash commands
  if (interaction.type === 2) {
    if (interaction.data?.name === "ticket-panel") {
      if (!isStaff) {
        return ephemeral("Only Founders or Support Staff can post the ticket panel.");
      }
      return Response.json({
        type: 4,
        data: buildTicketPanelPayload(storeUrl),
      });
    }
    return ephemeral("Unknown command.");
  }

  // Buttons
  if (interaction.type === 3) {
    const customId = interaction.data?.custom_id || "";

    if (customId.startsWith("ticket:open:")) {
      const category = customId.slice("ticket:open:".length);
      if (!isTicketCategoryKey(category)) {
        return ephemeral("Unsupported ticket category.");
      }
      return Response.json({
        type: 9,
        data: buildTicketModalPayload(category),
      });
    }

    if (customId === "ticket:claim") {
      if (!isStaff) {
        return ephemeral("Only Support Staff or Founders can claim tickets.");
      }
      return Response.json({
        type: 4,
        data: {
          allowed_mentions: { users: userId ? [userId] : [] },
          embeds: [
            {
              description: `Ticket claimed by <@${userId}>.`,
              color: 0x31d0aa,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });
    }

    if (customId === "ticket:close") {
      const channelId = interaction.channel_id;
      const guildId = interaction.guild_id;
      if (!channelId || !guildId) return ephemeral("This button only works inside a ticket channel.");

      const ownerId = extractTicketOwnerId(interaction.channel?.topic);
      if (!isStaff && ownerId !== userId) {
        return ephemeral("Only the ticket owner or Support Staff can close this ticket.");
      }
      if (interaction.channel?.name?.startsWith("closed-")) {
        return ephemeral("This ticket is already closed.");
      }

      after(async () => {
        const channel = await discordBotRequest<DiscordChannel>("GET", `/channels/${channelId}`);
        const baseName = (channel?.name || "ticket").replace(/^ticket-/, "").slice(0, 80);
        const existingOverwrites = (channel?.permission_overwrites ?? []).filter(
          (ov) => !(ownerId && ov.type === 1 && ov.id === ownerId),
        );
        if (ownerId) {
          existingOverwrites.push({
            id: ownerId,
            type: 1,
            allow: "0",
            deny: (DISCORD_PERMS.VIEW_CHANNEL | DISCORD_PERMS.SEND_MESSAGES).toString(),
          });
        }
        await discordBotRequest("PATCH", `/channels/${channelId}`, {
          name: `closed-${baseName}`,
          permission_overwrites: existingOverwrites,
        });
        await discordBotRequest("POST", `/channels/${channelId}/messages`, {
          allowed_mentions: { parse: [] },
          embeds: [
            {
              title: "Ticket Closed",
              description: `Closed by <@${userId}>. The opener can no longer view this channel.`,
              color: 0xf4b860,
              timestamp: new Date().toISOString(),
            },
          ],
          components: [
            {
              type: 1,
              components: [
                { type: 2, style: 4, custom_id: "ticket:delete", label: "Delete Channel (Staff)" },
              ],
            },
          ],
        });
        await logToModChannel(
          guildId,
          "Ticket Closed",
          `Channel: #${channel?.name || channelId}\nClosed by: <@${userId}>`,
          0xf4b860,
        );
      });

      return ephemeral("Closing this ticket and archiving the channel for staff…");
    }

    if (customId === "ticket:delete") {
      if (!isStaff) {
        return ephemeral("Only Support Staff or Founders can permanently delete ticket channels.");
      }
      const channelId = interaction.channel_id;
      const guildId = interaction.guild_id;
      if (!channelId || !guildId) return ephemeral("Channel not found.");

      const ownerId = extractTicketOwnerId(interaction.channel?.topic);
      if (!ownerId) {
        return ephemeral("Refusing to delete a non-ticket channel.");
      }

      after(async () => {
        await logToModChannel(
          guildId,
          "Ticket Deleted",
          `Channel: #${interaction.channel?.name || channelId}\nDeleted by: <@${userId}>`,
          0xff6b81,
        );
        await discordBotRequest("DELETE", `/channels/${channelId}`);
      });

      return ephemeral("Deleting this ticket channel…");
    }

    return ephemeral("Unknown action.");
  }

  // Modal submission
  if (interaction.type === 5) {
    const customId = interaction.data?.custom_id || "";
    if (!customId.startsWith("ticket:submit:")) {
      return ephemeral("Unknown form submission.");
    }
    const category = customId.slice("ticket:submit:".length);
    if (!isTicketCategoryKey(category) || !interaction.guild_id || !userId) {
      return ephemeral("Could not process your ticket request.");
    }

    const subject = getModalField(interaction, "subject").trim();
    const orderNumber = getModalField(interaction, "order_number").trim();
    const details = getModalField(interaction, "details").trim();
    if (subject.length < 3 || details.length < 8) {
      return ephemeral("Please provide a clear subject and short description.");
    }

    const guildId = interaction.guild_id;
    after(async () => {
      await createTicketChannel({
        interaction,
        guildId,
        userId,
        username,
        category,
        subject,
        orderNumber,
        details,
      });
    });

    // Deferred ephemeral response (Discord gives us 15 minutes to update @original).
    return Response.json({
      type: 5,
      data: { flags: 64 },
    });
  }

  return ephemeral("Unsupported interaction.");
}
