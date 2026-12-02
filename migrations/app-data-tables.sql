-- Run on the Neon branch and database used by the Vercel production environment.
CREATE TABLE IF NOT EXISTS home_items (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  exact_spec_or_brand text,
  store_name text,
  product_url text,
  purchase_interval_days integer,
  last_purchased_at timestamp,
  notes text,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS home_items_category_idx ON home_items(category);

CREATE TABLE IF NOT EXISTS kitchen_recipes (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text,
  source_url text NOT NULL,
  prep_time_minutes integer,
  cook_time_minutes integer,
  servings text,
  ingredients jsonb NOT NULL,
  instructions jsonb NOT NULL,
  notes text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS kitchen_recipes_source_url_idx ON kitchen_recipes(source_url);

CREATE TABLE IF NOT EXISTS visitor_demo_recipes (
  id text PRIMARY KEY,
  visitor_id text NOT NULL,
  url_hash text NOT NULL,
  title text NOT NULL,
  description text,
  source_url text NOT NULL,
  prep_time_minutes integer,
  cook_time_minutes integer,
  servings text,
  ingredients jsonb NOT NULL,
  instructions jsonb NOT NULL,
  notes text,
  created_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL
);
CREATE INDEX IF NOT EXISTS visitor_recipes_visitor_idx ON visitor_demo_recipes(visitor_id);
CREATE INDEX IF NOT EXISTS visitor_recipes_hash_idx ON visitor_demo_recipes(url_hash);

CREATE TABLE IF NOT EXISTS rate_limits (
  id text PRIMARY KEY,
  visitor_id text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_limits_visitor_idx ON rate_limits(visitor_id, created_at);
CREATE INDEX IF NOT EXISTS rate_limits_ip_idx ON rate_limits(ip_hash, created_at);
