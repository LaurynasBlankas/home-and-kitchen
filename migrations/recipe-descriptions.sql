-- Run on the Neon branch and database used by the Vercel production environment.
ALTER TABLE kitchen_recipes ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE visitor_demo_recipes ADD COLUMN IF NOT EXISTS description text;
