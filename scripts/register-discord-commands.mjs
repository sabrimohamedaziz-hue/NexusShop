#!/usr/bin/env node
/**
 * Registers the /ticket-panel slash command for the NEXUS SHOP Tickets Bot.
 * Zero external dependencies (requires Node.js 20+).
 *
 * Preview without calling Discord:
 *   npm run discord:commands -- --dry-run
 *
 * Register in your server (instant availability):
 *   $env:DISCORD_BOT_TOKEN="your_bot_token"
 *   $env:DISCORD_APPLICATION_ID="your_application_id"
 *   $env:DISCORD_GUILD_ID="your_server_id"
 *   npm run discord:commands
 */

const API_BASE = "https://discord.com/api/v10";
const DRY_RUN = process.argv.includes("--dry-run");

const COMMANDS = [
  {
    name: "ticket-panel",
    description: "Post the NEXUS SHOP private support ticket panel in this channel.",
    type: 1,
    // Restrict command visibility to Administrators by default.
    default_member_permissions: (1n << 3n).toString(),
  },
];

async function main() {
  if (DRY_RUN) {
    console.log("Would register Discord slash commands:");
    console.log(JSON.stringify(COMMANDS, null, 2));
    return;
  }

  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const appId = process.env.DISCORD_APPLICATION_ID?.trim();
  const guildId = process.env.DISCORD_GUILD_ID?.trim();

  if (!token || !appId || !/^\d{15,25}$/.test(appId)) {
    console.error("Missing or invalid DISCORD_BOT_TOKEN / DISCORD_APPLICATION_ID.");
    process.exitCode = 1;
    return;
  }

  const endpoint =
    guildId && /^\d{15,25}$/.test(guildId)
      ? `${API_BASE}/applications/${appId}/guilds/${guildId}/commands`
      : `${API_BASE}/applications/${appId}/commands`;

  const response = await fetch(endpoint, {
    method: "PUT",
    headers: {
      Authorization: `Bot ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(COMMANDS),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.error(`Failed to register commands (${response.status}): ${text.slice(0, 300)}`);
    process.exitCode = 1;
    return;
  }

  const result = await response.json();
  console.log(
    `Registered ${Array.isArray(result) ? result.length : 0} command(s) ${guildId ? `in server ${guildId}` : "globally"}.`,
  );
  console.log("Next: Run /ticket-panel inside #open-a-ticket in Discord.");
}

main().catch((error) => {
  console.error("Command registration failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
