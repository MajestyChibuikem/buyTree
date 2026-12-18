-- Migration 022: payment intents
--
-- A payment intent records exactly what the buyer is paying for, priced on the
-- server, BEFORE they are sent to Paystack. Orders are created from the intent
-- (never from Paystack metadata) once the payment is verified, by whichever
-- arrives first: the buyer's browser callback or Paystack's webhook. Locking the
-- intent row makes that step run exactly once.

CREATE TABLE IF NOT EXISTS payment_intents (
  id SERIAL PRIMARY KEY,
  reference VARCHAR(100) NOT NULL UNIQUE,
  buyer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  buyer_email VARCHAR(255) NOT NULL,
  seller_id INTEGER NOT NULL REFERENCES sellers(id),
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN',
  items JSONB NOT NULL,
  delivery_details JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'initialized'
    CHECK (status IN ('initialized', 'completed', 'failed', 'needs_refund')),
  failure_reason TEXT,
  paystack_transaction_id BIGINT,
  paid_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_intents_status ON payment_intents(status);
CREATE INDEX IF NOT EXISTS idx_payment_intents_created_at ON payment_intents(created_at DESC);

-- Only the backend touches this table. RLS on with no policies blocks the
-- anon/authenticated Supabase roles entirely; the service role bypasses RLS.
ALTER TABLE payment_intents ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE payment_intents IS 'Server-priced checkout awaiting or completed payment; source of truth for creating orders';
COMMENT ON COLUMN payment_intents.status IS 'initialized → completed (orders created) | failed (never paid) | needs_refund (paid but could not be fulfilled)';
