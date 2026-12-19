#!/usr/bin/env node
/**
 * Keeps the NEXUS SHOP Discord bot showing a live green "Online" status
 * via Discord Gateway v10 (zero external dependencies; requires Node.js 22+).
 *
 * Slash commands and ticket buttons continue running 24/7 on Vercel even when
 * this script is stopped — this script only keeps the bot's green Online dot
 * and custom activity status active while running (locally or on a free worker host).
 *
 * Preview without connecting:
 *   npm run discord:online -- --dry-run
 *
 * Run:
 *   $env:DISCORD_BOT_TOKEN="your_bot_token"
 *   npm run discord:online
 *
 * Never commit or paste DISCORD_BOT_TOKEN into chat or Git.
 */

const GATEWAY_URL = "wss://gateway.discord.gg/?v=10&encoding=json";
const DRY_RUN = process.argv.includes("--dry-run");
const STATUS_TEXT = (process.env.DISCORD_STATUS_TEXT || "NEXUS SHOP | /ticket-panel").slice(0, 120);
const STATUS_TYPE = Number.isInteger(Number(process.env.DISCORD_STATUS_TYPE))
  ? Number(process.env.DISCORD_STATUS_TYPE)
  : 3; // 3 = Watching, 0 = Playing

function presencePayload() {
  return {
    since: null,
    activities: [{ name: STATUS_TEXT, type: STATUS_TYPE }],
    status: "online",
    afk: false,
  };
}

if (DRY_RUN) {
  console.log("WebSocket available:", typeof globalThis.WebSocket === "function");
  console.log("Gateway URL:", GATEWAY_URL);
  console.log("Intents: 1 (GUILDS only — no privileged intents required)");
  console.log("Presence payload:", JSON.stringify(presencePayload(), null, 2));
  process.exit(0);
}

const token = process.env.DISCORD_BOT_TOKEN?.trim();
if (!token) {
  console.error("Missing DISCORD_BOT_TOKEN environment variable.");
  console.error('Example (PowerShell): $env:DISCORD_BOT_TOKEN="YOUR_TOKEN"; npm run discord:online');
  process.exit(1);
}

if (typeof globalThis.WebSocket !== "function") {
  console.error("This script requires Node.js 22+ (built-in WebSocket). Current:", process.version);
  process.exit(1);
}

let ws = null;
let heartbeatTimer = null;
let firstBeatTimer = null;
let reconnectTimer = null;
let sequence = null;
let awaitingAck = false;
let shuttingDown = false;
let retryDelayMs = 2000;

function stopHeartbeat() {
  if (firstBeatTimer) {
    clearTimeout(firstBeatTimer);
    firstBeatTimer = null;
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function sendJson(payload) {
  if (ws && ws.readyState === globalThis.WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sendHeartbeat() {
  if (awaitingAck) {
    console.warn("Missed heartbeat ACK — reconnecting...");
    ws?.close(4000, "Zombie connection");
    return;
  }
  awaitingAck = true;
  sendJson({ op: 1, d: sequence });
}

function scheduleReconnect(reason) {
  stopHeartbeat();
  if (shuttingDown || reconnectTimer) return;
  const wait = retryDelayMs;
  retryDelayMs = Math.min(30000, retryDelayMs * 2);
  console.log(`Disconnected (${reason}). Reconnecting in ${Math.round(wait / 1000)}s...`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, wait);
}

function connect() {
  if (shuttingDown) return;
  awaitingAck = false;
  ws = new globalThis.WebSocket(GATEWAY_URL);

  ws.addEventListener("message", (event) => {
    let packet;
    try {
      packet = JSON.parse(String(event.data));
    } catch {
      return;
    }

    if (packet.s !== null && packet.s !== undefined) {
      sequence = packet.s;
    }

    switch (packet.op) {
      case 10: {
        // Hello
        const socket = ws;
        const interval = Number(packet.d?.heartbeat_interval) || 41250;
        stopHeartbeat();
        firstBeatTimer = setTimeout(() => {
          firstBeatTimer = null;
          if (ws === socket && socket?.readyState === globalThis.WebSocket.OPEN) sendHeartbeat();
        }, Math.floor(interval * Math.random()));
        heartbeatTimer = setInterval(sendHeartbeat, interval);

        sendJson({
          op: 2,
          d: {
            token,
            intents: 1, // GUILDS only (no privileged intents required)
            properties: {
              os: process.platform,
              browser: "nexus-shop",
              device: "nexus-shop",
            },
            presence: presencePayload(),
          },
        });
        break;
      }
      case 11:
        awaitingAck = false;
        break;
      case 1:
        sendJson({ op: 1, d: sequence });
        break;
      case 7:
        console.log("Gateway requested reconnect.");
        ws?.close(4000, "Reconnect requested");
        break;
      case 9:
        console.warn("Invalid session — re-identifying shortly.");
        ws?.close(4000, "Invalid session");
        break;
      case 0:
        if (packet.t === "READY") {
          retryDelayMs = 2000;
          const user = packet.d?.user?.username || "bot";
          const guildCount = Array.isArray(packet.d?.guilds) ? packet.d.guilds.length : 0;
          console.log(`ONLINE as ${user} in ${guildCount} server(s) — status: "${STATUS_TEXT}"`);
        }
        break;
      default:
        break;
    }
  });

  ws.addEventListener("close", (event) => {
    if (event.code === 4004) {
      stopHeartbeat();
      console.error("Authentication failed (4004): DISCORD_BOT_TOKEN is invalid or was reset.");
      process.exitCode = 1;
      return;
    }
    if (event.code === 4014) {
      stopHeartbeat();
      console.error("Disallowed intents (4014).");
      process.exitCode = 1;
      return;
    }
    scheduleReconnect(`code ${event.code}`);
  });

  ws.addEventListener("error", () => {
    // 'close' event handles reconnect logic cleanly.
  });
}

function shutdown() {
  shuttingDown = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  stopHeartbeat();
  if (ws && ws.readyState === globalThis.WebSocket.OPEN) {
    ws.close(1000, "Shutting down");
  }
  console.log("\nBot presence stopped (Vercel tickets endpoint remains live 24/7).");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("Connecting to Discord Gateway v10...");
connect();
