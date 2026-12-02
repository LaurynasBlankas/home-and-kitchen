-- Run on the Neon branch and database used by the Vercel production environment.
CREATE TABLE IF NOT EXISTS authorized_owners (
  email text PRIMARY KEY,
  added_by text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS visitor_demo_home_items (
  id text PRIMARY KEY,
  visitor_id text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  exact_spec_or_brand text,
  store_name text,
  product_url text,
  purchase_interval_days integer,
  last_purchased_at timestamp,
  notes text,
  updated_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL
);
CREATE INDEX IF NOT EXISTS visitor_home_items_visitor_idx ON visitor_demo_home_items(visitor_id);
CREATE INDEX IF NOT EXISTS visitor_home_items_expiry_idx ON visitor_demo_home_items(expires_at);
