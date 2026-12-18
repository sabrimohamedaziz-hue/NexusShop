import { execute } from "@/lib/db";

type EmailInput = {
  to: string;
  subject: string;
  body: string;
};

/**
 * Email delivery is intentionally not faked. Messages are queued in
 * email_outbox until a real provider is configured. In development the
 * message and any magic link are also printed to the server console.
 */
export async function queueEmail({ to, subject, body }: EmailInput): Promise<void> {
  await execute(
    "INSERT INTO email_outbox (to_email, subject, body) VALUES (?, ?, ?)",
    [to, subject, body],
  );
  if (process.env.NODE_ENV !== "production") {
    console.info(`\n[email:development] To: ${to}\nSubject: ${subject}\n${body}\n`);
  }
}

export function appUrl(path = ""): string {
  const base = process.env.APP_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}

export function devMagicLinksEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.SHOW_DEV_MAGIC_LINKS !== "false"
  );
}
