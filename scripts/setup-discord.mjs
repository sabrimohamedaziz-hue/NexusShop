#!/usr/bin/env node
/**
 * One-shot idempotent Discord server builder for NEXUS SHOP.
 * Zero external dependencies (requires Node.js 20+).
 *
 * Preview without touching Discord:
 *   npm run discord:setup -- --dry-run
 *
 * Build your server:
 *   $env:DISCORD_BOT_TOKEN="your_bot_token"
 *   $env:DISCORD_GUILD_ID="your_server_id"
 *   npm run discord:setup -- --create-webhook
 *
 * Never commit or paste DISCORD_BOT_TOKEN or webhook URLs into chat or Git.
 */

const API_BASE = "https://discord.com/api/v10";
const DRY_RUN = process.argv.includes("--dry-run");
const CREATE_WEBHOOK = process.argv.includes("--create-webhook");
const STORE_URL = (process.env.STORE_URL || "https://nexusshop-teal.vercel.app").replace(/\/$/, "");

// Discord permission bitfields (REST API v10)
const P = {
  ADMINISTRATOR: 1n << 3n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n,
  CONNECT: 1n << 20n,
  SPEAK: 1n << 21n,
  MANAGE_THREADS: 1n << 34n,
  SEND_MESSAGES_IN_THREADS: 1n << 38n,
  MODERATE_MEMBERS: 1n << 40n,
};

const STAFF_PERMS =
  P.VIEW_CHANNEL |
  P.SEND_MESSAGES |
  P.MANAGE_MESSAGES |
  P.EMBED_LINKS |
  P.ATTACH_FILES |
  P.READ_MESSAGE_HISTORY |
  P.MANAGE_THREADS |
  P.SEND_MESSAGES_IN_THREADS |
  P.MODERATE_MEMBERS;

const BOT_OVERWRITE_ALLOW =
  P.VIEW_CHANNEL |
  P.SEND_MESSAGES |
  P.EMBED_LINKS |
  P.ATTACH_FILES |
  P.READ_MESSAGE_HISTORY |
  P.MANAGE_THREADS |
  P.SEND_MESSAGES_IN_THREADS;

const ROLE_DEFS = [
  { name: "Founders", color: 0x895bff, hoist: true, permissions: P.ADMINISTRATOR },
  { name: "Support Staff", color: 0x536dfe, hoist: true, permissions: STAFF_PERMS },
  { name: "Verified Buyer", color: 0x31d0aa, hoist: true, permissions: 0n },
  { name: "Bots", color: 0x7c90ff, hoist: false, permissions: 0n },
  { name: "Member", color: 0x9fb0cf, hoist: false, permissions: 0n },
  { name: "Fortnite", color: 0xa985ff, hoist: false, permissions: 0n },
  { name: "PlayStation", color: 0x4b8bff, hoist: false, permissions: 0n },
  { name: "Xbox", color: 0x31d0aa, hoist: false, permissions: 0n },
  { name: "PC", color: 0xa9d8ff, hoist: false, permissions: 0n },
];

const CATEGORIES = [
  {
    name: "📌 START HERE",
    mode: "readonly",
    channels: [
      { name: "welcome", type: 0, topic: `Welcome to NEXUS SHOP — ${STORE_URL}` },
      { name: "rules", type: 0, topic: "Read before participating in the community." },
      { name: "announcements", type: 0, topic: "Official NEXUS SHOP news, updates, and drops." },
      { name: "how-to-buy", type: 0, topic: "How checkout, payment verification, and digital delivery work." },
      { name: "faq", type: 0, topic: "Common questions about orders, regions, and refunds." },
    ],
  },
  {
    name: "🛒 SHOP",
    mode: "mixed",
    channels: [
      { name: "featured-drops", type: 0, mode: "readonly", topic: "Latest featured digital subscriptions and gaming goods." },
      { name: "deals", type: 0, mode: "readonly", topic: "Live promotions and verified coupon codes." },
      { name: "product-requests", type: 0, mode: "public", topic: "Suggest subscriptions, gift cards, or digital items to stock next." },
    ],
  },
  {
    name: "🎫 SUPPORT",
    mode: "mixed",
    channels: [
      { name: "open-a-ticket", type: 0, mode: "readonly", topic: "Private order support and ticket instructions." },
      { name: "order-help", type: 0, mode: "public", topic: "General pre-sale questions only. Never post personal or payment data." },
    ],
  },
  {
    name: "💬 COMMUNITY",
    mode: "public",
    channels: [
      { name: "general", type: 0, topic: "Hang out and talk gaming." },
      { name: "fortnite", type: 0, topic: "Fortnite Crew, squads, updates, and shop talk." },
      { name: "playstation-xbox-pc", type: 0, topic: "Console & PC gaming chat." },
      { name: "vouches", type: 0, topic: "Real feedback from NEXUS SHOP customers only." },
    ],
  },
  {
    name: "🔊 VOICE",
    mode: "voice",
    channels: [
      { name: "General Lounge", type: 2 },
      { name: "Squad Up", type: 2 },
    ],
  },
  {
    name: "🔒 STAFF ONLY",
    mode: "staff",
    channels: [
      { name: "staff-chat", type: 0, topic: "Private founder and support coordination." },
      { name: "order-alerts", type: 0, topic: "Automated order & support notifications from the website." },
      { name: "mod-logs", type: 0, topic: "Moderation and ticket logs." },
    ],
  },
];

