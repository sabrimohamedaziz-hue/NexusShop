import { execute, queryOne } from "@/lib/db";

type AuditInput = {
  actorId?: number | null;
  action: string;
  entityType?: string;
  entityId?: string | number | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
};

/**
 * Append an immutable audit record. The database rejects UPDATE and DELETE
 * statements against audit_logs via trigger.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  const actor = input.actorId
    ? await queryOne<{ email: string }>("SELECT email FROM users WHERE id = ?", [
        input.actorId,
      ])
    : undefined;

  await execute(
    `INSERT INTO audit_logs
      (actor_id, actor_email, action, entity_type, entity_id, metadata, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.actorId ?? null,
      actor?.email ?? null,
      input.action,
      input.entityType ?? null,
      input.entityId === null || input.entityId === undefined
        ? null
        : String(input.entityId),
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.ip ?? null,
      input.userAgent ?? null,
    ],
  );
}
