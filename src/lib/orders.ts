import { execute } from "@/lib/db";

export async function addOrderEvent(input: {
  orderId: number;
  eventType: string;
  message: string;
  actorId?: number | null;
  actorType?: "customer" | "staff" | "system";
  customerVisible?: boolean;
}): Promise<void> {
  await execute(
    `INSERT INTO order_events (order_id, event_type, message, actor_id, actor_type, is_customer_visible)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.orderId,
      input.eventType,
      input.message,
      input.actorId ?? null,
      input.actorType ?? "system",
      input.customerVisible === false ? 0 : 1,
    ],
  );
}