const EMBEDS = {
  welcome: {
    embeds: [
      {
        title: "Welcome to NEXUS SHOP",
        description:
          "Independent digital gaming retail — subscriptions, gift cards, and digital products with transparent pricing and real support.\n\n" +
          `🌐 **Store:** ${STORE_URL}\n` +
          `🛒 **All products:** ${STORE_URL}/store\n` +
          `🔥 **Deals:** ${STORE_URL}/deals\n` +
          `🎫 **Support:** ${STORE_URL}/account/support`,
        color: 0x536dfe,
        footer: { text: "NEXUS SHOP — LEVEL UP YOUR GAME." },
      },
    ],
  },
  rules: {
    embeds: [
      {
        title: "Server Rules",
        description:
          "1. **Respect everyone.** No harassment, hate speech, or toxicity.\n" +
          "2. **Never share sensitive info publicly.** Do not post passwords, bank details, or payment receipts in public channels.\n" +
          "3. **No scams or account trading.** NEXUS SHOP never buys, sells, or trades gaming accounts.\n" +
          "4. **No spam or self-promotion.** Unsolicited Discord invites, DM ads, or phishing links result in an immediate ban.\n" +
          "5. **Keep vouches genuine.** Only post honest feedback from completed real orders.\n" +
          "6. **Follow Discord Terms of Service.**",
        color: 0x895bff,
        footer: { text: "Staff will never DM you asking for your password." },
      },
    ],
  },
  "how-to-buy": {
    embeds: [
      {
        title: "How to Buy at NEXUS SHOP",
        description:
          `1. Browse real listings at ${STORE_URL}/store and check platform, region, and eligibility.\n` +
          "2. Add items to your cart and place your order at checkout.\n" +
          "3. Complete payment and submit your payment reference on your order page.\n" +
          "4. Our team verifies payment and fulfills delivery (automatic when configured, or manual fulfilment).\n" +
          `5. Track everything in ${STORE_URL}/account/orders.`,
        color: 0x31d0aa,
      },
    ],
  },
  faq: {
    embeds: [
      {
        title: "Quick FAQ",
        description:
          `**Where do I see prices?** Every listing shows its real price in the store at ${STORE_URL}/store.\n` +
          "**Do you sell gaming accounts?** No. Only legitimate digital goods, subscriptions, and gift cards.\n" +
          `**Refund policy:** ${STORE_URL}/refund-policy\n` +
          `**Terms & privacy:** ${STORE_URL}/terms · ${STORE_URL}/privacy`,
        color: 0x7c90ff,
      },
    ],
  },
  "open-a-ticket": {
    embeds: [
      {
        title: "Need Help With an Order?",
        description:
          "For private order or payment help, open a tracked ticket directly on the website:\n" +
          `👉 ${STORE_URL}/account/support\n` +
          `Not signed in? Contact us at ${STORE_URL}/contact\n\n` +
          "Tip: Once you invite **Ticket Tool** or **Sapphire**, attach its ticket panel right here so members can also open private Discord tickets.",
        color: 0x536dfe,
        footer: { text: "Never post payment proofs or passwords in #order-help." },
      },
    ],
  },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildOverwrites(mode, everyoneId, founderId, staffId, botId) {
  if (mode === "staff") {
    return [
      { id: everyoneId, type: 0, allow: "0", deny: P.VIEW_CHANNEL.toString() },
      { id: founderId, type: 0, allow: (P.VIEW_CHANNEL | P.SEND_MESSAGES).toString(), deny: "0" },
      { id: staffId, type: 0, allow: STAFF_PERMS.toString(), deny: "0" },
      { id: botId, type: 0, allow: BOT_OVERWRITE_ALLOW.toString(), deny: "0" },
    ];
  }
  if (mode === "readonly") {
    return [
      {
        id: everyoneId,
        type: 0,
        allow: (P.VIEW_CHANNEL | P.READ_MESSAGE_HISTORY).toString(),
        deny: (P.SEND_MESSAGES | P.SEND_MESSAGES_IN_THREADS | P.MENTION_EVERYONE).toString(),
      },
      { id: founderId, type: 0, allow: (P.VIEW_CHANNEL | P.SEND_MESSAGES).toString(), deny: "0" },
      { id: staffId, type: 0, allow: STAFF_PERMS.toString(), deny: "0" },
      { id: botId, type: 0, allow: BOT_OVERWRITE_ALLOW.toString(), deny: "0" },
    ];
  }
  if (mode === "voice") {
    return [
      { id: everyoneId, type: 0, allow: (P.VIEW_CHANNEL | P.CONNECT | P.SPEAK).toString(), deny: "0" },
    ];
  }
  return [
    {
      id: everyoneId,
      type: 0,
      allow: (P.VIEW_CHANNEL | P.SEND_MESSAGES | P.READ_MESSAGE_HISTORY).toString(),
      deny: P.MENTION_EVERYONE.toString(),
    },
  ];
}

async function discordRequest(token, method, path, body) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      const waitMs = Math.min(10000, Math.ceil((Number(data.retry_after) || 1) * 1000) + 200);
      await sleep(waitMs);
      continue;
    }

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`Discord ${method} ${path} failed (${response.status}): ${text.slice(0, 300)}`);
    }

    if (response.status === 204) return null;
    return await response.json();
  }
  throw new Error(`Discord ${method} ${path} hit rate limit retries.`);
}

