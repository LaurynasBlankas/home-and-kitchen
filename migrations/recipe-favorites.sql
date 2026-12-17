-- Run on the Neon branch and database used by the Vercel deployment.
ALTER TABLE kitchen_recipes ADD COLUMN IF NOT EXISTS is_favorite boolean NOT NULL DEFAULT false;
ALTER TABLE visitor_demo_recipes ADD COLUMN IF NOT EXISTS is_favorite boolean NOT NULL DEFAULT false;
