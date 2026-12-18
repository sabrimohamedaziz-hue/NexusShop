CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL DEFAULT 'system' CHECK (actor_type IN ('customer', 'staff', 'system')),
  is_customer_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_customer_visible IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_order_events_order ON order_events(order_id, created_at);

-- Backfill a basic history for orders that existed before this migration.
INSERT INTO order_events (order_id, event_type, message, actor_type, created_at)
SELECT id, 'order_created', 'Order placed.', 'customer', created_at FROM orders;

INSERT INTO order_events (order_id, event_type, message, actor_type, created_at)
SELECT id, 'payment_status', 'Payment status: ' || replace(payment_status, '_', ' ') || '.', 'system', updated_at
FROM orders WHERE payment_status != 'pending';

INSERT INTO order_events (order_id, event_type, message, actor_type, created_at)
SELECT order_id, 'delivery_completed', 'A digital item was delivered.', 'staff', COALESCE(delivered_at, created_at)
FROM deliveries WHERE status = 'delivered';
