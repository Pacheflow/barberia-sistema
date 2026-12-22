-- Metadata de entrega de consumo. Sin textos de chat, precios ni credenciales.
CREATE TABLE IF NOT EXISTS barberia_usage_outbox(
 operation_id text PRIMARY KEY,
 conversation_id text NOT NULL,
 payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 delivered_at timestamptz
);
CREATE INDEX IF NOT EXISTS barberia_usage_pending_idx ON barberia_usage_outbox(created_at) WHERE delivered_at IS NULL;