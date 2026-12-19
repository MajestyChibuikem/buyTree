-- Early-access waitlist, filled in from the public website before the backend
-- is hosted. The browser writes with Supabase's public (anon) key, so the anon
-- role may only add rows: it cannot read, change or delete them. Read the list
-- in the Supabase dashboard (or with the service role).
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS waitlist (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(100),
  shop_name VARCHAR(100),
  what_they_sell VARCHAR(200),
  source VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT waitlist_email_format CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

-- One entry per email, whatever the capitalisation.
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_email_lower_key ON waitlist (lower(email));

ALTER TABLE waitlist ENABLE ROW LEVEL SECURITY;

-- Supabase grants the API roles everything on new tables by default; take that back.
REVOKE ALL ON waitlist FROM anon, authenticated;
REVOKE ALL ON SEQUENCE waitlist_id_seq FROM anon, authenticated;
GRANT INSERT (email, name, shop_name, what_they_sell, source) ON waitlist TO anon;
GRANT USAGE ON SEQUENCE waitlist_id_seq TO anon;

DROP POLICY IF EXISTS waitlist_public_insert ON waitlist;
CREATE POLICY waitlist_public_insert ON waitlist FOR INSERT TO anon WITH CHECK (true);