function printPlan() {
  console.log("NEXUS SHOP Discord setup plan (dry run — no changes made):\n");
  console.log(`Store URL: ${STORE_URL}`);
  console.log(`Roles (${ROLE_DEFS.length}): ${ROLE_DEFS.map((r) => r.name).join(", ")}`);
  console.log("\nCategories & channels:");
  for (const cat of CATEGORIES) {
    console.log(`  ${cat.name} [${cat.mode}]`);
    for (const ch of cat.channels) {
      const prefix = ch.type === 2 ? "🔊" : "#";
      console.log(`    ${prefix} ${ch.name} (${ch.mode || cat.mode})`);
    }
  }
  console.log(`\nStarter embeds: ${Object.keys(EMBEDS).join(", ")}`);
  console.log("Invite: Never-expire invite link for #welcome");
  if (CREATE_WEBHOOK) {
    console.log("Webhook: Creates 'NEXUS SHOP Alerts' webhook in #order-alerts");
  }
}

async function main() {
  if (DRY_RUN) {
    printPlan();
    return;
  }

  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const guildId = process.env.DISCORD_GUILD_ID?.trim();
  if (!token || !guildId || !/^\d{15,25}$/.test(guildId)) {
    console.error("Missing or invalid DISCORD_BOT_TOKEN / DISCORD_GUILD_ID environment variables.");
    console.error("Preview first with: npm run discord:setup -- --dry-run");
    process.exitCode = 1;
    return;
  }

  const me = await discordRequest(token, "GET", "/users/@me");
  console.log(`Connected as bot: ${me.username}`);

  const existingRoles = await discordRequest(token, "GET", `/guilds/${guildId}/roles`);
  const roleByName = new Map(existingRoles.map((r) => [r.name, r]));
  const everyoneRole = existingRoles.find((r) => r.id === guildId);
  if (!everyoneRole) {
    throw new Error("Could not locate @everyone role. Verify DISCORD_GUILD_ID and bot membership.");
  }

  // Strip @everyone mention permission from @everyone role for safety.
  const currentEveryonePerms = BigInt(everyoneRole.permissions);
  if ((currentEveryonePerms & P.MENTION_EVERYONE) !== 0n) {
    await discordRequest(token, "PATCH", `/guilds/${guildId}/roles/${everyoneRole.id}`, {
      permissions: (currentEveryonePerms & ~P.MENTION_EVERYONE).toString(),
    });
    console.log("Disabled @everyone mention permission on @everyone role.");
  }

  for (const def of ROLE_DEFS) {
    if (roleByName.has(def.name)) {
      console.log(`Role exists: ${def.name}`);
      continue;
    }
    const created = await discordRequest(token, "POST", `/guilds/${guildId}/roles`, {
      name: def.name,
      color: def.color,
      hoist: def.hoist,
      permissions: def.permissions.toString(),
      mentionable: false,
    });
    roleByName.set(def.name, created);
    console.log(`Created role: ${def.name}`);
    await sleep(180);
  }

  const founderId = roleByName.get("Founders").id;
  const staffId = roleByName.get("Support Staff").id;

  const existingChannels = await discordRequest(token, "GET", `/guilds/${guildId}/channels`);
  const categoryByName = new Map(
    existingChannels.filter((c) => c.type === 4).map((c) => [c.name, c]),
  );
  const channelByKey = new Map(
    existingChannels.filter((c) => c.type !== 4).map((c) => [`${c.parent_id || ""}:${c.name}`, c]),
  );

  const createdOrFound = new Map();
  for (const catDef of CATEGORIES) {
    let category = categoryByName.get(catDef.name);
    if (!category) {
      category = await discordRequest(token, "POST", `/guilds/${guildId}/channels`, {
        name: catDef.name,
        type: 4,
        permission_overwrites:
          catDef.mode === "staff"
            ? buildOverwrites("staff", guildId, founderId, staffId, me.id)
            : undefined,
      });
      categoryByName.set(catDef.name, category);
      console.log(`Created category: ${catDef.name}`);
      await sleep(180);
    } else {
      console.log(`Category exists: ${catDef.name}`);
    }

    for (const chDef of catDef.channels) {
      const mode = chDef.mode || catDef.mode;
      const key = `${category.id}:${chDef.name}`;
      let channel = channelByKey.get(key);
      if (!channel) {
        channel = await discordRequest(token, "POST", `/guilds/${guildId}/channels`, {
          name: chDef.name,
          type: chDef.type,
          parent_id: category.id,
          topic: chDef.topic,
          permission_overwrites: buildOverwrites(mode, guildId, founderId, staffId, me.id),
        });
        channelByKey.set(key, channel);
        console.log(`  Created ${chDef.type === 2 ? "voice" : "#"}${chDef.name}`);
        await sleep(180);
      } else {
        console.log(`  Channel exists: ${chDef.type === 2 ? "voice " : "#"}${chDef.name}`);
      }
      createdOrFound.set(chDef.name, channel);
    }
  }

  for (const [channelName, payload] of Object.entries(EMBEDS)) {
    const channel = createdOrFound.get(channelName);
    if (!channel) continue;
    const recent = await discordRequest(token, "GET", `/channels/${channel.id}/messages?limit=10`);
    const alreadyPosted = Array.isArray(recent) && recent.some((m) => m.author?.id === me.id);
    if (alreadyPosted) {
      console.log(`Embed already posted in #${channelName}`);
      continue;
    }
    await discordRequest(token, "POST", `/channels/${channel.id}/messages`, {
      ...payload,
      allowed_mentions: { parse: [] },
    });
    console.log(`Posted embed in #${channelName}`);
    await sleep(220);
  }

  const welcomeChannel = createdOrFound.get("welcome");
  if (welcomeChannel) {
    const invite = await discordRequest(token, "POST", `/channels/${welcomeChannel.id}/invites`, {
      max_age: 0,
      max_uses: 0,
      unique: false,
    });
    if (invite?.code) {
      console.log(`\nPermanent invite link (paste into ${STORE_URL}/admin/settings -> social_discord):`);
      console.log(`  https://discord.gg/${invite.code}`);
    }
  }

  const alertChannel = createdOrFound.get("order-alerts");
  if (CREATE_WEBHOOK && alertChannel) {
    const webhooks = await discordRequest(token, "GET", `/channels/${alertChannel.id}/webhooks`);
    let hook = Array.isArray(webhooks)
      ? webhooks.find((w) => w.name === "NEXUS SHOP Alerts" && w.url)
      : null;
    if (!hook) {
      hook = await discordRequest(token, "POST", `/channels/${alertChannel.id}/webhooks`, {
        name: "NEXUS SHOP Alerts",
      });
    }
    if (hook?.url) {
      console.log("\nWebhook created (save this privately as DISCORD_WEBHOOK_URL in Vercel):");
      console.log(`  ${hook.url}`);
    }
  } else if (alertChannel) {
    console.log("\nTip: Re-run with --create-webhook (or create a webhook in #order-alerts -> Integrations -> Webhooks) and set DISCORD_WEBHOOK_URL in Vercel.");
  }

  console.log("\nDone! Final quick manual steps in Discord:");
  console.log("  1. Server Settings -> Enable Community (Medium verification, AutoMod enabled).");
  console.log("  2. Assign the 'Founders' role to both founder accounts.");
  console.log("  3. Optionally invite Ticket Tool or Sapphire for interactive ticket buttons in #open-a-ticket.");
}

main().catch((error) => {
  console.error("\nSetup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
